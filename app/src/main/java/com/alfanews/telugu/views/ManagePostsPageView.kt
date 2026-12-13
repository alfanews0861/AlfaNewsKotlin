package com.alfanews.telugu.views

import android.widget.Toast
import androidx.compose.animation.core.*
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.res.painterResource
import coil3.compose.AsyncImage
import com.alfanews.telugu.R
import com.alfanews.telugu.models.NewsPost
import com.alfanews.telugu.models.User
import com.alfanews.telugu.models.UserRole
import com.alfanews.telugu.models.mapMapToNewsPost
import com.alfanews.telugu.services.FirebaseFunctionsService
import com.alfanews.telugu.services.FirebaseService
import com.alfanews.telugu.utils.DateTimeUtils
import com.alfanews.telugu.utils.ManageNewsHelper
import com.alfanews.telugu.utils.ManagePostStatus
import com.google.firebase.firestore.Query
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ManagePostsPageView(
    onEditPost: (NewsPost) -> Unit,
    onViewPost: (NewsPost) -> Unit = {},
    currentUser: User? = null,
    showTitle: Boolean = true,
    newlyCreatedPostId: String? = null,
    onPostConsumed: () -> Unit = {}
) {
    var posts by remember { mutableStateOf<List<NewsPost>>(emptyList()) }
    var loading by remember { mutableStateOf(true) }
    var refreshTrigger by remember { mutableStateOf(0) }
    var isBroadcasting by remember { mutableStateOf<String?>(null) }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val lifecycleOwner = LocalLifecycleOwner.current

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                loading = true
                refreshTrigger++
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    var showDeleteDialog by remember { mutableStateOf<String?>(null) }
    var showBroadcastDialog by remember { mutableStateOf<NewsPost?>(null) }

    val prefs = remember { com.alfanews.telugu.utils.PreferenceManager(context) }
    val authUid = remember { FirebaseService.auth.currentUser?.uid.orEmpty() }
    val userId = currentUser?.id.orEmpty()
    val prefUserId = remember { prefs.userId.orEmpty() }

    // 🛡️ ZERO ID MISMATCH: Prioritize authUid as primary ID (since Cloud Functions writes authUid to originalReporterId)
    // and collect all valid candidate IDs so queries never fail due to document key differences
    val candidateIds = remember(authUid, userId, prefUserId) {
        listOfNotNull(
            authUid.takeIf { it.isNotBlank() },
            userId.takeIf { it.isNotBlank() },
            prefUserId.takeIf { it.isNotBlank() }
        ).distinct()
    }
    val primaryReporterId = authUid.ifBlank { userId }.ifBlank { prefUserId }
    val resolvedRole = currentUser?.role ?: UserRole.fromStringSafe(prefs.userRole) ?: UserRole.REPORTER
    val allowedCollections = remember(currentUser, resolvedRole) {
        if (resolvedRole == UserRole.REGIONAL_INCHARGE) {
            com.alfanews.telugu.utils.EditionRegistry.getAllowedCollectionsForManager(currentUser)
        } else {
            com.alfanews.telugu.utils.EditionRegistry.ALL_COLLECTIONS
        }
    }
    val isAdminOrDesk = resolvedRole == UserRole.ADMIN ||
        resolvedRole == UserRole.EDITOR ||
        resolvedRole == UserRole.NEWS_DESK ||
        (resolvedRole == UserRole.REGIONAL_INCHARGE && allowedCollections.size > 1)
    val defaultCollection = remember(currentUser?.assignedState, currentUser?.assignedDistricts, currentUser?.state, currentUser?.district, allowedCollections) {
        if (allowedCollections.size == 1) {
            allowedCollections.first()
        } else {
            val st = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(
                currentUser?.assignedState?.takeIf { it.isNotBlank() && !it.equals("ALL", ignoreCase = true) } ?: currentUser?.state,
                currentUser?.district
            ) ?: prefs.getEffectiveStateCode()
            com.alfanews.telugu.utils.EditionRegistry.getCollectionForEdition(st, null)
        }
    }
    var selectedCollection by remember(defaultCollection) { mutableStateOf(defaultCollection) }

    // ⚡ INSTANT NEW POST DISPLAY: Fetch the just-published post directly by ID in < 100ms
    LaunchedEffect(newlyCreatedPostId, selectedCollection) {
        if (!newlyCreatedPostId.isNullOrBlank()) {
            try {
                val cols = (listOf(selectedCollection, "news") + com.alfanews.telugu.utils.EditionRegistry.ALL_COLLECTIONS).distinct()
                for (col in cols) {
                    val doc = FirebaseService.db.collection(col).document(newlyCreatedPostId).get().await()
                    if (doc.exists()) {
                        selectedCollection = col
                        val p = mapMapToNewsPost(doc.id, doc.data ?: emptyMap(), prefs.language)
                        posts = (listOf(p) + posts).distinctBy { it.id }.take(5)
                        loading = false
                        break
                    }
                }
            } catch (_: Exception) {}
            onPostConsumed()
        }
    }

    // ⚡ SERVER FAST PATH (< 300ms direct query): Top 5 fresh reporter news on screen instantly (NO CACHE - Live Server)
    LaunchedEffect(currentUser, primaryReporterId, refreshTrigger, selectedCollection) {
        val role = resolvedRole
        try {
            val baseQuery = FirebaseService.db.collection(selectedCollection)
            val targetQuery = when {
                role == UserRole.REGIONAL_INCHARGE && currentUser?.assignedDistricts?.isNotEmpty() == true && currentUser.assignedDistricts.size <= 30 && currentUser.assignedState.isNullOrBlank() -> {
                    baseQuery.whereEqualTo("isReporter", true)
                        .whereIn("district", currentUser.assignedDistricts)
                        .orderBy("timestamp", Query.Direction.DESCENDING)
                }
                role == UserRole.REGIONAL_INCHARGE -> {
                    baseQuery.whereEqualTo("isReporter", true)
                        .orderBy("timestamp", Query.Direction.DESCENDING)
                }
                role == UserRole.ADMIN || role == UserRole.EDITOR || role == UserRole.NEWS_DESK -> {
                    baseQuery.whereEqualTo("isReporter", true)
                        .orderBy("timestamp", Query.Direction.DESCENDING)
                }
                candidateIds.size == 1 -> {
                    baseQuery.whereEqualTo("originalReporterId", candidateIds.first())
                        .orderBy("timestamp", Query.Direction.DESCENDING)
                }
                candidateIds.size > 1 -> {
                    baseQuery.whereIn("originalReporterId", candidateIds)
                        .orderBy("timestamp", Query.Direction.DESCENDING)
                }
                else -> null
            }

            if (targetQuery == null) {
                posts = emptyList()
                loading = false
                return@LaunchedEffect
            }

            val snap = withTimeoutOrNull(2500L) {
                val fetchLimit = if (role == UserRole.REGIONAL_INCHARGE && (!currentUser?.assignedState.isNullOrBlank() || (currentUser?.assignedDistricts?.size ?: 0) > 30)) 25L else 5L
                targetQuery.limit(fetchLimit).get().await()
            }

            if (snap != null && !snap.isEmpty) {
                val loaded = snap.documents.mapNotNull { doc ->
                    val data = doc.data ?: return@mapNotNull null
                    val post = mapMapToNewsPost(doc.id, data)
                    if (role == UserRole.REGIONAL_INCHARGE && !com.alfanews.telugu.utils.EditionRegistry.matchesAssignedScope(post.stateCode ?: post.state, post.district, currentUser)) {
                        return@mapNotNull null
                    }
                    post
                }.take(5)

                if (loaded.isNotEmpty()) {
                    posts = loaded
                }
            }
        } catch (_: Exception) {
        } finally {
            loading = false
        }
    }

    // ✅ REAL-TIME LISTENER: 5 తాజా వార్తలను లైవ్‌గా సింక్ చేయడం (Limit: 5)
    DisposableEffect(currentUser, primaryReporterId, refreshTrigger, selectedCollection) {
        val role = resolvedRole
        val baseQuery = FirebaseService.db.collection(selectedCollection)
        val liveQuery = when {
            role == UserRole.REGIONAL_INCHARGE && currentUser?.assignedDistricts?.isNotEmpty() == true && currentUser.assignedDistricts.size <= 30 && currentUser.assignedState.isNullOrBlank() -> {
                baseQuery.whereEqualTo("isReporter", true)
                    .whereIn("district", currentUser.assignedDistricts)
                    .orderBy("timestamp", Query.Direction.DESCENDING)
            }
            role == UserRole.REGIONAL_INCHARGE -> {
                baseQuery.whereEqualTo("isReporter", true)
                    .orderBy("timestamp", Query.Direction.DESCENDING)
            }
            role == UserRole.ADMIN || role == UserRole.EDITOR || role == UserRole.NEWS_DESK -> {
                baseQuery.whereEqualTo("isReporter", true)
                    .orderBy("timestamp", Query.Direction.DESCENDING)
            }
            candidateIds.size == 1 -> {
                baseQuery.whereEqualTo("originalReporterId", candidateIds.first())
                    .orderBy("timestamp", Query.Direction.DESCENDING)
            }
            candidateIds.size > 1 -> {
                baseQuery.whereIn("originalReporterId", candidateIds)
                    .orderBy("timestamp", Query.Direction.DESCENDING)
            }
            else -> null
        }

        if (liveQuery == null) {
            posts = emptyList()
            loading = false
            return@DisposableEffect onDispose {}
        }

        val liveLimit = if (role == UserRole.REGIONAL_INCHARGE && (!currentUser?.assignedState.isNullOrBlank() || (currentUser?.assignedDistricts?.size ?: 0) > 30)) 25L else 5L
        val listener = liveQuery.limit(liveLimit).addSnapshotListener { snapshot, error ->
            loading = false
            if (snapshot != null && !snapshot.isEmpty) {
                val directLoaded = snapshot.documents.mapNotNull { doc ->
                    val data = doc.data ?: return@mapNotNull null
                    val post = mapMapToNewsPost(doc.id, data)
                    if (role == UserRole.REGIONAL_INCHARGE && !com.alfanews.telugu.utils.EditionRegistry.matchesAssignedScope(post.stateCode ?: post.state, post.district, currentUser)) {
                        return@mapNotNull null
                    }
                    post
                }.take(5)

                if (directLoaded.isNotEmpty()) {
                    posts = directLoaded
                }
            }
        }

        onDispose {
            listener.remove()
        }
    }

    fun confirmDelete(postId: String) {
        scope.launch {
            try {
                FirebaseService.db.collection(selectedCollection)
                    .document(postId)
                    .delete()
                    .await()
                posts = posts.filter { it.id != postId }
                Toast.makeText(context, "వార్త తొలగించబడింది", Toast.LENGTH_SHORT).show()
            } catch (e: Exception) {
                Toast.makeText(context, "తొలగించడం విఫలమైంది: ${e.message}", Toast.LENGTH_SHORT).show()
            } finally {
                showDeleteDialog = null
            }
        }
    }

    fun sendBroadcast(post: NewsPost, channelId: String) {
        scope.launch {
            isBroadcasting = post.id
            try {
                val isSilent = channelId != "breaking_news"
                val postLang = post.language?.let { com.alfanews.telugu.models.Language.fromCode(it) } ?: prefs.language
                val postState = com.alfanews.telugu.utils.EditionRegistry.resolveStateCode(post.stateCode ?: post.state, post.district)
                val localizedHeadline = post.headline.getForLanguage(postLang).ifBlank { post.headline.telugu }
                val title = if (isSilent) localizedHeadline else "🔴 బ్రేకింగ్ న్యూస్"
                val targetTopic = if (postState != null && postState != com.alfanews.telugu.utils.StateCode.AP && postState != com.alfanews.telugu.utils.StateCode.TS) {
                    val primaryLang = com.alfanews.telugu.utils.EditionRegistry.EDITIONS[postState]?.primaryLanguage ?: postLang
                    com.alfanews.telugu.utils.EditionRegistry.getEditionTopic(postState, primaryLang)
                } else {
                    "all_users"
                }

                val result = FirebaseFunctionsService.triggerPushBroadcast(
                    title = title,
                    body = localizedHeadline,
                    actionUrl = "#/s/${post.id}",
                    topic = targetTopic,
                    silent = isSilent,
                    channelId = channelId
                )

                if (result.isSuccess) {
                    Toast.makeText(context, "పుష్ నోటిఫికేషన్ పంపబడింది!", Toast.LENGTH_SHORT).show()
                } else {
                    Toast.makeText(context, "విఫలమైంది: ${result.exceptionOrNull()?.message}", Toast.LENGTH_SHORT).show()
                }
            } catch (e: Exception) {
                Toast.makeText(context, "విఫలమైంది: ${e.message}", Toast.LENGTH_SHORT).show()
            } finally {
                isBroadcasting = null
                showBroadcastDialog = null
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 16.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .width(6.dp)
                        .height(28.dp)
                        .background(MaterialTheme.colorScheme.primary, RoundedCornerShape(3.dp))
                )
                Text(
                    text = "వార్తల నిర్వహణ",
                    style = MaterialTheme.typography.headlineMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = MaterialTheme.colorScheme.onBackground
                )
            }

            IconButton(onClick = { 
                loading = true
                refreshTrigger++ 
            }) {
                Icon(
                    imageVector = Icons.Default.Refresh,
                    contentDescription = "Refresh",
                    tint = MaterialTheme.colorScheme.primary
                )
            }
        }

        if (isAdminOrDesk) {
            val collectionOptions = listOf(
                "news" to "AP/TS (TE)",
                "news_hi" to "Hindi (HI)",
                "news_ta" to "TN/PY (TA)",
                "news_kn" to "KA (KN)",
                "news_ml" to "KL/LD (ML)",
                "news_mr" to "MH (MR)",
                "news_gu" to "GJ/DN (GU)",
                "news_pa" to "PB (PA)",
                "news_bn" to "WB/TR (BN)",
                "news_or" to "OD (OR)",
                "news_as" to "AS (AS)",
                "news_ur" to "JK (UR)",
                "news_en" to "Pan-India (EN)"
            )
            androidx.compose.foundation.lazy.LazyRow(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(collectionOptions.filter { (colKey, _) -> allowedCollections.contains(colKey) }) { (colKey, label) ->
                    FilterChip(
                        selected = selectedCollection == colKey,
                        onClick = {
                            if (selectedCollection != colKey) {
                                selectedCollection = colKey
                                posts = emptyList()
                                loading = true
                            }
                        },
                        label = { Text(label, fontSize = 12.sp) }
                    )
                }
            }
        }

        PullToRefreshBox(
            isRefreshing = loading && posts.isNotEmpty(),
            onRefresh = {
                loading = true
                refreshTrigger++
            },
            modifier = Modifier.fillMaxSize()
        ) {
            if (loading && posts.isEmpty()) {
                ManagePostsSkeleton()
            } else if (posts.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 100.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text(
                            text = "మీరు పోస్ట్ చేసిన వార్తలు ఏవీ లేవు.",
                            style = MaterialTheme.typography.bodyLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        OutlinedButton(onClick = { 
                            loading = true
                            refreshTrigger++ 
                        }) {
                            Icon(
                                imageVector = Icons.Default.Refresh,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text("మళ్లీ ప్రయత్నించండి")
                        }
                    }
                }
            } else {
                LazyColumn(
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    contentPadding = PaddingValues(bottom = 80.dp)
                ) {
                    items(posts, key = { postItem: NewsPost -> postItem.id }) { post ->
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    if (post.approved) {
                                        onViewPost(post)
                                    } else {
                                        Toast.makeText(context, "మీ వార్త పరిశీలనలో ఉంది...", Toast.LENGTH_SHORT).show()
                                    }
                                },
                            shape = RoundedCornerShape(12.dp),
                            colors = CardDefaults.cardColors(
                                containerColor = MaterialTheme.colorScheme.surface,
                                contentColor = MaterialTheme.colorScheme.onSurface
                            ),
                            border = androidx.compose.foundation.BorderStroke(
                                1.dp, 
                                MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)
                            )
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(14.dp)
                            ) {
                                // Top Row: Image and Headline
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                                    verticalAlignment = Alignment.Top
                                ) {
                                    AsyncImage(
                                        model = getOptimizedImageUrl(post.mediaUrl),
                                        fallback = painterResource(id = R.drawable.fallback_news_image),
                                        error = painterResource(id = R.drawable.fallback_news_image),
                                        contentDescription = null,
                                        modifier = Modifier
                                            .size(90.dp)
                                            .clip(RoundedCornerShape(8.dp)),
                                        contentScale = ContentScale.Crop,
                                        alignment = Alignment.TopCenter
                                    )

                                    Text(
                                        text = post.headline.telugu,
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 3,
                                        modifier = Modifier.weight(1f),
                                        lineHeight = 22.sp
                                    )
                                }

                                Spacer(modifier = Modifier.height(14.dp))
                                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))
                                Spacer(modifier = Modifier.height(10.dp))

                                // Bottom Row: Meta and Actions
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        val timeString = DateTimeUtils.formatTimestamp(post.timestamp, "dd MMM, hh:mm a")
                                        Text(
                                            text = "${post.categories.firstOrNull() ?: "వార్తలు"} • ${post.reporter.name.ifBlank { "మీరు" }} • $timeString",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        
                                        Spacer(modifier = Modifier.height(6.dp))

                                        // Status Badge
                                        val status = ManageNewsHelper.resolveStatus(post)
                                        val (statusLabel, statusColor) = when (status) {
                                            ManagePostStatus.LIVE -> "LIVE" to Color(0xFF4CAF50)
                                            ManagePostStatus.PENDING -> "పరిశీలనలో ఉంది..." to Color(0xFFFF9800)
                                            ManagePostStatus.PROCESSING -> "సిద్ధమవుతోంది..." to Color(0xFF2196F3)
                                            ManagePostStatus.REJECTED -> "తిరస్కరించబడింది" to Color(0xFFE91E63)
                                            ManagePostStatus.FAILED -> "విఫలమైంది" to Color(0xFFF44336)
                                        }

                                        Surface(
                                            color = statusColor.copy(alpha = 0.15f),
                                            shape = RoundedCornerShape(6.dp)
                                        ) {
                                            Text(
                                                text = statusLabel,
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = statusColor,
                                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                                            )
                                        }
                                    }

                                    // Action Buttons
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        if (currentUser?.role == UserRole.ADMIN) {
                                            IconButton(
                                                onClick = { showBroadcastDialog = post },
                                                enabled = isBroadcasting != post.id
                                            ) {
                                                if (isBroadcasting == post.id) {
                                                    CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                                                } else {
                                                    Icon(
                                                        Icons.Default.Notifications,
                                                        contentDescription = "Broadcast",
                                                        tint = MaterialTheme.colorScheme.primary
                                                    )
                                                }
                                            }
                                        }

                                        IconButton(
                                            onClick = { onEditPost(post) },
                                            modifier = Modifier.background(MaterialTheme.colorScheme.surface, CircleShape).size(36.dp)
                                        ) {
                                            Icon(
                                                Icons.Default.Edit,
                                                contentDescription = "Edit",
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }

                                        IconButton(
                                            onClick = { showDeleteDialog = post.id },
                                            modifier = Modifier.background(MaterialTheme.colorScheme.surface, CircleShape).size(36.dp)
                                        ) {
                                            Icon(
                                                Icons.Default.Delete,
                                                contentDescription = "Delete",
                                                tint = MaterialTheme.colorScheme.error,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Dialogs
        showDeleteDialog?.let { postId ->
            AlertDialog(
                onDismissRequest = { showDeleteDialog = null },
                title = { Text("వార్తను తొలగించండి") },
                text = { Text("ఈ వార్తను శాశ్వతంగా తొలగించాలా?") },
                confirmButton = {
                    Button(
                        onClick = { confirmDelete(postId) },
                        colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                    ) {
                        Text("తొలగించు")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showDeleteDialog = null }) {
                        Text("రద్దు")
                    }
                }
            )
        }

        showBroadcastDialog?.let { post ->
            var channelExpanded by remember { mutableStateOf(false) }
            val channels = mapOf(
                "general_news" to "General News",
                "breaking_news" to "Breaking News",
                "local_news" to "Local News"
            )
            var selectedChannelId by remember { mutableStateOf("general_news") }

            AlertDialog(
                onDismissRequest = { showBroadcastDialog = null },
                title = { Text("Send Push Notification") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        Text("Channel for: \"${post.headline.telugu}\"")

                        ExposedDropdownMenuBox(
                            expanded = channelExpanded,
                            onExpandedChange = { channelExpanded = !channelExpanded },
                        ) {
                            OutlinedTextField(
                                value = channels[selectedChannelId] ?: "",
                                onValueChange = {},
                                readOnly = true,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .menuAnchor(),
                                label = { Text("Channel") },
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = channelExpanded) }
                            )
                            ExposedDropdownMenu(
                                expanded = channelExpanded,
                                onDismissRequest = { channelExpanded = false }
                            ) {
                                channels.forEach { (id, name) ->
                                    DropdownMenuItem(
                                        text = { Text(name) },
                                        onClick = {
                                            selectedChannelId = id
                                            channelExpanded = false
                                        }
                                    )
                                }
                            }
                        }
                    }
                },
                confirmButton = {
                    Button(onClick = { sendBroadcast(post, selectedChannelId) }) {
                        Text("Send")
                    }
                },
                dismissButton = {
                    TextButton(onClick = { showBroadcastDialog = null }) {
                        Text("Cancel")
                    }
                }
            )
        }
    }
}

