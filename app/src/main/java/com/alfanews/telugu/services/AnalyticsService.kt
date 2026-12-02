package com.alfanews.telugu.services

import android.content.Context
import android.os.Bundle
import android.util.Log
import com.alfanews.telugu.models.NewsPost
import com.alfanews.telugu.models.User
import com.google.firebase.analytics.FirebaseAnalytics
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap
import java.util.HashMap

/**
 * అప్లికేషన్ యొక్క అనలిటిక్స్ మరియు వినియోగదారు ఆసక్తులను (Interests) ట్రాక్ చేసే సర్వీస్.
 */
object AnalyticsService {
    private var firebaseAnalytics: FirebaseAnalytics? = null
    private lateinit var appContext: Context
    private val scope = CoroutineScope(Dispatchers.IO)

    private val categoryScores = ConcurrentHashMap<String, Int>()
    private val reporterScores = ConcurrentHashMap<String, Int>()
    private val tagScores = ConcurrentHashMap<String, Int>()
    private val peopleScores = ConcurrentHashMap<String, Int>()
    private val organizationScores = ConcurrentHashMap<String, Int>()
    private val locationScores = ConcurrentHashMap<String, Int>()

    // ✅ Pending Long Views (Batching)
    private val pendingLongViews = ConcurrentHashMap<String, Int>()

    // ✅ Throttle: disk write max once per 30s, Firestore sync max once per 60s
    private var lastSaveToPrefsTime = 0L
    private var lastFirestoreSyncTime = 0L
    private var lastLongViewSyncTime = 0L
    private var lastSyncedCategories: Map<String, Int> = emptyMap()
    private const val PREFS_THROTTLE_MS = 30_000L
    private const val FIRESTORE_THROTTLE_MS = 3_600_000L // 60 minutes throttle
    private const val LONG_VIEW_SYNC_MS = 300_000L // 5 minutes

    private const val CAP_CATEGORIES = 25
    private const val CAP_REPORTERS = 30
    private const val CAP_TAGS = 60
    private const val CAP_PEOPLE = 60
    private const val CAP_ORGANIZATIONS = 40
    private const val CAP_LOCATIONS = 40
    private const val MAX_CLOUD_CATEGORIES = 15

    private const val PREFS_NAME = "analytics_prefs_v2"
    private const val KEY_CATEGORY_SCORES = "category_scores"
    private const val KEY_REPORTER_SCORES = "reporter_scores"
    private const val KEY_TAG_SCORES = "tag_scores"
    private const val KEY_PEOPLE_SCORES = "people_scores"
    private const val KEY_ORGANIZATION_SCORES = "organization_scores"
    private const val KEY_LOCATION_SCORES = "location_scores"
    private const val KEY_LAST_NOTIF_PERMISSION = "last_notif_permission"

    private var currentUserId: String? = null
    private var cachedPreferredCategories: List<String>? = null
    private var lastNotifPermissionStatus: Boolean? = null

    fun initialize(context: Context) {
        appContext = context.applicationContext
        firebaseAnalytics = FirebaseAnalytics.getInstance(appContext)
        // Offload SharedPreferences + 6x Gson JSON parsing off the main thread during Application.onCreate()
        scope.launch {
            loadFromPrefs()
        }

        try {
            val prefs = com.alfanews.telugu.utils.PreferenceManager.getInstance(appContext)
            val effectiveDist = prefs.getEffectiveDistrict()
            if (!effectiveDist.isNullOrBlank()) {
                setUserDistrict(effectiveDist)
            }
            setAppLanguage(prefs.language.name)
            val savedUid = prefs.userId
            if (!savedUid.isNullOrBlank() && savedUid != "guest") {
                setUserId(savedUid)
                val savedRole = prefs.userRole
                if (!savedRole.isNullOrBlank()) {
                    setUserRole(savedRole)
                }
            }
        } catch (e: Exception) { }
    }

    /**
     * యూజర్ లాగిన్ అయినప్పుడు వారి పాత ఆసక్తులను డేటాబేస్ నుండి లోడ్ చేస్తుంది.
     */
    fun onUserLogin(user: User, hasLegacyCloudBloat: Boolean = false) {
        val isNewUserSession = (currentUserId != user.id)
        currentUserId = user.id
        cachedPreferredCategories = null

        if (isNewUserSession) {
            try {
                setUserId(user.id)
                setUserRole(user.role.name)
                if (!user.district.isNullOrBlank()) {
                    setUserDistrict(user.district)
                }
                firebaseAnalytics?.logEvent(FirebaseAnalytics.Event.LOGIN, Bundle().apply {
                    putString(FirebaseAnalytics.Param.METHOD, "firebase_auth")
                })
            } catch (e: Exception) { }
        }

        // Only categoryScores (compact top-15) is synced via Firestore; entity maps stay bounded on-device.
        if (categoryScores.isEmpty() && user.categoryScores.isNotEmpty()) {
            categoryScores.putAll(user.categoryScores)
            pruneMapToCap(categoryScores, CAP_CATEGORIES)
            saveToPrefs()
        } else if (user.categoryScores.isNotEmpty()) {
            user.categoryScores.forEach { (k, v) ->
                if (k.isNotBlank() && v != 0) {
                    categoryScores[k] = maxOf(categoryScores[k] ?: 0, v)
                }
            }
            pruneMapToCap(categoryScores, CAP_CATEGORIES)
            saveToPrefs()
        }

        if (isNewUserSession) {
            lastSyncedCategories = buildCompactCloudCategoryScores()
            if (hasLegacyCloudBloat || user.categoryScores.size > MAX_CLOUD_CATEGORIES) {
                syncToFirestore(forceCleanup = true)
            }
        }
    }

    fun onUserLogout() {
        syncPendingLongViews()
        try {
            firebaseAnalytics?.logEvent("logout", null)
            setUserId(null)
        } catch (e: Exception) { }
        currentUserId = null
        cachedPreferredCategories = null
        lastSyncedCategories = emptyMap()
        categoryScores.clear()
        reporterScores.clear()
        tagScores.clear()
        peopleScores.clear()
        organizationScores.clear()
        locationScores.clear()
        saveToPrefs()
    }

