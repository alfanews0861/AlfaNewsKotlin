package com.alfanews.telugu.views

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.tooling.preview.Preview
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.ui.theme.AlfaNewsTheme
import com.alfanews.telugu.ui.theme.BrandDarkBlue
import com.alfanews.telugu.ui.theme.Poppins
import com.alfanews.telugu.ui.theme.getBodyFontFamily
import com.alfanews.telugu.utils.Constants

@Preview(showBackground = true)
@Composable
fun LogoHeaderPreview() {
    AlfaNewsTheme {
        LogoHeader(
            district = "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు",
            showDistrictSelector = true,
            onMenuClick = {},
            onDistrictClick = {}
        )
    }
}

@Composable
fun LogoHeader(
    modifier: Modifier = Modifier,
    district: String? = null,
    language: Language = Language.TELUGU,
    onDistrictClick: (() -> Unit)? = null,
    showDistrictSelector: Boolean = false,
    onMenuClick: (() -> Unit)? = null
) {
    Surface(
        color = BrandDarkBlue,
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .statusBarsPadding()
                .fillMaxWidth()
                .height(56.dp)
                .padding(horizontal = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            // Left Group: Hamburger Menu + Brand Logo (Guaranteed single line, never wraps or squishes)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.wrapContentWidth()
            ) {
                if (onMenuClick != null) {
                    IconButton(onClick = onMenuClick) {
                        Icon(
                            imageVector = Icons.Default.Menu,
                            contentDescription = "Menu",
                            tint = Color.White
                        )
                    }
                }
                
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.padding(start = if (onMenuClick == null) 12.dp else 2.dp)
                ) {
                    Text(
                        text = "alfa",
                        fontSize = 24.sp,
                        fontFamily = Poppins,
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                        maxLines = 1,
                        softWrap = false
                    )
                    Text(
                        text = "news",
                        fontSize = 24.sp,
                        fontFamily = Poppins,
                        fontWeight = FontWeight.SemiBold,
                        color = Color.White,
                        maxLines = 1,
                        softWrap = false
                    )
                }
            }
            
            // Right Group: District Selector Button (Takes only available space, truncates cleanly with ellipsis)
            if (showDistrictSelector && onDistrictClick != null) {
                val displayDistrict = district?.takeIf { Constants.isSpecificDistrict(it) }
                TextButton(
                    onClick = onDistrictClick,
                    contentPadding = PaddingValues(horizontal = 6.dp, vertical = 4.dp),
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .padding(start = 4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Default.LocationOn,
                        contentDescription = null,
                        modifier = Modifier.size(16.dp),
                        tint = Color.White
                    )
                    Spacer(Modifier.width(4.dp))
                    val selectDistrictFallback = when (language) {
                        Language.TELUGU -> "జిల్లాను ఎంచుకోండి"
                        Language.HINDI -> "जिला चुनें"
                        Language.PUNJABI -> "ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ"
                        Language.GUJARATI -> "જિલ્લો પસંદ કરો"
                        Language.TAMIL -> "மாவட்டம் தேர்வு"
                        Language.KANNADA -> "ಜಿಲ್ಲೆ ಆಯ್ಕೆ"
                        Language.MALAYALAM -> "ജില്ല തിരഞ്ഞെടുക്കുക"
                        Language.MARATHI -> "जिल्हा निवडा"
                        Language.BENGALI -> "জেলা নির্বাচন করুন"
                        Language.ODIA -> "ଜିଲ୍ଲା ବାଛନ୍ତୁ"
                        Language.ASSAMESE -> "জিলা বাছনি কৰক"
                        Language.URDU -> "ضلع منتخب کریں"
                        Language.ENGLISH -> "Select District"
                    }
                    Text(
                        text = displayDistrict ?: selectDistrictFallback,
                        fontSize = 13.sp,
                        fontFamily = getBodyFontFamily(language),
                        fontWeight = FontWeight.Bold,
                        color = Color.White,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        softWrap = false
                    )
                }
            }
        }
    }
}
