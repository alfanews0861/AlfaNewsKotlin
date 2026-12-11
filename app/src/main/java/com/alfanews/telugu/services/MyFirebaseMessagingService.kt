package com.alfanews.telugu.services

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.text.Html
import android.text.TextUtils
import android.util.Log
import androidx.core.app.NotificationCompat
import com.alfanews.telugu.MainActivity
import com.alfanews.telugu.R
import com.alfanews.telugu.utils.NotificationHelper
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.alfanews.telugu.services.NotificationActionReceiver
import coil3.SingletonImageLoader
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import kotlinx.coroutines.cancel
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.tasks.await

/**
 * ఫైర్‌బేస్ క్లౌడ్ మెసేజింగ్ (FCM) ద్వారా నోటిఫికేషన్లను స్వీకరించడానికి మరియు 
 * ప్రదర్శించడానికి ఉపయోగించే సర్వీస్.
 */
class MyFirebaseMessagingService : FirebaseMessagingService() {

    private val exceptionHandler = CoroutineExceptionHandler { _, throwable ->
        Log.e("MyFirebaseMsgService", "Unhandled coroutine error in FCM service", throwable)
    }
    private val serviceScope = CoroutineScope(kotlinx.coroutines.SupervisorJob() + Dispatchers.IO + exceptionHandler)

    /**
     * అప్లికేషన్‌లో ఉపయోగించే నోటిఫికేషన్ ఛానెల్‌ల రకాలు.
     */
    private enum class AppNotificationChannel(val id: String, val channelName: String, val importance: Int) {
        GENERAL("general_news_v2", "General News", NotificationManager.IMPORTANCE_HIGH),
        GENERAL_LEGACY("general_news", "General News (Legacy)", NotificationManager.IMPORTANCE_HIGH),
        BREAKING("breaking_news", "Breaking News", NotificationManager.IMPORTANCE_HIGH),
        LOCAL("local_news_v2", "Local News", NotificationManager.IMPORTANCE_HIGH),
        LOCAL_LEGACY("local_news", "Local News (Legacy)", NotificationManager.IMPORTANCE_HIGH),
        WEATHER("weather_alerts", "Weather Alerts", NotificationManager.IMPORTANCE_HIGH),
        ADMIN("admin_alerts", "Admin Alerts", NotificationManager.IMPORTANCE_HIGH)
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
        subscribeToDefaultTopics()
    }

