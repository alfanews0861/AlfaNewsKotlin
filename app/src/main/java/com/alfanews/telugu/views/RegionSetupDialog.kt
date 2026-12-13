package com.alfanews.telugu.views

import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.alfanews.telugu.R
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.ui.theme.getBodyFontFamily
import com.alfanews.telugu.ui.theme.getHeadlineFontFamily
import com.alfanews.telugu.utils.EditionRegistry
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode

@DrawableRes
fun getStateIconResOrNull(stateCode: StateCode): Int {
    return when (stateCode) {
        StateCode.AP -> R.drawable.ic_state_ap
        StateCode.TS -> R.drawable.ic_state_ts
        StateCode.TN -> R.drawable.ic_state_tn
        StateCode.KA -> R.drawable.ic_state_ka
        StateCode.KL -> R.drawable.ic_state_kl
        StateCode.MH -> R.drawable.ic_state_mh
        StateCode.GJ -> R.drawable.ic_state_gj
        StateCode.GA -> R.drawable.ic_state_ga
        StateCode.RJ -> R.drawable.ic_state_rj
        StateCode.MP -> R.drawable.ic_state_mp
        StateCode.CG -> R.drawable.ic_state_cg
        StateCode.UP -> R.drawable.ic_state_up
        StateCode.UK -> R.drawable.ic_state_uk
        StateCode.HP -> R.drawable.ic_state_hp
        StateCode.PB -> R.drawable.ic_state_pb
        StateCode.HR -> R.drawable.ic_state_hr
        StateCode.BR -> R.drawable.ic_state_br
        StateCode.JH -> R.drawable.ic_state_jh
        StateCode.WB -> R.drawable.ic_state_wb
        StateCode.OD -> R.drawable.ic_state_od
        StateCode.AS -> R.drawable.ic_state_as
        StateCode.TR -> R.drawable.ic_state_tr
        StateCode.MN -> R.drawable.ic_state_mn
        StateCode.AR -> R.drawable.ic_state_ar
        StateCode.ML -> R.drawable.ic_state_ml
        StateCode.MZ -> R.drawable.ic_state_mz
        StateCode.NL -> R.drawable.ic_state_nl
        StateCode.SK -> R.drawable.ic_state_sk
        StateCode.DL -> R.drawable.ic_state_dl
        StateCode.JK -> R.drawable.ic_state_jk
        StateCode.LA -> R.drawable.ic_state_la
        StateCode.CH -> R.drawable.ic_state_ch
        StateCode.PY -> R.drawable.ic_state_py
        StateCode.DN -> R.drawable.ic_state_dn
        StateCode.AN -> R.drawable.ic_state_an
        StateCode.LD -> R.drawable.ic_state_ld
    }
}

@DrawableRes
fun getStateIconRes(stateCode: StateCode): Int {
    return getStateIconResOrNull(stateCode)
}

@Composable
fun StateBadgeIcon(stateCode: StateCode, contentDescription: String, size: Dp = 44.dp) {
    Image(
        painter = painterResource(id = getStateIconRes(stateCode)),
        contentDescription = contentDescription,
        modifier = Modifier.size(size)
    )
}

private data class RegionSetupLabels(
    val step1Title: String,
    val step1Subtitle: String,
    val searchHint: String,
    val step2Title: String,
    val changeState: String,
    val districtLabel: String,
    val selectDistrictHint: String,
    val selectMandalHint: String,
    val languageLabel: String,
    val switchToEnglishHint: String,
    val confirmLabel: String,
    val cancelLabel: String
)

