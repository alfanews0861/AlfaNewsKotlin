package com.alfanews.telugu.services

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.RectF
import android.net.Uri
import android.os.Build
import android.text.Html
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.alfanews.telugu.MainActivity
import com.alfanews.telugu.R
import com.alfanews.telugu.utils.NotificationHelper
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.alfanews.telugu.services.NotificationActionReceiver
import java.net.HttpURLConnection
import java.net.URL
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

        val rawCleanHeadline = remoteMessage.data["cleanHeadline"]
        val title = rawCleanHeadline?.takeIf { it.isNotBlank() }
            ?: remoteMessage.data["title"]
            ?: remoteMessage.data["htmlTitle"]
            ?: remoteMessage.notification?.title
        val highlightText = remoteMessage.data["highlightText"]
        val badgeLabel = remoteMessage.data["badgeLabel"]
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
        val isBreakingFlag = remoteMessage.data["isBreaking"] == "true" ||
            channelId == AppNotificationChannel.BREAKING.id ||
            (remoteMessage.data["type"] == "WEATHER_ALERT" && remoteMessage.data["severity"] == "SEVERE")
        val isVideoFlag = remoteMessage.data["isVideo"] == "true" ||
            remoteMessage.data["mediaType"].equals("video", ignoreCase = true) ||
            Regex("^\\s*(?:VIDEO|వీడియో)\\s*:", RegexOption.IGNORE_CASE).containsMatchIn(title ?: "")
        val isSilent = remoteMessage.data["silent"] == "true"
        val isReporterMessage = remoteMessage.data["type"] == "REPORTER_MESSAGE" || remoteMessage.data["type"] == "REPORTER_BROADCAST"
        val badgeCount = if (isReporterMessage) {
            remoteMessage.data["badge"]?.toIntOrNull()
                ?: remoteMessage.data["unreadCount"]?.toIntOrNull()
                ?: 1
        } else {
            0
        }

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
        val notifStateCodeRaw = remoteMessage.data["stateCode"]
        val newsType = remoteMessage.data["newsType"]
        val fromTopic = remoteMessage.from?.removePrefix("/topics/") ?: ""

        // 🛡️ STATE EDITION GATEKEEPER (Strictly isolates ALL 36 states including AP vs TS)
        if (!notifStateCodeRaw.isNullOrBlank() && !notifStateCodeRaw.equals("NATIONAL", ignoreCase = true) && !notifStateCodeRaw.equals("ALL", ignoreCase = true)) {
            val prefs = PreferenceManager.getInstance(applicationContext)
            val userStateCode = prefs.getEffectiveStateCode()
            val notifStateCode = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(notifStateCodeRaw, notifDistrict)
            if (notifStateCode != null && notifStateCode != userStateCode) {
                Log.w("MyFirebaseMsgService", "Foreign state notification dropped: ${notifStateCode.code} (user is in ${userStateCode.code})")
                if (fromTopic.startsWith("edition_")) {
                    serviceScope.launch {
                        try { FirebaseMessaging.getInstance().unsubscribeFromTopic(fromTopic).await() } catch (_: Exception) {}
                    }
                }
                return
            }
        }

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

        val payloadNewsId = remoteMessage.data["newsId"]
        val payloadCollection = remoteMessage.data["collectionName"]
        val payloadLanguage = remoteMessage.data["language"]
        val resolvedBadgeLabel = badgeLabel?.takeIf { it.isNotBlank() }
            ?: if (isDistrictNews && !notifDistrict.isNullOrBlank()) notifDistrict else null

        sendNotification(
            title = title ?: "Alfa News",
            messageBody = body ?: "",
            channelId = channelId,
            actionUrl = actionUrl,
            imageUrl = imageUrl,
            badgeCount = badgeCount,
            isSilent = isSilent,
            payloadNewsId = payloadNewsId,
            highlightText = highlightText,
            badgeLabel = resolvedBadgeLabel,
            isBreaking = isBreakingFlag,
            isVideo = isVideoFlag,
            payloadCollection = payloadCollection,
            payloadLanguage = payloadLanguage
        )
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
                // Strictly isolate ALL 36 regions (including AP vs TS): unsubscribe from legacy shared topics
                FirebaseMessaging.getInstance().unsubscribeFromTopic("all_users").await()
                FirebaseMessaging.getInstance().unsubscribeFromTopic("breaking_news").await()

                // ✅ కేవలం యూజర్ ప్రస్తుత ఎడిషన్ & జిల్లాకు మాత్రమే సబ్‌స్క్రయిబ్ చేయడం (సురక్షిత సింక్ & క్లీనప్)
                NotificationHelper.syncEditionTopic(applicationContext)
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
     * డీఫాల్ట్ బ్రాండెడ్ స్క్వేర్ లోగో (Alfa News Brand Square Logo).
     * వార్తకు ఇమేజ్ లేకపోయినా Way2News పసుపు లోగోలాగా ప్రతి నోటిఫికేషన్‌కు గుండ్రటి అంచులతో స్పష్టమైన స్క్వేర్ లోగో కనిపిస్తుంది.
     */
    private fun getDefaultBrandSquareBitmap(targetSizePx: Int = 192, radiusPx: Float = 24f): Bitmap? {
        return try {
            val drawable = ContextCompat.getDrawable(this, R.drawable.bg_notif_brand_logo) ?: return null
            val raw = Bitmap.createBitmap(targetSizePx, targetSizePx, Bitmap.Config.ARGB_8888)
            val rawCanvas = Canvas(raw)
            drawable.setBounds(0, 0, targetSizePx, targetSizePx)
            drawable.draw(rawCanvas)
            val rounded = createRoundedSquareBitmap(raw, targetSizePx, radiusPx)
            if (rounded != raw) raw.recycle()
            rounded
        } catch (e: Exception) {
            null
        }
    }

    /**
     * Strips leading emojis, redundant prefixes ("🔴 Breaking:", "☀️ శుభోదయం:", etc.) and HTML tags
     * so Way2News-style cards render crisp, uncluttered Telugu headlines.
     */
    private fun cleanNotificationHeadline(rawText: String): String {
        if (rawText.isBlank()) return ""
        val plain = if (rawText.contains("<") && rawText.contains(">")) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                Html.fromHtml(rawText, Html.FROM_HTML_MODE_LEGACY).toString()
            } else {
                @Suppress("DEPRECATION")
                Html.fromHtml(rawText).toString()
            }
        } else {
            rawText
        }
        return plain
            .replace(Regex("^[\\p{So}\\p{Cs}\\uFE0F\\u200D\\s]+"), "")
            .replace(Regex("^(?:Breaking|Urgent|Video|బ్రేకింగ్|తాజా వార్త|వీడియో|శుభోదయం|సాయంత్రం అప్‌డేట్|రాత్రి వార్తలు)\\s*[:\\-]\\s*", RegexOption.IGNORE_CASE), "")
            .replace(Regex("\\s+"), " ")
            .trim()
    }

    /**
     * Way2News-style inline 2-Color Spannable Headline Builder:
     * - BREAKING: keeps "BREAKING: " in primary color and highlights the punchline/headline in red
     * - VIDEO: highlights "VIDEO:" in red when there is no separator punchline, otherwise highlights the punchline after ".." / ":"
     * - District / General news: prepends district name if missing and highlights explicit highlightText or punchline clause in red
     */
    private fun buildWay2NewsSpannable(
        rawHeadline: String,
        explicitHighlight: String? = null,
        isBreaking: Boolean = false,
        isVideo: Boolean = false,
        districtPrefix: String? = null
    ): CharSequence {
        val clean = cleanNotificationHeadline(rawHeadline)
        if (clean.isBlank()) return ""

        val cleanDistrict = districtPrefix?.trim()?.takeIf { it.isNotBlank() && it.length <= 24 }
        val inlinePrefix = when {
            isBreaking -> "BREAKING: "
            isVideo -> "VIDEO: "
            cleanDistrict != null && !clean.startsWith(cleanDistrict, ignoreCase = true) -> "$cleanDistrict: "
            else -> ""
        }
        val fullText = inlinePrefix + clean
        val bodyOffset = inlinePrefix.length

        val highlightColor = ContextCompat.getColor(this, R.color.notif_highlight_red)
        val spannable = SpannableString(fullText)

        // 1. BREAKING rule (matches Way2News Row 1: white "BREAKING: " + red headline)
        if (isBreaking) {
            spannable.setSpan(
                ForegroundColorSpan(highlightColor),
                bodyOffset,
                fullText.length,
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
            )
            return spannable
        }

        // 2. Explicit highlight phrase sent from backend
        val targetHighlight = explicitHighlight?.trim()?.takeIf { it.length >= 3 }
        if (targetHighlight != null) {
            val startIdx = clean.indexOf(targetHighlight)
            if (startIdx >= 0) {
                spannable.setSpan(
                    ForegroundColorSpan(highlightColor),
                    bodyOffset + startIdx,
                    bodyOffset + startIdx + targetHighlight.length,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                )
                return spannable
            }
        }

        // 3. Separator rule: highlight punchline AFTER ".." or ":" or " - " (matches Way2News Rows 4 & 5)
        val sepIndex = when {
            clean.contains("..") -> clean.indexOf("..") + 2
            clean.contains(":") -> clean.indexOf(":") + 1
            clean.contains(" - ") -> clean.indexOf(" - ") + 3
            else -> -1
        }
        if (sepIndex in 1 until clean.length - 2) {
            var hlStart = sepIndex
            while (hlStart < clean.length && clean[hlStart].isWhitespace()) hlStart++
            if (hlStart < clean.length) {
                spannable.setSpan(
                    ForegroundColorSpan(highlightColor),
                    bodyOffset + hlStart,
                    fullText.length,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                )
                return spannable
            }
        }

        // 4. VIDEO fallback rule (matches Way2News Row 3: red "VIDEO:" + primary headline)
        if (isVideo) {
            val tagEnd = "VIDEO:".length.coerceAtMost(fullText.length)
            spannable.setSpan(
                ForegroundColorSpan(highlightColor),
                0,
                tagEnd,
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
            )
            return spannable
        }

        // 5. Phrase rule (no separator): highlight the second half / punchline clause
        val words = clean.split(Regex("\\s+")).filter { it.isNotBlank() }
        if (words.size >= 4) {
            val splitWordIndex = words.size / 2
            val punchline = words.drop(splitWordIndex).joinToString(" ")
            val hlStart = clean.lastIndexOf(punchline)
            if (hlStart >= 0) {
                spannable.setSpan(
                    ForegroundColorSpan(highlightColor),
                    bodyOffset + hlStart,
                    fullText.length,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                )
            }
        } else if (words.size >= 2) {
            val punchline = words.drop(1).joinToString(" ")
            val hlStart = clean.lastIndexOf(punchline)
            if (hlStart >= 0) {
                spannable.setSpan(
                    ForegroundColorSpan(highlightColor),
                    bodyOffset + hlStart,
                    fullText.length,
                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                )
            }
        }
        return spannable
    }

    /**
     * Cold-start resilient bitmap downloader for background FCM notifications:
     * Uses fast direct HttpURLConnection (zero Coil cold-start delay when app was killed)
     * with safe downsampling + Coil fallback, capped at 3.5 seconds total.
     */
    private suspend fun fetchNotificationBitmap(imageUrl: String?): Bitmap? {
        if (imageUrl.isNullOrBlank()) return null
        return withTimeoutOrNull(3500L) {
            // Fast path: direct HttpURLConnection (reliable even on OEM-killed cold starts)
            try {
                val url = URL(imageUrl)
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 2500
                    readTimeout = 2500
                    instanceFollowRedirects = true
                    setRequestProperty("User-Agent", "Mozilla/5.0 (Android; AlfaNews)")
                    setRequestProperty("Accept", "image/webp,image/jpeg,image/png,*/*")
                }
                try {
                    if (conn.responseCode in 200..299) {
                        val bytes = conn.inputStream.use { it.readBytes() }
                        if (bytes.isNotEmpty()) {
                            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                            var sampleSize = 1
                            while (bounds.outWidth / sampleSize > 960 || bounds.outHeight / sampleSize > 960) {
                                sampleSize *= 2
                            }
                            val decodeOpts = BitmapFactory.Options().apply {
                                inSampleSize = sampleSize
                                inPreferredConfig = Bitmap.Config.ARGB_8888
                            }
                            val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
                            if (decoded != null) return@withTimeoutOrNull decoded
                        }
                    }
                } finally {
                    conn.disconnect()
                }
            } catch (e: Exception) {
                Log.w("MyFirebaseMsgService", "Direct image fetch failed, trying Coil fallback: ${e.message}")
            }

            // Secondary path: Coil cache / loader fallback
            try {
                val request = ImageRequest.Builder(this@MyFirebaseMessagingService)
                    .data(imageUrl)
                    .size(960, 540)
                    .allowHardware(false)
                    .diskCachePolicy(CachePolicy.ENABLED)
                    .memoryCachePolicy(CachePolicy.ENABLED)
                    .build()
                val result = SingletonImageLoader.get(this@MyFirebaseMessagingService).execute(request)
                if (result is SuccessResult) {
                    return@withTimeoutOrNull result.image.toBitmap()
                }
            } catch (e: Exception) {
                Log.w("MyFirebaseMsgService", "Coil image fallback failed: ${e.message}")
            }
            null
        }
    }

    /**
     * Center-crops a Bitmap into a crisp rounded square for the Way2News collapsed left thumbnail (72dp).
     */
    private fun createRoundedSquareBitmap(source: Bitmap, targetSizePx: Int = 216, radiusPx: Float = 24f): Bitmap {
        val minDim = minOf(source.width, source.height).coerceAtLeast(1)
        val cropX = (source.width - minDim) / 2
        val cropY = ((source.height - minDim) * 0.25f).toInt().coerceAtLeast(0)
        val srcRect = Rect(cropX, cropY, cropX + minDim, (cropY + minDim).coerceAtMost(source.height))

        val output = Bitmap.createBitmap(targetSizePx, targetSizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        val dstRectF = RectF(0f, 0f, targetSizePx.toFloat(), targetSizePx.toFloat())
        canvas.drawRoundRect(dstRectF, radiusPx, radiusPx, paint)
        paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN)
        canvas.drawBitmap(source, srcRect, Rect(0, 0, targetSizePx, targetSizePx), paint)
        return output
    }

    /**
     * Creates a clean 16:9 rounded hero banner for the Way2News expanded card view.
     */
    private fun createRoundedHeroBitmap(source: Bitmap, targetWidthPx: Int = 720, targetHeightPx: Int = 380, radiusPx: Float = 24f): Bitmap {
        val targetRatio = targetWidthPx.toFloat() / targetHeightPx.toFloat()
        val srcRatio = source.width.toFloat() / source.height.coerceAtLeast(1).toFloat()
        val srcRect = if (srcRatio > targetRatio) {
            val cropW = (source.height * targetRatio).toInt().coerceAtLeast(1)
            val x = (source.width - cropW) / 2
            Rect(x, 0, x + cropW, source.height)
        } else {
            val cropH = (source.width / targetRatio).toInt().coerceAtLeast(1)
            val y = ((source.height - cropH) * 0.25f).toInt().coerceAtLeast(0)
            Rect(0, y, source.width, (y + cropH).coerceAtMost(source.height))
        }

        val output = Bitmap.createBitmap(targetWidthPx, targetHeightPx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        val dstRectF = RectF(0f, 0f, targetWidthPx.toFloat(), targetHeightPx.toFloat())
        canvas.drawRoundRect(dstRectF, radiusPx, radiusPx, paint)
        paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN)
        canvas.drawBitmap(source, srcRect, Rect(0, 0, targetWidthPx, targetHeightPx), paint)
        return output
    }

    /**
     * సిస్టమ్ ట్రేలో Way2News తరహా పెద్ద రిచ్ కార్డ్ నోటిఫికేషన్‌ను ప్రదర్శిస్తుంది.
     * - Collapsed: Left 64dp rounded square photo/logo + Large 16.5sp inline 2-color bold Telugu headline
     * - Expanded: 18sp inline 2-color headline + Full-width rounded hero image + Read/Share buttons
     * - Anti-Bundling: Max 3 separate cards (IDs 2001..2003) with unique group keys & setGroupSummary(false)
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
        highlightText: String? = null,
        badgeLabel: String? = null,
        isBreaking: Boolean = false,
        isVideo: Boolean = false,
        payloadCollection: String? = null,
        payloadLanguage: String? = null
    ) {
        // ✅ Run synchronously inside onMessageReceived() on IO dispatcher (strict 3.5s image cap)
        // so Android OS / OEM Doze kills NEVER terminate the service before notificationManager.notify() fires.
        runBlocking(Dispatchers.IO) {
            try {
                // 🌙 Client-side Quiet Hours Guard (11:00 PM - 6:00 AM IST):
                val currentHour = java.util.Calendar.getInstance(java.util.TimeZone.getTimeZone("Asia/Kolkata")).get(java.util.Calendar.HOUR_OF_DAY)
                val isQuietHours = currentHour >= 23 || currentHour < 6
                val lowerText = "$title $messageBody".lowercase()
                val isEmergency = (isBreaking || channelId == AppNotificationChannel.BREAKING.id) &&
                    listOf(
                        "భూకంపం", "తుఫాను", "వరదలు", "సునామి", "భారీ విపత్తు", "ఎమర్జెన్సీ", "గ్యాస్ లీక్", "విష వాయువు",
                        "earthquake", "cyclone", "tsunami", "flash flood", "red alert", "gas leak", "terror attack",
                        "भूकंप", "चक्रवात", "बाढ़", "सुनामी", "गैस लीक", "रेड अलर्ट"
                    ).any {
                        lowerText.contains(it)
                    }

                if (isQuietHours && !isEmergency && channelId != AppNotificationChannel.ADMIN.id) {
                    Log.d("MyFirebaseMsgService", "Quiet hours active (hour $currentHour). Suppressing late-night notification presentation.")
                    return@runBlocking
                }

                val prefs = PreferenceManager.getInstance(applicationContext)
                val notifLang = payloadLanguage?.takeIf { it.isNotBlank() }?.lowercase() ?: prefs.language.code
                val resolvedCollection = payloadCollection?.takeIf { it.isNotBlank() }
                    ?: actionUrl?.let { runCatching { Uri.parse(it).getQueryParameter("col") }.getOrNull() }?.takeIf { it.isNotBlank() }

                val (readActionLabel, shareActionLabel, shareChooserTitle, defaultHeadlineFallback) = when (notifLang) {
                    "te" -> arrayOf("చదవండి", "షేర్ చేయండి", "వార్తను షేర్ చేయండి", "ఆల్ఫా న్యూస్ తాజా వార్త")
                    "hi" -> arrayOf("पढ़ें", "शेयर करें", "खबर शेयर करें", "अल्फा न्यूज़ ताज़ा ख़बर")
                    "pa" -> arrayOf("ਪੜ੍ਹੋ", "ਸ਼ੇਅਰ ਕਰੋ", "ਖ਼ਬਰ ਸ਼ੇਅਰ ਕਰੋ", "ਅਲਫ਼ਾ ਨਿਊਜ਼ ਤਾਜ਼ਾ ਖ਼ਬਰ")
                    "gu" -> arrayOf("વાંચો", "શેર કરો", "સમાચાર શેર કરો", "આલ્ફા ન્યૂઝ તાજા સમાચાર")
                    "ta" -> arrayOf("படிக்க", "பகிர்", "செய்தியைப் பகிரவும்", "ஆல்பா நியூஸ் புதிய செய்தி")
                    "kn" -> arrayOf("ಓದಿ", "ಹಂಚಿಕೊಳ್ಳಿ", "ಸುದ್ದಿ ಹಂಚಿಕೊಳ್ಳಿ", "ಆಲ್ಫಾ ನ್ಯೂಸ್ ತಾಜಾ ಸುದ್ದಿ")
                    "ml" -> arrayOf("വായിക്കുക", "പങ്കിടുക", "വാർത്ത പങ്കിടുക", "ആൽഫ ന്യൂസ് പുതിയ വാർത്ത")
                    "mr" -> arrayOf("वाचा", "शेअर करा", "बातमी शेअर करा", "अल्फा न्यूज ताज्या बातम्या")
                    "bn" -> arrayOf("পড়ুন", "শেয়ার করুন", "খবর শেয়ার করুন", "আলফা নিউজ তাজা খবর")
                    "or" -> arrayOf("ପଢ଼ନ୍ତୁ", "ସେୟାର୍ କରନ୍ତୁ", "ଖବର ସେୟାର୍ କରନ୍ତୁ", "ଆଲଫା ନ୍ୟୁଜ୍ ତାଜା ଖବର")
                    "as" -> arrayOf("পঢ়ক", "শ্বেয়াৰ কৰক", "বাতৰি শ্বেয়াৰ কৰক", "আলফা নিউজ তাজা বাতৰি")
                    "ur" -> arrayOf("پڑھیں", "شیئر کریں", "خبر شیئر کریں", "الفا نیوز تازہ خبر")
                    else -> arrayOf("Read", "Share", "Share News", "Alfa News Latest Update")
                }

                // 🛡️ 3 SEPARATE BIG CARDS WITHOUT AUTO-BUNDLING (Ring IDs 2001..2003)
                val notificationId = if (channelId == AppNotificationChannel.ADMIN.id) {
                    (System.currentTimeMillis() and 0x7fffffffL).toInt()
                } else {
                    prefs.nextNotificationCardId()
                }

                val newsId = payloadNewsId?.takeIf { it.isNotBlank() }
                    ?: Uri.parse(actionUrl ?: "").lastPathSegment
                    ?: ""

                val cleanHeadline = cleanNotificationHeadline(title).ifBlank {
                    cleanNotificationHeadline(messageBody).ifBlank { defaultHeadlineFallback }
                }
                val styledHeadline = buildWay2NewsSpannable(
                    rawHeadline = cleanHeadline,
                    explicitHighlight = highlightText,
                    isBreaking = isBreaking,
                    isVideo = isVideo,
                    districtPrefix = badgeLabel
                )
                val cleanBody = cleanNotificationHeadline(messageBody)
                val showSeparateBody = cleanBody.isNotBlank() &&
                    !cleanBody.equals(cleanHeadline, ignoreCase = true) &&
                    !cleanHeadline.contains(cleanBody.take(24), ignoreCase = true)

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
                    if (!resolvedCollection.isNullOrBlank()) {
                        putExtra("collectionName", resolvedCollection)
                    }
                }

                val pendingIntent = PendingIntent.getActivity(
                    this@MyFirebaseMessagingService,
                    notificationId,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                // 2. షేర్ బటన్ యాక్షన్ (Android 12+ Notification Trampoline Safe)
                val colSuffix = if (!resolvedCollection.isNullOrBlank() && resolvedCollection != "news") {
                    "?col=${Uri.encode(resolvedCollection)}"
                } else {
                    ""
                }
                val shareUrl = if (newsId.isNotBlank()) {
                    "https://alfanews.app/news/$newsId$colSuffix"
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
                val chooserIntent = Intent.createChooser(sendIntent, shareChooserTitle)
                val sharePendingIntent = PendingIntent.getActivity(
                    this@MyFirebaseMessagingService,
                    notificationId + 100,
                    chooserIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )

                // 🖼️ Fetch & style bitmaps cleanly (branded square vector fallback when no image)
                val rawBitmap = fetchNotificationBitmap(imageUrl)
                val squareThumbBitmap = try {
                    rawBitmap?.let { createRoundedSquareBitmap(it, targetSizePx = 192, radiusPx = 24f) }
                        ?: getDefaultBrandSquareBitmap(targetSizePx = 192, radiusPx = 24f)
                } catch (_: Exception) {
                    rawBitmap ?: getDefaultBrandSquareBitmap(targetSizePx = 192, radiusPx = 24f)
                }
                val heroBannerBitmap = try {
                    rawBitmap?.let { createRoundedHeroBitmap(it) }
                } catch (_: Exception) {
                    rawBitmap
                }

                // 🎨 Build Way2News-Style Collapsed RemoteViews (Left 64dp Square Photo/Logo + Right 16.5sp Inline 2-Color Headline)
                val collapsedViews = RemoteViews(packageName, R.layout.notification_way2news_collapsed).apply {
                    setTextViewText(R.id.notif_headline, styledHeadline)
                    if (squareThumbBitmap != null) {
                        setImageViewBitmap(R.id.notif_thumb, squareThumbBitmap)
                    } else {
                        setImageViewResource(R.id.notif_thumb, R.drawable.bg_notif_brand_logo)
                    }
                }

                // 🎨 Build Way2News-Style Expanded RemoteViews (Large 18sp Inline 2-Color Headline + Full-Width Hero Image)
                val expandedViews = RemoteViews(packageName, R.layout.notification_way2news_expanded).apply {
                    setTextViewText(R.id.notif_expanded_headline, styledHeadline)

                    if (heroBannerBitmap != null) {
                        setImageViewBitmap(R.id.notif_expanded_image, heroBannerBitmap)
                        setViewVisibility(R.id.notif_expanded_image, View.VISIBLE)
                    } else {
                        setViewVisibility(R.id.notif_expanded_image, View.GONE)
                    }

                    if (showSeparateBody) {
                        setTextViewText(R.id.notif_expanded_body, cleanBody)
                        setViewVisibility(R.id.notif_expanded_body, View.VISIBLE)
                    } else {
                        setViewVisibility(R.id.notif_expanded_body, View.GONE)
                    }
                }

                val brandAccentColor = ContextCompat.getColor(this@MyFirebaseMessagingService, R.color.notif_accent_brand)
                val nowMs = System.currentTimeMillis()
                val uniqueGroupKey = "alfa_news_card_$notificationId"

                val notificationBuilder = NotificationCompat.Builder(this@MyFirebaseMessagingService, channelId)
                    .setSmallIcon(R.drawable.ic_notification_small)
                    .setColor(brandAccentColor)
                    .setContentTitle(styledHeadline)
                    .setContentText(if (showSeparateBody) cleanBody else cleanHeadline)
                    .setStyle(NotificationCompat.DecoratedCustomViewStyle())
                    .setCustomContentView(collapsedViews)
                    .setCustomBigContentView(expandedViews)
                    .setAutoCancel(true)
                    .setContentIntent(pendingIntent)
                    .setShowWhen(true)
                    .setWhen(nowMs)
                    .setSortKey("${Long.MAX_VALUE - nowMs}")
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setPriority(if (isSilent) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_HIGH)
                    // Unique group key + setGroupSummary(false) + max 3 cards prevents Samsung One UI & Android auto-bundling
                    .setGroup(uniqueGroupKey)
                    .setGroupSummary(false)
                    .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_ALL)
                    .addAction(0, readActionLabel, pendingIntent)
                    .addAction(0, shareActionLabel, sharePendingIntent)

                if (!isSilent) {
                    notificationBuilder.setDefaults(NotificationCompat.DEFAULT_ALL)
                } else {
                    notificationBuilder.setSilent(true)
                }

                // Only attach numeric badge count for reporter inbox messages (never show confusing count on news cards)
                if (badgeCount > 0) {
                    notificationBuilder.setNumber(badgeCount)
                }

                val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                if (channelId != AppNotificationChannel.ADMIN.id) {
                    // Clean up legacy 5-slot ring IDs (2004, 2005) when upgrading to 3-card ring
                    notificationManager.cancel(2004)
                    notificationManager.cancel(2005)
                }
                notificationManager.notify(notificationId, notificationBuilder.build())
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