    private fun buildCompactCloudCategoryScores(): Map<String, Int> {
        return categoryScores.entries
            .filter { it.key.isNotBlank() && it.value != 0 && !isNonTopicalCategory(it.key) }
            .sortedByDescending { kotlin.math.abs(it.value) }
            .take(MAX_CLOUD_CATEGORIES)
            .associate { it.key to it.value }
    }

    private fun syncToFirestore(forceCleanup: Boolean = false) {
        val uid = currentUserId ?: return
        val now = System.currentTimeMillis()
        if (!forceCleanup && (now - lastFirestoreSyncTime < FIRESTORE_THROTTLE_MS)) return

        val compactCategories = buildCompactCloudCategoryScores()
        if (!forceCleanup && compactCategories == lastSyncedCategories) return

        lastFirestoreSyncTime = now
        lastSyncedCategories = compactCategories

        scope.launch {
            try {
                val updates = mutableMapOf<String, Any>(
                    "categoryScores" to compactCategories
                )
                if (forceCleanup) {
                    // Purge legacy bloated entity score maps from users/{uid} (cuts 100-550 KB docs to <2 KB)
                    updates["tagScores"] = com.google.firebase.firestore.FieldValue.delete()
                    updates["peopleScores"] = com.google.firebase.firestore.FieldValue.delete()
                    updates["organizationScores"] = com.google.firebase.firestore.FieldValue.delete()
                    updates["locationScores"] = com.google.firebase.firestore.FieldValue.delete()
                    updates["reporterScores"] = com.google.firebase.firestore.FieldValue.delete()
                }
                FirebaseService.db.collection("users").document(uid).update(updates)
            } catch (e: Exception) { }
        }
    }

    fun logAnalyticsEvent(eventName: String, params: Bundle? = null) {
        firebaseAnalytics?.logEvent(eventName, params)
    }

    // ==========================================
    // 📊 GOOGLE ANALYTICS 4 (GA4) ENHANCEMENTS
    // ==========================================

    fun extractPrimaryCategory(post: NewsPost): String {
        return post.categories.firstOrNull { 
            it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" && it != "National"
        } ?: post.category?.takeIf { 
            it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" && it != "National"
        } ?: post.categories.firstOrNull { it.isNotBlank() }
        ?: post.category?.takeIf { it.isNotBlank() }
        ?: "General"
    }

    fun extractDistrict(post: NewsPost): String {
        return post.district?.takeIf { it.isNotBlank() }
            ?: post.location.takeIf { it.isNotBlank() }
            ?: "General"
    }

    fun extractState(districtOrState: String?): String {
        if (districtOrState.isNullOrBlank()) return "General"
        return when {
            com.alfanews.telugu.utils.Constants.TS_DISTRICTS.any { it.equals(districtOrState, ignoreCase = true) } || districtOrState.contains("Telangana", ignoreCase = true) || districtOrState.contains("తెలంగాణ") -> "Telangana"
            com.alfanews.telugu.utils.Constants.AP_DISTRICTS.any { it.equals(districtOrState, ignoreCase = true) } || districtOrState.contains("Andhra", ignoreCase = true) || districtOrState.contains("ఆంధ్రప్రదేశ్") -> "Andhra Pradesh"
            else -> "General"
        }
    }

    private fun safeTruncate(text: String?, maxLength: Int = 95): String {
        if (text.isNullOrBlank()) return ""
        return if (text.length > maxLength) text.substring(0, maxLength) else text
    }

    /**
     * ✅ యూజర్ జిల్లా మరియు రాష్ట్రాన్ని GA4 User Property గా సెట్ చేస్తుంది.
     */
    fun setUserDistrict(district: String?) {
        if (district.isNullOrBlank()) return
        firebaseAnalytics?.setUserProperty("user_district", safeTruncate(district, 35))
        val state = extractState(district)
        firebaseAnalytics?.setUserProperty("user_state", state)
    }

    fun setUserRole(role: String?) {
        if (role.isNullOrBlank()) return
        firebaseAnalytics?.setUserProperty("user_role", safeTruncate(role, 35))
    }

    fun setAppLanguage(language: String?) {
        if (language.isNullOrBlank()) return
        firebaseAnalytics?.setUserProperty("app_language", safeTruncate(language, 35))
    }

    fun setUserId(userId: String?) {
        // 🛡️ GA4 USER-ID ANOMALY & DATA-LOSS PREVENTION:
        // GA4's reserved setUserId() causes severe session-stitching anomalies and threshold warnings
        // ("Your property is losing data due to user-ID implementation issue... A significant number of activities were linked to user ID...")
        // when power-users, testers, or reporters perform high-volume actions in an app where general readers are unauthenticated.
        // By explicitly passing null to setUserId, GA4 cleanly falls back to native, 100% accurate App Instance / Device IDs
        // for all devices, preventing data loss, eliminating distorted user counts, and clearing the GA4 error banner.
        try {
            firebaseAnalytics?.setUserId(null)
        } catch (e: Exception) { }
    }

    /**
     * ✅ వార్త చదివినప్పుడు కేటగిరీ, జిల్లా, మరియు రీడ్ వివరాలను GA4 కి పంపుతుంది.
     */
    fun logNewsRead(post: NewsPost, durationSeconds: Double = 0.0, readType: String = "card_view") {
        val primaryCat = extractPrimaryCategory(post)
        val district = extractDistrict(post)
        val state = post.state?.takeIf { it.isNotBlank() } ?: extractState(district)
        val headline = (if (post.headline.telugu.isNotBlank()) post.headline.telugu else post.headline.english).trim()

        // 1. GA4 Standard SELECT_CONTENT Event
        val standardBundle = Bundle().apply {
            putString(FirebaseAnalytics.Param.ITEM_ID, safeTruncate(post.id, 95))
            putString(FirebaseAnalytics.Param.ITEM_NAME, safeTruncate(headline, 95))
            putString(FirebaseAnalytics.Param.ITEM_CATEGORY, safeTruncate(primaryCat, 95))
            putString(FirebaseAnalytics.Param.CONTENT_TYPE, safeTruncate(post.type ?: "news_article", 95))
        }
        firebaseAnalytics?.logEvent(FirebaseAnalytics.Event.SELECT_CONTENT, standardBundle)

        // 2. Custom news_read Event with rich dimensional parameters
        val customBundle = Bundle().apply {
            putString("post_id", safeTruncate(post.id, 95))
            putString("item_category", safeTruncate(primaryCat, 95))
            putString("news_category", safeTruncate(primaryCat, 95))
            putString("news_district", safeTruncate(district, 95))
            putString("news_state", safeTruncate(state, 95))
            putString("headline", safeTruncate(headline, 95))
            putDouble("duration_seconds", durationSeconds)
            putString("read_type", readType)
            if (post.categories.isNotEmpty()) {
                putString("all_categories", safeTruncate(post.categories.joinToString(","), 95))
            }
            if (post.reporter.name.isNotBlank()) {
                putString("reporter_name", safeTruncate(post.reporter.name, 95))
            }
            putString("user_id", currentUserId ?: "guest")
        }
        firebaseAnalytics?.logEvent("news_read", customBundle)
    }

