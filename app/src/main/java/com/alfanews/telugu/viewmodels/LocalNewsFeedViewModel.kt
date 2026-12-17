package com.alfanews.telugu.viewmodels

import android.annotation.SuppressLint
import android.app.Application
import android.content.Context
import android.location.Geocoder
import android.util.Log
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.models.NewsPost
import com.alfanews.telugu.models.User
import com.alfanews.telugu.services.AnalyticsService
import com.alfanews.telugu.services.FirebaseService
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.Constants
import com.alfanews.telugu.BuildConfig
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.Query
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import java.util.Locale

class LocalNewsFeedViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = PreferenceManager.getInstance(application)
    private var currentLanguage: Language = Language.TELUGU
    
    init {
        viewModelScope.launch {
            prefs.districtChanges.collectLatest { district ->
                if (district != _activeDistrict.value) {
                    _activeDistrict.value = district
                    loadNews(prefs.language, null)
                }
            }
        }
    }

    private val _news = MutableStateFlow<List<NewsPost>>(emptyList())
    val news: StateFlow<List<NewsPost>> = _news.asStateFlow()
    
    private val _loading = MutableStateFlow(true)
    val loading: StateFlow<Boolean> = _loading.asStateFlow()

    private val _isOnline = MutableStateFlow(true)
    val isOnline: StateFlow<Boolean> = _isOnline.asStateFlow()
    
    private val _hasMore = MutableStateFlow(true)
    val hasMore: StateFlow<Boolean> = _hasMore.asStateFlow()
    
    private val _activeDistrict = MutableStateFlow(prefs.getEffectiveDistrict())
    val activeDistrict: StateFlow<String?> = _activeDistrict.asStateFlow()
    
    private val _localAds = MutableStateFlow<List<com.alfanews.telugu.models.LocalAd>>(emptyList())
    val localAds: StateFlow<List<com.alfanews.telugu.models.LocalAd>> = _localAds.asStateFlow()

    private val _isDetecting = MutableStateFlow(false)
    val isDetecting: StateFlow<Boolean> = _isDetecting.asStateFlow()

    private val _lastRefreshTime = MutableStateFlow(0L)
    val lastRefreshTime: StateFlow<Long> = _lastRefreshTime.asStateFlow()

    private val _shouldScrollToTop = MutableStateFlow(false)
    val shouldScrollToTop: StateFlow<Boolean> = _shouldScrollToTop.asStateFlow()

    fun resetScrollSignal() {
        _shouldScrollToTop.value = false
    }

    fun requestScrollToTop() {
        _shouldScrollToTop.value = true
    }

    fun prependPost(post: NewsPost) {
        pinnedPost = post
        val cleanExisting = _news.value.filter { it.id != post.id && isNormalLocalNews(it) && isStateMatch(it, post.district ?: _activeDistrict.value) }
        _news.value = (listOf(post) + cleanExisting).distinctBy { it.id }
        _loading.value = false
    }

    fun navigateToPostId(postId: String) {
        if (postId.isBlank()) return
        val current = _news.value
        val existing = current.find { it.id == postId }
        if (existing != null) {
            prependPost(existing)
            requestScrollToTop()
        } else {
            viewModelScope.launch {
                try {
                    val activeStateCode = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(prefs.selectedState, _activeDistrict.value)
                        ?: prefs.getEffectiveStateCode()
                    val collectionName = com.alfanews.telugu.utils.EditionRegistry.getCollectionForEdition(activeStateCode, currentLanguage)
                    val doc = FirebaseService.db.collection(collectionName).document(postId).get().await()
                    if (doc.exists()) {
                        val post = convertToNewsPost(doc.id, doc.data ?: emptyMap())
                        if (post != null) {
                            prependPost(post)
                            requestScrollToTop()
                        }
                    }
                } catch (e: Exception) {
                    Log.e("LocalNewsFeedVM", "navigateToPostId error: ${e.message}")
                }
            }
        }
    }

    fun forceReload(language: Language, currentUser: User?) {
        lastDocument = null
        _hasMore.value = true
        loadNews(language, currentUser, forceRefresh = true)
    }

    private var pinnedPost: NewsPost? = null
    private var lastDocument: DocumentSnapshot? = null
    private var lastDocumentTs: Long? = null
    private var lastRefreshTimeLong: Long = 0
    private var lastLoadedCollection: String? = null
    private var lastLoadedStateCode: com.alfanews.telugu.utils.StateCode? = null
    private val pageSize = 20
    private var loadJob: Job? = null
    @Volatile private var isFetching = false
    @Volatile private var lastFetchStartTime: Long = 0L
    private var consecutiveEmptyLoads = 0
    
    fun setDistrict(district: String, initialPinnedPost: NewsPost? = null) {
        if (!Constants.isSpecificDistrict(district)) return
        if (initialPinnedPost != null) {
            pinnedPost = initialPinnedPost
        }
        val isSameDistrict = prefs.selectedDistrict == district && _activeDistrict.value == district
        if (isSameDistrict && initialPinnedPost == null) return

        if (initialPinnedPost == null && district != pinnedPost?.district) {
            pinnedPost = null
        }
        val oldDistrict = prefs.selectedDistrict ?: prefs.detectedDistrict
        if (initialPinnedPost != null) {
            _news.value = listOf(initialPinnedPost)
            _loading.value = false
        } else {
            _news.value = emptyList() // 🔄 Clear old news to avoid confusion when switching districts
            _loading.value = true     // 🔄 Show preparation screen
        }
        _hasMore.value = true
        prefs.selectedDistrict = district
        _activeDistrict.value = district
        AnalyticsService.logDistrictSelected(district, oldDistrict)
        loadNews(prefs.language, null, forceRefresh = (initialPinnedPost == null), isExplicitScrollToTop = true, initialPost = initialPinnedPost)
    }
    
    @SuppressLint("MissingPermission")
    fun detectLocation(context: Context, currentUser: User?) {
        val savedDistrict = prefs.selectedDistrict ?: currentUser?.district ?: prefs.detectedDistrict
        if (savedDistrict != null) {
            _activeDistrict.value = savedDistrict
            _isDetecting.value = false
            if (_news.value.isEmpty()) {
                loadNews(Language.TELUGU, currentUser)
            }
            return
        }

        if (_isDetecting.value) return
        _isDetecting.value = true
        
        viewModelScope.launch {
            try {
                withTimeout(2000L) {
                    val fusedLocationClient = LocationServices.getFusedLocationProviderClient(getApplication<Application>())
                    val loc = fusedLocationClient.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, null).await()
                    if (loc != null) {
                        val detectedDistrict = getDistrictFromCoords(loc.latitude, loc.longitude)
                        if (detectedDistrict != null) {
                            updateDetectedDistrict(detectedDistrict, currentUser)
                        } else {
                            finalizeDetection()
                        }
                    } else {
                        finalizeDetection()
                    }
                }
            } catch (e: Exception) {
                finalizeDetection()
            }
        }
    }

    private fun finalizeDetection() {
        _isDetecting.value = false
        _loading.value = false
    }

    private suspend fun getDistrictFromCoords(lat: Double, lon: Double): String? {
        return withContext(Dispatchers.IO) {
            try {
                val geocoder = Geocoder(getApplication(), Locale("te"))
                @Suppress("DEPRECATION")
                val addresses = geocoder.getFromLocation(lat, lon, 1)
                if (!addresses.isNullOrEmpty()) {
                    val address = addresses[0]
                    val localityPlace = address.locality ?: address.subLocality ?: address.subAdminArea
                    if (localityPlace != null) {
                        prefs.localPlace = localityPlace
                        prefs.lastLat = lat
                        prefs.lastLon = lon
                    }
                    val adminArea = address.adminArea ?: ""
                    if (adminArea.contains("Andhra", ignoreCase = true) || adminArea.contains("Telangana", ignoreCase = true)) {
                        val subAdmin = address.subAdminArea
                        val locality = address.locality
                        val detectedName = subAdmin ?: locality ?: adminArea
                        val district = findMatchingDistrict(detectedName)
                        if (district != null) {
                            val placeForMandal = locality ?: address.subLocality ?: address.featureName ?: localityPlace
                            val matchedMandal = com.alfanews.telugu.utils.LocationHierarchyManager.findMatchingMandal(district, placeForMandal)
                            if (matchedMandal != null) {
                                prefs.detectedMandal = matchedMandal
                            }
                            return@withContext district
                        }
                    }
                }
            } catch (e: Exception) { }
            null
        }
    }

    private fun updateDetectedDistrict(district: String, currentUser: User?) {
        prefs.saveDetectedDistrict(district)
        _activeDistrict.value = district
        _loading.value = false
        _isDetecting.value = false
        loadNews(Language.TELUGU, currentUser)
    }

    private fun findMatchingDistrict(name: String?): String? {
        if (name == null) return null
        return Constants.ALL_DISTRICTS.find { 
            it.contains(name, ignoreCase = true) || name.contains(it, ignoreCase = true)
        }
    }

    /**
     * స్థానిక వార్తల ఫీడ్‌లో కేవలం నిజమైన జిల్లా/మండల వార్తలను మాత్రమే అనుమతించాలి.
     * కార్టూన్లు (cartoons), శుభాకాంక్షలు (greetings), చరిత్ర (history), సర్వేలు (surveys) వంటి ప్రత్యేక పోస్ట్‌లు హోమ్ ఫీడ్ కోసమే, స్థానిక ఫీడ్ కోసం కాదు.
     */
    private fun isNormalLocalNews(post: NewsPost): Boolean {
        if (post.type == "cartoon" || post.type == "greeting" || post.type == "history" || post.type == "survey") return false
        if (post.category.equals("కార్టూన్", ignoreCase = true) || post.categories.any { it.equals("కార్టూన్", ignoreCase = true) }) return false
        return true
    }

    /**
     * జిల్లా ఫీడ్‌లో ఇతర రాష్ట్రాల వార్తలు (AP vs TS లేదా ఇతర 7 రాష్ట్రాలు) రాకుండా నిరోధిస్తుంది.
     */
    private fun isStateMatch(post: NewsPost, targetDistrict: String?): Boolean {
        if (targetDistrict.isNullOrBlank()) return true
        val targetStateCode = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(prefs.selectedState, targetDistrict)
            ?: com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(null, targetDistrict)
            ?: return true

        // 1. పోస్ట్ యొక్క stateCode / state / district నుండి కచ్చితమైన StateCode గుర్తించడం
        val postStateCode = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(
            post.stateCode?.takeIf { it.isNotBlank() } ?: post.state,
            post.district
        ) ?: if (post.location.isNotBlank()) {
            com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(null, post.location)
        } else null

        if (postStateCode != null && postStateCode != targetStateCode) {
            return false
        }

        return true
    }

    private fun getDistrictAliases(district: String?): List<String> {
        return Constants.getDistrictAliases(district)
    }


    private fun loadLocalAds(district: String) {
        viewModelScope.launch {
            try {
                val now = System.currentTimeMillis()
                val gson = Gson()
                
                // 1. Check Cache
                val cachedJson = prefs.getLocalAdsCache(district)
                val cacheTime = prefs.getLocalAdsTimestamp(district)
                val isCacheValid = (now - cacheTime) < (30L * 60L * 1000L) // 30 minutes
                
                val allAds = if (isCacheValid && cachedJson != null) {
                    Log.d("LocalNewsFeedVM", "Loading local ads from cache for $district")
                    val type = object : TypeToken<List<com.alfanews.telugu.models.LocalAd>>() {}.type
                    gson.fromJson<List<com.alfanews.telugu.models.LocalAd>>(cachedJson, type)
                } else {
                    Log.d("LocalNewsFeedVM", "Fetching local ads from Firestore for $district")
                    val snapshot = FirebaseService.db.collection("local_ads")
                        .whereEqualTo("status", com.alfanews.telugu.models.AdStatus.ACTIVE.name)
                        .limit(25)
                        .get().await()
                    
                    val ads = snapshot.documents.mapNotNull { com.alfanews.telugu.models.LocalAd.fromSnapshot(it) }
                    
                    // Save to cache
                    prefs.saveLocalAdsCache(district, gson.toJson(ads))
                    ads
                }

                val userStateCode = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(
                    prefs.selectedState,
                    district
                ) ?: prefs.getEffectiveStateCode()
                val userState = userStateCode.code
                val isTeluguEdition = userStateCode == com.alfanews.telugu.utils.StateCode.AP ||
                    userStateCode == com.alfanews.telugu.utils.StateCode.TS
                val teluguScriptRegex = Regex("[\\u0C00-\\u0C7F]")

                val validAds = allAds.filter { ad ->
                    val targetDist = ad.targetDistrict.trim()
                    val isForDistrict = targetDist.equals("ALL", ignoreCase = true) ||
                        targetDist.isEmpty() ||
                        targetDist.equals(district, ignoreCase = true)

                    val rawTargetState = ad.targetState.trim()
                    val isAllStates = rawTargetState.equals("ALL", ignoreCase = true) || rawTargetState.isEmpty()
                    val isForState = if (isAllStates) {
                        val inferredDistState = if (targetDist.isNotEmpty() && !targetDist.equals("ALL", ignoreCase = true)) {
                            com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(null, targetDist)
                        } else null
                        val hasLegacyTeluguText = !isTeluguEdition && (
                            teluguScriptRegex.containsMatchIn(ad.actionText) ||
                                teluguScriptRegex.containsMatchIn(targetDist)
                            )
                        (inferredDistState == null || inferredDistState == userStateCode) && !hasLegacyTeluguText
                    } else {
                        val resolvedTargetState = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(rawTargetState, null)
                        resolvedTargetState == userStateCode || rawTargetState.equals(userState, ignoreCase = true)
                    }

                    val isWithinDate = if (ad.adType == com.alfanews.telugu.models.AdType.TIME_BASED_FIXED) {
                        (ad.startDate ?: 0) <= now && (ad.endDate ?: Long.MAX_VALUE) >= now
                    } else true
                    val isNotFinished = if (ad.adType == com.alfanews.telugu.models.AdType.VIEWS_BASED) {
                        ad.viewsCurrent < ad.viewsOrdered
                    } else true
                    isForDistrict && isForState && isWithinDate && isNotFinished
                }
                
                // 2. Queue Logic (Seen vs Unseen)
                val seenIds = prefs.getSeenLocalAdIds()
                val unseenAds = validAds.filter { it.id !in seenIds }
                val seenAds = validAds.filter { it.id in seenIds }

                Log.d("LocalNewsFeedVM", "Ad Queue - Total: ${validAds.size}, Unseen: ${unseenAds.size}, Seen: ${seenAds.size}")

                if (unseenAds.isEmpty() && validAds.isNotEmpty()) {
                    Log.d("LocalNewsFeedVM", "All ads seen. Resetting seen list.")
                    prefs.clearSeenLocalAds()
                    _localAds.value = validAds.shuffled()
                } else {
                    _localAds.value = unseenAds.shuffled() + seenAds.shuffled()
                }
            } catch (e: Exception) {
                Log.e("LocalNewsFeedVM", "Error loading local ads: ${e.message}")
                _localAds.value = emptyList()
            }
        }
    }

    fun loadNews(
        language: Language,
        currentUser: User?,
        forceRefresh: Boolean = false,
        isExplicitScrollToTop: Boolean = false,
        initialPost: NewsPost? = null
    ) {
        if (prefs.cachedMinVersionCode > BuildConfig.VERSION_CODE) {
            Log.w("LocalNewsFeedVM", "Force update required (cachedMinVersionCode: ${prefs.cachedMinVersionCode} > ${BuildConfig.VERSION_CODE}). Skipping loadNews to avoid egress.")
            _loading.value = false
            return
        }
        currentLanguage = language
        if (initialPost != null) {
            pinnedPost = initialPost
        } else if (forceRefresh && (pinnedPost == null || pinnedPost?.district != _activeDistrict.value)) {
            pinnedPost = null
        }
        val rawDistrict = _activeDistrict.value ?: prefs.getEffectiveDistrict() ?: currentUser?.district ?: prefs.detectedDistrict
        val activeStateForFallback = prefs.getEffectiveStateCode()
        val district = if (rawDistrict != null && Constants.isSpecificDistrict(rawDistrict)) {
            rawDistrict
        } else {
            val stateDefaultDist = com.alfanews.telugu.utils.EditionRegistry.EDITIONS[activeStateForFallback]?.districts?.firstOrNull()
            val validFallback = currentUser?.district?.takeIf { Constants.isSpecificDistrict(it) }
                ?: prefs.detectedDistrict?.takeIf { Constants.isSpecificDistrict(it) }
                ?: stateDefaultDist
                ?: "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు"
            prefs.selectedDistrict = validFallback
            _activeDistrict.value = validFallback
            validFallback
        }
        
        val now = System.currentTimeMillis()
        // 🛡️ DEBOUNCE DOUBLE-RESUME: If a fetch is already in flight within the last 3.5 seconds and not forceRefresh, let it complete
        if (isFetching && !forceRefresh && (now - lastFetchStartTime < 3500L)) return
        if (isFetching && !forceRefresh) return

        loadJob?.cancel()
        lastFetchStartTime = now

        // 🔄 BACKGROUND LOAD: Only show full-screen loading if we have no news to show.
        if (_news.value.isEmpty()) {
            _loading.value = true 
        }
        isFetching = true
        loadLocalAds(district) 
        
        loadJob = viewModelScope.launch {
            if (!com.alfanews.telugu.utils.NetworkUtils.isOnline(getApplication())) {
                if (_news.value.isEmpty()) {
                    _isOnline.value = false
                    _loading.value = false
                    isFetching = false
                    return@launch
                }
            }
            _isOnline.value = true

            lastDocument = null
            lastDocumentTs = null
            _hasMore.value = true
            consecutiveEmptyLoads = 0
            
            try {
                val activeStateCode = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(prefs.selectedState, district)
                    ?: prefs.getEffectiveStateCode()
                val collectionName = com.alfanews.telugu.utils.EditionRegistry.getCollectionForEdition(activeStateCode, currentLanguage)
                val editionChanged = (lastLoadedCollection != null && lastLoadedCollection != collectionName) ||
                    (lastLoadedStateCode != null && lastLoadedStateCode != activeStateCode)
                if (editionChanged) {
                    _news.value = emptyList()
                    pinnedPost = null
                    _loading.value = true
                }
                lastLoadedCollection = collectionName
                lastLoadedStateCode = activeStateCode
                val newsRef = FirebaseService.db.collection(collectionName)

                // 🌐 PHASE 2: Server-Side CDN Edge Cache (/api/feed?type=local) on Page 1 — Zero Firestore Egress & 0 device disk cache!
                val edgeLocal = com.alfanews.telugu.services.FeedEdgeCacheService.fetchLocalFeed(
                    collection = collectionName,
                    stateCode = activeStateCode.name,
                    district = district,
                    language = currentLanguage,
                    limit = pageSize
                )
                if (edgeLocal != null && edgeLocal.posts.isNotEmpty()) {
                    val allowedEdge = withContext(Dispatchers.Default) {
                        edgeLocal.posts.filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                    }
                    if (allowedEdge.isNotEmpty()) {
                        lastDocumentTs = edgeLocal.lastTs ?: allowedEdge.lastOrNull()?.timestamp
                        _hasMore.value = (lastDocumentTs != null || edgeLocal.posts.size >= 5)
                        val rankedEdge = withContext(Dispatchers.Default) {
                            rankLocalNews(allowedEdge, district, currentUser)
                        }
                        val currentNews = _news.value
                        val pin = pinnedPost
                        val olderNews = currentNews.filter { cur ->
                            cur.id != pin?.id && rankedEdge.none { it.id == cur.id } && isNormalLocalNews(cur) && isStateMatch(cur, district)
                        }
                        _news.value = if (pin != null) {
                            (listOf(pin) + rankedEdge.filter { it.id != pin.id } + olderNews).distinctBy { it.id }
                        } else {
                            (rankedEdge + olderNews).distinctBy { it.id }
                        }
                        if (forceRefresh && isExplicitScrollToTop) {
                            try {
                                val deltaAliases = getDistrictAliases(district)
                                    .map { it.trim() }
                                    .filter { it.isNotBlank() }
                                    .distinct()
                                    .take(10)
                                    .ifEmpty { listOf(district) }
                                val deltaSnap = withTimeoutOrNull(2500L) {
                                    val q = if (deltaAliases.size > 1) {
                                        newsRef.whereEqualTo("approved", true)
                                            .whereIn("district", deltaAliases)
                                            .orderBy("timestamp", Query.Direction.DESCENDING)
                                            .limit(5)
                                    } else {
                                        newsRef.whereEqualTo("approved", true)
                                            .whereEqualTo("district", deltaAliases.first())
                                            .orderBy("timestamp", Query.Direction.DESCENDING)
                                            .limit(5)
                                    }
                                    q.get().await()
                                }
                                if (deltaSnap != null && !deltaSnap.isEmpty) {
                                    val existingIds = _news.value.map { it.id }.toSet()
                                    val brandNew = deltaSnap.documents.mapNotNull { convertToNewsPost(it.id, it.data ?: emptyMap()) }
                                        .filter { it.id !in existingIds && isNormalLocalNews(it) && isStateMatch(it, district) }
                                    if (brandNew.isNotEmpty()) {
                                        _news.value = (brandNew + _news.value).distinctBy { it.id }
                                    }
                                }
                            } catch (_: Exception) { }
                        }
                        _isOnline.value = com.alfanews.telugu.utils.NetworkUtils.isOnline(getApplication())
                        if (isExplicitScrollToTop) _shouldScrollToTop.value = true
                        _loading.value = false
                        val currentTime = System.currentTimeMillis()
                        lastRefreshTimeLong = currentTime
                        _lastRefreshTime.value = currentTime
                        Log.d("LocalNewsFeedVM", "🌐 Edge CDN Local Feed loaded ${rankedEdge.size} posts (0 Firestore egress)")
                        return@launch
                    }
                }

                var posts: List<NewsPost> = emptyList()
                var snapshot: com.google.firebase.firestore.QuerySnapshot? = null

                val districtAliases = getDistrictAliases(district)
                    .map { it.trim() }
                    .filter { it.isNotBlank() }
                    .distinct()
                val primaryAliases = if (districtAliases.isNotEmpty()) districtAliases.take(10) else listOf(district)

                // ⚡ FAST PATH: Server direct top 5 news (< 300ms) to dismiss loading fast without cache
                // Runs on cold start (_news empty) AND on stale resume/forceRefresh so fresh news hits screen in < 300ms
                if (_news.value.isEmpty() || forceRefresh) {
                    try {
                        val fastSnap = withTimeoutOrNull(2000L) {
                            val fastQuery = if (primaryAliases.size > 1) {
                                newsRef.whereEqualTo("approved", true)
                                    .whereIn("district", primaryAliases)
                                    .orderBy("timestamp", Query.Direction.DESCENDING)
                                    .limit(5)
                            } else {
                                newsRef.whereEqualTo("approved", true)
                                    .whereEqualTo("district", primaryAliases.firstOrNull() ?: district)
                                    .orderBy("timestamp", Query.Direction.DESCENDING)
                                    .limit(5)
                            }
                            fastQuery.get().await()
                        }
                        var fastPosts = if (fastSnap != null && !fastSnap.isEmpty) {
                            withContext(Dispatchers.Default) {
                                fastSnap.documents.mapNotNull { doc -> convertToNewsPost(doc.id, doc.data ?: emptyMap()) }
                                    .filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                            }
                        } else emptyList()

                        // 🚀 FAST FALLBACK: If district has zero posts, immediately fetch own-state news in < 300ms
                        // User must NEVER stare at an empty skeleton screen!
                        if (fastPosts.isEmpty()) {
                            val stateTags = com.alfanews.telugu.utils.EditionRegistry.getStateFirestoreAliases(activeStateCode)
                            val fastStateSnap = withTimeoutOrNull(1500L) {
                                newsRef.whereEqualTo("approved", true)
                                    .whereIn("state", stateTags)
                                    .orderBy("timestamp", Query.Direction.DESCENDING)
                                    .limit(5)
                                    .get().await()
                            }
                            if (fastStateSnap != null && !fastStateSnap.isEmpty) {
                                fastPosts = withContext(Dispatchers.Default) {
                                    fastStateSnap.documents.mapNotNull { doc -> convertToNewsPost(doc.id, doc.data ?: emptyMap()) }
                                        .filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                                }
                            }
                        }

                        if (fastPosts.isNotEmpty()) {
                            val currentNews = _news.value
                            val pin = pinnedPost
                            val rankedFast = rankLocalNews(fastPosts, district, currentUser)
                            val olderNews = currentNews.filter { cur -> cur.id != pin?.id && fastPosts.none { it.id == cur.id } && isNormalLocalNews(cur) && isStateMatch(cur, district) }
                            val targetAndFast = if (pin != null) listOf(pin) + rankedFast.filter { it.id != pin.id } else rankedFast
                            // 🚀 FRESH NEWS ALWAYS AT TOP: pin first (if present), rankedFast second, olderNews third!
                            _news.value = (targetAndFast + olderNews).distinctBy { it.id }
                            _loading.value = false
                            lastRefreshTimeLong = System.currentTimeMillis()
                            _lastRefreshTime.value = lastRefreshTimeLong
                            Log.d("LocalNewsFeedVM", "⚡ Server Fast Path: ${targetAndFast.size} fresh posts on screen in < 300ms")
                        }
                    } catch (e: Exception) {
                        Log.w("LocalNewsFeedVM", "Fast path error: ${e.message}")
                    }
                }

                try {
                    // 🚀 STEP 1: Search by 'district' field directly
                    val mainQuery = if (primaryAliases.size > 1) {
                        newsRef.whereEqualTo("approved", true)
                            .whereIn("district", primaryAliases)
                            .orderBy("timestamp", Query.Direction.DESCENDING)
                            .limit(pageSize.toLong())
                    } else {
                        newsRef.whereEqualTo("approved", true)
                            .whereEqualTo("district", primaryAliases.firstOrNull() ?: district)
                            .orderBy("timestamp", Query.Direction.DESCENDING)
                            .limit(pageSize.toLong())
                    }

                    val snap = withTimeoutOrNull(4000L) { mainQuery.get().await() }
                    if (snap != null && !snap.isEmpty) {
                        snapshot = snap
                        posts = withContext(Dispatchers.Default) {
                            snap.documents.mapNotNull { doc -> convertToNewsPost(doc.id, doc.data ?: emptyMap()) }
                                .filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                        }
                    }

                    // 🚀 STEP 2: Fallback - Search by categories array with whereArrayContainsAny
                    if (posts.isEmpty()) {
                        val categoryAliases = districtAliases.take(10)
                        val fallbackQuery = newsRef
                            .whereEqualTo("approved", true)
                            .whereArrayContainsAny("categories", categoryAliases)
                            .orderBy("timestamp", Query.Direction.DESCENDING)
                            .limit(pageSize.toLong())
                        
                        val fallbackSnapshot = withTimeoutOrNull(3000L) { fallbackQuery.get().await() }
                        if (fallbackSnapshot != null && !fallbackSnapshot.isEmpty) {
                            snapshot = fallbackSnapshot
                            posts = withContext(Dispatchers.Default) {
                                fallbackSnapshot.documents.mapNotNull { doc -> convertToNewsPost(doc.id, doc.data ?: emptyMap()) }
                                    .filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                            }
                        }
                    }

                    // 🚀 STEP 3: State-Level Fallback if district has zero local news right now
                    if (posts.isEmpty()) {
                        val stateTags = com.alfanews.telugu.utils.EditionRegistry.getStateFirestoreAliases(activeStateCode)
                            .ifEmpty { listOf(activeStateCode.code, "State") }
                        
                        val stateQuery = newsRef
                            .whereEqualTo("approved", true)
                            .whereIn("district", stateTags)
                            .orderBy("timestamp", Query.Direction.DESCENDING)
                            .limit(pageSize.toLong())
                        
                        val stateSnapshot = withTimeoutOrNull(3000L) { stateQuery.get().await() }
                        if (stateSnapshot != null && !stateSnapshot.isEmpty) {
                            snapshot = stateSnapshot
                            posts = withContext(Dispatchers.Default) {
                                stateSnapshot.documents.mapNotNull { doc -> convertToNewsPost(doc.id, doc.data ?: emptyMap()) }
                                    .filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                            }
                        }
                    }
                } catch (e: Exception) {
                    android.util.Log.e("LocalNewsFeedViewModel", "News fetch failed for " + district + ": " + e.message)
                }
                
                lastDocument = snapshot?.documents?.lastOrNull()
                _hasMore.value = (snapshot?.documents?.size ?: 0) >= 10
                
                val rankedPosts = withContext(Dispatchers.Default) {
                    rankLocalNews(posts, district, currentUser)
                }

                if (rankedPosts.isNotEmpty()) {
                    val currentNews = _news.value
                    val pin = pinnedPost
                    val olderNews = currentNews.filter { cur -> cur.id != pin?.id && rankedPosts.none { it.id == cur.id } && isNormalLocalNews(cur) && isStateMatch(cur, district) }
                    val finalPosts = if (pin != null) {
                        (listOf(pin) + rankedPosts.filter { it.id != pin.id } + olderNews).distinctBy { it.id }
                    } else {
                        (rankedPosts + olderNews).distinctBy { it.id }
                    }
                    _news.value = finalPosts
                } else if (_news.value.isEmpty()) {
                    // 🛡️ EMERGENCY LAST-RESORT: If district + category + state all returned empty,
                    // fetch top 5 approved general news so the user is NEVER stuck on a skeleton!
                    try {
                        val emergencySnap = withTimeoutOrNull(2000L) {
                            newsRef.whereEqualTo("approved", true)
                                .orderBy("timestamp", Query.Direction.DESCENDING)
                                .limit(5)
                                .get().await()
                        }
                        if (emergencySnap != null && !emergencySnap.isEmpty) {
                            val emergencyPosts = withContext(Dispatchers.Default) {
                                emergencySnap.documents.mapNotNull { doc -> convertToNewsPost(doc.id, doc.data ?: emptyMap()) }
                                    .filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                            }
                            if (emergencyPosts.isNotEmpty()) {
                                val pin = pinnedPost
                                _news.value = if (pin != null) (listOf(pin) + emergencyPosts.filter { it.id != pin.id }).distinctBy { it.id } else emergencyPosts
                            }
                        }
                    } catch (_: Exception) {}
                }
                _isOnline.value = com.alfanews.telugu.utils.NetworkUtils.isOnline(getApplication())
                // Only scroll to top on explicit user refresh (pull to refresh or district change)
                if (isExplicitScrollToTop) {
                    _shouldScrollToTop.value = true 
                }
                _loading.value = false 

                val currentTime = System.currentTimeMillis()
                lastRefreshTimeLong = currentTime
                _lastRefreshTime.value = currentTime
            } catch (e: Exception) {
                 _isOnline.value = com.alfanews.telugu.utils.NetworkUtils.isOnline(getApplication())
                 _hasMore.value = false
            } finally {
                _loading.value = false
                isFetching = false
            }
        }
    }

    fun loadMore(language: Language, currentUser: User?) {
        if (prefs.cachedMinVersionCode > BuildConfig.VERSION_CODE) {
            _hasMore.value = false
            return
        }
        currentLanguage = language
         val district = _activeDistrict.value ?: return
         val currentLastDoc = lastDocument
         val currentLastTs = lastDocumentTs
         if (!_hasMore.value || isFetching || (currentLastDoc == null && currentLastTs == null)) return
         
         viewModelScope.launch {
             isFetching = true
             try {
                 val activeStateCode = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(prefs.selectedState, district)
                     ?: prefs.getEffectiveStateCode()
                 val collectionName = com.alfanews.telugu.utils.EditionRegistry.getCollectionForEdition(activeStateCode, currentLanguage)

                 // 🌐 ZERO-EGRESS EDGE CACHE PAGINATION: Try /api/feed?type=local with beforeMs cursor first
                 if (currentLastDoc == null && currentLastTs != null) {
                     val edgeMore = com.alfanews.telugu.services.FeedEdgeCacheService.fetchLocalFeed(
                         collection = collectionName,
                         stateCode = activeStateCode.name,
                         district = district,
                         language = currentLanguage,
                         limit = pageSize,
                         beforeMs = currentLastTs
                     )
                     if (edgeMore != null && edgeMore.posts.isNotEmpty()) {
                         val filteredEdge = withContext(Dispatchers.Default) {
                             edgeMore.posts.filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                         }
                         if (edgeMore.lastTs != null && edgeMore.lastTs != lastDocumentTs) {
                             lastDocumentTs = edgeMore.lastTs
                         }
                         val currentIds = _news.value.map { it.id }.toSet()
                         val uniqueNewPosts = filteredEdge.filter { post: NewsPost -> !currentIds.contains(post.id) }
                         if (uniqueNewPosts.isNotEmpty()) {
                             val rankedNewPosts = withContext(Dispatchers.Default) {
                                 rankLocalNews(uniqueNewPosts, district, currentUser)
                             }
                             _news.value = _news.value + rankedNewPosts
                             consecutiveEmptyLoads = 0
                             _hasMore.value = (lastDocumentTs != null)
                             return@launch
                         } else {
                             consecutiveEmptyLoads++
                             if (consecutiveEmptyLoads < 6 && lastDocumentTs != null && edgeMore.posts.size >= 5) {
                                 _hasMore.value = true
                                 return@launch
                             }
                             // Otherwise fall through to Firestore backup query before giving up
                         }
                     }
                 }

                 val newsRef = FirebaseService.db.collection(collectionName)
                 var snapshot: com.google.firebase.firestore.QuerySnapshot? = null
                 val districtAliases = getDistrictAliases(district)
                     .map { it.trim() }
                     .filter { it.isNotBlank() }
                     .distinct()
                 val primaryAliases = if (districtAliases.isNotEmpty()) districtAliases.take(10) else listOf(district)
                 val newPosts = try {
                     var snap: com.google.firebase.firestore.QuerySnapshot? = null
                     val baseQuery = if (primaryAliases.size > 1) {
                         newsRef
                             .whereEqualTo("approved", true)
                             .whereIn("district", primaryAliases)
                             .orderBy("timestamp", Query.Direction.DESCENDING)
                     } else {
                         newsRef
                             .whereEqualTo("approved", true)
                             .whereEqualTo("district", primaryAliases.firstOrNull() ?: district)
                             .orderBy("timestamp", Query.Direction.DESCENDING)
                     }
                     val query = if (currentLastDoc != null) {
                         baseQuery.startAfter(currentLastDoc).limit(pageSize.toLong())
                     } else {
                         baseQuery.startAfter(com.google.firebase.Timestamp(java.util.Date(currentLastTs!!))).limit(pageSize.toLong())
                     }
                     
                     val res = withTimeoutOrNull(6000L) { query.get().await() }
                     if (res != null && !res.isEmpty) {
                         snap = res
                     } else {
                         // 🔄 FALLBACK: Try categories array with whereArrayContainsAny
                         val categoryAliases = districtAliases.take(10)
                         val backupBase = newsRef
                             .whereEqualTo("approved", true)
                             .whereArrayContainsAny("categories", categoryAliases)
                             .orderBy("timestamp", Query.Direction.DESCENDING)
                         val backupQuery = if (currentLastDoc != null) {
                             backupBase.startAfter(currentLastDoc).limit(pageSize.toLong())
                         } else {
                             backupBase.startAfter(com.google.firebase.Timestamp(java.util.Date(currentLastTs!!))).limit(pageSize.toLong())
                         }
                         val backupRes = withTimeoutOrNull(5000L) { backupQuery.get().await() }
                         if (backupRes != null && !backupRes.isEmpty) {
                             snap = backupRes
                         }
                     }
                     snapshot = snap

                     withContext(Dispatchers.Default) {
                         snap?.documents?.mapNotNull { doc -> convertToNewsPost(doc.id, doc.data ?: emptyMap()) }
                             ?.filter { isNormalLocalNews(it) && isStateMatch(it, district) } ?: emptyList()
                     }
                 } catch (e: Exception) {
                     android.util.Log.e("LocalNewsFeedViewModel", "LoadMore query failed: ${e.message}")
                     emptyList<NewsPost>()
                 }
                 
                 if (newPosts.isNotEmpty()) {
                     lastDocument = snapshot?.documents?.lastOrNull()
                     lastDocumentTs = null
                     _hasMore.value = (snapshot?.documents?.size ?: 0) >= 5
                     
                     val currentIds = _news.value.map { it.id }.toSet()
                     val uniqueNewPosts = newPosts.filter { post: NewsPost -> !currentIds.contains(post.id) }
                     
                     if (uniqueNewPosts.isNotEmpty()) {
                         val rankedNewPosts = withContext(Dispatchers.Default) {
                             rankLocalNews(uniqueNewPosts, district, currentUser)
                         }
                         _news.value = _news.value + rankedNewPosts
                         consecutiveEmptyLoads = 0
                     } else {
                          consecutiveEmptyLoads++
                          if (consecutiveEmptyLoads >= 6) {
                              _hasMore.value = false
                          }
                      }
                 } else {
                     consecutiveEmptyLoads++
                     if (consecutiveEmptyLoads >= 6) {
                         _hasMore.value = false
                     }
                 }
             } catch (e: Exception) {
                 consecutiveEmptyLoads++
                 if (consecutiveEmptyLoads >= 6) {
                     _hasMore.value = false
                 }
             } finally {
                 isFetching = false
             }
         }
     }
    
    fun onAppResume(language: Language, currentUser: User?) {
        refreshIfStale(language, currentUser)
    }

    /**
     * ⚡ LIGHTWEIGHT DELTA REFRESH:
     * Fetches only top 5 fresh approved posts for the active district.
     * Prepends only brand new posts to in-memory feed without wiping or re-querying everything.
     */
    fun refreshFeedDelta(language: Language, currentUser: User?) {
        if (prefs.cachedMinVersionCode > BuildConfig.VERSION_CODE) {
            return
        }
        if (isFetching) return
        val currentPosts = _news.value
        if (currentPosts.isEmpty()) {
            loadNews(language, currentUser, forceRefresh = true, isExplicitScrollToTop = false)
            return
        }

        val now = System.currentTimeMillis()
        lastRefreshTimeLong = now
        _lastRefreshTime.value = now

        val district = _activeDistrict.value ?: prefs.selectedDistrict ?: prefs.detectedDistrict ?: "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు"
        val districtAliases = getDistrictAliases(district)
            .map { it.trim() }
            .filter { it.isNotBlank() }
            .distinct()
        val primaryAliases = if (districtAliases.isNotEmpty()) districtAliases.take(10) else listOf(district)

        viewModelScope.launch {
            try {
                if (!com.alfanews.telugu.utils.NetworkUtils.isOnline(getApplication())) return@launch
                val activeStateCode = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(prefs.selectedState, district)
                    ?: prefs.getEffectiveStateCode()
                val collectionName = com.alfanews.telugu.utils.EditionRegistry.getCollectionForEdition(activeStateCode, currentLanguage)
                val newsRef = FirebaseService.db.collection(collectionName)
                val deltaSnap = withTimeoutOrNull(3000L) {
                    val q = if (primaryAliases.size > 1) {
                        newsRef.whereEqualTo("approved", true)
                            .whereIn("district", primaryAliases)
                            .orderBy("timestamp", Query.Direction.DESCENDING)
                            .limit(5)
                    } else {
                        newsRef.whereEqualTo("approved", true)
                            .whereEqualTo("district", primaryAliases.firstOrNull() ?: district)
                            .orderBy("timestamp", Query.Direction.DESCENDING)
                            .limit(5)
                    }
                    q.get().await()
                }

                if (deltaSnap != null && !deltaSnap.isEmpty) {
                    val freshAllowed = withContext(Dispatchers.Default) {
                        deltaSnap.documents.mapNotNull { doc -> convertToNewsPost(doc.id, doc.data ?: emptyMap()) }
                            .filter { isNormalLocalNews(it) && isStateMatch(it, district) }
                    }
                    val existingIds = _news.value.map { it.id }.toSet()
                    val brandNew = freshAllowed.filter { it.id !in existingIds }

                    if (brandNew.isNotEmpty()) {
                        Log.d("LocalNewsFeedVM", "⚡ Delta refresh prepending ${brandNew.size} new local posts")
                        val rankedNew = rankLocalNews(brandNew, district, currentUser)
                        val currentList = _news.value
                        _news.value = (rankedNew + currentList).distinctBy { it.id }
                    } else {
                        Log.d("LocalNewsFeedVM", "⚡ Delta refresh: local feed is already up-to-date (0 new posts)")
                    }
                }
            } catch (e: Exception) {
                Log.w("LocalNewsFeedVM", "Local delta refresh failed silently: ${e.message}")
            }
        }
    }

    fun refreshIfStale(language: Language, currentUser: User?) {
        val now = System.currentTimeMillis()
        val isEmpty = _news.value.isEmpty()
        val isStale = (now - lastRefreshTimeLong > 45000L)
        if (isEmpty) {
            if (!isFetching || (now - lastFetchStartTime > 3500L)) {
                _isOnline.value = true
                loadNews(language, currentUser, forceRefresh = true, isExplicitScrollToTop = false)
            }
        } else if (isStale && !isFetching) {
            _isOnline.value = true
            refreshFeedDelta(language, currentUser)
        }
    }

    /**
     * 3-Tier ప్రాధాన్యత ఆర్డర్ లో జిల్లా వార్తలను ర్యాంక్ చేస్తుంది:
     * 1. Tier 1 (టాప్ ప్రయారిటీ): యూజర్ ఎక్కువగా చదివే మండలం / GPS గుర్తించిన మండలం వార్తలు
     * 2. Tier 2 (రెండవ ప్రయారిటీ): ఆ నియోజకవర్గంలోని (Assembly Constituency) ఇతర మండలాల వార్తలు
     * 3. Tier 3 (మూడవ ప్రయారిటీ): చుట్టుపక్కల నియోజకవర్గాలు & జిల్లాలోని ఇతర వార్తలు
     */
    private fun rankLocalNews(
        posts: List<NewsPost>,
        district: String,
        currentUser: User?
    ): List<NewsPost> {
        if (posts.isEmpty()) return emptyList()

        // 1. యూజర్ యొక్క ప్రాథమిక మండలాన్ని (Primary Mandal) గుర్తించడం
        val primaryMandal = prefs.getEffectiveUserMandal(district, currentUser)
        if (primaryMandal.isNullOrBlank()) {
            // Cold start or no reading/GPS signal: తాజా క్రమం (Timestamp DESC)
            return posts.sortedByDescending { it.timestamp }
        }

        // 2. ఆ మండలం చెందే అసెంబ్లీ నియోజకవర్గాన్ని (Constituency) గుర్తించడం
        val constituency = com.alfanews.telugu.utils.LocationHierarchyManager.getConstituencyForMandal(district, primaryMandal)
        val constituencyMandals = if (!constituency.isNullOrBlank()) {
            com.alfanews.telugu.utils.LocationHierarchyManager.getMandalsForConstituency(district, constituency)
        } else emptyList()

        // 3. 3-Tier గ్రూపింగ్
        val tier1Mandal = mutableListOf<NewsPost>()
        val tier2Constituency = mutableListOf<NewsPost>()
        val tier3District = mutableListOf<NewsPost>()

        for (post in posts) {
            val postMandal = com.alfanews.telugu.utils.LocationHierarchyManager.extractMandalFromPost(post, district)

            if (postMandal != null && isMandalMatch(postMandal, primaryMandal)) {
                tier1Mandal.add(post)
            } else if (postMandal != null && constituencyMandals.any { isMandalMatch(it, postMandal) }) {
                tier2Constituency.add(post)
            } else {
                tier3District.add(post)
            }
        }

        // ప్రతి గ్రూప్‌లో తాజా వార్తలకు ప్రాధాన్యత (Timestamp DESC)
        tier1Mandal.sortByDescending { it.timestamp }
        tier2Constituency.sortByDescending { it.timestamp }
        tier3District.sortByDescending { it.timestamp }

        // బ్లెండింగ్: యూజర్ మండలం -> ఆ నియోజకవర్గం -> జిల్లాలోని మిగతా వార్తలు
        return (tier1Mandal + tier2Constituency + tier3District).distinctBy { it.id }
    }

    private fun isMandalMatch(m1: String, m2: String): Boolean {
        val clean1 = m1.replace("అర్బన్", "").replace("రూరల్", "").replace("Urban", "", true).replace("Rural", "", true).trim()
        val clean2 = m2.replace("అర్బన్", "").replace("రూరల్", "").replace("Urban", "", true).replace("Rural", "", true).trim()
        return clean1.equals(clean2, ignoreCase = true) || clean1.contains(clean2, ignoreCase = true) || clean2.contains(clean1, ignoreCase = true)
    }

    private fun convertToNewsPost(id: String, data: Map<String, Any?>): NewsPost? {
        return try {
            com.alfanews.telugu.models.mapMapToNewsPost(id, data, currentLanguage)
        } catch (e: Exception) {
            null
        }
    }
}
