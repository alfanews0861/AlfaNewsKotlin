package com.alfanews.telugu.views

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.models.User
import com.alfanews.telugu.services.MandalVacancyService
import com.alfanews.telugu.services.RecruitmentApplyPrefill
import com.alfanews.telugu.services.RecruitmentVacancyResult
import com.alfanews.telugu.ui.theme.AnekTelugu
import com.alfanews.telugu.ui.theme.Poppins
import com.alfanews.telugu.ui.theme.Ramabhadra
import com.alfanews.telugu.ui.theme.getBodyFontFamily
import com.alfanews.telugu.ui.theme.getHeadlineFontFamily
import com.alfanews.telugu.utils.EditionRegistry
import com.alfanews.telugu.utils.MandalVacancyResolver
import com.alfanews.telugu.utils.PreferenceManager

/**
 * Dynamic full-screen "Reporter Wanted" announcement card rendered in the very first ad slot
 * (right after the 5th news card) in Home and Local feeds.
 *
 * Design & behavior 1:1 with web/src/components/ReporterRecruitmentAdCard.tsx:
 * - Deep blue gradient (#08205C -> #0F3F9E -> #061844) with crisp white typography
 * - Ramabhadra + Anek Telugu for AP/TS; native state local language & fonts for UP/PB/UK/HP/GJ/GA/MN
 * - Priority #1: Live GPS mandal (vacant -> shows that mandal; occupied -> nearest vacant neighbor)
 * - Priority #2: App-selected mandal/district fallback if GPS is unavailable
 * - Bottom CTA directly opens JoinReporterPageView with detected state, district, and mandal pre-filled
 */
