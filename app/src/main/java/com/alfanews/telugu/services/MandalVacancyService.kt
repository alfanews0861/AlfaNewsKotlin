package com.alfanews.telugu.services

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Address
import android.location.Geocoder
import android.util.Log
import androidx.core.content.ContextCompat
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.models.User
import com.alfanews.telugu.utils.Constants
import com.alfanews.telugu.utils.EditionRegistry
import com.alfanews.telugu.utils.LocationHierarchyManager
import com.alfanews.telugu.utils.MandalVacancyResolver
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

data class RecruitmentApplyPrefill(
    val stateCode: StateCode? = null,
    val district: String? = null,
    val mandal: String? = null
)

data class RecruitmentVacancyResult(
    val stateCode: StateCode,
    val district: String,
    val targetMandal: String?,
    val userMandal: String?,
    val isNeighborMandal: Boolean,
    val userMandalOccupied: Boolean,
    val isLiveGpsMandal: Boolean = false
)

/**
 * Dynamic reporter vacancy resolver for the Android app.
 *
 * Priority Order (100% parity with Web App):
 * 1. Live GPS mandal/district first (checked against active reporters in Firestore;
 *    if vacant -> shows live GPS mandal; if occupied -> shows closest vacant neighboring mandal).
 * 2. App-selected mandal/district fallback ONLY if live GPS is denied, unavailable, or outside supported states.
 *
 * Nationwide zero-Firestore-egress architecture:
 * Fetches a single global CDN-cached snapshot (/api/feed?type=occupied_mandals_map, ~4 KB gzipped,
 * 2-hour CDN TTL) cached locally for 6 hours (with 7-day offline stale fallback) and ZERO direct
 * Firestore `users` reads from user devices.
 */
object MandalVacancyService {

    private const val TAG = "MandalVacancyService"
    private const val CACHE_TTL_MS = 15L * 60L * 1000L // 15 minutes for GPS & resolved card state
    private const val MAP_FRESH_TTL_MS = 6L * 60L * 60L * 1000L // 6 hours fresh device cache
    private const val MAP_STALE_OFFLINE_TTL_MS = 7L * 24L * 60L * 60L * 1000L // 7 days offline fallback

    private data class CacheEntry<T>(val ts: Long, val data: T)

    private sealed class LiveGeoResolution {
        data class Resolved(
            val stateCode: StateCode,
            val district: String,
            val mandal: String?
        ) : LiveGeoResolution()

        data object Unavailable : LiveGeoResolution()
    }

    private data class AppFallbackArea(
        val stateCode: StateCode,
        val district: String,
        val userMandal: String
    )

    private val gson = Gson()
    private val occupiedMapType = object : TypeToken<Map<String, List<String>>>() {}.type

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val geoMutex = Mutex()
    private val occupiedMapMutex = Mutex()
    private val vacancyMutex = Mutex()

    @Volatile
    private var cachedGeo: CacheEntry<LiveGeoResolution>? = null
    private var inFlightGeo: Deferred<LiveGeoResolution>? = null

    @Volatile
    private var cachedOccupiedMap: CacheEntry<Map<String, List<String>>>? = null
    private var inFlightOccupiedMap: Deferred<Map<String, List<String>>?>? = null

    private val vacancyCache = ConcurrentHashMap<String, CacheEntry<RecruitmentVacancyResult>>()
    private val inFlightVacancyLookups = HashMap<String, Deferred<RecruitmentVacancyResult>>()

    private fun readValidCachedGeo(): LiveGeoResolution? {
        val entry = cachedGeo ?: return null
        return if (System.currentTimeMillis() - entry.ts < CACHE_TTL_MS) entry.data else null
    }

