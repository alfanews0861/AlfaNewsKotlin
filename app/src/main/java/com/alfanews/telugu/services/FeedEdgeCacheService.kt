package com.alfanews.telugu.services

import android.util.Log
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.models.NewsPost
import com.alfanews.telugu.models.mapMapToNewsPost
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

data class CachedHomeFeedResult(
    val main: List<NewsPost>,
    val statePosts: List<NewsPost>,
    val local: List<NewsPost>,
    val greeting: NewsPost?,
    val mainLastTs: Long?,
    val stateLastTs: Long?,
    val localLastTs: Long?,
    val activeSurveys: List<NewsPost> = emptyList(),
    val hasSurveysField: Boolean = false
)

data class CachedLocalFeedResult(
    val posts: List<NewsPost>,
    val lastTs: Long?
)

data class CachedVerifiedReportersResult(
    val ids: Set<String>,
    val names: Set<String>
)

/**
 * Server-Side CDN Edge Cache client (/api/feed).
 *
 * - Zero disk cache on user device (no OkHttp Cache directory attached).
 * - Automatic Gzip compression via OkHttp (~20-35 KB per full cold start vs 4.5 MB Firestore SDK).
 * - Balanced timeouts (4.0s connect / 5.0s read) so mobile networks & cold starts hit CDN instead of
 *   prematurely falling back to 6 parallel direct Firestore queries.
 */
object FeedEdgeCacheService {
    private const val TAG = "FeedEdgeCacheService"
    private const val FEED_ENDPOINT = "https://alfanews.app/api/feed"

    private val gson = Gson()
    private val mapType = object : TypeToken<Map<String, Any?>>() {}.type

