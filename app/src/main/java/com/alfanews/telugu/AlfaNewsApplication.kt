package com.alfanews.telugu

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.analytics.FirebaseAnalytics
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.alfanews.telugu.services.AnalyticsService
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode
import com.google.firebase.messaging.FirebaseMessaging
import androidx.work.WorkManager
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import okhttp3.ConnectionPool
import okhttp3.Dispatcher
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.Response
import java.io.File
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.*
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.disk.DiskCache
import coil3.disk.directory
import coil3.memory.MemoryCache
import coil3.request.crossfade
import coil3.util.DebugLogger

class AlfaNewsApplication : Application(), SingletonImageLoader.Factory {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    private val sharedOkHttpClient: OkHttpClient by lazy {
        createSafeOkHttpClient()
    }

    override fun onCreate() {
        super.onCreate()

        try {
            val defaultHandler = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
                val stackTrace = Log.getStackTraceString(throwable)
                try {
                    val crashFile = File(filesDir, "crash_log.txt")
                    crashFile.writeText("Time: ${java.util.Date()}\nThread: ${thread.name}\n$stackTrace\n")
                } catch (_: Throwable) {}

                // 🛰️ Remote crash reporting to Firestore (/user_analytics)
                try {
                    val crashDoc = hashMapOf(
                        "eventType" to "app_crash",
                        "timestamp" to com.google.firebase.Timestamp.now(),
                        "thread" to thread.name,
                        "error" to (throwable.message ?: throwable.javaClass.simpleName),
                        "stackTrace" to stackTrace.take(3000),
                        "device" to "${Build.MANUFACTURER} ${Build.MODEL}",
                        "sdk" to Build.VERSION.SDK_INT,
                        "version" to BuildConfig.VERSION_NAME
                    )
                    val db = com.google.firebase.firestore.FirebaseFirestore.getInstance()
                    db.collection("user_analytics").add(crashDoc)
                } catch (_: Throwable) {}

                defaultHandler?.uncaughtException(thread, throwable)
            }
        } catch (_: Throwable) {}