@Composable
fun ReporterRecruitmentAdCardView(
    currentUser: User?,
    selectedDistrict: String?,
    onApplyClick: (RecruitmentApplyPrefill?) -> Unit,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val prefs = remember(context) { PreferenceManager.getInstance(context) }

    var vacancy by remember(currentUser?.id, selectedDistrict) {
        mutableStateOf(
            MandalVacancyService.getCachedVacancy(
                context = context,
                currentUser = currentUser,
                selectedDistrict = selectedDistrict
            )
        )
    }
    var resolving by remember(currentUser?.id, selectedDistrict) {
        mutableStateOf(vacancy == null)
    }

    LaunchedEffect(
        currentUser?.id,
        currentUser?.district,
        currentUser?.assignedMandal,
        selectedDistrict
    ) {
        val preloaded = MandalVacancyService.getCachedVacancy(
            context = context,
            currentUser = currentUser,
            selectedDistrict = selectedDistrict
        )
        if (preloaded != null) {
            vacancy = preloaded
            resolving = false
            return@LaunchedEffect
        }

        resolving = true
        try {
            vacancy = MandalVacancyService.resolveDynamicVacancy(
                context = context,
                currentUser = currentUser,
                selectedDistrict = selectedDistrict
            )
        } catch (_: Exception) {
            // Fall through to graceful state-level fallback copy
        } finally {
            resolving = false
        }
    }

    // Resolve the state's native local language:
    // AP/TS -> Telugu, UP/UK/HP -> Hindi, PB -> Punjabi, GJ -> Gujarati, GA/MN -> English
    val effectiveStateCode = vacancy?.stateCode
        ?: EditionRegistry.resolveStateCode(null, selectedDistrict)
        ?: EditionRegistry.resolveStateCode(currentUser?.state, currentUser?.district)
        ?: prefs.getEffectiveStateCode()

    val localLang: Language = EditionRegistry.EDITIONS[effectiveStateCode]?.primaryLanguage ?: Language.TELUGU
    val subDistrictLabel = EditionRegistry.getLocalizedSubDistrictLabel(effectiveStateCode, localLang)

    val displayFont = if (localLang == Language.TELUGU) Ramabhadra else getHeadlineFontFamily(localLang)
    val bodyFont = if (localLang == Language.TELUGU) AnekTelugu else getBodyFontFamily(localLang)

    val targetMandal = vacancy?.targetMandal.orEmpty()
    val rawDistrict = vacancy?.district?.takeIf { it.isNotBlank() } ?: selectedDistrict.orEmpty()
    val districtDisplay = if (rawDistrict.isNotBlank()) {
        MandalVacancyService.getDistrictDisplayName(rawDistrict, localLang)
    } else {
        ""
    }
    val isNeighbor = vacancy?.isNeighborMandal == true
    val userMandal = vacancy?.userMandal.orEmpty()

    val copy = remember(localLang, subDistrictLabel, districtDisplay, targetMandal, userMandal, isNeighbor) {
        MandalVacancyResolver.getRecruitmentAdCopy(
            lang = localLang,
            subDistrictLabel = subDistrictLabel,
            districtDisplay = districtDisplay,
            targetMandal = targetMandal,
            userMandal = userMandal,
            isNeighbor = isNeighbor
        )
    }

    val cardLayoutDirection = if (localLang == Language.URDU) LayoutDirection.Rtl else LayoutDirection.Ltr

    CompositionLocalProvider(LocalLayoutDirection provides cardLayoutDirection) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(
                brush = Brush.linearGradient(
                    colors = listOf(
                        Color(0xFF08205C),
                        Color(0xFF0F3F9E),
                        Color(0xFF061844)
                    )
                )
            )
            .drawBehind {
                // Subtle atmospheric depth glows on the deep blue gradient
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFF60A5FA).copy(alpha = 0.22f),
                            Color.Transparent
                        ),
                        center = Offset(size.width * 0.92f, size.height * 0.08f),
                        radius = size.minDimension * 0.65f
                    ),
                    center = Offset(size.width * 0.92f, size.height * 0.08f),
                    radius = size.minDimension * 0.65f
                )
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(
                            Color(0xFF7DD3FC).copy(alpha = 0.14f),
                            Color.Transparent
                        ),
                        center = Offset(size.width * 0.08f, size.height * 0.92f),
                        radius = size.minDimension * 0.65f
                    ),
                    center = Offset(size.width * 0.08f, size.height * 0.92f),
                    radius = size.minDimension * 0.65f
                )
            }
            .semantics { contentDescription = copy.contentDescription }
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 24.dp, vertical = 20.dp),
            verticalArrangement = Arrangement.SpaceBetween,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Top Editorial Header Bar
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(
                            text = "alfa",
                            fontFamily = Poppins,
                            fontWeight = FontWeight.Normal,
                            fontSize = 20.sp,
                            color = Color.White,
                            maxLines = 1
                        )
                        Text(
                            text = "news",
                            fontFamily = Poppins,
                            fontWeight = FontWeight.Normal,
                            fontSize = 20.sp,
                            color = Color.White.copy(alpha = 0.85f),
                            maxLines = 1
                        )
                    }
                    Text(
                        text = copy.topTag,
                        fontFamily = bodyFont,
                        fontWeight = FontWeight.Normal,
                        fontSize = 12.sp,
                        color = Color.White.copy(alpha = 0.80f),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Spacer(modifier = Modifier.height(14.dp))
                HorizontalDivider(
                    thickness = 1.dp,
                    color = Color.White.copy(alpha = 0.15f)
                )
            }

            // Center Editorial Announcement
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .widthIn(max = 380.dp)
                    .padding(vertical = 12.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                if (resolving) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(32.dp),
                        color = Color.White,
                        trackColor = Color.White.copy(alpha = 0.25f),
                        strokeWidth = 2.5.dp
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(
                        text = copy.loadingText,
                        fontFamily = bodyFont,
                        fontWeight = FontWeight.Normal,
                        fontSize = 16.sp,
                        color = Color.White.copy(alpha = 0.88f),
                        textAlign = TextAlign.Center
                    )
                } else {
                    // Quiet Location Kicker (unboxed, zero pills)
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            imageVector = Icons.Default.LocationOn,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = copy.kicker,
                            fontFamily = bodyFont,
                            fontWeight = FontWeight.Normal,
                            fontSize = 14.sp,
                            color = Color.White.copy(alpha = 0.88f),
                            textAlign = TextAlign.Center,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Spacer(modifier = Modifier.height(14.dp))
                    Box(
                        modifier = Modifier
                            .width(48.dp)
                            .height(1.dp)
                            .background(Color.White.copy(alpha = 0.40f))
                    )
                    Spacer(modifier = Modifier.height(20.dp))

                    // Giant Focal Anchor: Vacant Mandal / Tehsil / Taluka Name
                    if (targetMandal.isNotEmpty()) {
                        Text(
                            text = targetMandal,
                            fontFamily = displayFont,
                            fontWeight = FontWeight.Normal,
                            fontSize = 38.sp,
                            lineHeight = 46.sp,
                            color = Color.White,
                            textAlign = TextAlign.Center,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = copy.subHeadline,
                            fontFamily = displayFont,
                            fontWeight = FontWeight.Normal,
                            fontSize = 24.sp,
                            lineHeight = 32.sp,
                            color = Color.White.copy(alpha = 0.95f),
                            textAlign = TextAlign.Center
                        )
                    } else {
                        Text(
                            text = copy.fallbackHeadline,
                            fontFamily = displayFont,
                            fontWeight = FontWeight.Normal,
                            fontSize = 30.sp,
                            lineHeight = 38.sp,
                            color = Color.White,
                            textAlign = TextAlign.Center
                        )
                    }

                    Spacer(modifier = Modifier.height(20.dp))

                    // Dynamic News-Style Recruitment Copy in State Local Language
                    Text(
                        text = copy.bodyText,
                        fontFamily = bodyFont,
                        fontWeight = FontWeight.Normal,
                        fontSize = 16.sp,
                        lineHeight = 25.sp,
                        color = Color.White.copy(alpha = 0.92f),
                        textAlign = TextAlign.Center,
                        modifier = Modifier.padding(horizontal = 4.dp)
                    )

                    Spacer(modifier = Modifier.height(22.dp))

                    // Unboxed Editorial Highlights
                    Text(
                        text = "${copy.highlights.first}  ·  ${copy.highlights.second}  ·  ${copy.highlights.third}",
                        fontFamily = bodyFont,
                        fontWeight = FontWeight.Normal,
                        fontSize = 13.sp,
                        lineHeight = 20.sp,
                        color = Color.White.copy(alpha = 0.80f),
                        textAlign = TextAlign.Center
                    )
                }
            }

            // Bottom Thumb-Zone Action & Swipe Hint
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Button(
                    onClick = {
                        val currentVacancy: RecruitmentVacancyResult? = vacancy
                        if (currentVacancy != null) {
                            onApplyClick(
                                RecruitmentApplyPrefill(
                                    stateCode = currentVacancy.stateCode,
                                    district = currentVacancy.district.takeIf { it.isNotBlank() },
                                    mandal = currentVacancy.targetMandal?.takeIf { it.isNotBlank() }
                                )
                            )
                        } else {
                            onApplyClick(null)
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .widthIn(max = 320.dp)
                        .heightIn(min = 52.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFF1A56DB),
                        contentColor = Color.White
                    ),
                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.55f)),
                    elevation = ButtonDefaults.buttonElevation(
                        defaultElevation = 6.dp,
                        pressedElevation = 2.dp
                    ),
                    contentPadding = PaddingValues(horizontal = 24.dp, vertical = 12.dp)
                ) {
                    Text(
                        text = copy.ctaLabel,
                        fontFamily = displayFont,
                        fontWeight = FontWeight.Normal,
                        fontSize = 18.sp,
                        color = Color.White,
                        maxLines = 1
                    )
                    Spacer(modifier = Modifier.width(10.dp))
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(20.dp)
                    )
                }

                Spacer(modifier = Modifier.height(12.dp))

                Text(
                    text = copy.swipeHint,
                    fontFamily = bodyFont,
                    fontWeight = FontWeight.Normal,
                    fontSize = 12.sp,
                    color = Color.White.copy(alpha = 0.70f),
                    textAlign = TextAlign.Center
                )
            }
        }
    }
    }
}