    /**
     * ✅ వార్తను పూర్తిగా (చివరి వరకు) స్క్రోల్ చేసి చదివినప్పుడు
     */
    fun logNewsFullRead(post: NewsPost) {
        logPostEngagement(post, weight = 2)
        val primaryCat = extractPrimaryCategory(post)
        val district = extractDistrict(post)
        val state = post.state?.takeIf { it.isNotBlank() } ?: extractState(district)
        val headline = (if (post.headline.telugu.isNotBlank()) post.headline.telugu else post.headline.english).trim()

        val bundle = Bundle().apply {
            putString("post_id", safeTruncate(post.id, 95))
            putString("item_category", safeTruncate(primaryCat, 95))
            putString("news_category", safeTruncate(primaryCat, 95))
            putString("news_district", safeTruncate(district, 95))
            putString("news_state", safeTruncate(state, 95))
            putString("headline", safeTruncate(headline, 95))
        }
        firebaseAnalytics?.logEvent("news_full_read", bundle)
        logAnalyticsEvent("full_read_bonus")
    }

    /**
     * ✅ వార్తను లైక్ చేసినప్పుడు
     */
    fun logNewsLike(post: NewsPost, liked: Boolean = true) {
        val primaryCat = extractPrimaryCategory(post)
        val district = extractDistrict(post)
        val state = post.state?.takeIf { it.isNotBlank() } ?: extractState(district)
        val headline = (if (post.headline.telugu.isNotBlank()) post.headline.telugu else post.headline.english).trim()

        val bundle = Bundle().apply {
            putString("post_id", safeTruncate(post.id, 95))
            putString("item_category", safeTruncate(primaryCat, 95))
            putString("news_district", safeTruncate(district, 95))
            putString("news_state", safeTruncate(state, 95))
            putString("headline", safeTruncate(headline, 95))
        }
        val eventName = if (liked) "news_like" else "news_unlike"
        firebaseAnalytics?.logEvent(eventName, bundle)
    }

    /**
     * ✅ వార్తను షేర్ చేసినప్పుడు
     */
    fun logNewsShare(post: NewsPost) {
        val primaryCat = extractPrimaryCategory(post)
        val district = extractDistrict(post)
        val state = post.state?.takeIf { it.isNotBlank() } ?: extractState(district)
        val headline = (if (post.headline.telugu.isNotBlank()) post.headline.telugu else post.headline.english).trim()

        val standardBundle = Bundle().apply {
            putString(FirebaseAnalytics.Param.ITEM_ID, safeTruncate(post.id, 95))
            putString(FirebaseAnalytics.Param.ITEM_NAME, safeTruncate(headline, 95))
            putString(FirebaseAnalytics.Param.ITEM_CATEGORY, safeTruncate(primaryCat, 95))
            putString(FirebaseAnalytics.Param.CONTENT_TYPE, "news_post")
        }
        firebaseAnalytics?.logEvent(FirebaseAnalytics.Event.SHARE, standardBundle)

        val customBundle = Bundle().apply {
            putString("post_id", safeTruncate(post.id, 95))
            putString("item_category", safeTruncate(primaryCat, 95))
            putString("news_category", safeTruncate(primaryCat, 95))
            putString("news_district", safeTruncate(district, 95))
            putString("news_state", safeTruncate(state, 95))
            putString("headline", safeTruncate(headline, 95))
        }
        firebaseAnalytics?.logEvent("news_share", customBundle)
    }

    /**
     * ✅ కామెంట్ పోస్ట్ చేసినప్పుడు
     */
    fun logNewsComment(postId: String, post: NewsPost? = null) {
        val bundle = Bundle().apply {
            putString("post_id", safeTruncate(postId, 95))
            if (post != null) {
                val primaryCat = extractPrimaryCategory(post)
                val district = extractDistrict(post)
                putString("item_category", safeTruncate(primaryCat, 95))
                putString("news_district", safeTruncate(district, 95))
            }
        }
        firebaseAnalytics?.logEvent("news_comment", bundle)
    }

    /**
     * ✅ జిల్లాను ఎంచుకున్నప్పుడు / మార్చినప్పుడు
     */
    fun logDistrictSelected(district: String, previousDistrict: String? = null) {
        setUserDistrict(district)
        val state = extractState(district)
        val bundle = Bundle().apply {
            putString("district", safeTruncate(district, 95))
            putString("state", state)
            if (!previousDistrict.isNullOrBlank()) {
                putString("previous_district", safeTruncate(previousDistrict, 95))
            }
        }
        firebaseAnalytics?.logEvent("district_selected", bundle)
    }

    /**
     * ✅ ప్రధాన ట్యాబ్‌లు మారినప్పుడు
     */
    fun logTabSelected(tabName: String, district: String? = null) {
        val bundle = Bundle().apply {
            putString("tab_name", safeTruncate(tabName, 95))
            if (!district.isNullOrBlank()) {
                putString("active_district", safeTruncate(district, 95))
            }
        }
        firebaseAnalytics?.logEvent("tab_selected", bundle)
    }

    /**
     * ✅ యూజర్ ఇన్‌బాక్స్ మెసేజ్ చదివినప్పుడు
     */
    fun logMessageRead(messageId: String, senderName: String? = null, importance: String? = null) {
        val bundle = Bundle().apply {
            putString("message_id", safeTruncate(messageId, 95))
            if (!senderName.isNullOrBlank()) {
                putString("sender_name", safeTruncate(senderName, 95))
            }
            if (!importance.isNullOrBlank()) {
                putString("importance", safeTruncate(importance, 95))
            }
        }
        firebaseAnalytics?.logEvent("message_read", bundle)
    }