    private fun isDistrictAliasMatch(candidate: String, canonicalDistrict: String): Boolean {
        val candLow = candidate.trim().lowercase(Locale.ROOT)
        val canonLow = canonicalDistrict.trim().lowercase(Locale.ROOT)
        if (candLow.isEmpty() || canonLow.isEmpty()) return false
        if (candLow == canonLow || candLow.contains(canonLow) || canonLow.contains(candLow)) {
            return true
        }
        val aliases = Constants.getDistrictAliases(canonicalDistrict) +
            EditionRegistry.getExpansionDistrictAliases(canonicalDistrict)
        return aliases.any { alias ->
            val aLow = alias.trim().lowercase(Locale.ROOT)
            aLow.length >= 3 && (candLow == aLow || candLow.contains(aLow))
        }
    }

    fun getDistrictDisplayName(district: String, lang: Language): String {
        val clean = district.trim()
        if (clean.isEmpty()) return ""
        if (lang == Language.TELUGU || lang == Language.ENGLISH) {
            return clean
        }
        val aliases = EditionRegistry.getExpansionDistrictAliases(clean)
        val scriptPredicate: (Char) -> Boolean = when (lang) {
            Language.HINDI, Language.MARATHI -> { ch -> ch in '\u0900'..'\u097F' }
            Language.PUNJABI -> { ch -> ch in '\u0A00'..'\u0A7F' }
            Language.GUJARATI -> { ch -> ch in '\u0A80'..'\u0AFF' }
            Language.TAMIL -> { ch -> ch in '\u0B80'..'\u0BFF' }
            Language.KANNADA -> { ch -> ch in '\u0C80'..'\u0CFF' }
            Language.MALAYALAM -> { ch -> ch in '\u0D00'..'\u0D7F' }
            Language.BENGALI, Language.ASSAMESE -> { ch -> ch in '\u0980'..'\u09FF' }
            Language.ODIA -> { ch -> ch in '\u0B00'..'\u0B7F' }
            Language.URDU -> { ch -> ch in '\u0600'..'\u06FF' }
            else -> { _ -> false }
        }
        return aliases.firstOrNull { alias -> alias.any(scriptPredicate) } ?: clean
    }

    private fun getSiblingMandalsInConstituency(district: String, mandal: String): List<String> {
        val normTarget = MandalVacancyResolver.normalizeMandalName(mandal)
        if (normTarget.isEmpty()) return emptyList()

        LocationHierarchyManager.CONSTITUENCY_MAP[district]?.values?.forEach { mandals ->
            if (mandals.any { MandalVacancyResolver.normalizeMandalName(it) == normTarget }) {
                return mandals
            }
        }
        EditionRegistry.EXPANSION_CONSTITUENCY_MAP[district]?.values?.forEach { mandals ->
            if (mandals.any { MandalVacancyResolver.normalizeMandalName(it) == normTarget }) {
                return mandals
            }
        }
        return emptyList()
    }

    private fun getAppFallbackArea(
        context: Context,
        currentUser: User?,
        selectedDistrict: String?
    ): AppFallbackArea {
        val prefs = PreferenceManager.getInstance(context)
        val district = (
            selectedDistrict?.takeIf { it.isNotBlank() }
                ?: currentUser?.district?.takeIf { it.isNotBlank() }
                ?: prefs.getEffectiveDistrict()
                ?: ""
            ).trim()

        val stateCode = EditionRegistry.resolveStateCode(null, district)
            ?: EditionRegistry.resolveStateCode(currentUser?.state, district)
            ?: prefs.getEffectiveStateCode()

        val userMandal = (
            prefs.selectedMandal?.takeIf { it.isNotBlank() }
                ?: currentUser?.assignedMandal?.takeIf { it.isNotBlank() }
                ?: prefs.detectedMandal?.takeIf { it.isNotBlank() }
                ?: ""
            ).trim()

        return AppFallbackArea(
            stateCode = stateCode,
            district = district,
            userMandal = userMandal
        )
    }

