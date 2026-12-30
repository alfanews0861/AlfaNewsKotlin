package com.alfanews.telugu.views

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.PointF
import android.graphics.Rect
import android.media.FaceDetector
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.PixelCopy
import android.view.View
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.core.*
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Comment
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.text.PlatformTextStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.FileProvider
import coil3.compose.AsyncImage
import coil3.SingletonImageLoader
import coil3.request.CachePolicy
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.request.crossfade
import coil3.toBitmap
import com.alfanews.telugu.R
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.models.MediaType
import com.alfanews.telugu.models.NewsPost
import com.alfanews.telugu.models.User
import com.alfanews.telugu.models.UserRole
import com.alfanews.telugu.services.AnalyticsService
import com.alfanews.telugu.services.FirebaseService
import com.alfanews.telugu.services.AdMobService
import com.google.android.gms.ads.nativead.NativeAd
import com.alfanews.telugu.ui.theme.Mallanna
import com.alfanews.telugu.ui.theme.Poppins
import com.alfanews.telugu.ui.theme.Ramabhadra
import com.alfanews.telugu.ui.theme.getBodyFontFamily
import com.alfanews.telugu.ui.theme.getHeadlineFontFamily
import com.alfanews.telugu.utils.EditionRegistry
import com.google.firebase.firestore.FieldValue
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.YouTubePlayer
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.listeners.AbstractYouTubePlayerListener
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.options.IFramePlayerOptions
import com.pierfrancescosoffritti.androidyoutubeplayer.core.player.views.YouTubePlayerView
import com.alfanews.telugu.utils.DateTimeUtils
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.models.SurveyQuestion
import com.alfanews.telugu.models.SurveyOption
import com.alfanews.telugu.services.MyFirebaseMessagingService
import kotlinx.coroutines.tasks.await
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.*
import kotlin.coroutines.resume
import kotlin.coroutines.suspendCoroutine
import kotlinx.coroutines.*

