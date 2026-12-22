package com.alfanews.telugu.utils

import android.content.Context
import android.content.SharedPreferences
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.models.ThemeMode
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/**
 * అప్లికేషన్ యొక్క [SharedPreferences]ని నిర్వహిస్తుంది.
 */
class PreferenceManager(context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences("alfa_news_prefs", Context.MODE_PRIVATE)

    private val _districtChanges = MutableSharedFlow<String?>(extraBufferCapacity = 64, onBufferOverflow = kotlinx.coroutines.channels.BufferOverflow.DROP_OLDEST)
    val districtChanges: SharedFlow<String?> = _districtChanges.asSharedFlow()

    init {
        try {
            val currentSelected = prefs.getString(KEY_SELECTED_DISTRICT, null)
            if (!currentSelected.isNullOrBlank() && !Constants.isSpecificDistrict(currentSelected)) {
                prefs.edit().remove(KEY_SELECTED_DISTRICT).apply()
            }
            val currentDetected = prefs.getString(KEY_DETECTED_DISTRICT, null)
            if (!currentDetected.isNullOrBlank() && !Constants.isSpecificDistrict(currentDetected)) {
                prefs.edit().remove(KEY_DETECTED_DISTRICT).apply()
            }
        } catch (_: Exception) {}
    }

    // Cache is preserved across app starts for instant display

    companion object {
        private const val KEY_LANGUAGE = "key_language"
        private const val KEY_THEME_MODE = "key_theme_mode"
        private const val KEY_SELECTED_STATE = "key_selected_state"
        private const val KEY_SELECTED_DISTRICT = "key_selected_district"
        private const val KEY_DETECTED_DISTRICT = "key_detected_district"
        private const val KEY_NEWS_INTERESTS = "key_news_interests"
        private const val KEY_SHOULD_SHOW_ONBOARDING = "key_should_show_onboarding"
        private const val KEY_APP_OPEN_COUNT = "key_app_open_count"
        private const val KEY_HAS_RATED = "key_has_rated"
        private const val KEY_RATING_DIALOG_SHOWN_COUNT = "key_rating_dialog_shown_count"
        private const val KEY_LAST_RATING_DIALOG_TIME = "key_last_rating_dialog_time"
        private const val KEY_NOTIFICATIONS_ENABLED = "key_notifications_enabled"
        private const val KEY_NOTIF_PROMPT_COUNT = "key_notif_prompt_count"
        private const val KEY_LAST_NOTIF_PROMPT_TIME = "key_last_notif_prompt_time"
        private const val KEY_STORAGE_LIMIT_MB = "key_storage_limit_mb"
        private const val KEY_IS_LEGACY_CACHE_CLEARED = "key_is_legacy_cache_cleared"
        private const val KEY_CACHE_VERSION = "key_cache_version"
        private const val KEY_LOCAL_PLACE = "key_local_place"
        private const val KEY_LAST_LAT = "key_last_lat"
        private const val KEY_LAST_LON = "key_last_lon"
        // ✅ FIX: New Double-precision keys (old Float keys lost precision)
        private const val KEY_LAST_LAT_D = "key_last_lat_double"
        private const val KEY_LAST_LON_D = "key_last_lon_double"
        private const val KEY_USER_ID = "key_user_id"
        private const val KEY_USER_NAME = "key_user_name"
        private const val KEY_USER_ROLE = "key_user_role"
        private const val KEY_USER_DISTRICT = "key_user_district"
        private const val KEY_SEEN_LOCAL_ADS = "key_seen_local_ads"
        private const val KEY_LOCAL_ADS_CACHE_PREFIX = "key_local_ads_cache_"
        private const val KEY_LOCAL_ADS_TS_PREFIX = "key_local_ads_ts_"
        private const val KEY_OCCUPIED_MANDALS_MAP_CACHE = "key_occupied_mandals_map_cache_v1"
        private const val KEY_OCCUPIED_MANDALS_MAP_TS = "key_occupied_mandals_map_ts_v1"
        private const val KEY_REFERRED_BY = "key_referred_by"
        private const val KEY_REFERRER_PROCESSED = "key_referrer_processed"
        private const val KEY_INSTALL_ID = "key_app_install_id"
        private const val KEY_CATEGORY_READ_COUNTS = "key_category_read_counts"  // JSON map of category→count
        private const val KEY_SUBSCRIBED_CATEGORIES = "key_subscribed_cat_topics" // Set of subscribed category topics
        private const val KEY_SUBSCRIBED_DISTRICT_TOPIC = "key_subscribed_district_topic" // User's single subscribed district topic
        private const val KEY_SUBSCRIBED_EDITION_TOPIC = "key_subscribed_edition_topic" // User's active state/language edition FCM topic
        private const val KEY_SUBSCRIBED_LANGUAGE_TOPIC = "key_subscribed_language_topic" // User's Pan-India national language breaking FCM topic (news_lang_<lang>)
        private const val KEY_HAS_CLEANED_STALE_DISTRICTS = "key_has_cleaned_stale_districts_v1" // One-time purge flag
        private const val KEY_WEATHER_GRID_TOPIC = "key_weather_grid_topic"        // Current weather grid FCM topic
        private const val KEY_STREAK_LAST_READ_DATE = "key_streak_last_read_date"
        private const val KEY_STREAK_CURRENT_DAYS = "key_streak_current_days"
        private const val KEY_STREAK_LONGEST_DAYS = "key_streak_longest_days"
        private const val KEY_STREAK_TOTAL_DAYS = "key_streak_total_days"
        private const val KEY_OPINION_VOTE_PREFIX = "key_opinion_vote_"
        private const val KEY_DETECTED_MANDAL = "key_detected_mandal"
        private const val KEY_SELECTED_MANDAL = "key_selected_mandal"
        private const val KEY_REGION_SETUP_DONE = "key_region_setup_done"
        private const val KEY_MANDAL_SCORES_PREFIX = "key_mandal_scores_"
        private const val KEY_LAST_LOCATION_DETECTION_TIME = "key_last_location_detection_time"
        private const val KEY_VC_WRITE_COUNTER = "key_vc_write_counter"
        private const val KEY_HOME_NEWS_CACHE = "key_home_news_cache_v2"
        private const val KEY_LOCAL_NEWS_CACHE_PREFIX = "key_local_news_cache_v2_"

        @Volatile
        private var INSTANCE: PreferenceManager? = null

        fun getInstance(context: Context): PreferenceManager {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: PreferenceManager(context).also { INSTANCE = it }
            }
        }
    }

    var language: Language
        get() = try {
            val langName = prefs.getString(KEY_LANGUAGE, null)
            if (langName == null && !isRegionSetupDone) {
                Language.ENGLISH
            } else {
                val parsed = if (langName != null) Language.fromCode(langName) else Language.TELUGU
                EditionRegistry.validateLanguageForState(getEffectiveStateCode(), parsed)
            }
        } catch (e: Exception) {
            if (!isRegionSetupDone) Language.ENGLISH
            else EditionRegistry.validateLanguageForState(getEffectiveStateCode(), Language.TELUGU)
        }
        set(value) {
            val validated = EditionRegistry.validateLanguageForState(getEffectiveStateCode(), value)
            prefs.edit().putString(KEY_LANGUAGE, validated.name).apply()
        }

    /** వినియోగదారు ఎంచుకున్న రాష్ట్రం (AP, TS, UP, PB, UK, GA, MN, HP, GJ) */
    var selectedState: StateCode?
        get() = StateCode.fromCode(prefs.getString(KEY_SELECTED_STATE, null))
        set(value) {
            prefs.edit().putString(KEY_SELECTED_STATE, value?.code).apply()
            if (value != null) {
                val currentLang = try {
                    Language.fromCode(prefs.getString(KEY_LANGUAGE, null))
                } catch (_: Exception) { null }
                val validLang = EditionRegistry.validateLanguageForState(value, currentLang)
                prefs.edit().putString(KEY_LANGUAGE, validLang.name).apply()
            }
        }

    fun getEffectiveStateCode(): StateCode {
        selectedState?.let { return it }
        val dist = prefs.getString(KEY_SELECTED_DISTRICT, null)
            ?: prefs.getString(KEY_USER_DISTRICT, null)
            ?: prefs.getString(KEY_DETECTED_DISTRICT, null)
        EditionRegistry.resolveStateCode(null, dist)?.let { return it }
        return StateCode.AP
    }

    var selectedMandal: String?
        get() = prefs.getString(KEY_SELECTED_MANDAL, null)?.takeIf { it.isNotBlank() }
        set(value) {
            val clean = value?.trim()?.takeIf { it.isNotEmpty() }
            prefs.edit().putString(KEY_SELECTED_MANDAL, clean).apply()
        }

    var isRegionSetupDone: Boolean
        get() = prefs.getBoolean(KEY_REGION_SETUP_DONE, false)
        set(value) {
            prefs.edit().putBoolean(KEY_REGION_SETUP_DONE, value).apply()
        }

    fun setEdition(
        stateCode: StateCode,
        district: String?,
        requestedLanguage: Language? = null,
        mandal: String? = null,
        markSetupDone: Boolean = true
    ): Language {
        val validLang = EditionRegistry.validateLanguageForState(stateCode, requestedLanguage)
        val previousDistrict = selectedDistrict
        val editor = prefs.edit()
            .putString(KEY_SELECTED_STATE, stateCode.code)
            .putString(KEY_LANGUAGE, validLang.name)
        if (!district.isNullOrBlank() && Constants.isSpecificDistrict(district)) {
            editor.putString(KEY_SELECTED_DISTRICT, district)
        }
        val cleanMandal = mandal?.trim()?.takeIf { it.isNotEmpty() }
        if (cleanMandal != null) {
            editor.putString(KEY_SELECTED_MANDAL, cleanMandal)
        } else if (!district.isNullOrBlank() && !district.equals(previousDistrict, ignoreCase = true)) {
            editor.remove(KEY_SELECTED_MANDAL)
        }
        if (markSetupDone) {
            editor.putBoolean(KEY_REGION_SETUP_DONE, true)
        }
        editor.apply()
        _districtChanges.tryEmit(getEffectiveDistrict())
        return validLang
    }

    var themeMode: ThemeMode
        get() = try {
            val modeName = prefs.getString(KEY_THEME_MODE, ThemeMode.SYSTEM.name)
            if (modeName != null) ThemeMode.valueOf(modeName) else ThemeMode.SYSTEM
        } catch (e: Exception) {
            ThemeMode.SYSTEM
        }
        set(value) {
            prefs.edit().putString(KEY_THEME_MODE, value.name).apply()
        }

    /** వినియోగదారు స్వయంగా ఎంచుకున్న జిల్లా. */
    var selectedDistrict: String?
        get() = prefs.getString(KEY_SELECTED_DISTRICT, null)?.takeIf { Constants.isSpecificDistrict(it) }
        set(value) {
            val prev = selectedDistrict
            val valid = value?.takeIf { Constants.isSpecificDistrict(it) }
            val editor = prefs.edit().putString(KEY_SELECTED_DISTRICT, valid)
            if (!valid.equals(prev, ignoreCase = true)) {
                editor.remove(KEY_SELECTED_MANDAL)
            }
            editor.apply()
            _districtChanges.tryEmit(getEffectiveDistrict())
        }

    /** ఆటోమేటిక్‌గా (GPS/IP) గుర్తించబడిన జిల్లా. */
    var detectedDistrict: String?
        get() = prefs.getString(KEY_DETECTED_DISTRICT, null)?.takeIf { Constants.isSpecificDistrict(it) }
        set(value) {
            val valid = value?.takeIf { Constants.isSpecificDistrict(it) }
            prefs.edit().putString(KEY_DETECTED_DISTRICT, valid).apply()
            _districtChanges.tryEmit(getEffectiveDistrict())
        }

    /**
     * ప్రస్తుత జిల్లాను అందిస్తుంది. 
     * ఎంచుకున్న జిల్లా ఉంటే అది, లేకపోతే గుర్తించిన జిల్లా, అది కూడా లేకపోతే null.
     */
    fun getEffectiveDistrict(): String? {
        return try {
            val dist = (selectedDistrict ?: userDistrict ?: detectedDistrict)?.takeIf { Constants.isSpecificDistrict(it) }
            if (!dist.isNullOrBlank()) return dist
            if (lastLat != 0.0 && lastLon != 0.0) {
                val matched = com.alfanews.telugu.services.WeatherService.getClosestDistrictFromCoords(lastLat, lastLon)
                if (matched != null && Constants.isSpecificDistrict(matched)) {
                    detectedDistrict = matched
                    return matched
                }
            }
            null
        } catch (e: Throwable) {
            try {
                (selectedDistrict ?: userDistrict ?: detectedDistrict)?.takeIf { Constants.isSpecificDistrict(it) }
            } catch (_: Throwable) {
                null
            }
        }
    }

    var shouldShowOnboarding: Boolean
        get() = prefs.getBoolean(KEY_SHOULD_SHOW_ONBOARDING, true)
        set(value) {
            prefs.edit().putBoolean(KEY_SHOULD_SHOW_ONBOARDING, value).apply()
        }

    var appOpenCount: Int
        get() = prefs.getInt(KEY_APP_OPEN_COUNT, 0)
        set(value) {
            prefs.edit().putInt(KEY_APP_OPEN_COUNT, value).apply()
        }

    var hasRated: Boolean
        get() = prefs.getBoolean(KEY_HAS_RATED, false)
        set(value) {
            prefs.edit().putBoolean(KEY_HAS_RATED, value).apply()
        }

    var ratingDialogShownCount: Int
        get() = prefs.getInt(KEY_RATING_DIALOG_SHOWN_COUNT, 0)
        set(value) {
            prefs.edit().putInt(KEY_RATING_DIALOG_SHOWN_COUNT, value).apply()
        }

    var lastRatingDialogTime: Long
        get() = prefs.getLong(KEY_LAST_RATING_DIALOG_TIME, 0L)
        set(value) {
            prefs.edit().putLong(KEY_LAST_RATING_DIALOG_TIME, value).apply()
        }

    var isNotificationsEnabled: Boolean
        get() = prefs.getBoolean(KEY_NOTIFICATIONS_ENABLED, true)
        set(value) {
            prefs.edit().putBoolean(KEY_NOTIFICATIONS_ENABLED, value).apply()
        }

    var notificationPromptCount: Int
        get() = prefs.getInt(KEY_NOTIF_PROMPT_COUNT, 0)
        set(value) {
            prefs.edit().putInt(KEY_NOTIF_PROMPT_COUNT, value).apply()
        }

    var lastNotificationPromptTime: Long
        get() = prefs.getLong(KEY_LAST_NOTIF_PROMPT_TIME, 0L)
        set(value) {
            prefs.edit().putLong(KEY_LAST_NOTIF_PROMPT_TIME, value).apply()
        }

    /** 
     * యూజర్ ఎంచుకున్న స్టోరేజ్ లిమిట్ (MB లలో). డిఫాల్ట్ గా 50 MB (ఫోన్ స్టోరేజ్ & ఎగ్రెస్ కంట్రోల్).
     */
    var storageLimitMB: Int
        get() = prefs.getInt(KEY_STORAGE_LIMIT_MB, 50)
        set(value) {
            prefs.edit().putInt(KEY_STORAGE_LIMIT_MB, value).apply()
        }

    /** పాత (Legacy) కాష్ డేటా క్లియర్ అయిందో లేదో తనిఖీ చేస్తుంది. */
    var isLegacyCacheCleared: Boolean
        get() = prefs.getBoolean(KEY_IS_LEGACY_CACHE_CLEARED, false)
        set(value) {
            prefs.edit().putBoolean(KEY_IS_LEGACY_CACHE_CLEARED, value).apply()
        }

    /** కాష్ వెర్షన్ - దీన్ని పెంచడం ద్వారా అందరికీ కాష్ క్లియర్ చేయవచ్చు. */
    var cacheVersion: Int
        get() = prefs.getInt(KEY_CACHE_VERSION, 0)
        set(value) {
            prefs.edit().putInt(KEY_CACHE_VERSION, value).apply()
        }

    /** యాప్ వెర్షన్ - అప్‌డేట్ అయినప్పుడు కాష్ క్లియర్ చేయడానికి. */
    var lastAppVersionCode: Int
        get() = try {
            prefs.getInt("key_last_app_version_code", 0)
        } catch (e: Throwable) {
            0
        }
        set(value) {
            try {
                prefs.edit().putInt("key_last_app_version_code", value).apply()
            } catch (_: Throwable) {}
        }

    /** యూజర్ ప్రస్తుత స్థానం (మండలం/ఊరు) - వాతావరణం కోసం. */
    var localPlace: String?
        get() = try { prefs.getString(KEY_LOCAL_PLACE, null) } catch (_: Throwable) { null }
        set(value) {
            try { prefs.edit().putString(KEY_LOCAL_PLACE, value).apply() } catch (_: Throwable) {}
        }

    // ✅ FIX: Store as Long bits to preserve full Double precision.
    // Old Float storage caused precision loss: 14.44992 → 14.4499197006226
    // which means GPS coords pointed to wrong location for weather!
    var lastLat: Double
        get() {
            return try {
                val bits = prefs.getLong(KEY_LAST_LAT_D, 0L)
                if (bits == 0L) {
                    try { prefs.getFloat(KEY_LAST_LAT, 0f).toDouble() } catch (_: Throwable) { 0.0 }
                } else Double.fromBits(bits)
            } catch (e: Throwable) {
                try { prefs.getFloat(KEY_LAST_LAT, 0f).toDouble() } catch (_: Throwable) { 0.0 }
            }
        }
        set(value) {
            try {
                prefs.edit()
                    .putLong(KEY_LAST_LAT_D, value.toBits())
                    .putFloat(KEY_LAST_LAT, value.toFloat()) // keep old key for backward compat
                    .apply()
            } catch (_: Throwable) {}
        }

    var lastLon: Double
        get() {
            return try {
                val bits = prefs.getLong(KEY_LAST_LON_D, 0L)
                if (bits == 0L) {
                    try { prefs.getFloat(KEY_LAST_LON, 0f).toDouble() } catch (_: Throwable) { 0.0 }
                } else Double.fromBits(bits)
            } catch (e: Throwable) {
                try { prefs.getFloat(KEY_LAST_LON, 0f).toDouble() } catch (_: Throwable) { 0.0 }
            }
        }
        set(value) {
            try {
                prefs.edit()
                    .putLong(KEY_LAST_LON_D, value.toBits())
                    .putFloat(KEY_LAST_LON, value.toFloat()) // keep old key for backward compat
                    .apply()
            } catch (_: Throwable) {}
        }

    /**
     * జిల్లాను సులభంగా సేవ్ చేయడానికి (మొబైల్ డేటా/GPS డిటెక్షన్ తర్వాత వాడవచ్చు)
     */
    fun saveDetectedDistrict(district: String) {
        prefs.edit()
            .putString(KEY_DETECTED_DISTRICT, district)
            .putLong(KEY_LAST_LOCATION_DETECTION_TIME, System.currentTimeMillis())
            .apply()
    }

    /** గతంలో GPS ద్వారా లొకేషన్ గుర్తించిన సమయం (Epoch Millis). */
    var lastLocationDetectionTime: Long
        get() = prefs.getLong(KEY_LAST_LOCATION_DETECTION_TIME, 0L)
        set(value) {
            prefs.edit().putLong(KEY_LAST_LOCATION_DETECTION_TIME, value).apply()
        }

    /**
     * గత 48 గంటల్లో లొకేషన్ రికార్డ్ అయి ఉందో లేదో తనిఖీ చేస్తుంది.
     * డిఫాల్ట్‌గా 48 గంటలు (48h) లోపు ఉంటే తిరిగి GPS ఆన్ చేయకుండా క్యాష్ చేసిన లొకేషన్‌ను ఉపయోగిస్తాము.
     */
    fun isLocationDetectionStale(maxAgeMillis: Long = 48L * 60L * 60L * 1000L): Boolean {
        val lastTime = lastLocationDetectionTime
        if (lastTime <= 0L) return true
        val elapsed = System.currentTimeMillis() - lastTime
        return elapsed < 0L || elapsed > maxAgeMillis
    }

    var newsInterests: Set<String>?
        get() = prefs.getStringSet(KEY_NEWS_INTERESTS, null)
        set(value) {
            prefs.edit().putStringSet(KEY_NEWS_INTERESTS, value).apply()
        }

    /** యూజర్ ప్రొఫైల్ వివరాలను లోకల్‌గా సేవ్ చేయడం (Offline Persistence కోసం) */
    var userId: String?
        get() = prefs.getString(KEY_USER_ID, null)
        set(value) = prefs.edit().putString(KEY_USER_ID, value).apply()

    var userName: String?
        get() = prefs.getString(KEY_USER_NAME, null)
        set(value) = prefs.edit().putString(KEY_USER_NAME, value).apply()

    var userRole: String?
        get() = prefs.getString(KEY_USER_ROLE, null)
        set(value) = prefs.edit().putString(KEY_USER_ROLE, value).apply()

    var userDistrict: String?
        get() = prefs.getString(KEY_USER_DISTRICT, null)
        set(value) = prefs.edit().putString(KEY_USER_DISTRICT, value).apply()

    var userPhone: String?
        get() = prefs.getString("key_user_phone", null)
        set(value) = prefs.edit().putString("key_user_phone", value).apply()

    var userEmail: String?
        get() = prefs.getString("key_user_email", null)
        set(value) = prefs.edit().putString("key_user_email", value).apply()

    var userAssignedMandal: String?
        get() = prefs.getString("key_user_assigned_mandal", null)
        set(value) = prefs.edit().putString("key_user_assigned_mandal", value).apply()

    var referredBy: String?
        get() = prefs.getString(KEY_REFERRED_BY, null)
        set(value) = prefs.edit().putString(KEY_REFERRED_BY, value).apply()

    var isReferrerProcessed: Boolean
        get() = prefs.getBoolean(KEY_REFERRER_PROCESSED, false)
        set(value) = prefs.edit().putBoolean(KEY_REFERRER_PROCESSED, value).apply()

    fun getOrCreateInstallId(): String {
        var id = prefs.getString(KEY_INSTALL_ID, null)
        if (id.isNullOrEmpty()) {
            id = java.util.UUID.randomUUID().toString()
            prefs.edit().putString(KEY_INSTALL_ID, id).apply()
        }
        return id
    }

    fun clearUserData() {
        prefs.edit()
            .remove(KEY_USER_ID)
            .remove(KEY_USER_NAME)
            .remove(KEY_USER_ROLE)
            .remove(KEY_USER_DISTRICT)
            .remove("key_user_phone")
            .remove("key_user_email")
            .remove("key_user_assigned_mandal")
            .apply()
    }

    /** 
     * వార్త లేదా గ్రీటింగ్ ఎన్నిసార్లు కనిపించిందో ట్రాక్ చేస్తుంది.
     * ఒక వార్త 2 సార్ల కంటే ఎక్కువ కనిపించకుండా చేయడానికి ఇది ఉపయోగపడుతుంది.
     */
    fun incrementPostViewCount(postId: String) {
        if (postId.isBlank()) return
        val currentCount = prefs.getInt("vc_$postId", 0)
        // గరిష్టంగా 10 వరకు మాత్రమే స్టోర్ చేస్తాము (మెమరీ ఆదా కోసం)
        if (currentCount < 10) {
            prefs.edit().putInt("vc_$postId", currentCount + 1).apply()
            cleanStaleViewCountsIfNeeded()
        }
    }

    /**
     * ఒకేసారి బహుళ పోస్టుల వ్యూ కౌంట్లను బ్యాచ్ రూపంలో సేవ్ చేస్తుంది.
     * 20 వేర్వేరు .apply() కాల్స్ బదులు ఒకే ట్రాన్సాక్షన్‌లో రాస్తుంది (UI lag & ANR నివారణ).
     */
    fun incrementPostViewCounts(postIds: List<String>) {
        if (postIds.isEmpty()) return
        val editor = prefs.edit()
        var hasChanges = false
        for (postId in postIds) {
            if (postId.isBlank()) continue
            val currentCount = prefs.getInt("vc_$postId", 0)
            if (currentCount < 10) {
                editor.putInt("vc_$postId", currentCount + 1)
                hasChanges = true
            }
        }
        if (hasChanges) {
            editor.apply()
            cleanStaleViewCountsIfNeeded()
        }
    }

    fun getPostViewCount(postId: String): Int {
        return try {
            prefs.getInt("vc_$postId", 0)
        } catch (_: Exception) {
            0
        }
    }

    /**
     * లోకల్ యాడ్ చూసినట్లుగా గుర్తు పెట్టుకుంటుంది.
     */
    fun markLocalAdSeen(adId: String) {
        try {
            val seenIds = getSeenLocalAdIds().toMutableSet()
            seenIds.add(adId)
            prefs.edit().putStringSet(KEY_SEEN_LOCAL_ADS, seenIds).apply()
        } catch (_: Exception) {}
    }

    fun getSeenLocalAdIds(): Set<String> {
        return try {
            prefs.getStringSet(KEY_SEEN_LOCAL_ADS, emptySet())?.toSet() ?: emptySet()
        } catch (_: Exception) {
            emptySet()
        }
    }

    fun clearSeenLocalAds() {
        prefs.edit().remove(KEY_SEEN_LOCAL_ADS).apply()
    }

    /**
     * లోకల్ యాడ్స్ మెటాడేటా కాషింగ్
     */
    fun saveLocalAdsCache(district: String, adsJson: String) {
        prefs.edit()
            .putString("$KEY_LOCAL_ADS_CACHE_PREFIX$district", adsJson)
            .putLong("$KEY_LOCAL_ADS_TS_PREFIX$district", System.currentTimeMillis())
            .apply()
    }

    fun getLocalAdsCache(district: String): String? {
        return prefs.getString("$KEY_LOCAL_ADS_CACHE_PREFIX$district", null)
    }

    fun getLocalAdsTimestamp(district: String): Long {
        return try {
            prefs.getLong("$KEY_LOCAL_ADS_TS_PREFIX$district", 0L)
        } catch (_: Exception) {
            0L
        }
    }

    /**
     * దేశవ్యాప్త ఆక్యుపైడ్ మండలాల మ్యాప్ మెటాడేటా కాషింగ్ (Zero Firestore Egress)
     */
    fun saveOccupiedMandalsMapCache(mapJson: String) {
        try {
            prefs.edit()
                .putString(KEY_OCCUPIED_MANDALS_MAP_CACHE, mapJson)
                .putLong(KEY_OCCUPIED_MANDALS_MAP_TS, System.currentTimeMillis())
                .apply()
        } catch (_: Exception) {}
    }

    fun getOccupiedMandalsMapCache(): String? {
        return try {
            prefs.getString(KEY_OCCUPIED_MANDALS_MAP_CACHE, null)
        } catch (_: Exception) {
            null
        }
    }

    fun getOccupiedMandalsMapTimestamp(): Long {
        return try {
            prefs.getLong(KEY_OCCUPIED_MANDALS_MAP_TS, 0L)
        } catch (_: Exception) {
            0L
        }
    }

    /**
     * ⚡ Home Feed Fast Cache (< 2ms)
     */
    fun saveHomeNewsCache(postsJson: String) {
        try {
            prefs.edit()
                .putString(KEY_HOME_NEWS_CACHE, postsJson)
                .putLong("${KEY_HOME_NEWS_CACHE}_ts", System.currentTimeMillis())
                .apply()
        } catch (_: Exception) {}
    }

    fun getHomeNewsCache(): Pair<String?, Long> {
        return try {
            val json = prefs.getString(KEY_HOME_NEWS_CACHE, null)
            val ts = prefs.getLong("${KEY_HOME_NEWS_CACHE}_ts", 0L)
            Pair(json, ts)
        } catch (_: Exception) {
            Pair(null, 0L)
        }
    }

    /**
     * ⚡ District Feed Fast Cache (< 2ms)
     */
    fun saveDistrictNewsCache(district: String, postsJson: String) {
        try {
            prefs.edit()
                .putString("$KEY_LOCAL_NEWS_CACHE_PREFIX$district", postsJson)
                .putLong("${KEY_LOCAL_NEWS_CACHE_PREFIX}${district}_ts", System.currentTimeMillis())
                .apply()
        } catch (_: Exception) {}
    }

    fun getDistrictNewsCache(district: String): Pair<String?, Long> {
        return try {
            val json = prefs.getString("$KEY_LOCAL_NEWS_CACHE_PREFIX$district", null)
            val ts = prefs.getLong("${KEY_LOCAL_NEWS_CACHE_PREFIX}${district}_ts", 0L)
            Pair(json, ts)
        } catch (_: Exception) {
            Pair(null, 0L)
        }
    }

    /**
     * ⚡ Manage Posts Fast Disk Cache (< 2ms)
     */
    fun saveManageNewsCache(reporterId: String, postsJson: String) {
        try {
            prefs.edit()
                .putString("key_manage_news_cache_$reporterId", postsJson)
                .putLong("key_manage_news_cache_${reporterId}_ts", System.currentTimeMillis())
                .apply()
        } catch (_: Exception) {}
    }

    fun getManageNewsCache(reporterId: String): Pair<String?, Long> {
        return try {
            val json = prefs.getString("key_manage_news_cache_$reporterId", null)
            val ts = prefs.getLong("key_manage_news_cache_${reporterId}_ts", 0L)
            Pair(json, ts)
        } catch (_: Exception) {
            Pair(null, 0L)
        }
    }

    /**
     * ⚡ గతంలో సేవ్ చేసిన క్యాష్ వార్తలను పూర్తిగా క్లియర్ చేస్తుంది (Cache vaddu - Always fresh live news).
     */
    fun clearAllNewsCache() {
        try {
            val editor = prefs.edit()
            editor.remove(KEY_HOME_NEWS_CACHE)
            val allKeys = prefs.all.keys
            for (k in allKeys) {
                if (k.startsWith(KEY_LOCAL_NEWS_CACHE_PREFIX) || k == KEY_HOME_NEWS_CACHE || k == "home_news_cache") {
                    editor.remove(k)
                }
            }
            editor.apply()
        } catch (e: Exception) { }
    }

    /**
     * యూజర్ ఒక సర్వేకు సమాధానం ఇచ్చినట్లుగా గుర్తు పెట్టుకుంటుంది.
     */
    fun markSurveyAnswered(surveyId: String) {
        try {
            val answeredIds = getAnsweredSurveyIds().toMutableSet()
            answeredIds.add(surveyId)
            prefs.edit().putStringSet("key_answered_surveys", answeredIds).apply()
        } catch (_: Exception) {}
    }

    fun getAnsweredSurveyIds(): Set<String> {
        return try {
            prefs.getStringSet("key_answered_surveys", emptySet())?.toSet() ?: emptySet()
        } catch (_: Exception) {
            emptySet()
        }
    }

    fun isSurveyAnswered(surveyId: String): Boolean {
        return getAnsweredSurveyIds().contains(surveyId)
    }

    /** 
     * పాత వ్యూ కౌంట్లను ఆటోమేటిక్‌గా క్లియర్ చేస్తుంది.
     * prefs లో 300 కీలు దాటితే పాత వాటిని తొలగించి XML సైజును సురక్షితంగా ఉంచుతుంది.
     */
    fun clearOldViewCounts(maxRetained: Int = 200) {
        try {
            val allEntries = prefs.all
            val vcKeys = allEntries.keys.filter { it.startsWith("vc_") }
            if (vcKeys.size > maxRetained) {
                val editor = prefs.edit()
                val toRemove = vcKeys.take(vcKeys.size - maxRetained)
                for (key in toRemove) {
                    editor.remove(key)
                }
                editor.apply()
            }
        } catch (_: Exception) {
            // Ignore cleanup errors
        }
    }

    private fun cleanStaleViewCountsIfNeeded() {
        val counter = prefs.getInt(KEY_VC_WRITE_COUNTER, 0)
        if (counter >= 30) {
            prefs.edit().putInt(KEY_VC_WRITE_COUNTER, 0).apply()
            clearOldViewCounts(200)
        } else {
            prefs.edit().putInt(KEY_VC_WRITE_COUNTER, counter + 1).apply()
        }
    }

    // ==========================================
    // CATEGORY PREFERENCE TRACKING
    // User ఒక వార్త చదివినప్పుడు ఆ category count పెంచాలి.
    // Top 3 categories detect చేసి topic subscribe చేస్తాం.
    // ==========================================

    /**
     * User ఒక category వార్త చదివినప్పుడు call చేయాలి.
     * Category read count track చేస్తుంది.
     */
    fun trackCategoryRead(category: String) {
        if (category.isBlank()) return
        val counts = getCategoryReadCounts().toMutableMap()
        counts[category] = (counts[category] ?: 0) + 1
        saveCategoryReadCounts(counts)
    }

    /**
     * అన్ని category read counts return చేస్తుంది.
     * Map<category, readCount>
     */
    fun getCategoryReadCounts(): Map<String, Int> {
        val json = prefs.getString(KEY_CATEGORY_READ_COUNTS, null) ?: return emptyMap()
        return try {
            val result = mutableMapOf<String, Int>()
            val obj = org.json.JSONObject(json)
            obj.keys().forEach { key -> result[key] = obj.getInt(key) }
            result
        } catch (e: Exception) {
            emptyMap()
        }
    }

    /**
     * Top N categories (most read) return చేస్తుంది.
     * Notification topic subscription కి use అవుతుంది.
     */
    fun getTopCategories(limit: Int = 3): List<String> {
        return getCategoryReadCounts()
            .entries
            .sortedByDescending { it.value }
            .take(limit)
            .map { it.key }
    }

    /** Currently subscribed category topics */
    var subscribedCategoryTopics: Set<String>
        get() = prefs.getStringSet(KEY_SUBSCRIBED_CATEGORIES, emptySet()) ?: emptySet()
        set(value) {
            prefs.edit().putStringSet(KEY_SUBSCRIBED_CATEGORIES, value).apply()
        }

    /**
     * User subscribe చేసిన weather grid FCM topic.
     * Token refresh అయినపుడు old topic unsubscribe చేసి new topic subscribe చేయడానికి వాడతాం.
     * Example: "weather_grid_144_799"
     */
    var weatherGridTopic: String?
        get() = prefs.getString(KEY_WEATHER_GRID_TOPIC, null)
        set(value) = prefs.edit().putString(KEY_WEATHER_GRID_TOPIC, value).apply()

    /**
     * User ప్రస్తుతం సబ్‌స్క్రయిబ్ అయి ఉన్న ఏకైక జిల్లా FCM topic.
     * బహుళ జిల్లాల నోటిఫికేషన్లు రాకుండా రక్షణ కోసం దీనిని ట్రాక్ చేస్తాము.
     */
    var subscribedDistrictTopic: String?
        get() = prefs.getString(KEY_SUBSCRIBED_DISTRICT_TOPIC, null)
        set(value) = prefs.edit().putString(KEY_SUBSCRIBED_DISTRICT_TOPIC, value).apply()

    var subscribedEditionTopic: String?
        get() = prefs.getString(KEY_SUBSCRIBED_EDITION_TOPIC, null)
        set(value) = prefs.edit().putString(KEY_SUBSCRIBED_EDITION_TOPIC, value).apply()

    var subscribedLanguageTopic: String?
        get() = prefs.getString(KEY_SUBSCRIBED_LANGUAGE_TOPIC, null)
        set(value) = prefs.edit().putString(KEY_SUBSCRIBED_LANGUAGE_TOPIC, value).apply()

    /** పాత వెర్షన్ల నుండి పేరుకుపోయిన జోంబీ జిల్లా టాపిక్స్ క్లీనప్ జరిగిందో లేదో ట్రాక్ చేస్తుంది. */
    var hasCleanedStaleDistricts: Boolean
        get() = prefs.getBoolean(KEY_HAS_CLEANED_STALE_DISTRICTS, false)
        set(value) = prefs.edit().putBoolean(KEY_HAS_CLEANED_STALE_DISTRICTS, value).apply()

    private fun saveCategoryReadCounts(counts: Map<String, Int>) {
        val obj = org.json.JSONObject()
        counts.forEach { (k, v) -> obj.put(k, v) }
        prefs.edit().putString(KEY_CATEGORY_READ_COUNTS, obj.toString()).apply()
    }
    // ==========================================
    // DAILY READING STREAK TRACKER (🔥) & OPINION VOTES
    // ==========================================
    data class StreakInfo(
        val streakDays: Int,
        val isNewDay: Boolean,
        val isMilestone: Boolean,
        val milestoneText: String? = null
    )

    /**
     * యూజర్ ప్రతిరోజూ వార్త చదివినప్పుడు డైలీ స్ట్రీక్ అప్‌డేట్ చేస్తుంది (🔥 Streak).
     */
    fun recordDailyReading(): StreakInfo {
        val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
        val lastDate = prefs.getString(KEY_STREAK_LAST_READ_DATE, null)
        val currentStreak = prefs.getInt(KEY_STREAK_CURRENT_DAYS, 0)
        val longestStreak = prefs.getInt(KEY_STREAK_LONGEST_DAYS, 0)
        val totalDays = prefs.getInt(KEY_STREAK_TOTAL_DAYS, 0)

        if (lastDate == today) {
            return StreakInfo(streakDays = currentStreak, isNewDay = false, isMilestone = false)
        }

        val newStreak: Int = if (lastDate != null) {
            try {
                val sdf = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US)
                val lastTime = sdf.parse(lastDate)?.time ?: 0L
                val todayTime = sdf.parse(today)?.time ?: 0L
                val diffDays = (todayTime - lastTime) / (1000 * 60 * 60 * 24)

                if (diffDays == 1L) {
                    currentStreak + 1
                } else {
                    1
                }
            } catch (e: Exception) {
                1
            }
        } else {
            1
        }

        val newLongest = maxOf(longestStreak, newStreak)
        prefs.edit()
            .putString(KEY_STREAK_LAST_READ_DATE, today)
            .putInt(KEY_STREAK_CURRENT_DAYS, newStreak)
            .putInt(KEY_STREAK_LONGEST_DAYS, newLongest)
            .putInt(KEY_STREAK_TOTAL_DAYS, totalDays + 1)
            .apply()

        val isMilestone = newStreak in listOf(3, 7, 14, 30, 50, 100)
        val milestoneText = when (newStreak) {
            3 -> "🔥 3 రోజుల స్ట్రీక్! అద్భుతం!"
            7 -> "🏆 1 వారం స్ట్రీక్! సూపర్ రీడర్!"
            14 -> "🌟 2 వారాల స్ట్రీక్! శభాష్!"
            30 -> "👑 1 నెల స్ట్రీక్! డైలీ న్యూస్ లెజెండ్!"
            else -> null
        }

        return StreakInfo(streakDays = newStreak, isNewDay = true, isMilestone = isMilestone, milestoneText = milestoneText)
    }

    fun getStreakDays(): Int = prefs.getInt(KEY_STREAK_CURRENT_DAYS, 0)
    fun getLongestStreak(): Int = prefs.getInt(KEY_STREAK_LONGEST_DAYS, 0)

    fun hasVotedOpinion(postId: String): String? {
        return prefs.getString(KEY_OPINION_VOTE_PREFIX + postId, null)
    }

    fun saveOpinionVote(postId: String, option: String) {
        prefs.edit().putString(KEY_OPINION_VOTE_PREFIX + postId, option).apply()
    }

    // ==========================================
    // MANDAL & LOCATION PERSONALIZATION TRACKER
    // ==========================================

    /** ఆటోమేటిక్‌గా (GPS) గుర్తించబడిన మండలం. */
    var detectedMandal: String?
        get() = prefs.getString(KEY_DETECTED_MANDAL, null)
        set(value) {
            prefs.edit().putString(KEY_DETECTED_MANDAL, value).apply()
        }

    /**
     * యూజర్ ఒక మండల వార్తను చదివినప్పుడు ఆ మండలం రీడ్ స్కోరును పెంచుతుంది.
     */
    fun trackMandalRead(mandal: String, district: String, weight: Int = 1) {
        if (mandal.isBlank() || district.isBlank()) return
        val currentScores = getMandalScores(district).toMutableMap()
        currentScores[mandal] = (currentScores[mandal] ?: 0) + weight
        saveMandalScores(district, currentScores)
    }

    /**
     * ఒక జిల్లాలో యూజర్ చదివిన అన్ని మండలాల స్కోర్లను రిటర్న్ చేస్తుంది.
     */
    fun getMandalScores(district: String): Map<String, Int> {
        if (district.isBlank()) return emptyMap()
        val json = prefs.getString("$KEY_MANDAL_SCORES_PREFIX$district", null) ?: return emptyMap()
        return try {
            val result = mutableMapOf<String, Int>()
            val obj = org.json.JSONObject(json)
            obj.keys().forEach { key -> result[key] = obj.getInt(key) }
            result
        } catch (e: Exception) {
            emptyMap()
        }
    }

    /**
     * ఒక జిల్లాలో యూజర్ ఎక్కువగా చదువుతున్న మండలాన్ని (Top Read Mandal) అందిస్తుంది.
     */
    fun getTopMandal(district: String): String? {
        if (district.isBlank()) return null
        return getMandalScores(district)
            .entries
            .filter { it.value > 0 }
            .maxByOrNull { it.value }
            ?.key
    }

    /**
     * యూజర్ యొక్క ప్రాథమిక మండలాన్ని అందిస్తుంది:
     * 1. యూజర్ స్పష్టంగా ఎంచుకున్న మండలం (Selected Mandal)
     * 2. ఎక్కువగా చదివిన మండలం (Top Read Mandal)
     * 3. GPS గుర్తించిన మండలం (Detected Mandal)
     * 4. ప్రొఫైల్ లో కేటాయించిన మండలం (Assigned Mandal)
     */
    fun getEffectiveUserMandal(district: String?, currentUser: com.alfanews.telugu.models.User? = null): String? {
        if (district.isNullOrBlank()) return null

        // 1. యూజర్ సెట్టింగ్స్/ఆన్‌బోర్డింగ్ లో ఎంచుకున్న మండలం
        val explicitMandal = selectedMandal
        if (!explicitMandal.isNullOrBlank()) {
            val districtMandals = Constants.MANDAL_DATA[district.trim()]
                ?: EditionRegistry.getSubDistrictsForDistrict(district.trim())
            if (districtMandals.isEmpty() || districtMandals.any { it.equals(explicitMandal, ignoreCase = true) }) {
                return explicitMandal
            }
        }
        
        // 2. యూజర్ ఎక్కువగా చదివిన మండలం (Top read mandal in this district)
        val topRead = getTopMandal(district)
        if (!topRead.isNullOrBlank()) return topRead

        // 3. GPS ద్వారా గుర్తించిన మండలం (Detected from Geocoder)
        val detected = detectedMandal
        if (!detected.isNullOrBlank()) return detected

        // 4. యూజర్ లేదా రిపోర్టర్ కి అసైన్ చేసిన మండలం
        val assigned = currentUser?.assignedMandal
        if (!assigned.isNullOrBlank()) return assigned

        return null
    }

    /**
     * 🛡️ రిమోట్ ఫైర్‌స్టోర్ (settings/android_config.min_version_code) నుండి వచ్చిన
     * కనీస వెర్షన్ కోడ్. యాప్ స్టార్ట్ అయిన మిల్లీసెకను నుండే ఫోర్స్ అప్‌డేట్ గుర్తించడానికి క్యాష్ చేయబడుతుంది.
     */
    var cachedMinVersionCode: Int
        get() = prefs.getInt("cached_min_version_code", 0)
        set(value) = prefs.edit().putInt("cached_min_version_code", value).apply()

    var lastAppOpenRecordedMs: Long
        get() = prefs.getLong("key_last_app_open_recorded_ms", 0L)
        set(value) = prefs.edit().putLong("key_last_app_open_recorded_ms", value).apply()

    var lastAppOpenDateStr: String?
        get() = prefs.getString("key_last_app_open_date_str", null)
        set(value) = prefs.edit().putString("key_last_app_open_date_str", value).apply()

    var lastFcmSyncedToken: String?
        get() = prefs.getString("key_last_fcm_synced_token", null)
        set(value) = prefs.edit().putString("key_last_fcm_synced_token", value).apply()

    var lastFcmSyncedUserId: String?
        get() = prefs.getString("key_last_fcm_synced_uid", null)
        set(value) = prefs.edit().putString("key_last_fcm_synced_uid", value).apply()

    var lastFcmSyncedTimeMs: Long
        get() = prefs.getLong("key_last_fcm_synced_time_ms", 0L)
        set(value) = prefs.edit().putLong("key_last_fcm_synced_time_ms", value).apply()

    /**
     * 3-card rotating notification ID ring (2001..2003).
     * Keeps up to 3 separate big Way2News-style cards visible independently without OS auto-bundling;
     * the 4th card cleanly replaces the oldest one.
     */
    @Synchronized
    fun nextNotificationCardId(): Int {
        val currentIdx = prefs.getInt("key_notif_card_ring_idx", 0)
        val safeIdx = ((currentIdx % 3) + 3) % 3
        val nextIdx = (safeIdx + 1) % 3
        prefs.edit().putInt("key_notif_card_ring_idx", nextIdx).apply()
        return 2001 + safeIdx
    }

    private fun saveMandalScores(district: String, scores: Map<String, Int>) {
        val obj = org.json.JSONObject()
        scores.forEach { (k, v) -> obj.put(k, v) }
        prefs.edit().putString("$KEY_MANDAL_SCORES_PREFIX$district", obj.toString()).apply()
    }
}
