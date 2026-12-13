package com.alfanews.telugu.viewmodels

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.alfanews.telugu.models.ClassifiedAd
import com.alfanews.telugu.services.FirebaseService
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class ClassifiedsViewModel : ViewModel() {
    // Holds the raw, unfiltered list from Firestore
    private val _allAds = MutableStateFlow<List<ClassifiedAd>>(emptyList())

    // Holds the current category filter
    private val _selectedCategory = MutableStateFlow("All")
    val selectedCategory: StateFlow<String> = _selectedCategory.asStateFlow()

    // The final, filtered list of ads to be displayed by the UI
    private val _ads = MutableStateFlow<List<ClassifiedAd>>(emptyList())
    val ads: StateFlow<List<ClassifiedAd>> = _ads.asStateFlow()

    // Category counts map
    private val _categoryCounts = MutableStateFlow<Map<String, Int>>(emptyMap())
    val categoryCounts: StateFlow<Map<String, Int>> = _categoryCounts.asStateFlow()

    private val _loading = MutableStateFlow(false)
    val loading: StateFlow<Boolean> = _loading.asStateFlow()

    private var listenerRegistration: ListenerRegistration? = null

    init {
        // This coroutine will automatically re-filter the ads whenever
        // the full list or the selected category changes.
        viewModelScope.launch {
            combine(_allAds, _selectedCategory) { ads, category ->
                // Update counts whenever allAds changes
                val counts = ads.groupBy { it.category }.mapValues { it.value.size }
                _categoryCounts.value = counts

                if (category == "All") {
                    ads
                } else {
                    ads.filter { it.category == category }
                }
            }.collect { filteredAds ->
                _ads.value = filteredAds
            }
        }
    }

    fun setCategory(category: String) {
        _selectedCategory.value = category
    }

    fun loadAds(userId: String? = null, activeStateCode: com.alfanews.telugu.utils.StateCode? = null) {
        viewModelScope.launch {
            _loading.value = _allAds.value.isEmpty()
            listenerRegistration?.remove()

            // Safety watchdog: after 2.5s turn off loading state even if empty or slow
            launch {
                kotlinx.coroutines.delay(2500L)
                _loading.value = false
            }

            try {
                val adsRef = FirebaseService.db.collection("classifieds")
                val query = if (userId != null) {
                    adsRef.whereEqualTo("userId", userId).limit(50)
                } else {
                    adsRef.orderBy("timestamp", Query.Direction.DESCENDING).limit(50)
                }

                fun isAllowedForState(ad: ClassifiedAd): Boolean {
                    if (userId != null || activeStateCode == null) return true
                    val explicit = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(ad.stateCode, ad.district.ifBlank { ad.location })
                    if (explicit != null) return explicit == activeStateCode
                    // Legacy untagged Telugu classifieds belong exclusively to AP/TS
                    return activeStateCode == com.alfanews.telugu.utils.StateCode.AP ||
                        activeStateCode == com.alfanews.telugu.utils.StateCode.TS
                }

                fun parseAds(documents: List<com.google.firebase.firestore.DocumentSnapshot>): List<ClassifiedAd> {
                    return documents.mapNotNull { doc ->
                        try {
                            val data = doc.data ?: return@mapNotNull null
                            ClassifiedAd(
                                id = doc.id,
                                userId = data["userId"] as? String ?: "",
                                userName = data["userName"] as? String ?: "",
                                title = data["title"] as? String ?: "",
                                description = data["description"] as? String ?: "",
                                price = (data["price"] as? Number)?.toDouble() ?: 0.0,
                                category = data["category"] as? String ?: "",
                                location = data["location"] as? String ?: "",
                                stateCode = data["stateCode"] as? String ?: "",
                                district = data["district"] as? String ?: "",
                                imageUrl = data["imageUrl"] as? String ?: "",
                                contactPhone = data["contactPhone"] as? String ?: "",
                                whatsappNumber = data["whatsappNumber"] as? String,
                                timestamp = (data["timestamp"] as? com.google.firebase.Timestamp)?.toDate()?.time
                                    ?: System.currentTimeMillis()
                            )
                        } catch (e: Exception) {
                            null
                        }
                    }.filter { isAllowedForState(it) }.sortedByDescending { it.timestamp }
                }

                // 1. ⚡ Instant Cache (< 15ms)
                if (_allAds.value.isEmpty()) {
                    try {
                        val cachedSnap = query.get(com.google.firebase.firestore.Source.CACHE).await()
                        val cachedAds = parseAds(cachedSnap.documents)
                        if (cachedAds.isNotEmpty()) {
                            _allAds.value = cachedAds
                            _loading.value = false
                        }
                    } catch (_: Exception) {}
                }

                // 2. Live snapshot listener
                listenerRegistration = query.addSnapshotListener { snapshot, error ->
                    _loading.value = false
                    if (error != null) {
                        return@addSnapshotListener
                    }
                    if (snapshot != null) {
                        _allAds.value = parseAds(snapshot.documents)
                    }
                }
            } catch (e: Exception) {
                _loading.value = false
            }
        }
    }

    suspend fun deleteAd(adId: String): Result<Unit> {
        return try {
            FirebaseService.db.collection("classifieds")
                .document(adId)
                .delete()
                .await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    override fun onCleared() {
        super.onCleared()
        listenerRegistration?.remove()
    }
}