@Composable
fun NewsCardView(
    post: NewsPost,
    language: Language,
    currentUser: User?,
    modifier: Modifier = Modifier,
    onProfileClick: () -> Unit = {},
    onReporterClick: (String) -> Unit = {},
    onDistrictClick: () -> Unit = {},
    district: String? = null,
    showDistrictSelector: Boolean = false,
    showTopHeader: Boolean = true,
    autoShare: Boolean = false,
    onAutoShareDone: () -> Unit = {},
    onEditClick: (NewsPost) -> Unit = {},
    isActive: Boolean = false
) {
    // Note: autoShare / onAutoShareDone kept in signature with defaults for backwards compatibility
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val view = LocalView.current
    val uriHandler = LocalUriHandler.current

    var isLiked by remember(post.id) { mutableStateOf(false) }
    var showComments by remember(post.id) { mutableStateOf(false) }
    var showReportDialog by remember(post.id) { mutableStateOf(false) }
    var showFullStorySheet by remember(post.id) { mutableStateOf(false) }
    var fullscreenImageUrl by remember(post.id) { mutableStateOf<String?>(null) }
    
    // 🚀 key(post.id) ensures scroll state properly resets for each different post
    val scrollState = key(post.id) { rememberScrollState() }
    var hasReadFinished by remember(post.id) { mutableStateOf(false) }
    var startTime by remember(post.id) { mutableStateOf<Long?>(null) }

    val postCollection = remember(post.id, post.stateCode, post.state, post.district, post.language) {
        EditionRegistry.getCollectionForPost(post)
    }

    val headlineText = post.headline.getForLanguage(language)
    val contentText = post.content.getForLanguage(language)

    val isEnglish = language == Language.ENGLISH
    val headlineSize = if (isEnglish) 19.sp else 22.sp
    val headlineLineHeight = if (isEnglish) 27.sp else 30.sp
    val contentSize = if (isEnglish) 16.sp else 19.sp
    val contentLineHeight = if (isEnglish) 23.sp else 26.sp

    val headlineFontFamily = remember(language) {
        getHeadlineFontFamily(language)
    }

    // Strict Zero-Bold Policy across all scripts (Ek Type rounded headline fonts are natively weighted)
    val headlineFontWeight = FontWeight.Normal

    val contentFontFamily = remember(language) {
        getBodyFontFamily(language)
    }

    val contentParagraphs = remember(contentText) {
        contentText.split(Regex("(?:\r?\n\\s*)+"))
            .map { it.trim() }
            .filter { it.isNotEmpty() }
    }

    val hasSubstantialFullStory = remember(language, post.fullStory, post.content) {
        val storyText = post.fullStory.getForLanguage(language)
        val shortText = post.content.getForLanguage(language)
        if (storyText.isBlank()) {
            false
        } else {
            val storyWords = storyText.trim().split(Regex("\\s+")).filter { it.isNotBlank() }.size
            val shortWords = shortText.trim().split(Regex("\\s+")).filter { it.isNotBlank() }.size
            val isDiff = storyText.replace(Regex("\\s+"), " ").trim() != shortText.replace(Regex("\\s+"), " ").trim()
            val hasLengthDelta = storyText.length >= (shortText.length + 100)
            val hasWordDelta = storyWords >= (shortWords + 30)

            // 🌟 "పూర్తి వార్త చదవండి" బటన్: కనీసం 90+ పదాలుండి, షార్ట్ న్యూస్ కంటే స్పష్టమైన వ్యత్యాసం ఉన్నప్పుడు మాత్రమే యాక్టివేట్ అవుతుంది.
            storyWords >= 90 && isDiff && hasLengthDelta && hasWordDelta
        }
    }

    var isSharing by remember { mutableStateOf(false) }

    val formattedTimestamp = remember(post.timestamp) { 
        DateTimeUtils.formatTimestamp(post.timestamp, "dd-MM-yy, hh:mm a", Locale.forLanguageTag("en-IN")) 
    }

    val initialLikeCount = remember(post.id) {
        if (post.likes == 0) (40..180).random() else post.likes
    }
    val initialShareCount = remember(post.id) {
        if (post.shares == 0) (10..45).random() else post.shares
    }

    var likeCount by remember { mutableIntStateOf(initialLikeCount) }
    var shareCount by remember { mutableIntStateOf(initialShareCount) }
    var commentCount by remember { mutableIntStateOf(post.comments) }

    LaunchedEffect(isActive) {
        if (isActive) {
            startTime = System.currentTimeMillis()
            // 🚀 Pre-warm news card image on Google Edge CDN only if user lingers >= 1.8s (cancelled on fast swipe)
            val prewarmCol = EditionRegistry.getCollectionForPost(post)
            val prewarmSuffix = if (prewarmCol != "news") "?col=$prewarmCol&v=2" else "?v=2"
            kotlinx.coroutines.delay(1800L)
            kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                try {
                    val conn = (java.net.URL("https://alfanews.app/news-card/${post.id}.jpg$prewarmSuffix").openConnection() as java.net.HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 3000
                        readTimeout = 3000
                        instanceFollowRedirects = true
                    }
                    conn.responseCode
                    conn.disconnect()
                } catch (_: Exception) {}
            }
        } else if (startTime != null) {
            val start = startTime ?: return@LaunchedEffect
            val duration = (System.currentTimeMillis() - start) / 1000.0
            startTime = null
            if (duration < 2) {
                AnalyticsService.logNegativeSignal(post)
            } else if (duration > 4) {
                AnalyticsService.logPostEngagement(post)
                AnalyticsService.logNewsRead(post, duration, "card_view")

                // ✅ PERSONALIZATION: User 4+ seconds చదివిన వార్త category track చేయాలి
                val newsCategory = post.categories.firstOrNull { it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" }
                    ?: post.category?.takeIf { it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" }
                if (newsCategory != null) {
                    try {
                        val prefs = PreferenceManager.getInstance(context)
                        prefs.trackCategoryRead(newsCategory)

                        // ప్రతి 5 reads కి topic subscriptions update చేస్తాం
                        val totalReads = prefs.getCategoryReadCounts().values.sum()
                        if (totalReads % 5 == 0) {
                            MyFirebaseMessagingService.updateCategorySubscriptions(prefs)
                        }

                        // 🔥 DAILY READING STREAK TRACKER
                        val streakInfo = prefs.recordDailyReading()
                        if (streakInfo.isNewDay && streakInfo.isMilestone && streakInfo.milestoneText != null) {
                            Toast.makeText(context, streakInfo.milestoneText, Toast.LENGTH_SHORT).show()
                        }
                    } catch (e: Exception) {
                        Log.e("NewsCardView", "Category tracking failed", e)
                    }
                }

                // 📍 MANDAL ENGAGEMENT TRACKING
                try {
                    val prefs = PreferenceManager.getInstance(context)
                    val effectiveDist = district ?: post.district ?: prefs.getEffectiveDistrict()
                    if (!effectiveDist.isNullOrBlank() && effectiveDist != "General" && effectiveDist != "State") {
                        val mandal = com.alfanews.telugu.utils.LocationHierarchyManager.extractMandalFromPost(post, effectiveDist)
                        if (!mandal.isNullOrBlank()) {
                            prefs.trackMandalRead(mandal, effectiveDist, 1)
                        }
                    }
                } catch (e: Exception) {
                    Log.e("NewsCardView", "Mandal tracking failed", e)
                }
            }
        }
    }

    LaunchedEffect(scrollState) {
        snapshotFlow { scrollState.value }
            .collect { value ->
                if (!hasReadFinished && scrollState.maxValue > 0 && value >= scrollState.maxValue - 50) {
                    hasReadFinished = true
                    AnalyticsService.logNewsFullRead(post)
                }
            }
    }

    DisposableEffect(post.id) {
        onDispose {
            startTime?.let { start ->
                val duration = (System.currentTimeMillis() - start) / 1000.0
                startTime = null
                if (duration > 4) {
                    AnalyticsService.logPostEngagement(post)
                    AnalyticsService.logNewsRead(post, duration, "card_view")
                }
            }
        }
    }
    
    val isSpecialCard = post.type == "greeting" || post.type == "quote"
    val isCartoonCard = post.type == "cartoon"
    val isSurveyCard = post.type == "survey"

    Box(
        modifier = modifier.fillMaxSize()
    ) {
        if (isSurveyCard) {
            SurveyCardContent(
                post = post,
                currentUser = currentUser,
                language = language,
                onProfileClick = onProfileClick,
                isSharing = isSharing,
                setSharing = { isSharing = it },
                shareCount = shareCount,
                setShareCount = { shareCount = it },
                view = view,
                isActive = isActive
            )
        } else if (isSpecialCard || isCartoonCard) {
            Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
                val mediaList = remember(post) {
                    if (post.mediaUrls.isNotEmpty()) post.mediaUrls else if (post.mediaUrl.isNotEmpty()) listOf(post.mediaUrl) else emptyList<String>()
                }
                val mediaTypes = remember(post) {
                    if (post.mediaTypes.isNotEmpty()) post.mediaTypes else listOf(post.mediaType)
                }

                if (post.youtubeUrl != null && post.youtubeUrl.isNotEmpty()) {
                    YouTubePlayerComponent(youtubeUrl = post.youtubeUrl, isActive = isActive)
                } else if (mediaList.isNotEmpty()) {
                    val pagerState = rememberPagerState(pageCount = { mediaList.size })
                    Box(modifier = Modifier.fillMaxSize()) {
                        HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { page ->
                            val url = mediaList[page]
                            val type = mediaTypes.getOrNull(page) ?: MediaType.IMAGE
                            if (type == MediaType.VIDEO) {
                                VideoPlayerView(
                                    videoUrl = url,
                                    autoPlay = isActive && pagerState.currentPage == page
                                )
                            } else {
                                SmartNewsImage(
                                    url = url,
                                    headlineText = headlineText,
                                    modifier = Modifier.fillMaxSize(),
                                    onClick = { fullscreenImageUrl = url }
                                )
                            }
                        }
                        if (mediaList.size > 1) {
                            Row(Modifier.height(30.dp).fillMaxWidth().align(Alignment.BottomCenter).background(Color.Black.copy(alpha = 0.3f)), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                                repeat(mediaList.size) { iteration ->
                                    val color = if (pagerState.currentPage == iteration) Color.White else Color.White.copy(alpha = 0.5f)
                                    Box(modifier = Modifier.padding(2.dp).clip(CircleShape).background(color).size(8.dp))
                                }
                            }
                        }
                    }
                } else {
                    Image(
                        painter = painterResource(id = R.drawable.fallback_news_image),
                        contentDescription = headlineText,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Crop
                    )
                }

                if ((isSpecialCard || isCartoonCard) && (post.youtubeUrl == null || post.youtubeUrl.isEmpty())) {
                    Box(modifier = Modifier.fillMaxSize().background(Brush.verticalGradient(colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.7f)), startY = 500f)))
                    Text(
                        text = contentText,
                        color = Color.White,
                        fontSize = if (isCartoonCard) 26.sp else 23.sp,
                        fontFamily = headlineFontFamily,
                        lineHeight = if (isCartoonCard) 36.sp else 33.sp,
                        fontWeight = FontWeight.Normal,
                        textAlign = TextAlign.Center,
                        modifier = Modifier.align(Alignment.BottomCenter).padding(start = 24.dp, end = 80.dp, bottom = 48.dp)
                    )
                }

                Box(modifier = Modifier.fillMaxSize().background(Brush.horizontalGradient(colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.5f)), startX = 0f)))

                Column(modifier = Modifier.align(Alignment.CenterEnd).padding(end = 12.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    ActionButton(
                        icon = Icons.Default.Favorite,
                        count = likeCount.toString(),
                        isHighlighted = isLiked,
                        tint = Color.White,
                        onClick = {
                            if (currentUser == null) {
                                onProfileClick()
                            } else {
                                // Only allow unlike if the user actually liked it this session
                                val wasLiked = isLiked
                                isLiked = !isLiked
                                likeCount = if (isLiked) likeCount + 1 else maxOf(0, likeCount - 1)
                                CoroutineScope(Dispatchers.IO).launch {
                                    try {
                                        if (!wasLiked) {
                                            // Liking: High positive signal (weight = 3)
                                            FirebaseService.db.collection(postCollection).document(post.id).update("likes", FieldValue.increment(1))
                                            AnalyticsService.logNewsLike(post, liked = true)
                                            AnalyticsService.logPostEngagement(post, weight = 3)
                                            val primaryCat = post.categories.firstOrNull { it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" }
                                                ?: post.category?.takeIf { it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" }
                                            if (primaryCat != null) {
                                                try { PreferenceManager.getInstance(context).trackCategoryRead(primaryCat) } catch (e: Exception) { }
                                            }
                                        } else {
                                            // Unliking — only decrement if real likes > 0
                                            FirebaseService.db.collection(postCollection).document(post.id).update("likes", FieldValue.increment(-1))
                                            AnalyticsService.logNewsLike(post, liked = false)
                                        }
                                    } catch (_: Exception) {}
                                }
                            }
                        }
                    )
                    Spacer(modifier = Modifier.height(24.dp))
                    ActionButton(
                        icon = Icons.Default.Share,
                        count = shareCount.toString(),
                        isLoading = isSharing,
                        tint = Color.White,
                        onClick = { 
                            if (!isSharing) {
                                val bounds = Rect()
                                view.getGlobalVisibleRect(bounds)
                                performShare(scope, isSharing, { isSharing = it }, { shareCount++ }, post, context, language, bounds, view, currentUser = currentUser) 
                            }
                        }
                    )
                    Spacer(modifier = Modifier.height(24.dp))
                    ActionButton(icon = Icons.AutoMirrored.Filled.Comment, count = commentCount.toString(), tint = Color.White, onClick = { showComments = true })
                }
            }
        } else {
            Column(modifier = Modifier.fillMaxSize()) {
                Box(modifier = Modifier.fillMaxWidth().weight(0.38f)) {
                    val mediaList = remember(post) { if (post.mediaUrls.isNotEmpty()) post.mediaUrls else if (post.mediaUrl.isNotEmpty()) listOf(post.mediaUrl) else emptyList<String>() }
                    val mediaTypes = remember(post) { if (post.mediaTypes.isNotEmpty()) post.mediaTypes else listOf(post.mediaType) }
                    
                    if (post.youtubeUrl != null && post.youtubeUrl.isNotEmpty()) {
                        YouTubePlayerComponent(youtubeUrl = post.youtubeUrl, isActive = isActive)
                    } else if (mediaList.isNotEmpty()) {
                        val pagerState = rememberPagerState(pageCount = { mediaList.size })
                        Box(modifier = Modifier.fillMaxSize()) {
                            HorizontalPager(state = pagerState, modifier = Modifier.fillMaxSize()) { page ->
                                val url = mediaList[page]
                                val type = mediaTypes.getOrNull(page) ?: MediaType.IMAGE
                                if (type == MediaType.VIDEO) {
                                    VideoPlayerView(videoUrl = url, autoPlay = isActive && pagerState.currentPage == page)
                                } else {
                                    SmartNewsImage(
                                        url = url,
                                        headlineText = headlineText,
                                        modifier = Modifier.fillMaxSize(),
                                        onClick = { fullscreenImageUrl = url }
                                    )
                                }
                            }
                            
                            val citizenLabel = when (language) {
                                Language.TELUGU -> "సిటిజెన్ పోస్ట్"
                                Language.HINDI -> "नागरिक पोस्ट"
                                Language.PUNJABI -> "ਸਿਟੀਜ਼ਨ ਪੋਸਟ"
                                Language.GUJARATI -> "સિટિઝન પોસ્ટ"
                                Language.TAMIL -> "குடிமகன் செய்தி"
                                Language.KANNADA -> "ನಾಗರಿಕ ಸುದ್ದಿ"
                                Language.MALAYALAM -> "പൗരൻ പോസ്റ്റ്"
                                Language.MARATHI -> "नागरिक पोस्ट"
                                Language.BENGALI -> "নাগরিক পোস্ট"
                                Language.ODIA -> "ନାଗରିକ ପୋଷ୍ଟ"
                                Language.ASSAMESE -> "নাগৰিক পোষ্ট"
                                Language.URDU -> "شہری پوسٹ"
                                Language.ENGLISH -> "Citizen Post"
                            }
                            val cardFont = com.alfanews.telugu.ui.theme.getBodyFontFamily(language)
                            if (post.isCitizen || post.reporter.name == "సిటిజెన్ పోస్ట్") {
                                Text(
                                    text = citizenLabel,
                                    color = Color.White,
                                    fontSize = 11.sp,
                                    fontFamily = cardFont,
                                    modifier = Modifier.align(Alignment.BottomStart).padding(10.dp)
                                )
                            } else if (post.reporter.name.isNotEmpty()) {
                                val sourceText = when (language) {
                                    Language.TELUGU -> "మూలం: "
                                    Language.HINDI, Language.MARATHI -> "स्रोत: "
                                    Language.PUNJABI -> "ਸਰੋਤ: "
                                    Language.GUJARATI -> "સ્રોત: "
                                    Language.TAMIL -> "ஆதாரம்: "
                                    Language.KANNADA -> "ಮೂಲ: "
                                    Language.MALAYALAM -> "ഉറവിടം: "
                                    Language.BENGALI -> "সূত্র: "
                                    Language.ODIA -> "ସୂତ୍ର: "
                                    Language.ASSAMESE -> "উৎস: "
                                    Language.URDU -> "ذریعہ: "
                                    Language.ENGLISH -> "Source: "
                                }
                                Text(
                                    text = "$sourceText${post.reporter.name}",
                                    color = Color.White,
                                    fontSize = 11.sp,
                                    fontFamily = cardFont,
                                    modifier = Modifier.align(Alignment.BottomStart).padding(10.dp).clickable {
                                        val url = post.originalUrl
                                        val reporterTarget = post.reporter.id.ifEmpty { post.reporter.name }
                                        if (!url.isNullOrEmpty()) uriHandler.openUri(url) else if (reporterTarget.isNotEmpty()) onReporterClick(reporterTarget)
                                    }
                                )
                            }
                            
                            if (mediaList.size > 1) {
                                Row(Modifier.height(30.dp).fillMaxWidth().align(Alignment.BottomCenter).background(Color.Black.copy(alpha = 0.3f)), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                                    repeat(mediaList.size) { iteration ->
                                        val color = if (pagerState.currentPage == iteration) Color.White else Color.White.copy(alpha = 0.5f)
                                        Box(modifier = Modifier.padding(2.dp).clip(CircleShape).background(color).size(8.dp))
                                    }
                                }
                            }
                        }
                    } else {
                        Image(
                            painter = painterResource(id = R.drawable.fallback_news_image),
                            contentDescription = headlineText,
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    }
                }
                
                Row(modifier = Modifier.fillMaxWidth().weight(0.62f)) {
                    Column(modifier = Modifier.weight(1f).padding(start = 16.dp, end = 0.dp, top = 2.dp, bottom = 12.dp)) {
                        Text(text = headlineText, style = TextStyle(fontSize = headlineSize, lineHeight = headlineLineHeight, fontWeight = headlineFontWeight, fontFamily = headlineFontFamily, platformStyle = PlatformTextStyle(includeFontPadding = false)), color = MaterialTheme.colorScheme.onSurface)
                        Spacer(modifier = Modifier.height(2.dp))
                        DottedLine()
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 1.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                modifier = Modifier.weight(1f, fill = false),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (post.isCitizen || post.reporter.name == "సిటిజెన్ పోస్ట్") {
                                    val rowCitizenLabel = when (language) {
                                        Language.TELUGU -> "సిటిజెన్ పోస్ట్"
                                        Language.HINDI -> "नागरिक पोस्ट"
                                        Language.PUNJABI -> "ਸਿਟੀਜ਼ਨ ਪੋਸਟ"
                                        Language.GUJARATI -> "સિટિઝન પોસ્ટ"
                                        Language.TAMIL -> "குடிமகன் செய்தி"
                                        Language.KANNADA -> "ನಾಗರಿಕ ಸುದ್ದಿ"
                                        Language.MALAYALAM -> "പൗരൻ പോസ്റ്റ്"
                                        Language.MARATHI -> "नागरिक पोस्ट"
                                        Language.BENGALI -> "নাগরিক পোস্ট"
                                        Language.ODIA -> "ନାଗରିକ ପୋଷ୍ଟ"
                                        Language.ASSAMESE -> "নাগৰিক পোষ্ট"
                                        Language.URDU -> "شہری پوسٹ"
                                        Language.ENGLISH -> "Citizen Post"
                                    }
                                    Text(
                                        text = rowCitizenLabel,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        fontFamily = com.alfanews.telugu.ui.theme.getBodyFontFamily(language),
                                        color = MaterialTheme.colorScheme.primary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.weight(1f, fill = false)
                                    )
                                    Text(text = " | ", color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.2f))
                                } else if (post.reporter.name.isNotEmpty()) {
                                    val reporterTarget = post.reporter.id.ifEmpty { post.reporter.name }
                                    val isVerified = com.alfanews.telugu.utils.ReporterVerificationManager.isReporterVerified(post.reporter.id, post.reporter.name)
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.weight(1f, fill = false).clickable { 
                                            if (reporterTarget.isNotEmpty()) onReporterClick(reporterTarget)
                                        }
                                    ) {
                                        Text(
                                            text = post.reporter.name,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            fontFamily = Mallanna,
                                            color = MaterialTheme.colorScheme.primary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        if (isVerified) {
                                            Spacer(Modifier.width(3.dp))
                                            com.alfanews.telugu.utils.VerifiedBadge(size = 13.dp)
                                        }
                                    }
                                    Text(text = " | ", color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.2f))
                                }
                                Icon(Icons.Default.LocationOn, contentDescription = null, modifier = Modifier.size(12.dp), tint = MaterialTheme.colorScheme.primary)
                                Spacer(Modifier.width(2.dp))
                                Text(text = post.location, fontSize = 12.sp, fontFamily = Ramabhadra, color = MaterialTheme.colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                Spacer(Modifier.width(6.dp))
                                Text(text = formattedTimestamp, fontSize = 10.sp, fontFamily = Mallanna, color = MaterialTheme.colorScheme.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }

                            // Report Action Button in Meta
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .clickable { showReportDialog = true }
                                    .padding(horizontal = 4.dp, vertical = 2.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.Flag,
                                    contentDescription = stringResource(R.string.report),
                                    modifier = Modifier.size(11.dp),
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.6f)
                                )
                                Spacer(Modifier.width(2.dp))
                                Text(
                                    text = stringResource(R.string.report),
                                    fontSize = 10.sp,
                                    fontFamily = Mallanna,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.75f)
                                )
                            }
                        }
                        DottedLine()
                        Spacer(modifier = Modifier.height(3.dp))
                        Column(modifier = Modifier.weight(1f).verticalScroll(scrollState)) {
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                contentParagraphs.forEach { paragraph ->
                                    Text(
                                        text = paragraph,
                                        style = TextStyle(
                                            fontSize = contentSize,
                                            lineHeight = contentLineHeight,
                                            fontFamily = contentFontFamily,
                                            platformStyle = PlatformTextStyle(includeFontPadding = false)
                                        ),
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                            }

                            // 🌟 "పూర్తి వార్త" (Full Story) Button - Only shown when story has >= 100 words
                            if (hasSubstantialFullStory) {
                                Spacer(modifier = Modifier.height(10.dp))
                                Surface(
                                    shape = RoundedCornerShape(18.dp),
                                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.09f),
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.38f)),
                                    modifier = Modifier
                                        .clickable { showFullStorySheet = true }
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.MenuBook,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(15.dp)
                                        )
                                        val fullStoryBtnLabel = when (language) {
                                            Language.TELUGU -> "పూర్తి వార్త చదవండి"
                                            Language.HINDI -> "पूरी खबर पढ़ें"
                                            Language.PUNJABI -> "ਪੂਰੀ ਖ਼ਬਰ ਪੜ੍ਹੋ"
                                            Language.GUJARATI -> "પૂરો અહેવાલ વાંચો"
                                            Language.TAMIL -> "முழு செய்தி படிக்க"
                                            Language.KANNADA -> "ಪೂರ್ತಿ ಸುದ್ದಿ ಓದಿ"
                                            Language.MALAYALAM -> "മുഴുവൻ വാർത്ത വായിക്കുക"
                                            Language.MARATHI -> "पूर्ण बातमी वाचा"
                                            Language.BENGALI -> "সম্পূর্ণ খবর পড়ুন"
                                            Language.ODIA -> "ସମ୍ପୂର୍ଣ୍ଣ ଖବର ପଢ଼ନ୍ତୁ"
                                            Language.ASSAMESE -> "সম্পূৰ্ণ বাতৰি পঢ়ক"
                                            Language.URDU -> "پوری خبر پڑھیں"
                                            Language.ENGLISH -> "Read Full Story"
                                        }
                                        Text(
                                            text = fullStoryBtnLabel,
                                            style = TextStyle(
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Bold,
                                                fontFamily = com.alfanews.telugu.ui.theme.getBodyFontFamily(language),
                                                color = MaterialTheme.colorScheme.primary
                                            )
                                        )
                                        Icon(
                                            imageVector = Icons.Default.KeyboardArrowDown,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.primary,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                }
                            }
                            
                            if (post.surveyQuestions.isNotEmpty()) {
                                InlineMicroPoll(
                                    post = post,
                                    currentUser = currentUser,
                                    language = language,
                                    onProfileClick = onProfileClick
                                )
                            }
                            
                            if (post.affiliateUrl != null && post.affiliateUrl.isNotEmpty()) {
                                Spacer(modifier = Modifier.height(16.dp))
                                if (post.type == "affiliate") {
                                    // Style for regular news-like post with link
                                    Text(
                                        text = if (language == Language.TELUGU) "మరిన్ని వివరాలకు ఇక్కడ క్లిక్ చేయండి..." else "Click here for more details...",
                                        color = MaterialTheme.colorScheme.primary,
                                        fontWeight = FontWeight.Bold,
                                        style = TextStyle(fontSize = contentSize),
                                        modifier = Modifier.clickable {
                                            try {
                                                uriHandler.openUri(post.affiliateUrl)
                                                AnalyticsService.logAnalyticsEvent("affiliate_link_click", Bundle().apply { 
                                                    putString("post_id", post.id)
                                                    putString("url", post.affiliateUrl)
                                                })
                                            } catch (e: Exception) {
                                                Toast.makeText(context, "Could not open link", Toast.LENGTH_SHORT).show()
                                            }
                                        }
                                    )
                                } else {
                                    // Shop Now Button (Default for product type if any)
                                    Button(
                                        onClick = { 
                                            try {
                                                uriHandler.openUri(post.affiliateUrl)
                                                AnalyticsService.logAnalyticsEvent("product_click", Bundle().apply { 
                                                    putString("post_id", post.id)
                                                    putString("url", post.affiliateUrl)
                                                })
                                            } catch (e: Exception) {
                                                Toast.makeText(context, "Could not open link", Toast.LENGTH_SHORT).show()
                                            }
                                        },
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp)
                                            .shadow(4.dp, RoundedCornerShape(8.dp)),
                                        shape = RoundedCornerShape(8.dp),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = Color(0xFFFF9900), // Amazon Orange-ish
                                            contentColor = Color.White
                                        )
                                    ) {
                                        Icon(Icons.Default.Favorite, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(8.dp))
                                        Text(
                                            text = if (language == Language.TELUGU) "వస్తువును చూడండి (Shop Now)" else "View Product (Shop Now)",
                                            style = MaterialTheme.typography.labelLarge,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                            
                            Spacer(modifier = Modifier.height(40.dp))
                        }
                    }

                    Column(modifier = Modifier.width(64.dp).fillMaxHeight().padding(bottom = 40.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                        ActionButton(
                            icon = Icons.Default.Favorite,
                            count = likeCount.toString(),
                            isHighlighted = isLiked,
                            tint = MaterialTheme.colorScheme.onSurface,
                            onClick = {
                                if (currentUser == null) onProfileClick() else {
                                    val wasLiked = isLiked
                                    isLiked = !isLiked
                                    likeCount = if (isLiked) likeCount + 1 else maxOf(0, likeCount - 1)
                                    CoroutineScope(Dispatchers.IO).launch {
                                        try {
                                            if (!wasLiked) {
                                                // Liking: High positive signal (weight = 3)
                                                FirebaseService.db.collection(postCollection).document(post.id).update("likes", FieldValue.increment(1))
                                                AnalyticsService.logNewsLike(post, liked = true)
                                                AnalyticsService.logPostEngagement(post, weight = 3)
                                                val primaryCat = post.categories.firstOrNull { it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" }
                                                    ?: post.category?.takeIf { it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" }
                                                if (primaryCat != null) {
                                                    try { PreferenceManager.getInstance(context).trackCategoryRead(primaryCat) } catch (e: Exception) { }
                                                }
                                            } else {
                                                FirebaseService.db.collection(postCollection).document(post.id).update("likes", FieldValue.increment(-1))
                                                AnalyticsService.logNewsLike(post, liked = false)
                                            }
                                        } catch (_: Exception) {}
                                    }
                                }
                            }
                        )
                        Spacer(modifier = Modifier.height(24.dp))
                        ActionButton(
                            icon = Icons.Default.Share, 
                            count = shareCount.toString(), 
                            isLoading = isSharing, 
                            tint = MaterialTheme.colorScheme.onSurface, 
                            onClick = { 
                                if (!isSharing) {
                                    val bounds = Rect()
                                    view.getGlobalVisibleRect(bounds)
                                    performShare(scope, isSharing, { isSharing = it }, { shareCount++ }, post, context, language, bounds, view, currentUser = currentUser) 
                                }
                            }
                        )
                        Spacer(modifier = Modifier.height(24.dp))
                        ActionButton(icon = Icons.AutoMirrored.Filled.Comment, count = commentCount.toString(), tint = MaterialTheme.colorScheme.onSurface, onClick = { showComments = true })
                        if (currentUser != null && (currentUser.role == UserRole.ADMIN || currentUser.role == UserRole.EDITOR || (currentUser.role == UserRole.REPORTER && post.reporter.id == currentUser.id))) {
                            Spacer(modifier = Modifier.height(24.dp))
                            ActionButton(icon = Icons.Default.Edit, tint = MaterialTheme.colorScheme.onSurface, onClick = { onEditClick(post) })
                        }
                    }
                }
            }
        }
        
        AnimatedVisibility(
            visible = showFullStorySheet,
            enter = fadeIn(tween(250)) + slideInVertically(tween(300)) { it / 4 },
            exit = fadeOut(tween(200)) + slideOutVertically(tween(250)) { it / 4 }
        ) {
            FullStoryBottomSheet(
                post = post,
                language = language,
                currentUser = currentUser,
                onDismissRequest = { showFullStorySheet = false }
            )
        }

        if (showReportDialog) {
            ReportNewsDialog(
                postId = post.id,
                headlineText = headlineText,
                onDismissRequest = { showReportDialog = false }
            )
        }

        if (fullscreenImageUrl != null) {
            FullscreenImageViewerDialog(
                imageUrl = fullscreenImageUrl!!,
                headlineText = headlineText,
                onDismissRequest = { fullscreenImageUrl = null }
            )
        }
    }
}