    /**
     * కొత్త నోటిఫికేషన్ సందేశం వచ్చినప్పుడు ఈ పద్ధతి పిలవబడుతుంది.
     */
    override fun onMessageReceived(remoteMessage: RemoteMessage) {
        super.onMessageReceived(remoteMessage)

        val title = remoteMessage.data["htmlTitle"] ?: remoteMessage.data["title"] ?: remoteMessage.notification?.title
        val body = remoteMessage.data["body"] ?: remoteMessage.notification?.body
        val actionUrl = remoteMessage.data["actionUrl"]
        val rawImageUrl = remoteMessage.data["imageUrl"] ?: remoteMessage.data["image"] ?: remoteMessage.notification?.imageUrl?.toString()
        // 🛡️ Zero-Cost Edge Cache Proxy Interceptor:
        // Ensures direct Firebase Storage URLs are routed through Cloudflare edge (wsrv.nl)
        // Eliminates 100% of repetitive Firebase Storage egress bandwidth costs
        val imageUrl = if (!rawImageUrl.isNullOrBlank() &&
            (rawImageUrl.contains("firebasestorage.googleapis.com") || rawImageUrl.contains("firebasestorage.app") || rawImageUrl.contains("storage.googleapis.com")) &&
            !rawImageUrl.contains("wsrv.nl")) {
            "https://wsrv.nl/?url=${Uri.encode(rawImageUrl)}&w=640&output=webp&q=75"
        } else {
            rawImageUrl
        }
        val rawChannelId = remoteMessage.data["channelId"] ?: remoteMessage.notification?.channelId ?: AppNotificationChannel.GENERAL.id
        val channelId = when (rawChannelId) {
            "general_news" -> AppNotificationChannel.GENERAL.id
            "local_news" -> AppNotificationChannel.LOCAL.id
            else -> rawChannelId
        }
        val isSilent = remoteMessage.data["silent"] == "true"
        val badgeCount = remoteMessage.data["badge"]?.toIntOrNull() 
            ?: remoteMessage.data["unreadCount"]?.toIntOrNull() 
            ?: if (remoteMessage.data["type"] == "REPORTER_MESSAGE" || remoteMessage.data["type"] == "REPORTER_BROADCAST") 1 else 0

        try {
            val bundle = android.os.Bundle().apply {
                putString("channel_id", channelId)
                if (!actionUrl.isNullOrBlank()) putString("action_url", actionUrl)
            }
            AnalyticsService.logAnalyticsEvent("notification_received", bundle)
        } catch (e: Exception) { }

        // 🛡️ DISTRICT GATEKEEPER:
        // ఒకవేళ ఇది జిల్లా వార్త అయితే, అది యూజర్ ఎంచుకున్న ప్రస్తుత జిల్లాకు సంబంధించినదా కాదా అని తనిఖీ చేస్తాము.
        // వేరే జిల్లా వార్త అయితే సైలెంట్‌గా డ్రాప్ చేసి, ఆ టాపిక్ నుండి తక్షణమే అన్‌సబ్‌స్క్రయిబ్ చేస్తాము.
        val notifDistrict = remoteMessage.data["district"]
        val newsType = remoteMessage.data["newsType"]
        val fromTopic = remoteMessage.from?.removePrefix("/topics/") ?: ""
        val isDistrictNews = newsType == "DISTRICT" || 
                             channelId == AppNotificationChannel.LOCAL.id || 
                             fromTopic.startsWith("district_")

        if (isDistrictNews) {
            val prefs = PreferenceManager.getInstance(applicationContext)
            val rawUserDistrict = prefs.getEffectiveDistrict() ?: prefs.userDistrict
            val canonicalUserDistrict = if (!rawUserDistrict.isNullOrBlank()) {
                NotificationHelper.getCanonicalDistrict(rawUserDistrict)
            } else {
                null
            }
            val canonicalNotifDistrict = if (!notifDistrict.isNullOrBlank()) {
                NotificationHelper.getCanonicalDistrict(notifDistrict)
            } else {
                null
            }
            val expectedDistrictTopic = if (!canonicalUserDistrict.isNullOrBlank()) {
                NotificationHelper.getTopicName("district", canonicalUserDistrict)
            } else {
                null
            }

            // Foreign district topic నుండి వస్తే auto-unsubscribe చేసి డ్రాప్ చేస్తాము
            if (fromTopic.startsWith("district_") && expectedDistrictTopic != null && fromTopic != expectedDistrictTopic) {
                Log.w("MyFirebaseMsgService", "Foreign district topic message dropped: $fromTopic (user is in $expectedDistrictTopic). Auto-unsubscribing...")
                serviceScope.launch {
                    try { FirebaseMessaging.getInstance().unsubscribeFromTopic(fromTopic).await() } catch (e: Exception) {}
                }
                return
            }

            // క్యానానికల్ జిల్లా పేర్లను పోల్చి (ఉదా: విజయవాడ == ఎన్టీఆర్) వేరే జిల్లా వార్త మాత్రమే డ్రాప్ చేస్తాము
            if (!canonicalNotifDistrict.isNullOrBlank() && !canonicalUserDistrict.isNullOrBlank() && canonicalNotifDistrict != canonicalUserDistrict) {
                Log.w("MyFirebaseMsgService", "Foreign district news dropped: $canonicalNotifDistrict (user is in $canonicalUserDistrict)")
                if (fromTopic.startsWith("district_")) {
                    serviceScope.launch {
                        try { FirebaseMessaging.getInstance().unsubscribeFromTopic(fromTopic).await() } catch (e: Exception) {}
                    }
                }
                return
            }
        }

        val slotTag = remoteMessage.data["slotTag"]
        val payloadNewsId = remoteMessage.data["newsId"]
        sendNotification(title ?: "Alfa News", body ?: "", channelId, actionUrl, imageUrl, badgeCount, isSilent, payloadNewsId, slotTag)
    }

    /**
     * కొత్త టోకెన్ సృష్టించబడినప్పుడు ఈ పద్ధతి పిలవబడుతుంది.
     */
    override fun onNewToken(token: String) {
        super.onNewToken(token)
        // Token refresh అయినప్పుడు old topics lost అవుతాయి.
        // reSubscribeToAllTopics() చేస్తే delivery continuity maintain అవుతుంది.
        reSubscribeToAllTopics()
        saveTokenToFirestore(token)
    }