    /**
     * ✅ రిపోర్టర్ న్యూస్ డెస్క్ / అడ్మిన్ కు మెసేజ్ పంపినప్పుడు
     */
    fun logReporterMessageSent(messageType: String = "CHAT") {
        val bundle = Bundle().apply {
            putString("message_type", safeTruncate(messageType, 95))
            putString("user_id", currentUserId ?: "unknown")
        }
        firebaseAnalytics?.logEvent("reporter_message_sent", bundle)
    }

    /**
     * ✅ అడ్మిన్ లేదా న్యూస్ డెస్క్ మెసేజ్ / నోటీస్ పంపినప్పుడు
     */
    fun logAdminMessageSent(targetType: String) {
        val bundle = Bundle().apply {
            putString("target_type", safeTruncate(targetType, 95))
        }
        firebaseAnalytics?.logEvent("admin_message_sent", bundle)
    }

    /**
     * ✅ పుష్ నోటిఫికేషన్ లేదా ఇన్-యాప్ లింక్ క్లిక్ చేసినప్పుడు
     */
    fun logNotificationOpened(postId: String? = null, actionUrl: String? = null, channelId: String? = null) {
        val bundle = Bundle().apply {
            if (!postId.isNullOrBlank()) {
                putString("post_id", safeTruncate(postId, 95))
            }
            if (!actionUrl.isNullOrBlank()) {
                putString("action_url", safeTruncate(actionUrl, 95))
            }
            if (!channelId.isNullOrBlank()) {
                putString("channel_id", safeTruncate(channelId, 95))
            }
        }
        firebaseAnalytics?.logEvent("app_notification_open", bundle)
    }

    val NON_TOPICAL_CATEGORIES = setOf(
        "జిల్లా వార్త", "General News", "General", "State", "National", "జనరల్",
        "తాజా వార్తలు", "బ్రేకింగ్", "ముఖ్యాంశాలు", "వార్తలు", "News", "Greetings",
        "Breaking News", "Latest", "Top News", "రాష్ట్రం", "జాతీయం"
    )

    fun isNonTopicalCategory(cat: String?): Boolean {
        if (cat.isNullOrBlank()) return true
        val trimmed = cat.trim()
        if (NON_TOPICAL_CATEGORIES.any { it.equals(trimmed, ignoreCase = true) }) return true
        if (com.alfanews.telugu.utils.Constants.ALL_DISTRICTS.any { it.equals(trimmed, ignoreCase = true) }) return true
        return false
    }

    fun extractCleanCategories(post: NewsPost): List<String> {
        val all = (post.categories + listOfNotNull(post.category)).map { it.trim() }.filter { it.isNotBlank() }
        return all.filter { !isNonTopicalCategory(it) }.distinct()
    }

    fun logCategoryViews(categories: List<String>, weight: Int = 1) {
        val clean = categories.filter { !isNonTopicalCategory(it) }
        if (clean.isEmpty()) return
        cachedPreferredCategories = null
        clean.forEach { category ->
            categoryScores[category] = (categoryScores[category] ?: 0) + weight
        }
        saveToPrefs()
        syncToFirestore()
    }

    /**
     * ✅ NEW: Optimized version to log multiple posts' categories at once
     * Reduces disk writes and Firestore sync overhead
     */
    fun logBulkCategoryViews(allCategories: List<List<String>>, weight: Int = 1) {
        var updated = false
        allCategories.forEach { categories ->
            categories.filter { !isNonTopicalCategory(it) }.forEach { category ->
                categoryScores[category] = (categoryScores[category] ?: 0) + weight
                updated = true
            }
        }
        if (updated) {
            cachedPreferredCategories = null
            saveToPrefs()
            syncToFirestore()
        }
    }

    fun logReporterView(reporterId: String, weight: Int = 1) {
        if (reporterId.isBlank()) return
        reporterScores[reporterId] = (reporterScores[reporterId] ?: 0) + weight
        saveToPrefs()
        syncToFirestore()
    }
    
    fun logNewsScreenView(postId: String, title: String, categories: List<String>, district: String? = null) {
        val primaryCat = categories.firstOrNull { 
            it.isNotBlank() && !isNonTopicalCategory(it)
        } ?: categories.firstOrNull { it.isNotBlank() } ?: "General"
        val dist = district ?: "General"
        val state = extractState(dist)

        val bundle = Bundle().apply {
            putString(FirebaseAnalytics.Param.ITEM_ID, safeTruncate(postId, 95))
            putString(FirebaseAnalytics.Param.ITEM_NAME, safeTruncate(title, 95))
            putString(FirebaseAnalytics.Param.ITEM_CATEGORY, safeTruncate(primaryCat, 95))
            putString("news_category", safeTruncate(primaryCat, 95))
            putString("news_district", safeTruncate(dist, 95))
            putString("news_state", safeTruncate(state, 95))
            putString("categories", safeTruncate(categories.joinToString(","), 95))
        }
        firebaseAnalytics?.logEvent("view_news_item", bundle)
    }

    fun logNewsEngagement(postId: String, title: String, category: String? = null, district: String? = null) {
        val bundle = Bundle().apply {
            putString(FirebaseAnalytics.Param.ITEM_ID, safeTruncate(postId, 95))
            putString(FirebaseAnalytics.Param.ITEM_NAME, safeTruncate(title, 95))
            if (!category.isNullOrBlank()) {
                putString(FirebaseAnalytics.Param.ITEM_CATEGORY, safeTruncate(category, 95))
                putString("news_category", safeTruncate(category, 95))
            }
            if (!district.isNullOrBlank()) {
                putString("news_district", safeTruncate(district, 95))
            }
        }
        firebaseAnalytics?.logEvent("news_engagement_10s", bundle)
    }