/**
 * 👤 SmartFaceCropper: Fast Android Native Face Detection for News Images
 * Detects face locations to position vertical news photos with perfect headroom
 * and neck/chest visibility without requiring external AI/ML libraries.
 */
object SmartFaceCropper {
    // Cache of url -> normalized focal Y (0.0f to 1.0f)
    private val focalYCache = android.util.LruCache<String, Float>(200)

    fun hasCachedFocalY(url: String): Boolean = focalYCache.get(url) != null

    fun getFocalY(url: String): Float = focalYCache.get(url) ?: 0.28f

    fun detectFocalY(bitmap: Bitmap, url: String): Float {
        focalYCache.get(url)?.let { return it }

        val origW = bitmap.width
        val origH = bitmap.height
        if (origW <= 0 || origH <= 0) return 0.28f

        // Wide/landscape photos are already naturally framed; center them
        if (origW.toFloat() / origH.toFloat() >= 1.25f) {
            focalYCache.put(url, 0.40f)
            return 0.40f
        }

        try {
            // Downsample to width 256 for sub-10ms native face detection
            val targetW = 256
            val rawH = (targetW.toFloat() * origH / origW).toInt()
            val targetH = if (rawH % 2 != 0) rawH + 1 else rawH

            val rgb565Bitmap = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.RGB_565)
            val canvas = android.graphics.Canvas(rgb565Bitmap)
            val srcRect = Rect(0, 0, origW, origH)
            val dstRect = Rect(0, 0, targetW, targetH)
            val paint = android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG)
            canvas.drawBitmap(bitmap, srcRect, dstRect, paint)

            val maxFaces = 3
            val faces = arrayOfNulls<FaceDetector.Face>(maxFaces)
            val detector = FaceDetector(targetW, targetH, maxFaces)
            val count = detector.findFaces(rgb565Bitmap, faces)

            if (count > 0) {
                val point = PointF()
                var weightedY = 0f
                var totalWeight = 0f

                for (i in 0 until count) {
                    val face = faces[i] ?: continue
                    face.getMidPoint(point)
                    val eyesDist = face.eyesDistance()
                    val confidence = face.confidence()
                    if (confidence > 0.35f && eyesDist > 8f) {
                        weightedY += point.y * eyesDist
                        totalWeight += eyesDist
                    }
                }

                if (totalWeight > 0f) {
                    val avgFaceY = (weightedY / totalWeight) / targetH.toFloat()
                    // Ensure focal point remains in a realistic human headroom range (20% to 55%)
                    val finalFocalY = avgFaceY.coerceIn(0.20f, 0.55f)
                    focalYCache.put(url, finalFocalY)
                    return finalFocalY
                }
            }
        } catch (e: Throwable) {
            // Non-fatal fallback
        }

        // Golden portrait default: focal point at 28% leaves ~33% headroom above head and captures down to chest
        val defaultFocalY = 0.28f
        focalYCache.put(url, defaultFocalY)
        return defaultFocalY
    }
}

/**
 * 📐 SmartCropAlignment: Aligns the vertical crop window so that:
 * - Top ~33% has headroom above the head ("head pain konchem space")
 * - Middle has the eyes and face
 * - Bottom ~67% has the mouth, chin, neck, and upper chest ("meda krinda varaku")
 * - Image fills 100% OF THE WIDTH so subjects appear large, bold, and clear.
 */
class SmartCropAlignment(private val focalYFraction: Float) : Alignment {
    override fun align(size: IntSize, space: IntSize, layoutDirection: LayoutDirection): IntOffset {
        val x = (space.width - size.width) / 2
        val overflowY = size.height - space.height
        if (overflowY <= 0) {
            return IntOffset(x, 0)
        }

        val focalPixelY = size.height * focalYFraction
        // Position focal point at 33% from the top of the visible card
        val desiredTop = focalPixelY - (space.height * 0.33f)
        val clampedTop = desiredTop.coerceIn(0f, overflowY.toFloat())

        return IntOffset(x, -clampedTop.roundToInt())
    }
}

/**
 * 🖼️ SmartNewsImage: Headroom & Face-Aware Full-Width News Image Presenter
 * 
 * Fills the full card width and frames people with perfect headroom above the head
 * and down to the neck/chest, ensuring faces are large, prominent, and never cut.
 */
@Composable
fun SmartNewsImage(
    url: String,
    headlineText: String,
    modifier: Modifier = Modifier,
    fallbackResId: Int = R.drawable.fallback_news_image,
    onClick: (() -> Unit)? = null
) {
    if (url.isBlank()) {
        Box(
            modifier = modifier
                .background(Color(0xFF14161B))
                .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
            contentAlignment = Alignment.Center
        ) {
            Image(
                painter = painterResource(id = fallbackResId),
                contentDescription = headlineText,
                modifier = Modifier.fillMaxSize(),
                contentScale = ContentScale.Crop
            )
        }
        return
    }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val imageUrl = remember(url) { getOptimizedImageUrl(url) }
    val imageRequest = remember(imageUrl) {
        ImageRequest.Builder(context)
            .data(imageUrl)
            .crossfade(true)
            .allowHardware(true)
            .build()
    }

    var focalY by remember(imageUrl) { mutableStateOf(SmartFaceCropper.getFocalY(imageUrl)) }
    var isImageLoading by remember(imageUrl) { mutableStateOf(true) }

    Box(
        modifier = modifier
            .background(Color(0xFF14161B))
            .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier),
        contentAlignment = Alignment.Center
    ) {
        if (isImageLoading) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color(0xFF1E222A))
            )
        }
        AsyncImage(
            model = imageRequest,
            fallback = painterResource(id = fallbackResId),
            error = painterResource(id = fallbackResId),
            contentDescription = headlineText,
            modifier = Modifier.fillMaxSize(),
            contentScale = ContentScale.Crop,
            alignment = remember(focalY) { SmartCropAlignment(focalY) },
            onError = { isImageLoading = false },
            onSuccess = { successState ->
                isImageLoading = false
                val image = successState.result.image
                if (image.height > image.width * 1.05f && !SmartFaceCropper.hasCachedFocalY(imageUrl)) {
                    scope.launch(Dispatchers.Default) {
                        try {
                            val bitmap = image.toBitmap()
                            val detectedFocalY = SmartFaceCropper.detectFocalY(bitmap, imageUrl)
                            if (detectedFocalY != focalY) {
                                focalY = detectedFocalY
                            }
                        } catch (e: Throwable) {
                            // Non-fatal
                        }
                    }
                }
            }
        )
    }
}

/**
 * 🔍 FullscreenImageViewerDialog: Clean Full-Screen Photo Viewer with Close Button & Headline
 */