private fun getSetupLabels(lang: Language): RegionSetupLabels {
    return when (lang) {
        Language.TELUGU -> RegionSetupLabels(
            step1Title = "మీ రాష్ట్రాన్ని ఎంచుకోండి",
            step1Subtitle = "భారతదేశంలోని 36 రాష్ట్రాలు & UTలలో మీ ప్రాంతాన్ని ఎంచుకోండి",
            searchHint = "రాష్ట్రం లేదా UT వెతకండి...",
            step2Title = "ప్రాంతం & భాష నిర్ధారించండి",
            changeState = "రాష్ట్రం మార్చండి",
            districtLabel = "జిల్లా (District)",
            selectDistrictHint = "జిల్లాను ఎంచుకోండి",
            selectMandalHint = "మండలాన్ని ఎంచుకోండి",
            languageLabel = "భాష (Language)",
            switchToEnglishHint = "మీ రాష్ట్ర భాష ఆటోమేటిక్‌గా ఎంచుకోబడింది. ఇంగ్లీష్‌లో చదవాలంటే సెట్టింగ్స్‌లో ఎప్పుడైనా భాష మార్చుకోవచ్చు.",
            confirmLabel = "నిర్ధారించండి & కొనసాగండి",
            cancelLabel = "రద్దు"
        )
        Language.HINDI -> RegionSetupLabels(
            step1Title = "अपना राज्य / UT चुनें",
            step1Subtitle = "अपने क्षेत्र की ताज़ा खबरों के लिए राज्य पर टैप करें",
            searchHint = "राज्य या केंद्र शासित प्रदेश खोजें...",
            step2Title = "क्षेत्र और भाषा चुनें",
            changeState = "राज्य बदलें",
            districtLabel = "जिला (District)",
            selectDistrictHint = "जिला चुनें",
            selectMandalHint = "तहसील / क्षेत्र चुनें",
            languageLabel = "भाषा (Language)",
            switchToEnglishHint = "आपके राज्य की भाषा अपने आप चुनी गई है। यदि आप अंग्रेजी में पढ़ना चाहते हैं, तो सेटिंग्स में कभी भी भाषा बदल सकते हैं।",
            confirmLabel = "पुष्टि करें और आगे बढ़ें",
            cancelLabel = "रद्द करें"
        )
        Language.PUNJABI -> RegionSetupLabels(
            step1Title = "ਆਪਣਾ ਰਾਜ ਚੁਣੋ",
            step1Subtitle = "ਆਪਣੇ ਇਲਾਕੇ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲਈ ਆਪਣਾ ਰਾਜ ਚੁਣੋ",
            searchHint = "ਰਾਜ ਜਾਂ UT ਖੋਜੋ...",
            step2Title = "ਇਲਾਕਾ ਅਤੇ ਭਾਸ਼ਾ ਚੁਣੋ",
            changeState = "ਰਾਜ ਬਦਲੋ",
            districtLabel = "ਜ਼ਿਲ੍ਹਾ (District)",
            selectDistrictHint = "ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ",
            selectMandalHint = "ਤਹਿਸੀਲ ਚੁਣੋ",
            languageLabel = "ਭਾਸ਼ਾ (Language)",
            switchToEnglishHint = "ਤੁਹਾਡੇ ਰਾਜ ਦੀ ਭਾਸ਼ਾ ਆਪਣੇ ਆਪ ਚੁਣੀ ਗਈ ਹੈ। ਜੇ ਤੁਸੀਂ ਅੰਗਰੇਜ਼ੀ ਵਿੱਚ ਪੜ੍ਹਨਾ ਚਾਹੁੰਦੇ ਹੋ, ਤਾਂ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਕਦੇ ਵੀ ਭਾਸ਼ਾ ਬਦਲ ਸਕਦੇ ਹੋ।",
            confirmLabel = "ਪੁਸ਼ਟੀ ਕਰੋ ਅਤੇ ਅੱਗੇ ਵਧੋ",
            cancelLabel = "ਰੱਦ ਕਰੋ"
        )
        Language.GUJARATI -> RegionSetupLabels(
            step1Title = "તમારું રાજ્ય પસંદ કરો",
            step1Subtitle = "તમારા વિસ્તારના સમાચાર માટે રાજ્ય પસંદ કરો",
            searchHint = "રાજ્ય અથવા UT શોધો...",
            step2Title = "વિસ્તાર અને ભાષા પસંદ કરો",
            changeState = "રાજ્ય બદલો",
            districtLabel = "જિલ્લો (District)",
            selectDistrictHint = "જિલ્લો પસંદ કરો",
            selectMandalHint = "તાલુકો પસંદ કરો",
            languageLabel = "ભાષા (Language)",
            switchToEnglishHint = "તમારા રાજ્યની ભાષા આપમેળે પસંદ થઈ છે. જો તમારે અંગ્રેજીમાં વાંચવું હોય, તો સેટિંગ્સમાં ગમે ત્યારે ભાષા બદલી શકો છો.",
            confirmLabel = "પુષ્ટિ કરો અને આગળ વધો",
            cancelLabel = "રદ કરો"
        )
        Language.TAMIL -> RegionSetupLabels(
            step1Title = "உங்கள் மாநிலத்தைத் தேர்ந்தெடுக்கவும்",
            step1Subtitle = "உங்கள் பகுதி செய்திகளுக்கு மாநிலத்தைத் தட்டவும்",
            searchHint = "மாநிலம் அல்லது UT தேடுங்கள்...",
            step2Title = "பகுதி & மொழியை உறுதிசெய்க",
            changeState = "மாநிலத்தை மாற்று",
            districtLabel = "மாவட்டம் (District)",
            selectDistrictHint = "மாவட்டத்தைத் தேர்ந்தெடுக்கவும்",
            selectMandalHint = "வட்டத்தைத் தேர்ந்தெடுக்கவும்",
            languageLabel = "மொழி (Language)",
            switchToEnglishHint = "உங்கள் மாநில மொழி தானாகத் தேர்ந்தெடுக்கப்பட்டது. ஆங்கிலம் வேண்டுமெனில் அமைப்புகளில் (Settings) எப்போது வேண்டுமானாலும் மாற்றலாம்.",
            confirmLabel = "உறுதி செய்து தொடரவும்",
            cancelLabel = "ரத்து"
        )
        Language.KANNADA -> RegionSetupLabels(
            step1Title = "ನಿಮ್ಮ ರಾಜ್ಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
            step1Subtitle = "ನಿಮ್ಮ ಪ್ರದೇಶದ ಸುದ್ದಿಗಳಿಗಾಗಿ ರಾಜ್ಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ",
            searchHint = "ರಾಜ್ಯ ಅಥವಾ UT ಹುಡುಕಿ...",
            step2Title = "ಪ್ರದೇಶ ಮತ್ತು ಭಾಷೆಯನ್ನು ದೃಢೀಕರಿಸಿ",
            changeState = "ರಾಜ್ಯ ಬದಲಾಯಿಸಿ",
            districtLabel = "ಜಿಲ್ಲೆ (District)",
            selectDistrictHint = "ಜಿಲ್ಲೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ",
            selectMandalHint = "ತಾಲೂಕನ್ನು ಆಯ್ಕೆಮಾಡಿ",
            languageLabel = "ಭಾಷೆ (Language)",
            switchToEnglishHint = "ನಿಮ್ಮ ರಾಜ್ಯದ ಭಾಷೆ ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಆಯ್ಕೆಯಾಗಿದೆ. ಇಂಗ್ಲಿಷ್ ಬೇಕಿದ್ದರೆ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಯಾವಾಗ ಬೇಕಾದರೂ ಭಾಷೆ ಬದಲಿಸಬಹುದು.",
            confirmLabel = "ದೃಢೀಕರಿಸಿ & ಮುಂದುವರಿಸಿ",
            cancelLabel = "ರದ್ದು"
        )
        Language.MALAYALAM -> RegionSetupLabels(
            step1Title = "നിങ്ങളുടെ സംസ്ഥാനം തിരഞ്ഞെടുക്കുക",
            step1Subtitle = "പ്രാദേശിക വാർത്തകൾക്കായി സംസ്ഥാനം തിരഞ്ഞെടുക്കുക",
            searchHint = "സംസ്ഥാനം അല്ലെങ്കിൽ UT തിരയുക...",
            step2Title = "പ്രദേശവും ഭാഷയും സ്ഥിരീകരിക്കുക",
            changeState = "സംസ്ഥാനം മാറ്റുക",
            districtLabel = "ജില്ല (District)",
            selectDistrictHint = "ജില്ല തിരഞ്ഞെടുക്കുക",
            selectMandalHint = "താലൂക്ക് തിരഞ്ഞെടുക്കുക",
            languageLabel = "ഭാഷ (Language)",
            switchToEnglishHint = "നിങ്ങളുടെ സംസ്ഥാന ഭാഷ സ്വയമേവ തിരഞ്ഞെടുത്തു. ഇംഗ്ലീഷ് വേണമെങ്കിൽ സെറ്റിംഗ്സിൽ എപ്പോൾ വേണമെങ്കിലും ഭാഷ മാറ്റാം.",
            confirmLabel = "സ്ഥിരീകരിച്ച് തുടരുക",
            cancelLabel = "റദ്ദാക്കുക"
        )
        Language.MARATHI -> RegionSetupLabels(
            step1Title = "तुमचे राज्य निवडा",
            step1Subtitle = "तुमच्या भागातील बातम्यांसाठी राज्य निवडा",
            searchHint = "राज्य किंवा UT शोधा...",
            step2Title = "प्रदेश आणि भाषा निश्चित करा",
            changeState = "राज्य बदला",
            districtLabel = "जिल्हा (District)",
            selectDistrictHint = "जिल्हा निवडा",
            selectMandalHint = "तालुका निवडा",
            languageLabel = "भाषा (Language)",
            switchToEnglishHint = "तुमच्या राज्याची भाषा आपोआप निवडली गेली आहे. इंग्रजी हवी असल्यास तुम्ही सेटिंग्जमध्ये कधीही भाषा बदलू शकता.",
            confirmLabel = "निश्चित करा आणि पुढे जा",
            cancelLabel = "रद्द करा"
        )
        Language.BENGALI -> RegionSetupLabels(
            step1Title = "আপনার রাজ্য নির্বাচন করুন",
            step1Subtitle = "আপনার এলাকার খবরের জন্য রাজ্য নির্বাচন করুন",
            searchHint = "রাজ্য বা UT খুঁজুন...",
            step2Title = "অঞ্চল ও ভাষা নিশ্চিত করুন",
            changeState = "রাজ্য পরিবর্তন করুন",
            districtLabel = "জেলা (District)",
            selectDistrictHint = "জেলা নির্বাচন করুন",
            selectMandalHint = "ব্লক নির্বাচন করুন",
            languageLabel = "ভাষা (Language)",
            switchToEnglishHint = "আপনার রাজ্যের ভাষা স্বয়ংক্রিয়ভাবে নির্বাচিত হয়েছে। ইংরেজি চাইলে সেটিংস থেকে যেকোনো সময় ভাষা পরিবর্তন করতে পারবেন।",
            confirmLabel = "নিশ্চিত করুন ও এগিয়ে যান",
            cancelLabel = "বাতিল"
        )
        Language.ODIA -> RegionSetupLabels(
            step1Title = "ଆପଣଙ୍କ ରାଜ୍ୟ ବାଛନ୍ତୁ",
            step1Subtitle = "ଆପଣଙ୍କ ଅଞ୍ଚଳର ଖବର ପାଇଁ ରାଜ୍ୟ ବାଛନ୍ତୁ",
            searchHint = "ରାଜ୍ୟ କିମ୍ବା UT ଖୋଜନ୍ତୁ...",
            step2Title = "ଅଞ୍ଚଳ ଓ ଭାଷା ନିଶ୍ଚିତ କରନ୍ତୁ",
            changeState = "ରାଜ୍ୟ ବଦଳାନ୍ତୁ",
            districtLabel = "ଜିଲ୍ଲା (District)",
            selectDistrictHint = "ଜିଲ୍ଲା ବାଛନ୍ତୁ",
            selectMandalHint = "ତହସିଲ ବାଛନ୍ତୁ",
            languageLabel = "ଭାଷା (Language)",
            switchToEnglishHint = "ଆପଣଙ୍କ ରାଜ୍ୟର ଭାଷା ସ୍ୱୟଂଚାଳିତ ଭାବେ ବଛାଯାଇଛି। ଇଂରାଜୀ ଚାହୁଁଥିଲେ ସେଟିଂସ୍‌ରେ ଯେକୌଣସି ସମୟରେ ଭାଷା ବଦଳାଇପାରିବେ।",
            confirmLabel = "ନିଶ୍ଚିତ କରନ୍ତୁ ଓ ଆଗକୁ ବଢ଼ନ୍ତୁ",
            cancelLabel = "ବାତିଲ୍"
        )
        Language.ASSAMESE -> RegionSetupLabels(
            step1Title = "আপোনাৰ ৰাজ্য বাছনি কৰক",
            step1Subtitle = "আপোনাৰ অঞ্চলৰ বাতৰিৰ বাবে ৰাজ্য বাছনি কৰক",
            searchHint = "ৰাজ্য বা UT বিচাৰক...",
            step2Title = "অঞ্চল আৰু ভাষা নিশ্চিত কৰক",
            changeState = "ৰাজ্য সলনি কৰক",
            districtLabel = "জিলা (District)",
            selectDistrictHint = "জিলা বাছনি কৰক",
            selectMandalHint = "চক্ৰ বাছনি কৰক",
            languageLabel = "ভাষা (Language)",
            switchToEnglishHint = "আপোনাৰ ৰাজ্যৰ ভাষা স্বয়ংক্ৰিয়ভাৱে বাছনি কৰা হৈছে। ইংৰাজী বিচাৰিলে ছেটিঙত যিকোনো সময়তে ভাষা সলনি কৰিব পাৰে।",
            confirmLabel = "নিশ্চিত কৰক আৰু আগবাঢ়ক",
            cancelLabel = "বাতিল"
        )
        Language.URDU -> RegionSetupLabels(
            step1Title = "اپنی ریاست یا یو ٹی منتخب کریں",
            step1Subtitle = "اپنے علاقے کی تازہ خبروں کے لیے ریاست منتخب کریں",
            searchHint = "ریاست یا یو ٹی تلاش کریں...",
            step2Title = "علاقہ اور زبان کی تصدیق کریں",
            changeState = "ریاست تبدیل کریں",
            districtLabel = "ضلع (District)",
            selectDistrictHint = "ضلع منتخب کریں",
            selectMandalHint = "تحصیل منتخب کریں",
            languageLabel = "زبان (Language)",
            switchToEnglishHint = "آپ کی ریاست کی زبان خودکار طور پر منتخب ہو گئی ہے۔ اگر آپ انگریزی چاہتے ہیں تو سیٹنگز میں کبھی بھی زبان تبدیل کر سکتے ہیں۔",
            confirmLabel = "تصدیق کریں اور آگے بڑھیں",
            cancelLabel = "منسوخ کریں"
        )
        Language.ENGLISH -> RegionSetupLabels(
            step1Title = "Select Your State / UT",
            step1Subtitle = "Choose from all 28 States & 8 Union Territories of India",
            searchHint = "Search state, city, or UT...",
            step2Title = "Select Region & Language",
            changeState = "Change State",
            districtLabel = "District",
            selectDistrictHint = "Select District",
            selectMandalHint = "Select Sub-District",
            languageLabel = "Language",
            switchToEnglishHint = "Your state language is selected by default. You can switch to English or change language anytime in Settings.",
            confirmLabel = "Confirm & Continue",
            cancelLabel = "Cancel"
        )
    }
}