@Composable
fun ManagePostsSkeleton() {
    val infiniteTransition = rememberInfiniteTransition(label = "manage_skeleton_shimmer")
    val alpha by infiniteTransition.animateFloat(
        initialValue = 0.25f,
        targetValue = 0.65f,
        animationSpec = infiniteRepeatable(
            animation = tween(700, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "alpha"
    )
    val shimmerColor = MaterialTheme.colorScheme.onSurface.copy(alpha = alpha * 0.12f)

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        repeat(5) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
                colors = CardDefaults.cardColors(
                    containerColor = MaterialTheme.colorScheme.surface,
                    contentColor = MaterialTheme.colorScheme.onSurface
                ),
                border = androidx.compose.foundation.BorderStroke(
                    1.dp,
                    MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)
                )
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(14.dp),
                        verticalAlignment = Alignment.Top
                    ) {
                        Box(
                            modifier = Modifier
                                .size(90.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(shimmerColor)
                        )
                        Column(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(0.95f)
                                    .height(18.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(shimmerColor)
                            )
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(0.80f)
                                    .height(18.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(shimmerColor)
                            )
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(0.50f)
                                    .height(14.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(shimmerColor)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.3f))
                    Spacer(modifier = Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .size(width = 70.dp, height = 24.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(shimmerColor)
                        )
                        Box(
                            modifier = Modifier
                                .size(width = 60.dp, height = 16.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(shimmerColor)
                        )
                    }
                }
            }
        }
    }
}