@Composable
fun FullscreenImageViewerDialog(
    imageUrl: String,
    headlineText: String,
    onDismissRequest: () -> Unit
) {
    Dialog(
        onDismissRequest = onDismissRequest,
        properties = DialogProperties(
            usePlatformDefaultWidth = false,
            dismissOnBackPress = true,
            dismissOnClickOutside = true
        )
    ) {
        val context = LocalContext.current
        val optimizedUrl = remember(imageUrl) { getOptimizedImageUrl(imageUrl) }
        val imageRequest = remember(optimizedUrl) {
            ImageRequest.Builder(context)
                .data(optimizedUrl)
                .crossfade(true)
                .allowHardware(true)
                .build()
        }

        var isFullscreenLoading by remember(optimizedUrl) { mutableStateOf(true) }

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black)
                .clickable(onClick = onDismissRequest),
            contentAlignment = Alignment.Center
        ) {
            // Full Screen Image
            AsyncImage(
                model = imageRequest,
                fallback = painterResource(id = R.drawable.fallback_news_image),
                error = painterResource(id = R.drawable.fallback_news_image),
                contentDescription = headlineText,
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 4.dp, vertical = 40.dp),
                contentScale = ContentScale.Fit,
                alignment = Alignment.Center,
                onSuccess = { isFullscreenLoading = false },
                onError = { isFullscreenLoading = false }
            )

            if (isFullscreenLoading) {
                CircularProgressIndicator(
                    color = Color.White.copy(alpha = 0.75f),
                    strokeWidth = 3.dp,
                    modifier = Modifier.size(36.dp)
                )
            }

            // Top Close Button
            IconButton(
                onClick = onDismissRequest,
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(top = 28.dp, end = 16.dp)
                    .size(42.dp)
                    .background(Color.Black.copy(alpha = 0.6f), CircleShape)
            ) {
                Icon(
                    imageVector = Icons.Default.Close,
                    contentDescription = "Close",
                    tint = Color.White,
                    modifier = Modifier.size(24.dp)
                )
            }

            // Bottom Headline (semi-transparent)
            if (headlineText.isNotBlank()) {
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .fillMaxWidth()
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(Color.Transparent, Color.Black.copy(alpha = 0.88f))
                            )
                        )
                        .padding(horizontal = 20.dp, vertical = 24.dp)
                ) {
                    Text(
                        text = headlineText,
                        color = Color.White,
                        fontSize = 15.sp,
                        fontFamily = Ramabhadra,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

@Composable
fun DottedLine() {
    val color = Color.Gray.copy(alpha = 0.4f)
    Canvas(modifier = Modifier.fillMaxWidth().height(1.dp)) {
        drawLine(color = color, start = Offset(0f, 0f), end = Offset(this.size.width, 0f), pathEffect = PathEffect.dashPathEffect(floatArrayOf(3f, 3f), 0f), strokeWidth = 0.8.dp.toPx())
    }
}

private fun performShare(scope: CoroutineScope, isSharing: Boolean, setSharing: (Boolean) -> Unit, setShareCount: (Int) -> Unit, post: NewsPost, context: Context, language: Language, cardBounds: Rect? = null, view: View? = null, customShareText: String? = null, currentUser: User? = null) {
    if (isSharing) return
    scope.launch {
        setSharing(true)
        try {
            val headline = if (language == Language.TELUGU) {
                post.headline.telugu.ifBlank { post.headline.english.ifBlank { post.notificationTitle.orEmpty() } }
            } else {
                post.headline.english.ifBlank { post.headline.telugu.ifBlank { post.notificationTitle.orEmpty() } }
            }
            val reporterRefId = when {
                !currentUser?.id.isNullOrBlank() && currentUser?.id != "guest" -> currentUser.id
                !post.reporter.id.isNullOrBlank() && !post.reporter.id.startsWith("BOT_") && !post.reporter.id.startsWith("SYSTEM_") && post.reporter.id != "ALFA_DESK" -> post.reporter.id
                else -> null
            }
            val postCol = EditionRegistry.getCollectionForPost(post)
            val shareParams = buildList {
                if (!reporterRefId.isNullOrEmpty()) add("ref=$reporterRefId")
                if (postCol != "news") add("col=$postCol")
            }
            val refQuery = if (shareParams.isNotEmpty()) "?${shareParams.joinToString("&")}" else ""
            val shareUrl = "https://alfanews.app/news/${post.id}$refQuery"
            val shareText = customShareText ?: shareUrl

            // Share as Rich Link (text/plain with URL) - Exactly like Way2News!
            // WhatsApp automatically loads the Open Graph preview card (Big image on top, clean link below).
            // Tapping anywhere on the card preview image directly launches the dynamic link into AlfaNews!
            val intent = Intent(Intent.ACTION_SEND).apply {
                action = Intent.ACTION_SEND
                type = "text/plain"
                putExtra(Intent.EXTRA_TEXT, shareText)
                putExtra(Intent.EXTRA_TITLE, headline)
                putExtra(Intent.EXTRA_SUBJECT, headline)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val chooser = Intent.createChooser(intent, context.getString(R.string.share_news)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(chooser)

            FirebaseService.db.collection(EditionRegistry.getCollectionForPost(post)).document(post.id).update("shares", FieldValue.increment(1)).addOnSuccessListener { setShareCount(1) }
            AnalyticsService.logNewsShare(post)
            AnalyticsService.logPostEngagement(post, weight = 4)
            val primaryCat = post.categories.firstOrNull { it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" }
                ?: post.category?.takeIf { it.isNotBlank() && it != "జిల్లా వార్త" && it != "General News" && it != "State" }
            if (primaryCat != null) {
                try { PreferenceManager.getInstance(context).trackCategoryRead(primaryCat) } catch (e: Exception) { }
            }
        } catch (e: Exception) { 
            if (e !is kotlinx.coroutines.CancellationException) {
                Log.e("NewsCardView", "Share error", e)
                Toast.makeText(context, "Share error", Toast.LENGTH_SHORT).show() 
            }
        } finally { 
            setSharing(false) 
        }
    }
}

private suspend fun takeScreenshot(view: View, bounds: Rect?): Bitmap? = suspendCoroutine { continuation ->
    val activity = findActivity(view.context)
    val window = activity?.window
    if (window == null || bounds == null || bounds.isEmpty || bounds.width() <= 0 || bounds.height() <= 0) { 
        continuation.resume(null)
        return@suspendCoroutine 
    }
    try {
        val decorView = window.decorView
        val windowWidth = decorView.width
        val windowHeight = decorView.height
        val safeBounds = Rect(
            bounds.left.coerceIn(0, windowWidth),
            bounds.top.coerceIn(0, windowHeight),
            bounds.right.coerceIn(0, windowWidth),
            bounds.bottom.coerceIn(0, windowHeight)
        )
        if (safeBounds.width() <= 0 || safeBounds.height() <= 0) { 
            continuation.resume(null)
            return@suspendCoroutine 
        }

        val w = safeBounds.width()
        val h = safeBounds.height()

        // 🛡️ Always allocate full ARGB_8888 for ultra-crisp screenshot rendering
        var bitmap: Bitmap? = try {
            Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
        } catch (oom: OutOfMemoryError) {
            null
        }

        if (bitmap == null) {
            continuation.resume(null)
            return@suspendCoroutine
        }

        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.O) {
            PixelCopy.request(window, safeBounds, bitmap, { copyResult ->
                if (copyResult == PixelCopy.SUCCESS) {
                    continuation.resume(bitmap)
                } else {
                    // Fallback to Canvas draw with anti-aliasing and bitmap filtering
                    try {
                        val canvas = android.graphics.Canvas(bitmap)
                        canvas.drawFilter = android.graphics.PaintFlagsDrawFilter(0, android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.FILTER_BITMAP_FLAG)
                        canvas.translate(-safeBounds.left.toFloat(), -safeBounds.top.toFloat())
                        decorView.draw(canvas)
                        continuation.resume(bitmap)
                    } catch (e: Exception) {
                        continuation.resume(null)
                    }
                }
            }, Handler(Looper.getMainLooper()))
        } else {
            try {
                val canvas = android.graphics.Canvas(bitmap)
                canvas.drawFilter = android.graphics.PaintFlagsDrawFilter(0, android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.FILTER_BITMAP_FLAG)
                canvas.translate(-safeBounds.left.toFloat(), -safeBounds.top.toFloat())
                decorView.draw(canvas)
                continuation.resume(bitmap)
            } catch (e: Exception) {
                continuation.resume(null)
            }
        }
    } catch (e: Exception) { 
        continuation.resume(null) 
    }
}

private suspend fun fallbackGetNewsImageUri(context: Context, post: NewsPost, language: Language): Uri? {
    return kotlinx.coroutines.withContext(Dispatchers.IO) {
        try {
            // 1. Resolve candidate media image URL
            val candidateMediaUrl = post.mediaUrls.firstOrNull { it.isNotBlank() }
                ?: post.mediaUrl.takeIf { it.isNotBlank() }
                ?: post.thumbnailUrl?.takeIf { it.isNotBlank() }
                ?: (if (!post.youtubeUrl.isNullOrBlank()) {
                    extractYoutubeVideoId(post.youtubeUrl)?.let { "https://img.youtube.com/vi/$it/hqdefault.jpg" }
                } else null)

            var photoBitmap: Bitmap? = null

            if (!candidateMediaUrl.isNullOrBlank()) {
                val imageLoader = SingletonImageLoader.get(context)

                // 1a. Try loading directly via Coil (leverages memory & disk cache from active feed)
                try {
                    val request = ImageRequest.Builder(context)
                        .data(candidateMediaUrl)
                        .allowHardware(false)
                        .build()
                    val result = imageLoader.execute(request)
                    if (result is SuccessResult) {
                        photoBitmap = result.image.toBitmap()
                    }
                } catch (e: Exception) {
                    Log.w("NewsCardView", "Coil direct load failed: ${e.message}")
                }

                // 1b. Try loading via getOptimizedImageUrl with Coil
                if (photoBitmap == null) {
                    try {
                        val optUrl = getOptimizedImageUrl(candidateMediaUrl)
                        val request = ImageRequest.Builder(context)
                            .data(optUrl)
                            .allowHardware(false)
                            .build()
                        val result = imageLoader.execute(request)
                        if (result is SuccessResult) {
                            photoBitmap = result.image.toBitmap()
                        }
                    } catch (e: Exception) {
                        Log.w("NewsCardView", "Coil optimized load failed: ${e.message}")
                    }
                }

                // 1c. Secondary fallback: direct HttpURLConnection with browser User-Agent
                if (photoBitmap == null) {
                    try {
                        val conn = (java.net.URL(candidateMediaUrl).openConnection() as java.net.HttpURLConnection).apply {
                            setRequestProperty("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36")
                            connectTimeout = 4000
                            readTimeout = 4000
                            instanceFollowRedirects = true
                        }
                        if (conn.responseCode in 200..299) {
                            photoBitmap = BitmapFactory.decodeStream(conn.inputStream)
                        }
                        conn.disconnect()
                    } catch (e: Exception) {
                        Log.w("NewsCardView", "HttpURLConnection load failed: ${e.message}")
                    }
                }
            }

            // 2. Generate a clean Light-Mode, Smooth-Text, Full-Text, WhatsApp-safe news card image (900x1400..1600 ARGB_8888)
            val width = 900
            val baseHeight = 1400
            val maxHeight = 1600
            val padX = 36f
            val textWidth = (width - padX * 2).toInt()
            val headerHeight = 68f
            val footerHeight = 62f

            val headline = if (language == Language.TELUGU) {
                post.headline.telugu.ifBlank { post.headline.english.ifBlank { post.notificationTitle.orEmpty() } }
            } else {
                post.headline.english.ifBlank { post.headline.telugu.ifBlank { post.notificationTitle.orEmpty() } }
            }
            val bodyContent = if (language == Language.TELUGU) {
                post.content.telugu.ifBlank { post.fullStory.telugu }
            } else {
                post.content.english.ifBlank { post.fullStory.english }
            }.trim()

            // Load real rounded Telugu fonts (Regular weight only — NO faux bold for smooth edges!)
            val headlineTypeface = if (language == Language.TELUGU) {
                runCatching { androidx.core.content.res.ResourcesCompat.getFont(context, R.font.ramabhadra_regular) }.getOrNull()
                    ?: android.graphics.Typeface.DEFAULT
            } else {
                android.graphics.Typeface.DEFAULT
            }
            val bodyTypeface = if (language == Language.TELUGU) {
                runCatching { androidx.core.content.res.ResourcesCompat.getFont(context, R.font.mallanna_regular) }.getOrNull()
                    ?: android.graphics.Typeface.DEFAULT
            } else {
                android.graphics.Typeface.DEFAULT
            }

            fun makeStaticLayout(text: String, paint: android.text.TextPaint, lineSpacingMult: Float): android.text.StaticLayout {
                return if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                    android.text.StaticLayout.Builder.obtain(text, 0, text.length, paint, textWidth)
                        .setAlignment(android.text.Layout.Alignment.ALIGN_NORMAL)
                        .setLineSpacing(0f, lineSpacingMult)
                        .setIncludePad(true)
                        .build()
                } else {
                    @Suppress("DEPRECATION")
                    android.text.StaticLayout(text, paint, textWidth, android.text.Layout.Alignment.ALIGN_NORMAL, lineSpacingMult, 0f, true)
                }
            }

            val titlePaint = android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = android.graphics.Color.parseColor("#111827")
                typeface = headlineTypeface
                isFakeBoldText = false
            }
            val bodyPaint = android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = android.graphics.Color.parseColor("#1F2937")
                typeface = bodyTypeface
                isFakeBoldText = false
            }

            data class CardPreset(val photoH: Float, val hSize: Float, val bSize: Float, val gapAfterTitle: Float)
            val presets = listOf(
                CardPreset(430f, 38f, 32f, 16f),
                CardPreset(410f, 36f, 30f, 15f),
                CardPreset(385f, 34f, 28f, 14f),
                CardPreset(365f, 32f, 26f, 12f),
                CardPreset(340f, 30f, 24f, 12f),
                CardPreset(315f, 28f, 22f, 10f),
                CardPreset(290f, 26f, 20f, 10f)
            )

            var chosenPreset = presets.last()
            var titleLayout: android.text.StaticLayout? = null
            var bodyLayout: android.text.StaticLayout? = null
            var cardHeight = baseHeight

            for (preset in presets) {
                titlePaint.textSize = preset.hSize
                bodyPaint.textSize = preset.bSize
                val tL = makeStaticLayout(headline, titlePaint, 1.18f)
                val bL = if (bodyContent.isNotBlank()) makeStaticLayout(bodyContent, bodyPaint, 1.18f) else null
                val effectivePhotoH = if (photoBitmap != null) preset.photoH else 20f
                val needed = (headerHeight + effectivePhotoH + 22f + tL.height + preset.gapAfterTitle + 30f + 24f + (bL?.height ?: 0) + 24f + footerHeight).toInt()
                chosenPreset = preset
                titleLayout = tL
                bodyLayout = bL
                if (needed <= baseHeight) {
                    cardHeight = baseHeight
                    break
                } else {
                    cardHeight = needed.coerceAtMost(maxHeight)
                }
            }

            val cardBitmap = Bitmap.createBitmap(width, cardHeight, Bitmap.Config.ARGB_8888)
            val canvas = android.graphics.Canvas(cardBitmap)
            canvas.drawFilter = android.graphics.PaintFlagsDrawFilter(0, android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.FILTER_BITMAP_FLAG)

            // Light Mode Background (#FFFFFF)
            val bgPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.WHITE
                style = android.graphics.Paint.Style.FILL
            }
            canvas.drawRect(0f, 0f, width.toFloat(), cardHeight.toFloat(), bgPaint)

            // Header background bar (Light slate)
            val headerBg = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.parseColor("#F8FAFC")
                style = android.graphics.Paint.Style.FILL
            }
            canvas.drawRect(0f, 0f, width.toFloat(), headerHeight, headerBg)

            // Header accent bar (Brand red)
            val headerAccent = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.parseColor("#E11D48")
                style = android.graphics.Paint.Style.FILL
            }
            canvas.drawRect(0f, 0f, width.toFloat(), 4f, headerAccent)

            val borderPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.parseColor("#E2E8F0")
                strokeWidth = 2f
            }
            canvas.drawLine(0f, headerHeight, width.toFloat(), headerHeight, borderPaint)

            // Brand dot + name
            canvas.drawCircle(26f, 36f, 6f, headerAccent)
            val brandPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = android.graphics.Color.parseColor("#0F172A")
                textSize = 28f
                typeface = android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)
            }
            canvas.drawText("alfanews", 40f, 45f, brandPaint)

            // Location text on right
            val locText = post.location.ifBlank { post.district.orEmpty().ifBlank { "ఆంధ్రప్రదేశ్" } }
            val locPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = android.graphics.Color.parseColor("#334155")
                textSize = 24f
                typeface = bodyTypeface
                isFakeBoldText = false
                textAlign = android.graphics.Paint.Align.RIGHT
            }
            canvas.drawText(locText, width - padX, 45f, locPaint)

            var currentY = headerHeight

            // 3. Draw News Photo (Cover Crop with Aspect-Ratio Preservation)
            val photoHeight = chosenPreset.photoH
            if (photoBitmap != null) {
                try {
                    val srcW = photoBitmap.width
                    val srcH = photoBitmap.height
                    val targetRatio = width.toFloat() / photoHeight
                    val imgRatio = srcW.toFloat() / srcH.toFloat()

                    val srcRect = if (imgRatio > targetRatio) {
                        val desiredW = (srcH * targetRatio).toInt()
                        val left = (srcW - desiredW) / 2
                        Rect(left, 0, left + desiredW, srcH)
                    } else {
                        val desiredH = (srcW / targetRatio).toInt()
                        val top = ((srcH - desiredH) * 0.15f).toInt().coerceAtLeast(0)
                        Rect(0, top, srcW, (top + desiredH).coerceAtMost(srcH))
                    }
                    val dstRect = Rect(0, currentY.toInt(), width, (currentY + photoHeight).toInt())

                    val photoPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.FILTER_BITMAP_FLAG)
                    canvas.drawBitmap(photoBitmap, srcRect, dstRect, photoPaint)

                    // Subtle bottom shadow gradient over photo
                    val gradPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                        shader = android.graphics.LinearGradient(
                            0f, currentY + photoHeight - 72f, 0f, currentY + photoHeight,
                            android.graphics.Color.TRANSPARENT,
                            android.graphics.Color.parseColor("#B80F172A"),
                            android.graphics.Shader.TileMode.CLAMP
                        )
                    }
                    canvas.drawRect(0f, currentY + photoHeight - 72f, width.toFloat(), currentY + photoHeight, gradPaint)

                    // Reporter / Source attribution
                    val reporterName = post.reporter.name.ifBlank { "Alfa News Desk" }
                    val sourcePaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                        color = android.graphics.Color.WHITE
                        textSize = 22f
                        typeface = bodyTypeface
                        isFakeBoldText = false
                    }
                    canvas.drawText("మూలం: $reporterName", padX, currentY + photoHeight - 16f, sourcePaint)

                    currentY += photoHeight
                } catch (e: Exception) {
                    Log.w("NewsCardView", "Error drawing photo on canvas: ${e.message}")
                    currentY += 16f
                }
            } else {
                currentY += 20f
            }

            // 4. Full Headline Text (No maxLines truncation, smooth Regular weight)
            currentY += 22f
            titleLayout?.let { tl ->
                canvas.save()
                canvas.translate(padX, currentY)
                tl.draw(canvas)
                canvas.restore()
                currentY += tl.height + chosenPreset.gapAfterTitle
            }

            // 5. Meta Line
            val reporterLabel = post.reporter.name.ifBlank { "Alfa News Desk" }
            val metaDate = DateTimeUtils.formatTimestamp(post.timestamp, "dd-MM-yy, hh:mm a", Locale.forLanguageTag("en-IN"))
            val repPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = android.graphics.Color.parseColor("#DC2626")
                textSize = 22f
                typeface = bodyTypeface
                isFakeBoldText = false
            }
            val metaPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = android.graphics.Color.parseColor("#475569")
                textSize = 22f
                typeface = bodyTypeface
                isFakeBoldText = false
            }
            canvas.drawText(reporterLabel, padX, currentY + 18f, repPaint)
            val repW = repPaint.measureText(reporterLabel)
            canvas.drawText("  |  $locText  |  $metaDate", padX + repW, currentY + 18f, metaPaint)
            currentY += 32f

            // 6. Soft Dotted Divider
            val dividerPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.parseColor("#CBD5E1")
                strokeWidth = 2f
                pathEffect = android.graphics.DashPathEffect(floatArrayOf(6f, 6f), 0f)
            }
            canvas.drawLine(padX, currentY, width - padX, currentY, dividerPaint)
            currentY += 18f

            // 7. Full Body Content (No maxLines truncation, clipped safely only before footer)
            val footerTop = cardHeight - footerHeight
            bodyLayout?.let { bl ->
                canvas.save()
                canvas.clipRect(0f, currentY, width.toFloat(), footerTop - 8f)
                canvas.translate(padX, currentY)
                bl.draw(canvas)
                canvas.restore()
            }

            // 8. Clean Light Footer Bar
            val footerBg = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
                color = android.graphics.Color.parseColor("#F8FAFC")
                style = android.graphics.Paint.Style.FILL
            }
            canvas.drawRect(0f, footerTop, width.toFloat(), cardHeight.toFloat(), footerBg)
            canvas.drawLine(0f, footerTop, width.toFloat(), footerTop, borderPaint)

            val footerTextPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = android.graphics.Color.parseColor("#475569")
                textSize = 21f
                typeface = bodyTypeface
                isFakeBoldText = false
            }
            canvas.drawText("మరిన్ని తాజా స్థానిక వార్తలకు Alfa News యాప్‌ను డౌన్‌లోడ్ చేసుకోండి", padX, footerTop + 38f, footerTextPaint)

            val footerBrandPaint = android.graphics.Paint(android.graphics.Paint.ANTI_ALIAS_FLAG or android.graphics.Paint.SUBPIXEL_TEXT_FLAG).apply {
                color = android.graphics.Color.parseColor("#E11D48")
                textSize = 20f
                typeface = android.graphics.Typeface.create(android.graphics.Typeface.DEFAULT, android.graphics.Typeface.BOLD)
                textAlign = android.graphics.Paint.Align.RIGHT
            }
            canvas.drawText("alfanews.app", width - padX, footerTop + 38f, footerBrandPaint)

            val uri = saveImageToCache(context, cardBitmap)
            uri
        } catch (e: Exception) {
            Log.e("NewsCardView", "Error generating news card image", e)
            null
        }
    }
}