    /**
     * FCM టోకెన్‌ను ఫైర్‌స్టోర్ (Firestore) డేటాబేస్‌లో సేవ్ చేస్తుంది.
     * రిజిస్టర్డ్ మరియు గెస్ట్ యూజర్లు ఇద్దరికీ ఇది పనిచేస్తుంది.
     */
    private fun saveTokenToFirestore(token: String) {
        val uid = FirebaseService.auth.currentUser?.uid
        val db = FirebaseService.db
        
        if (uid != null) {
            // రిజిస్టర్డ్ యూజర్ కోసం
            serviceScope.launch {
                try {
                    db.collection("users").document(uid)
                        .update(
                            "fcmToken", token,
                            "fcmTokens", com.google.firebase.firestore.FieldValue.arrayUnion(token)
                        ).await()
                } catch (e: Exception) {
                    if (e is com.google.firebase.firestore.FirebaseFirestoreException &&
                        e.code == com.google.firebase.firestore.FirebaseFirestoreException.Code.NOT_FOUND
                    ) {
                        val data = mapOf(
                            "role" to "SUBSCRIBER",
                            "fcmToken" to token,
                            "fcmTokens" to listOf(token),
                            "notificationsEnabled" to true,
                            "pushEnabled" to true
                        )
                        db.collection("users").document(uid).set(data, com.google.firebase.firestore.SetOptions.merge()).await()
                    }
                }
            }
        } else {
            // గెస్ట్ యూజర్ (Anonymous) కోసం - 'anonymous_devices' లో సేవ్ చేస్తాం
            serviceScope.launch {
                try {
                    val prefs = PreferenceManager.getInstance(applicationContext)
                    val installId = prefs.getOrCreateInstallId()
                    val guestData = mutableMapOf<String, Any>(
                        "fcmToken" to token,
                        "installId" to installId,
                        "isAnonymous" to true,
                        "notificationsEnabled" to true,
                        "pushEnabled" to true,
                        "lastActive" to com.google.firebase.firestore.FieldValue.serverTimestamp(),
                        "platform" to "android",
                        "appVersion" to com.alfanews.telugu.BuildConfig.VERSION_NAME
                    )
                    prefs.selectedDistrict?.let { guestData["district"] = it }
                    prefs.detectedDistrict?.let { guestData["detectedDistrict"] = it }
                    prefs.localPlace?.let { guestData["place"] = it }
                    prefs.referredBy?.let { ref ->
                        if (ref.isNotEmpty()) {
                            guestData["referredBy"] = ref
                        }
                    }
                    val tokenId = token.take(30).replace("/", "_") 
                    db.collection("anonymous_devices").document(tokenId).set(guestData, com.google.firebase.firestore.SetOptions.merge()).await()
                } catch (e: Exception) {
                    Log.e("MyFirebaseMsgService", "Failed to save guest token", e)
                }
            }
        }
    }

