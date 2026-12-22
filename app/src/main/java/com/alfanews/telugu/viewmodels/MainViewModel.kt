package com.alfanews.telugu.viewmodels

import android.app.Application
import android.content.Context
import android.net.Uri
import android.util.Log
import android.widget.Toast
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.alfanews.telugu.models.*
import com.alfanews.telugu.services.AnalyticsService
import com.alfanews.telugu.services.FirebaseService
import com.alfanews.telugu.utils.Constants
import com.alfanews.telugu.utils.NotificationHelper
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode
import com.alfanews.telugu.utils.uploadImageToStorage
import com.google.firebase.Timestamp
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.SetOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import java.util.Date

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val prefs = PreferenceManager.getInstance(application)
    private var userListener: ListenerRegistration? = null
    private var newsListener: ListenerRegistration? = null
    private var appConfigListener: ListenerRegistration? = null
    private var authStateListener: com.google.firebase.auth.FirebaseAuth.AuthStateListener? = null
    private val appStartTime = System.currentTimeMillis()

    private val _currentUser = MutableStateFlow<User?>(null)
    val currentUser: StateFlow<User?> = _currentUser.asStateFlow()

    private val _language = MutableStateFlow(prefs.language)
    val language: StateFlow<Language> = _language.asStateFlow()

    private val _activeTab = MutableStateFlow("home")
    val activeTab: StateFlow<String> = _activeTab.asStateFlow()

    private val _adminActivePage = MutableStateFlow("profile")
    val adminActivePage: StateFlow<String> = _adminActivePage.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _themeMode = MutableStateFlow(prefs.themeMode)
    val themeMode: StateFlow<ThemeMode> = _themeMode.asStateFlow()

    private val _showOnboarding = MutableStateFlow(prefs.shouldShowOnboarding)
    val showOnboarding: StateFlow<Boolean> = _showOnboarding.asStateFlow()

    private val _showRatingDialog = MutableStateFlow(false)
    val showRatingDialog: StateFlow<Boolean> = _showRatingDialog.asStateFlow()

    private val _isUpdateDownloaded = MutableStateFlow(false)
    val isUpdateDownloaded: StateFlow<Boolean> = _isUpdateDownloaded.asStateFlow()

    private val _minVersionCode = MutableStateFlow(prefs.cachedMinVersionCode)
    val minVersionCode: StateFlow<Int> = _minVersionCode.asStateFlow()

    private val _notificationsGranted = MutableStateFlow(true)
    val notificationsGranted: StateFlow<Boolean> = _notificationsGranted.asStateFlow()

    private val _activeDistrict = MutableStateFlow(prefs.getEffectiveDistrict())
    val activeDistrict: StateFlow<String?> = _activeDistrict.asStateFlow()

    private val _showDistrictPicker = MutableStateFlow(false)
    val showDistrictPicker: StateFlow<Boolean> = _showDistrictPicker.asStateFlow()

    private val _showRegionSetup = MutableStateFlow(!prefs.isRegionSetupDone)
    val showRegionSetup: StateFlow<Boolean> = _showRegionSetup.asStateFlow()

    private val _isMandatoryRegionSetup = MutableStateFlow(!prefs.isRegionSetupDone)
    val isMandatoryRegionSetup: StateFlow<Boolean> = _isMandatoryRegionSetup.asStateFlow()

    private val _newNewsNotification = MutableStateFlow<NewsPost?>(null)
    val newNewsNotification: StateFlow<NewsPost?> = _newNewsNotification.asStateFlow()

    private val _reporterIdToShow = MutableStateFlow<String?>(null)
    val reporterIdToShow: StateFlow<String?> = _reporterIdToShow.asStateFlow()

    private val _activeWeatherAlert = MutableStateFlow<WeatherAlert?>(null)
    val activeWeatherAlert: StateFlow<WeatherAlert?> = _activeWeatherAlert.asStateFlow()

    private val _unreadMessagesCount = MutableStateFlow(0)
    val unreadMessagesCount: StateFlow<Int> = _unreadMessagesCount.asStateFlow()

    private val _unreadAdminNotices = MutableStateFlow<List<AdminNotice>>(emptyList())
    val unreadAdminNotices: StateFlow<List<AdminNotice>> = _unreadAdminNotices.asStateFlow()

    private var weatherAlertListener: ListenerRegistration? = null
    private var reporterConvListener: ListenerRegistration? = null
    private var reporterUnreadMessagesListener: ListenerRegistration? = null
    private var userMessagesListener: ListenerRegistration? = null
    private var unreadConvCount = 0
    private var unreadUserMsgCount = 0
    private var reporterNoticesList: List<AdminNotice> = emptyList()
    private var userNoticesList: List<AdminNotice> = emptyList()
    private var cachedWeatherAlertsData: Map<String, Any>? = null
    private var lastListenedUserId: String? = null
    private var lastListenedUserRole: UserRole? = null
    private var lastActiveUserId: String? = null
    private var lastQueriedReporterAppUid: String? = null
    private var lastProfileHealUid: String? = null
    private var lastSyncedFcmToken: String? = null
    private var lastSyncedFcmUserId: String? = null
    private var lastSyncedFcmTimeMs: Long = 0L
    private val fcmSyncThrottleMs = 15 * 60 * 1000L
    private var lastWeatherAlertFetchMs: Long = 0L
    private val weatherAlertThrottleMs = 60 * 60 * 1000L // 1 hour (alerts run 3x/day)
    private val appConfigThrottleMs = 12 * 60 * 60 * 1000L // 12 hours (force-update config rarely changes)


    init {
        viewModelScope.launch {
            prefs.districtChanges.collectLatest { district ->
                _activeDistrict.value = district
                updateActiveWeatherAlert()
                if (prefs.isNotificationsEnabled && !district.isNullOrBlank()) {
                    try {
                        NotificationHelper.syncDistrictTopic(getApplication(), district)
                    } catch (e: Exception) {
                        Log.w("MainViewModel", "Auto district topic sync failed: ${e.message}")
                    }
                }
            }
        }

        val firebaseAuthUser = FirebaseService.auth.currentUser
        if (firebaseAuthUser != null) {
            val cachedId = firebaseAuthUser.uid
            prefs.userId = cachedId
            val cachedPhone = firebaseAuthUser.phoneNumber ?: prefs.userPhone
            val cachedEmail = firebaseAuthUser.email ?: prefs.userEmail
            val cleanPhoneCached = cachedPhone?.replace("+91", "")?.trim()
            val isAdminCached = (cachedPhone?.contains("9173811009") == true) ||
                                (cleanPhoneCached == "9173811009") ||
                                (cachedEmail?.equals("alfanews0861@gmail.com", ignoreCase = true) == true) ||
                                (prefs.userRole == "ADMIN")
            val isPermanentReporterCached = (cachedEmail?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true)
            val effectiveCachedRole = if (isAdminCached) "ADMIN" else if (isPermanentReporterCached) "REPORTER" else (prefs.userRole ?: "SUBSCRIBER")
            if (isAdminCached) {
                prefs.userRole = "ADMIN"
            } else if (isPermanentReporterCached) {
                prefs.userRole = "REPORTER"
                prefs.userAssignedMandal = "నెల్లూరు అర్బన్"
                if (prefs.userDistrict.isNullOrBlank() || prefs.userDistrict == "ఖమ్మం") {
                    prefs.userDistrict = "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు"
                }
            }

            _currentUser.value = User(
                id = cachedId,
                name = prefs.userName ?: firebaseAuthUser.displayName ?: if (isAdminCached) "శ్రీకాంత్ రెడ్డి" else if (isPermanentReporterCached) "Alfa News Service" else "User",
                role = if (isAdminCached) UserRole.ADMIN else if (isPermanentReporterCached) UserRole.REPORTER else UserRole.fromString(effectiveCachedRole),
                district = if (isPermanentReporterCached) "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు" else prefs.userDistrict,
                assignedMandal = if (isPermanentReporterCached) "నెల్లూరు అర్బన్" else prefs.userAssignedMandal,
                phone = cachedPhone,
                email = cachedEmail
            )
        } else {
            // 🛡️ ZERO FALSE ILLUSION: Do not create fake cached reporter state if no Firebase Auth session exists
            _currentUser.value = null
        }

        authStateListener = com.google.firebase.auth.FirebaseAuth.AuthStateListener { auth ->
            userListener?.remove() 
            val firebaseUser = auth.currentUser
            if (firebaseUser == null) {
                lastActiveUserId = null
                lastQueriedReporterAppUid = null
                lastProfileHealUid = null
                _currentUser.value = null
                prefs.clearUserData()
                AnalyticsService.onUserLogout()
                startUnreadMessagesListener(null)
                return@AuthStateListener
            }

            val cleanPhone = firebaseUser.phoneNumber?.replace("+91", "")?.trim()
            val userEmail = firebaseUser.email ?: prefs.userEmail
            val isAdminAccount = (firebaseUser.phoneNumber?.contains("9173811009") == true) ||
                                 (cleanPhone == "9173811009") ||
                                 (userEmail?.equals("alfanews0861@gmail.com", ignoreCase = true) == true) ||
                                 (prefs.userPhone?.contains("9173811009") == true) ||
                                 (prefs.userRole == "ADMIN")
            val isPermanentReporter = (userEmail?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true)

            // Eagerly populate _currentUser immediately upon auth callback to eliminate transient Guest UI
            val eagerRole = if (isAdminAccount) UserRole.ADMIN else if (isPermanentReporter) UserRole.REPORTER else UserRole.fromString(prefs.userRole ?: "SUBSCRIBER")
            if (_currentUser.value == null || _currentUser.value?.id != firebaseUser.uid) {
                _currentUser.value = User(
                    id = firebaseUser.uid,
                    name = prefs.userName ?: firebaseUser.displayName ?: if (isAdminAccount) "శ్రీకాంత్ రెడ్డి" else if (isPermanentReporter) "Alfa News Service" else "User",
                    phone = firebaseUser.phoneNumber ?: prefs.userPhone ?: if (isAdminAccount) "+919173811009" else null,
                    role = eagerRole,
                    email = userEmail,
                    district = if (isPermanentReporter) "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు" else prefs.userDistrict,
                    assignedMandal = if (isPermanentReporter) "నెల్లూరు అర్బన్" else prefs.userAssignedMandal
                )
                prefs.userId = firebaseUser.uid
                if (isAdminAccount) {
                    prefs.userRole = "ADMIN"
                } else if (isPermanentReporter) {
                    prefs.userRole = "REPORTER"
                    prefs.userAssignedMandal = "నెల్లూరు అర్బన్"
                    if (prefs.userDistrict.isNullOrBlank() || prefs.userDistrict == "ఖమ్మం") {
                        prefs.userDistrict = "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు"
                    }
                }
            }

            userListener = FirebaseService.db.collection("users").document(firebaseUser.uid)
                .addSnapshotListener { snapshot, e ->
                    if (snapshot != null && snapshot.metadata.hasPendingWrites()) {
                        return@addSnapshotListener
                    }
                    if (e != null) {
                        Log.e("MainViewModel", "userListener error: ${e.message}", e)
                        if (isAdminAccount && (_currentUser.value == null || _currentUser.value?.role != UserRole.ADMIN)) {
                            _currentUser.value = User(
                                id = firebaseUser.uid,
                                name = firebaseUser.displayName ?: "శ్రీకాంత్ రెడ్డి",
                                phone = firebaseUser.phoneNumber ?: "+919173811009",
                                role = UserRole.ADMIN,
                                email = firebaseUser.email
                            )
                            prefs.userId = firebaseUser.uid
                            prefs.userRole = "ADMIN"
                        } else if (isPermanentReporter && (_currentUser.value == null || _currentUser.value?.role != UserRole.REPORTER)) {
                            _currentUser.value = User(
                                id = firebaseUser.uid,
                                name = firebaseUser.displayName ?: "Alfa News Service",
                                role = UserRole.REPORTER,
                                email = userEmail,
                                district = "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు",
                                assignedMandal = "నెల్లూరు అర్బన్"
                            )
                            prefs.userId = firebaseUser.uid
                            prefs.userRole = "REPORTER"
                            prefs.userDistrict = "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు"
                            prefs.userAssignedMandal = "నెల్లూరు అర్బన్"
                        }
                        return@addSnapshotListener
                    }

                    if (snapshot != null && !snapshot.exists()) {
                        val fallbackRole = if (isAdminAccount) UserRole.ADMIN else if (isPermanentReporter) UserRole.REPORTER else UserRole.fromString(prefs.userRole ?: "SUBSCRIBER")
                        val activeUser = User(
                            id = firebaseUser.uid,
                            name = prefs.userName ?: firebaseUser.displayName ?: if (isAdminAccount) "శ్రీకాంత్ రెడ్డి" else if (isPermanentReporter) "Alfa News Service" else "User",
                            phone = firebaseUser.phoneNumber ?: prefs.userPhone ?: if (isAdminAccount) "+919173811009" else null,
                            role = fallbackRole,
                            email = userEmail,
                            district = if (isPermanentReporter) "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు" else prefs.userDistrict,
                            assignedMandal = if (isPermanentReporter) "నెల్లూరు అర్బన్" else prefs.userAssignedMandal
                        )
                        _currentUser.value = activeUser
                        prefs.userId = firebaseUser.uid
                        prefs.userRole = fallbackRole.name
                        if (isPermanentReporter) {
                            prefs.userRole = "REPORTER"
                            prefs.userAssignedMandal = "నెల్లూరు అర్బన్"
                            prefs.userDistrict = "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు"
                        }
                        prefs.userRole = fallbackRole.name

                        // 🔍 Async check if user has reporter application or admin document
                        if (!cleanPhone.isNullOrBlank()) {
                            viewModelScope.launch(Dispatchers.IO) {
                                try {
                                    val snap = FirebaseService.db.collection("reporter_applications").whereEqualTo("phone", cleanPhone).get().await()
                                    val app = snap.documents.firstOrNull { 
                                        val s = it.getString("status")?.uppercase()
                                        s == "JOINED" || s == "APPROVED" || s == "SUSPENDED"
                                    }
                                    if (app != null) {
                                        val repName = app.getString("fullName") ?: app.getString("name") ?: activeUser.name
                                        val repDist = app.getString("district") ?: activeUser.district
                                        val repMandal = app.getString("assignedMandal") ?: app.getString("mandal")
                                        val restoredUser = activeUser.copy(
                                            name = repName,
                                            role = UserRole.REPORTER,
                                            district = repDist,
                                            assignedMandal = repMandal
                                        )
                                        _currentUser.value = restoredUser
                                        prefs.userRole = "REPORTER"
                                        prefs.userName = repName
                                        if (!repDist.isNullOrBlank()) prefs.userDistrict = repDist
                                    }
                                } catch (_: Exception) {}
                            }
                        }
                        return@addSnapshotListener
                    }

                    if (snapshot != null && snapshot.exists()) {
                        val rawRole = snapshot.get("role")
                        val nameFromDb = snapshot.getString("name")
                        val phoneFromDb = snapshot.getString("phone")
                        val emailFromDb = snapshot.getString("email")
                        val photoUrlFromDb = snapshot.getString("photoUrl")
                        val effectiveName = nameFromDb?.ifBlank { null } ?: firebaseUser.displayName?.ifBlank { null } ?: "User"
                        val effectivePhone = phoneFromDb?.ifBlank { null } ?: firebaseUser.phoneNumber ?: prefs.userPhone
                        val effectiveEmail = emailFromDb ?: firebaseUser.email
                        val effectivePhoto = photoUrlFromDb ?: firebaseUser.photoUrl?.toString()

                        val cleanEffectivePhone = effectivePhone?.replace("+91", "")?.trim()
                        val isAdminDoc = isAdminAccount ||
                                         (cleanEffectivePhone == "9173811009") ||
                                         (effectivePhone?.contains("9173811009") == true) ||
                                         (effectiveEmail?.equals("alfanews0861@gmail.com", ignoreCase = true) == true)
                        val isPermanentReporterDoc = isPermanentReporter ||
                                                     (effectiveEmail?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true)

                        val assignedMandal = if (isPermanentReporterDoc) "నెల్లూరు అర్బన్" else (snapshot.getString("assignedMandal")?.takeIf { it.isNotBlank() }
                            ?: snapshot.getString("mandal")?.takeIf { it.isNotBlank() })
                        val lastKnownMandal = snapshot.getString("lastKnownMandal")?.takeIf { it.isNotBlank() }
                        val isPrevDowngraded = snapshot.getBoolean("previouslyDowngraded") == true
                        val downgradedReason = snapshot.getString("downgradedReason")
                        val userPoints = (snapshot.get("points") as? Number)?.toInt() ?: 0

                        val hasReporterPast = !assignedMandal.isNullOrBlank() ||
                                !lastKnownMandal.isNullOrBlank() ||
                                isPrevDowngraded ||
                                downgradedReason != null ||
                                userPoints > 0 ||
                                snapshot.getBoolean("isProtectedSenior") == true ||
                                isPermanentReporterDoc

                        val parsedRole = if (isAdminDoc) {
                            UserRole.ADMIN
                        } else if (hasReporterPast || isPermanentReporterDoc) {
                            // 🛡️ Auto-heal: Restore REPORTER for any previously active, demoted, or credited reporter
                            UserRole.REPORTER
                        } else {
                            UserRole.fromStringSafe(rawRole) ?: _currentUser.value?.role ?: UserRole.SUBSCRIBER
                        }

                        // 🔍 Reporter Application discovery & Real Name Auto-Healing
                        val isNameMissingOrGeneric = nameFromDb.isNullOrBlank() ||
                            nameFromDb.equals("User", ignoreCase = true) ||
                            nameFromDb.equals("యూజర్", ignoreCase = true) ||
                            nameFromDb.startsWith("+91") ||
                            nameFromDb.matches(Regex("^\\d{10}$"))

                        val shouldQueryReporterApp = (lastQueriedReporterAppUid != firebaseUser.uid) &&
                            (parsedRole == UserRole.SUBSCRIBER || parsedRole == UserRole.REPORTER || hasReporterPast || isNameMissingOrGeneric) &&
                            !cleanEffectivePhone.isNullOrBlank()

                        if (shouldQueryReporterApp) {
                            lastQueriedReporterAppUid = firebaseUser.uid
                            viewModelScope.launch(Dispatchers.IO) {
                                try {
                                    val snap = FirebaseService.db.collection("reporter_applications").whereEqualTo("phone", cleanEffectivePhone).limit(1).get().await()
                                    val app = snap.documents.firstOrNull()
                                    if (app != null) {
                                        val repFullName = (app.getString("fullName") ?: app.getString("name"))?.trim()?.takeIf {
                                            it.isNotBlank() && !it.equals("User", true) && !it.equals("యూజర్", true) && !it.startsWith("+91") && !it.matches(Regex("^\\d{10}$"))
                                        }
                                        val repDist = app.getString("district")
                                        val repMandal = app.getString("assignedMandal") ?: app.getString("mandal")
                                        val appStatus = app.getString("status")?.uppercase()
                                        val isApprovedRep = appStatus in listOf("JOINED", "APPROVED", "SUSPENDED") || hasReporterPast || parsedRole == UserRole.REPORTER

                                        if (isApprovedRep) {
                                            _currentUser.value = _currentUser.value?.copy(
                                                 name = if (!repFullName.isNullOrBlank()) repFullName else (_currentUser.value?.name ?: effectiveName),
                                                 role = UserRole.REPORTER,
                                                 district = repDist ?: _currentUser.value?.district,
                                                 assignedMandal = repMandal ?: _currentUser.value?.assignedMandal
                                             )
                                            prefs.userRole = "REPORTER"
                                            if (!repFullName.isNullOrBlank()) {
                                                prefs.userName = repFullName
                                            }
                                            if (!repDist.isNullOrBlank() && prefs.userDistrict.isNullOrBlank()) {
                                                prefs.userDistrict = repDist
                                            }
                                            if (!repMandal.isNullOrBlank() && prefs.userAssignedMandal.isNullOrBlank()) {
                                                prefs.userAssignedMandal = repMandal
                                            }

                                            // Never write protected 'role' field from client (blocked by firestore.rules -> UPDATE DENY loop).
                                            if (lastProfileHealUid != firebaseUser.uid &&
                                                !repFullName.isNullOrBlank() &&
                                                (nameFromDb.isNullOrBlank() || nameFromDb.equals("User", true) || nameFromDb.equals("యూజర్", true))
                                            ) {
                                                lastProfileHealUid = firebaseUser.uid
                                                try {
                                                    snapshot.reference.update("name", repFullName)
                                                } catch (_: Exception) {}
                                            }
                                        }
                                    }
                                } catch (_: Exception) {}
                            }
                        }

                        // Only repair unprotected self-service fields (district/mandal) once per session;
                        // protected fields (role, previouslyDowngraded, suspended, warningLevel) are server-managed.
                        val needsMandalRestore = assignedMandal.isNullOrBlank() && !lastKnownMandal.isNullOrBlank() && lastKnownMandal.contains("|")
                        if (parsedRole == UserRole.REPORTER && needsMandalRestore && lastProfileHealUid != firebaseUser.uid) {
                            val parts = lastKnownMandal!!.split("|")
                            if (parts.size >= 2) {
                                lastProfileHealUid = firebaseUser.uid
                                try {
                                    snapshot.reference.update(
                                        mapOf(
                                            "district" to parts[0],
                                            "assignedMandal" to parts[1],
                                            "mandal" to parts[1]
                                        )
                                    )
                                } catch (_: Exception) {}
                            }
                        }

                        val pushEnabledVal = snapshot.getBoolean("pushEnabled") ?: snapshot.getBoolean("notificationsEnabled") ?: true
                        val assignedDistList = (snapshot.get("assignedDistricts") as? List<*>)?.mapNotNull { it as? String } ?: emptyList()
                        val fcmTokensList = (snapshot.get("fcmTokens") as? List<*>)?.mapNotNull { it as? String } ?: emptyList()
                        val badgesList = (snapshot.get("badges") as? List<*>)?.mapNotNull { it as? String } ?: emptyList()
                        val pts = (snapshot.get("points") as? Number)?.toInt() ?: 0
                        val refCount = (snapshot.get("referralCount") as? Number)?.toInt() ?: 0

                        val validDbName = nameFromDb?.trim()?.takeIf {
                            it.isNotBlank() && !it.equals("User", true) && !it.equals("యూజర్", true) && !it.startsWith("+91") && !it.matches(Regex("^\\d{10}$"))
                        }
                        val resolvedInitialName = validDbName
                            ?: _currentUser.value?.name?.takeIf { it.isNotBlank() && !it.equals("User", true) && !it.equals("యూజర్", true) && !it.startsWith("+91") }
                            ?: prefs.userName?.takeIf { it.isNotBlank() && !it.equals("User", true) && !it.equals("యూజర్", true) && !it.startsWith("+91") }
                            ?: effectiveName

                        val userObj = User(
                            id = snapshot.id,
                            name = resolvedInitialName,
                            email = effectiveEmail,
                            phone = effectivePhone,
                            photoUrl = effectivePhoto,
                            role = parsedRole,
                            address = snapshot.getString("address"),
                            district = if (isPermanentReporterDoc) "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు" else (snapshot.getString("district") ?: _currentUser.value?.district),
                            pushEnabled = pushEnabledVal,
                            constituency = snapshot.getString("constituency"),
                            state = snapshot.getString("state"),
                            promotedBy = snapshot.getString("promotedBy"),
                            referredBy = snapshot.getString("referredBy"),
                            referralCount = refCount,
                            signatureUrl = snapshot.getString("signatureUrl"),
                            idCardUrl = snapshot.getString("idCardUrl"),
                            assignedMandal = if (isPermanentReporterDoc) "నెల్లూరు అర్బన్" else assignedMandal,
                            assignedState = snapshot.getString("assignedState"),
                            assignedDistricts = assignedDistList,
                            fcmTokens = fcmTokensList,
                            lastTokenUpdate = snapshot.getLong("lastTokenUpdate"),
                            points = pts,
                            badges = badgesList,
                            categoryScores = (snapshot.get("categoryScores") as? Map<*, *>)?.mapKeys { it.key.toString() }?.mapValues { (it.value as? Number)?.toInt() ?: 0 } ?: emptyMap(),
                            reporterScores = emptyMap(),
                            tagScores = emptyMap(),
                            peopleScores = emptyMap(),
                            organizationScores = emptyMap(),
                            locationScores = emptyMap()
                        )
                        val hasLegacyScoreBloat = snapshot.contains("tagScores") ||
                            snapshot.contains("peopleScores") ||
                            snapshot.contains("organizationScores") ||
                            snapshot.contains("locationScores") ||
                            snapshot.contains("reporterScores")
                        
                        val oldUser = _currentUser.value
                        _currentUser.value = userObj
                        
                        prefs.userId = userObj.id
                        if (validDbName != null) {
                            prefs.userName = validDbName
                        } else if (resolvedInitialName.isNotBlank() && !resolvedInitialName.equals("User", true) && !resolvedInitialName.equals("యూజర్", true) && !resolvedInitialName.startsWith("+91")) {
                            prefs.userName = resolvedInitialName
                        }
                        prefs.userRole = userObj.role.name
                        prefs.userDistrict = if (isPermanentReporterDoc) "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు" else (snapshot.getString("district") ?: userObj.district)
                        if (isPermanentReporterDoc) {
                            prefs.userAssignedMandal = "నెల్లూరు అర్బన్"
                        } else if (!userObj.assignedMandal.isNullOrBlank()) {
                            prefs.userAssignedMandal = userObj.assignedMandal
                        }
                        if (!effectiveEmail.isNullOrBlank()) {
                            prefs.userEmail = effectiveEmail
                        }
                        if (!effectivePhone.isNullOrBlank()) {
                            prefs.userPhone = effectivePhone
                        }

                        // Admin identity is enforced via isSuperAdminAuth() in firestore.rules without client role writes.

                        // 🛡️ RECURSIVE LOGIN & WRITE-LOOP GUARD:
                        // Real-time snapshot updates (points, badges, score updates) should NEVER trigger repetitive LOGIN events or redundant token writes.
                        val isNewUserSession = (lastActiveUserId != userObj.id)
                        if (isNewUserSession) {
                            lastActiveUserId = userObj.id
                            AnalyticsService.onUserLogin(userObj, hasLegacyCloudBloat = hasLegacyScoreBloat)
                            syncUserFcmToken(userObj.id)
                        }
                        startUnreadMessagesListener(userObj)
                        
                        if (prefs.isNotificationsEnabled) {
                            val oldInterests = oldUser?.categoryScores?.keys ?: emptySet()
                            val newInterests = userObj.categoryScores.keys
                            val oldDistrict = oldUser?.district
                            val newDistrict = userObj.district
                            
                            if (oldInterests != newInterests || oldDistrict != newDistrict) {
                                updateInterestSubscriptions(oldInterests, newInterests, newDistrict)
                            }
                            // ✅ cat_* topics కి auto-subscribe (backend scheduler వాడే topics)
                            if (oldInterests != newInterests) {
                                updateCategoryTopicSubscriptions(oldInterests, newInterests)
                            }
                        }
                    } else {
                        _currentUser.value = null
                        startUnreadMessagesListener(null)
                    }
                }
        }
        authStateListener?.let { FirebaseService.auth.addAuthStateListener(it) }


        if (!prefs.hasRated && prefs.ratingDialogShownCount < 5) {
            prefs.appOpenCount += 1
            if (prefs.appOpenCount > 10) {
                val currentTime = System.currentTimeMillis()
                val fiveDaysInMillis = 5L * 24 * 60 * 60 * 1000
                
                if (prefs.ratingDialogShownCount == 0 || (currentTime - prefs.lastRatingDialogTime) >= fiveDaysInMillis) {
                    _showRatingDialog.value = true
                    prefs.ratingDialogShownCount += 1
                    prefs.lastRatingDialogTime = currentTime
                    AnalyticsService.logAnalyticsEvent("rating_dialog_shown")
                }
            }
        }

        // Disabled startNewsListener() to eliminate per-device real-time Firestore egress; FCM handles breaking alerts.
        startWeatherAlertListener()
        startAppConfigListener()
        ensureDefaultSubscriptions()
        syncUserFcmToken(FirebaseService.auth.currentUser?.uid)
        recordAppOpen(FirebaseService.auth.currentUser?.uid)
    }

    private fun startAppConfigListener() {
        appConfigListener?.remove()
        appConfigListener = null

        val costPrefs = getApplication<Application>().getSharedPreferences("alfa_cost_opt_prefs", Context.MODE_PRIVATE)
        val lastFetch = costPrefs.getLong("last_android_config_fetch_ms", 0L)
        val now = System.currentTimeMillis()
        if (lastFetch > 0L && (now - lastFetch) < appConfigThrottleMs) {
            return
        }

        // One-time fetch (throttled every 12h) instead of persistent real-time listener on every active device
        FirebaseService.db.collection("settings").document("android_config")
            .get()
            .addOnSuccessListener { snapshot ->
                costPrefs.edit().putLong("last_android_config_fetch_ms", System.currentTimeMillis()).apply()
                if (snapshot == null || !snapshot.exists()) return@addOnSuccessListener
                val minCode = (snapshot.get("min_version_code") as? Number)?.toInt() ?: 0
                if (minCode > 0) {
                    prefs.cachedMinVersionCode = minCode
                }
                _minVersionCode.value = minCode
            }
    }

    private fun updateActiveWeatherAlert() {
        val district = _activeDistrict.value
        val data = cachedWeatherAlertsData
        
        if (district == null || data == null) {
            _activeWeatherAlert.value = null
            return
        }

        val weatherKey = NotificationHelper.getWeatherDistrictKey(district)
        @Suppress("UNCHECKED_CAST")
        val districtData = data[weatherKey] as? Map<String, Any>
        
        if (districtData != null) {
            val lastSent = districtData["lastAlertSentAt"] as? Timestamp
            val lastSentTime = lastSent?.toDate()?.time ?: 0L
            val now = System.currentTimeMillis()
            val diff = now - lastSentTime
            val threshold = 6 * 60 * 60 * 1000L
            
            // Show alert if sent in the last 6 hours
            if (lastSentTime > 0 && diff < threshold) {
                _activeWeatherAlert.value = WeatherAlert(
                    title = districtData["lastAlertTitle"]?.toString() ?: "Weather Alert",
                    body = districtData["lastAlertBody"]?.toString() ?: "",
                    district = district,
                    timestamp = lastSentTime,
                    severity = districtData["severity"]?.toString() ?: "WARNING"
                )
            } else {
                _activeWeatherAlert.value = null
            }
        } else {
            _activeWeatherAlert.value = null
        }
    }

    private fun startWeatherAlertListener() {
        weatherAlertListener?.remove()
        weatherAlertListener = null

        val now = System.currentTimeMillis()
        if (cachedWeatherAlertsData != null && (now - lastWeatherAlertFetchMs) < weatherAlertThrottleMs) {
            updateActiveWeatherAlert()
            return
        }

        // One-time fetch (throttled every 1h) instead of persistent real-time listener across all devices
        FirebaseService.db.collection("settings").document("weather_alerts")
            .get()
            .addOnSuccessListener { snapshot ->
                lastWeatherAlertFetchMs = System.currentTimeMillis()
                if (snapshot == null || !snapshot.exists()) {
                    cachedWeatherAlertsData = null
                    updateActiveWeatherAlert()
                    return@addOnSuccessListener
                }
                cachedWeatherAlertsData = snapshot.data
                updateActiveWeatherAlert()
            }
    }

    fun dismissWeatherAlert() {
        _activeWeatherAlert.value = null
    }

    fun ensureDefaultSubscriptions() {
        if (prefs.isNotificationsEnabled) {
            viewModelScope.launch {
                try {
                    val district = prefs.getEffectiveDistrict()
                    NotificationHelper.syncDistrictTopic(getApplication(), district)
                    NotificationHelper.syncEditionTopic(getApplication())

                    // సబ్‌స్క్రయిబ్ అయినట్లు అనలిటిక్స్ లో లాగ్ చేయడం
                    AnalyticsService.logAnalyticsEvent("default_topics_subscribed")
                } catch (e: Exception) {
                    // Fail silently, retry on next launch
                }
            }
        }
    }

    private var lastInAppNotificationTime: Long = 0L

    private fun startNewsListener() {
        newsListener?.remove()
        val activeState = prefs.getEffectiveStateCode()
        val activeCollection = com.alfanews.telugu.utils.EditionRegistry.getCollectionForEdition(
            activeState,
            _language.value
        )
        newsListener = FirebaseService.db.collection(activeCollection)
            .whereEqualTo("approved", true)
            .orderBy("timestamp", Query.Direction.DESCENDING)
            .limit(1)
            .addSnapshotListener { snapshot, e ->
                if (e != null || snapshot == null || snapshot.isEmpty) return@addSnapshotListener
                
                val doc = snapshot.documents.firstOrNull() ?: return@addSnapshotListener
                val post = mapDocumentToNewsPost(doc) ?: return@addSnapshotListener
                
                if (post.timestamp <= appStartTime) return@addSnapshotListener
                if (_newNewsNotification.value?.id == post.id) return@addSnapshotListener

                // Ensure strict state isolation for shared-language collections (e.g. UP/UK/HP in news_hi)
                val postState = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(post.stateCode ?: post.state, post.district)
                if (activeCollection != "news" && postState != null && postState != activeState) {
                    return@addSnapshotListener
                }

                // 🛡️ 15-నిమిషాల కూల్‌డౌన్: యూజర్ వార్తలు చదువుతున్నప్పుడు మాటిమాటికీ బ్యానర్ రాకుండా నియంత్రణ
                val now = System.currentTimeMillis()
                if (now - lastInAppNotificationTime < 15 * 60 * 1000L) return@addSnapshotListener

                val userDist = _currentUser.value?.district ?: prefs.getEffectiveDistrict()
                val isDistrictSpecific = com.alfanews.telugu.utils.EditionRegistry.getAllDistricts().contains(post.district)
                
                if (isDistrictSpecific) {
                    if (post.district == userDist) {
                        _newNewsNotification.value = post
                        lastInAppNotificationTime = now
                    }
                } else {
                    _newNewsNotification.value = post
                    lastInAppNotificationTime = now
                }
            }
    }

    fun dismissInAppNotification() {
        _newNewsNotification.value = null
    }

    private fun mapDocumentToNewsPost(doc: com.google.firebase.firestore.DocumentSnapshot): NewsPost? {
        return try {
            val data = doc.data ?: return null
            com.alfanews.telugu.models.mapMapToNewsPost(doc.id, data, language.value)
        } catch (ex: Exception) { null }
    }


    private fun startUnreadMessagesListener(user: User?) {
        if (user == null || user.id.isBlank() || user.id == "guest") {
            reporterConvListener?.remove()
            reporterConvListener = null
            reporterUnreadMessagesListener?.remove()
            reporterUnreadMessagesListener = null
            userMessagesListener?.remove()
            userMessagesListener = null
            unreadConvCount = 0
            unreadUserMsgCount = 0
            reporterNoticesList = emptyList()
            userNoticesList = emptyList()
            lastListenedUserId = null
            lastListenedUserRole = null
            _unreadMessagesCount.value = 0
            _unreadAdminNotices.value = emptyList()
            return
        }

        // 🛡️ Guard: Avoid re-subscribing and re-fetching if already listening for the same user & role
        if (user.id == lastListenedUserId && user.role == lastListenedUserRole) {
            return
        }
        lastListenedUserId = user.id
        lastListenedUserRole = user.role

        reporterConvListener?.remove()
        reporterConvListener = null
        reporterUnreadMessagesListener?.remove()
        reporterUnreadMessagesListener = null
        userMessagesListener?.remove()
        userMessagesListener = null
        unreadConvCount = 0
        unreadUserMsgCount = 0
        reporterNoticesList = emptyList()
        userNoticesList = emptyList()

        val isAdminStaff = listOf(
            UserRole.ADMIN,
            UserRole.EDITOR,
            UserRole.NEWS_DESK,
            UserRole.REGIONAL_INCHARGE
        ).contains(user.role)
        val isReporter = user.role == UserRole.REPORTER || user.role == UserRole.NEWS_DESK

        // 🛡️ ఆటోమేటెడ్ లేదా తప్పుడు రిపోర్టర్ రద్దు/తొలగింపు మెసేజ్‌లను క్లీన్ చేసి డిలీట్ చేయి
        if (isReporter || !user.assignedMandal.isNullOrBlank()) {
            cleanFalseInactivityMessages(user.id)
        }

        fun updateNoticesAndBadge() {
            val allNotices = (reporterNoticesList + userNoticesList)
                .distinctBy { it.id }
                .filterNot { isFalseInactivityNotice(it.title, it.text, it.type) }
                .sortedByDescending { it.timestamp }
            _unreadAdminNotices.value = allNotices
            _unreadMessagesCount.value = unreadConvCount + unreadUserMsgCount
        }

        val isEditorialOrReporter = isReporter || isAdminStaff || !user.assignedMandal.isNullOrBlank()

        // 1. Admin Staff: monitor overall conversations needing admin attention
        if (isAdminStaff && !isReporter) {
            reporterConvListener = FirebaseService.db.collection("reporter_conversations")
                .whereGreaterThan("unreadCountForAdmin", 0)
                .limit(50)
                .addSnapshotListener { snapshot, e ->
                    if (e != null || snapshot == null) return@addSnapshotListener
                    unreadConvCount = snapshot.documents.sumOf { (it.getLong("unreadCountForAdmin") ?: 0L).toInt() }
                    _unreadMessagesCount.value = unreadConvCount + unreadUserMsgCount
                }
        } else if (isEditorialOrReporter) {
            // 2. Active Reporters & Mandal Reporters:
            // A. Listen to reporter_conversations/{user.id} summary
            reporterConvListener = FirebaseService.db.collection("reporter_conversations")
                .document(user.id)
                .addSnapshotListener { snapshot, e ->
                    if (e != null || snapshot == null || !snapshot.exists()) {
                        unreadConvCount = 0
                    } else {
                        unreadConvCount = (snapshot.getLong("unreadCountForReporter") ?: 0L).toInt()
                    }
                    updateNoticesAndBadge()
                }

            // B. Real-time listener for incoming unread Admin messages to show In-App Popup
            // 🎯 అడ్మిన్ మాన్యువల్‌గా పంపిన ముఖ్య సందేశాలు, హెచ్చరికలు, బ్రాడ్‌కాస్ట్‌లు మాత్రమే పాపప్ అవుతాయి (ఆటోమేటెడ్ సిస్టమ్ మెసేజ్‌లు పాపప్ కావు)
            reporterUnreadMessagesListener = FirebaseService.db.collection("reporter_conversations")
                .document(user.id)
                .collection("messages")
                .whereEqualTo("read", false)
                .whereEqualTo("senderRole", "ADMIN")
                .limit(20)
                .addSnapshotListener { snapshot, e ->
                    if (e != null || snapshot == null) return@addSnapshotListener
                    reporterNoticesList = snapshot.documents.mapNotNull { doc ->
                        try {
                            val data = doc.data ?: return@mapNotNull null
                            val rawType = (data["type"] as? String ?: "NOTICE").trim().uppercase()
                            val fullText = data["text"] as? String ?: ""
                            val titleFromData = data["title"] as? String ?: ""

                            // 🛡️ తప్పుడు ఇనాక్టివిటీ / తొలగింపు మెసేజ్‌లను ఫైర్‌స్టోర్ నుండి వెంటనే డిలీట్ చేయి & పాపప్ కాకుండా ఆపు
                            if (isFalseInactivityNotice(titleFromData, fullText, rawType)) {
                                try { doc.reference.delete() } catch (_: Exception) {}
                                return@mapNotNull null
                            }

                            if (!isManualAdminMessage(data)) return@mapNotNull null
                            if (fullText.isBlank()) return@mapNotNull null

                            val senderName = data["senderName"] as? String ?: "ఆల్ఫా న్యూస్ ఎడిటోరియల్ డెస్క్"
                            val ts = when (val t = data["timestamp"]) {
                                is Timestamp -> t.toDate().time
                                is Number -> t.toLong()
                                else -> System.currentTimeMillis()
                            }
                            val (title, body) = if (fullText.contains("\n\n")) {
                                val parts = fullText.split("\n\n", limit = 2)
                                Pair(parts[0].trim(), parts[1].trim())
                            } else {
                                val fallbackTitle = when (rawType) {
                                    "WARNING" -> "హెచ్చరిక సందేశం (Warning Notice)"
                                    "BROADCAST" -> "బ్రాడ్‌కాస్ట్ ప్రకటన (Broadcast Announcement)"
                                    "NOTICE" -> "ఎడిటోరియల్ డెస్క్ ముఖ్య ప్రకటన"
                                    else -> "అడ్మిన్ డెస్క్ సందేశం"
                                }
                                Pair(fallbackTitle, fullText)
                            }
                            AdminNotice(
                                id = doc.id,
                                title = title,
                                text = body,
                                senderName = senderName,
                                senderRole = "ADMIN",
                                type = rawType,
                                isManual = true,
                                timestamp = ts,
                                source = "REPORTER_CONV"
                            )
                        } catch (_: Exception) {
                            null
                        }
                    }
                    updateNoticesAndBadge()
                }
        }

        // 3. Personal messages/notices: keep live listener for reporters, use one-time bounded read for regular subscribers
        if (!isAdminStaff) {
            val parseUserMessages: (List<com.google.firebase.firestore.DocumentSnapshot>) -> Unit = { unreadDocs ->
                unreadUserMsgCount = unreadDocs.size

                userNoticesList = unreadDocs.mapNotNull { doc ->
                    try {
                        val data = doc.data ?: return@mapNotNull null
                        val rawType = (data["type"] as? String ?: "NOTICE").trim().uppercase()
                        val title = data["title"] as? String ?: "ముఖ్య గమనిక"
                        val body = data["body"] as? String ?: (data["text"] as? String ?: "")

                        // 🛡️ తప్పుడు ఇనాక్టివిటీ / తొలగింపు మెసేజ్‌లను ఫైర్‌స్టోర్ నుండి వెంటనే డిలీట్ చేయి & పాపప్ కాకుండా ఆపు
                        if (isFalseInactivityNotice(title, body, rawType)) {
                            try { doc.reference.delete() } catch (_: Exception) {}
                            return@mapNotNull null
                        }

                        if (!isManualAdminMessage(data)) return@mapNotNull null
                        if (body.isBlank() && title.isBlank()) return@mapNotNull null

                        val senderName = data["senderName"] as? String ?: "ఆల్ఫా న్యూస్"
                        val ts = when (val t = data["timestamp"]) {
                            is Timestamp -> t.toDate().time
                            is Number -> t.toLong()
                            else -> System.currentTimeMillis()
                        }
                        AdminNotice(
                            id = doc.id,
                            title = title,
                            text = body,
                            senderName = senderName,
                            senderRole = data["senderRole"] as? String ?: "ADMIN",
                            type = rawType,
                            isManual = true,
                            timestamp = ts,
                            source = "USER_MSG"
                        )
                    } catch (_: Exception) {
                        null
                    }
                }
                updateNoticesAndBadge()
            }

            val userMsgQuery = FirebaseService.db.collection("users")
                .document(user.id)
                .collection("messages")
                .whereEqualTo("read", false)
                .limit(20)

            if (isEditorialOrReporter) {
                userMessagesListener = userMsgQuery.addSnapshotListener { snapshot, e ->
                    if (e != null || snapshot == null) return@addSnapshotListener
                    parseUserMessages(snapshot.documents)
                }
            } else {
                // Regular subscriber: single bounded fetch on session start (0 persistent listeners)
                userMsgQuery.get().addOnSuccessListener { snapshot ->
                    if (snapshot != null) {
                        parseUserMessages(snapshot.documents)
                    }
                }
            }
        }
    }

    /**
     * కేవలం warning message లు మరియు అడ్మిన్ లేదా ఎడిటోరియల్ స్టాఫ్ పంపిన సందేశాలు మాత్రమే
     * In-App Popup లాగా రావాలి. ఆటోమేటెడ్ డైలీ రిథమ్, పోస్ట్ పబ్లిష్ లేదా సాధారణ సిస్టమ్ మెసేజ్‌లు పాపప్ కాకూడదు.
     */
    private fun isManualAdminMessage(data: Map<String, Any?>): Boolean {
        val rawType = (data["type"] as? String ?: "CHAT").trim().uppercase()
        val text = (data["text"] as? String ?: (data["body"] as? String ?: "")).trim()
        val title = (data["title"] as? String ?: "").trim()

        // 🛡️ ZERO FALSE INACTIVITY POPUPS:
        // వార్తలు పెట్టనందువలన రిపోర్టర్‌గా తొలగించాము, హోదా రద్దు, షోకాజ్, మొదలైన తప్పుడు/ఆటోమేటెడ్ మెసేజ్‌లు ఎట్టి పరిస్థితుల్లోనూ పాపప్ కాకూడదు!
        if (isFalseInactivityNotice(title, text, rawType)) {
            return false
        }

        val importance = (data["importance"] as? String ?: "").trim().uppercase()
        val isExplicitAutomated = data["isAutomated"] as? Boolean ?: (data["automated"] as? Boolean ?: (data["isAuto"] as? Boolean ?: false))
        val isExplicitManual = data["isManual"] as? Boolean ?: (data["manual"] as? Boolean ?: false)

        // 1. Automated / system sender checks MUST run BEFORE warning/importance checks
        // so automated messages with type='WARNING' or importance='HIGH' never pop up as urgent dialogs.
        if (isExplicitAutomated) return false

        val senderId = (data["senderId"] as? String ?: "").trim().uppercase()
        val systemIdPrefixes = listOf("SYSTEM", "SYS_", "BOT_", "AUTO_", "CRON_", "AI_")
        if (systemIdPrefixes.any { senderId.startsWith(it) }) {
            return false
        }

        // 2. Message Type check - filter out automated system notification types
        val automatedTypes = setOf(
            "REPORTER_APP_PENDING",
            "REPORTER_APPROVED",
            "REPORTER_REJECTED",
            "REPORTER_WELCOME",
            "REPORTER_CO_ASSIGNED_NOTICE",
            "RESTORATION",
            "VOICE_FOLLOWUP",
            "AUTO_TIP",
            "DAILY_BEAT_AUTO",
            "DAILY_BEAT",
            "REMINDER",
            "STAR_RECOGNITION",
            "REPORTER_MORNING_BEAT",
            "REPORTER_MIDDAY_REMINDER",
            "REPORTER_EVENING_ROUNDUP",
            "REPORTER_NIGHT_LEADERBOARD",
            "NEWS_STATUS",
            "NEWS_APPROVED",
            "NEWS_REJECTED",
            "SYSTEM_ALERT",
            "SYSTEM_NOTICE",
            "SUCCESS"
        )
        if (rawType in automatedTypes) {
            return false
        }

        // 3. Automated text heuristics to prevent legacy auto rejection/approval/error notifications from popping up
        val isEditorialArticleFeedback =
            (text.contains("మీరు పంపిన వార్త:") || text.contains("మీరు పంపిన వీడియో వార్త:")) &&
                (text.contains("ఎడిటోరియల్ డెస్క్ పరిశీలన:") || text.contains("పరిశీలన వివరాలు:"))
        if (isEditorialArticleFeedback) return false
        if (text.contains("వార్త ప్రచురణ సమాచారం") && text.contains("అంతరాయం ఏర్పడింది")) return false
        if (text.contains("రిథమ్ రిమైండర్") || text.contains("దరఖాస్తు అడ్మిన్ ప్రత్యేక పరిశీలనకు")) return false

        val isExplicitWarning = (data["isWarning"] as? Boolean ?: false) ||
                rawType == "WARNING" ||
                importance == "HIGH" ||
                importance == "CRITICAL"

        // 4. Genuine WARNING / HIGH-importance messages from human admins must popup
        if (isExplicitWarning) {
            return true
        }

        // 5. అడ్మిన్ మాన్యువల్‌గా పంపిన సందేశాలు మాత్రమే పాపప్ అవ్వాలి
        val senderRole = (data["senderRole"] as? String ?: "").trim().uppercase()
        val adminRoles = setOf("ADMIN", "SUPER_ADMIN", "CHIEF_EDITOR", "EDITOR", "NEWS_DESK", "REGIONAL_INCHARGE")
        val isAdminRole = senderRole in adminRoles || senderRole.isEmpty()

        if (isExplicitManual && isAdminRole) return true

        if (isAdminRole && senderId.isNotEmpty()) {
            return true
        }

        return false
    }

    /**
     * విలేకరి లేదా వినియోగదారుడు అడ్మిన్ ముఖ్య సందేశాలను చదివినట్లు నిర్ధారించి,
     * Firestore లో read: true చేసి, ప్రొఫైల్ ఐకాన్ మీది అన్‌రీడ్ బ్యాడ్జ్‌ను 0 చేస్తుంది.
     */
    fun markAllAdminMessagesRead() {
        val user = _currentUser.value ?: return
        if (user.id.isBlank() || user.id == "guest") return

        viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            try {
                // 1. Mark unread admin messages in reporter_conversations thread (for reporters and former reporters)
                try {
                    FirebaseService.db.collection("reporter_conversations")
                        .document(user.id)
                        .update("unreadCountForReporter", 0)
                        .await()
                } catch (_: Exception) {}

                val unreadReporterMsgs = try {
                    FirebaseService.db.collection("reporter_conversations")
                        .document(user.id)
                        .collection("messages")
                        .whereEqualTo("read", false)
                        .whereEqualTo("senderRole", "ADMIN")
                        .get()
                        .await()
                } catch (_: Exception) { null }

                if (unreadReporterMsgs != null && !unreadReporterMsgs.isEmpty) {
                    val batch = FirebaseService.db.batch()
                    for (doc in unreadReporterMsgs.documents) {
                        batch.update(doc.reference, "read", true)
                    }
                    batch.commit().await()
                }

                // 2. Mark unread messages in users/{userId}/messages
                val unreadUserMsgs = try {
                    FirebaseService.db.collection("users")
                        .document(user.id)
                        .collection("messages")
                        .whereEqualTo("read", false)
                        .get()
                        .await()
                } catch (_: Exception) { null }

                if (unreadUserMsgs != null && !unreadUserMsgs.isEmpty) {
                    val batch = FirebaseService.db.batch()
                    for (doc in unreadUserMsgs.documents) {
                        batch.update(doc.reference, "read", true)
                    }
                    batch.commit().await()
                }

                // 3. In-memory state clean-up
                reporterNoticesList = emptyList()
                userNoticesList = emptyList()
                unreadConvCount = 0
                unreadUserMsgCount = 0
                _unreadMessagesCount.value = 0
                _unreadAdminNotices.value = emptyList()
            } catch (e: Exception) {
                Log.e("MainViewModel", "Error marking admin messages read: ${e.message}", e)
            }
        }
    }

    /**
     * 🛡️ రిపోర్టర్‌గా కొనసాగుతున్నప్పటికీ గతంలో ఆటోమేటెడ్ లేదా పొరపాటున వచ్చిన
     * "వార్తలు పెట్టనందువలన రిపోర్టర్‌గా తొలగించాము/హోదా రద్దు" వంటి తప్పుడు సందేశాలను
     * Firestore నుండి శాశ్వతంగా డిలీట్ చేసి క్లీన్ చేస్తుంది.
     */
    fun cleanFalseInactivityMessages(userId: String) {
        if (userId.isBlank() || userId == "guest") return
        val costPrefs = getApplication<Application>().getSharedPreferences("alfa_cost_opt_prefs", Context.MODE_PRIVATE)
        val cleanedKey = "cleaned_false_inactivity_v1_$userId"
        if (costPrefs.getBoolean(cleanedKey, false)) {
            return
        }
        viewModelScope.launch(Dispatchers.IO) {
            try {
                // 1. Check and clean reporter_conversations/{userId}/messages (bounded to latest 50)
                val convMessagesRef = FirebaseService.db.collection("reporter_conversations")
                    .document(userId)
                    .collection("messages")

                val convSnap = try {
                    convMessagesRef.orderBy("timestamp", Query.Direction.DESCENDING).limit(50).get().await()
                } catch (_: Exception) {
                    try { convMessagesRef.limit(50).get().await() } catch (_: Exception) { null }
                }

                var deletedCount = 0
                if (convSnap != null && !convSnap.isEmpty) {
                    val batch = FirebaseService.db.batch()
                    for (doc in convSnap.documents) {
                        val data = doc.data ?: continue
                        val title = data["title"] as? String ?: ""
                        val text = data["text"] as? String ?: (data["body"] as? String ?: "")
                        val type = (data["type"] as? String ?: "").uppercase()
                        if (isFalseInactivityNotice(title, text, type)) {
                            batch.delete(doc.reference)
                            deletedCount++
                        }
                    }
                    if (deletedCount > 0) {
                        try {
                            batch.commit().await()
                            Log.i("MainViewModel", "🛡️ Deleted $deletedCount false inactivity messages from reporter_conversations for $userId")
                        } catch (e: Exception) {
                            Log.w("MainViewModel", "Failed to commit delete batch in reporter_conversations: ${e.message}")
                        }
                    }
                }

                // 2. Check and clean users/{userId}/messages (bounded to latest 50)
                val userMessagesRef = FirebaseService.db.collection("users")
                    .document(userId)
                    .collection("messages")

                val userSnap = try {
                    userMessagesRef.orderBy("timestamp", Query.Direction.DESCENDING).limit(50).get().await()
                } catch (_: Exception) {
                    try { userMessagesRef.limit(50).get().await() } catch (_: Exception) { null }
                }

                if (userSnap != null && !userSnap.isEmpty) {
                    val batch = FirebaseService.db.batch()
                    var userMsgDeleted = 0
                    for (doc in userSnap.documents) {
                        val data = doc.data ?: continue
                        val title = data["title"] as? String ?: ""
                        val text = data["body"] as? String ?: (data["text"] as? String ?: "")
                        val type = (data["type"] as? String ?: "").uppercase()
                        if (isFalseInactivityNotice(title, text, type)) {
                            batch.delete(doc.reference)
                            userMsgDeleted++
                        }
                    }
                    if (userMsgDeleted > 0) {
                        try {
                            batch.commit().await()
                            deletedCount += userMsgDeleted
                            Log.i("MainViewModel", "🛡️ Deleted $userMsgDeleted false inactivity messages from users/messages for $userId")
                        } catch (e: Exception) {
                            Log.w("MainViewModel", "Failed to commit delete batch in users/messages: ${e.message}")
                        }
                    }
                }

                // 3. Reset reporter_conversations/{userId} summary if lastMessage had false removal text
                try {
                    val convDocRef = FirebaseService.db.collection("reporter_conversations").document(userId)
                    val convDoc = convDocRef.get().await()
                    if (convDoc.exists()) {
                        val lastMsg = convDoc.getString("lastMessage") ?: ""
                        if (isFalseInactivityNotice("", lastMsg, "")) {
                            convDocRef.update(
                                mapOf(
                                    "lastMessage" to "ఆల్ఫా న్యూస్ ఎడిటోరియల్ డెస్క్",
                                    "unreadCountForReporter" to 0
                                )
                            ).await()
                        }
                    }
                } catch (e: Exception) {
                    Log.w("MainViewModel", "Failed to update conv doc header: ${e.message}")
                }

                costPrefs.edit().putBoolean(cleanedKey, true).apply()
            } catch (e: Exception) {
                Log.w("MainViewModel", "cleanFalseInactivityMessages error: ${e.message}")
            }
        }
    }

 
    fun syncUserFcmToken(userId: String?) {
        try {
            com.google.firebase.messaging.FirebaseMessaging.getInstance().token
                .addOnSuccessListener { token ->
                    if (!token.isNullOrBlank()) {
                        val now = System.currentTimeMillis()
                        val isGuest = userId.isNullOrBlank() || userId == "guest"
                        val uid = userId

                        // 🛡️ RECURSIVE WRITE-LOOP GUARD (Persisted across Activity/Process restarts):
                        // Avoid repeatedly writing fcmToken/anonymous_devices if already synced for same user & token within 24h
                        val persistedUid = prefs.lastFcmSyncedUserId ?: ""
                        val currentUidKey = uid ?: ""
                        if (currentUidKey == persistedUid &&
                            token == prefs.lastFcmSyncedToken &&
                            (now - prefs.lastFcmSyncedTimeMs < 24 * 60 * 60 * 1000L)
                        ) {
                            Log.d("MainViewModel", "Skipping FCM token sync - already synced within 24h")
                            return@addOnSuccessListener
                        }
                        lastSyncedFcmToken = token
                        lastSyncedFcmUserId = uid
                        lastSyncedFcmTimeMs = now
                        prefs.lastFcmSyncedToken = token
                        prefs.lastFcmSyncedUserId = currentUidKey
                        prefs.lastFcmSyncedTimeMs = now

                        viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
                            try {
                                val isGuest = userId.isNullOrBlank() || userId == "guest"
                                val uid = userId
                                if (!isGuest && !uid.isNullOrBlank()) {
                                    try {
                                        FirebaseService.db.collection("users").document(uid).update(
                                            "fcmToken", token,
                                            "fcmTokens", com.google.firebase.firestore.FieldValue.arrayUnion(token)
                                        ).await()
                                        Log.d("MainViewModel", "Synced FCM token for user $uid")
                                    } catch (e: Exception) {
                                        if (e is FirebaseFirestoreException && e.code == FirebaseFirestoreException.Code.NOT_FOUND) {
                                            val data = mapOf(
                                                "role" to "SUBSCRIBER",
                                                "fcmToken" to token,
                                                "fcmTokens" to listOf(token),
                                                "notificationsEnabled" to true
                                            )
                                            FirebaseService.db.collection("users").document(uid)
                                                .set(data, SetOptions.merge()).await()
                                            Log.d("MainViewModel", "Created missing user doc with FCM token for $uid")
                                        }
                                    }
                                } else {
                                    val installId = prefs.getOrCreateInstallId()
                                    val guestData = mutableMapOf<String, Any>(
                                        "fcmToken" to token,
                                        "installId" to installId,
                                        "isAnonymous" to true,
                                        "notificationsEnabled" to true,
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
                                    FirebaseService.db.collection("anonymous_devices").document(tokenId)
                                        .set(guestData, com.google.firebase.firestore.SetOptions.merge()).await()
                                    Log.d("MainViewModel", "Synced anonymous device FCM token: $tokenId (installId: $installId)")
                                }

                                ensureDefaultSubscriptions()
                            } catch (e: Exception) {
                                Log.w("MainViewModel", "Failed to sync FCM token: ${e.message}")
                            }
                        }
                    }
                }
        } catch (e: Exception) {
            Log.w("MainViewModel", "Could not get FCM token: ${e.message}")
        }
    }

    private var lastRecordedAppOpenMs = 0L

    /**
     * యాప్ ఓపెన్ అయినప్పుడు యూజర్ లేదా గెస్ట్ యొక్క మొదటి ఓపెన్ సమయం, చివరి యాక్టివ్ సమయం, డైలీ యాక్టివిటీని ఫైర్‌స్టోర్‌లో నమోదు చేస్తుంది.
     */
    fun recordAppOpen(userId: String? = null) {
        val now = System.currentTimeMillis()
        // 30-minute persisted throttle across Activity/Process restarts to prevent todayOpenCount storms
        val lastRecorded = maxOf(lastRecordedAppOpenMs, prefs.lastAppOpenRecordedMs)
        if (now - lastRecorded < 30 * 60 * 1000L) {
            return
        }
        lastRecordedAppOpenMs = now
        prefs.lastAppOpenRecordedMs = now

        viewModelScope.launch(kotlinx.coroutines.Dispatchers.IO) {
            try {
                val uid = userId ?: FirebaseService.auth.currentUser?.uid ?: prefs.userId
                val isGuest = uid.isNullOrBlank() || uid == "guest"

                val istFormatter = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).apply {
                    timeZone = java.util.TimeZone.getTimeZone("Asia/Kolkata")
                }
                val todayDateStr = istFormatter.format(java.util.Date(now))
                val isFirstOpenToday = (prefs.lastAppOpenDateStr != todayDateStr)
                prefs.lastAppOpenDateStr = todayDateStr

                if (!isGuest && !uid.isNullOrBlank()) {
                    val userDocRef = FirebaseService.db.collection("users").document(uid)

                    val updates = mutableMapOf<String, Any>(
                        "todayDate" to todayDateStr,
                        "todayOpenCount" to com.google.firebase.firestore.FieldValue.increment(1)
                    )
                    if (isFirstOpenToday) {
                        updates["todayFirstOpen"] = com.google.firebase.firestore.FieldValue.serverTimestamp()
                    }

                    userDocRef.update(updates).await()

                    // రోజువారీ చరిత్ర కోసం daily_activity సబ్-కలెక్షన్‌లో రికార్డ్
                    val dailyActivityDoc = userDocRef.collection("daily_activity").document(todayDateStr)
                    val dailyUpdates = mutableMapOf<String, Any>(
                        "date" to todayDateStr,
                        "lastOpenTime" to com.google.firebase.firestore.FieldValue.serverTimestamp(),
                        "openCount" to com.google.firebase.firestore.FieldValue.increment(1)
                    )
                    if (isFirstOpenToday) {
                        dailyUpdates["firstOpenTime"] = com.google.firebase.firestore.FieldValue.serverTimestamp()
                    }
                    dailyActivityDoc.set(dailyUpdates, com.google.firebase.firestore.SetOptions.merge()).await()

                    Log.d("MainViewModel", "Updated app open for user $uid (firstOpen: $isFirstOpenToday, date: $todayDateStr)")
                } else {
                    val installId = prefs.getOrCreateInstallId()
                    val guestData = mutableMapOf<String, Any>(
                        "installId" to installId,
                        "isAnonymous" to true,
                        "lastActive" to com.google.firebase.firestore.FieldValue.serverTimestamp(),
                        "platform" to "android",
                        "appVersion" to com.alfanews.telugu.BuildConfig.VERSION_NAME
                    )
                    prefs.selectedDistrict?.let { guestData["district"] = it }
                    prefs.detectedDistrict?.let { guestData["detectedDistrict"] = it }
                    prefs.localPlace?.let { guestData["place"] = it }

                    FirebaseService.db.collection("anonymous_devices").document(installId).set(
                        guestData,
                        com.google.firebase.firestore.SetOptions.merge()
                    ).await()
                    Log.d("MainViewModel", "Updated lastActive for guest $installId on app open")
                }
            } catch (e: Exception) {
                Log.w("MainViewModel", "recordAppOpen failed: ${e.message}")
            }
        }
    }

    fun setActiveTab(tab: String) {
        _activeTab.value = tab
        AnalyticsService.logTabSelected(tab, _activeDistrict.value)
    }

    fun setAdminActivePage(page: String) {
        _adminActivePage.value = page
    }

    fun setLanguage(newLanguage: Language) {
        _language.value = newLanguage
        prefs.language = newLanguage
        AnalyticsService.setAppLanguage(newLanguage.name)
        if (prefs.isNotificationsEnabled) {
            viewModelScope.launch {
                NotificationHelper.syncEditionTopic(getApplication())
            }
        }
    }

    fun setThemeMode(mode: ThemeMode) {
        _themeMode.value = mode
        prefs.themeMode = mode
    }

    fun dismissOnboarding() {
        _showOnboarding.value = false
        prefs.shouldShowOnboarding = false
    }

    fun markAsRated() {
        prefs.hasRated = true
        _showRatingDialog.value = false
        AnalyticsService.logAnalyticsEvent("app_rated")
    }

    fun dismissRatingDialog() {
        _showRatingDialog.value = false
        prefs.appOpenCount = 0
        AnalyticsService.logAnalyticsEvent("rating_dialog_dismissed")
    }

    fun setUpdateDownloaded(downloaded: Boolean) {
        _isUpdateDownloaded.value = downloaded
    }

    fun setNotificationsGranted(granted: Boolean) {
        _notificationsGranted.value = granted
    }

    fun setShowDistrictPicker(show: Boolean) {
        _showDistrictPicker.value = show
    }

    fun openRegionSetupFromSettings() {
        _isMandatoryRegionSetup.value = false
        _showRegionSetup.value = true
    }

    fun dismissRegionSetup() {
        if (!_isMandatoryRegionSetup.value) {
            _showRegionSetup.value = false
        }
    }

    /**
     * When the app is opened directly via a shared news link, defer the region setup modal
     * so the user sees the shared article immediately without any blocking popup.
     */
    fun deferRegionSetupForDeepLink() {
        _isMandatoryRegionSetup.value = false
        _showRegionSetup.value = false
    }

    fun completeRegionSetup(
        stateCode: com.alfanews.telugu.utils.StateCode,
        district: String,
        mandal: String,
        requestedLanguage: Language
    ): Language {
        val validLang = prefs.setEdition(
            stateCode = stateCode,
            district = district,
            requestedLanguage = requestedLanguage,
            mandal = mandal,
            markSetupDone = true
        )
        _language.value = validLang
        _showOnboarding.value = false
        prefs.shouldShowOnboarding = false
        _showRegionSetup.value = false
        _isMandatoryRegionSetup.value = false

        AnalyticsService.setAppLanguage(validLang.name)
        if (com.alfanews.telugu.utils.Constants.isSpecificDistrict(district)) {
            val oldDistrict = prefs.selectedDistrict ?: prefs.detectedDistrict
            _activeDistrict.value = district
            updateActiveWeatherAlert()
            AnalyticsService.logDistrictSelected(district, oldDistrict)
        }

        viewModelScope.launch {
            val currentUser = _currentUser.value
            val authEmail = FirebaseService.auth.currentUser?.email
            val isStaff = currentUser?.role in listOf(
                UserRole.REPORTER, UserRole.ADMIN, UserRole.EDITOR, UserRole.NEWS_DESK, UserRole.REGIONAL_INCHARGE
            ) || (currentUser?.email?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true) ||
                (authEmail?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true)
            val uid = currentUser?.id
            if (!uid.isNullOrBlank() && uid != "guest" && !isStaff) {
                try {
                    val userUpdates = mutableMapOf<String, Any>(
                        "state" to stateCode.code,
                        "stateCode" to stateCode.code,
                        "language" to validLang.code
                    )
                    if (district.isNotBlank()) userUpdates["district"] = district
                    if (mandal.isNotBlank()) userUpdates["mandal"] = mandal
                    FirebaseService.db.collection("users").document(uid).update(userUpdates)
                } catch (_: Exception) {}
            } else if (uid.isNullOrBlank() || uid == "guest") {
                syncUserFcmToken(null)
            }
            if (prefs.isNotificationsEnabled) {
                if (district.isNotBlank()) {
                    NotificationHelper.syncDistrictTopic(getApplication(), district)
                }
                NotificationHelper.syncEditionTopic(getApplication())
            }
        }
        return validLang
    }

    fun setReporterIdToShow(id: String?) {
        _reporterIdToShow.value = id
    }

    fun setDistrict(district: String) {
        if (!com.alfanews.telugu.utils.Constants.isSpecificDistrict(district)) return
        val oldDistrict = prefs.selectedDistrict ?: prefs.detectedDistrict
        prefs.selectedDistrict = district
        _activeDistrict.value = district
        updateActiveWeatherAlert()
        AnalyticsService.logDistrictSelected(district, oldDistrict)
        viewModelScope.launch {
            // Update Firestore user record only for normal subscribers.
            // Reporters, admins, and staff have official reporting jurisdictions that must NEVER be overwritten when browsing news.
            val currentUser = _currentUser.value
            val authEmail = FirebaseService.auth.currentUser?.email
            val isStaff = currentUser?.role in listOf(UserRole.REPORTER, UserRole.ADMIN, UserRole.EDITOR, UserRole.NEWS_DESK, UserRole.REGIONAL_INCHARGE) ||
                          (currentUser?.email?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true) ||
                          (authEmail?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true)
            val uid = currentUser?.id
            if (!uid.isNullOrBlank() && uid != "guest" && !isStaff) {
                try {
                    FirebaseService.db.collection("users").document(uid).update("district", district)
                } catch (e: Exception) { }
            } else if (uid.isNullOrBlank() || uid == "guest") {
                syncUserFcmToken(null)
            }
            // ✅ FIX: Update FCM topic subscriptions when district/state changes (no real-time news listener egress)
            if (prefs.isNotificationsEnabled) {
                NotificationHelper.syncDistrictTopic(getApplication(), district)
            }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            FirebaseService.auth.signOut()
            prefs.clearUserData()
            _currentUser.value = null
            lastActiveUserId = null
            lastSyncedFcmUserId = null
            lastSyncedFcmToken = null
            userListener?.remove()
            AnalyticsService.onUserLogout()
        }
    }

    fun updateUserProfile(
        name: String,
        phone: String,
        address: String,
        district: String,
        mandal: String = "",
        photoUri: Uri?,
        signatureUri: Uri?,
    ) {
        val user = _currentUser.value ?: return
        viewModelScope.launch {
            _isLoading.value = true
            try {
                val updates = mutableMapOf<String, Any>(
                    "name" to name,
                    "phone" to phone,
                    "address" to address,
                    "district" to district,
                )

                if (mandal.isNotBlank()) {
                    if (district.isNotBlank()) {
                        val occupiedSnap = FirebaseService.db.collection("users")
                            .whereEqualTo("district", district.trim())
                            .whereEqualTo("assignedMandal", mandal.trim())
                            .get().await()
                        val occupantDoc = occupiedSnap.documents.firstOrNull { 
                            it.id != user.id && 
                            it.getBoolean("suspended") != true && 
                            it.getBoolean("previouslyDowngraded") != true &&
                            it.getString("role")?.uppercase() !in listOf("SUBSCRIBER", "GUEST", "1", "0")
                        }
                        if (occupantDoc != null) {
                            val occName = occupantDoc.getString("name") ?: "విలేకరి"
                            val occPhone = occupantDoc.getString("phone") ?: ""
                            val occStr = if (occPhone.isNotBlank()) "$occName ($occPhone)" else occName
                            withContext(Dispatchers.Main) {
                                Toast.makeText(getApplication(), "ఈ మండలానికి ఇప్పటికే విలేకరి ($occStr) ఉన్నారు! దయచేసి వేరే మండలాన్ని ఎంచుకోండి.", Toast.LENGTH_LONG).show()
                            }
                            _isLoading.value = false
                            return@launch
                        }
                    }
                    updates["assignedMandal"] = mandal
                    updates["mandal"] = mandal
                }

                if (photoUri != null) {
                    val url = uploadImageToStorage(getApplication(), photoUri, "profile_images")
                    updates["photoUrl"] = url
                }

                if (signatureUri != null) {
                    val url = uploadImageToStorage(getApplication(), signatureUri, "signatures")
                    updates["signatureUrl"] = url
                }

                if (user.role == UserRole.ADMIN) {
                    val finalSignature = (updates["signatureUrl"] as? String) ?: user.signatureUrl
                    if (!finalSignature.isNullOrBlank()) {
                        try {
                            FirebaseService.db.collection("settings").document("android_config")
                                .update("authorized_signature", finalSignature).await()
                        } catch (e: Exception) {
                            FirebaseService.db.collection("settings").document("android_config")
                                .set(mapOf("authorized_signature" to finalSignature), SetOptions.merge()).await()
                        }
                    }
                }

                FirebaseService.db.collection("users").document(user.id).update(updates).await()
                if (district.isNotBlank() && district != user.district) {
                    prefs.userDistrict = district
                    prefs.selectedDistrict = district
                    _activeDistrict.value = district
                    NotificationHelper.syncDistrictTopic(getApplication(), district)
                }
            } catch (e: Exception) {
            } finally {
                _isLoading.value = false
            }
        }
    }

    fun updateInterestSubscriptions(oldInterests: Set<String>, newInterests: Set<String>, district: String?) {
        val messaging = com.google.firebase.messaging.FirebaseMessaging.getInstance()
        val d = district ?: return
        
        viewModelScope.launch {
            try {
                oldInterests.forEach { category ->
                    val topic = NotificationHelper.getTopicName("interest_${NotificationHelper.slugify(d)}", category)
                    messaging.unsubscribeFromTopic(topic).await()
                }
                newInterests.forEach { category ->
                    val topic = NotificationHelper.getTopicName("interest_${NotificationHelper.slugify(d)}", category)
                    messaging.subscribeToTopic(topic).await()
                }
            } catch (e: Exception) { }
        }
    }

    /**
     * ✅ User Firestore categoryScores బట్టి cat_* FCM topics కి auto-subscribe చేస్తుంది.
     * Backend scheduler (notification_engine.ts) మరియు breaking news ఇవే topics వాడతాయి.
     * 
     * నోటిఫికేషన్ బరస్ట్ (spam) నివారించడానికి కేవలం టాప్ 2 కేటగిరీలకు మాత్రమే సబ్‌స్క్రయిబ్ చేస్తాం.
     * మిగిలిన పాత కేటగిరీలు అన్‌సబ్‌స్క్రయిబ్ అవుతాయి.
     */
    private fun updateCategoryTopicSubscriptions(oldCategories: Set<String>, newCategories: Set<String>) {
        val messaging = com.google.firebase.messaging.FirebaseMessaging.getInstance()

        viewModelScope.launch {
            try {
                val effectiveState = prefs.getEffectiveStateCode()
                val isLegacyTelugu = effectiveState == StateCode.AP || effectiveState == StateCode.TS
                if (!isLegacyTelugu) {
                    // Expansion states receive localized edition pushes rather than Telugu cat_* topics
                    (oldCategories + newCategories).forEach { category ->
                        val topic = categoryTopicMap[category] ?: return@forEach
                        try { messaging.unsubscribeFromTopic(topic).await() } catch (_: Exception) {}
                    }
                    prefs.subscribedCategoryTopics = emptySet()
                    return@launch
                }

                val user = _currentUser.value
                val topCategories = user?.categoryScores
                    ?.filter { it.value > 0 }
                    ?.entries
                    ?.sortedByDescending { it.value }
                    ?.take(2)
                    ?.map { it.key }
                    ?.toSet() ?: newCategories.take(2).toSet()

                // టాప్ 2 పరిధిలో లేని అన్ని పాత కేటగిరీలను అన్‌సబ్‌స్క్రయిబ్ చేయడం
                val toUnsubscribe = (oldCategories + newCategories) - topCategories
                toUnsubscribe.forEach { category ->
                    val topic = categoryTopicMap[category] ?: return@forEach
                    try { messaging.unsubscribeFromTopic(topic).await() } catch (e: Exception) {}
                    android.util.Log.d("MainViewModel", "Cat unsubscribed: $topic")
                }

                // టాప్ 2 కేటగిరీలకు మాత్రమే సబ్‌స్క్రయిబ్ చేయడం
                topCategories.forEach { category ->
                    val topic = categoryTopicMap[category] ?: return@forEach
                    try { messaging.subscribeToTopic(topic).await() } catch (e: Exception) {}
                    android.util.Log.d("MainViewModel", "Cat subscribed: $topic")
                }
            } catch (e: Exception) {
                android.util.Log.e("MainViewModel", "updateCategoryTopicSubscriptions failed", e)
            }
        }
    }

    fun toggleNotifications(enabled: Boolean) {
        viewModelScope.launch {
            val messaging = com.google.firebase.messaging.FirebaseMessaging.getInstance()
            val user = _currentUser.value
            val district = user?.district ?: prefs.getEffectiveDistrict()
            // నోటిఫికేషన్ బరస్ట్ రాకుండా గరిష్టంగా టాప్ 2 కేటగిరీలు మాత్రమే
            val interests: Set<String> = user?.categoryScores
                ?.filter { it.value > 0 }
                ?.entries
                ?.sortedByDescending { it.value }
                ?.take(2)
                ?.map { it.key }
                ?.toSet() ?: emptySet()
            
            val effectiveState = prefs.getEffectiveStateCode()
            val isLegacyTelugu = effectiveState == StateCode.AP || effectiveState == StateCode.TS
            try {
                if (enabled) {
                    prefs.isNotificationsEnabled = true
                    // Strictly isolate ALL 36 regions (including AP vs TS): match AlfaNewsApplication & NotificationHelper
                    messaging.unsubscribeFromTopic("all_users").await()
                    messaging.unsubscribeFromTopic("breaking_news").await()
                    if (isLegacyTelugu) {
                        interests.forEach { category ->
                            val catTopic = categoryTopicMap[category]
                            if (catTopic != null) {
                                messaging.subscribeToTopic(catTopic).await()
                            }
                        }
                    }
                    NotificationHelper.syncDistrictTopic(getApplication(), district)
                    NotificationHelper.syncEditionTopic(getApplication())
                } else {
                    messaging.unsubscribeFromTopic("all_users").await()
                    messaging.unsubscribeFromTopic("breaking_news").await()
                    prefs.subscribedEditionTopic?.takeIf { it.isNotBlank() }?.let { edTopic ->
                        try { messaging.unsubscribeFromTopic(edTopic).await() } catch (_: Exception) {}
                    }
                    prefs.subscribedLanguageTopic?.takeIf { it.isNotBlank() }?.let { langTopic ->
                        try { messaging.unsubscribeFromTopic(langTopic).await() } catch (_: Exception) {}
                    }
                    NotificationHelper.syncDistrictTopic(getApplication(), null)
                    interests.forEach { category ->
                        val catTopic = categoryTopicMap[category]
                        if (catTopic != null) {
                            messaging.unsubscribeFromTopic(catTopic).await()
                        }
                    }
                }

                prefs.isNotificationsEnabled = enabled
                user?.id?.let { uid ->
                    FirebaseService.db.collection("users").document(uid).update(
                        mapOf(
                            "pushEnabled" to enabled,
                            "notificationsEnabled" to enabled
                        )
                    ).await()
                }
            } catch (e: Exception) { }
        }
    }

    override fun onCleared() {
        super.onCleared()
        try {
            newsListener?.remove()
            newsListener = null
            weatherAlertListener?.remove()
            weatherAlertListener = null
            userMessagesListener?.remove()
            userMessagesListener = null
            reporterConvListener?.remove()
            reporterConvListener = null
            reporterUnreadMessagesListener?.remove()
            reporterUnreadMessagesListener = null
            userListener?.remove()
            userListener = null
            appConfigListener?.remove()
            appConfigListener = null
            authStateListener?.let {
                FirebaseService.auth.removeAuthStateListener(it)
            }
            authStateListener = null
        } catch (_: Exception) {}
    }

    companion object {
        /**
         * 🛡️ రిపోర్టర్‌గా కొనసాగుతున్నప్పుడు "వార్తలు పెట్టనందున మిమ్మల్ని తొలగించాము/హోదా రద్దు"
         * వంటి తప్పుడు సందేశాలను గుర్తించే యూనివర్సల్ హెల్పర్.
         */
        fun isFalseInactivityNotice(title: String?, text: String?, rawType: String?): Boolean {
            val typeUpper = (rawType ?: "").trim().uppercase()
            val falseTypes = setOf(
                "INACTIVITY_WARNING",
                "ZERO_POSTS_WARNING",
                "MANDAL_REVOCATION",
                "REPORTER_INACTIVITY_NOTICE",
                "REPORTER_DEMOTION"
            )
            if (typeUpper in falseTypes) return true

            val t = title ?: ""
            val b = text ?: ""
            val teluguCombined = "$t $b"
            val combinedLower = teluguCombined.lowercase()

            val falsePhrases = listOf(
                "హోదా తొలగించబడింది",
                "హోదా తొలగించ",
                "హోదా నుండి తొలగించి",
                "రిపోర్టర్‌గా తొలగించాము",
                "రిపోర్టర్‌గా తొలగించ",
                "రిపోర్టర్ హోదా తొలగించు",
                "సబ్‌స్క్రైబర్‌గా మార్చాము",
                "సబ్‌స్క్రైబర్‌గా మార్చడం జరిగింది",
                "సబ్‌స్క్రైబర్‌గా మార్చ",
                "వార్తలు పంపనందున",
                "వార్తలు పెట్టనందువలన",
                "వార్తలు పంపడం లేదు",
                "వార్తలు పెట్టడం లేదు",
                "హోదా రద్దు చేయబడుతుంది",
                "హోదా రద్దు ప్రమాదం",
                "హోదా రద్దు",
                "తుది హెచ్చరిక",
                "షోకాజ్ నోటీసు",
                "Final Warning",
                "Show Cause Notice",
                "रिपोर्टर से हटा",
                "रिपोर्टर पद रद्द",
                "ਰਿਪੋਰਟਰ ਤੋਂ ਹਟਾ",
                "ਰਿਪੋਰਟਰ ਅਹੁਦਾ ਰੱਦ",
                "રિપોર્ટર તરીકે હટા",
                "રિપોર્ટર પદ રદ"
            )

            return falsePhrases.any { teluguCombined.contains(it) || combinedLower.contains(it.lowercase()) }
        }

        val categoryTopicMap: Map<String, String> = mapOf(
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
    }
}