        try {
            // ఫైర్‌బేస్‌ను ప్రారంభించడం
            FirebaseApp.initializeApp(this)

            // 🛠️ కొత్త అప్‌డేట్ లో పాత డేటాను క్లియర్ చేయడం (GBs లో ఉన్న కాష్ ని తీసివేయడం)
            try {
                clearLegacyAppCache()
            } catch (e: Throwable) {
                Log.e("AlfaNewsApp", "clearLegacyAppCache error: ${e.message}")
            }

            // 🛡️ స్టోరేజ్ గార్డ్ - పరిమితి మించకుండా చూస్తుంది
            try {
                runStorageGuard()
            } catch (e: Throwable) {
                Log.e("AlfaNewsApp", "runStorageGuard error: ${e.message}")
            }

            // 🛑 పాత వర్కర్లను ఆపడం (Billing costs తగ్గించడానికి - Offloaded to IO)
            scope.launch(Dispatchers.IO) {
                try {
                    cancelRedundantWorkers()
                } catch (e: Throwable) {
                    Log.e("AlfaNewsApp", "cancelRedundantWorkers error: ${e.message}")
                }
            }

            // ఫైర్‌బేస్ అనలిటిక్స్
            try {
                FirebaseAnalytics.getInstance(this)
                AnalyticsService.initialize(this)
                com.alfanews.telugu.utils.ReporterVerificationManager.initialize(this)
            } catch (e: Throwable) {
                Log.e("AlfaNewsApp", "Analytics init error: ${e.message}")
            }

            // పుష్ నోటిఫికేషన్లు (ఇన్‌స్టాల్ అయిన ప్రతి ఒక్కరికీ ఆటోమేటిక్‌గా all_users, breaking_news, జిల్లా టాపిక్ సబ్‌స్క్రైబ్)
            try {
                val messaging = FirebaseMessaging.getInstance()
                messaging.isAutoInitEnabled = true
                val prefs = PreferenceManager.getInstance(this)
                if (prefs.isNotificationsEnabled) {
                    val effectiveState = prefs.getEffectiveStateCode()
                    val isLegacyTelugu = effectiveState == StateCode.AP || effectiveState == StateCode.TS
                    if (isLegacyTelugu) {
                        messaging.subscribeToTopic("all_users")
                        messaging.subscribeToTopic("breaking_news")
                    } else {
                        messaging.unsubscribeFromTopic("all_users")
                        messaging.unsubscribeFromTopic("breaking_news")
                    }
                    scope.launch(Dispatchers.IO) {
                        try {
                            val district = prefs.getEffectiveDistrict()
                            if (!district.isNullOrBlank()) {
                                com.alfanews.telugu.utils.NotificationHelper.syncDistrictTopic(this@AlfaNewsApplication, district)
                            } else {
                                com.alfanews.telugu.utils.NotificationHelper.syncEditionTopic(this@AlfaNewsApplication)
                            }
                        } catch (e: Throwable) {
                            Log.e("AlfaNewsApp", "Initial district topic sync error: ${e.message}")
                        }
                    }
                } else {
                    messaging.unsubscribeFromTopic("all_users")
                    messaging.unsubscribeFromTopic("breaking_news")
                }
            } catch (e: Throwable) {
                Log.e("AlfaNewsApp", "FCM topic init error: ${e.message}")
            }
            
            // నోటిఫికేషన్ ఛానెల్‌లను సృష్టించడం (ముఖ్యంగా ఆండ్రాయిడ్ 13+ కోసం)
            try {
                createNotificationChannels()
            } catch (e: Throwable) {
                Log.e("AlfaNewsApp", "createNotificationChannels error: ${e.message}")
            }

            // మండలానికి కేటాయించిన విలేకరుల వెరిఫైడ్ బ్యాడ్జ్ లిజనర్ (Offloaded to IO with delay to prioritize news feed)
            scope.launch(Dispatchers.IO) {
                try {
                    delay(3500L)
                    com.alfanews.telugu.utils.ReporterVerificationManager.startListening(this@AlfaNewsApplication)
                } catch (e: Throwable) {
                    Log.e("AlfaNewsApp", "ReporterVerificationManager error: ${e.message}")
                }
            }
        } catch (e: Throwable) {
            // ఏదైనా ఎర్రర్ వస్తే యాప్ క్రాష్ అవ్వకుండా ఉండటానికి
            Log.e("AlfaNewsApp", "Critical error in AlfaNewsApplication.onCreate: ${e.message}", e)
        }
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        try {
            // 🧹 Play Store Quality Standard: Release in-memory bitmap cache
            // when app moves to background (UI_HIDDEN / BACKGROUND) or system reports critical memory pressure.
            // Avoid clearing on mild foreground levels (RUNNING_MODERATE / RUNNING_LOW) to prevent scroll jank & image flicker.
            if (level >= TRIM_MEMORY_RUNNING_CRITICAL) {
                SingletonImageLoader.get(this).memoryCache?.clear()
                com.alfanews.telugu.services.AdMobService.clearAndDestroyNativeAds()
            }
        } catch (e: Exception) {
            Log.e("AlfaNewsApp", "Error trimming Coil memory cache: ${e.message}")
        }
    }

    override fun onLowMemory() {
        super.onLowMemory()
        try {
            // 🛑 Full release of in-memory bitmap cache and preloaded native ads under low memory
            SingletonImageLoader.get(this).memoryCache?.clear()
            com.alfanews.telugu.services.AdMobService.clearAndDestroyNativeAds()
        } catch (e: Exception) {
            Log.e("AlfaNewsApp", "Error clearing memory on low memory: ${e.message}")
        }
    }

    /**
     * ఆండ్రాయిడ్ 8.0+ కోసం నోటిఫికేషన్ ఛానెల్‌లను సృష్టిస్తుంది.
     * దీనివల్ల యాప్ సెట్టింగ్స్‌లో నోటిఫికేషన్ లిస్ట్ కనిపిస్తుంది.
     */
    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val notificationManager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            
            val channels = listOf(
                NotificationChannel("general_news_v2", "General News", NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 250, 100, 250)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                },
                NotificationChannel("general_news", "General News (Legacy)", NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 250, 100, 250)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                },
                NotificationChannel("breaking_news", "Breaking News", NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 300, 150, 300)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                },
                NotificationChannel("local_news_v2", "Local News", NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 250, 100, 250)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                },
                NotificationChannel("local_news", "Local News (Legacy)", NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 250, 100, 250)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                },
                NotificationChannel("weather_alerts", "Weather Alerts", NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 250, 100, 250)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                },
                NotificationChannel("admin_alerts", "Admin Alerts", NotificationManager.IMPORTANCE_HIGH).apply {
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 250, 100, 250)
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                }
            )
            
            notificationManager.createNotificationChannels(channels)
        }
    }

    /**
     * 🖼️ Coil ఇమేజ్ లోడర్ కాన్ఫిగరేషన్ (Coil 3).
     * యూజర్ ఎంచుకున్న స్టోరేజ్ లిమిట్ లో 70% ఇమేజెస్ కి కేటాయిస్తున్నాము.
     */
    override fun newImageLoader(context: PlatformContext): ImageLoader {
        return try {
            val prefs = PreferenceManager.getInstance(context)
            val limitMB = prefs.storageLimitMB
            // గరిష్టంగా 50MB సీలింగ్ (ఫోన్ స్టోరేజ్ & ఎగ్రెస్ ఖర్చుల రక్షణ)
            val diskLimitBytes = if (limitMB <= 0) 50 * 1024 * 1024L else minOf(50L * 1024 * 1024L, (limitMB * 0.7).toLong() * 1024 * 1024L)

            ImageLoader.Builder(context)
                .components {
                    try {
                        add(OkHttpNetworkFetcherFactory(callFactory = { sharedOkHttpClient }))
                    } catch (e: Throwable) {
                        Log.e("AlfaNewsApp", "Failed to add OkHttpNetworkFetcherFactory: ${e.message}")
                    }
                }
                .memoryCache {
                    MemoryCache.Builder()
                        .maxSizePercent(context, 0.10) // మెమరీలో 10% (Safe ceiling to prevent OOM)
                        .build()
                }
                .diskCache {
                    DiskCache.Builder()
                        .directory(context.cacheDir.resolve("image_cache"))
                        .maxSizeBytes(diskLimitBytes)
                        .build()
                }
                .crossfade(true)
                .build()
        } catch (e: Throwable) {
            Log.e("AlfaNewsApp", "Fallback simple ImageLoader: ${e.message}")
            ImageLoader.Builder(context).build()
        }
    }

    /**
     * 🧹 పాత వెర్షన్లలో సేవ్ అయిన భారీ కాష్ డేటా (GBs లో ఉన్నవి) క్లియర్ చేస్తుంది.
     * ఇది అప్‌డేట్ తర్వాత ఒకే ఒకసారి జరుగుతుంది.
     */
    private fun clearLegacyAppCache() {
        val prefs = PreferenceManager.getInstance(this)
        val currentCacheVersion = 5 // Increased version
        
        if (prefs.cacheVersion < currentCacheVersion) {
            scope.launch(Dispatchers.IO) {
                try {
                    // 1. ఇమేజ్ కాష్ ఫోల్డర్‌ను క్లియర్ చేయడం (cacheDir రూట్‌ని ఎప్పుడూ డిలీట్ చేయకూడదు)
                    val imageCache = cacheDir.resolve("image_cache")
                    if (imageCache.exists()) {
                        deleteDir(imageCache)
                    }
                    
                    // cacheDir లోని కేవలం తాత్కాలిక ఇమేజ్ / కాయిల్ ఫైల్స్ మాత్రమే క్లియర్ చేయాలి (రూట్ ఫోల్డర్ అలాగే ఉంటుంది)
                    cacheDir.listFiles()?.forEach { file ->
                        if (file.name.contains("image", ignoreCase = true) ||
                            file.name.contains("coil", ignoreCase = true) ||
                            file.name.endsWith(".tmp", ignoreCase = true)) {
                            deleteDir(file)
                        }
                    }
                    
                    // 2. 'files' ఫోల్డర్‌లో ఉండే అనవసర కాష్ ఫైల్స్ (avoiding active database files)
                    val filesDir = filesDir
                    if (filesDir.exists()) {
                        val children = filesDir.list()
                        if (children != null) {
                            for (child in children) {
                                // Only delete non-essential image/coil cache files
                                if (child.contains("coil", ignoreCase = true) ||
                                    child.contains("image", ignoreCase = true)) {
                                    deleteDir(File(filesDir, child))
                                }
                            }
                        }
                    }

                    // 3. వెర్షన్ అప్‌డేట్ చేయడం
                    prefs.cacheVersion = currentCacheVersion
                    prefs.isLegacyCacheCleared = true
                    Log.d("AlfaNewsApp", "Legacy cache cleared successfully (safe mode)")
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }
        }
    }

    /**
     * 🛡️ స్టోరేజ్ గార్డ్: యూజర్ ఎంచుకున్న పరిమితిని మించకుండా చూస్తుంది.
     */
    private fun runStorageGuard() {
        val prefs = PreferenceManager.getInstance(this)
        val limitMB = prefs.storageLimitMB
        if (limitMB <= 0) return // అపరిమితం (Unlimited)

        scope.launch(Dispatchers.IO) {
            try {
                val limitBytes = limitMB * 1024 * 1024L
                val currentBytes = getDirectorySize(cacheDir) + getDirectorySize(filesDir)

                if (currentBytes > limitBytes) {
                    Log.d("StorageGuard", "Limit exceeded: ${currentBytes / 1024 / 1024}MB > $limitMB MB. Cleaning up...")
                    
                    // 1. Image Cache ని క్లియర్ చేయడం
                    val imageCache = cacheDir.resolve("image_cache")
                    if (imageCache.exists()) deleteDir(imageCache)
                    
                    // 2. Coil Cache ని క్లియర్ చేయడం
                    filesDir.listFiles()?.forEach { 
                        if (it.name.contains("coil", true) || it.name.contains("image", true)) {
                            deleteDir(it)
                        }
                    }
                    
                    // 3. cacheDir లోని తాత్కాలిక ఫైల్స్ మాత్రమే తొలగించాలి (cacheDir రూట్ ఫోల్డర్ డిలీట్ చేయకూడదు)
                    cacheDir.listFiles()?.forEach { file ->
                        if (file.name.contains("image", ignoreCase = true) ||
                            file.name.contains("coil", ignoreCase = true) ||
                            file.name.endsWith(".tmp", ignoreCase = true)) {
                            deleteDir(file)
                        }
                    }
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    /**
     * 🛑 పాత వెర్షన్లలో షెడ్యూల్ అయిన redundant వర్కర్లను (FestivalGreetingWorker, etc.) ఆపుతుంది.
     * దీనివల్ల అనవసరమైన Gemini API మరియు Storage ఖర్చులు తగ్గుతాయి.
     */
    private fun cancelRedundantWorkers() {
        try {
            WorkManager.getInstance(this).cancelAllWork()
            Log.d("AlfaNewsApp", "All legacy background workers cancelled.")
        } catch (e: Exception) {
            Log.e("AlfaNewsApp", "Failed to cancel workers: ${e.message}")
        }
    }

    /**
     * 🛡️ చిత్రాల అభ్యర్థనల కోసం హెడర్‌లను (Headers) జోడించే OkHttpClientని సృష్టిస్తుంది.
     * ✅ FIX: OkHttp లో duplicate httpCache తొలగించబడింది — Coil 3 DiskCache మాత్రమే Cache చేస్తుంది.
     * దీనివల్ల okio.Segment OutOfMemoryError పూర్తిగా నివారించబడుతుంది.
     */
    private fun createSafeOkHttpClient(): OkHttpClient {
        val dispatcher = Dispatcher().apply {
            maxRequests = 8
            maxRequestsPerHost = 3
        }

        return OkHttpClient.Builder()
            .dispatcher(dispatcher)
            .connectionPool(ConnectionPool(5, 2, TimeUnit.MINUTES))
            .addNetworkInterceptor(SafeHeaderInterceptor())
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .writeTimeout(20, TimeUnit.SECONDS)
            .build()
    }

    /**
     * 🛡️ ఇమేజ్ అభ్యర్థనలకు Referer మరియు User-Agent హెడర్‌లను జోడించే ఇంటర్‌సెప్టర్.
     * అలాగే నెట్‌వర్క్ ఎగ్రెస్‌ను నివారించడానికి రెస్పాన్స్‌లో లాంగ్-టర్మ్ కాషింగ్ హెడర్లను నిర్ధారిస్తుంది.
     */
    private class SafeHeaderInterceptor : Interceptor {
        override fun intercept(chain: Interceptor.Chain): Response {
            val originalRequest = chain.request()
            val url = originalRequest.url.toString()

            val requestToProceed = if (url.contains("firebasestorage.googleapis.com", ignoreCase = true) || url.contains("wsrv.nl", ignoreCase = true)) {
                originalRequest
            } else {
                val referer = when {
                    url.contains("eenadu", ignoreCase = true) -> "https://www.eenadu.net/"
                    url.contains("sakshi", ignoreCase = true) -> "https://www.sakshi.com/"
                    url.contains("suryaa", ignoreCase = true) -> "https://www.suryaa.com/"
                    url.contains("andhrajyothy", ignoreCase = true) -> "https://www.andhrajyothy.com/"
                    url.contains("andhrabhoomi", ignoreCase = true) -> "https://www.andhrabhoomi.net/"
                    url.contains("vaartha", ignoreCase = true) -> "https://www.vaartha.com/"
                    url.contains("greatandhra", ignoreCase = true) -> "https://www.greatandhra.com/"
                    url.contains("123telugu", ignoreCase = true) -> "https://www.123telugu.com/"
                    url.contains("timesofindia", ignoreCase = true) || url.contains("indiatimes", ignoreCase = true) || url.contains("toiimg", ignoreCase = true) -> "https://timesofindia.indiatimes.com/"
                    else -> "https://www.google.com/"
                }

                originalRequest.newBuilder()
                    .header("Referer", referer)
                    .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
                    .build()
            }

            val response = chain.proceed(requestToProceed)

            // Force immutable client-side caching to prevent repeated Cloud Storage downloads
            return if (response.isSuccessful) {
                response.newBuilder()
                    .header("Cache-Control", "public, max-age=31536000, immutable")
                    .removeHeader("Pragma")
                    .build()
            } else {
                response
            }
        }
    }

    private fun getDirectorySize(dir: File): Long {
        var size: Long = 0
        dir.walkTopDown().forEach { if (it.isFile) size += it.length() }
        return size
    }

    private fun deleteDir(dir: File?): Boolean {
        if (dir != null && dir.isDirectory) {
            val children = dir.list()
            if (children != null) {
                for (i in children.indices) {
                    val success = deleteDir(File(dir, children[i]))
                    if (!success) {
                        return false
                    }
                }
            }
            return dir.delete()
        } else if (dir != null && dir.isFile) {
            return dir.delete()
        } else {
            return false
        }
    }
}