    /**
     * ముఖ్యమైన టాపిక్‌లకు (Topics) సభ్యత్వం పొందుతుంది, తద్వారా ఆ టాపిక్ నోటిఫికేషన్లు అందుతాయి.
     */
    private fun subscribeToDefaultTopics() {
        val prefs = PreferenceManager.getInstance(applicationContext)
        if (!prefs.isNotificationsEnabled) return

        serviceScope.launch {
            try {
                // AP/TS users only: legacy all_users / breaking_news topics (syncDistrictTopic/syncEditionTopic enforces edition topics)
                val effectiveState = prefs.getEffectiveStateCode()
                val isLegacyTelugu = effectiveState == StateCode.AP || effectiveState == StateCode.TS
                if (isLegacyTelugu) {
                    FirebaseMessaging.getInstance().subscribeToTopic("all_users").await()
                    FirebaseMessaging.getInstance().subscribeToTopic("breaking_news").await()
                } else {
                    FirebaseMessaging.getInstance().unsubscribeFromTopic("all_users").await()
                    FirebaseMessaging.getInstance().unsubscribeFromTopic("breaking_news").await()
                }

                // ✅ కేవలం యూజర్ ప్రస్తుత జిల్లాకు మాత్రమే సబ్‌స్క్రయిబ్ చేయడం (సురక్షిత సింక్ & క్లీనప్)
                val effectiveDistrict = prefs.getEffectiveDistrict() ?: prefs.userDistrict
                NotificationHelper.syncDistrictTopic(applicationContext, effectiveDistrict)

                // ✅ HYPER-LOCAL WEATHER: GPS grid topic (0.1° ≈ 10km cell)
                // User GPS coordinates prefs లో save అయి ఉంటే grid topic subscribe చేస్తాం.
                // ఇది district-wide alert కాదు — exact 10km area మాత్రమే.
                val lat = prefs.lastLat
                val lon = prefs.lastLon
                if (lat != 0.0 && lon != 0.0) {
                    val gridTopic = getWeatherGridTopic(lat, lon)
                    FirebaseMessaging.getInstance().subscribeToTopic(gridTopic).await()
                    // Save grid key to prefs for unsubscribe on token refresh
                    prefs.weatherGridTopic = gridTopic
                    Log.d("MyFirebaseMsgService", "Subscribed to weather grid topic: $gridTopic")

                    // active_weather_grids doc లో gridKey: true నమోదు చేయడం (backend dynamic checking కోసం)
                    try {
                        val gridMap = mapOf(gridTopic to true)
                        FirebaseService.db.collection("settings").document("active_weather_grids")
                            .set(gridMap, com.google.firebase.firestore.SetOptions.merge()).await()
                        Log.d("MyFirebaseMsgService", "Registered $gridTopic in active_weather_grids")
                    } catch (e: Exception) {
                        Log.w("MyFirebaseMsgService", "Failed to register active weather grid", e)
                    }

                    // Firestore users doc లో GPS save చేయడం (logged-in users కి)
                    val uid = FirebaseService.auth.currentUser?.uid
                    if (uid != null) {
                        try {
                            FirebaseService.db.collection("users").document(uid)
                                .update(
                                    "weatherLat", lat,
                                    "weatherLon", lon,
                                    "weatherGridKey", gridTopic
                                ).await()
                        } catch (e: Exception) {
                            Log.w("MyFirebaseMsgService", "Could not save weather GPS to Firestore", e)
                        }
                    }
                } else if (!effectiveDistrict.isNullOrBlank()) {
                    // GPS లేకపోతే old district weather topic fallback
                    val weatherAlertTopic = NotificationHelper.getTopicName("weather_alert", effectiveDistrict)
                    FirebaseMessaging.getInstance().subscribeToTopic(weatherAlertTopic).await()
                    Log.d("MyFirebaseMsgService", "Fallback: subscribed to district weather topic: $weatherAlertTopic")
                }

                Log.d("MyFirebaseMsgService", "Subscribed to default topics")
            } catch (e: Exception) {
                Log.e("MyFirebaseMsgService", "Failed to subscribe to topics", e)
            }
        }
    }

    /**
     * Token refresh అయినప్పుడు అన్ని topics ను re-subscribe చేస్తుంది.
     */
    private fun reSubscribeToAllTopics() {
        val prefs = PreferenceManager.getInstance(applicationContext)
        serviceScope.launch {
            try {
                // Step 1: stale subscriptions unsubscribe
                FirebaseMessaging.getInstance().unsubscribeFromTopic("all_users").await()
                FirebaseMessaging.getInstance().unsubscribeFromTopic("breaking_news").await()

                val effectiveDistrict = prefs.getEffectiveDistrict() ?: prefs.userDistrict
                val currentSubscribedTopic = prefs.subscribedDistrictTopic
                if (!currentSubscribedTopic.isNullOrBlank()) {
                    FirebaseMessaging.getInstance().unsubscribeFromTopic(currentSubscribedTopic).await()
                }
                if (!effectiveDistrict.isNullOrBlank()) {
                    val oldWeatherTopic = NotificationHelper.getTopicName("weather_alert", effectiveDistrict)
                    FirebaseMessaging.getInstance().unsubscribeFromTopic(oldWeatherTopic).await()
                }

                // ✅ OLD grid topic unsubscribe (token refresh తర్వాత re-subscribe చేస్తాం)
                val oldGridTopic = prefs.weatherGridTopic
                if (!oldGridTopic.isNullOrBlank()) {
                    FirebaseMessaging.getInstance().unsubscribeFromTopic(oldGridTopic).await()
                    Log.d("MyFirebaseMsgService", "Unsubscribed from old grid topic: $oldGridTopic")
                }

                // Step 2: Old category topics unsubscribe
                prefs.subscribedCategoryTopics.forEach { oldTopic ->
                    FirebaseMessaging.getInstance().unsubscribeFromTopic(oldTopic).await()
                }
                prefs.subscribedCategoryTopics = emptySet()

                // Step 3: Fresh subscribe
                subscribeToDefaultTopics()
                Log.d("MyFirebaseMsgService", "Re-subscribed to all topics after token refresh")
            } catch (e: Exception) {
                Log.e("MyFirebaseMsgService", "reSubscribeToAllTopics failed", e)
                subscribeToDefaultTopics()
            }
        }
    }