private fun findActivity(context: Context): Activity? {
    var currentContext = context
    while (currentContext is ContextWrapper) { if (currentContext is Activity) return currentContext; currentContext = currentContext.baseContext }
    return null
}

private fun saveImageToCache(context: Context, bitmap: Bitmap): Uri? {
    val imagesFolder = File(context.cacheDir, "images")
    try {
        imagesFolder.mkdirs()
        // Clean old share images: keep at most 2 previous images so disk storage is protected
        val shareFiles = imagesFolder.listFiles()?.filter { it.name.startsWith("news_share_") } ?: emptyList()
        if (shareFiles.size >= 3) {
            shareFiles.sortedBy { it.lastModified() }
                .take(shareFiles.size - 2)
                .forEach { runCatching { it.delete() } }
        }
        shareFiles.filter { System.currentTimeMillis() - it.lastModified() > 3600000 }
            .forEach { runCatching { it.delete() } }

        // Dynamic JPEG compression guarantee: keep strictly <= 240 KB for WhatsApp compatibility
        val maxBytes = 240 * 1024
        val baos = java.io.ByteArrayOutputStream()
        var compressedBytes: ByteArray? = null
        for (quality in listOf(84, 78, 72, 66, 60, 52, 46)) {
            baos.reset()
            bitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos)
            compressedBytes = baos.toByteArray()
            if (compressedBytes.size <= maxBytes) break
        }
        val file = File(imagesFolder, "news_share_${System.currentTimeMillis()}.jpg")
        FileOutputStream(file).use { stream ->
            if (compressedBytes != null) {
                stream.write(compressedBytes)
            } else {
                bitmap.compress(Bitmap.CompressFormat.JPEG, 78, stream)
            }
            stream.flush()
        }
        return FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    } catch (e: Exception) { 
        e.printStackTrace() 
    }
    return null
}

@Composable
fun ActionButton(icon: androidx.compose.ui.graphics.vector.ImageVector, count: String? = null, isHighlighted: Boolean = false, isLoading: Boolean = false, tint: Color = Color.White, description: String? = null, onClick: () -> Unit) {
    val interactionSource = remember { MutableInteractionSource() }
    val isPressed by interactionSource.collectIsPressedAsState()
    val scale by animateFloatAsState(if (isPressed) 0.9f else 1.0f)
    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.graphicsLayer(scaleX = scale, scaleY = scale).clickable(interactionSource = interactionSource, indication = null, onClick = onClick)) {
        Box(modifier = Modifier.size(44.dp).clip(CircleShape).background(if (isHighlighted) Color.Red.copy(alpha = 0.2f) else tint.copy(alpha = 0.12f)).padding(8.dp), contentAlignment = Alignment.Center) {
            if (isLoading) CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = tint)
            else Icon(imageVector = icon, contentDescription = description, tint = if (isHighlighted) Color.Red else tint, modifier = Modifier.size(28.dp))
        }
        if (count != null) Text(text = count, color = tint, fontSize = 12.sp, fontWeight = FontWeight.Bold, fontFamily = Ramabhadra, modifier = Modifier.padding(top = 4.dp))
    }
}

@Composable
fun YouTubePlayerComponent(youtubeUrl: String, isActive: Boolean = true) {
    val videoId = extractYoutubeVideoId(youtubeUrl) ?: return
    var player by remember { mutableStateOf<YouTubePlayer?>(null) }
    var isPlaying by remember { mutableStateOf(false) }

    // 🛑 Stop background sound bleed: Pause YouTube video when swiped away or page inactive
    LaunchedEffect(isActive) {
        if (!isActive) {
            try {
                player?.pause()
            } catch (_: Exception) {}
        }
    }

    // 🔄 When videoId changes, cue the new video
    LaunchedEffect(videoId, player) {
        player?.let { p ->
            try {
                p.cueVideo(videoId, 0f)
            } catch (_: Exception) {}
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            try {
                player?.pause()
            } catch (_: Exception) {}
        }
    }

    Box(modifier = Modifier.fillMaxWidth().aspectRatio(16f / 9f).clickable { if (isPlaying) player?.pause() else player?.play() }, contentAlignment = Alignment.Center) {
        AndroidView(
            factory = { ctx ->
                YouTubePlayerView(ctx).apply {
                    enableAutomaticInitialization = false
                    // 🚀 Hide all library UI elements (title, share, etc.) to keep it clean
                    setCustomPlayerUi(View(ctx))
                    val options = IFramePlayerOptions.Builder(ctx).controls(0).modestBranding(1).rel(0).ivLoadPolicy(3).build()
                    initialize(object : AbstractYouTubePlayerListener() {
                        override fun onReady(youTubePlayer: YouTubePlayer) {
                            player = youTubePlayer
                            youTubePlayer.cueVideo(videoId, 0f)
                            youTubePlayer.addListener(object : AbstractYouTubePlayerListener() {
                                override fun onStateChange(youTubePlayer: YouTubePlayer, state: com.pierfrancescosoffritti.androidyoutubeplayer.core.player.PlayerConstants.PlayerState) {
                                    isPlaying = state == com.pierfrancescosoffritti.androidyoutubeplayer.core.player.PlayerConstants.PlayerState.PLAYING
                                }
                            })
                        }
                    }, options)
                }
            },
            modifier = Modifier.fillMaxSize(),
            onRelease = {
                try {
                    it.release()
                } catch (_: Exception) {}
            }
        )
        if (!isPlaying) {
            Box(modifier = Modifier.size(64.dp).background(Color.Black.copy(alpha = 0.4f), CircleShape), contentAlignment = Alignment.Center) {
                Icon(imageVector = Icons.Default.PlayArrow, contentDescription = "Play", tint = Color.White, modifier = Modifier.size(40.dp))
            }
        }
    }
}

private val YOUTUBE_ID_PATTERN = java.util.regex.Pattern.compile("^.*(?:(?:youtu\\.be/|v/|vi/|u/\\w/|embed/|shorts/)|(?:(?:watch)?\\?v(?:i)?=|&v(?:i)?=))([^#&?]*).*", java.util.regex.Pattern.CASE_INSENSITIVE)

fun extractYoutubeVideoId(url: String?): String? {
    if (url.isNullOrEmpty()) return null
    val matcher = YOUTUBE_ID_PATTERN.matcher(url)
    return if (matcher.matches()) matcher.group(1) else null
}

fun getRemainingTimeString(post: NewsPost, language: Language): String {
    val expiry = post.expiryTimestamp ?: (post.surveyCreatedAt + 7L * 24L * 60L * 60L * 1000L)
    val diff = expiry - System.currentTimeMillis()
    if (diff <= 0) return if (language == Language.TELUGU) "సర్వే గడువు ముగిసింది" else "Survey Expired"
    val diffHours = diff / (60 * 60 * 1000L)
    if (diffHours < 24) {
        val h = diffHours.coerceAtLeast(1)
        return if (language == Language.TELUGU) "ఇంకా $h గంటలు ఉంది" else "Ends in $h hours"
    }
    val diffDays = diff / (24 * 60 * 60 * 1000L)
    return if (language == Language.TELUGU) "ఇంకా $diffDays రోజులు ఉంది" else "Ends in $diffDays days"
}

/**
 * సర్వే కార్డు కంటెంట్‌ను అందంగా డిస్‌ప్లే చేస్తుంది.
 */