    fun logPostEngagement(post: NewsPost, weight: Int = 1) {
        val cleanCats = extractCleanCategories(post)
        if (cleanCats.isNotEmpty()) {
            cachedPreferredCategories = null
            cleanCats.forEach { category ->
                categoryScores[category] = (categoryScores[category] ?: 0) + weight
            }
        }
        if (post.reporter.id.isNotBlank()) {
            reporterScores[post.reporter.id] = (reporterScores[post.reporter.id] ?: 0) + weight
        }
        post.tags.forEach { tag ->
            if (tag.isNotBlank()) tagScores[tag] = (tagScores[tag] ?: 0) + weight
        }
        post.entities.people.forEach { person ->
            if (person.isNotBlank()) peopleScores[person] = (peopleScores[person] ?: 0) + weight
        }
        post.entities.organizations.forEach { org ->
            if (org.isNotBlank()) organizationScores[org] = (organizationScores[org] ?: 0) + weight
        }
        post.entities.locations.forEach { loc ->
            if (loc.isNotBlank()) locationScores[loc] = (locationScores[loc] ?: 0) + weight
        }

        // 📍 MANDAL ENGAGEMENT TRACKING
        val postDistrict = extractDistrict(post)
        val mandal = com.alfanews.telugu.utils.LocationHierarchyManager.extractMandalFromPost(post, postDistrict)
        if (!mandal.isNullOrBlank() && postDistrict.isNotBlank() && postDistrict != "General") {
            if (::appContext.isInitialized) {
                com.alfanews.telugu.utils.PreferenceManager.getInstance(appContext).trackMandalRead(mandal, postDistrict, weight)
            }
        }
        
        normalizeScoresIfNeeded()
        pruneAllMapsToCaps()
        saveToPrefs()
        syncToFirestore()
    }

    private fun pruneMapToCap(map: ConcurrentHashMap<String, Int>, cap: Int) {
        val keys = ArrayList(map.keys)
        for (k in keys) {
            if (k.isBlank() || (map[k] ?: 0) == 0) {
                map.remove(k)
            }
        }
        if (map.size <= cap) return
        val sorted = map.entries
            .sortedByDescending { kotlin.math.abs(it.value) }
            .take(cap)
            .map { it.key }
            .toSet()
        for (k in ArrayList(map.keys)) {
            if (k !in sorted) map.remove(k)
        }
    }

    private fun pruneAllMapsToCaps() {
        pruneMapToCap(categoryScores, CAP_CATEGORIES)
        pruneMapToCap(reporterScores, CAP_REPORTERS)
        pruneMapToCap(tagScores, CAP_TAGS)
        pruneMapToCap(peopleScores, CAP_PEOPLE)
        pruneMapToCap(organizationScores, CAP_ORGANIZATIONS)
        pruneMapToCap(locationScores, CAP_LOCATIONS)
    }

    private const val MAX_SCORE_THRESHOLD = 60

    /**
     * స్కోర్లు 60 దాటినప్పుడు వాటిని సగానికి (50%) తగ్గిస్తుంది.
     * దీనివల్ల పాత ఆసక్తులు శాశ్వతంగా ఉండిపోకుండా యూజర్ యొక్క తాజా ఆసక్తులకు తగిన ప్రాధాన్యత లభిస్తుంది.
     */
    private fun normalizeScoresIfNeeded() {
        val maxCat = categoryScores.values.maxOrNull() ?: 0
        val maxRep = reporterScores.values.maxOrNull() ?: 0
        val maxTag = tagScores.values.maxOrNull() ?: 0
        val maxPeople = peopleScores.values.maxOrNull() ?: 0
        val maxOrg = organizationScores.values.maxOrNull() ?: 0
        val maxLoc = locationScores.values.maxOrNull() ?: 0

        val overallMax = maxOf(maxCat, maxRep, maxTag, maxPeople, maxOrg, maxLoc)
        if (overallMax >= MAX_SCORE_THRESHOLD) {
            cachedPreferredCategories = null
            fun scaleMap(map: ConcurrentHashMap<String, Int>) {
                val keys = ArrayList(map.keys)
                for (k in keys) {
                    val v = map[k] ?: continue
                    val scaled = v / 2
                    if (scaled == 0) {
                        map.remove(k)
                    } else {
                        map[k] = scaled
                    }
                }
            }
            scaleMap(categoryScores)
            scaleMap(reporterScores)
            scaleMap(tagScores)
            scaleMap(peopleScores)
            scaleMap(organizationScores)
            scaleMap(locationScores)
        }
    }

    fun logNegativeSignal(post: NewsPost) {
        val cleanCats = extractCleanCategories(post)
        if (cleanCats.isNotEmpty()) {
            cachedPreferredCategories = null
            cleanCats.forEach { category ->
                val current = categoryScores[category] ?: 0
                if (current > -20) categoryScores[category] = current - 1
            }
        }
        if (post.reporter.id.isNotBlank()) {
            val current = reporterScores[post.reporter.id] ?: 0
            if (current > -20) reporterScores[post.reporter.id] = current - 1
        }
        post.tags.forEach { tag ->
            val current = tagScores[tag] ?: 0
            if (current > -20) tagScores[tag] = current - 1
        }
        post.entities.people.forEach { person ->
            val current = peopleScores[person] ?: 0
            if (current > -20) peopleScores[person] = current - 1
        }
        post.entities.organizations.forEach { org ->
            val current = organizationScores[org] ?: 0
            if (current > -20) organizationScores[org] = current - 1
        }
        post.entities.locations.forEach { loc ->
            val current = locationScores[loc] ?: 0
            if (current > -20) locationScores[loc] = current - 1
        }
        
        pruneAllMapsToCaps()
        saveToPrefs()
        syncToFirestore()
        logAnalyticsEvent("negative_signal")
    }

    fun logFullRead(post: NewsPost) {
        logPostEngagement(post, weight = 2)
        logAnalyticsEvent("full_read_bonus")
    }

    /**
     * యూజర్ వార్తను 4 సెకన్ల కంటే ఎక్కువ సేపు చదివితే దీన్ని పిలుస్తాం.
     * బిల్లింగ్ తగ్గించడానికి ఇప్పుడు ఇది వ్యూస్‌ను బ్యాచ్‌లుగా పంపుతుంది.
     */
    fun logLongView(postId: String) {
        // No-op for direct Firestore writes: avoids thousands of unneeded writes & security rule evaluations
    }