    private fun buildVacancyCacheKey(
        context: Context,
        currentUser: User?,
        selectedDistrict: String?,
        liveGeo: LiveGeoResolution
    ): String {
        return when (liveGeo) {
            is LiveGeoResolution.Resolved -> {
                if (!liveGeo.mandal.isNullOrBlank()) {
                    "geo|${liveGeo.stateCode.code}|${MandalVacancyResolver.normalizeMandalName(liveGeo.district)}|${MandalVacancyResolver.normalizeMandalName(liveGeo.mandal)}"
                } else {
                    val fallback = getAppFallbackArea(context, currentUser, selectedDistrict)
                    "geodist|${liveGeo.stateCode.code}|${MandalVacancyResolver.normalizeMandalName(liveGeo.district)}|${MandalVacancyResolver.normalizeMandalName(fallback.userMandal)}"
                }
            }
            LiveGeoResolution.Unavailable -> {
                val fallback = getAppFallbackArea(context, currentUser, selectedDistrict)
                "app|${fallback.stateCode.code}|${MandalVacancyResolver.normalizeMandalName(fallback.district)}|${MandalVacancyResolver.normalizeMandalName(fallback.userMandal)}"
            }
        }
    }

    /**
     * Synchronously returns a cached vacancy result ONLY after live GPS detection has settled
     * (resolved or unavailable), so card #5 renders instantaneously without stale app-selected data.
     */
    fun getCachedVacancy(
        context: Context,
        currentUser: User?,
        selectedDistrict: String?
    ): RecruitmentVacancyResult? {
        val geo = readValidCachedGeo() ?: return null
        val key = buildVacancyCacheKey(context, currentUser, selectedDistrict, geo)
        val entry = vacancyCache[key] ?: return null
        return if (System.currentTimeMillis() - entry.ts < CACHE_TTL_MS) entry.data else null
    }

    /**
     * Non-blocking background preload called when the feed opens (cards 1-4)
     * so the recruitment card at slot 0 (right after card #5) renders immediately.
     */
    fun preloadVacancy(
        context: Context,
        currentUser: User?,
        selectedDistrict: String?
    ) {
        val appCtx = context.applicationContext
        if (getCachedVacancy(appCtx, currentUser, selectedDistrict) != null) return
        serviceScope.launch {
            try {
                resolveDynamicVacancy(appCtx, currentUser, selectedDistrict)
            } catch (_: Exception) {
                // Ignore background preload failures
            }
        }
    }

    /**
     * Clears cached GPS status if location permission was just granted mid-session
     * so the next resolution picks up the live GPS mandal immediately.
     */
    fun invalidateGeoCache() {
        cachedGeo = null
    }

    /**
     * Priority #1: Resolves live GPS state, district, and mandal using FusedLocationProvider + Geocoder
     * with cross-script Telugu/English phonetic matching.
     */
    @SuppressLint("MissingPermission")
    private suspend fun resolveLiveGeoLocation(context: Context): LiveGeoResolution {
        readValidCachedGeo()?.let { return it }

        val deferred = geoMutex.withLock {
            readValidCachedGeo()?.let { return it }
            inFlightGeo?.takeIf { it.isActive } ?: serviceScope.async {
                performLiveGeoDetection(context.applicationContext)
            }.also { inFlightGeo = it }
        }

        return try {
            deferred.await()
        } catch (_: Exception) {
            LiveGeoResolution.Unavailable
        }
    }

