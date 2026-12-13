@file:android.annotation.SuppressLint("LocalContextGetResourceValueCall")
package com.alfanews.telugu.views

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import coil3.compose.AsyncImage
import com.alfanews.telugu.R
import com.alfanews.telugu.ViewModelFactory
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.models.User
import com.alfanews.telugu.models.UserRole
import com.alfanews.telugu.services.FirebaseService
import com.alfanews.telugu.models.ThemeMode
import com.alfanews.telugu.ui.theme.Poppins
import com.alfanews.telugu.ui.theme.Ramabhadra
import com.alfanews.telugu.ui.theme.Mallanna
import com.alfanews.telugu.ui.theme.getBodyFontFamily
import com.alfanews.telugu.utils.EditionRegistry
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode
import com.alfanews.telugu.viewmodels.LeaderboardViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.tasks.await
import java.net.URLEncoder

/**
 * వినియోగదారు ప్రొఫైల్ పేజీ (UserProfilePageView).
 */
@Composable
fun UserProfilePageView(
    user: User,
    language: Language,
    setLanguage: (Language) -> Unit,
    themeMode: ThemeMode = ThemeMode.SYSTEM,
    onThemeModeChange: (ThemeMode) -> Unit = {},
    unreadMessagesCount: Int = 0,
    onNavigate: (String) -> Unit = {},
    onLoginRequest: (() -> Unit)? = null,
    onLogout: (() -> Unit)? = null,
    onToggleNotifications: (Boolean) -> Unit = {},
    onMenuClick: (() -> Unit)? = null
) {

    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val leaderboardViewModel: LeaderboardViewModel = viewModel(
        factory = ViewModelFactory(context.applicationContext as Application)
    )
    val leaderboardEntries by leaderboardViewModel.leaderboard.collectAsStateWithLifecycle()
    val leaderboardLoading by leaderboardViewModel.loading.collectAsStateWithLifecycle()

    val authUser = FirebaseService.auth.currentUser
    var liveUser by remember(user, authUser?.uid) { 
        mutableStateOf(
            if ((user.id.isBlank() || user.id == "guest" || user.role == UserRole.GUEST) && authUser != null) {
                val isAdminAuth = (authUser.phoneNumber?.contains("9173811009") == true) ||
                                  (authUser.email?.equals("alfanews0861@gmail.com", ignoreCase = true) == true)
                val isPermanentReporterAuth = (authUser.email?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true)
                User(
                    id = authUser.uid,
                    name = authUser.displayName?.ifBlank { null } ?: if (isAdminAuth) "శ్రీకాంత్ రెడ్డి" else if (isPermanentReporterAuth) "Alfa News Service" else "User",
                    phone = authUser.phoneNumber,
                    email = authUser.email,
                    role = if (isAdminAuth) UserRole.ADMIN else if (isPermanentReporterAuth) UserRole.REPORTER else UserRole.SUBSCRIBER,
                    assignedMandal = if (isPermanentReporterAuth) "నెల్లూరు అర్బన్" else null,
                    district = if (isPermanentReporterAuth) "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు" else null
                )
            } else {
                user
            }
        ) 
    }

    LaunchedEffect(user.id, authUser?.uid) {
        val targetUid = user.id.takeIf { it.isNotBlank() && it != "guest" } ?: authUser?.uid
        if (targetUid != null) {
            try {
                val doc = kotlinx.coroutines.withTimeoutOrNull(5000L) {
                    try {
                        FirebaseService.db.collection("users").document(targetUid).get().await()
                    } catch (_: Exception) { null }
                } ?: run {
                    try {
                        FirebaseService.db.collection("users").document(targetUid).get(com.google.firebase.firestore.Source.CACHE).await()
                    } catch (_: Exception) { null }
                }
                if (doc != null && doc.exists()) {
                    val rawRole = doc.get("role")
                    val isPermanentReporterDoc = (doc.getString("email")?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true) ||
                                                 (authUser?.email?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true)
                    val assignedMandal = if (isPermanentReporterDoc) "నెల్లూరు అర్బన్" else (doc.getString("assignedMandal")?.takeIf { it.isNotBlank() }
                        ?: doc.getString("mandal")?.takeIf { it.isNotBlank() })
                    val pts = (doc.get("points") as? Number)?.toInt() ?: 0
                    val badges = (doc.get("badges") as? List<*>)?.mapNotNull { it as? String } ?: emptyList()
                    val isSenior = doc.getBoolean("isProtectedSenior") == true
                    val hasHistory = !assignedMandal.isNullOrBlank() || pts > 0 || badges.isNotEmpty() || isSenior || isPermanentReporterDoc
                    
                    val isAdminDoc = (rawRole?.toString()?.uppercase() == "ADMIN") ||
                                     (doc.getString("phone")?.contains("9173811009") == true) ||
                                     (doc.getString("email")?.equals("alfanews0861@gmail.com", ignoreCase = true) == true) ||
                                     (authUser?.phoneNumber?.contains("9173811009") == true) ||
                                     (authUser?.email?.equals("alfanews0861@gmail.com", ignoreCase = true) == true)

                    var newRole = if (isAdminDoc) {
                        UserRole.ADMIN
                    } else if (isPermanentReporterDoc) {
                        UserRole.REPORTER
                    } else {
                        val parsed = UserRole.fromStringSafe(rawRole) ?: UserRole.SUBSCRIBER
                        if (parsed == UserRole.SUBSCRIBER && hasHistory) UserRole.REPORTER else parsed
                    }
                    val dbName = doc.getString("name")?.trim()
                    val isDbNameInvalid = dbName.isNullOrBlank() || dbName.equals("User", true) || dbName.equals("యూజర్", true) || dbName.startsWith("+91") || dbName.matches(Regex("^\\d{10}$"))
                    var resolvedRepName = if (!isDbNameInvalid) dbName else null

                    if (resolvedRepName == null && (newRole == UserRole.REPORTER || hasHistory)) {
                        val cleanDocPhone = (doc.getString("phone") ?: authUser?.phoneNumber)?.replace("+91", "")?.trim()
                        if (!cleanDocPhone.isNullOrBlank()) {
                            try {
                                val appSnap = FirebaseService.db.collection("reporter_applications").whereEqualTo("phone", cleanDocPhone).limit(1).get().await()
                                val appDoc = appSnap.documents.firstOrNull()
                                val foundName = (appDoc?.getString("fullName") ?: appDoc?.getString("name"))?.trim()?.takeIf {
                                    it.isNotBlank() && !it.equals("User", true) && !it.equals("యూజర్", true) && !it.startsWith("+91") && !it.matches(Regex("^\\d{10}$"))
                                }
                                if (foundName != null) {
                                    resolvedRepName = foundName
                                    doc.reference.set(mapOf("name" to foundName, "role" to "REPORTER"), com.google.firebase.firestore.SetOptions.merge())
                                }
                            } catch (_: Exception) {}
                        }
                    }

                    val finalLiveName = resolvedRepName ?: if (isPermanentReporterDoc) "Alfa News Service" else (authUser?.displayName ?: liveUser.name)
                    liveUser = liveUser.copy(
                        id = targetUid,
                        name = finalLiveName,
                        role = newRole,
                        assignedMandal = if (isPermanentReporterDoc) "నెల్లూరు అర్బన్" else (assignedMandal ?: liveUser.assignedMandal),
                        district = if (isPermanentReporterDoc) "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు" else (doc.getString("district") ?: liveUser.district),
                        phone = doc.getString("phone") ?: authUser?.phoneNumber ?: liveUser.phone,
                        email = doc.getString("email") ?: authUser?.email ?: liveUser.email,
                        points = if (pts > 0) pts else liveUser.points,
                        badges = if (badges.isNotEmpty()) badges else liveUser.badges,
                        photoUrl = doc.getString("photoUrl") ?: liveUser.photoUrl
                    )
                } else if (authUser != null) {
                    val cleanAuthPhone = authUser.phoneNumber?.replace("+91", "")?.trim()
                    val isAdminAuth = (authUser.phoneNumber?.contains("9173811009") == true) ||
                                      (cleanAuthPhone == "9173811009") ||
                                      (authUser.email?.equals("alfanews0861@gmail.com", ignoreCase = true) == true)
                    val isPermanentReporterAuth = (authUser.email?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true)
                    var discoveredRole = if (isAdminAuth) UserRole.ADMIN else if (isPermanentReporterAuth) UserRole.REPORTER else if (liveUser.role == UserRole.GUEST) UserRole.SUBSCRIBER else liveUser.role
                    var discoveredName = if (isPermanentReporterAuth) "Alfa News Service" else (authUser.displayName ?: liveUser.name)
                    var discoveredDist = if (isPermanentReporterAuth) "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు" else liveUser.district
                    var discoveredMandal = if (isPermanentReporterAuth) "నెల్లూరు అర్బన్" else liveUser.assignedMandal
                    if (!cleanAuthPhone.isNullOrBlank() && discoveredRole == UserRole.SUBSCRIBER) {
                        try {
                            val snap = FirebaseService.db.collection("reporter_applications").whereEqualTo("phone", cleanAuthPhone).get().await()
                            val app = snap.documents.firstOrNull { 
                                val s = it.getString("status")?.uppercase()
                                s == "JOINED" || s == "APPROVED" || s == "SUSPENDED"
                            }
                            if (app != null) {
                                discoveredRole = UserRole.REPORTER
                                discoveredName = app.getString("fullName") ?: app.getString("name") ?: discoveredName
                                discoveredDist = app.getString("district") ?: discoveredDist
                                discoveredMandal = app.getString("assignedMandal") ?: app.getString("mandal") ?: discoveredMandal
                            }
                        } catch (_: Exception) {}
                    }
                    liveUser = liveUser.copy(
                        id = targetUid,
                        name = discoveredName,
                        phone = authUser.phoneNumber ?: liveUser.phone,
                        email = authUser.email ?: liveUser.email,
                        role = discoveredRole,
                        district = discoveredDist,
                        assignedMandal = discoveredMandal
                    )
                }
            } catch (_: Exception) {}
        }
    }

    val cleanLivePhone = liveUser.phone?.replace("+91", "")?.trim()
    val cleanAuthPhone = authUser?.phoneNumber?.replace("+91", "")?.trim()
    val isAdminUser = liveUser.role == UserRole.ADMIN ||
        cleanLivePhone == "9173811009" ||
        liveUser.phone?.contains("9173811009") == true ||
        cleanAuthPhone == "9173811009" ||
        authUser?.phoneNumber?.contains("9173811009") == true ||
        liveUser.email?.equals("alfanews0861@gmail.com", ignoreCase = true) == true ||
        authUser?.email?.equals("alfanews0861@gmail.com", ignoreCase = true) == true
    val isPermanentReporterUser = liveUser.email?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true ||
        authUser?.email?.equals("alfanewsservice@gmail.com", ignoreCase = true) == true
    val isGuest = authUser == null && !isAdminUser && !isPermanentReporterUser && (liveUser.id.isBlank() || liveUser.id == "guest" || liveUser.role == UserRole.GUEST)
    val hasReporterHistory = !liveUser.assignedMandal.isNullOrBlank() ||
        liveUser.points > 0 ||
        liveUser.badges.isNotEmpty() ||
        isPermanentReporterUser
    val effectiveRole = when {
        isAdminUser -> UserRole.ADMIN
        isPermanentReporterUser -> UserRole.REPORTER
        liveUser.role == UserRole.SUBSCRIBER && hasReporterHistory -> UserRole.REPORTER
        else -> liveUser.role
    }
    val effectiveUser = remember(liveUser, effectiveRole) {
        if (isPermanentReporterUser) {
            liveUser.copy(
                role = UserRole.REPORTER,
                district = "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు",
                assignedMandal = "నెల్లూరు అర్బన్"
            )
        } else if (liveUser.role != effectiveRole) {
            liveUser.copy(role = effectiveRole)
        } else {
            liveUser
        }
    }
    val isStaff = !isGuest && (isAdminUser || listOf(UserRole.REPORTER, UserRole.EDITOR, UserRole.ADMIN, UserRole.REGIONAL_INCHARGE, UserRole.NEWS_DESK).contains(effectiveRole) || hasReporterHistory)
    val canViewIdCard = !isGuest && (isStaff || hasReporterHistory || !effectiveUser.assignedMandal.isNullOrBlank())

    var pushEnabled by remember { mutableStateOf(effectiveUser.pushEnabled) }

    /** ప్రస్తుత కాష్ పరిమాణాన్ని లెక్కిస్తుంది. */
    fun getCacheSize(): String {
        var totalSize: Long = 0
        try {
            context.cacheDir.walkTopDown().forEach { if (it.isFile) totalSize += it.length() }
            context.filesDir.walkTopDown().forEach { 
                if (it.isFile && (it.name.contains("cache", true) || it.name.contains("coil", true) || it.name.contains("image", true))) {
                    totalSize += it.length() 
                }
            }
        } catch (e: Exception) { }
        
        return if (totalSize < 1024 * 1024) {
            "${totalSize / 1024} KB"
        } else {
            "${totalSize / (1024 * 1024)} MB"
        }
    }

    var currentCacheSize by remember { mutableStateOf(getCacheSize()) }

    /** నోటిఫికేషన్లను ఆన్/ఆఫ్ చేస్తుంది. */
    fun toggleNotifications() {
        val newValue = !pushEnabled
        
        // ఆండ్రాయిడ్ 13+ కోసం పర్మిషన్ చెక్
        if (newValue && android.os.Build.VERSION.SDK_INT >= 33) { // 33 is TIRAMISU
            val permission = "android.permission.POST_NOTIFICATIONS"
            if (androidx.core.content.ContextCompat.checkSelfPermission(context, permission) != 0) { // 0 is PERMISSION_GRANTED
                (context as? android.app.Activity)?.let { activity ->
                    androidx.core.app.ActivityCompat.requestPermissions(activity, kotlin.arrayOf(permission), 101)
                }
            }
        }

        pushEnabled = newValue
        onToggleNotifications(newValue)
    }

    /** సైన్ అవుట్ ప్రక్రియను నిర్వహిస్తుంది. */
    fun handleLogout() {
        if (onLogout != null) {
            onLogout.invoke()
        } else {
            FirebaseService.auth.signOut()
            com.alfanews.telugu.utils.PreferenceManager.getInstance(context).clearUserData()
        }
    }

    /** వినియోగదారు ఖాతాను తొలగిస్తుంది. */
    fun handleDelete() {
        scope.launch {
            try {
                FirebaseService.db.collection("users")
                    .document(effectiveUser.id)
                    .delete()
                    .await()
                if (onLogout != null) {
                    onLogout.invoke()
                } else {
                    FirebaseService.auth.signOut()
                    com.alfanews.telugu.utils.PreferenceManager.getInstance(context).clearUserData()
                }
            } catch (e: Exception) {
                if (e !is kotlinx.coroutines.CancellationException) {
                    Toast.makeText(context, context.getString(R.string.account_delete_error, e.message ?: ""), Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    /** కాష్ ని క్లియర్ చేస్తుంది. */
    fun clearCache() {
        scope.launch(Dispatchers.IO) {
            try {
                context.cacheDir.deleteRecursively()
                context.filesDir.listFiles()?.forEach { file ->
                    if (file.name.contains("cache", true) || file.name.contains("coil", true) || file.name.contains("image", true)) {
                        file.deleteRecursively()
                    }
                }
                withContext(Dispatchers.Main) {
                    currentCacheSize = "0 MB"
                    Toast.makeText(context, context.getString(R.string.cache_cleared_success), Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    // ముఖ్యమైన లింక్‌లు
    val mainLinks = listOf(
        "reporters" to stringResource(R.string.reporters),
        "about" to stringResource(R.string.about_us),
        "contact" to stringResource(R.string.contact_us)
    )

    // పాలసీ లింక్‌లు
    val policyLinks = listOf(
        "privacy-policy" to stringResource(R.string.privacy_policy),
        "terms" to stringResource(R.string.terms_of_service),
        "content-policy" to stringResource(R.string.content_policy),
        "disclaimer" to stringResource(R.string.disclaimer),
        "ad-policy" to stringResource(R.string.ad_policy),
        "data-collection" to stringResource(R.string.data_policy)
    )

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
            .verticalScroll(rememberScrollState())
    ) {
        Column(
            modifier = Modifier
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // వినియోగదారు సమాచార కార్డ్
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.large,
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.05f))
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Box(contentAlignment = Alignment.BottomEnd) {
                        val avatarUrl = if (!isGuest && !effectiveUser.photoUrl.isNullOrBlank()) {
                            effectiveUser.photoUrl
                        } else if (!isGuest && authUser?.photoUrl != null) {
                            authUser.photoUrl.toString()
                        } else if (!isGuest && effectiveUser.name.isNotBlank() && !effectiveUser.name.equals("User", true) && !effectiveUser.name.equals("యూజర్", true)) {
                            "https://ui-avatars.com/api/?name=${URLEncoder.encode(effectiveUser.name, "UTF-8")}&background=random"
                        } else {
                            null
                        }

                        if (avatarUrl != null) {
                            AsyncImage(
                                model = getOptimizedImageUrl(avatarUrl),
                                contentDescription = effectiveUser.name,
                                modifier = Modifier
                                    .size(110.dp)
                                    .clip(CircleShape)
                                    .border(2.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.1f), CircleShape),
                                contentScale = ContentScale.Crop
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .size(110.dp)
                                    .clip(CircleShape)
                                    .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.1f))
                                    .border(2.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.2f), CircleShape),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Person,
                                    contentDescription = null,
                                    modifier = Modifier.size(60.dp),
                                    tint = MaterialTheme.colorScheme.primary.copy(alpha = 0.6f)
                                )
                            }
                        }

                        if (!isGuest) {
                            Surface(
                                modifier = Modifier.size(32.dp).clickable { onNavigate("edit-profile") },
                                shape = CircleShape,
                                color = MaterialTheme.colorScheme.primary,
                                shadowElevation = 2.dp
                            ) {
                                Icon(
                                    Icons.Default.Edit,
                                    contentDescription = stringResource(R.string.edit_profile),
                                    modifier = Modifier.padding(8.dp),
                                    tint = MaterialTheme.colorScheme.onPrimary
                                )
                            }
                        }
                    }
                    
                    Spacer(modifier = Modifier.height(16.dp))
                    
                    val displayName = if (isGuest) {
                        if (language == Language.TELUGU) "అతిథి వినియోగదారుడు" else "Guest User"
                    } else {
                        val n = effectiveUser.name.trim()
                        val isGeneric = n.isBlank() || n.equals("User", true) || n.equals("యూజర్", true) || n.startsWith("+91") || n.matches(Regex("^\\d{10}$"))
                        if (!isGeneric) {
                            n
                        } else {
                            val authDisplay = FirebaseService.auth.currentUser?.displayName?.ifBlank { null }
                            if (!authDisplay.isNullOrBlank()) {
                                authDisplay
                            } else if (isAdminUser) {
                                "శ్రీకాంత్ రెడ్డి"
                            } else if (effectiveRole == UserRole.REPORTER || hasReporterHistory) {
                                if (language == Language.TELUGU) "విలేకరి" else "Reporter"
                            } else {
                                effectiveUser.phone?.ifBlank { null }
                                    ?: FirebaseService.auth.currentUser?.phoneNumber?.ifBlank { null }
                                    ?: (if (language == Language.TELUGU) "వినియోగదారుడు" else stringResource(R.string.user_default_name))
                            }
                        }
                    }

                    val isVerifiedReporter = !isGuest && com.alfanews.telugu.utils.ReporterVerificationManager.isUserVerified(effectiveUser)
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Text(
                            text = displayName,
                            fontSize = 24.sp,
                            fontFamily = Ramabhadra,
                            color = MaterialTheme.colorScheme.onSurface,
                            textAlign = TextAlign.Center
                        )
                        if (isVerifiedReporter) {
                            Spacer(modifier = Modifier.width(6.dp))
                            com.alfanews.telugu.utils.VerifiedBadge(size = 20.dp)
                        }
                    }

                    // లాగిన్ అయిన ఫోన్ నంబర్ లేదా ఈమెయిల్
                    val contactInfo = if (!isGuest) {
                        effectiveUser.phone?.ifBlank { null }
                            ?: FirebaseService.auth.currentUser?.phoneNumber
                            ?: effectiveUser.email?.ifBlank { null }
                            ?: FirebaseService.auth.currentUser?.email
                    } else null

                    if (!contactInfo.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = contactInfo,
                            fontSize = 14.sp,
                            fontFamily = Poppins,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center
                        )
                    }
                    
                    Surface(
                        modifier = Modifier.padding(top = 6.dp),
                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.1f),
                        shape = RoundedCornerShape(4.dp)
                    ) {
                        Text(
                            text = when {
                                isAdminUser || effectiveRole == UserRole.ADMIN -> stringResource(R.string.admin)
                                isGuest -> stringResource(R.string.guest)
                                effectiveRole == UserRole.EDITOR -> stringResource(R.string.editor)
                                effectiveRole == UserRole.REPORTER -> stringResource(R.string.reporter)
                                effectiveRole == UserRole.SUBSCRIBER -> stringResource(R.string.subscriber)
                                else -> effectiveRole.name
                            },
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 3.dp),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }

                    val userDistrict = effectiveUser.district?.trim() ?: ""
                    val userMandal = effectiveUser.assignedMandal?.trim() ?: ""
                    if (userDistrict.isNotEmpty() || userMandal.isNotEmpty()) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.LocationOn,
                                contentDescription = null,
                                modifier = Modifier.size(14.dp),
                                tint = MaterialTheme.colorScheme.primary
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            val locText = when {
                                userDistrict.isNotEmpty() && userMandal.isNotEmpty() -> "$userDistrict - $userMandal మండలం"
                                userDistrict.isNotEmpty() -> userDistrict
                                else -> "$userMandal మండలం"
                            }
                            Text(
                                text = locText,
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontFamily = Poppins
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(24.dp))

                    if (isGuest) {
                        Button(
                            onClick = { onLoginRequest?.invoke() },
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                            shape = MaterialTheme.shapes.medium,
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
                        ) {
                            Icon(Icons.Default.Login, contentDescription = null, modifier = Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onPrimary)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(stringResource(R.string.login_signup), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimary)
                        }
                    } else {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Button(
                                onClick = { onNavigate("edit-profile") },
                                modifier = Modifier.weight(1f).height(48.dp),
                                shape = MaterialTheme.shapes.medium,
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
                            ) {
                                Text(stringResource(R.string.edit_profile), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onPrimary)
                            }
                            if (canViewIdCard) {
                                OutlinedButton(
                                    onClick = { onNavigate("id-card") },
                                    modifier = Modifier.weight(1f).height(48.dp),
                                    shape = MaterialTheme.shapes.medium,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.2f))
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.Badge,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp),
                                        tint = MaterialTheme.colorScheme.primary
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(stringResource(R.string.id_card), color = MaterialTheme.colorScheme.onSurface, fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    }
                }
            }

            // 🎁 యాప్ ప్రమోషన్ & పాయింట్లు (Referral Promotion Box)
            if (!isGuest) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.large,
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.15f),
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.2f))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.CardGiftcard,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(24.dp)
                            )
                            Text(
                                text = if (language == Language.TELUGU) "యాప్ ప్రమోషన్ & పాయింట్లు" else "App Promotion & Points",
                                fontSize = 18.sp,
                                fontFamily = Ramabhadra,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }

                        Text(
                            text = if (language == Language.TELUGU) 
                                "ఈ క్రింది లింక్ ద్వారా ఇతరులు యాప్‌ను డౌన్‌లోడ్ చేసుకుంటే మీకు 50 పాయింట్లు లభిస్తాయి." 
                            else 
                                "Share the link below. You'll get 50 points when someone installs the app through your link.",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        val referralLink = "https://play.google.com/store/apps/details?id=com.alfanews.telugu&referrer=ref_${effectiveUser.id}"

                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(8.dp),
                            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.6f),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.15f))
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = referralLink,
                                    modifier = Modifier.weight(1f),
                                    fontSize = 11.sp,
                                    maxLines = 1,
                                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.8f),
                                    fontFamily = Poppins
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                val clipboardManager = androidx.compose.ui.platform.LocalClipboardManager.current
                                Icon(
                                    imageVector = Icons.Default.ContentCopy,
                                    contentDescription = "Copy",
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier
                                        .size(20.dp)
                                        .clickable {
                                            clipboardManager.setText(androidx.compose.ui.text.AnnotatedString(referralLink))
                                            Toast.makeText(
                                                context,
                                                if (language == Language.TELUGU) "రిఫరల్ లింక్ కాపీ చేయబడింది!" else "Referral link copied!",
                                                Toast.LENGTH_SHORT
                                            ).show()
                                        }
                                )
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            // Total installs count display
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Download,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = if (language == Language.TELUGU) 
                                        "మొత్తం ఇన్‌స్టాల్స్: ${effectiveUser.referralCount}" 
                                    else 
                                        "Total Installs: ${effectiveUser.referralCount}",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }

                            // Direct Share Button
                            Button(
                                onClick = {
                                    val shareText = if (language == Language.TELUGU)
                                        "ఆల్ఫా న్యూస్ యాప్‌ని డౌన్‌లోడ్ చేసుకోండి మరియు తాజా వార్తలను తెలుసుకోండి!\n\nడౌన్‌లోడ్ లింక్: $referralLink"
                                    else
                                        "Download Alfa News app to get the latest news updates!\n\nDownload Link: $referralLink"
                                    val shareIntent = Intent().apply {
                                        action = Intent.ACTION_SEND
                                        putExtra(Intent.EXTRA_TEXT, shareText)
                                        type = "text/plain"
                                    }
                                    context.startActivity(Intent.createChooser(shareIntent, if (language == Language.TELUGU) "యాప్ లింక్ షేర్ చేయండి" else "Share App Link"))
                                },
                                shape = RoundedCornerShape(8.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary),
                                contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                                modifier = Modifier.height(32.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Share,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.onPrimary,
                                    modifier = Modifier.size(14.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = if (language == Language.TELUGU) "షేర్" else "Share",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onPrimary
                                )
                            }
                        }
                    }
                }
            }

            // ✉️ సందేశాలు (Messages) - కేవలం రిపోర్టర్లు, డౌన్‌గ్రేడ్ అయిన రిపోర్టర్లకు మాత్రమే
            if (!isGuest && user.canAccessMessages) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onNavigate("messages") },
                        shape = MaterialTheme.shapes.medium,
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.05f))
                    ) {
                        Row(
                            modifier = Modifier.padding(16.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Mail, contentDescription = null, tint = MaterialTheme.colorScheme.primary.copy(alpha = 0.7f))
                                Spacer(modifier = Modifier.width(12.dp))
                                Text(
                                    text = stringResource(R.string.messages),
                                    fontFamily = Ramabhadra,
                                    fontSize = 18.sp,
                                    color = MaterialTheme.colorScheme.onSurface,
                                    fontWeight = FontWeight.Bold
                                )
                                if (unreadMessagesCount > 0) {
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Surface(
                                        shape = androidx.compose.foundation.shape.CircleShape,
                                        color = androidx.compose.ui.graphics.Color(0xFFE53935)
                                    ) {
                                        Text(
                                            text = if (unreadMessagesCount > 99) "99+" else "$unreadMessagesCount",
                                            color = androidx.compose.ui.graphics.Color.White,
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                        )
                                    }
                                }
                            }
                            Icon(Icons.Default.ChevronRight, contentDescription = null, tint = MaterialTheme.colorScheme.outline)
                        }
                    }

                    // 💬 అడ్మిన్‌కు సందేశం పంపు (Send Message to Admin) Button
                    Spacer(modifier = Modifier.height(8.dp))
                    Button(
                        onClick = { onNavigate("messages") },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(44.dp),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.primary
                        )
                    ) {
                        Icon(
                            imageVector = Icons.Default.Send,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp),
                            tint = MaterialTheme.colorScheme.onPrimary
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = if (language == Language.TELUGU) "అడ్మిన్‌కు సందేశం పంపు" else "Send Message to Admin",
                            fontFamily = Ramabhadra,
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.onPrimary
                        )
                    }
                }
            }

            
            // 💬 విలేకరుల WhatsApp గ్రూప్ & సాంకేతిక సహాయం (All joined reporters & staff)
            if (!isGuest && isStaff) {
                val whatsappGroupUrl = "https://chat.whatsapp.com/JWPOrEcqM5LEIvQ0k322Hi"
                val supportNumber = "9173811009"
                val supportWhatsappUrl = "https://wa.me/919173811009"
                val clipboardManager = androidx.compose.ui.platform.LocalClipboardManager.current

                val cardTitle = when (language) {
                    Language.TELUGU -> "విలేకరుల WhatsApp గ్రూప్ & సహాయం"
                    Language.HINDI -> "रिपोर्टर WhatsApp ग्रुप और सहायता"
                    Language.PUNJABI -> "ਰਿਪੋਰਟਰ WhatsApp ਗਰੁੱਪ ਅਤੇ ਸਹਾਇਤਾ"
                    Language.GUJARATI -> "રિપોર્ટર WhatsApp ગ્રુપ અને સહાય"
                    Language.TAMIL -> "நிருபர் WhatsApp குழு & உதவி"
                    Language.KANNADA -> "ವರದಿಗಾರರ WhatsApp ಗುಂಪು & ಸಹಾಯ"
                    Language.MALAYALAM -> "റിപ്പോർട്ടർ WhatsApp ഗ്രൂപ്പ് & സഹായം"
                    Language.MARATHI -> "रिपोर्टर WhatsApp गट आणि मदत"
                    Language.BENGALI -> "রিপোর্টার WhatsApp গ্রুপ ও সহায়তা"
                    Language.ODIA -> "ରିପୋର୍ଟର WhatsApp ଗ୍ରୁପ୍ ଓ ସହାୟତା"
                    Language.ASSAMESE -> "প্ৰতিবেদক WhatsApp গোট আৰু সহায়"
                    Language.URDU -> "رپورٹر واٹس ایپ گروپ اور مدد"
                    Language.ENGLISH -> "Reporters WhatsApp Group & Support"
                }
                val groupBtnText = when (language) {
                    Language.TELUGU -> "విలేకరుల WhatsApp గ్రూప్‌లో చేరండి"
                    Language.HINDI -> "रिपोर्टर WhatsApp ग्रुप में जुड़ें"
                    Language.PUNJABI -> "ਰਿਪੋਰਟਰ WhatsApp ਗਰੁੱਪ ਵਿੱਚ ਸ਼ਾਮਲ ਹੋਵੋ"
                    Language.GUJARATI -> "રિપોર્ટર WhatsApp ગ્રુપમાં જોડાઓ"
                    Language.TAMIL -> "நிருபர் WhatsApp குழுவில் இணையுங்கள்"
                    Language.KANNADA -> "ವರದಿಗಾರರ WhatsApp ಗುಂಪಿಗೆ ಸೇರಿ"
                    Language.MALAYALAM -> "റിപ്പോർട്ടർ WhatsApp ഗ്രൂപ്പിൽ ചേരുക"
                    Language.MARATHI -> "रिपोर्टर WhatsApp गटात सामील व्हा"
                    Language.BENGALI -> "রিপোর্টার WhatsApp গ্রুপে যোগ দিন"
                    Language.ODIA -> "ରିପୋର୍ଟର WhatsApp ଗ୍ରୁପରେ ଯୋଗ ଦିଅନ୍ତୁ"
                    Language.ASSAMESE -> "প্ৰতিবেদক WhatsApp গোটত যোগদান কৰক"
                    Language.URDU -> "رپورٹر واٹس ایپ گروپ میں شامل ہوں"
                    Language.ENGLISH -> "Join Reporters WhatsApp Group"
                }
                val supportText = when (language) {
                    Language.TELUGU -> "సాంకేతిక ఇబ్బందులు ఏమైనా ఉంటే $supportNumber నంబర్‌కు WhatsApp లో మెసేజ్ చేయండి. దయచేసి ఈ నంబర్‌ను సేవ్ చేసుకోండి."
                    Language.HINDI -> "यदि कोई तकनीकी समस्या हो तो $supportNumber पर WhatsApp संदेश भेजें। कृपया इस नंबर को सेव कर लें।"
                    Language.PUNJABI -> "ਜੇਕਰ ਕੋਈ ਤਕਨੀਕੀ ਸਮੱਸਿਆ ਹੋਵੇ ਤਾਂ $supportNumber 'ਤੇ WhatsApp ਸੁਨੇਹਾ ਭੇਜੋ। ਕਿਰਪਾ ਕਰਕੇ ਇਸ ਨੰਬਰ ਨੂੰ ਸੇਵ ਕਰ ਲਓ।"
                    Language.GUJARATI -> "જો કોઈ તકનીકી સમસ્યા હોય તો $supportNumber પર WhatsApp સંદેશ મોકલો. કૃપા કરીને આ નંબર સેવ કરી લો."
                    else -> "If you face any technical issues, message on WhatsApp to $supportNumber. Please save this number."
                }
                val supportBtnText = when (language) {
                    Language.TELUGU -> "WhatsApp మెసేజ్ ($supportNumber)"
                    Language.HINDI -> "WhatsApp संदेश ($supportNumber)"
                    Language.PUNJABI -> "WhatsApp ਸੁਨੇਹਾ ($supportNumber)"
                    Language.GUJARATI -> "WhatsApp સંદેશ ($supportNumber)"
                    else -> "WhatsApp ($supportNumber)"
                }
                val copyToastText = when (language) {
                    Language.TELUGU -> "$supportNumber కాపీ చేయబడింది. దయచేసి ఈ నంబర్‌ను సేవ్ చేసుకోండి."
                    Language.HINDI -> "$supportNumber कॉपी हो गया। कृपया नंबर सेव करें।"
                    Language.PUNJABI -> "$supportNumber ਕਾਪੀ ਹੋ ਗਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਨੰਬਰ ਸੇਵ ਕਰੋ।"
                    Language.GUJARATI -> "$supportNumber કોપી થયો. કૃપા કરીને નંબર સેવ કરો."
                    else -> "$supportNumber copied! Please save this number."
                }

                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.large,
                    color = Color(0xFF25D366).copy(alpha = 0.08f),
                    border = BorderStroke(1.dp, Color(0xFF25D366).copy(alpha = 0.35f))
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                painter = androidx.compose.ui.res.painterResource(id = R.drawable.ic_whatsapp),
                                contentDescription = null,
                                tint = Color(0xFF128C7E),
                                modifier = Modifier.size(22.dp)
                            )
                            Text(
                                text = cardTitle,
                                fontSize = 16.sp,
                                fontFamily = Ramabhadra,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF075E54)
                            )
                        }

                        Button(
                            onClick = {
                                try {
                                    val waIntent = Intent(Intent.ACTION_VIEW, android.net.Uri.parse(whatsappGroupUrl)).apply {
                                        setPackage("com.whatsapp")
                                    }
                                    context.startActivity(waIntent)
                                } catch (_: Exception) {
                                    try {
                                        context.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(whatsappGroupUrl)))
                                    } catch (_: Exception) {
                                        Toast.makeText(context, "WhatsApp లింక్ ఓపెన్ చేయలేకపోయాము", Toast.LENGTH_SHORT).show()
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF25D366),
                                contentColor = Color.White
                            ),
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp)
                        ) {
                            Icon(
                                painter = androidx.compose.ui.res.painterResource(id = R.drawable.ic_whatsapp),
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = groupBtnText,
                                fontFamily = Ramabhadra,
                                fontWeight = FontWeight.Bold,
                                fontSize = 14.sp
                            )
                        }

                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.85f),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.2f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = supportText,
                                    fontSize = 13.sp,
                                    lineHeight = 18.sp,
                                    fontWeight = FontWeight.Medium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            try {
                                                val waIntent = Intent(Intent.ACTION_VIEW, android.net.Uri.parse(supportWhatsappUrl)).apply {
                                                    setPackage("com.whatsapp")
                                                }
                                                context.startActivity(waIntent)
                                            } catch (_: Exception) {
                                                try {
                                                    context.startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse(supportWhatsappUrl)))
                                                } catch (_: Exception) {
                                                    Toast.makeText(context, "WhatsApp ఓపెన్ చేయలేకపోయాము", Toast.LENGTH_SHORT).show()
                                                }
                                            }
                                        },
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(8.dp),
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                                    ) {
                                        Icon(
                                            painter = androidx.compose.ui.res.painterResource(id = R.drawable.ic_whatsapp),
                                            contentDescription = null,
                                            tint = Color(0xFF128C7E),
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = supportBtnText,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    IconButton(
                                        onClick = {
                                            clipboardManager.setText(androidx.compose.ui.text.AnnotatedString(supportNumber))
                                            Toast.makeText(context, copyToastText, Toast.LENGTH_SHORT).show()
                                        }
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.ContentCopy,
                                            contentDescription = "Copy $supportNumber",
                                            tint = MaterialTheme.colorScheme.primary
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // ప్రాంతం & భాష (Region & Language) — Locked Edition Settings
            val prefsForRegion = remember { PreferenceManager.getInstance(context) }
            val activeStateCode = prefsForRegion.getEffectiveStateCode()
            val activeEdition = EditionRegistry.EDITIONS[activeStateCode] ?: EditionRegistry.EDITIONS[StateCode.TS]!!
            val currentDistrictDisplay = prefsForRegion.getEffectiveDistrict() ?: effectiveUser.district ?: ""
            val currentMandalDisplay = prefsForRegion.getEffectiveUserMandal(currentDistrictDisplay, effectiveUser) ?: ""

            val regionGroupTitle = when (language) {
                Language.TELUGU -> "ప్రాంతం & భాష (Region & Language)"
                Language.HINDI -> "क्षेत्र और भाषा (Region & Language)"
                Language.PUNJABI -> "ਇਲਾਕਾ ਅਤੇ ਭਾਸ਼ਾ (Region & Language)"
                Language.GUJARATI -> "વિસ્તાર અને ભાષા (Region & Language)"
                Language.TAMIL -> "பகுதி & மொழி (Region & Language)"
                Language.KANNADA -> "ಪ್ರದೇಶ & ಭಾಷೆ (Region & Language)"
                Language.MALAYALAM -> "പ്രദേശം & ഭാഷ (Region & Language)"
                Language.MARATHI -> "प्रदेश आणि भाषा (Region & Language)"
                Language.BENGALI -> "অঞ্চল ও ভাষা (Region & Language)"
                Language.ODIA -> "ଅଞ୍ଚଳ ଓ ଭାଷା (Region & Language)"
                Language.ASSAMESE -> "অঞ্চল আৰু ভাষা (Region & Language)"
                Language.URDU -> "علاقہ اور زبان (Region & Language)"
                Language.ENGLISH -> "Region & Language"
            }
            val changeBtnText = when (language) {
                Language.TELUGU -> "మార్చండి"
                Language.HINDI -> "बदलें"
                Language.PUNJABI -> "ਬਦਲੋ"
                Language.GUJARATI -> "બદલો"
                Language.TAMIL -> "மாற்று"
                Language.KANNADA -> "ಬದಲಾಯಿಸಿ"
                Language.MALAYALAM -> "മാറ്റുക"
                Language.MARATHI -> "बदला"
                Language.BENGALI -> "পরিবর্তন করুন"
                Language.ODIA -> "ବଦଳାନ୍ତୁ"
                Language.ASSAMESE -> "সলনি কৰক"
                Language.URDU -> "تبدیل کریں"
                Language.ENGLISH -> "Change"
            }

            SettingsGroup(title = regionGroupTitle) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        androidx.compose.foundation.Image(
                            painter = androidx.compose.ui.res.painterResource(id = getStateIconRes(activeStateCode)),
                            contentDescription = activeEdition.nameEn,
                            modifier = Modifier.size(36.dp)
                        )
                        Column {
                            Text(
                                text = if (activeEdition.nameNative == activeEdition.nameEn) {
                                    activeEdition.nameEn
                                } else {
                                    "${activeEdition.nameNative} (${activeEdition.nameEn})"
                                },
                                fontFamily = getBodyFontFamily(activeEdition.primaryLanguage),
                                fontWeight = FontWeight.Medium,
                                fontSize = 15.sp,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            val locParts = listOf(currentDistrictDisplay, currentMandalDisplay).filter { it.isNotBlank() }
                            if (locParts.isNotEmpty()) {
                                Text(
                                    text = locParts.joinToString(" • "),
                                    fontSize = 12.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                    OutlinedButton(
                        onClick = { onNavigate("change-region") },
                        shape = MaterialTheme.shapes.small,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Text(text = changeBtnText, fontSize = 12.sp, fontFamily = getBodyFontFamily(language))
                    }
                }
            }

            // భాష ఎంపిక (Strict State-Bound Language Selector)
            SettingsGroup(
                title = stringResource(R.string.news_language)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f), MaterialTheme.shapes.medium)
                        .padding(4.dp)
                ) {
                    activeEdition.supportedLanguages.forEach { supportedLang ->
                        val isSelected = language == supportedLang
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(40.dp)
                                .clip(MaterialTheme.shapes.small)
                                .background(if (isSelected) MaterialTheme.colorScheme.primary else Color.Transparent)
                                .clickable {
                                    if (!isSelected) {
                                        setLanguage(supportedLang)
                                        (context as? Activity)?.recreate()
                                    }
                                },
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = supportedLang.displayName,
                                fontFamily = getBodyFontFamily(supportedLang),
                                fontWeight = FontWeight.Bold,
                                color = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            // థీమ్ ఎంపిక (Theme Selector)
            SettingsGroup(stringResource(R.string.display_theme)) {
                 Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f), MaterialTheme.shapes.medium)
                        .padding(4.dp)
                ) {
                    ThemeOption(
                        label = stringResource(R.string.theme_light),
                        isSelected = themeMode == ThemeMode.LIGHT,
                        onClick = { onThemeModeChange(ThemeMode.LIGHT) },
                        modifier = Modifier.weight(1f)
                    )
                    ThemeOption(
                        label = stringResource(R.string.theme_dark),
                        isSelected = themeMode == ThemeMode.DARK,
                        onClick = { onThemeModeChange(ThemeMode.DARK) },
                        modifier = Modifier.weight(1f)
                    )
                    ThemeOption(
                        label = stringResource(R.string.theme_system),
                        isSelected = themeMode == ThemeMode.SYSTEM,
                        onClick = { onThemeModeChange(ThemeMode.SYSTEM) },
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            // నోటిఫికేషన్లు
            SettingsGroup(stringResource(R.string.notifications)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Notifications, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
                        Spacer(modifier = Modifier.width(12.dp))
                        Text(stringResource(R.string.push_notifications), color = MaterialTheme.colorScheme.onSurface)
                    }
                    Switch(
                        checked = pushEnabled,
                        onCheckedChange = { toggleNotifications() },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = Color.White,
                            checkedTrackColor = MaterialTheme.colorScheme.primary
                        )
                    )
                }
            }

            // స్టోరేజ్ మేనేజ్‌మెంట్ (Storage Management)
            SettingsGroup(stringResource(R.string.storage_management)) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = stringResource(R.string.current_cache_usage, currentCacheSize),
                        fontSize = 14.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    
                    Button(
                        onClick = { clearCache() },
                        modifier = Modifier.fillMaxWidth(),
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.secondary.copy(alpha = 0.1f)),
                        shape = MaterialTheme.shapes.small
                    ) {
                        Text(stringResource(R.string.clear_cache_now), color = MaterialTheme.colorScheme.secondary)
                    }
                }
            }

            // రిపోర్టర్ ఇన్సెంటివ్ సిస్టమ్ (Internal Staff Only)
            if (isStaff) {
                SettingsGroup(if (language == Language.TELUGU) "రిపోర్టర్ బోర్డ్" else "Reporter Board") {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        // Top 3 Mini Leaderboard
                        if (leaderboardLoading && leaderboardEntries.isEmpty()) {
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                repeat(3) {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(44.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))
                                    )
                                }
                            }
                        } else if (leaderboardEntries.isNotEmpty()) {
                            leaderboardEntries.take(3).forEachIndexed { index, reporter: com.alfanews.telugu.models.User ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(MaterialTheme.colorScheme.surface.copy(alpha = 0.5f))
                                        .padding(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    // Rank icon
                                    val rankColor = when (index) {
                                        0 -> Color(0xFFFFD700) // Gold
                                        1 -> Color(0xFFC0C0C0) // Silver
                                        else -> Color(0xFFCD7F32) // Bronze
                                    }
                                    Icon(
                                        Icons.Default.EmojiEvents,
                                        contentDescription = null,
                                        tint = rankColor,
                                        modifier = Modifier.size(24.dp)
                                    )
                                    Spacer(modifier = Modifier.width(12.dp))
                                    AsyncImage(
                                        model = reporter.photoUrl?.takeIf { it.isNotBlank() }?.let { getOptimizedImageUrl(it) }
                                            ?: "https://ui-avatars.com/api/?name=${URLEncoder.encode(reporter.name, "UTF-8")}&background=random",
                                        contentDescription = null,
                                        modifier = Modifier.size(32.dp).clip(CircleShape),
                                        contentScale = ContentScale.Crop
                                    )
                                    Column(modifier = Modifier.weight(1f).padding(horizontal = 12.dp)) {
                                        Text(reporter.name, fontSize = 14.sp, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                                        Text(reporter.district ?: "", fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Text(
                                        text = reporter.points.toString(),
                                        fontWeight = FontWeight.ExtraBold,
                                        fontSize = 16.sp,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                }
                            }
                        } else {
                            Box(
                                modifier = Modifier.fillMaxWidth().height(60.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    if (language == Language.TELUGU) "డేటా అందుబాటులో లేదు." else "No data available.",
                                    fontSize = 12.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }

                        Button(
                            onClick = { onNavigate("leaderboard") },
                            modifier = Modifier.fillMaxWidth().height(40.dp),
                            shape = MaterialTheme.shapes.small,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.1f)
                            ),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.2f)),
                            contentPadding = PaddingValues(0.dp)
                        ) {
                            Text(
                                text = if (language == Language.TELUGU) "పూర్తి వివరాలు చూడండి (View All)" else "View All",
                                color = MaterialTheme.colorScheme.primary,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            // మా గురించి మరియు సంప్రదించండి
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.medium,
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.05f))
            ) {
                Column {
                    mainLinks.forEachIndexed { index, (id, label) ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onNavigate(id) }
                                .padding(16.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                val icon = when(id) {
                                    "reporters" -> Icons.Default.People
                                    "about" -> Icons.Default.Info
                                    else -> Icons.Default.Email
                                }
                                Icon(
                                    imageVector = icon,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary.copy(alpha = 0.7f),
                                    modifier = Modifier.size(20.dp)
                                )
                                Spacer(modifier = Modifier.width(12.dp))
                                Text(label, fontFamily = Ramabhadra, fontSize = 18.sp, color = MaterialTheme.colorScheme.onSurface)
                            }
                            Icon(Icons.Default.ChevronRight, contentDescription = null, tint = MaterialTheme.colorScheme.outline)
                        }
                        if (index < mainLinks.size - 1) {
                            Divider(modifier = Modifier.padding(horizontal = 16.dp), color = MaterialTheme.colorScheme.outline.copy(alpha = 0.1f))
                        }
                    }
                }
            }

            // ఇతర పాలసీలు
            SettingsGroup(stringResource(R.string.policies_info)) {
                Column {
                    policyLinks.forEachIndexed { index, (id, label) ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { onNavigate(id) }
                                .padding(vertical = 16.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(label, fontFamily = Mallanna, fontSize = 16.sp, color = MaterialTheme.colorScheme.onSurface)
                            Icon(Icons.Default.ChevronRight, contentDescription = null, tint = MaterialTheme.colorScheme.outline)
                        }
                        if (index < policyLinks.size - 1) {
                            Divider(color = MaterialTheme.colorScheme.outline.copy(alpha = 0.2f))
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // లాగ్ అవుట్ మరియు ఖాతా తొలగింపు
            if (!isGuest) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = { handleLogout() },
                        modifier = Modifier.fillMaxWidth().height(56.dp),
                        shape = MaterialTheme.shapes.medium,
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.errorContainer)
                    ) {
                        Text(stringResource(R.string.logout), color = MaterialTheme.colorScheme.onErrorContainer, fontWeight = FontWeight.Bold)
                    }

                    TextButton(
                        onClick = { handleDelete() },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(stringResource(R.string.delete_account), color = MaterialTheme.colorScheme.outline, fontSize = 12.sp)
                    }
                }
            }

            Spacer(modifier = Modifier.height(20.dp))

            // యాప్ వెర్షన్ వివరాలు (App Version Info)
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = "Alfa News v${com.alfanews.telugu.BuildConfig.VERSION_NAME} (${com.alfanews.telugu.BuildConfig.VERSION_CODE})",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f),
                    fontFamily = Poppins
                )
            }
            
            Spacer(modifier = Modifier.height(32.dp))
        }
    }
}

/** సెట్టింగ్స్ సమూహాన్ని ప్రదర్శించే కాంపోజబుల్. */
@Composable
fun SettingsGroup(title: String, content: @Composable ColumnScope.() -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.05f))
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(
                text = title,
                fontSize = 18.sp,
                fontFamily = Ramabhadra,
                color = MaterialTheme.colorScheme.primary.copy(alpha = 0.7f),
                modifier = Modifier.padding(bottom = 12.dp)
            )
            content()
        }
    }
}

/** థీమ్ ఎంపిక బటన్. */
@Composable
fun ThemeOption(
    label: String,
    isSelected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .height(40.dp)
            .clip(MaterialTheme.shapes.small)
            .background(if (isSelected) MaterialTheme.colorScheme.primary else Color.Transparent)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = label,
            fontFamily = Poppins,
            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
            color = if (isSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
            fontSize = 13.sp
        )
    }
}