    /**
     * బఫర్‌లో ఉన్న వ్యూస్‌ను ఫైర్‌బేస్‌కు పంపి క్లియర్ చేస్తుంది.
     */
    fun syncPendingLongViews() {
        // No-op: longViews writes to news collection removed to prevent billing surges
    }

    /**
     * నోటిఫికేషన్ పర్మిషన్ స్టేటస్ ని లాగ్ చేస్తుంది.
     */
    fun logNotificationPermissionStatus(granted: Boolean) {
        try {
            firebaseAnalytics?.setUserProperty("notification_permission", if (granted) "granted" else "denied")
        } catch (e: Exception) { }

        // గతంలో లాగ్ చేసిన స్టేటస్ తో సమానంగా ఉంటే మళ్లీ ఈవెంట్ పంపవద్దు (డూప్లికేట్ నివారణ)
        if (lastNotifPermissionStatus == granted) {
            return
        }

        lastNotifPermissionStatus = granted
        if (::appContext.isInitialized) {
            try {
                val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                prefs.edit().putBoolean(KEY_LAST_NOTIF_PERMISSION, granted).apply()
            } catch (e: Exception) { }
        }

        val bundle = android.os.Bundle().apply {
            putString("status", if (granted) "granted" else "denied")
        }
        logAnalyticsEvent("notif_perm_status", bundle)
    }

    fun getUserPreferredCategories(): List<String> {
        return cachedPreferredCategories ?: synchronized(categoryScores) {
            cachedPreferredCategories ?: if (categoryScores.isEmpty()) emptyList<String>() else {
                categoryScores.entries
                    .filter { it.value > 0 && !isNonTopicalCategory(it.key) }
                    .sortedByDescending { it.value }
                    .take(15)
                    .map { it.key }
                    .also { cachedPreferredCategories = it }
            }
        }
    }

    /**
     * ✅ NEW (Bug 4): Hyderabad users కోసం — TS vs AP engagement ratio calculate చేస్తుంది.
     * TS లేదా AP district/state related categories engagement track చేసి:
     * - "Telangana"  → user ఎక్కువగా TS వార్తలు చూస్తే
     * - "Andhra Pradesh" → user ఎక్కువగా AP వార్తలు చూస్తే
     * - "BOTH"       → ratio 60/40 కంటే తక్కువ (balanced) అయితే
     *
     * Threshold: 60% engagement ఒక రాష్ట్రంలో ఉంటే దాన్ని prefer చేస్తాం.
     */
    fun getStateEngagementRatio(): String {
        val tsKeywords = setOf(
            "తెలంగాణ", "Telangana", "TS", "తెలంగాణ వార్తలు", "Telangana News",
            "Telangana State", "హైదరాబాద్"
        )
        val apKeywords = setOf(
            "ఆంధ్రప్రదేశ్", "Andhra Pradesh", "AP", "ఆంధ్ర వార్తలు", "AP News",
            "AndhraPradesh", "Andhra"
        )

        var tsScore = 0
        var apScore = 0

        // Category scores లో TS/AP keywords వెతకడం
        categoryScores.forEach { (cat, score) ->
            when {
                tsKeywords.any { cat.contains(it, ignoreCase = true) } -> tsScore += score
                apKeywords.any { cat.contains(it, ignoreCase = true) } -> apScore += score
            }
        }

        // Location scores లో TS/AP keywords వెతకడం
        locationScores.forEach { (loc, score) ->
            when {
                tsKeywords.any { loc.contains(it, ignoreCase = true) } -> tsScore += score
                apKeywords.any { loc.contains(it, ignoreCase = true) } -> apScore += score
            }
        }

        val total = tsScore + apScore
        if (total == 0) return "BOTH" // engagement data లేకుంటే రెండూ చూపించు

        val tsRatio = tsScore.toDouble() / total
        val apRatio = apScore.toDouble() / total

        return when {
            tsRatio >= 0.60 -> "Telangana"      // 60%+ TS engagement
            apRatio >= 0.60 -> "Andhra Pradesh" // 60%+ AP engagement
            else            -> "BOTH"           // Balanced — రెండూ చూపించు
        }
    }

    /**
     * ప్రస్తుత సమయాన్ని (Hour of Day) బట్టి వార్తలకు Time-of-Day Multiplier వర్తింపజేస్తుంది.
     * ఉదయం (5-11 AM): భక్తి, రాశిఫలాలు, వ్యాపారం/మార్కెట్, తాజా బ్రేకింగ్ (1.5x)
     * మధ్యాహ్నం (11 AM-5 PM): రాజకీయం, జిల్లా/స్థానిక సమస్యలు, క్రైమ్ (1.4x)
     * సాయంత్రం/రాత్రి (5-11 PM): సినిమా, వినోదం, క్రీడలు, వైరల్, లైఫ్‌స్టైల్ (1.6x)
     */
    // 🎯 కేటగిరీ ప్రాధాన్యత బోనస్ పాయింట్లు (Blending & Scoring Priority)
    // 1st Priority: రాజకీయం / Politics (+45.0 points)
    // 2nd Priority: సినిమా / Cinema (+28.0 points)
    const val BONUS_POLITICS_POINTS = 45.0
    const val BONUS_CINEMA_POINTS = 28.0

    /**
     * వార్తా పోస్ట్ యొక్క కేటగిరీ ఆధారంగా ప్రాధాన్యత బోనస్ పాయింట్లను లెక్కిస్తుంది.
     * రాజకీయం -> మొదటి ప్రాధాన్యత (45 పాయింట్లు)
     * సినిమా/వినోదం -> రెండవ ప్రాధాన్యత (28 పాయింట్లు)
     */
    fun getCategoryPriorityBonus(post: NewsPost): Double {
        val allCats = (post.categories + listOfNotNull(post.category) + post.tags)
            .map { it.trim().lowercase() }

        // 1st Priority: రాజకీయం / Politics
        val isPolitics = allCats.any {
            it.contains("రాజకీయం") || it.contains("రాజకీయాలు") || it.contains("రాజకీయ") ||
            it.contains("politics") || it.contains("political")
        } || (post.category?.contains("రాజకీయం") == true)
        if (isPolitics) return BONUS_POLITICS_POINTS

        // 2nd Priority: సినిమా / వినోదం / Cinema
        val isCinema = allCats.any {
            it.contains("సినిమా") || it.contains("వినోదం") || it.contains("cinema") ||
            it.contains("entertainment") || it.contains("movies") || it.contains("ఓటీటీ") ||
            it.contains("ott") || it.contains("చిత్రసీమ") || it.contains("టాలీవుడ్") || it.contains("tollywood")
        } || (post.category?.contains("సినిమా") == true) || (post.category?.contains("వినోదం") == true)
        if (isCinema) return BONUS_CINEMA_POINTS

        return 0.0
    }