@Composable
fun SurveyCardContent(
    post: NewsPost,
    currentUser: User?,
    language: Language,
    onProfileClick: () -> Unit,
    isSharing: Boolean,
    setSharing: (Boolean) -> Unit,
    shareCount: Int,
    setShareCount: (Int) -> Unit,
    view: View,
    isActive: Boolean
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    
    val prefs = remember { com.alfanews.telugu.utils.PreferenceManager.getInstance(context) }
    val isExpired = post.isExpired
    var hasVoted by remember(post.id, currentUser?.id) { mutableStateOf(isExpired || prefs.isSurveyAnswered(post.id)) }
    var isSubmittingVote by remember { mutableStateOf(false) }

    // Real-time votes state
    var liveVotes by remember(post.id) { mutableStateOf(post.votes) }
    var liveRealVotesCount by remember(post.id) { mutableIntStateOf(post.realVotesCount) }

    var selectedAnswers by remember(post.id) { mutableStateOf(mapOf<String, String>()) }
    var selectedAnswersTexts by remember(post.id) { mutableStateOf(mapOf<String, String>()) }
    var currentPageIndex by remember(post.id) { mutableIntStateOf(0) }

    val surveyCollection = remember(post.id, post.stateCode, post.state, post.district, post.language) {
        EditionRegistry.getCollectionForPost(post)
    }

    // Check if user has voted (runs as a proper coroutine, not inside DisposableEffect)
    LaunchedEffect(post.id, currentUser?.id) {
        if (isExpired) {
            hasVoted = true
            return@LaunchedEffect
        }
        val userId = currentUser?.id
        if (userId != null) {
            try {
                val doc = FirebaseService.db.collection(surveyCollection).document(post.id)
                    .collection("voted_users").document(userId).get().await()
                if (doc.exists()) {
                    hasVoted = true
                    prefs.markSurveyAnswered(post.id)
                }
            } catch (e: Exception) {
                // Keep local preference state
            }
        }
    }

    // One-time fetch for latest survey vote counts (replaces persistent addSnapshotListener to prevent massive broadcast read storms)
    LaunchedEffect(post.id) {
        try {
            val snapshot = FirebaseService.db.collection(surveyCollection).document(post.id).get().await()
            if (snapshot != null && snapshot.exists()) {
                val vRaw = snapshot.get("votes") as? Map<*, *>
                if (vRaw != null) {
                    val newVotes = mutableMapOf<String, Int>()
                    vRaw.forEach { k, v ->
                        val keyStr = k?.toString() ?: ""
                        val valInt = if (v is Number) v.toInt() else 0
                        newVotes[keyStr] = valInt
                    }
                    liveVotes = newVotes
                }
                val rvc = snapshot.get("realVotesCount")
                liveRealVotesCount = if (rvc is Number) rvc.toInt() else 0
            }
        } catch (_: Exception) {
            // Keep post initial votes
        }
    }

    val applyLocalSurveyVotes: (Map<String, String>) -> Unit = { submittedAnswers ->
        val updated = liveVotes.toMutableMap()
        submittedAnswers.forEach { (qId, optId) ->
            val compoundKey = "q_${qId}_o_${optId}"
            updated[compoundKey] = (updated[compoundKey] ?: 0) + 1
            updated[optId] = (updated[optId] ?: 0) + 1
        }
        liveVotes = updated
        liveRealVotesCount = liveRealVotesCount + 1
        hasVoted = true
    }

    val isDarkTheme = androidx.compose.foundation.isSystemInDarkTheme()
    val gradientBackground = if (isDarkTheme) {
        Brush.verticalGradient(listOf(Color(0xFF0F2027), Color(0xFF203A43), Color(0xFF2C5364)))
    } else {
        Brush.verticalGradient(listOf(Color(0xFFECE9E6), Color(0xFFFFFFFF)))
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(gradientBackground)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 20.dp, vertical = 24.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
                // Header (Post info, reporter, district)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.AccountCircle,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(24.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = if (post.reporter.name.isNotEmpty()) post.reporter.name else "Admin",
                            fontWeight = FontWeight.Bold,
                            fontSize = 13.sp,
                            color = MaterialTheme.colorScheme.primary
                        )
                        if (com.alfanews.telugu.utils.ReporterVerificationManager.isReporterVerified(post.reporter.id, post.reporter.name)) {
                            Spacer(modifier = Modifier.width(4.dp))
                            com.alfanews.telugu.utils.VerifiedBadge(size = 14.dp)
                        }
                    }
                    
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Default.LocationOn,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.secondary,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = if (post.isGlobal) "State" else post.district ?: "State",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.secondary
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Default.Schedule,
                        contentDescription = null,
                        tint = Color(0xFFF44336),
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = getRemainingTimeString(post, language),
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFFF44336)
                    )
                }

                // Survey Main Title (Headline)
                val headlineText = post.headline.getForLanguage(language)
                Text(
                    text = headlineText,
                    fontSize = 24.sp,
                    fontFamily = getHeadlineFontFamily(language),
                    fontWeight = FontWeight.Normal,
                    color = MaterialTheme.colorScheme.onSurface,
                    lineHeight = 32.sp
                )

                // Survey Details (Content)
                val contentText = post.content.getForLanguage(language)
                if (contentText.isNotEmpty()) {
                    Text(
                        text = contentText,
                        fontSize = 15.sp,
                        fontFamily = getBodyFontFamily(language),
                        fontWeight = FontWeight.Normal,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        lineHeight = 22.sp
                    )
                }

                Divider(modifier = Modifier.padding(vertical = 4.dp))

                if (hasVoted == false && !isExpired) {
                    // Questionnaire Section
                    if (post.surveyQuestions.isEmpty()) {
                        Text(
                            text = "ఈ సర్వేలో ప్రశ్నలు లేవు.",
                            color = MaterialTheme.colorScheme.error,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth()
                        )
                    } else {
                        val currentQuestion = post.surveyQuestions[currentPageIndex]
                        
                        // Resolve Dynamic Question Text
                        val resolvedQuestionText = remember(currentQuestion.questionText, selectedAnswersTexts) {
                            var text = currentQuestion.questionText
                            // Replace by ID: {questionId_ans}
                            selectedAnswersTexts.forEach { qId: String, ansText: String ->
                                text = text.replace("{$qId" + "_ans}", ansText, ignoreCase = true)
                            }
                            // Replace by Index: {q1_ans}, {q2_ans} ...
                            val questionsList = post.surveyQuestions
                            var i = 0
                            while (i < questionsList.size) {
                                val question = questionsList[i]
                                val ansText = selectedAnswersTexts[question.id]
                                if (ansText != null) {
                                    text = text.replace("{q${i + 1}_ans}", ansText, ignoreCase = true)
                                }
                                i++
                            }
                            text
                        }

                        // Progress Indicator
                        if (post.isMultiPage && post.surveyQuestions.size > 1) {
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = "ప్రశ్న ${currentPageIndex + 1} / ${post.surveyQuestions.size}",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                }
                                LinearProgressIndicator(
                                    progress = (currentPageIndex + 1).toFloat() / post.surveyQuestions.size,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(6.dp)
                                        .clip(RoundedCornerShape(3.dp))
                                )
                            }
                        }

                        // Question Text
                        Text(
                            text = resolvedQuestionText,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )

                        // Options List
                        val selectedOptId = selectedAnswers[currentQuestion.id]
                        currentQuestion.options.forEach { option ->
                            val isSelected = selectedOptId == option.id
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 4.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .border(
                                        width = 1.5.dp,
                                        color = if (isSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                        shape = RoundedCornerShape(12.dp)
                                    )
                                    .background(if (isSelected) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.25f) else Color.Transparent)
                                    .clickable {
                                        if (isSubmittingVote) return@clickable
                                        selectedAnswers = selectedAnswers + (currentQuestion.id to option.id)
                                        selectedAnswersTexts = selectedAnswersTexts + (currentQuestion.id to option.text)
                                        if (!post.isMultiPage) {
                                            val singleAnswer = mapOf(currentQuestion.id to option.id)
                                            submitSurveyVotes(
                                                postId = post.id,
                                                collectionName = surveyCollection,
                                                userId = currentUser?.id,
                                                answers = singleAnswer,
                                                onSuccess = { applyLocalSurveyVotes(singleAnswer) },
                                                onLoginRequired = onProfileClick,
                                                setIsSubmitting = { isSubmittingVote = it },
                                                context = context,
                                                scope = scope
                                            )
                                        }
                                    }
                                    .padding(horizontal = 16.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                RadioButton(
                                    selected = isSelected,
                                    onClick = {
                                        if (isSubmittingVote) return@RadioButton
                                        selectedAnswers = selectedAnswers + (currentQuestion.id to option.id)
                                        selectedAnswersTexts = selectedAnswersTexts + (currentQuestion.id to option.text)
                                        if (!post.isMultiPage) {
                                            val singleAnswer = mapOf(currentQuestion.id to option.id)
                                            submitSurveyVotes(
                                                postId = post.id,
                                                collectionName = surveyCollection,
                                                userId = currentUser?.id,
                                                answers = singleAnswer,
                                                onSuccess = { applyLocalSurveyVotes(singleAnswer) },
                                                onLoginRequired = onProfileClick,
                                                setIsSubmitting = { isSubmittingVote = it },
                                                context = context,
                                                scope = scope
                                            )
                                        }
                                    },
                                    colors = RadioButtonDefaults.colors(selectedColor = MaterialTheme.colorScheme.primary)
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = option.text,
                                    fontSize = 16.sp,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }

                        // Submit/Next Actions for MultiPage
                        if (post.isMultiPage) {
                            Spacer(modifier = Modifier.height(12.dp))
                            Button(
                                onClick = {
                                    if (selectedOptId == null) {
                                        Toast.makeText(context, "దయచేసి ఒక ఆప్షన్ ఎంచుకోండి.", Toast.LENGTH_SHORT).show()
                                        return@Button
                                    }
                                    
                                    var selectedOption: SurveyOption? = null
                                    val opts = currentQuestion.options
                                    var oIdx = 0
                                    while (oIdx < opts.size) {
                                        val opt = opts[oIdx]
                                        if (opt.id == selectedOptId) {
                                            selectedOption = opt
                                            break
                                        }
                                        oIdx++
                                    }
                                    
                                    val nextQId = selectedOption?.nextQuestionId
                                    
                                    if (nextQId == "END") {
                                        val finalAnswers = selectedAnswers.toMap()
                                        submitSurveyVotes(
                                            postId = post.id,
                                            collectionName = surveyCollection,
                                            userId = currentUser?.id,
                                            answers = finalAnswers,
                                            onSuccess = { applyLocalSurveyVotes(finalAnswers) },
                                            onLoginRequired = onProfileClick,
                                            setIsSubmitting = { isSubmittingVote = it },
                                            context = context,
                                            scope = scope
                                        )
                                    } else if (nextQId != null) {
                                        var targetIdx = -1
                                        val qList = post.surveyQuestions
                                        var idx = 0
                                        while (idx < qList.size) {
                                            if (qList[idx].id == nextQId) {
                                                targetIdx = idx
                                                break
                                            }
                                            idx++
                                        }
                                        
                                        if (targetIdx != -1) {
                                            currentPageIndex = targetIdx
                                        } else {
                                            if (currentPageIndex < post.surveyQuestions.size - 1) currentPageIndex++
                                            else {
                                                val finalAnswers = selectedAnswers.toMap()
                                                submitSurveyVotes(
                                                    postId = post.id,
                                                    collectionName = surveyCollection,
                                                    userId = currentUser?.id,
                                                    answers = finalAnswers,
                                                    onSuccess = { applyLocalSurveyVotes(finalAnswers) },
                                                    onLoginRequired = onProfileClick,
                                                    setIsSubmitting = { isSubmittingVote = it },
                                                    context = context,
                                                    scope = scope
                                                )
                                            }
                                        }
                                    } else {
                                        if (currentPageIndex < post.surveyQuestions.size - 1) {
                                            currentPageIndex++
                                        } else {
                                            val finalAnswers = selectedAnswers.toMap()
                                            submitSurveyVotes(
                                                postId = post.id,
                                                collectionName = surveyCollection,
                                                userId = currentUser?.id,
                                                answers = finalAnswers,
                                                onSuccess = { applyLocalSurveyVotes(finalAnswers) },
                                                onLoginRequired = onProfileClick,
                                                setIsSubmitting = { isSubmittingVote = it },
                                                context = context,
                                                scope = scope
                                            )
                                        }
                                    }
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp),
                                enabled = !isSubmittingVote
                            ) {
                                if (isSubmittingVote) {
                                    CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
                                } else {
                                    Text(
                                        text = if (currentPageIndex < post.surveyQuestions.size - 1) "తదుపరి ప్రశ్న (Next Question)" else "అభిప్రాయాన్ని సమర్పించండి (Submit)",
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                        }
                    }
                } else {
                    // Results Display Section
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (isExpired) {
                                if (language == Language.TELUGU) "సర్వే అంతిమ ఫలితాలు" else "Final Survey Results"
                            } else {
                                if (language == Language.TELUGU) "సర్వే ఫలితాలు (Survey Results)" else "Survey Results"
                            },
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                        
                        // Status Badge
                        val badgeColor = if (isExpired && !hasVoted) Color(0xFFFF5722) else Color(0xFF4CAF50)
                        Surface(
                            color = badgeColor.copy(alpha = 0.15f),
                            shape = RoundedCornerShape(4.dp)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = if (hasVoted) Icons.Default.Check else Icons.Default.Schedule,
                                    contentDescription = null,
                                    tint = badgeColor,
                                    modifier = Modifier.size(14.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(
                                    text = if (isExpired) {
                                        if (language == Language.TELUGU) "గడువు ముగిసింది" else "Survey Ended"
                                    } else {
                                        if (language == Language.TELUGU) "ఓటు వేయబడింది" else "Voted"
                                    },
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = badgeColor
                                )
                            }
                        }
                    }

                    post.surveyQuestions.forEach { question ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = question.questionText,
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onSurface
                            )

                            var questionTotalRealVotes = 0
                            val qOpts = question.options
                            var oIdx2 = 0
                            while (oIdx2 < qOpts.size) {
                                val opt = qOpts[oIdx2]
                                questionTotalRealVotes += liveVotes["q_${question.id}_o_${opt.id}"] ?: 0
                                oIdx2++
                            }
                            
                            question.options.forEach { option ->
                                val optionRealVotes = liveVotes["q_${question.id}_o_${option.id}"] ?: 0
                                val pct = if (questionTotalRealVotes > 0) (optionRealVotes * 100f / questionTotalRealVotes) else 0f
                                val animatedPct by animateFloatAsState(
                                    targetValue = pct,
                                    animationSpec = tween(durationMillis = 800, easing = FastOutSlowInEasing),
                                    label = "progressAnimation"
                                )
                                val pctString = "${"%.1f".format(pct)}%"

                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(44.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.3f))
                                ) {
                                    // Progress fraction background with animation
                                    Box(
                                        modifier = Modifier
                                            .fillMaxHeight()
                                            .fillMaxWidth(fraction = (animatedPct / 100f).coerceIn(0f, 1f))
                                            .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.25f))
                                    )
                                    // Percentage Labels Row
                                    Row(
                                        modifier = Modifier
                                            .fillMaxSize()
                                            .padding(horizontal = 16.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = option.text,
                                            fontWeight = FontWeight.Medium,
                                            fontSize = 14.sp,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = pctString,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 14.sp,
                                            color = MaterialTheme.colorScheme.primary
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))
                    
                    // Fake Votes Counter (starts 11000+, never resets, daily increase, +1 per real vote)
                    val daysSinceCreation = (System.currentTimeMillis() - post.surveyCreatedAt) / 86400000L
                    val displayedVotesCount = post.fakeVotesBase.toLong() + (daysSinceCreation.coerceAtLeast(0L) * 527L) + liveRealVotesCount.toLong()
                    val formattedVotes = java.text.NumberFormat.getIntegerInstance().format(displayedVotesCount)
                    
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Text(
                            text = "మొత్తం అభిప్రాయాలు: $formattedVotes+",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    // Format detailed survey results share text
                    val customShareText = remember(post, liveVotes, language, displayedVotesCount) {
                        val headline = post.headline.getForLanguage(language)
                        val sb = java.lang.StringBuilder()
                        sb.append(headline).append("\n\n")
                        
                        post.surveyQuestions.forEach { question ->
                            sb.append(question.questionText).append("\n")
                            
                            var totalVotes = 0
                            question.options.forEach { opt ->
                                totalVotes += liveVotes["q_${question.id}_o_${opt.id}"] ?: 0
                            }
                            
                            question.options.forEach { opt ->
                                val optVotes = liveVotes["q_${question.id}_o_${opt.id}"] ?: 0
                                val pct = if (totalVotes > 0) (optVotes * 100f / totalVotes) else 0f
                                sb.append("- ${opt.text}: ${"%.1f".format(pct)}%\n")
                            }
                            sb.append("\n")
                        }
                        
                        val fVotes = java.text.NumberFormat.getIntegerInstance().format(displayedVotesCount)
                        if (language == Language.TELUGU) {
                            sb.append("మొత్తం అభిప్రాయాలు: $fVotes+\n")
                            sb.append("మీ ఓటు వేయడానికి లింక్ క్లిక్ చేయండి: ")
                        } else {
                            sb.append("Total Responses: $fVotes+\n")
                            sb.append("Click to cast your vote: ")
                        }
                        val repRef = when {
                            !currentUser?.id.isNullOrBlank() && currentUser?.id != "guest" -> currentUser.id
                            !post.reporter.id.isNullOrBlank() && !post.reporter.id.startsWith("BOT_") && !post.reporter.id.startsWith("SYSTEM_") && post.reporter.id != "ALFA_DESK" -> post.reporter.id
                            else -> null
                        }
                        val postCol = EditionRegistry.getCollectionForPost(post)
                        val shareParams = buildList {
                            if (!repRef.isNullOrEmpty()) add("ref=$repRef")
                            if (postCol != "news") add("col=$postCol")
                        }
                        val refQ = if (shareParams.isNotEmpty()) "?${shareParams.joinToString("&")}" else ""
                        sb.append("https://alfanews.app/news/${post.id}$refQ")
                        sb.toString()
                    }

                    // Share Button (Google Blue: Color(0xFF1A73E8), English label "Share")
                    Spacer(modifier = Modifier.height(4.dp))
                    Button(
                        onClick = {
                            val bounds = Rect()
                            view.getGlobalVisibleRect(bounds)
                            // Use performShare defined in NewsCardView
                            performShare(
                                scope = scope,
                                isSharing = isSharing,
                                setSharing = setSharing,
                                setShareCount = setShareCount,
                                post = post,
                                context = context,
                                language = language,
                                cardBounds = bounds,
                                view = view,
                                customShareText = customShareText,
                                currentUser = currentUser
                            )
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF1A73E8)),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.Default.Share, contentDescription = "Share", tint = Color.White)
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "Share", 
                            color = Color.White, 
                            fontWeight = FontWeight.Bold,
                            fontSize = 16.sp
                        )
                    }
                }
            }
        }
    }