    /**
     * User చదివిన categories బట్టి FCM category topics subscribe/unsubscribe చేస్తుంది.
     * Top 3 preferred categories కి subscribe చేస్తాం.
     * ఈ method ను news detail screen లో కూడా call చేయవచ్చు.
     */
    fun updateCategorySubscriptions(prefs: PreferenceManager = PreferenceManager.getInstance(applicationContext)) {
        Companion.updateCategorySubscriptions(prefs)
    }

    companion object {
        fun updateCategorySubscriptions(prefs: PreferenceManager) {
            CoroutineScope(Dispatchers.IO).launch {
                try {
                    val effectiveState = prefs.getEffectiveStateCode()
                    val isLegacyTelugu = effectiveState == StateCode.AP || effectiveState == StateCode.TS
                    val currentTopics = prefs.subscribedCategoryTopics

                    // Category topics currently dispatch Telugu headlines from `news`; keep expansion states on edition topics only.
                    if (!isLegacyTelugu) {
                        currentTopics.forEach { oldTopic ->
                            try { FirebaseMessaging.getInstance().unsubscribeFromTopic(oldTopic).await() } catch (_: Exception) {}
                        }
                        prefs.subscribedCategoryTopics = emptySet()
                        return@launch
                    }

                    // Single source of truth: Top 2 categories matching MainViewModel (prevents overwrite churn)
                    val topCategories = prefs.getTopCategories(2)
                    val newTopics = topCategories
                        .mapNotNull { CATEGORY_TOPIC_MAP[it] }
                        .toSet()

                    // Unsubscribe తీసేసిన topics
                    (currentTopics - newTopics).forEach { oldTopic ->
                        FirebaseMessaging.getInstance().unsubscribeFromTopic(oldTopic).await()
                        Log.d("MyFirebaseMsgService", "Unsubscribed from category: $oldTopic")
                    }

                    // కొత్త topics subscribe
                    (newTopics - currentTopics).forEach { newTopic ->
                        FirebaseMessaging.getInstance().subscribeToTopic(newTopic).await()
                        Log.d("MyFirebaseMsgService", "Subscribed to category: $newTopic")
                    }

                    // Save updated set
                    prefs.subscribedCategoryTopics = newTopics
                    Log.d("MyFirebaseMsgService", "Category topics updated: $newTopics")
                } catch (e: Exception) {
                    Log.e("MyFirebaseMsgService", "updateCategorySubscriptions failed", e)
                }
            }
        }
        /**
         * Telugu category → FCM topic name mapping.
         * Backend notification_engine.ts లో getCategoryTopic() తో exactly match అవుతుంది.
         */
        val CATEGORY_TOPIC_MAP = mapOf(
            "రాజకీయం"    to "cat_politics",
            "వినోదం"     to "cat_cinema",
            "క్రైమ్"     to "cat_crime",
            "క్రీడలు"    to "cat_sports",
            "వ్యాపారం"   to "cat_business",
            "టెక్నాలజీ" to "cat_technology",
            "ఆరోగ్యం"   to "cat_health",
            "విద్య"      to "cat_education",
            "భక్తి"      to "cat_spiritual",
            "వ్యవసాయం"  to "cat_agriculture",
            "జాతీయం"    to "cat_national",
            "ప్రపంచం"   to "cat_international",
            "జీవనశైలి"  to "cat_lifestyle"
        )

        /**
         * GPS coordinates ను 0.1° grid cell కి round చేసి FCM topic name generate చేస్తుంది.
         * Backend auto_content_handler.ts లో getWeatherGridTopic() తో exactly match అవుతుంది.
         *
         * Example: lat=14.44, lon=79.98
         *   → latKey = round(14.44 × 10) = 144
         *   → lonKey = round(79.98 × 10) = 800
         *   → topic: "weather_grid_144_800"
         *
         * ఇది ≈10km × 10km area ను cover చేస్తుంది.
         * ఆ area లో ఉన్న అందరు users కి ఒకే topic subscribe అవుతుంది.
         */
        fun getWeatherGridTopic(lat: Double, lon: Double): String {
            val latKey = Math.round(lat * 10)  // 14.44 → 144
            val lonKey = Math.round(lon * 10)  // 79.98 → 800
            return "weather_grid_${latKey}_${lonKey}"
        }
    }