    @SuppressLint("MissingPermission")
    private suspend fun performLiveGeoDetection(context: Context): LiveGeoResolution = withContext(Dispatchers.IO) {
        val hasFine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (!hasFine && !hasCoarse) {
            val result = LiveGeoResolution.Unavailable
            cachedGeo = CacheEntry(System.currentTimeMillis(), result)
            return@withContext result
        }

        try {
            val prefs = PreferenceManager.getInstance(context)
            val fusedClient = LocationServices.getFusedLocationProviderClient(context)

            val location = withTimeoutOrNull(4500L) {
                try {
                    fusedClient.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, null).await()
                } catch (_: Exception) {
                    null
                }
            } ?: withTimeoutOrNull(2000L) {
                try {
                    fusedClient.lastLocation.await()
                } catch (_: Exception) {
                    null
                }
            }

            val lat = location?.latitude ?: prefs.lastLat.takeIf { it != 0.0 }
            val lon = location?.longitude ?: prefs.lastLon.takeIf { it != 0.0 }

            if (lat == null || lon == null) {
                // Fallback to previously GPS-detected district/mandal if available
                val prevDist = prefs.detectedDistrict
                val prevMandal = prefs.detectedMandal
                if (!prevDist.isNullOrBlank()) {
                    val prevState = EditionRegistry.resolveStateCode(null, prevDist)
                    if (prevState != null) {
                        val resolved = LiveGeoResolution.Resolved(prevState, prevDist, prevMandal)
                        cachedGeo = CacheEntry(System.currentTimeMillis(), resolved)
                        return@withContext resolved
                    }
                }
                val unavailable = LiveGeoResolution.Unavailable
                cachedGeo = CacheEntry(System.currentTimeMillis(), unavailable)
                return@withContext unavailable
            }

            val addresses = mutableListOf<Address>()
            if (Geocoder.isPresent()) {
                try {
                    @Suppress("DEPRECATION")
                    Geocoder(context, Locale("te")).getFromLocation(lat, lon, 1)?.let { addresses.addAll(it) }
                } catch (_: Exception) { }
                try {
                    @Suppress("DEPRECATION")
                    Geocoder(context, Locale.ENGLISH).getFromLocation(lat, lon, 1)?.let { addresses.addAll(it) }
                } catch (_: Exception) { }
            }

            if (addresses.isNotEmpty()) {
                val rawAdminArea = addresses.firstNotNullOfOrNull { it.adminArea?.takeIf { s -> s.isNotBlank() } }
                val geoState: StateCode? = if (!rawAdminArea.isNullOrBlank()) {
                    // Respect explicit state name so out-of-footprint travelers fall back cleanly
                    EditionRegistry.resolveStateCode(rawAdminArea)
                } else {
                    EditionRegistry.suggestStateFromCoords(lat, lon)
                }

                if (geoState == null) {
                    val unavailable = LiveGeoResolution.Unavailable
                    cachedGeo = CacheEntry(System.currentTimeMillis(), unavailable)
                    return@withContext unavailable
                }

                val stateDistricts = EditionRegistry.EDITIONS[geoState]?.districts ?: emptyList()

                val geoDistrictCandidates = buildList {
                    addresses.forEach { addr ->
                        addr.subAdminArea?.let { add(it) }
                        addr.locality?.let { add(it) }
                    }
                }

                var geoDistrict = MandalVacancyResolver.matchGeoDistrict(
                    stateDistricts = stateDistricts,
                    geoDistrictCandidates = geoDistrictCandidates,
                    isDistrictAliasMatch = ::isDistrictAliasMatch
                )

                val geoMandalCandidates = buildList {
                    addresses.forEach { addr ->
                        addr.subLocality?.let { add(it) }
                        addr.locality?.let { add(it) }
                        addr.subAdminArea?.let { add(it) }
                        addr.featureName?.takeIf { !it.all { ch -> ch.isDigit() || ch == '-' || ch == '/' } }?.let { add(it) }
                    }
                }

                var geoMandal: String? = null
                if (geoDistrict != null) {
                    val districtMandals = EditionRegistry.getSubDistrictsForDistrict(geoDistrict, geoState)
                    geoMandal = MandalVacancyResolver.matchGeoAddressToMandal(
                        districtMandals = districtMandals,
                        geoCandidates = geoMandalCandidates
                    )
                } else if (geoMandalCandidates.isNotEmpty()) {
                    for (dist in stateDistricts) {
                        val matched = MandalVacancyResolver.matchGeoAddressToMandal(
                            districtMandals = EditionRegistry.getSubDistrictsForDistrict(dist, geoState),
                            geoCandidates = geoMandalCandidates
                        )
                        if (matched != null) {
                            geoDistrict = dist
                            geoMandal = matched
                            break
                        }
                    }
                }

                if (geoDistrict != null) {
                    val resolved = LiveGeoResolution.Resolved(
                        stateCode = geoState,
                        district = geoDistrict,
                        mandal = geoMandal
                    )
                    cachedGeo = CacheEntry(System.currentTimeMillis(), resolved)
                    return@withContext resolved
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "Live GPS mandal detection failed, using app fallback: ${e.message}")
        }

        val unavailable = LiveGeoResolution.Unavailable
        cachedGeo = CacheEntry(System.currentTimeMillis(), unavailable)
        unavailable
    }