    private val httpClient: OkHttpClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(4000L, TimeUnit.MILLISECONDS)
            .readTimeout(5000L, TimeUnit.MILLISECONDS)
            .writeTimeout(4000L, TimeUnit.MILLISECONDS)
            .cache(null) // Strictly NO local disk cache on phone
            .build()
    }

    suspend fun fetchHomeFeed(
        collection: String,
        stateCode: String?,
        district: String?,
        language: Language,
        limit: Int = 25,
        mainBeforeMs: Long? = null,
        localBeforeMs: Long? = null
    ): CachedHomeFeedResult? = withContext(Dispatchers.IO) {
        try {
            val urlBuilder = FEED_ENDPOINT.toHttpUrl().newBuilder()
                .addQueryParameter("type", "home")
                .addQueryParameter("col", collection.ifBlank { "news" })
                .addQueryParameter("limit", limit.coerceIn(5, 35).toString())
                .addQueryParameter("lang", language.code)

            if (!stateCode.isNullOrBlank()) {
                urlBuilder.addQueryParameter("state", stateCode.trim())
            }
            if (!district.isNullOrBlank()) {
                urlBuilder.addQueryParameter("district", district.trim())
            }
            if (mainBeforeMs != null && mainBeforeMs > 0L) {
                urlBuilder.addQueryParameter("mainBeforeMs", mainBeforeMs.toString())
            }
            if (localBeforeMs != null && localBeforeMs > 0L) {
                urlBuilder.addQueryParameter("localBeforeMs", localBeforeMs.toString())
            }

            val root = executeGetJson(urlBuilder.build().toString()) ?: return@withContext null
            if (root["ok"] != true) return@withContext null

            val main = parsePostList(root["main"], language)
            val statePosts = parsePostList(root["statePosts"], language)
            val local = parsePostList(root["local"], language)
            val greeting = parseSinglePost(root["greeting"], language)
            val hasSurveysField = root.containsKey("activeSurveys")
            val activeSurveys = if (hasSurveysField) parsePostList(root["activeSurveys"], language) else emptyList()

            if (main.isEmpty() && statePosts.isEmpty() && local.isEmpty()) {
                return@withContext null
            }

            val cursors = root["cursors"] as? Map<*, *>
            val mainLastTs = (cursors?.get("mainLastTs") as? Number)?.toLong()
                ?: main.lastOrNull()?.timestamp
            val stateLastTs = (cursors?.get("stateLastTs") as? Number)?.toLong()
                ?: statePosts.lastOrNull()?.timestamp
            val localLastTs = (cursors?.get("localLastTs") as? Number)?.toLong()
                ?: local.lastOrNull()?.timestamp

            CachedHomeFeedResult(
                main = main,
                statePosts = statePosts,
                local = local,
                greeting = greeting,
                mainLastTs = mainLastTs,
                stateLastTs = stateLastTs,
                localLastTs = localLastTs,
                activeSurveys = activeSurveys,
                hasSurveysField = hasSurveysField
            )
        } catch (e: Exception) {
            Log.w(TAG, "fetchHomeFeed fallback to Firestore: ${e.message}")
            null
        }
    }

    suspend fun fetchLocalFeed(
        collection: String,
        stateCode: String?,
        district: String?,
        language: Language,
        limit: Int = 20,
        beforeMs: Long? = null
    ): CachedLocalFeedResult? = withContext(Dispatchers.IO) {
        try {
            val urlBuilder = FEED_ENDPOINT.toHttpUrl().newBuilder()
                .addQueryParameter("type", "local")
                .addQueryParameter("col", collection.ifBlank { "news" })
                .addQueryParameter("limit", limit.coerceIn(5, 35).toString())
                .addQueryParameter("lang", language.code)

            if (!stateCode.isNullOrBlank()) {
                urlBuilder.addQueryParameter("state", stateCode.trim())
            }
            if (!district.isNullOrBlank()) {
                urlBuilder.addQueryParameter("district", district.trim())
            }
            if (beforeMs != null && beforeMs > 0L) {
                urlBuilder.addQueryParameter("localBeforeMs", beforeMs.toString())
            }

            val root = executeGetJson(urlBuilder.build().toString()) ?: return@withContext null
            if (root["ok"] != true) return@withContext null

            val posts = parsePostList(root["posts"], language)
            if (posts.isEmpty()) return@withContext null

            val cursors = root["cursors"] as? Map<*, *>
            val lastTs = (cursors?.get("lastTs") as? Number)?.toLong()
                ?: posts.lastOrNull()?.timestamp

            CachedLocalFeedResult(
                posts = posts,
                lastTs = lastTs
            )
        } catch (e: Exception) {
            Log.w(TAG, "fetchLocalFeed fallback to Firestore: ${e.message}")
            null
        }
    }

    suspend fun fetchVerifiedReporters(): CachedVerifiedReportersResult? = withContext(Dispatchers.IO) {
        try {
            val url = FEED_ENDPOINT.toHttpUrl().newBuilder()
                .addQueryParameter("type", "verified_reporters")
                .build()
                .toString()

            val root = executeGetJson(url) ?: return@withContext null
            if (root["ok"] != true) return@withContext null

            val rawIds = (root["ids"] as? List<*>) ?: emptyList<Any?>()
            val rawNames = (root["names"] as? List<*>) ?: emptyList<Any?>()

            val ids = rawIds.mapNotNull { it?.toString()?.trim()?.takeIf { s -> s.isNotEmpty() } }.toSet()
            val names = rawNames.mapNotNull { it?.toString()?.trim()?.lowercase()?.takeIf { s -> s.isNotEmpty() } }.toSet()

            if (ids.isEmpty() && names.isEmpty()) return@withContext null
            CachedVerifiedReportersResult(ids = ids, names = names)
        } catch (e: Exception) {
            Log.w(TAG, "fetchVerifiedReporters edge fetch failed: ${e.message}")
            null
        }
    }

    suspend fun fetchOccupiedMandals(district: String): List<String>? = withContext(Dispatchers.IO) {
        val clean = district.trim()
        if (clean.isEmpty()) return@withContext null
        try {
            val url = FEED_ENDPOINT.toHttpUrl().newBuilder()
                .addQueryParameter("type", "occupied_mandals")
                .addQueryParameter("district", clean)
                .build()
                .toString()

            val root = executeGetJson(url) ?: return@withContext null
            if (root["ok"] != true) return@withContext null
            val rawList = (root["occupiedMandals"] as? List<*>) ?: return@withContext null
            rawList.mapNotNull { it?.toString()?.trim()?.takeIf { s -> s.isNotEmpty() } }
        } catch (e: Exception) {
            Log.w(TAG, "fetchOccupiedMandals edge fetch failed: ${e.message}")
            null
        }
    }

    /**
     * Fetches the single nationwide occupied mandals map across all Indian districts
     * (~3-5 KB gzipped, cached 2 hours on global CDN). Zero direct Firestore reads/egress.
     */
    suspend fun fetchOccupiedMandalsMap(): Map<String, List<String>>? = withContext(Dispatchers.IO) {
        try {
            val url = FEED_ENDPOINT.toHttpUrl().newBuilder()
                .addQueryParameter("type", "occupied_mandals_map")
                .build()
                .toString()

            val root = executeGetJson(url) ?: return@withContext null
            if (root["ok"] != true) return@withContext null
            val rawByDistrict = (root["byDistrict"] as? Map<*, *>) ?: return@withContext null

            val result = HashMap<String, List<String>>(rawByDistrict.size)
            for ((k, v) in rawByDistrict) {
                val distKey = k?.toString()?.trim() ?: continue
                if (distKey.isEmpty()) continue
                val rawList = v as? List<*> ?: continue
                val mandals = rawList.mapNotNull { it?.toString()?.trim()?.takeIf { s -> s.isNotEmpty() } }
                if (mandals.isNotEmpty()) {
                    result[distKey] = mandals
                }
            }
            result
        } catch (e: Exception) {
            Log.w(TAG, "fetchOccupiedMandalsMap edge fetch failed: ${e.message}")
            null
        }
    }

    private fun executeGetJson(url: String): Map<String, Any?>? {
        val request = Request.Builder()
            .url(url)
            .get()
            .header("Accept", "application/json")
            .build()

        httpClient.newCall(request).execute().use { response ->
            if (!response.isSuccessful) return null
            val contentType = response.header("Content-Type") ?: ""
            if (!contentType.contains("application/json", ignoreCase = true)) return null
            val bodyStr = response.body?.string() ?: return null
            if (bodyStr.isBlank()) return null
            @Suppress("UNCHECKED_CAST")
            return gson.fromJson<Map<String, Any?>>(bodyStr, mapType)
        }
    }

    private fun parsePostList(raw: Any?, language: Language): List<NewsPost> {
        val list = raw as? List<*> ?: return emptyList()
        return list.mapNotNull { item -> parseSinglePost(item, language) }
    }

    private fun parseSinglePost(raw: Any?, language: Language): NewsPost? {
        val rawMap = raw as? Map<*, *> ?: return null
        val id = rawMap["id"]?.toString()?.trim()
        if (id.isNullOrBlank()) return null
        val typedMap = HashMap<String, Any?>(rawMap.size)
        for ((k, v) in rawMap) {
            if (k != null) typedMap[k.toString()] = v
        }
        return try {
            mapMapToNewsPost(id, typedMap, language)
        } catch (e: Exception) {
            null
        }
    }
}