    /**
     * ఆండ్రాయిడ్ 8.0 (Oreo) మరియు అంతకంటే పై వెర్షన్ల కోసం నోటిఫికేషన్ ఛానెల్‌లను సృష్టిస్తుంది.
     */
    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            AppNotificationChannel.entries.forEach { channelInfo ->
                val channel = NotificationChannel(
                    channelInfo.id,
                    channelInfo.channelName,
                    channelInfo.importance
                ).apply {
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 250, 100, 250)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                }
                notificationManager.createNotificationChannel(channel)
            }
        }
    }

    /**
     * డీఫాల్ట్ బ్రాండెడ్ లార్జ్ ఐకాన్ (AlfaNews App Icon).
     * వార్తకు ఇమేజ్ లేకపోయినా Way2News లాగా ప్రతి నోటిఫికేషన్ కూడా కార్డులా పెద్ద సైజులో కనిపించేందుకు తోడ్పడుతుంది.
     */
    private fun getDefaultLargeIcon(): Bitmap? {
        return try {
            BitmapFactory.decodeResource(resources, R.drawable.app_icon_new)
        } catch (e: Exception) {
            null
        }
    }

    /**
     * నోటిఫికేషన్ టైటిల్ మరియు బాడీని HTML కలరింగ్ మరియు రామభద్ర ఫాంట్‌తో ఫార్మాట్ చేస్తుంది.
     * మొదటి హుక్ లేదా ముఖ్య పదాన్ని ఎరుపు రంగు (#E53935) లో చూపిస్తుంది (బోల్డ్ లేకుండా).
     */
    private fun formatHtmlNotificationText(rawText: String, isTitle: Boolean = false): CharSequence {
        if (rawText.isBlank()) return ""

        val trimmed = rawText.trim()

        // ఇప్పటికే HTML ఉంటే బోల్డ్ ట్యాగ్‌లు తీసేసి నేరుగా పార్స్ చేస్తాం ("bold vaddu")
        if (trimmed.contains("<font") || trimmed.contains("<span") || trimmed.contains("<b") || trimmed.contains("<strong")) {
            val withoutBold = trimmed
                .replace("<b>", "", ignoreCase = true)
                .replace("</b>", "", ignoreCase = true)
                .replace("<strong>", "", ignoreCase = true)
                .replace("</strong>", "", ignoreCase = true)
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                Html.fromHtml(withoutBold, Html.FROM_HTML_MODE_LEGACY)
            } else {
                @Suppress("DEPRECATION")
                Html.fromHtml(withoutBold)
            }
        }

        val htmlFormatted = if (isTitle) {
            // టైటిల్ అయితే: మొదటి హుక్/కీవర్డ్‌ను ఎరుపు రంగులోకి (#E53935) మారుస్తాం, రామభద్ర ఫాంట్, బోల్డ్ లేదు
            val delimiter = when {
                trimmed.contains("..") -> ".."
                trimmed.contains(":") -> ":"
                trimmed.contains(" - ") -> " - "
                else -> null
            }

            if (delimiter != null) {
                val idx = trimmed.indexOf(delimiter)
                val prefix = trimmed.substring(0, idx + delimiter.length)
                val suffix = trimmed.substring(idx + delimiter.length)
                "<font color=\"#E53935\" face=\"ramabhadra\">${TextUtils.htmlEncode(prefix)}</font><font face=\"ramabhadra\">${TextUtils.htmlEncode(suffix)}</font>"
            } else {
                val words = trimmed.split(Regex("\\s+"))
                if (words.size > 2) {
                    val prefix = words.take(2).joinToString(" ")
                    val suffix = " " + words.drop(2).joinToString(" ")
                    "<font color=\"#E53935\" face=\"ramabhadra\">${TextUtils.htmlEncode(prefix)}</font><font face=\"ramabhadra\">${TextUtils.htmlEncode(suffix)}</font>"
                } else {
                    "<font color=\"#E53935\" face=\"ramabhadra\">${TextUtils.htmlEncode(trimmed)}</font>"
                }
            }
        } else {
            // బాడీ అయితే: పూర్తి టెక్స్ట్‌కు ramabhadra ఫాంట్ మాత్రమే అప్లై చేస్తాం
            "<font face=\"ramabhadra\">${TextUtils.htmlEncode(trimmed)}</font>"
        }

        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            Html.fromHtml(htmlFormatted, Html.FROM_HTML_MODE_LEGACY)
        } else {
            @Suppress("DEPRECATION")
            Html.fromHtml(htmlFormatted)
        }
    }

    /**
     * సిస్టమ్ ట్రేలో నోటిఫికేషన్‌ను ప్రదర్శిస్తుంది.
     * 
     * @param title నోటిఫికేషన్ శీర్షిక.
     * @param messageBody నోటిఫికేషన్ సందేశం.
     * @param channelId ఛానెల్ ID.
     * @param actionUrl నోటిఫికేషన్ క్లిక్ చేసినప్పుడు తెరవవలసిన URL (ఉంటే).
     * @param imageUrl నోటిఫికేషన్‌లో చూపించాల్సిన చిత్రం URL.
     */
    private fun sendNotification(
        title: String,
        messageBody: String,
        channelId: String,
        actionUrl: String?,
        imageUrl: String?,
        badgeCount: Int = 0,
        isSilent: Boolean = false,
        payloadNewsId: String? = null,
        slotTag: String? = null
    ) {
        // ✅ FIX: Run synchronously inside onMessageReceived() on IO dispatcher (with strict 2.5s image cap)
        // so Android OS / OEM Doze kills NEVER terminate the service before notificationManager.notify() fires.
        runBlocking(Dispatchers.IO) {
            try {
                // 🌙 Client-side Quiet Hours Guard (11:00 PM - 6:00 AM IST):
                val currentHour = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Asia/Kolkata")).get(java.util.Calendar.HOUR_OF_DAY)
                val isQuietHours = currentHour >= 23 || currentHour < 6
                val isEmergency = channelId == AppNotificationChannel.BREAKING.id &&
                    listOf("భూకంపం", "తుఫాను", "వరదలు", "సునామి", "భారీ విపత్తు", "ఎమర్జెన్సీ").any { title.contains(it) || messageBody.contains(it) }

                if (isQuietHours && !isEmergency && channelId != AppNotificationChannel.ADMIN.id) {
                    Log.d("MyFirebaseMsgService", "Quiet hours active (hour $currentHour). Suppressing late-night notification presentation.")
                    return@runBlocking
                }

                // 🛡️ ZERO-FLOODING STABLE NOTIFICATION IDs (Way2News Slot Architecture)
                val notificationId = when (channelId) {
                    AppNotificationChannel.BREAKING.id -> 1001
                    AppNotificationChannel.LOCAL.id -> 1002
                    AppNotificationChannel.WEATHER.id -> 1003
                    AppNotificationChannel.ADMIN.id -> (System.currentTimeMillis() and 0x7fffffffL).toInt()
                    else -> 1000
                }
                val newsId = payloadNewsId?.takeIf { it.isNotBlank() }
                    ?: Uri.parse(actionUrl ?: "").lastPathSegment
                    ?: ""

                val styledTitle = formatHtmlNotificationText(title, isTitle = true)
                val styledBody = formatHtmlNotificationText(messageBody, isTitle = false)
                val defaultLargeIcon = getDefaultLargeIcon()

                // 1. ప్రధాన క్లిక్ యాక్షన్: వార్తను చదవడం
                val intent = Intent(this@MyFirebaseMessagingService, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    if (!actionUrl.isNullOrBlank()) {
                        data = Uri.parse(actionUrl)
                        putExtra("actionUrl", actionUrl)
                    }
                    if (newsId.isNotBlank()) {
                        putExtra("newsId", newsId)
                    }
                }

                val pendingIntent = PendingIntent.getActivity(
                    this@MyFirebaseMessagingService,
                    notificationId,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                // 2. షేర్ బటన్ యాక్షన్ (Android 12+ Notification Trampoline Safe)
                val shareUrl = if (newsId.isNotBlank()) {
                    "https://alfanews.app/news/$newsId"
                } else {
                    actionUrl ?: "https://play.google.com/store/apps/details?id=com.alfanews.telugu"
                }
                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "text/plain"
                    putExtra(Intent.EXTRA_TEXT, shareUrl)
                    if (newsId.isNotEmpty()) {
                        putExtra("newsId", newsId)
                    }
                }
                val chooserIntent = Intent.createChooser(sendIntent, "వార్తను షేర్ చేయండి")
                val sharePendingIntent = PendingIntent.getActivity(
                    this@MyFirebaseMessagingService,
                    notificationId + 1,
                    chooserIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                // 🖼️ Rich Notification: 2.5s strict timeout so notification posts reliably even on slow cellular
                var bitmap: Bitmap? = null
                if (!imageUrl.isNullOrBlank()) {
                    try {
                        withTimeoutOrNull(2500L) {
                            val request = ImageRequest.Builder(this@MyFirebaseMessagingService)
                                .data(imageUrl)
                                .size(1024, 512)
                                .allowHardware(false)
                                .diskCachePolicy(CachePolicy.ENABLED)
                                .memoryCachePolicy(CachePolicy.ENABLED)
                                .build()
                            val result = SingletonImageLoader.get(this@MyFirebaseMessagingService).execute(request)
                            if (result is SuccessResult) {
                                bitmap = result.image.toBitmap()
                            }
                        }
                    } catch (e: Exception) {
                        Log.e("MyFirebaseMsgService", "Coil image load failed, showing text-only notification", e)
                    }
                }

                val notificationBuilder = NotificationCompat.Builder(this@MyFirebaseMessagingService, channelId)
                    .setSmallIcon(R.drawable.app_icon_new)
                    .setContentTitle(styledTitle)
                    .setContentText(styledBody)
                    .setAutoCancel(true)
                    .setContentIntent(pendingIntent)
                    .setShowWhen(true)
                    .setWhen(System.currentTimeMillis())
                    .setPriority(if (isSilent) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_HIGH)
                    .addAction(R.drawable.ic_launcher_foreground, "చదవండి", pendingIntent)
                    .addAction(R.drawable.ic_launcher_foreground, "షేర్ చేయండి", sharePendingIntent)

                if (!isSilent) {
                    notificationBuilder.setDefaults(NotificationCompat.DEFAULT_ALL)
                } else {
                    notificationBuilder.setSilent(true)
                }

                if (badgeCount > 0) {
                    notificationBuilder.setNumber(badgeCount)
                }

                val largeIconBitmap = bitmap ?: defaultLargeIcon
                if (largeIconBitmap != null) {
                    notificationBuilder.setLargeIcon(largeIconBitmap)
                }

                if (bitmap != null) {
                    notificationBuilder.setStyle(
                        NotificationCompat.BigPictureStyle()
                            .bigPicture(bitmap)
                            .bigLargeIcon(null as Bitmap?)
                            .setBigContentTitle(styledTitle)
                            .setSummaryText(styledBody)
                    )
                } else {
                    notificationBuilder.setStyle(
                        NotificationCompat.BigTextStyle()
                            .setBigContentTitle(styledTitle)
                            .bigText(styledBody)
                    )
                }

                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                    val priority = if (channelId == AppNotificationChannel.BREAKING.id) {
                        NotificationCompat.PRIORITY_HIGH
                    } else {
                        NotificationCompat.PRIORITY_DEFAULT
                    }
                    notificationBuilder.priority = priority
                }

                val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                if (!slotTag.isNullOrBlank()) {
                    notificationManager.notify(slotTag, notificationId, notificationBuilder.build())
                } else {
                    notificationManager.notify(notificationId, notificationBuilder.build())
                }
            } catch (t: Throwable) {
                Log.e("MyFirebaseMsgService", "Error posting notification: ${t.message}", t)
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
    }
}