private fun submitSurveyVotes(
    postId: String,
    collectionName: String = "news",
    userId: String?,
    answers: Map<String, String>,
    onSuccess: () -> Unit,
    onLoginRequired: () -> Unit,
    setIsSubmitting: (Boolean) -> Unit,
    context: Context,
    scope: CoroutineScope
) {
    if (userId == null) {
        onLoginRequired()
        return
    }
    
    setIsSubmitting(true)
    scope.launch {
        try {
            val db = FirebaseService.db
            val batch = db.batch()
            
            // 1. Create voted_user receipt
            val voteRecordRef = db.collection(collectionName).document(postId)
                .collection("voted_users").document(userId)
            
            val recordData = mapOf(
                "userId" to userId,
                "timestamp" to FieldValue.serverTimestamp(),
                "answers" to answers
            )
            batch.set(voteRecordRef, recordData)
            
            // 2. Prepare vote aggregate counts
            val updates = mutableMapOf<String, Any>()
            answers.forEach { qId: String, oId: String ->
                updates["votes.q_${qId}_o_${oId}"] = FieldValue.increment(1)
            }
            updates["realVotesCount"] = FieldValue.increment(1)
            
            val postRef = db.collection(collectionName).document(postId)
            batch.update(postRef, updates)
            
            batch.commit().await()
            try {
                com.alfanews.telugu.utils.PreferenceManager.getInstance(context).markSurveyAnswered(postId)
            } catch (e: Exception) {}

            Toast.makeText(context, "మీ అభిప్రాయం సమర్పించబడింది!", Toast.LENGTH_SHORT).show()
            onSuccess()
        } catch (e: Exception) {
            if (e !is kotlinx.coroutines.CancellationException) {
                Toast.makeText(context, "ఓటు వేయడంలో లోపం: ${e.message}", Toast.LENGTH_LONG).show()
            }
        } finally {
            setIsSubmitting(false)
        }
    }
}