    private fun parseOccupiedMapJson(json: String?): Map<String, List<String>>? {
        if (json.isNullOrBlank()) return null
        return try {
            @Suppress("UNCHECKED_CAST")
            gson.fromJson<Map<String, List<String>>>(json, occupiedMapType)
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Loads the single nationwide occupied-mandals map across all of India with:
     * 1. 6-hour RAM cache
     * 2. 6-hour SharedPreferences disk cache (static reporter metadata)
     * 3. Single-flight global CDN fetch (/api/feed?type=occupied_mandals_map, ~4 KB gzipped)
     * 4. 7-day stale offline disk fallback on network error
     * 5. ZERO direct Firestore `users` reads (never falls back to client Firestore queries!)
     */
    private suspend fun loadNationwideOccupiedMap(context: Context): Map<String, List<String>>? {
        val now = System.currentTimeMillis()
        cachedOccupiedMap?.let { entry ->
            if (now - entry.ts < MAP_FRESH_TTL_MS) return entry.data
        }

        val appCtx = context.applicationContext
        val prefs = PreferenceManager.getInstance(appCtx)
        val storedTs = prefs.getOccupiedMandalsMapTimestamp()
        if (storedTs > 0L && now - storedTs < MAP_FRESH_TTL_MS) {
            val parsed = parseOccupiedMapJson(prefs.getOccupiedMandalsMapCache())
            if (parsed != null) {
                cachedOccupiedMap = CacheEntry(storedTs, parsed)
                return parsed
            }
        }

        val deferred = occupiedMapMutex.withLock {
            val currentNow = System.currentTimeMillis()
            cachedOccupiedMap?.let { entry ->
                if (currentNow - entry.ts < MAP_FRESH_TTL_MS) return entry.data
            }
            inFlightOccupiedMap?.takeIf { it.isActive } ?: serviceScope.async {
                fetchAndCacheNationwideOccupiedMap(appCtx)
            }.also { inFlightOccupiedMap = it }
        }

        return try {
            deferred.await()
        } catch (_: Exception) {
            null
        }
    }

    private suspend fun fetchAndCacheNationwideOccupiedMap(
        context: Context
    ): Map<String, List<String>>? = withContext(Dispatchers.IO) {
        val prefs = PreferenceManager.getInstance(context)
        try {
            val edgeMap = FeedEdgeCacheService.fetchOccupiedMandalsMap()
            if (edgeMap != null) {
                val now = System.currentTimeMillis()
                cachedOccupiedMap = CacheEntry(now, edgeMap)
                try {
                    prefs.saveOccupiedMandalsMapCache(gson.toJson(edgeMap))
                } catch (_: Exception) {}
                return@withContext edgeMap
            }

            // Network/CDN unreachable -> safely serve up to 7-day stale device cache (NEVER hit Firestore!)
            val storedTs = prefs.getOccupiedMandalsMapTimestamp()
            if (storedTs > 0L && System.currentTimeMillis() - storedTs < MAP_STALE_OFFLINE_TTL_MS) {
                val stale = parseOccupiedMapJson(prefs.getOccupiedMandalsMapCache())
                if (stale != null) {
                    cachedOccupiedMap = CacheEntry(storedTs, stale)
                    return@withContext stale
                }
            }
            null
        } catch (e: Exception) {
            Log.w(TAG, "Nationwide occupied map fetch failed: ${e.message}")
            null
        } finally {
            occupiedMapMutex.withLock {
                inFlightOccupiedMap = null
            }
        }
    }

    private fun extractOccupiedForDistrict(
        occupiedMap: Map<String, List<String>>,
        district: String
    ): List<String> {
        val clean = district.trim()
        if (clean.isEmpty() || occupiedMap.isEmpty()) return emptyList()

        val candidates = LinkedHashSet<String>()
        candidates.add(clean)
        Constants.getDistrictAliases(clean).forEach { candidates.add(it) }
        EditionRegistry.getExpansionDistrictAliases(clean).forEach { candidates.add(it) }

        val lowerTargets = HashSet<String>(candidates.size)
        val normTargets = HashSet<String>(candidates.size)
        for (c in candidates) {
            val t = c.trim()
            if (t.isNotEmpty()) {
                lowerTargets.add(t.lowercase(Locale.ROOT))
                val norm = MandalVacancyResolver.normalizeMandalName(t)
                if (norm.isNotEmpty()) normTargets.add(norm)
            }
        }

        val merged = LinkedHashSet<String>()
        for ((distKey, mandals) in occupiedMap) {
            val keyLower = distKey.trim().lowercase(Locale.ROOT)
            val keyNorm = MandalVacancyResolver.normalizeMandalName(distKey)
            if (keyLower in lowerTargets || (keyNorm.isNotEmpty() && keyNorm in normTargets)) {
                merged.addAll(mandals)
            }
        }
        return merged.toList()
    }

    suspend fun resolveDynamicVacancy(
        context: Context,
        currentUser: User?,
        selectedDistrict: String?
    ): RecruitmentVacancyResult {
        val appCtx = context.applicationContext
        getCachedVacancy(appCtx, currentUser, selectedDistrict)?.let { return it }

        // Step 1: Always attempt live GPS location FIRST (Priority #1)
        val liveGeo = resolveLiveGeoLocation(appCtx)
        val cacheKey = buildVacancyCacheKey(appCtx, currentUser, selectedDistrict, liveGeo)

        vacancyCache[cacheKey]?.let { entry ->
            if (System.currentTimeMillis() - entry.ts < CACHE_TTL_MS) return entry.data
        }

        val deferred = vacancyMutex.withLock {
            vacancyCache[cacheKey]?.let { entry ->
                if (System.currentTimeMillis() - entry.ts < CACHE_TTL_MS) return entry.data
            }
            inFlightVacancyLookups[cacheKey]?.takeIf { it.isActive } ?: serviceScope.async {
                computeDynamicVacancy(appCtx, currentUser, selectedDistrict, liveGeo, cacheKey)
            }.also { inFlightVacancyLookups[cacheKey] = it }
        }

        return deferred.await()
    }

    private suspend fun computeDynamicVacancy(
        context: Context,
        currentUser: User?,
        selectedDistrict: String?,
        liveGeo: LiveGeoResolution,
        cacheKey: String
    ): RecruitmentVacancyResult {
        try {
            val appFallback = getAppFallbackArea(context, currentUser, selectedDistrict)

            val stateCode: StateCode
            var district: String
            var userMandal: String
            val isLiveGpsMandal: Boolean

            when (liveGeo) {
                is LiveGeoResolution.Resolved -> {
                    stateCode = liveGeo.stateCode
                    district = liveGeo.district
                    isLiveGpsMandal = !liveGeo.mandal.isNullOrBlank()
                    userMandal = if (!liveGeo.mandal.isNullOrBlank()) {
                        liveGeo.mandal
                    } else {
                        val gpsDistrictMandals = EditionRegistry.getSubDistrictsForDistrict(district, stateCode)
                        val appMandalInSameDistrict = appFallback.userMandal.isNotBlank() &&
                            gpsDistrictMandals.any {
                                MandalVacancyResolver.normalizeMandalName(it) ==
                                    MandalVacancyResolver.normalizeMandalName(appFallback.userMandal)
                            }
                        if (appMandalInSameDistrict) appFallback.userMandal else ""
                    }
                }
                LiveGeoResolution.Unavailable -> {
                    stateCode = appFallback.stateCode
                    district = appFallback.district
                    userMandal = appFallback.userMandal
                    isLiveGpsMandal = false
                }
            }

            val stateDistricts = EditionRegistry.EDITIONS[stateCode]?.districts ?: emptyList()
            if (district.isBlank() && stateDistricts.isNotEmpty()) {
                district = stateDistricts.first()
            }

            val districtMandals = EditionRegistry.getSubDistrictsForDistrict(district, stateCode)
            if (
                userMandal.isNotBlank() &&
                districtMandals.isNotEmpty() &&
                districtMandals.none {
                    MandalVacancyResolver.normalizeMandalName(it) ==
                        MandalVacancyResolver.normalizeMandalName(userMandal)
                }
            ) {
                userMandal = ""
            }

            // Load single nationwide occupied map (0 Firestore reads/egress; 1 cached 4KB CDN call per 6h)
            val occupiedMap = loadNationwideOccupiedMap(context)
            if (occupiedMap == null) {
                // Offline with no cached map -> show district-level card safely without falsely marking occupied mandals vacant
                return RecruitmentVacancyResult(
                    stateCode = stateCode,
                    district = district,
                    targetMandal = null,
                    userMandal = userMandal.ifBlank { null },
                    isNeighborMandal = false,
                    userMandalOccupied = false,
                    isLiveGpsMandal = isLiveGpsMandal
                )
            }

            val occupiedInDistrict = extractOccupiedForDistrict(occupiedMap, district)
            val siblingMandals = if (userMandal.isNotBlank()) {
                getSiblingMandalsInConstituency(district, userMandal)
            } else {
                emptyList()
            }

            val resolved = MandalVacancyResolver.resolveVacantMandalInDistrict(
                districtMandals = districtMandals,
                occupiedMandals = occupiedInDistrict,
                userMandal = userMandal,
                siblingMandals = siblingMandals
            )

            var finalResult: RecruitmentVacancyResult? = if (resolved != null) {
                RecruitmentVacancyResult(
                    stateCode = stateCode,
                    district = district,
                    targetMandal = resolved.targetMandal,
                    userMandal = resolved.userMandal,
                    isNeighborMandal = resolved.isNeighborMandal,
                    userMandalOccupied = resolved.userMandalOccupied,
                    isLiveGpsMandal = isLiveGpsMandal
                )
            } else {
                null
            }

            if (finalResult == null) {
                // Edge case: Every mandal in the district already has a reporter -> check up to 2 adjacent districts
                // Reuses the already-loaded nationwide occupiedMap in RAM (0 extra network calls!)
                val adjacentDistricts = MandalVacancyResolver.getAdjacentDistrictCandidates(
                    stateDistricts = stateDistricts,
                    currentDistrict = district,
                    maxCount = 2
                )
                for (adjDist in adjacentDistricts) {
                    val adjMandals = EditionRegistry.getSubDistrictsForDistrict(adjDist, stateCode)
                    if (adjMandals.isEmpty()) continue
                    val adjOccupied = extractOccupiedForDistrict(occupiedMap, adjDist)
                    val adjResolved = MandalVacancyResolver.resolveVacantMandalInDistrict(
                        districtMandals = adjMandals,
                        occupiedMandals = adjOccupied,
                        userMandal = null
                    )
                    if (adjResolved != null) {
                        finalResult = RecruitmentVacancyResult(
                            stateCode = stateCode,
                            district = adjDist,
                            targetMandal = adjResolved.targetMandal,
                            userMandal = userMandal.ifBlank { null },
                            isNeighborMandal = true,
                            userMandalOccupied = true,
                            isLiveGpsMandal = isLiveGpsMandal
                        )
                        break
                    }
                }
            }

            val output = finalResult ?: RecruitmentVacancyResult(
                stateCode = stateCode,
                district = district,
                targetMandal = null,
                userMandal = userMandal.ifBlank { null },
                isNeighborMandal = false,
                userMandalOccupied = false,
                isLiveGpsMandal = isLiveGpsMandal
            )

            vacancyCache[cacheKey] = CacheEntry(System.currentTimeMillis(), output)
            return output
        } finally {
            vacancyMutex.withLock {
                inFlightVacancyLookups.remove(cacheKey)
            }
        }
    }
}