private val REGION_FILTER_TABS = listOf(
    "ALL" to "All (36)",
    "SOUTH" to "South",
    "NORTH" to "North",
    "WEST" to "West & Central",
    "EAST" to "East",
    "NORTHEAST" to "North-East",
    "UT" to "UTs (8)"
)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RegionSetupDialog(
    isMandatory: Boolean,
    initialStateCode: StateCode? = null,
    initialDistrict: String? = null,
    initialMandal: String? = null,
    initialLanguage: Language? = null,
    onCompleted: (StateCode, String, String, Language) -> Unit,
    onDismissRequest: () -> Unit
) {
    val context = LocalContext.current
    val prefs = remember { PreferenceManager.getInstance(context) }

    val resolvedInitialState = remember(initialStateCode, initialDistrict) {
        initialStateCode
            ?: EditionRegistry.resolveStateCode(prefs.selectedState, initialDistrict)
            ?: prefs.getEffectiveStateCode()
    }

    val isFirstInstallSetup = remember(isMandatory) { isMandatory && !prefs.isRegionSetupDone }
    var currentStep by remember { mutableIntStateOf(1) }
    var searchQuery by remember { mutableStateOf("") }
    var activeRegionTab by remember { mutableStateOf("ALL") }
    var selectedState by remember { mutableStateOf(resolvedInitialState) }
    var hasPickedState by remember { mutableStateOf(!isFirstInstallSetup) }
    var selectedLanguage by remember {
        mutableStateOf(
            if (isFirstInstallSetup) Language.ENGLISH
            else EditionRegistry.validateLanguageForState(
                resolvedInitialState,
                initialLanguage ?: prefs.language
            )
        )
    }
    var selectedDistrict by remember {
        val validDistricts = EditionRegistry.EDITIONS[resolvedInitialState]?.districts.orEmpty()
        val candidate = initialDistrict ?: prefs.selectedDistrict
        mutableStateOf(
            if (!isFirstInstallSetup && !candidate.isNullOrBlank() && validDistricts.any { it.equals(candidate, ignoreCase = true) }) {
                validDistricts.first { it.equals(candidate, ignoreCase = true) }
            } else {
                ""
            }
        )
    }
    var selectedMandal by remember {
        mutableStateOf(if (isFirstInstallSetup) "" else (initialMandal ?: prefs.selectedMandal ?: ""))
    }

    var districtExpanded by remember { mutableStateOf(false) }
    var mandalExpanded by remember { mutableStateOf(false) }
    var languageExpanded by remember { mutableStateOf(false) }

    val activeEdition = EditionRegistry.EDITIONS[selectedState] ?: EditionRegistry.EDITIONS[StateCode.TS]!!
    // First-install Step 1 is always displayed in English so users from every Indian state can read it clearly.
    val uiLanguage = if (isFirstInstallSetup && currentStep == 1) Language.ENGLISH else selectedLanguage
    val labels = remember(uiLanguage) { getSetupLabels(uiLanguage) }
    val headlineFont = getHeadlineFontFamily(uiLanguage)
    val bodyFont = getBodyFontFamily(uiLanguage)

    val filteredEditions = remember(searchQuery, activeRegionTab) {
        val q = searchQuery.trim().lowercase()
        EditionRegistry.ALL_EDITIONS_LIST.filter { ed ->
            val matchesRegion = activeRegionTab == "ALL" || ed.stateCode.region == activeRegionTab
            if (!matchesRegion) return@filter false
            if (q.isEmpty()) return@filter true
            ed.nameEn.lowercase().contains(q) ||
                ed.nameNative.lowercase().contains(q) ||
                ed.stateCode.code.lowercase().contains(q) ||
                ed.stateAliases.any { it.lowercase().contains(q) }
        }
    }

    val districtsList = activeEdition.districts
    val mandalsList = remember(selectedState, selectedDistrict) {
        if (selectedDistrict.isBlank()) emptyList()
        else EditionRegistry.getSubDistrictsForDistrict(selectedDistrict, selectedState)
    }

    LaunchedEffect(selectedDistrict, mandalsList) {
        if (selectedMandal.isNotBlank() && mandalsList.isNotEmpty() &&
            mandalsList.none { it.equals(selectedMandal, ignoreCase = true) }
        ) {
            selectedMandal = ""
        }
    }

    val layoutDir = if (uiLanguage.isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr

    Dialog(
        onDismissRequest = { if (!isMandatory) onDismissRequest() },
        properties = DialogProperties(
            dismissOnBackPress = !isMandatory,
            dismissOnClickOutside = !isMandatory,
            usePlatformDefaultWidth = false
        )
    ) {
        CompositionLocalProvider(LocalLayoutDirection provides layoutDir) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth(0.94f)
                    .widthIn(max = 520.dp)
                    .heightIn(max = 700.dp),
                shape = RoundedCornerShape(24.dp),
                color = MaterialTheme.colorScheme.surface,
                tonalElevation = 8.dp
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(20.dp)
                ) {
                    // Header
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            if (currentStep == 2) {
                                IconButton(
                                    onClick = { currentStep = 1 },
                                    modifier = Modifier.size(36.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                        contentDescription = labels.changeState,
                                        tint = MaterialTheme.colorScheme.primary
                                    )
                                }
                            } else {
                                Icon(
                                    imageVector = Icons.Default.LocationOn,
                                    contentDescription = null,
                                    tint = MaterialTheme.colorScheme.primary
                                )
                            }
                            Column {
                                Text(
                                    text = if (currentStep == 1) labels.step1Title else labels.step2Title,
                                    fontFamily = headlineFont,
                                    fontSize = 19.sp,
                                    fontWeight = FontWeight.Normal,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = if (currentStep == 1) labels.step1Subtitle else "${activeEdition.nameNative} (${activeEdition.nameEn})",
                                    fontFamily = bodyFont,
                                    fontSize = 12.sp,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                        if (!isMandatory) {
                            IconButton(onClick = onDismissRequest) {
                                Icon(Icons.Default.Close, contentDescription = labels.cancelLabel)
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    AnimatedContent(targetState = currentStep, label = "region_setup_step") { step ->
                        if (step == 1) {
                            Column(
                                modifier = Modifier.fillMaxWidth(),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                OutlinedTextField(
                                    value = searchQuery,
                                    onValueChange = { searchQuery = it },
                                    singleLine = true,
                                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                                    trailingIcon = {
                                        if (searchQuery.isNotEmpty()) {
                                            IconButton(onClick = { searchQuery = "" }) {
                                                Icon(Icons.Default.Close, contentDescription = null)
                                            }
                                        }
                                    },
                                    placeholder = { Text(labels.searchHint, fontFamily = bodyFont, fontSize = 13.sp) },
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier.fillMaxWidth()
                                )

                                LazyRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    items(REGION_FILTER_TABS) { (key, label) ->
                                        FilterChip(
                                            selected = activeRegionTab == key,
                                            onClick = { activeRegionTab = key },
                                            label = { Text(label, fontSize = 11.sp) }
                                        )
                                    }
                                }

                                // STEP 1: Pan-India 36-Region Grid
                                if (filteredEditions.isEmpty()) {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .heightIn(min = 240.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center
                                    ) {
                                        Text(
                                            text = "No matching State or UT found",
                                            fontFamily = bodyFont,
                                            fontSize = 14.sp,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Spacer(modifier = Modifier.height(8.dp))
                                        TextButton(onClick = {
                                            searchQuery = ""
                                            activeRegionTab = "ALL"
                                        }) {
                                            Text("Reset Search")
                                        }
                                    }
                                } else {
                                    LazyVerticalGrid(
                                        columns = GridCells.Fixed(3),
                                        verticalArrangement = Arrangement.spacedBy(10.dp),
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .heightIn(min = 280.dp, max = 420.dp)
                                    ) {
                                        items(filteredEditions, key = { it.stateCode.code }) { edition ->
                                            val isSelected = hasPickedState && edition.stateCode == selectedState
                                            val stateHeadlineFont = getHeadlineFontFamily(edition.primaryLanguage)
                                            Surface(
                                                shape = RoundedCornerShape(16.dp),
                                                color = if (isSelected) {
                                                    MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
                                                } else {
                                                    MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f)
                                                },
                                                border = BorderStroke(
                                                    width = if (isSelected) 1.8.dp else 1.dp,
                                                    color = if (isSelected) {
                                                        MaterialTheme.colorScheme.primary
                                                    } else {
                                                        MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f)
                                                    }
                                                ),
                                                modifier = Modifier
                                                    .fillMaxWidth()
                                                    .clip(RoundedCornerShape(16.dp))
                                                    .clickable {
                                                        val switched = !hasPickedState || selectedState != edition.stateCode
                                                        hasPickedState = true
                                                        selectedState = edition.stateCode
                                                        selectedLanguage = edition.primaryLanguage
                                                        if (switched) {
                                                            selectedDistrict = ""
                                                            selectedMandal = ""
                                                        }
                                                        currentStep = 2
                                                    }
                                            ) {
                                                Column(
                                                    modifier = Modifier
                                                        .fillMaxWidth()
                                                        .padding(horizontal = 8.dp, vertical = 12.dp),
                                                    horizontalAlignment = Alignment.CenterHorizontally,
                                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                                ) {
                                                    StateBadgeIcon(
                                                        stateCode = edition.stateCode,
                                                        contentDescription = edition.nameEn,
                                                        size = 44.dp
                                                    )
                                                    Text(
                                                        text = edition.nameNative,
                                                        fontFamily = stateHeadlineFont,
                                                        fontSize = 12.sp,
                                                        color = MaterialTheme.colorScheme.onSurface,
                                                        textAlign = TextAlign.Center,
                                                        maxLines = 1,
                                                        overflow = TextOverflow.Ellipsis
                                                    )
                                                    if (edition.nameNative != edition.nameEn) {
                                                        Text(
                                                            text = edition.nameEn,
                                                            fontSize = 10.sp,
                                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                                            textAlign = TextAlign.Center,
                                                            maxLines = 1,
                                                            overflow = TextOverflow.Ellipsis
                                                        )
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        } else {
                            // STEP 2: District -> Sub-District -> Strict State-Bound Language Dropdown
                            val subDistLabel = EditionRegistry.getLocalizedSubDistrictLabel(selectedState, selectedLanguage)
                            val canConfirm = selectedDistrict.isNotBlank() &&
                                (mandalsList.isEmpty() || selectedMandal.isNotBlank())

                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .verticalScroll(rememberScrollState()),
                                verticalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(12.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                                            modifier = Modifier.weight(1f)
                                        ) {
                                            StateBadgeIcon(
                                                stateCode = selectedState,
                                                contentDescription = activeEdition.nameEn,
                                                size = 38.dp
                                            )
                                            Column {
                                                Text(
                                                    text = activeEdition.nameNative,
                                                    fontFamily = getHeadlineFontFamily(activeEdition.primaryLanguage),
                                                    fontSize = 16.sp,
                                                    color = MaterialTheme.colorScheme.onSurface
                                                )
                                                if (activeEdition.nameNative != activeEdition.nameEn) {
                                                    Text(
                                                        text = activeEdition.nameEn,
                                                        fontSize = 12.sp,
                                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                                    )
                                                }
                                            }
                                        }
                                        TextButton(onClick = { currentStep = 1 }) {
                                            Text(
                                                text = labels.changeState,
                                                fontFamily = bodyFont,
                                                fontSize = 12.sp
                                            )
                                        }
                                    }
                                }

                                // 1. District Dropdown
                                ExposedDropdownMenuBox(
                                    expanded = districtExpanded,
                                    onExpandedChange = { districtExpanded = !districtExpanded }
                                ) {
                                    OutlinedTextField(
                                        value = selectedDistrict,
                                        onValueChange = {},
                                        readOnly = true,
                                        label = { Text(labels.districtLabel, fontFamily = bodyFont) },
                                        placeholder = { Text(labels.selectDistrictHint, fontFamily = bodyFont) },
                                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = districtExpanded) },
                                        colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors(),
                                        modifier = Modifier
                                            .menuAnchor()
                                            .fillMaxWidth()
                                    )
                                    ExposedDropdownMenu(
                                        expanded = districtExpanded,
                                        onDismissRequest = { districtExpanded = false }
                                    ) {
                                        districtsList.forEach { district ->
                                            DropdownMenuItem(
                                                text = { Text(district, fontFamily = bodyFont) },
                                                onClick = {
                                                    if (selectedDistrict != district) {
                                                        selectedDistrict = district
                                                        selectedMandal = ""
                                                    }
                                                    districtExpanded = false
                                                }
                                            )
                                        }
                                    }
                                }

                                // 2. Sub-District Dropdown
                                ExposedDropdownMenuBox(
                                    expanded = mandalExpanded,
                                    onExpandedChange = {
                                        if (selectedDistrict.isNotBlank() && mandalsList.isNotEmpty()) {
                                            mandalExpanded = !mandalExpanded
                                        }
                                    }
                                ) {
                                    OutlinedTextField(
                                        value = selectedMandal,
                                        onValueChange = {},
                                        readOnly = true,
                                        enabled = selectedDistrict.isNotBlank() && mandalsList.isNotEmpty(),
                                        label = { Text(subDistLabel, fontFamily = bodyFont) },
                                        placeholder = {
                                            Text(
                                                if (selectedDistrict.isBlank()) labels.selectDistrictHint else labels.selectMandalHint,
                                                fontFamily = bodyFont
                                            )
                                        },
                                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = mandalExpanded) },
                                        colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors(),
                                        modifier = Modifier
                                            .menuAnchor()
                                            .fillMaxWidth()
                                    )
                                    ExposedDropdownMenu(
                                        expanded = mandalExpanded,
                                        onDismissRequest = { mandalExpanded = false }
                                    ) {
                                        mandalsList.forEach { mandal ->
                                            DropdownMenuItem(
                                                text = { Text(mandal, fontFamily = bodyFont) },
                                                onClick = {
                                                    selectedMandal = mandal
                                                    mandalExpanded = false
                                                }
                                            )
                                        }
                                    }
                                }

                                // 3. Language Dropdown (Strictly State-Bound Languages ONLY)
                                ExposedDropdownMenuBox(
                                    expanded = languageExpanded,
                                    onExpandedChange = { languageExpanded = !languageExpanded }
                                ) {
                                    OutlinedTextField(
                                        value = selectedLanguage.displayName,
                                        onValueChange = {},
                                        readOnly = true,
                                        label = { Text(labels.languageLabel, fontFamily = bodyFont) },
                                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = languageExpanded) },
                                        colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors(),
                                        modifier = Modifier
                                            .menuAnchor()
                                            .fillMaxWidth()
                                    )
                                    ExposedDropdownMenu(
                                        expanded = languageExpanded,
                                        onDismissRequest = { languageExpanded = false }
                                    ) {
                                        activeEdition.supportedLanguages.forEach { lang ->
                                            DropdownMenuItem(
                                                text = {
                                                    Row(
                                                        verticalAlignment = Alignment.CenterVertically,
                                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                                    ) {
                                                        Text(
                                                            text = lang.displayName,
                                                            fontFamily = getBodyFontFamily(lang)
                                                        )
                                                        if (lang == selectedLanguage) {
                                                            Icon(
                                                                imageVector = Icons.Default.CheckCircle,
                                                                contentDescription = null,
                                                                tint = MaterialTheme.colorScheme.primary,
                                                                modifier = Modifier.size(16.dp)
                                                            )
                                                        }
                                                    }
                                                },
                                                onClick = {
                                                    selectedLanguage = lang
                                                    languageExpanded = false
                                                }
                                            )
                                        }
                                    }
                                }

                                // Helpful bilingual notice explaining auto state language + English switch in Settings
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.45f),
                                    border = BorderStroke(
                                        width = 1.dp,
                                        color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)
                                    ),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Text(
                                            text = labels.switchToEnglishHint,
                                            fontFamily = bodyFont,
                                            fontSize = 12.sp,
                                            lineHeight = 17.sp,
                                            color = MaterialTheme.colorScheme.onSecondaryContainer
                                        )
                                        if (selectedLanguage != Language.ENGLISH) {
                                            Text(
                                                text = "You can switch to English or change language anytime in Settings.",
                                                fontSize = 11.sp,
                                                lineHeight = 15.sp,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                }

                                Spacer(modifier = Modifier.height(4.dp))

                                Button(
                                    onClick = {
                                        val validLang = prefs.setEdition(
                                            stateCode = selectedState,
                                            district = selectedDistrict,
                                            requestedLanguage = selectedLanguage,
                                            mandal = selectedMandal,
                                            markSetupDone = true
                                        )
                                        onCompleted(selectedState, selectedDistrict, selectedMandal, validLang)
                                    },
                                    enabled = canConfirm,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(50.dp),
                                    shape = RoundedCornerShape(14.dp)
                                ) {
                                    Text(
                                        text = labels.confirmLabel,
                                        fontFamily = headlineFont,
                                        fontSize = 15.sp,
                                        fontWeight = FontWeight.Normal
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