    fun getTimeOfDayMultiplier(post: NewsPost): Double {
        val calendar = java.util.Calendar.getInstance()
        val hour = calendar.get(java.util.Calendar.HOUR_OF_DAY) // 0 - 23

        val allCategoriesText = (post.categories + listOfNotNull(post.category) + post.tags).joinToString(" ")

        return when (hour) {
            in 5..10 -> { // ఉదయం: భక్తి, రాశిఫలాలు, బంగారం/వ్యాపారం, తాజా ముఖ్యాంశాలు
                val morningKeywords = listOf("రాజకీయం", "రాజకీయాలు", "రాజకీయ", "భక్తి", "ఆధ్యాత్మికం", "రాశిఫలాలు", "వ్యాపారం", "మార్కెట్", "బంగారం", "గోల్డ్", "జాతీయం", "బ్రేకింగ్", "తాజా")
                if (morningKeywords.any { allCategoriesText.contains(it, ignoreCase = true) }) 1.5 else 1.0
            }
            in 11..16 -> { // మధ్యాహ్నం: రాజకీయం, స్థానిక జిల్లా, సమస్యలు, క్రైమ్
                val afternoonKeywords = listOf("రాజకీయం", "రాజకీయాలు", "జిల్లా", "సమస్య", "క్రైమ్", "పోలీస్", "ప్రభుత్వం", "పథకాలు")
                if (afternoonKeywords.any { allCategoriesText.contains(it, ignoreCase = true) }) 1.4 else 1.0
            }
            in 17..23 -> { // సాయంత్రం / రాత్రి: సినిమా, వినోదం, క్రీడలు, క్రికెట్, వైరల్, లైఫ్‌స్టైల్
                val eveningKeywords = listOf("వినోదం", "సినిమా", "ఓటీటీ", "క్రీడలు", "క్రికెట్", "స్పోర్ట్స్", "వైరల్", "జీవనశైలి", "లైఫ్ స్టైల్", "సరదా")
                if (eveningKeywords.any { allCategoriesText.contains(it, ignoreCase = true) }) 1.6 else 1.0
            }
            else -> { // అర్ధరాత్రి / తెల్లవారుజాము
                1.1
            }
        }
    }

    /**
     * యూజర్ యొక్క canonical bilingual ఆసక్తి ప్రొఫైల్‌ను రూపొందిస్తుంది.
     * ("సినిమా" మరియు "Cinema" రెండూ ఒకే "cinema" స్కోర్ కింద కలుస్తాయి)
     */
    fun getInterestProfile(): com.alfanews.telugu.utils.NewsFeedBlender.InterestProfile {
        return com.alfanews.telugu.utils.NewsFeedBlender.buildInterestProfile(categoryScores)
    }

    /**
     * Firestore `whereArrayContainsAny("categories", ...)` క్వెరీ కోసం
     * తెలుగు + ఇంగ్లీష్ అలియాస్‌లతో గరిష్టంగా 10 ఇష్టమైన కేటగిరీలను అందిస్తుంది.
     */
    fun getExpandedPreferredCategoriesForQuery(maxLimit: Int = 10): List<String> {
        val rawPreferred = getUserPreferredCategories()
        if (rawPreferred.isEmpty()) return emptyList()
        return com.alfanews.telugu.utils.NewsFeedBlender.expandCategoriesForFirestoreQuery(rawPreferred, maxLimit)
    }

    /**
     * పోస్ట్‌పై యూజర్ యొక్క వ్యక్తిగత ఆసక్తి స్కోర్‌ను మాత్రమే (Editorial bonus లేకుండా) లెక్కిస్తుంది.
     * తెలుగు & ఇంగ్లీష్ కేటగిరీలను canonical కీ ద్వారా సరిపోల్చుతుంది.
     */
    fun calculateUserInterestScore(post: NewsPost): Double {
        var personalScore = 0.0
        val profile = getInterestProfile()
        val canonicalTopics = com.alfanews.telugu.utils.NewsFeedBlender.extractCanonicalTopics(post)

        // 1. Canonical category affinity (matches both Telugu & English strings!)
        canonicalTopics.forEach { topic ->
            val catVal = profile.canonicalCategoryScores[topic] ?: 0.0
            if (catVal > 0.0) {
                personalScore += minOf(45.0, kotlin.math.ln(1.0 + catVal) * 14.0)
            } else if (catVal < 0.0) {
                personalScore += maxOf(-25.0, catVal * 3.5)
            }
        }

        // 2. రిపోర్టర్ ఆధారంగా స్కోర్
        if (post.reporter.id.isNotBlank()) {
            val repVal = (reporterScores[post.reporter.id] ?: 0) * 1.5
            personalScore += repVal.coerceIn(-10.0, 15.0)
        }

        // 3. కీవర్డ్స్ (Tags) ఆధారంగా స్కోర్
        post.tags.filter { !isNonTopicalCategory(it) }.forEach { tag ->
            val tagVal = (tagScores[tag] ?: 0) * 2.0
            personalScore += tagVal.coerceIn(-10.0, 15.0)
        }

        // 4. వ్యక్తులు (People) ఆధారంగా స్కోర్
        post.entities.people.forEach { person ->
            val pVal = (peopleScores[person] ?: 0) * 2.5
            personalScore += pVal.coerceIn(-10.0, 18.0)
        }

        // 5. సంస్థలు (Organizations) ఆధారంగా స్కోర్
        post.entities.organizations.forEach { org ->
            val oVal = (organizationScores[org] ?: 0) * 2.0
            personalScore += oVal.coerceIn(-10.0, 15.0)
        }

        // 6. ప్రాంతం (Location) ఆధారంగా స్కోర్
        post.entities.locations.forEach { loc ->
            val lVal = (locationScores[loc] ?: 0) * 1.2
            personalScore += lVal.coerceIn(-8.0, 12.0)
        }

        return personalScore
    }