@Composable
fun InlineMicroPoll(
    post: NewsPost,
    currentUser: User?,
    language: Language,
    onProfileClick: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember(post.id) { PreferenceManager.getInstance(context) }
    val pollCollection = remember(post.id, post.stateCode, post.state, post.district, post.language) {
        EditionRegistry.getCollectionForPost(post)
    }
    
    val question = post.surveyQuestions.firstOrNull() ?: return
    val isExpired = post.isExpired
    var selectedOptionId by remember(post.id) { mutableStateOf(prefs.hasVotedOpinion(post.id)) }
    var isSubmitting by remember { mutableStateOf(false) }
    var liveVotes by remember(post.id) { mutableStateOf(post.votes) }
    var liveRealCount by remember(post.id) { mutableIntStateOf(post.realVotesCount) }

    LaunchedEffect(post.id, currentUser?.id) {
        val userId = currentUser?.id
        if (userId != null && selectedOptionId == null) {
            try {
                val doc = FirebaseService.db.collection(pollCollection).document(post.id)
                    .collection("voted_users").document(userId).get().await()
                if (doc.exists()) {
                    val ans = doc.get("answers") as? Map<*, *>
                    val chosen = ans?.get(question.id)?.toString() ?: question.options.firstOrNull()?.id ?: ""
                    selectedOptionId = chosen
                    prefs.saveOpinionVote(post.id, chosen)
                }
            } catch (_: Exception) {}
        }
    }

    val hasVoted = selectedOptionId != null || isExpired

    // One-time fetch for latest poll counts (replaces persistent addSnapshotListener)
    LaunchedEffect(post.id) {
        try {
            val snap = FirebaseService.db.collection(pollCollection).document(post.id).get().await()
            if (snap != null && snap.exists()) {
                val vRaw = snap.get("votes") as? Map<*, *>
                if (vRaw != null) {
                    val map = mutableMapOf<String, Int>()
                    vRaw.forEach { (k, v) ->
                        val ks = k?.toString() ?: ""
                        val vi = (v as? Number)?.toInt() ?: 0
                        map[ks] = vi
                    }
                    liveVotes = map
                }
                val rvc = snap.get("realVotesCount")
                if (rvc is Number) liveRealCount = rvc.toInt()
            }
        } catch (_: Exception) {
            // Retain initial post votes
        }
    }

    val totalRealVotes = remember(liveVotes, question) {
        question.options.sumOf { opt ->
            (liveVotes["q_${question.id}_o_${opt.id}"] ?: liveVotes[opt.id] ?: 0)
        }
    }

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 12.dp),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)
        ),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f))
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "📊 పోల్ / మీ అభిప్రాయం",
                    fontWeight = FontWeight.Bold,
                    fontSize = 13.sp,
                    color = MaterialTheme.colorScheme.primary
                )
                if (isExpired) {
                    Text(
                        text = if (language == Language.TELUGU) "గడువు ముగిసింది" else "Ended",
                        fontSize = 11.sp,
                        color = Color(0xFFFF5722),
                        fontWeight = FontWeight.Bold
                    )
                } else if (hasVoted) {
                    Text(
                        text = "✅ ఓటు నమోదైంది",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.Medium
                    )
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            Text(
                text = question.questionText,
                fontSize = 15.sp,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.onSurface
            )

            Spacer(modifier = Modifier.height(10.dp))

            question.options.forEach { option ->
                val optVotes = liveVotes["q_${question.id}_o_${option.id}"] ?: liveVotes[option.id] ?: 0
                val percent = if (totalRealVotes > 0) {
                    ((optVotes * 100f / totalRealVotes).toInt().coerceIn(0, 100))
                } else 0

                val isThisSelected = selectedOptionId == option.id

                if (hasVoted) {
                    val animatedProgress by androidx.compose.animation.core.animateFloatAsState(
                        targetValue = percent / 100f,
                        animationSpec = androidx.compose.animation.core.tween(durationMillis = 600),
                        label = "poll_progress"
                    )

                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp)
                            .height(42.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(MaterialTheme.colorScheme.surface)
                            .border(
                                width = if (isThisSelected) 1.5.dp else 0.5.dp,
                                color = if (isThisSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f),
                                shape = RoundedCornerShape(8.dp)
                            )
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxHeight()
                                .fillMaxWidth(animatedProgress)
                                .background(
                                    if (isThisSelected) MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)
                                    else MaterialTheme.colorScheme.secondary.copy(alpha = 0.12f)
                                )
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(horizontal = 12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = (if (isThisSelected) "✓ " else "") + option.text,
                                fontSize = 13.sp,
                                fontWeight = if (isThisSelected) FontWeight.Bold else FontWeight.Normal,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                            Text(
                                text = "$percent%",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isThisSelected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                } else {
                    Button(
                        onClick = {
                            if (currentUser == null) {
                                onProfileClick()
                                return@Button
                            }
                            if (isSubmitting || isExpired) return@Button
                            isSubmitting = true
                            selectedOptionId = option.id
                            prefs.saveOpinionVote(post.id, option.id)
                            // Optimistic local count update so percentages reflect immediately without a live snapshot listener
                            val updatedVotes = liveVotes.toMutableMap()
                            val compoundKey = "q_${question.id}_o_${option.id}"
                            updatedVotes[compoundKey] = (updatedVotes[compoundKey] ?: 0) + 1
                            updatedVotes[option.id] = (updatedVotes[option.id] ?: 0) + 1
                            liveVotes = updatedVotes
                            liveRealCount = liveRealCount + 1

                            scope.launch {
                                try {
                                    val db = FirebaseService.db
                                    val batch = db.batch()
                                    val postRef = db.collection(pollCollection).document(post.id)
                                    batch.update(
                                        postRef,
                                        mapOf(
                                            "votes.q_${question.id}_o_${option.id}" to com.google.firebase.firestore.FieldValue.increment(1),
                                            "votes.${option.id}" to com.google.firebase.firestore.FieldValue.increment(1),
                                            "realVotesCount" to com.google.firebase.firestore.FieldValue.increment(1)
                                        )
                                    )
                                    val uid = currentUser.id
                                    if (uid.isNotBlank()) {
                                        val voteRecordRef = postRef.collection("voted_users").document(uid)
                                        batch.set(
                                            voteRecordRef,
                                            mapOf(
                                                "userId" to uid,
                                                "timestamp" to com.google.firebase.firestore.FieldValue.serverTimestamp(),
                                                "answers" to mapOf(question.id to option.id)
                                            )
                                        )
                                    }
                                    batch.commit().await()
                                    prefs.markSurveyAnswered(post.id)
                                    AnalyticsService.logPostEngagement(post, weight = 3)
                                    AnalyticsService.logAnalyticsEvent("news_micro_poll_voted")
                                } catch (e: Exception) { }
                                finally { isSubmitting = false }
                            }
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 4.dp)
                            .height(40.dp),
                        shape = RoundedCornerShape(8.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.surface,
                            contentColor = MaterialTheme.colorScheme.onSurface
                        ),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Start
                        ) {
                            Text(text = option.text, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun FullStoryBottomSheet(
    post: NewsPost,
    language: Language,
    currentUser: User? = null,
    onDismissRequest: () -> Unit
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    var isSharing by remember { mutableStateOf(false) }
    var fullscreenStoryImage by remember(post.id) { mutableStateOf<String?>(null) }
    val isEnglish = language == Language.ENGLISH
    val headlineText = post.headline.getForLanguage(language)
    val fullStoryRaw = post.fullStory.getForLanguage(language).ifBlank { post.content.getForLanguage(language) }

    val headlineFontFamily = remember(language) { getHeadlineFontFamily(language) }
    val contentFontFamily = remember(language) { getBodyFontFamily(language) }

    val paragraphs = remember(fullStoryRaw) {
        val splitLines = fullStoryRaw.split(Regex("(?:\r?\n\\s*)+"))
            .map { it.trim() }
            .filter { it.isNotEmpty() }
        if (splitLines.size >= 2) {
            splitLines
        } else {
            val sentences = fullStoryRaw.trim().split(Regex("(?<=[.!?।])\\s*")).map { it.trim() }.filter { it.isNotBlank() }
            when {
                sentences.size >= 4 -> {
                    // Distribute evenly across strictly 4 balanced paragraphs
                    val k = 4
                    val result = ArrayList<String>(k)
                    val baseSize = sentences.size / k
                    val remainder = sentences.size % k
                    var start = 0
                    for (i in 0 until k) {
                        val chunkSize = baseSize + if (i < remainder) 1 else 0
                        if (chunkSize > 0 && start < sentences.size) {
                            val end = (start + chunkSize).coerceAtMost(sentences.size)
                            result.add(sentences.subList(start, end).joinToString(" "))
                            start += chunkSize
                        }
                    }
                    if (result.isNotEmpty()) result else listOf(fullStoryRaw.trim())
                }
                sentences.size == 3 -> {
                    // Exactly 3 clean paragraphs for 3-sentence stories
                    sentences
                }
                sentences.size == 2 -> {
                    // Exactly 2 clean paragraphs for 2-sentence stories
                    sentences
                }
                sentences.size == 1 && sentences[0].length > 180 -> {
                    // Single long sentence: split at clause boundaries (, or ; or —) so it never shows as a single dense block
                    val clauses = sentences[0].split(Regex("(?<=[,;—–])\\s+")).map { it.trim() }.filter { it.isNotBlank() }
                    if (clauses.size >= 3) {
                        val k = 3
                        val result = ArrayList<String>(k)
                        val baseSize = clauses.size / k
                        val remainder = clauses.size % k
                        var start = 0
                        for (i in 0 until k) {
                            val chunkSize = baseSize + if (i < remainder) 1 else 0
                            if (chunkSize > 0 && start < clauses.size) {
                                val end = (start + chunkSize).coerceAtMost(clauses.size)
                                result.add(clauses.subList(start, end).joinToString(" "))
                                start += chunkSize
                            }
                        }
                        result
                    } else if (clauses.size == 2) {
                        clauses
                    } else {
                        listOf(sentences[0])
                    }
                }
                else -> {
                    if (sentences.isNotEmpty()) sentences else listOf(fullStoryRaw.trim())
                }
            }
        }
    }

    val formattedTimestamp = remember(post.timestamp) {
        DateTimeUtils.formatTimestamp(post.timestamp, "dd-MM-yy, hh:mm a", Locale.forLanguageTag("en-IN"))
    }

    BackHandler(enabled = true) {
        onDismissRequest()
    }

    BoxWithConstraints(
        modifier = Modifier.fillMaxSize()
    ) {
        // 🎯 Starts 5% below the top Logo Header and ends above the footer!
        val topGap = maxHeight * 0.05f
        val bottomGap = 8.dp

        // Scrim backdrop (dims the background news card, keeping LogoHeader and Footer clearly visible)
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black.copy(alpha = 0.52f))
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    onClick = onDismissRequest
                )
        )

        // Floating Full Story Popup Card
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = topGap, bottom = bottomGap, start = 8.dp, end = 8.dp)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null
                ) { /* Consume clicks to prevent dismissing on card tap */ },
            shape = RoundedCornerShape(18.dp),
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 6.dp,
            shadowElevation = 10.dp
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 16.dp)
            ) {
                // Top Handle Bar
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 10.dp, bottom = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Box(
                        modifier = Modifier
                            .width(36.dp)
                            .height(4.dp)
                            .background(
                                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.35f),
                                shape = RoundedCornerShape(2.dp)
                            )
                    )
                }
            // Top Bar: Category & Close Button
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    val catText = post.category?.takeIf { it.isNotBlank() && it != "General News" }
                        ?: post.categories.firstOrNull { it.isNotBlank() && it != "జిల్లా వార్త" }
                        ?: if (isEnglish) "Special Story" else "ప్రత్యేక కథనం"

                    Surface(
                        color = MaterialTheme.colorScheme.primaryContainer,
                        shape = RoundedCornerShape(4.dp)
                    ) {
                        Text(
                            text = catText,
                            style = TextStyle(
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            ),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }

                    if (post.location.isNotBlank()) {
                        Text(
                            text = "• ${post.location}",
                            style = TextStyle(
                                fontSize = 12.sp,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        )
                    }
                }

                IconButton(
                    onClick = onDismissRequest,
                    modifier = Modifier.size(32.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.Close,
                        contentDescription = "Close",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }

            // Scrollable Story Content
            val storyScrollState = rememberScrollState()
            var accumulatedTopOverscroll by remember { mutableStateOf(0f) }
            var accumulatedBottomOverscroll by remember { mutableStateOf(0f) }
            val nestedScrollConnection = remember {
                object : NestedScrollConnection {
                    override fun onPostScroll(
                        consumed: Offset,
                        available: Offset,
                        source: NestedScrollSource
                    ): Offset {
                        // At TOP of content: swipe DOWN (pai nunchi krindaki -> available.y > 0) to close sheet
                        if (available.y > 0f && storyScrollState.value == 0) {
                            accumulatedTopOverscroll += available.y
                            if (accumulatedTopOverscroll > 50f) {
                                onDismissRequest()
                            }
                        } else if (available.y < 0f) {
                            accumulatedTopOverscroll = 0f
                        }

                        // At BOTTOM of content: swipe UP past end (chivarana paiki -> available.y < 0) to close sheet
                        if (available.y < 0f && storyScrollState.maxValue > 0 && storyScrollState.value >= storyScrollState.maxValue - 15) {
                            accumulatedBottomOverscroll += available.y
                            if (accumulatedBottomOverscroll < -50f) {
                                onDismissRequest()
                            }
                        } else if (available.y > 0f) {
                            accumulatedBottomOverscroll = 0f
                        }
                        return Offset.Zero
                    }
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .nestedScroll(nestedScrollConnection)
                    .verticalScroll(storyScrollState)
                    .padding(bottom = 24.dp)
            ) {
                // Headline
                Text(
                    text = headlineText,
                    style = TextStyle(
                        fontSize = if (isEnglish) 20.sp else 22.sp,
                        lineHeight = if (isEnglish) 28.sp else 30.sp,
                        fontFamily = headlineFontFamily,
                        // Strict Zero-Bold Policy across all scripts
                        fontWeight = FontWeight.Normal,
                        platformStyle = PlatformTextStyle(includeFontPadding = false)
                    ),
                    color = MaterialTheme.colorScheme.onSurface
                )

                Spacer(modifier = Modifier.height(10.dp))

                // Meta Info (Reporter & Time)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val reporterName = post.reporter.name.ifBlank { "Alfa News Desk" }
                    val isVerifiedStory = com.alfanews.telugu.utils.ReporterVerificationManager.isReporterVerified(post.reporter.id, post.reporter.name)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = reporterName,
                            style = TextStyle(
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Normal,
                                color = MaterialTheme.colorScheme.primary
                            )
                        )
                        if (isVerifiedStory) {
                            Spacer(modifier = Modifier.width(4.dp))
                            com.alfanews.telugu.utils.VerifiedBadge(size = 13.dp)
                        }
                    }
                    Text(
                        text = "|",
                        style = TextStyle(fontSize = 11.sp, color = MaterialTheme.colorScheme.outline)
                    )
                    Text(
                        text = formattedTimestamp,
                        style = TextStyle(fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))
                DottedLine()
                Spacer(modifier = Modifier.height(14.dp))

                // Photo below Headline & Meta
                SmartNewsImage(
                    url = post.mediaUrl,
                    headlineText = headlineText,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(230.dp)
                        .clip(RoundedCornerShape(12.dp)),
                    onClick = if (post.mediaUrl.isNotBlank()) ({ fullscreenStoryImage = post.mediaUrl }) else null
                )
                Spacer(modifier = Modifier.height(14.dp))

                // Full Story Paragraphs
                paragraphs.forEach { paragraph ->
                    Text(
                        text = paragraph,
                        style = TextStyle(
                            fontSize = if (isEnglish) 16.sp else 18.sp,
                            lineHeight = if (isEnglish) 24.sp else 27.sp,
                            fontFamily = contentFontFamily,
                            fontWeight = FontWeight.Normal,
                            platformStyle = PlatformTextStyle(includeFontPadding = false)
                        ),
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.92f)
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                }

                // WhatsApp-styled Share Button (Shares headline + image + full story + deep link to any app)
                Button(
                    onClick = {
                        if (isSharing) return@Button
                        coroutineScope.launch {
                            isSharing = true
                            try {
                                val fullStoryText = paragraphs.joinToString("\n\n")
                                val repRef = when {
                                    !currentUser?.id.isNullOrBlank() && currentUser?.id != "guest" -> currentUser.id
                                    !post.reporter.id.isNullOrBlank() && !post.reporter.id.startsWith("BOT_") && !post.reporter.id.startsWith("SYSTEM_") && post.reporter.id != "ALFA_DESK" -> post.reporter.id
                                    else -> null
                                }
                                val postCol = EditionRegistry.getCollectionForPost(post)
                                val shareParams = buildList {
                                    if (!repRef.isNullOrEmpty()) add("ref=$repRef")
                                    if (postCol != "news") add("col=$postCol")
                                }
                                val refQ = if (shareParams.isNotEmpty()) "?${shareParams.joinToString("&")}" else ""
                                val deepLinkUrl = "https://alfanews.app/news/${post.id}$refQ"

                                val shareIntent = Intent(Intent.ACTION_SEND).apply {
                                    action = Intent.ACTION_SEND
                                    type = "text/plain"
                                    putExtra(Intent.EXTRA_TEXT, deepLinkUrl)
                                    putExtra(Intent.EXTRA_TITLE, headlineText)
                                    putExtra(Intent.EXTRA_SUBJECT, headlineText)
                                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                }

                                val chooser = Intent.createChooser(
                                    shareIntent,
                                    if (isEnglish) "Share News" else "వార్తను షేర్ చేయండి"
                                ).apply {
                                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                }
                                context.startActivity(chooser)

                                try {
                                    FirebaseService.db.collection(EditionRegistry.getCollectionForPost(post)).document(post.id)
                                        .update("shares", FieldValue.increment(1))
                                    AnalyticsService.logNewsShare(post)
                                    AnalyticsService.logPostEngagement(post, weight = 4)
                                } catch (_: Exception) {}
                            } catch (e: Exception) {
                                Log.e("FullStoryBottomSheet", "Share failed", e)
                            } finally {
                                isSharing = false
                            }
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFF25D366),
                        contentColor = Color.White
                    ),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    if (isSharing) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            color = Color.White,
                            strokeWidth = 2.dp
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = if (isEnglish) "Preparing..." else "సిద్ధమవుతోంది...",
                            style = TextStyle(
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Normal,
                                color = Color.White,
                                fontFamily = headlineFontFamily
                            )
                        )
                    } else {
                        Icon(
                            painter = painterResource(id = R.drawable.ic_whatsapp),
                            contentDescription = "Share",
                            tint = Color.White,
                            modifier = Modifier.size(22.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = if (isEnglish) "Share on WhatsApp" else "వాట్సాప్‌లో షేర్ చేయండి",
                            style = TextStyle(
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Normal,
                                color = Color.White,
                                fontFamily = headlineFontFamily
                            )
                        )
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))

                // AdMob Native Square Ad (Full width with proportionate square media)
                AdMobSquareAd(modifier = Modifier.fillMaxWidth())

                Spacer(modifier = Modifier.height(12.dp))
            }
        }
    }

    if (fullscreenStoryImage != null) {
        FullscreenImageViewerDialog(
            imageUrl = fullscreenStoryImage!!,
            headlineText = headlineText,
            onDismissRequest = { fullscreenStoryImage = null }
        )
    }
    }
}

fun getOptimizedImageUrl(url: String): String {
    if (url.isBlank()) return url
    if (url.contains("wsrv.nl", ignoreCase = true) ||
        url.contains("eenadu.net", ignoreCase = true) ||
        url.contains("ui-avatars.com", ignoreCase = true) ||
        url.contains("via.placeholder.com", ignoreCase = true) ||
        url.startsWith("file://") ||
        url.startsWith("content://")
    ) {
        return url
    }
    // Zero Storage Egress Policy: route all remote images (including Firebase Storage) via Cloudflare wsrv.nl WebP edge cache
    return "https://wsrv.nl/?url=${Uri.encode(url)}&w=1080&we&output=webp&q=82"
}

@Composable
fun NewsCardSkeleton() {
    val infiniteTransition = rememberInfiniteTransition(label = "skeleton_shimmer")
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

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(16.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            // Header Bar Skeleton
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 110.dp, height = 24.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(shimmerColor)
                )
                Box(
                    modifier = Modifier
                        .size(width = 50.dp, height = 24.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(shimmerColor)
                )
            }

            // Image Placeholder (Center)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(230.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(shimmerColor)
            )

            // Headline & Content Placeholder
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.92f)
                        .height(22.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(shimmerColor)
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.72f)
                        .height(22.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(shimmerColor)
                )
                Spacer(modifier = Modifier.height(6.dp))
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(14.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(shimmerColor)
                )
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.85f)
                        .height(14.dp)
                        .clip(RoundedCornerShape(4.dp))
                        .background(shimmerColor)
                )
            }

            // Bottom Actions Skeleton
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 90.dp, height = 32.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(shimmerColor)
                )
                Box(
                    modifier = Modifier
                        .size(width = 90.dp, height = 32.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(shimmerColor)
                )
            }
        }
    }
}