    /**
     * ఒక వార్తా పోస్ట్ యొక్క యూజర్ ఆసక్తి + ఎడిటోరియల్ నాణ్యత (Relevance Score) లెక్కిస్తుంది.
     * - యాక్టివ్ యూజర్లకు వారి వ్యక్తిగత ఆసక్తులే ప్రధాన ప్రాధాన్యత పొందుతాయి.
     * - కొత్త యూజర్లకు (Cold Start) రాజకీయం/సినిమా సున్నితమైన ఎడిటోరియల్ ప్రాధాన్యత ఇస్తాయి.
     */
    fun calculateRelevanceScore(post: NewsPost): Double {
        val profile = getInterestProfile()
        var score = calculateUserInterestScore(post)

        // 🎯 1b. ఎడిటోరియల్ ప్రాధాన్యత బోనస్:
        // కొత్త యూజర్లకు (cold start) రాజకీయం/సినిమా స్పష్టమైన ప్రాధాన్యత ఇస్తాయి;
        // ఆసక్తులు ఏర్పడిన యూజర్లకు వారి నిజమైన ఆసక్తులను అణచివేయకుండా స్వల్ప టై-బ్రేకర్‌గా మాత్రమే పనిచేస్తుంది.
        val rawPriorityBonus = getCategoryPriorityBonus(post)
        val effectiveEditorialBonus = if (profile.hasEstablishedInterests) {
            when (rawPriorityBonus) {
                BONUS_POLITICS_POINTS -> 6.0
                BONUS_CINEMA_POINTS -> 4.0
                else -> 0.0
            }
        } else {
            when (rawPriorityBonus) {
                BONUS_POLITICS_POINTS -> 18.0
                BONUS_CINEMA_POINTS -> 12.0
                else -> 0.0
            }
        }
        score += effectiveEditorialBonus

        // 7. 🔥 POPULARITY & EDITORIAL QUALITY BOOST (log-scaled so viral posts boost fairly without drowning interests)
        val rawEngagement = (post.likes * 2.0) + (post.shares * 3.0) + (post.comments * 1.5)
        val engagementBoost = (kotlin.math.ln(1.0 + maxOf(0.0, rawEngagement)) * 4.0) + (if (post.isSpecialStory) 18.0 else 0.0)
        score += engagementBoost

        // 8. 🌟 EDITORIAL QUALITY & IMPORTANCE SCORE (0 - 10 scale)
        val qualityScoreVal = post.qualityScore.coerceIn(0.0, 10.0)
        val qualityWeight = (qualityScoreVal - 5.0) * 3.5
        score += qualityWeight

        // తాజా వార్తలకు ప్రాధాన్యత (Recency Decay) - 28 hours half-life
        val hoursOld = maxOf(0.0, (System.currentTimeMillis() - post.timestamp) / (1000.0 * 60 * 60))
        val recencyMultiplier = Math.exp(-hoursOld / 28.0)

        // సమయ ఆధారిత ప్రాధాన్యత (Time of Day Multiplier)
        val timeMultiplier = getTimeOfDayMultiplier(post)

        return if (score >= 0) {
            ((score * (0.4 + 0.6 * recencyMultiplier)) + (8.0 * recencyMultiplier)) * timeMultiplier
        } else {
            // నెగెటివ్ స్కోర్ ఉన్నప్పుడు స్థిరమైన పెనాల్టీ ఉండాలి
            score * (1.8 - 0.8 * recencyMultiplier)
        }
    }

    private fun saveToPrefs() {
        val now = System.currentTimeMillis()
        if (now - lastSaveToPrefsTime < PREFS_THROTTLE_MS) return // throttled
        lastSaveToPrefsTime = now
        val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        
        // Use local copies for JSON serialization to prevent ConcurrentModificationException 
        // if the maps are updated while Gson is iterating over them.
        val categoryCopy = HashMap(categoryScores)
        val reporterCopy = HashMap(reporterScores)
        val tagCopy = HashMap(tagScores)
        val peopleCopy = HashMap(peopleScores)
        val organizationCopy = HashMap(organizationScores)
        val locationCopy = HashMap(locationScores)

        val editor = prefs.edit()
        editor.putString(KEY_CATEGORY_SCORES, Gson().toJson(categoryCopy))
        editor.putString(KEY_REPORTER_SCORES, Gson().toJson(reporterCopy))
        editor.putString(KEY_TAG_SCORES, Gson().toJson(tagCopy))
        editor.putString(KEY_PEOPLE_SCORES, Gson().toJson(peopleCopy))
        editor.putString(KEY_ORGANIZATION_SCORES, Gson().toJson(organizationCopy))
        editor.putString(KEY_LOCATION_SCORES, Gson().toJson(locationCopy))
        editor.apply()
    }

    private fun loadFromPrefs() {
        val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val gson = Gson()
        
        fun loadMap(key: String, targetMap: ConcurrentHashMap<String, Int>) {
            try {
                val json = prefs.getString(key, null)
                if (json != null) {
                    val type = object : TypeToken<MutableMap<String, Int>>() {}.type
                    val savedMap: MutableMap<String, Int> = gson.fromJson(json, type)
                    targetMap.putAll(savedMap)
                }
            } catch (e: Exception) { }
        }

        loadMap(KEY_CATEGORY_SCORES, categoryScores)
        loadMap(KEY_REPORTER_SCORES, reporterScores)
        loadMap(KEY_TAG_SCORES, tagScores)
        loadMap(KEY_PEOPLE_SCORES, peopleScores)
        loadMap(KEY_ORGANIZATION_SCORES, organizationScores)
        loadMap(KEY_LOCATION_SCORES, locationScores)
        pruneAllMapsToCaps()

        // Keep categoryScores clean for new installs/guests so cold-start editorial diversity
        // works naturally and real reading interests personalize the feed immediately without
        // having to overcome artificial baseline scores.

        if (prefs.contains(KEY_LAST_NOTIF_PERMISSION)) {
            lastNotifPermissionStatus = prefs.getBoolean(KEY_LAST_NOTIF_PERMISSION, false)
        }
    }
}
