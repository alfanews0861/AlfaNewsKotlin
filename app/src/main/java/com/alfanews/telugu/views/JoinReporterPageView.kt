package com.alfanews.telugu.views

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.alfanews.telugu.R
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.services.FirebaseFunctionsService
import com.alfanews.telugu.services.FirebaseService
import com.alfanews.telugu.services.RecruitmentApplyPrefill
import com.alfanews.telugu.ui.theme.getBodyFontFamily
import com.alfanews.telugu.ui.theme.getHeadlineFontFamily
import com.alfanews.telugu.utils.Constants
import com.alfanews.telugu.utils.EditionRegistry
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeoutOrNull

private const val WHATSAPP_REPORTERS_GROUP_URL = "https://chat.whatsapp.com/JWPOrEcqM5LEIvQ0k322Hi"
private const val SUPPORT_WHATSAPP_NUMBER = "9173811009"
private const val SUPPORT_WHATSAPP_URL = "https://wa.me/919173811009"

data class SubmissionResult(
    val title: String,
    val message: String,
    val isConflict: Boolean = false,
    val isApproved: Boolean = false
)

private data class ReporterFormStrings(
    val loginRequiredTitle: String,
    val loginRequiredDesc: String,
    val loginButton: String,
    val closeButton: String,
    val pendingTitle: String,
    val pendingDesc: String,
    val rulesTitle: String,
    val rulesSubtitle: String,
    val rule1Title: String,
    val rule1Desc: String,
    val rule2Title: String,
    val rule2Desc: String,
    val rule3Title: String,
    val rule3Desc: String,
    val appFormTitle: String,
    val fullNameLabel: String,
    val fullNameError: String,
    val fullNameField: String,
    val fatherNameLabel: String,
    val fatherNameError: String,
    val fatherNameField: String,
    val phoneLabel: String,
    val phoneError: String,
    val phoneField: String,
    val addressLabel: String,
    val addressError: String,
    val addressField: String,
    val regionDetailsTitle: String,
    val selectStateLabel: String,
    val selectDistrictLabel: String,
    val districtError: String,
    val districtField: String,
    val selectSubDistrictLabel: String,
    val subDistrictError: String,
    val subDistrictField: String,
    val noSubDistrictsAvailable: String,
    val positionLabel: String,
    val defaultPosition: String,
    val categoryLabel: String,
    val categoryError: String,
    val categoryField: String,
    val educationLabel: String,
    val educationError: String,
    val educationField: String,
    val orgLabel: String,
    val orgError: String,
    val orgField: String,
    val additionalMessageLabel: String,
    val messagePlaceholder: String,
    val defaultMessage: String,
    val rulesAgreeCheckbox: String,
    val rulesAgreeError: String,
    val rulesField: String,
    val validationBanner: String,
    val toastFieldPrompt: (String) -> String,
    val submitButton: String,
    val submitFailedToast: String,
    val approvedTitle: String,
    val approvedMessage: (String) -> String,
    val reapplyTitle: String,
    val reapplyMessage: String,
    val conflictTitle: String,
    val conflictMessage: (String, String) -> String,
    val conflictChatText: (String, String) -> String,
    val conflictNotifTitle: String,
    val submittedTitle: String,
    val submittedMessage: String,
    val openChatButton: String,
    val okButton: String,
    val whatsappGroupButton: String,
    val supportHelpText: String,
    val supportWhatsappButton: String,
    val supportCopyToast: String
)

private fun getSubDistrictLabels(stateCode: StateCode, lang: Language): Pair<String, String> {
    val enLabel = EditionRegistry.EDITIONS[stateCode]?.subDistrictLabelEn ?: "Tehsil"
    val localLabel = EditionRegistry.getLocalizedSubDistrictLabel(stateCode, lang)
    return localLabel to enLabel
}

private fun getReporterFormStrings(stateCode: StateCode, lang: Language): ReporterFormStrings {
    val (subLocal, subEn) = getSubDistrictLabels(stateCode, lang)
    return when (lang) {
        Language.HINDI -> ReporterFormStrings(
            loginRequiredTitle = "लॉगिन आवश्यक है",
            loginRequiredDesc = "रिपोर्टर के रूप में आवेदन करने के लिए कृपया अपने मोबाइल नंबर से लॉगिन करें।",
            loginButton = "लॉगिन करें",
            closeButton = "बंद करें (Close)",
            pendingTitle = "समीक्षा में है (PENDING)",
            pendingDesc = "आपने पहले ही एक आवेदन जमा कर दिया है। हमारी संपादकीय टीम शीघ्र ही इसकी समीक्षा करेगी।",
            rulesTitle = "रिपोर्टर दिशानिर्देश",
            rulesSubtitle = "अल्फा न्यूज़ रिपोर्टर बनने के लिए कृपया निम्नलिखित नियमों का पालन करें:",
            rule1Title = "प्रतिदिन कम से कम एक खबर",
            rule1Desc = "नियमित रूप से समाचार भेजें। आपकी $subLocal से प्रतिदिन कम से कम एक स्थानीय खबर अनिवार्य है।",
            rule2Title = "त्वरित और सटीक जानकारी",
            rule2Desc = "ताज़ा और प्रमाणिक स्थानीय समाचार जल्द से जल्द पाठकों तक पहुंचाएं।",
            rule3Title = "गुणवत्ता और संपादकीय अधिकार",
            rule3Desc = "यदि नियमित और गुणवत्तापूर्ण समाचार नहीं भेजे जाते हैं, तो संपादकीय डेस्क को अन्य रिपोर्टर नियुक्त करने का अधिकार होगा।",
            appFormTitle = "रिपोर्टर आवेदन फॉर्म",
            fullNameLabel = "पूरा नाम (Full Name) *",
            fullNameError = "कृपया कम से कम 3 अक्षरों का पूरा नाम दर्ज करें",
            fullNameField = "पूरा नाम",
            fatherNameLabel = "पिता का नाम (Father's Name) *",
            fatherNameError = "कृपया कम से कम 3 अक्षरों का पिता का नाम दर्ज करें",
            fatherNameField = "पिता का नाम",
            phoneLabel = "मोबाइल नंबर (10 अंक) *",
            phoneError = "कृपया वैध 10 अंकों का मोबाइल नंबर दर्ज करें (6-9 से शुरू)",
            phoneField = "10 अंकों का मोबाइल नंबर",
            addressLabel = "पूरा पता (Address) *",
            addressError = "कृपया कम से कम 6 अक्षरों का पूरा पता दर्ज करें",
            addressField = "पूरा पता",
            regionDetailsTitle = "क्षेत्र विवरण (Region Details)",
            selectStateLabel = "राज्य चुनें (State) *",
            selectDistrictLabel = "जिला चुनें (District) *",
            districtError = "कृपया जिला चुनें",
            districtField = "जिला",
            selectSubDistrictLabel = "$subLocal चुनें ($subEn) *",
            subDistrictError = "कृपया $subLocal चुनें",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "कोई $subLocal उपलब्ध नहीं है",
            positionLabel = "पद (Position)",
            defaultPosition = "$subLocal रिपोर्टर ($subEn Reporter)",
            categoryLabel = "रुचि की श्रेणी (Category) *",
            categoryError = "कृपया रुचि की श्रेणी दर्ज करें",
            categoryField = "रुचि की श्रेणी",
            educationLabel = "शैक्षणिक योग्यता (Education) *",
            educationError = "कृपया शैक्षणिक योग्यता दर्ज करें",
            educationField = "शैक्षणिक योग्यता",
            orgLabel = "वर्तमान संस्था / पेशा *",
            orgError = "कृपया वर्तमान संस्था या पेशा दर्ज करें",
            orgField = "वर्तमान संस्था / पेशा",
            additionalMessageLabel = "अतिरिक्त संदेश (वैकल्पिक / Optional)",
            messagePlaceholder = "आपका अनुभव या कोई अन्य जानकारी लिखें...",
            defaultMessage = "मैं अल्फा न्यूज़ रिपोर्टर के रूप में काम करने का इच्छुक हूँ",
            rulesAgreeCheckbox = "मैंने ऊपर दिए गए सभी नियम पढ़ लिए हैं और उनसे पूरी तरह सहमत हूँ।",
            rulesAgreeError = "कृपया ऊपर दिए गए नियमों को पढ़कर सहमति दें *",
            rulesField = "नियमों की सहमति",
            validationBanner = "कृपया लाल रंग से चिह्नित सभी आवश्यक विवरण सही से भरें।",
            toastFieldPrompt = { field -> "कृपया $field सही से दर्ज करें" },
            submitButton = "आवेदन जमा करें",
            submitFailedToast = "आवेदन जमा करने में समस्या आई। कृपया पुनः प्रयास करें।",
            approvedTitle = "बधाई हो! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal के लिए आपका आवेदन स्वीकृत हो गया है। अब आप अल्फा न्यूज़ के अधिकृत रिपोर्टर हैं!" },
            reapplyTitle = "समीक्षा में है ⏳",
            reapplyMessage = "आपका पुनः आवेदन सफलतापूर्वक जमा हो गया है। हमारी संपादकीय टीम शीघ्र ही इसकी समीक्षा करेगी।",
            conflictTitle = "समीक्षा में है ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal में पहले से ही एक सक्रिय रिपोर्टर$repInfo कार्यरत हैं। इसलिए आपका आवेदन संपादकीय डेस्क की विशेष समीक्षा के लिए भेजा गया है।\n\nआपको एडिटोरियल डेस्क से संदेश भेजा गया है। आप चैट खोलकर सीधे संपर्क कर सकते हैं।" },
            conflictChatText = { name, mandal -> "नमस्ते ${name.ifEmpty { "मित्र" }}, आपके चुने हुए $mandal $subLocal में पहले से ही एक सक्रिय रिपोर्टर कार्यरत हैं।\n\nइसलिए आपका आवेदन संपादकीय डेस्क की विशेष समीक्षा के लिए भेजा गया है। हमारी टीम जांच कर शीघ्र ही आपसे संपर्क करेगी। आप यहीं सीधे संदेश भेज सकते हैं। धन्यवाद!" },
            conflictNotifTitle = "आपका आवेदन समीक्षा में है ⏳",
            submittedTitle = "आवेदन प्राप्त हुआ",
            submittedMessage = "आपका आवेदन सफलतापूर्वक प्राप्त हो गया है। हमारी टीम आपके $subLocal विवरण की जांच कर शीघ्र संपर्क करेगी।",
            openChatButton = "एडिटोरियल डेस्क चैट",
            okButton = "ठीक है (OK)",
            whatsappGroupButton = "WhatsApp ग्रुप में जुड़ें",
            supportHelpText = "यदि कोई तकनीकी समस्या हो तो $SUPPORT_WHATSAPP_NUMBER पर WhatsApp संदेश भेजें। कृपया इस नंबर को सेव कर लें।",
            supportWhatsappButton = "WhatsApp सहायता ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER कॉपी हो गया। कृपया नंबर सेव करें।"
        )
        Language.PUNJABI -> ReporterFormStrings(
            loginRequiredTitle = "ਲੌਗਇਨ ਜ਼ਰੂਰੀ ਹੈ",
            loginRequiredDesc = "ਰਿਪੋਰਟਰ ਵਜੋਂ ਅਰਜ਼ੀ ਦੇਣ ਲਈ ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੇ ਮੋਬਾਈਲ ਨੰਬਰ ਨਾਲ ਲੌਗਇਨ ਕਰੋ।",
            loginButton = "ਲੌਗਇਨ ਕਰੋ",
            closeButton = "ਬੰਦ ਕਰੋ (Close)",
            pendingTitle = "ਸਮੀਖਿਆ ਅਧੀਨ ਹੈ (PENDING)",
            pendingDesc = "ਤੁਸੀਂ ਪਹਿਲਾਂ ਹੀ ਅਰਜ਼ੀ ਜਮ੍ਹਾਂ ਕਰ ਚੁੱਕੇ ਹੋ। ਸਾਡੀ ਸੰਪਾਦਕੀ ਟੀਮ ਜਲਦੀ ਹੀ ਇਸਦੀ ਸਮੀਖਿਆ ਕਰੇਗੀ।",
            rulesTitle = "ਰਿਪੋਰਟਰ ਨਿਯਮ",
            rulesSubtitle = "ਅਲਫ਼ਾ ਨਿਊਜ਼ ਰਿਪੋਰਟਰ ਬਣਨ ਲਈ ਕਿਰਪਾ ਕਰਕੇ ਹੇਠ ਲਿਖੇ ਨਿਯਮਾਂ ਦੀ ਪਾਲਣਾ ਕਰੋ:",
            rule1Title = "ਹਰ ਰੋਜ਼ ਘੱਟੋ-ਘੱਟ ਇੱਕ ਖ਼ਬਰ",
            rule1Desc = "ਨਿਯਮਤ ਤੌਰ 'ਤੇ ਖ਼ਬਰਾਂ ਭੇਜੋ। ਤੁਹਾਡੀ $subLocal ਤੋਂ ਹਰ ਰੋਜ਼ ਘੱਟੋ-ਘੱਟ ਇੱਕ ਸਥਾਨਕ ਖ਼ਬਰ ਜ਼ਰੂਰੀ ਹੈ।",
            rule2Title = "ਤੇਜ਼ ਅਤੇ ਸਹੀ ਜਾਣਕਾਰੀ",
            rule2Desc = "ਤਾਜ਼ਾ ਅਤੇ ਭਰੋਸੇਯੋਗ ਸਥਾਨਕ ਖ਼ਬਰਾਂ ਜਲਦੀ ਤੋਂ ਜਲਦੀ ਪਾਠਕਾਂ ਤੱਕ ਪਹੁੰਚਾਓ।",
            rule3Title = "ਗੁਣਵੱਤਾ ਅਤੇ ਸੰਪਾਦਕੀ ਅਧਿਕਾਰ",
            rule3Desc = "ਜੇਕਰ ਨਿਯਮਤ ਅਤੇ ਗੁਣਵੱਤਾ ਭਰਪੂਰ ਖ਼ਬਰਾਂ ਨਹੀਂ ਭੇਜੀਆਂ ਜਾਂਦੀਆਂ, ਤਾਂ ਸੰਪਾਦਕੀ ਡੈਸਕ ਕੋਲ ਹੋਰ ਰਿਪੋਰਟਰ ਨਿਯੁਕਤ ਕਰਨ ਦਾ ਅਧਿਕਾਰ ਹੋਵੇਗਾ।",
            appFormTitle = "ਰਿਪੋਰਟਰ ਅਰਜ਼ੀ ਫਾਰਮ",
            fullNameLabel = "ਪੂਰਾ ਨਾਮ (Full Name) *",
            fullNameError = "ਕਿਰਪਾ ਕਰਕੇ ਘੱਟੋ-ਘੱਟ 3 ਅੱਖਰਾਂ ਦਾ ਪੂਰਾ ਨਾਮ ਦਰਜ ਕਰੋ",
            fullNameField = "ਪੂਰਾ ਨਾਮ",
            fatherNameLabel = "ਪਿਤਾ ਦਾ ਨਾਮ (Father's Name) *",
            fatherNameError = "ਕਿਰਪਾ ਕਰਕੇ ਘੱਟੋ-ਘੱਟ 3 ਅੱਖਰਾਂ ਦਾ ਪਿਤਾ ਦਾ ਨਾਮ ਦਰਜ ਕਰੋ",
            fatherNameField = "ਪਿਤਾ ਦਾ ਨਾਮ",
            phoneLabel = "ਫ਼ੋਨ ਨੰਬਰ (10 ਅੰਕ) *",
            phoneError = "ਕਿਰਪਾ ਕਰਕੇ ਸਹੀ 10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ ਦਰਜ ਕਰੋ (6-9 ਤੋਂ ਸ਼ੁਰੂ)",
            phoneField = "10 ਅੰਕਾਂ ਦਾ ਮੋਬਾਈਲ ਨੰਬਰ",
            addressLabel = "ਪੂਰਾ ਪਤਾ (Address) *",
            addressError = "ਕਿਰਪਾ ਕਰਕੇ ਘੱਟੋ-ਘੱਟ 6 ਅੱਖਰਾਂ ਦਾ ਪੂਰਾ ਪਤਾ ਦਰਜ ਕਰੋ",
            addressField = "ਪੂਰਾ ਪਤਾ",
            regionDetailsTitle = "ਖੇਤਰ ਵੇਰਵੇ (Region Details)",
            selectStateLabel = "ਰਾਜ ਚੁਣੋ (State) *",
            selectDistrictLabel = "ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ (District) *",
            districtError = "ਕਿਰਪਾ ਕਰਕੇ ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ",
            districtField = "ਜ਼ਿਲ੍ਹਾ",
            selectSubDistrictLabel = "$subLocal ਚੁਣੋ ($subEn) *",
            subDistrictError = "ਕਿਰਪਾ ਕਰਕੇ $subLocal ਚੁਣੋ",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "ਕੋਈ $subLocal ਉਪਲਬਧ ਨਹੀਂ ਹੈ",
            positionLabel = "ਅਹੁਦਾ (Position)",
            defaultPosition = "$subLocal ਰਿਪੋਰਟਰ ($subEn Reporter)",
            categoryLabel = "ਦਿਲਚਸਪੀ ਵਾਲੀ ਸ਼੍ਰੇਣੀ *",
            categoryError = "ਕਿਰਪਾ ਕਰਕੇ ਦਿਲਚਸਪੀ ਵਾਲੀ ਸ਼੍ਰੇਣੀ ਦਰਜ ਕਰੋ",
            categoryField = "ਦਿਲਚਸਪੀ ਵਾਲੀ ਸ਼੍ਰੇਣੀ",
            educationLabel = "ਵਿਦਿਅਕ ਯੋਗਤਾ *",
            educationError = "ਕਿਰਪਾ ਕਰਕੇ ਵਿਦਿਅਕ ਯੋਗਤਾ ਦਰਜ ਕਰੋ",
            educationField = "ਵਿਦਿਅਕ ਯੋਗਤਾ",
            orgLabel = "ਮੌਜੂਦਾ ਸੰਸਥਾ / ਪੇਸ਼ਾ *",
            orgError = "ਕਿਰਪਾ ਕਰਕੇ ਮੌਜੂਦਾ ਸੰਸਥਾ ਜਾਂ ਪੇਸ਼ਾ ਦਰਜ ਕਰੋ",
            orgField = "ਮੌਜੂਦਾ ਸੰਸਥਾ / ਪੇਸ਼ਾ",
            additionalMessageLabel = "ਵਾਧੂ ਸੁਨੇਹਾ (ਵਿਕਲਪਿਕ / Optional)",
            messagePlaceholder = "ਤੁਹਾਡਾ ਤਜਰਬਾ ਜਾਂ ਹੋਰ ਜਾਣਕਾਰੀ ਲਿਖੋ...",
            defaultMessage = "ਮੈਂ ਅਲਫ਼ਾ ਨਿਊਜ਼ ਰਿਪੋਰਟਰ ਵਜੋਂ ਕੰਮ ਕਰਨ ਦਾ ਚਾਹਵਾਨ ਹਾਂ",
            rulesAgreeCheckbox = "ਮੈਂ ਉੱਪਰ ਦਿੱਤੇ ਸਾਰੇ ਨਿਯਮ ਪੜ੍ਹ ਲਏ ਹਨ ਅਤੇ ਪੂਰੀ ਤਰ੍ਹਾਂ ਸਹਿਮਤ ਹਾਂ।",
            rulesAgreeError = "ਕਿਰਪਾ ਕਰਕੇ ਉੱਪਰ ਦਿੱਤੇ ਨਿਯਮਾਂ ਨਾਲ ਸਹਿਮਤੀ ਦਿਓ *",
            rulesField = "ਨਿਯਮਾਂ ਦੀ ਸਹਿਮਤੀ",
            validationBanner = "ਕਿਰਪਾ ਕਰਕੇ ਲਾਲ ਰੰਗ ਵਿੱਚ ਦਿਖਾਏ ਗਏ ਸਾਰੇ ਵੇਰਵੇ ਸਹੀ ਢੰਗ ਨਾਲ ਭਰੋ।",
            toastFieldPrompt = { field -> "ਕਿਰਪਾ ਕਰਕੇ $field ਸਹੀ ਢੰਗ ਨਾਲ ਦਰਜ ਕਰੋ" },
            submitButton = "ਅਰਜ਼ੀ ਜਮ੍ਹਾਂ ਕਰੋ",
            submitFailedToast = "ਅਰਜ਼ੀ ਜਮ੍ਹਾਂ ਕਰਨ ਵਿੱਚ ਸਮੱਸਿਆ ਆਈ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।",
            approvedTitle = "ਵਧਾਈਆਂ! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal ਲਈ ਤੁਹਾਡੀ ਅਰਜ਼ੀ ਮਨਜ਼ੂਰ ਹੋ ਗਈ ਹੈ। ਤੁਸੀਂ ਹੁਣ ਅਲਫ਼ਾ ਨਿਊਜ਼ ਦੇ ਰਿਪੋਰਟਰ ਵਜੋਂ ਨਿਯੁਕਤ ਹੋ ਗਏ ਹੋ!" },
            reapplyTitle = "ਸਮੀਖਿਆ ਅਧੀਨ ਹੈ ⏳",
            reapplyMessage = "ਤੁਹਾਡੀ ਮੁੜ-ਅਰਜ਼ੀ ਸਫਲਤਾਪੂਰਵਕ ਜਮ੍ਹਾਂ ਹੋ ਗਈ ਹੈ। ਸਾਡੀ ਸੰਪਾਦਕੀ ਟੀਮ ਜਲਦੀ ਹੀ ਸਮੀਖਿਆ ਕਰੇਗੀ।",
            conflictTitle = "ਸਮੀਖਿਆ ਅਧੀਨ ਹੈ ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal ਵਿੱਚ ਪਹਿਲਾਂ ਹੀ ਇੱਕ ਸਰਗਰਮ ਰਿਪੋਰਟਰ$repInfo ਮੌਜੂਦ ਹਨ। ਇਸ ਲਈ ਤੁਹਾਡੀ ਅਰਜ਼ੀ ਸੰਪਾਦਕੀ ਡੈਸਕ ਦੀ ਵਿਸ਼ੇਸ਼ ਸਮੀਖਿਆ ਲਈ ਭੇਜੀ ਗਈ ਹੈ।\n\nਤੁਹਾਨੂੰ ਐਡੀਟੋਰੀਅਲ ਡੈਸਕ ਤੋਂ ਸੁਨੇਹਾ ਭੇਜਿਆ ਗਿਆ ਹੈ। ਤੁਸੀਂ ਚੈਟ ਖੋਲ੍ਹ ਕੇ ਜਵਾਬ ਦੇ ਸਕਦੇ ਹੋ।" },
            conflictChatText = { name, mandal -> "ਸਤ ਸ੍ਰੀ ਅਕਾਲ ${name.ifEmpty { "ਮਿੱਤਰ" }}, ਤੁਹਾਡੀ ਚੁਣੀ $mandal $subLocal ਵਿੱਚ ਪਹਿਲਾਂ ਹੀ ਇੱਕ ਸਰਗਰਮ ਰਿਪੋਰਟਰ ਮੌਜੂਦ ਹਨ।\n\nਇਸ ਲਈ ਤੁਹਾਡੀ ਅਰਜ਼ੀ ਵਿਸ਼ੇਸ਼ ਸਮੀਖਿਆ ਲਈ ਭੇਜੀ ਗਈ ਹੈ। ਸਾਡੀ ਸੰਪਾਦਕੀ ਟੀਮ ਜਲਦੀ ਹੀ ਤੁਹਾਡੇ ਨਾਲ ਸੰਪਰਕ ਕਰੇਗੀ। ਧੰਨਵਾਦ!" },
            conflictNotifTitle = "ਤੁਹਾਡੀ ਅਰਜ਼ੀ ਸਮੀਖਿਆ ਅਧੀਨ ਹੈ ⏳",
            submittedTitle = "ਅਰਜ਼ੀ ਪ੍ਰਾਪਤ ਹੋਈ",
            submittedMessage = "ਤੁਹਾਡੀ ਅਰਜ਼ੀ ਸਫਲਤਾਪੂਰਵਕ ਪ੍ਰਾਪਤ ਹੋ ਗਈ ਹੈ। ਸਾਡੀ ਟੀਮ ਤੁਹਾਡੇ $subLocal ਵੇਰਵਿਆਂ ਦੀ ਜਾਂਚ ਕਰਕੇ ਜਲਦੀ ਸੰਪਰਕ ਕਰੇਗੀ।",
            openChatButton = "ਐਡੀਟੋਰੀਅਲ ਡੈਸਕ ਚੈਟ",
            okButton = "ਠੀਕ ਹੈ (OK)",
            whatsappGroupButton = "WhatsApp ਗਰੁੱਪ ਵਿੱਚ ਸ਼ਾਮਲ ਹੋਵੋ",
            supportHelpText = "ਜੇਕਰ ਕੋਈ ਤਕਨੀਕੀ ਸਮੱਸਿਆ ਆਵੇ ਤਾਂ $SUPPORT_WHATSAPP_NUMBER 'ਤੇ WhatsApp ਸੁਨੇਹਾ ਭੇਜੋ। ਕਿਰਪਾ ਕਰਕੇ ਇਸ ਨੰਬਰ ਨੂੰ ਸੇਵ ਕਰ ਲਓ।",
            supportWhatsappButton = "WhatsApp ਸਹਾਇਤਾ ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER ਕਾਪੀ ਹੋ ਗਿਆ। ਕਿਰਪਾ ਕਰਕੇ ਨੰਬਰ ਸੇਵ ਕਰੋ।"
        )
        Language.GUJARATI -> ReporterFormStrings(
            loginRequiredTitle = "લોગિન જરૂરી છે",
            loginRequiredDesc = "રિપોર્ટર તરીકે અરજી કરવા માટે કૃપા કરીને તમારા મોબાઇલ નંબરથી લોગિન કરો.",
            loginButton = "લોગિન કરો",
            closeButton = "બંધ કરો (Close)",
            pendingTitle = "સમીક્ષા હેઠળ છે (PENDING)",
            pendingDesc = "તમે પહેલેથી જ એક અરજી સબમિટ કરી છે. અમારી સંપાદકીય ટીમ ટૂંક સમયમાં તેની સમીક્ષા કરશે.",
            rulesTitle = "રિપોર્ટર નિયમો",
            rulesSubtitle = "આલ્ફા ન્યૂઝ રિપોર્ટર બનવા માટે કૃપા કરીને નીચેના નિયમોનું પાલન કરો:",
            rule1Title = "દરરોજ ઓછામાં ઓછા એક સમાચાર",
            rule1Desc = "નિયમિતપણે સમાચાર મોકલો. તમારા $subLocal ના દરરોજ ઓછામાં ઓછા એક સ્થાનિક સમાચાર ફરજિયાત છે.",
            rule2Title = "ઝડપી અને સચોટ માહિતી",
            rule2Desc = "તાજા અને વિશ્વસનીય સ્થાનિક સમાચાર વહેલી તકે વાચકો સુધી પહોંચાડો.",
            rule3Title = "ગુણવત્તા અને સંપાદકીય અધિકાર",
            rule3Desc = "જો નિયમિત અને ગુણવત્તાયુક્ત સમાચાર ન મોકલવામાં આવે તો સંપાદકીય ડેસ્કને અન્ય રિપોર્ટર નિયુક્ત કરવાનો અધિકાર રહેશે.",
            appFormTitle = "રિપોર્ટર અરજી ફોર્મ",
            fullNameLabel = "પૂરું નામ (Full Name) *",
            fullNameError = "કૃપા કરીને ઓછામાં ઓછા 3 અક્ષરોનું પૂરું નામ દાખલ કરો",
            fullNameField = "પૂરું નામ",
            fatherNameLabel = "પિતાનું નામ (Father's Name) *",
            fatherNameError = "કૃપા કરીને ઓછામાં ઓછા 3 અક્ષરોનું પિતાનું નામ દાખલ કરો",
            fatherNameField = "પિતાનું નામ",
            phoneLabel = "ફોન નંબર (10 અંક) *",
            phoneError = "કૃપા કરીને માન્ય 10 અંકનો મોબાઇલ નંબર દાખલ કરો (6-9 થી શરૂ)",
            phoneField = "10 અંકનો મોબાઇલ નંબર",
            addressLabel = "પૂરું સરનામું (Address) *",
            addressError = "કૃપા કરીને ઓછામાં ઓછા 6 અક્ષરોનું સરનામું દાખલ કરો",
            addressField = "પૂરું સરનામું",
            regionDetailsTitle = "વિસ્તારની વિગતો (Region Details)",
            selectStateLabel = "રાજ્ય પસંદ કરો (State) *",
            selectDistrictLabel = "જિલ્લો પસંદ કરો (District) *",
            districtError = "કૃપા કરીને જિલ્લો પસંદ કરો",
            districtField = "જિલ્લો",
            selectSubDistrictLabel = "$subLocal પસંદ કરો ($subEn) *",
            subDistrictError = "કૃપા કરીને $subLocal પસંદ કરો",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "કોઈ $subLocal ઉપલબ્ધ નથી",
            positionLabel = "હોદ્દો (Position)",
            defaultPosition = "$subLocal રિપોર્ટર ($subEn Reporter)",
            categoryLabel = "રસની શ્રેણી *",
            categoryError = "કૃપા કરીને રસની શ્રેણી દાખલ કરો",
            categoryField = "રસની શ્રેણી",
            educationLabel = "શૈક્ષણિક લાયકાત *",
            educationError = "કૃપા કરીને શૈક્ષણિક લાયકાત દાખલ કરો",
            educationField = "શૈક્ષણિક લાયકાત",
            orgLabel = "વર્તમાન સંસ્થા / વ્યવસાય *",
            orgError = "કૃપા કરીને વર્તમાન સંસ્થા અથવા વ્યવસાય દાખલ કરો",
            orgField = "વર્તમાન સંસ્થા / વ્યવસાય",
            additionalMessageLabel = "વધારાનો સંદેશ (વૈકલ્પિક / Optional)",
            messagePlaceholder = "તમારો અનુભવ અથવા અન્ય વિગતો લખો...",
            defaultMessage = "હું આલ્ફા ન્યૂઝ રિપોર્ટર તરીકે કામ કરવા ઉત્સુક છું",
            rulesAgreeCheckbox = "મેં ઉપરના તમામ નિયમો વાંચ્યા છે અને સંપૂર્ણપણે સંમત છું.",
            rulesAgreeError = "કૃપા કરીને ઉપરના નિયમો વાંચીને સંમતિ આપો *",
            rulesField = "નિયમોની સંમતિ",
            validationBanner = "કૃપા કરીને લાલ રંગમાં દર્શાવેલ તમામ જરૂરી વિગતો યોગ્ય રીતે ભરો.",
            toastFieldPrompt = { field -> "કૃપા કરીને $field યોગ્ય રીતે દાખલ કરો" },
            submitButton = "અરજી સબમિટ કરો",
            submitFailedToast = "અરજી સબમિટ કરવામાં સમસ્યા આવી. કૃપા કરીને ફરી પ્રયાસ કરો.",
            approvedTitle = "અભિનંદન! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal માટે તમારી અરજી મંજૂર થઈ ગઈ છે. હવે તમે આલ્ફા ન્યૂઝના અધિકૃત રિપોર્ટર છો!" },
            reapplyTitle = "સમીક્ષા હેઠળ છે ⏳",
            reapplyMessage = "તમારી પુનઃ અરજી સફળતાપૂર્વક સબમિટ થઈ ગઈ છે. અમારી સંપાદકીય ટીમ ટૂંક સમયમાં સમીક્ષા કરશે.",
            conflictTitle = "સમીક્ષા હેઠળ છે ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal માં પહેલેથી જ સક્રિય રિપોર્ટર$repInfo કાર્યરત છે. તેથી તમારી અરજી સંપાદકીય ડેસ્કની વિશેષ સમીક્ષા માટે મોકલવામાં આવી છે.\n\nતમને એડિટોરિયલ ડેસ્ક તરફથી સંદેશ મોકલવામાં આવ્યો છે. તમે ચેટ ખોલીને જવાબ આપી શકો છો." },
            conflictChatText = { name, mandal -> "નમસ્તે ${name.ifEmpty { "મિત્ર" }}, તમારા પસંદ કરેલા $mandal $subLocal માં પહેલેથી જ એક સક્રિય રિપોર્ટર કાર્યરત છે.\n\nતેથી તમારી અરજી વિશેષ સમીક્ષા માટે મોકલવામાં આવી છે. અમારી સંપાદકીય ટીમ ટૂંક સમયમાં તમારો સંપર્ક કરશે. આભાર!" },
            conflictNotifTitle = "તમારી અરજી સમીક્ષા હેઠળ છે ⏳",
            submittedTitle = "અરજી પ્રાપ્ત થઈ",
            submittedMessage = "તમારી અરજી સફળતાપૂર્વક મળી ગઈ છે. અમારી ટીમ તમારા $subLocal ની વિગતો તપાસીને ટૂંક સમયમાં સંપર્ક કરશે.",
            openChatButton = "એડિટોરિયલ ડેસ્ક ચેટ",
            okButton = "બરાબર (OK)",
            whatsappGroupButton = "WhatsApp ગ્રુપમાં જોડાઓ",
            supportHelpText = "જો કોઈ તકનીકી સમસ્યા હોય તો $SUPPORT_WHATSAPP_NUMBER પર WhatsApp સંદેશ મોકલો. કૃપા કરીને આ નંબર સેવ કરી લો.",
            supportWhatsappButton = "WhatsApp સહાય ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER કોપી થયો. કૃપા કરીને નંબર સેવ કરો."
        )
        Language.TAMIL -> ReporterFormStrings(
            loginRequiredTitle = "உள்நுழைவு தேவை",
            loginRequiredDesc = "செய்தியாளராக விண்ணப்பிக்க உங்கள் மொபைல் எண்ணுடன் உள்நுழையவும்.",
            loginButton = "உள்நுழையவும்",
            closeButton = "மூடு (Close)",
            pendingTitle = "பரிசீலனையில் உள்ளது (PENDING)",
            pendingDesc = "நீங்கள் ஏற்கனவே விண்ணப்பித்துள்ளீர்கள். எங்கள் ஆசிரியர் குழு விரைவில் பரிசீலிக்கும்.",
            rulesTitle = "செய்தியாளர் விதிமுறைகள்",
            rulesSubtitle = "ஆல்பா நியூஸ் செய்தியாளராக சேர கீழ்க்கண்ட விதிமுறைகளைப் பின்பற்றவும்:",
            rule1Title = "தினமும் குறைந்தது ஒரு செய்தி",
            rule1Desc = "தொடர்ந்து உள்ளூர் செய்திகளை அனுப்ப வேண்டும். உங்கள் $subLocal பகுதியில் இருந்து தினமும் குறைந்தது ஒரு செய்தி அவசியம்.",
            rule2Title = "விரைவான மற்றும் துல்லியமான தகவல்",
            rule2Desc = "உண்மையான, சரிபார்க்கப்பட்ட உள்ளூர் செய்திகளை வாசகர்களுக்கு உடனுக்குடன் வழங்க வேண்டும்.",
            rule3Title = "தரம் மற்றும் ஆசிரியர் குழு உரிமை",
            rule3Desc = "தொடர்ச்சியான மற்றும் தரமான செய்திகள் வழங்கப்படாவிட்டால், வேறு செய்தியாளரை நியமிக்கும் உரிமை ஆசிரியர் குழுவுக்கு உண்டு.",
            appFormTitle = "செய்தியாளர் விண்ணப்பப் படிவம்",
            fullNameLabel = "முழுப் பெயர் (Full Name) *",
            fullNameError = "குறைந்தது 3 எழுத்துகளில் முழுப் பெயரை உள்ளிடவும்",
            fullNameField = "முழுப் பெயர்",
            fatherNameLabel = "தந்தையின் பெயர் (Father's Name) *",
            fatherNameError = "குறைந்தது 3 எழுத்துகளில் தந்தையின் பெயரை உள்ளிடவும்",
            fatherNameField = "தந்தையின் பெயர்",
            phoneLabel = "மொபைல் எண் (10 இலக்கங்கள்) *",
            phoneError = "சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும் (6-9 இல் தொடங்க வேண்டும்)",
            phoneField = "10 இலக்க மொபைல் எண்",
            addressLabel = "முகவரி (Address) *",
            addressError = "குறைந்தது 6 எழுத்துகளில் முழு முகவரியை உள்ளிடவும்",
            addressField = "முகவரி",
            regionDetailsTitle = "பகுதி விவரங்கள் (Region Details)",
            selectStateLabel = "மாநிலத்தைத் தேர்ந்தெடுக்கவும் (State) *",
            selectDistrictLabel = "மாவட்டத்தைத் தேர்ந்தெடுக்கவும் (District) *",
            districtError = "மாவட்டத்தைத் தேர்ந்தெடுக்கவும்",
            districtField = "மாவட்டம்",
            selectSubDistrictLabel = "$subLocal தேர்ந்தெடுக்கவும் ($subEn) *",
            subDistrictError = "தயவுசெய்து $subLocal தேர்ந்தெடுக்கவும்",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "$subLocal எதுவும் இல்லை",
            positionLabel = "பதவி (Position)",
            defaultPosition = "$subLocal செய்தியாளர் ($subEn Reporter)",
            categoryLabel = "ஆர்வமுள்ள பிரிவு *",
            categoryError = "ஆர்வமுள்ள பிரிவை உள்ளிடவும்",
            categoryField = "ஆர்வமுள்ள பிரிவு",
            educationLabel = "கல்வித் தகுதி *",
            educationError = "கல்வித் தகுதியை உள்ளிடவும்",
            educationField = "கல்வித் தகுதி",
            orgLabel = "தற்போதைய நிறுவனம் / தொழில் *",
            orgError = "தற்போதைய நிறுவனம் அல்லது தொழிலை உள்ளிடவும்",
            orgField = "தற்போதைய நிறுவனம் / தொழில்",
            additionalMessageLabel = "கூடுதல் செய்தி (விருப்பம் / Optional)",
            messagePlaceholder = "உங்கள் அனுபவம் அல்லது கூடுதல் தகவல்கள்...",
            defaultMessage = "ஆல்பா நியூஸ் செய்தியாளராக பணியாற்ற ஆர்வமாக உள்ளேன்",
            rulesAgreeCheckbox = "மேற்கண்ட அனைத்து விதிமுறைகளையும் படித்து முழுமையாக ஏற்றுக்கொள்கிறேன்.",
            rulesAgreeError = "மேற்கண்ட விதிமுறைகளைப் படித்து சம்மதிக்கவும் *",
            rulesField = "விதிமுறை சம்மதம்",
            validationBanner = "சிவப்பு நிறத்தில் காட்டப்பட்டுள்ள அனைத்து தேவையான விவரங்களையும் சரியாக நிரப்பவும்.",
            toastFieldPrompt = { field -> "தயவுசெய்து $field சரியாக உள்ளிடவும்" },
            submitButton = "விண்ணப்பத்தை சமர்ப்பிக்கவும்",
            submitFailedToast = "விண்ணப்பத்தை சமர்ப்பிப்பதில் சிக்கல் ஏற்பட்டது. மீண்டும் முயற்சிக்கவும்.",
            approvedTitle = "வாழ்த்துக்கள்! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal பகுதிக்கான உங்கள் விண்ணப்பம் அங்கீகரிக்கப்பட்டது. நீங்கள் ஆல்பா நியூஸ் அதிகாரப்பூர்வ செய்தியாளர்!" },
            reapplyTitle = "பரிசீலனையில் உள்ளது ⏳",
            reapplyMessage = "உங்கள் மறு-விண்ணப்பம் வெற்றிகரமாக சமர்ப்பிக்கப்பட்டது. எங்கள் ஆசிரியர் குழு விரைவில் பரிசீலிக்கும்.",
            conflictTitle = "பரிசீலனையில் உள்ளது ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal பகுதியில் ஏற்கனவே செயலில் உள்ள செய்தியாளர்$repInfo பணியாற்றி வருகிறார். எனவே உங்கள் விண்ணப்பம் சிறப்பு பரிசீலனைக்கு அனுப்பப்பட்டுள்ளது.\n\nஆசிரியர் குழு அரட்டையில் உங்களுக்கு செய்தி அனுப்பப்பட்டுள்ளது." },
            conflictChatText = { name, mandal -> "வணக்கம் ${name.ifEmpty { "நண்பரே" }}, நீங்கள் தேர்ந்தெடுத்த $mandal $subLocal பகுதியில் ஏற்கனவே ஒரு செய்தியாளர் பணியாற்றி வருகிறார்.\n\nஎனவே உங்கள் விண்ணப்பம் சிறப்பு பரிசீலனைக்கு அனுப்பப்பட்டுள்ளது. எங்கள் ஆசிரியர் குழு விரைவில் உங்களைத் தொடர்பு கொள்ளும். நன்றி!" },
            conflictNotifTitle = "உங்கள் விண்ணப்பம் பரிசீலனையில் உள்ளது ⏳",
            submittedTitle = "விண்ணப்பம் பெறப்பட்டது",
            submittedMessage = "உங்கள் விண்ணப்பம் வெற்றிகரமாக பெறப்பட்டது. எங்கள் குழு உங்கள் $subLocal விவரங்களை சரிபார்த்து விரைவில் தொடர்பு கொள்ளும்.",
            openChatButton = "ஆசிரியர் குழு அரட்டை",
            okButton = "சரி (OK)",
            whatsappGroupButton = "WhatsApp குழுவில் இணையுங்கள்",
            supportHelpText = "தொழில்நுட்ப சிக்கல் இருந்தால் $SUPPORT_WHATSAPP_NUMBER எண்ணுக்கு WhatsApp செய்தி அனுப்பவும். இந்த எண்ணைச் சேமித்துக்கொள்ளவும்.",
            supportWhatsappButton = "WhatsApp உதவி ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER நகலெடுக்கப்பட்டது. தயவுசெய்து சேமித்துக்கொள்ளவும்."
        )
        Language.KANNADA -> ReporterFormStrings(
            loginRequiredTitle = "ಲಾಗಿನ್ ಅಗತ್ಯವಿದೆ",
            loginRequiredDesc = "ವರದಿಗಾರರಾಗಿ ಅರ್ಜಿ ಸಲ್ಲಿಸಲು ದಯವಿಟ್ಟು ನಿಮ್ಮ ಮೊಬೈಲ್ ಸಂಖ್ಯೆಯಿಂದ ಲಾಗಿನ್ ಆಗಿ.",
            loginButton = "ಲಾಗಿನ್ ಆಗಿ",
            closeButton = "ಮುಚ್ಚಿ (Close)",
            pendingTitle = "ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ (PENDING)",
            pendingDesc = "ನೀವು ಈಗಾಗಲೇ ಅರ್ಜಿ ಸಲ್ಲಿಸಿದ್ದೀರಿ. ನಮ್ಮ ಸಂಪಾದಕೀಯ ತಂಡ ಶೀಘ್ರದಲ್ಲೇ ಪರಿಶೀಲಿಸುತ್ತದೆ.",
            rulesTitle = "ವರದಿಗಾರರ ಮಾರ್ಗಸೂಚಿಗಳು",
            rulesSubtitle = "ಆಲ್ಫಾ ನ್ಯೂಸ್ ವರದಿಗಾರರಾಗಲು ದಯವಿಟ್ಟು ಈ ನಿಯಮಗಳನ್ನು ಪಾಲಿಸಿ:",
            rule1Title = "ಪ್ರತಿದಿನ ಕನಿಷ್ಠ ಒಂದು ಸುದ್ದಿ",
            rule1Desc = "ನಿಯಮಿತವಾಗಿ ಸುದ್ದಿ ಕಳುಹಿಸಿ. ನಿಮ್ಮ $subLocal ವ್ಯಾಪ್ತಿಯಿಂದ ಪ್ರತಿದಿನ ಕನಿಷ್ಠ ಒಂದು ಸ್ಥಳೀಯ ಸುದ್ದಿ ಕಡ್ಡಾಯ.",
            rule2Title = "ತ್ವರಿತ ಮತ್ತು ನಿಖರ ಮಾಹಿತಿ",
            rule2Desc = "ತಾಜಾ ಮತ್ತು ದೃಢೀಕೃತ ಸ್ಥಳೀಯ ಸುದ್ದಿಗಳನ್ನು ಆದಷ್ಟು ಬೇಗ ಓದುಗರಿಗೆ ತಲುಪಿಸಿ.",
            rule3Title = "ಗುಣಮಟ್ಟ ಮತ್ತು ಸಂಪಾದಕೀಯ ಹಕ್ಕು",
            rule3Desc = "ನಿಯಮಿತ ಮತ್ತು ಗುಣಮಟ್ಟದ ಸುದ್ದಿಗಳನ್ನು ನೀಡದಿದ್ದರೆ ಬೇರೆ ವರದಿಗಾರರನ್ನು ನೇಮಿಸುವ ಹಕ್ಕು ಸಂಪಾದಕೀಯ ತಂಡಕ್ಕಿದೆ.",
            appFormTitle = "ವರದಿಗಾರರ ಅರ್ಜಿ ನಮೂನೆ",
            fullNameLabel = "ಪೂರ್ಣ ಹೆಸರು (Full Name) *",
            fullNameError = "ಕನಿಷ್ಠ 3 ಅಕ್ಷರಗಳ ಪೂರ್ಣ ಹೆಸರು ನಮೂದಿಸಿ",
            fullNameField = "ಪೂರ್ಣ ಹೆಸರು",
            fatherNameLabel = "ತಂದೆಯ ಹೆಸರು (Father's Name) *",
            fatherNameError = "ಕನಿಷ್ಠ 3 ಅಕ್ಷರಗಳ ತಂದೆಯ ಹೆಸರು ನಮೂದಿಸಿ",
            fatherNameField = "ತಂದೆಯ ಹೆಸರು",
            phoneLabel = "ಮೊಬೈಲ್ ಸಂಖ್ಯೆ (10 ಅಂಕಿಗಳು) *",
            phoneError = "ಮಾನ್ಯವಾದ 10 ಅಂಕಿಗಳ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ ನಮೂದಿಸಿ (6-9 ರಿಂದ ಪ್ರಾರಂಭ)",
            phoneField = "10 ಅಂಕಿಗಳ ಮೊಬೈಲ್ ಸಂಖ್ಯೆ",
            addressLabel = "ಪೂರ್ಣ ವಿಳಾಸ (Address) *",
            addressError = "ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳ ವಿಳಾಸ ನಮೂದಿಸಿ",
            addressField = "ವಿಳಾಸ",
            regionDetailsTitle = "ಪ್ರದೇಶದ ವಿವರಗಳು (Region Details)",
            selectStateLabel = "ರಾಜ್ಯ ಆಯ್ಕೆಮಾಡಿ (State) *",
            selectDistrictLabel = "ಜಿಲ್ಲೆ ಆಯ್ಕೆಮಾಡಿ (District) *",
            districtError = "ದಯವಿಟ್ಟು ಜಿಲ್ಲೆ ಆಯ್ಕೆಮಾಡಿ",
            districtField = "ಜಿಲ್ಲೆ",
            selectSubDistrictLabel = "$subLocal ಆಯ್ಕೆಮಾಡಿ ($subEn) *",
            subDistrictError = "ದಯವಿಟ್ಟು $subLocal ಆಯ್ಕೆಮಾಡಿ",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "ಯಾವುದೇ $subLocal ಲಭ್ಯವಿಲ್ಲ",
            positionLabel = "ಹುದ್ದೆ (Position)",
            defaultPosition = "$subLocal ವರದಿಗಾರ ($subEn Reporter)",
            categoryLabel = "ಆಸಕ್ತಿಯ ವಿಭಾಗ *",
            categoryError = "ಆಸಕ್ತಿಯ ವಿಭಾಗವನ್ನು ನಮೂದಿಸಿ",
            categoryField = "ಆಸಕ್ತಿಯ ವಿಭಾಗ",
            educationLabel = "ವಿದ್ಯಾರ್ಹತೆ *",
            educationError = "ವಿದ್ಯಾರ್ಹತೆಯನ್ನು ನಮೂದಿಸಿ",
            educationField = "ವಿದ್ಯಾರ್ಹತೆ",
            orgLabel = "ಪ್ರಸ್ತುತ ಸಂಸ್ಥೆ / ಉದ್ಯೋಗ *",
            orgError = "ಪ್ರಸ್ತುತ ಸಂಸ್ಥೆ ಅಥವಾ ಉದ್ಯೋಗವನ್ನು ನಮೂದಿಸಿ",
            orgField = "ಪ್ರಸ್ತುತ ಸಂಸ್ಥೆ / ಉದ್ಯೋಗ",
            additionalMessageLabel = "ಹೆಚ್ಚುವರಿ ಸಂದೇಶ (ಐಚ್ಛಿಕ / Optional)",
            messagePlaceholder = "ನಿಮ್ಮ ಅನುಭವ ಅಥವಾ ಹೆಚ್ಚುವರಿ ಮಾಹಿತಿ...",
            defaultMessage = "ಆಲ್ಫಾ ನ್ಯೂಸ್ ವರದಿಗಾರರಾಗಿ ಕೆಲಸ ಮಾಡಲು ಆಸಕ್ತಿ ಹೊಂದಿದ್ದೇನೆ",
            rulesAgreeCheckbox = "ನಾನು ಮೇಲಿನ ಎಲ್ಲಾ ನಿಯಮಗಳನ್ನು ಓದಿದ್ದೇನೆ ಮತ್ತು ಸಂಪೂರ್ಣವಾಗಿ ಒಪ್ಪುತ್ತೇನೆ.",
            rulesAgreeError = "ದಯವಿಟ್ಟು ಮೇಲಿನ ನಿಯಮಗಳನ್ನು ಓದಿ ಒಪ್ಪಿಗೆ ನೀಡಿ *",
            rulesField = "ನಿಯಮಗಳ ಒಪ್ಪಿಗೆ",
            validationBanner = "ಕೆಂಪು ಬಣ್ಣದಲ್ಲಿ ಗುರುತಿಸಿರುವ ಎಲ್ಲಾ ಅಗತ್ಯ ವಿವರಗಳನ್ನು ಸರಿಯಾಗಿ ಭರ್ತಿ ಮಾಡಿ.",
            toastFieldPrompt = { field -> "ದಯವಿಟ್ಟು $field ಸರಿಯಾಗಿ ನಮೂದಿಸಿ" },
            submitButton = "ಅರ್ಜಿ ಸಲ್ಲಿಸಿ",
            submitFailedToast = "ಅರ್ಜಿ ಸಲ್ಲಿಸುವಲ್ಲಿ ಸಮಸ್ಯೆ ಉಂಟಾಗಿದೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.",
            approvedTitle = "ಅಭಿನಂದನೆಗಳು! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal ಗಾಗಿ ನಿಮ್ಮ ಅರ್ಜಿ ಅನುಮೋದನೆಯಾಗಿದೆ. ನೀವು ಈಗ ಆಲ್ಫಾ ನ್ಯೂಸ್ ಅಧಿಕೃತ ವರದಿಗಾರರು!" },
            reapplyTitle = "ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ ⏳",
            reapplyMessage = "ನಿಮ್ಮ ಮರು-ಅರ್ಜಿ ಯಶಸ್ವಿಯಾಗಿ ಸಲ್ಲಿಕೆಯಾಗಿದೆ. ನಮ್ಮ ಸಂಪಾದಕೀಯ ತಂಡ ಶೀಘ್ರದಲ್ಲೇ ಪರಿಶೀಲಿಸುತ್ತದೆ.",
            conflictTitle = "ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal ನಲ್ಲಿ ಈಗಾಗಲೇ ಸಕ್ರಿಯ ವರದಿಗಾರ$repInfo ಕಾರ್ಯನಿರ್ವಹಿಸುತ್ತಿದ್ದಾರೆ. ಆದ್ದರಿಂದ ನಿಮ್ಮ ಅರ್ಜಿಯನ್ನು ವಿಶೇಷ ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಲಾಗಿದೆ.\n\nಸಂಪಾದಕೀಯ ಚಾಟ್‌ನಲ್ಲಿ ನಿಮಗೆ ಸಂದೇಶ ಕಳುಹಿಸಲಾಗಿದೆ." },
            conflictChatText = { name, mandal -> "ನಮಸ್ಕಾರ ${name.ifEmpty { "ಮಿತ್ರರೇ" }}, ನೀವು ಆಯ್ಕೆ ಮಾಡಿದ $mandal $subLocal ನಲ್ಲಿ ಈಗಾಗಲೇ ಸಕ್ರಿಯ ವರದಿಗಾರರು ಇದ್ದಾರೆ.\n\nಆದ್ದರಿಂದ ನಿಮ್ಮ ಅರ್ಜಿಯನ್ನು ವಿಶೇಷ ಪರಿಶೀಲನೆಗೆ ಕಳುಹಿಸಲಾಗಿದೆ. ನಮ್ಮ ಸಂಪಾದಕೀಯ ತಂಡ ಶೀಘ್ರದಲ್ಲೇ ಸಂಪರ್ಕಿಸುತ್ತದೆ. ಧನ್ಯವಾದಗಳು!" },
            conflictNotifTitle = "ನಿಮ್ಮ ಅರ್ಜಿ ಪರಿಶೀಲನೆಯಲ್ಲಿದೆ ⏳",
            submittedTitle = "ಅರ್ಜಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ",
            submittedMessage = "ನಿಮ್ಮ ಅರ್ಜಿ ಯಶಸ್ವಿಯಾಗಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ. ನಮ್ಮ ತಂಡ ನಿಮ್ಮ $subLocal ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಿ ಶೀಘ್ರದಲ್ಲೇ ಸಂಪರ್ಕಿಸುತ್ತದೆ.",
            openChatButton = "ಸಂಪಾದಕೀಯ ಡೆಸ್ಕ್ ಚಾಟ್",
            okButton = "ಸರಿ (OK)",
            whatsappGroupButton = "WhatsApp ಗುಂಪಿಗೆ ಸೇರಿ",
            supportHelpText = "ಯಾವುದೇ ತಾಂತ್ರಿಕ ಸಮಸ್ಯೆ ಇದ್ದರೆ $SUPPORT_WHATSAPP_NUMBER ಸಂಖ್ಯೆಗೆ WhatsApp ಸಂದೇಶ ಕಳುಹಿಸಿ. ದಯವಿಟ್ಟು ಈ ಸಂಖ್ಯೆಯನ್ನು ಸೇವ್ ಮಾಡಿ.",
            supportWhatsappButton = "WhatsApp ಸಹಾಯ ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER ಕಾಪಿ ಆಗಿದೆ. ದಯವಿಟ್ಟು ಸಂಖ್ಯೆಯನ್ನು ಸೇವ್ ಮಾಡಿ."
        )
        Language.MALAYALAM -> ReporterFormStrings(
            loginRequiredTitle = "ലോഗിൻ ആവശ്യമാണ്",
            loginRequiredDesc = "റിപ്പോർട്ടറായി അപേക്ഷിക്കാൻ ദയവായി നിങ്ങളുടെ മൊബൈൽ നമ്പർ ഉപയോഗിച്ച് ലോഗിൻ ചെയ്യുക.",
            loginButton = "ലോഗിൻ",
            closeButton = "അടയ്ക്കുക (Close)",
            pendingTitle = "പരിശോധനയിലാണ് (PENDING)",
            pendingDesc = "നിങ്ങൾ ഇതിനകം അപേക്ഷ സമർപ്പിച്ചിട്ടുണ്ട്. ഞങ്ങളുടെ എഡിറ്റോറിയൽ ടീം ഉടൻ പരിശോധിക്കും.",
            rulesTitle = "റിപ്പോർട്ടർ മാർഗ്ഗനിർദ്ദേശങ്ങൾ",
            rulesSubtitle = "ആൽഫ ന്യൂസ് റിപ്പോർട്ടറാകാൻ താഴെ പറയുന്ന നിയമങ്ങൾ പാലിക്കുക:",
            rule1Title = "പ്രതിദിനം കുറഞ്ഞത് ഒരു വാർത്ത",
            rule1Desc = "പതിവായി വാർത്തകൾ അയയ്ക്കുക. നിങ്ങളുടെ $subLocal മേഖലയിൽ നിന്ന് പ്രതിദിനം കുറഞ്ഞത് ഒരു പ്രാദേശിക വാർത്ത നിർബന്ധമാണ്.",
            rule2Title = "വേഗതയും കൃത്യതയും",
            rule2Desc = "സത്യസന്ധവും കൃത്യവുമായ പ്രാദേശിക വാർത്തകൾ എത്രയും വേഗം വായനക്കാരിലെത്തിക്കുക.",
            rule3Title = "ഗുണനിലവാരവും എഡിറ്റോറിയൽ അവകാശവും",
            rule3Desc = "പതിവായും ഗുണനിലവാരമുള്ളതുമായ വാർത്തകൾ നൽകിയില്ലെങ്കിൽ മറ്റൊരു റിപ്പോർട്ടറെ നിയമിക്കാൻ എഡിറ്റോറിയൽ ഡെസ്കിന് അവകാശമുണ്ട്.",
            appFormTitle = "റിപ്പോർട്ടർ അപേക്ഷാ ഫോം",
            fullNameLabel = "പൂർണ്ണ നാമം (Full Name) *",
            fullNameError = "കുറഞ്ഞത് 3 അക്ഷരമുള്ള പൂർണ്ണ നാമം നൽകുക",
            fullNameField = "പൂർണ്ണ നാമം",
            fatherNameLabel = "പിതാവിന്റെ പേര് (Father's Name) *",
            fatherNameError = "കുറഞ്ഞത് 3 അക്ഷരമുള്ള പിതാവിന്റെ പേര് നൽകുക",
            fatherNameField = "പിതാവിന്റെ പേര്",
            phoneLabel = "മൊബൈൽ നമ്പർ (10 അക്കങ്ങൾ) *",
            phoneError = "സാധുവായ 10 അക്ക മൊബൈൽ നമ്പർ നൽകുക (6-9 ൽ ആരംഭിക്കണം)",
            phoneField = "10 അക്ക മൊബൈൽ നമ്പർ",
            addressLabel = "വിലാസം (Address) *",
            addressError = "കുറഞ്ഞത് 6 അക്ഷരമുള്ള വിലാസം നൽകുക",
            addressField = "വിലാസം",
            regionDetailsTitle = "പ്രദേശ വിവരങ്ങൾ (Region Details)",
            selectStateLabel = "സംസ്ഥാനം തിരഞ്ഞെടുക്കുക (State) *",
            selectDistrictLabel = "ജില്ല തിരഞ്ഞെടുക്കുക (District) *",
            districtError = "ദയവായി ജില്ല തിരഞ്ഞെടുക്കുക",
            districtField = "ജില്ല",
            selectSubDistrictLabel = "$subLocal തിരഞ്ഞെടുക്കുക ($subEn) *",
            subDistrictError = "ദയവായി $subLocal തിരഞ്ഞെടുക്കുക",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "$subLocal ലഭ്യമല്ല",
            positionLabel = "പദവി (Position)",
            defaultPosition = "$subLocal റിപ്പോർട്ടർ ($subEn Reporter)",
            categoryLabel = "താൽപ്പര്യമുള്ള വിഭാഗം *",
            categoryError = "താൽപ്പര്യമുള്ള വിഭാഗം നൽകുക",
            categoryField = "താൽപ്പര്യമുള്ള വിഭാഗം",
            educationLabel = "വിദ്യാഭ്യാസ യോഗ്യത *",
            educationError = "വിദ്യാഭ്യാസ യോഗ്യത നൽകുക",
            educationField = "വിദ്യാഭ്യാസ യോഗ്യത",
            orgLabel = "നിലവിലെ സ്ഥാപനം / തൊഴിൽ *",
            orgError = "നിലവിലെ സ്ഥാപനം അല്ലെങ്കിൽ തൊഴിൽ നൽകുക",
            orgField = "നിലവിലെ സ്ഥാപനം / തൊഴിൽ",
            additionalMessageLabel = "അധിക സന്ദേശം (ഐച്ഛികം / Optional)",
            messagePlaceholder = "നിങ്ങളുടെ പരിചയസമ്പത്ത് അല്ലെങ്കിൽ കൂടുതൽ വിവരങ്ങൾ...",
            defaultMessage = "ആൽഫ ന്യൂസ് റിപ്പോർട്ടറായി പ്രവർത്തിക്കാൻ താൽപ്പര്യമുണ്ട്",
            rulesAgreeCheckbox = "മുകളിൽ പറഞ്ഞ എല്ലാ നിയമങ്ങളും ഞാൻ വായിക്കുകയും പൂർണ്ണമായി അംഗീകരിക്കുകയും ചെയ്യുന്നു.",
            rulesAgreeError = "ദയവായി മുകളിലെ നിയമങ്ങൾ അംഗീകരിക്കുക *",
            rulesField = "നിയമ സമ്മതം",
            validationBanner = "ചുവപ്പ് നിറത്തിൽ അടയാളപ്പെടുത്തിയ എല്ലാ ആവശ്യമായ വിവരങ്ങളും ശരിയായി പൂരിപ്പിക്കുക.",
            toastFieldPrompt = { field -> "ദയവായി $field ശരിയായി നൽകുക" },
            submitButton = "അപേക്ഷ സമർപ്പിക്കുക",
            submitFailedToast = "അപേക്ഷ സമർപ്പിക്കുന്നതിൽ പിശക്. വീണ്ടും ശ്രമിക്കുക.",
            approvedTitle = "അഭിനന്ദനങ്ങൾ! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal മേഖലയിലേക്കുള്ള നിങ്ങളുടെ അപേക്ഷ അംഗീകരിച്ചു. നിങ്ങൾ ഇപ്പോൾ ആൽഫ ന്യൂസ് ഔദ്യോഗിക റിപ്പോർട്ടറാണ്!" },
            reapplyTitle = "പരിശോധനയിലാണ് ⏳",
            reapplyMessage = "നിങ്ങളുടെ പുനരപേക്ഷ വിജയകരമായി സമർപ്പിച്ചു. ഞങ്ങളുടെ എഡിറ്റോറിയൽ ടീം ഉടൻ പരിശോധിക്കും.",
            conflictTitle = "പരിശോധനയിലാണ് ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal മേഖലയിൽ ഇതിനകം ഒരു സജീവ റിപ്പോർട്ടർ$repInfo പ്രവർത്തിക്കുന്നുണ്ട്. അതിനാൽ നിങ്ങളുടെ അപേക്ഷ പ്രത്യേക പരിശോധനയ്ക്ക് അയച്ചിരിക്കുന്നു.\n\nഎഡിറ്റോറിയൽ ചാറ്റിൽ നിങ്ങൾക്ക് സന്ദേശം അയച്ചിട്ടുണ്ട്." },
            conflictChatText = { name, mandal -> "നമസ്കാരം ${name.ifEmpty { "സുഹൃത്തേ" }}, നിങ്ങൾ തിരഞ്ഞെടുത്ത $mandal $subLocal മേഖലയിൽ ഇതിനകം ഒരു റിപ്പോർട്ടർ പ്രവർത്തിക്കുന്നുണ്ട്.\n\nഅതിനാൽ നിങ്ങളുടെ അപേക്ഷ പ്രത്യേക പരിശോധനയ്ക്ക് അയച്ചിരിക്കുന്നു. ഞങ്ങളുടെ എഡിറ്റോറിയൽ ടീം ഉടൻ ബന്ധപ്പെടും. നന്ദി!" },
            conflictNotifTitle = "നിങ്ങളുടെ അപേക്ഷ പരിശോധനയിലാണ് ⏳",
            submittedTitle = "അപേക്ഷ ലഭിച്ചു",
            submittedMessage = "നിങ്ങളുടെ അപേക്ഷ വിജയകരമായി ലഭിച്ചു. ഞങ്ങളുടെ ടീം നിങ്ങളുടെ $subLocal വിവരങ്ങൾ പരിശോധിച്ച് ഉടൻ ബന്ധപ്പെടും.",
            openChatButton = "എഡിറ്റോറിയൽ ഡെസ്ക് ചാറ്റ്",
            okButton = "ശരി (OK)",
            whatsappGroupButton = "WhatsApp ഗ്രൂപ്പിൽ ചേരുക",
            supportHelpText = "സാങ്കേതിക പ്രശ്നങ്ങളുണ്ടെങ്കിൽ $SUPPORT_WHATSAPP_NUMBER എന്ന നമ്പറിലേക്ക് WhatsApp സന്ദേശം അയയ്ക്കുക. ഈ നമ്പർ സേവ് ചെയ്യുക.",
            supportWhatsappButton = "WhatsApp സഹായം ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER കോപ്പി ചെയ്തു. ദയവായി സേവ് ചെയ്യുക."
        )
        Language.MARATHI -> ReporterFormStrings(
            loginRequiredTitle = "लॉगिन आवश्यक आहे",
            loginRequiredDesc = "प्रतिनिधी म्हणून अर्ज करण्यासाठी कृपया तुमच्या मोबाईल नंबरने लॉगिन करा.",
            loginButton = "लॉगिन करा",
            closeButton = "बंद करा (Close)",
            pendingTitle = "तपासणी सुरू आहे (PENDING)",
            pendingDesc = "तुम्ही यापूर्वीच अर्ज सादर केला आहे. आमची संपादकीय टीम लवकरच त्याची तपासणी करेल.",
            rulesTitle = "प्रतिनिधी नियम",
            rulesSubtitle = "अल्फा न्यूज प्रतिनिधी होण्यासाठी कृपया खालील नियमांचे पालन करा:",
            rule1Title = "दररोज किमान एक बातमी",
            rule1Desc = "नियमित बातम्या पाठवा. तुमच्या $subLocal मधून दररोज किमान एक स्थानिक बातमी अनिवार्य आहे.",
            rule2Title = "जलद आणि अचूक माहिती",
            rule2Desc = "ताज्या आणि विश्वसनीय स्थानिक बातम्या लवकरात लवकर वाचकांपर्यंत पोहोचवा.",
            rule3Title = "गुणवत्ता आणि संपादकीय अधिकार",
            rule3Desc = "नियमित आणि दर्जेदार बातम्या न दिल्यास संपादकीय डेस्कला इतर प्रतिनिधी नेमण्याचा अधिकार असेल.",
            appFormTitle = "प्रतिनिधी अर्ज फॉर्म",
            fullNameLabel = "पूर्ण नाव (Full Name) *",
            fullNameError = "कृपया किमान 3 अक्षरांचे पूर्ण नाव लिहा",
            fullNameField = "पूर्ण नाव",
            fatherNameLabel = "वडिलांचे नाव (Father's Name) *",
            fatherNameError = "कृपया किमान 3 अक्षरांचे वडिलांचे नाव लिहा",
            fatherNameField = "वडिलांचे नाव",
            phoneLabel = "मोबाईल नंबर (10 अंकी) *",
            phoneError = "कृपया वैध 10 अंकी मोबाईल नंबर टाका (6-9 ने सुरू होणारा)",
            phoneField = "10 अंकी मोबाईल नंबर",
            addressLabel = "पूर्ण पत्ता (Address) *",
            addressError = "कृपया किमान 6 अक्षरांचा पत्ता लिहा",
            addressField = "पूर्ण पत्ता",
            regionDetailsTitle = "परिसर तपशील (Region Details)",
            selectStateLabel = "राज्य निवडा (State) *",
            selectDistrictLabel = "जिल्हा निवडा (District) *",
            districtError = "कृपया जिल्हा निवडा",
            districtField = "जिल्हा",
            selectSubDistrictLabel = "$subLocal निवडा ($subEn) *",
            subDistrictError = "कृपया $subLocal निवडा",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "कोणताही $subLocal उपलब्ध नाही",
            positionLabel = "पद (Position)",
            defaultPosition = "$subLocal प्रतिनिधी ($subEn Reporter)",
            categoryLabel = "आवडीची श्रेणी *",
            categoryError = "कृपया आवडीची श्रेणी लिहा",
            categoryField = "आवडीची श्रेणी",
            educationLabel = "शैक्षणिक पात्रता *",
            educationError = "कृपया शैक्षणिक पात्रता लिहा",
            educationField = "शैक्षणिक पात्रता",
            orgLabel = "सध्याची संस्था / व्यवसाय *",
            orgError = "कृपया सध्याची संस्था किंवा व्यवसाय लिहा",
            orgField = "सध्याची संस्था / व्यवसाय",
            additionalMessageLabel = "अतिरिक्त संदेश (ऐच्छिक / Optional)",
            messagePlaceholder = "तुमचा अनुभव किंवा इतर माहिती लिहा...",
            defaultMessage = "मी अल्फा न्यूज प्रतिनिधी म्हणून काम करण्यास इच्छुक आहे",
            rulesAgreeCheckbox = "मी वरील सर्व नियम वाचले आहेत आणि पूर्णपणे सहमत आहे.",
            rulesAgreeError = "कृपया वरील नियमांना संमती द्या *",
            rulesField = "नियमांची संमती",
            validationBanner = "कृपया लाल रंगात दर्शविलेला सर्व आवश्यक तपशील योग्यरित्या भरा.",
            toastFieldPrompt = { field -> "कृपया $field योग्यरित्या प्रविष्ट करा" },
            submitButton = "अर्ज सादर करा",
            submitFailedToast = "अर्ज सादर करताना समस्या आली. कृपया पुन्हा प्रयत्न करा.",
            approvedTitle = "अभिनंदन! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal साठी तुमचा अर्ज मंजूर झाला आहे. तुम्ही आता अल्फा न्यूजचे अधिकृत प्रतिनिधी आहात!" },
            reapplyTitle = "तपासणी सुरू आहे ⏳",
            reapplyMessage = "तुमचा पुनर्अर्ज यशस्वीरित्या सादर झाला आहे. आमची संपादकीय टीम लवकरच तपासणी करेल.",
            conflictTitle = "तपासणी सुरू आहे ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal मध्ये आधीच सक्रिय प्रतिनिधी$repInfo कार्यरत आहेत. त्यामुळे तुमचा अर्ज विशेष तपासणीसाठी पाठवला आहे.\n\nतुम्हाला संपादकीय डेस्क चॅटमध्ये संदेश पाठवला आहे." },
            conflictChatText = { name, mandal -> "नमस्कार ${name.ifEmpty { "मित्र" }}, तुमच्या निवडलेल्या $mandal $subLocal मध्ये आधीच एक सक्रिय प्रतिनिधी कार्यरत आहेत.\n\nत्यामुळे तुमचा अर्ज विशेष तपासणीसाठी पाठवला आहे. आमची संपादकीय टीम लवकरच संपर्क करेल. धन्यवाद!" },
            conflictNotifTitle = "तुमचा अर्ज तपासणीत आहे ⏳",
            submittedTitle = "अर्ज प्राप्त झाला",
            submittedMessage = "तुमचा अर्ज यशस्वीरित्या प्राप्त झाला आहे. आमची टीम तुमच्या $subLocal तपशीलाची तपासणी करून लवकरच संपर्क करेल.",
            openChatButton = "संपादकीय डेस्क चॅट",
            okButton = "ठीक आहे (OK)",
            whatsappGroupButton = "WhatsApp ग्रुपमध्ये सामील व्हा",
            supportHelpText = "कोणतीही तांत्रिक अडचण आल्यास $SUPPORT_WHATSAPP_NUMBER वर WhatsApp संदेश पाठवा. कृपया हा नंबर सेव्ह करा.",
            supportWhatsappButton = "WhatsApp मदत ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER कॉपी झाला. कृपया नंबर सेव्ह करा."
        )
        Language.BENGALI -> ReporterFormStrings(
            loginRequiredTitle = "লগইন প্রয়োজন",
            loginRequiredDesc = "প্রতিবেদক হিসেবে আবেদন করতে অনুগ্রহ করে আপনার মোবাইল নম্বর দিয়ে লগইন করুন।",
            loginButton = "লগইন করুন",
            closeButton = "বন্ধ করুন (Close)",
            pendingTitle = "পর্যালোচনাধীন (PENDING)",
            pendingDesc = "আপনি ইতিমধ্যেই একটি আবেদন জমা দিয়েছেন। আমাদের সম্পাদকীয় দল শীঘ্রই এটি পর্যালোচনা করবে।",
            rulesTitle = "প্রতিবেদক নির্দেশিকা",
            rulesSubtitle = "আলফা নিউজ প্রতিবেদক হতে অনুগ্রহ করে নিচের নিয়মগুলো অনুসরণ করুন:",
            rule1Title = "প্রতিদিন অন্তত একটি সংবাদ",
            rule1Desc = "নিয়মিত সংবাদ পাঠান। আপনার $subLocal থেকে প্রতিদিন অন্তত একটি স্থানীয় সংবাদ আবশ্যক।",
            rule2Title = "দ্রুত ও নির্ভুল তথ্য",
            rule2Desc = "তাজা ও যাচাইকৃত স্থানীয় সংবাদ যত দ্রুত সম্ভব পাঠকদের কাছে পৌঁছে দিন।",
            rule3Title = "মান ও সম্পাদকীয় অধিকার",
            rule3Desc = "নিয়মিত ও মানসম্মত সংবাদ না দিলে সম্পাদকীয় ডেস্ক অন্য প্রতিবেদক নিয়োগের অধিকার সংরক্ষণ করে।",
            appFormTitle = "প্রতিবেদক আবেদন ফর্ম",
            fullNameLabel = "পুরো নাম (Full Name) *",
            fullNameError = "অনুগ্রহ করে কমপক্ষে ৩ অক্ষরের পুরো নাম লিখুন",
            fullNameField = "পুরো নাম",
            fatherNameLabel = "পিতার নাম (Father's Name) *",
            fatherNameError = "অনুগ্রহ করে কমপক্ষে ৩ অক্ষরের পিতার নাম লিখুন",
            fatherNameField = "পিতার নাম",
            phoneLabel = "মোবাইল নম্বর (১০ সংখ্যা) *",
            phoneError = "সঠিক ১০ সংখ্যার মোবাইল নম্বর লিখুন (৬-৯ দিয়ে শুরু)",
            phoneField = "১০ সংখ্যার মোবাইল নম্বর",
            addressLabel = "সম্পূর্ণ ঠিকানা (Address) *",
            addressError = "অনুগ্রহ করে কমপক্ষে ৬ অক্ষরের ঠিকানা লিখুন",
            addressField = "ঠিকানা",
            regionDetailsTitle = "এলাকার বিবরণ (Region Details)",
            selectStateLabel = "রাজ্য নির্বাচন করুন (State) *",
            selectDistrictLabel = "জেলা নির্বাচন করুন (District) *",
            districtError = "অনুগ্রহ করে জেলা নির্বাচন করুন",
            districtField = "জেলা",
            selectSubDistrictLabel = "$subLocal নির্বাচন করুন ($subEn) *",
            subDistrictError = "অনুগ্রহ করে $subLocal নির্বাচন করুন",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "কোনো $subLocal উপলব্ধ নেই",
            positionLabel = "পদবি (Position)",
            defaultPosition = "$subLocal প্রতিবেদক ($subEn Reporter)",
            categoryLabel = "আগ্রহের বিভাগ *",
            categoryError = "অনুগ্রহ করে আগ্রহের বিভাগ লিখুন",
            categoryField = "আগ্রহের বিভাগ",
            educationLabel = "শিক্ষাগত যোগ্যতা *",
            educationError = "অনুগ্রহ করে শিক্ষাগত যোগ্যতা লিখুন",
            educationField = "শিক্ষাগত যোগ্যতা",
            orgLabel = "বর্তমান সংস্থা / পেশা *",
            orgError = "অনুগ্রহ করে বর্তমান সংস্থা বা পেশা লিখুন",
            orgField = "বর্তমান সংস্থা / পেশা",
            additionalMessageLabel = "অতিরিক্ত বার্তা (ঐচ্ছিক / Optional)",
            messagePlaceholder = "আপনার অভিজ্ঞতা বা অন্যান্য তথ্য লিখুন...",
            defaultMessage = "আমি আলফা নিউজ প্রতিবেদক হিসেবে কাজ করতে আগ্রহী",
            rulesAgreeCheckbox = "আমি উপরের সমস্ত নিয়ম পড়েছি এবং সম্পূর্ণভাবে সম্মত আছি।",
            rulesAgreeError = "অনুগ্রহ করে উপরের নিয়মগুলোতে সম্মতি দিন *",
            rulesField = "নিয়মের সম্মতি",
            validationBanner = "অনুগ্রহ করে লাল রঙে চিহ্নিত সমস্ত প্রয়োজনীয় তথ্য সঠিকভাবে পূরণ করুন।",
            toastFieldPrompt = { field -> "অনুগ্রহ করে $field সঠিকভাবে লিখুন" },
            submitButton = "আবেদন জমা দিন",
            submitFailedToast = "আবেদন জমা দিতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।",
            approvedTitle = "অভিনন্দন! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal এর জন্য আপনার আবেদন অনুমোদিত হয়েছে। আপনি এখন আলফা নিউজের অনুমোদিত প্রতিবেদক!" },
            reapplyTitle = "পর্যালোচনাধীন ⏳",
            reapplyMessage = "আপনার পুনরায় আবেদন সফলভাবে জমা হয়েছে। আমাদের সম্পাদকীয় দল শীঘ্রই পর্যালোচনা করবে।",
            conflictTitle = "পর্যালোচনাধীন ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal এলাকায় ইতিমধ্যেই একজন সক্রিয় প্রতিবেদক$repInfo কর্মরত আছেন। তাই আপনার আবেদন বিশেষ পর্যালোচনার জন্য পাঠানো হয়েছে।\n\nসম্পাদকীয় ডেস্ক চ্যাটে আপনাকে বার্তা পাঠানো হয়েছে।" },
            conflictChatText = { name, mandal -> "নমস্কার ${name.ifEmpty { "বন্ধু" }}, আপনার নির্বাচিত $mandal $subLocal এলাকায় ইতিমধ্যেই একজন সক্রিয় প্রতিবেদক আছেন।\n\nতাই আপনার আবেদন বিশেষ পর্যালোচনার জন্য পাঠানো হয়েছে। আমাদের সম্পাদকীয় দল শীঘ্রই যোগাযোগ করবে। ধন্যবাদ!" },
            conflictNotifTitle = "আপনার আবেদন পর্যালোচনাধীন ⏳",
            submittedTitle = "আবেদন গৃহীত হয়েছে",
            submittedMessage = "আপনার আবেদন সফলভাবে গৃহীত হয়েছে। আমাদের দল আপনার $subLocal বিবরণ যাচাই করে শীঘ্রই যোগাযোগ করবে।",
            openChatButton = "সম্পাদকীয় ডেস্ক চ্যাট",
            okButton = "ঠিক আছে (OK)",
            whatsappGroupButton = "WhatsApp গ্রুপে যোগ দিন",
            supportHelpText = "কোনো কারিগরি সমস্যা হলে $SUPPORT_WHATSAPP_NUMBER নম্বরে WhatsApp বার্তা পাঠান। অনুগ্রহ করে নম্বরটি সেভ করুন।",
            supportWhatsappButton = "WhatsApp সহায়তা ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER কপি হয়েছে। অনুগ্রহ করে নম্বরটি সেভ করুন।"
        )
        Language.ODIA -> ReporterFormStrings(
            loginRequiredTitle = "ଲଗଇନ୍ ଆବଶ୍ୟକ",
            loginRequiredDesc = "ପ୍ରତିନିଧି ଭାବେ ଆବେଦନ କରିବାକୁ ଦୟାକରି ଆପଣଙ୍କ ମୋବାଇଲ୍ ନମ୍ବରରେ ଲଗଇନ୍ କରନ୍ତୁ।",
            loginButton = "ଲଗଇନ୍ କରନ୍ତୁ",
            closeButton = "ବନ୍ଦ କରନ୍ତୁ (Close)",
            pendingTitle = "ସମୀକ୍ଷାଧୀନ (PENDING)",
            pendingDesc = "ଆପଣ ପୂର୍ବରୁ ଏକ ଆବେଦନ ଦାଖଲ କରିଛନ୍ତି। ଆମ ସମ୍ପାଦକୀୟ ଦଳ ଶୀଘ୍ର ଏହାକୁ ସମୀକ୍ଷା କରିବେ।",
            rulesTitle = "ପ୍ରତିନିଧି ନିୟମାବଳୀ",
            rulesSubtitle = "ଆଲଫା ନ୍ୟୁଜ୍ ପ୍ରତିନିଧି ହେବା ପାଇଁ ଦୟାକରି ନିମ୍ନଲିଖିତ ନିୟମ ପାଳନ କରନ୍ତୁ:",
            rule1Title = "ପ୍ରତିଦିନ ଅତି କମ୍‌ରେ ଗୋଟିଏ ଖବର",
            rule1Desc = "ନିୟମିତ ଖବର ପଠାନ୍ତୁ। ଆପଣଙ୍କ $subLocal ରୁ ପ୍ରତିଦିନ ଅତି କମ୍‌ରେ ଗୋଟିଏ ସ୍ଥାନୀୟ ଖବର ବାଧ୍ୟତାମୂଳକ।",
            rule2Title = "ଦ୍ରୁତ ଓ ସଠିକ୍ ସୂଚନା",
            rule2Desc = "ତାଜା ଓ ବିଶ୍ୱସନୀୟ ସ୍ଥାନୀୟ ଖବର ଯଥାଶୀଘ୍ର ପାଠକଙ୍କ ନିକଟରେ ପହଞ୍ଚାନ୍ତୁ।",
            rule3Title = "ଗୁଣବତ୍ତା ଓ ସମ୍ପାଦକୀୟ ଅଧିକାର",
            rule3Desc = "ନିୟମିତ ଓ ଗୁଣାତ୍ମକ ଖବର ନ ଦେଲେ ଅନ୍ୟ ପ୍ରତିନିଧି ନିଯୁକ୍ତ କରିବାର ଅଧିକାର ସମ୍ପାଦକୀୟ ଡେସ୍କର ରହିବ।",
            appFormTitle = "ପ୍ରତିନିଧି ଆବେଦନ ଫର୍ମ",
            fullNameLabel = "ପୂର୍ଣ୍ଣ ନାମ (Full Name) *",
            fullNameError = "ଅତି କମ୍‌ରେ ୩ ଅକ୍ଷରର ପୂର୍ଣ୍ଣ ନାମ ଲେଖନ୍ତୁ",
            fullNameField = "ପୂର୍ଣ୍ଣ ନାମ",
            fatherNameLabel = "ପିତାଙ୍କ ନାମ (Father's Name) *",
            fatherNameError = "ଅତି କମ୍‌ରେ ୩ ଅକ୍ଷରର ପିତାଙ୍କ ନାମ ଲେଖନ୍ତୁ",
            fatherNameField = "ପିତାଙ୍କ ନାମ",
            phoneLabel = "ମୋବାଇଲ୍ ନମ୍ବର (୧୦ ଅଙ୍କ) *",
            phoneError = "ସଠିକ୍ ୧୦ ଅଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର ଦିଅନ୍ତୁ (୬-୯ ରୁ ଆରମ୍ଭ)",
            phoneField = "୧୦ ଅଙ୍କର ମୋବାଇଲ୍ ନମ୍ବର",
            addressLabel = "ସମ୍ପୂର୍ଣ୍ଣ ଠିକଣା (Address) *",
            addressError = "ଅତି କମ୍‌ରେ ୬ ଅକ୍ଷରର ଠିକଣା ଲେଖନ୍ତୁ",
            addressField = "ଠିକଣା",
            regionDetailsTitle = "ଅଞ୍ଚଳ ବିବରଣୀ (Region Details)",
            selectStateLabel = "ରାଜ୍ୟ ବାଛନ୍ତୁ (State) *",
            selectDistrictLabel = "ଜିଲ୍ଲା ବାଛନ୍ତୁ (District) *",
            districtError = "ଦୟାକରି ଜିଲ୍ଲା ବାଛନ୍ତୁ",
            districtField = "ଜିଲ୍ଲା",
            selectSubDistrictLabel = "$subLocal ବାଛନ୍ତୁ ($subEn) *",
            subDistrictError = "ଦୟାକରି $subLocal ବାଛନ୍ତୁ",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "କୌଣସି $subLocal ଉପଲବ୍ଧ ନାହିଁ",
            positionLabel = "ପଦବୀ (Position)",
            defaultPosition = "$subLocal ପ୍ରତିନିଧି ($subEn Reporter)",
            categoryLabel = "ଆଗ୍ରହର ବିଭାଗ *",
            categoryError = "ଆଗ୍ରହର ବିଭାଗ ଲେଖନ୍ତୁ",
            categoryField = "ଆଗ୍ରହର ବିଭାଗ",
            educationLabel = "ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା *",
            educationError = "ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା ଲେଖନ୍ତୁ",
            educationField = "ଶିକ୍ଷାଗତ ଯୋଗ୍ୟତା",
            orgLabel = "ବର୍ତ୍ତମାନର ସଂସ୍ଥା / ବୃତ୍ତି *",
            orgError = "ବର୍ତ୍ତମାନର ସଂସ୍ଥା କିମ୍ବା ବୃତ୍ତି ଲେଖନ୍ତୁ",
            orgField = "ବର୍ତ୍ତମାନର ସଂସ୍ଥା / ବୃତ୍ତି",
            additionalMessageLabel = "ଅତିରିକ୍ତ ବାର୍ତ୍ତା (ବୈକଳ୍ପିକ / Optional)",
            messagePlaceholder = "ଆପଣଙ୍କ ଅଭିଜ୍ଞତା କିମ୍ବା ଅନ୍ୟ ବିବରଣୀ ଲେଖନ୍ତୁ...",
            defaultMessage = "ମୁଁ ଆଲଫା ନ୍ୟୁଜ୍ ପ୍ରତିନିଧି ଭାବେ କାମ କରିବାକୁ ଆଗ୍ରହୀ",
            rulesAgreeCheckbox = "ମୁଁ ଉପରୋକ୍ତ ସମସ୍ତ ନିୟମ ପଢ଼ିଛି ଏବଂ ସମ୍ପୂର୍ଣ୍ଣ ସହମତ ଅଛି।",
            rulesAgreeError = "ଦୟାକରି ଉପରୋକ୍ତ ନିୟମରେ ସହମତି ଦିଅନ୍ତୁ *",
            rulesField = "ନିୟମ ସହମତି",
            validationBanner = "ଦୟାକରି ଲାଲ୍ ରଙ୍ଗରେ ଚିହ୍ନିତ ସମସ୍ତ ଆବଶ୍ୟକ ବିବରଣୀ ସଠିକ୍ ଭାବେ ପୂରଣ କରନ୍ତୁ।",
            toastFieldPrompt = { field -> "ଦୟାକରି $field ସଠିକ୍ ଭାବେ ଦିଅନ୍ତୁ" },
            submitButton = "ଆବେଦନ ଦାଖଲ କରନ୍ତୁ",
            submitFailedToast = "ଆବେଦନ ଦାଖଲରେ ସମସ୍ୟା ହୋଇଛି। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।",
            approvedTitle = "ଅଭିନନ୍ଦନ! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal ପାଇଁ ଆପଣଙ୍କ ଆବେଦନ ଅନୁମୋଦିତ ହୋଇଛି। ଆପଣ ବର୍ତ୍ତମାନ ଆଲଫା ନ୍ୟୁଜ୍‌ର ଅଧିକୃତ ପ୍ରତିନିଧି!" },
            reapplyTitle = "ସମୀକ୍ଷାଧୀନ ⏳",
            reapplyMessage = "ଆପଣଙ୍କ ପୁନଃ ଆବେଦନ ସଫଳତାର ସହ ଦାଖଲ ହୋଇଛି। ଆମ ସମ୍ପାଦକୀୟ ଦଳ ଶୀଘ୍ର ସମୀକ୍ଷା କରିବେ।",
            conflictTitle = "ସମୀକ୍ଷାଧୀନ ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal ରେ ପୂର୍ବରୁ ଜଣେ ସକ୍ରିୟ ପ୍ରତିନିଧି$repInfo କାର୍ଯ୍ୟରତ ଅଛନ୍ତି। ତେଣୁ ଆପଣଙ୍କ ଆବେଦନ ବିଶେଷ ସମୀକ୍ଷା ପାଇଁ ପଠାଯାଇଛି।\n\nସମ୍ପାଦକୀୟ ଡେସ୍କ ଚାଟ୍‌ରେ ଆପଣଙ୍କୁ ବାର୍ତ୍ତା ପଠାଯାଇଛି।" },
            conflictChatText = { name, mandal -> "ନମସ୍କାର ${name.ifEmpty { "ବନ୍ଧୁ" }}, ଆପଣ ବାଛିଥିବା $mandal $subLocal ରେ ପୂର୍ବରୁ ଜଣେ ସକ୍ରିୟ ପ୍ରତିନିଧି ଅଛନ୍ତି।\n\nତେଣୁ ଆପଣଙ୍କ ଆବେଦନ ବିଶେଷ ସମୀକ୍ଷା ପାଇଁ ପଠାଯାଇଛି। ଆମ ସମ୍ପାଦକୀୟ ଦଳ ଶୀଘ୍ର ଯୋଗାଯୋଗ କରିବେ। ଧନ୍ୟବାଦ!" },
            conflictNotifTitle = "ଆପଣଙ୍କ ଆବେଦନ ସମୀକ୍ଷାଧୀନ ⏳",
            submittedTitle = "ଆବେଦନ ଗ୍ରହଣ ହେଲା",
            submittedMessage = "ଆପଣଙ୍କ ଆବେଦନ ସଫଳତାର ସହ ଗ୍ରହଣ ହୋଇଛି। ଆମ ଦଳ ଆପଣଙ୍କ $subLocal ବିବରଣୀ ଯାଞ୍ଚ କରି ଶୀଘ୍ର ଯୋଗାଯୋଗ କରିବେ।",
            openChatButton = "ସମ୍ପାଦକୀୟ ଡେସ୍କ ଚାଟ୍",
            okButton = "ଠିକ୍ ଅଛି (OK)",
            whatsappGroupButton = "WhatsApp ଗ୍ରୁପ୍‌ରେ ଯୋଗ ଦିଅନ୍ତୁ",
            supportHelpText = "ଯଦି କୌଣସି ଯାନ୍ତ୍ରିକ ସମସ୍ୟା ହୁଏ, $SUPPORT_WHATSAPP_NUMBER ନମ୍ବରରେ WhatsApp ବାର୍ତ୍ତା ପଠାନ୍ତୁ। ଦୟାକରି ଏହି ନମ୍ବର ସେଭ୍ କରନ୍ତୁ।",
            supportWhatsappButton = "WhatsApp ସହାୟତା ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER କପି ହୋଇଛି। ଦୟାକରି ନମ୍ବର ସେଭ୍ କରନ୍ତୁ।"
        )
        Language.ASSAMESE -> ReporterFormStrings(
            loginRequiredTitle = "লগইন প্ৰয়োজন",
            loginRequiredDesc = "সাংবাদিক হিচাপে আবেদন কৰিবলৈ অনুগ্ৰহ কৰি আপোনাৰ মোবাইল নম্বৰেৰে লগইন কৰক।",
            loginButton = "লগইন কৰক",
            closeButton = "বন্ধ কৰক (Close)",
            pendingTitle = "পৰীক্ষাধীন (PENDING)",
            pendingDesc = "আপুনি ইতিমধ্যে এখন আবেদন দাখিল কৰিছে। আমাৰ সম্পাদকীয় দলে শীঘ্ৰেই ইয়াৰ পৰ্যালোচনা কৰিব।",
            rulesTitle = "সাংবাদিক নিৰ্দেশাৱলী",
            rulesSubtitle = "আলফা নিউজ সাংবাদিক হ’বলৈ অনুগ্ৰহ কৰি তলৰ নিয়মসমূহ মানি চলক:",
            rule1Title = "প্ৰতিদিনে কমেও এটা বাতৰি",
            rule1Desc = "নিয়মীয়াকৈ বাতৰি পঠিয়াওক। আপোনাৰ $subLocal ৰ পৰা প্ৰতিদিনে কমেও এটা স্থানীয় বাতৰি বাধ্যতামূলক।",
            rule2Title = "দ্ৰুত আৰু সঠিক তথ্য",
            rule2Desc = "সতেজ আৰু সত্য স্থানীয় বাতৰি যিমান সম্ভৱ সোনকালে পাঠকৰ ওচৰলৈ পঠিয়াওক।",
            rule3Title = "গুণমান আৰু সম্পাদকীয় অধিকাৰ",
            rule3Desc = "নিয়মীয়া আৰু মানসম্পন্ন বাতৰি নিদিলে সম্পাদকীয় ডেস্কৰ আন সাংবাদিক নিযুক্তি দিয়াৰ অধিকাৰ থাকিব।",
            appFormTitle = "সাংবাদিক আবেদন পত্ৰ",
            fullNameLabel = "সম্পূৰ্ণ নাম (Full Name) *",
            fullNameError = "অনুগ্ৰহ কৰি কমেও ৩ আখৰৰ সম্পূৰ্ণ নাম লিখক",
            fullNameField = "সম্পূৰ্ণ নাম",
            fatherNameLabel = "পিতৃৰ নাম (Father's Name) *",
            fatherNameError = "অনুগ্ৰহ কৰি কমেও ৩ আখৰৰ পিতৃৰ নাম লিখক",
            fatherNameField = "পিতৃৰ নাম",
            phoneLabel = "মোবাইল নম্বৰ (১০ সংখ্যা) *",
            phoneError = "বৈধ ১০ সংখ্যাৰ মোবাইল নম্বৰ লিখক (৬-৯ ৰে আৰম্ভ)",
            phoneField = "১০ সংখ্যাৰ মোবাইল নম্বৰ",
            addressLabel = "সম্পূৰ্ণ ঠিকনা (Address) *",
            addressError = "অনুগ্ৰহ কৰি কমেও ৬ আখৰৰ ঠিকনা লিখক",
            addressField = "ঠিকনা",
            regionDetailsTitle = "অঞ্চলৰ বিৱৰণ (Region Details)",
            selectStateLabel = "ৰাজ্য বাছনি কৰক (State) *",
            selectDistrictLabel = "জিলা বাছনি কৰক (District) *",
            districtError = "অনুগ্ৰহ কৰি জিলা বাছনি কৰক",
            districtField = "জিলা",
            selectSubDistrictLabel = "$subLocal বাছনি কৰক ($subEn) *",
            subDistrictError = "অনুগ্ৰহ কৰি $subLocal বাছনি কৰক",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "কোনো $subLocal উপলব্ধ নহয়",
            positionLabel = "পদবী (Position)",
            defaultPosition = "$subLocal সাংবাদিক ($subEn Reporter)",
            categoryLabel = "আগ্ৰহৰ শ্ৰেণী *",
            categoryError = "আগ্ৰহৰ শ্ৰেণী লিখক",
            categoryField = "আগ্ৰহৰ শ্ৰেণী",
            educationLabel = "শিক্ষাগত অৰ্হতা *",
            educationError = "শিক্ষাগত অৰ্হতা লিখক",
            educationField = "শিক্ষাগত অৰ্হতা",
            orgLabel = "বৰ্তমানৰ প্ৰতিষ্ঠান / পেছা *",
            orgError = "বৰ্তমানৰ প্ৰতিষ্ঠান বা পেছা লিখক",
            orgField = "বৰ্তমানৰ প্ৰতিষ্ঠান / পেছা",
            additionalMessageLabel = "অতিৰিক্ত বাৰ্তা (ঐচ্ছিক / Optional)",
            messagePlaceholder = "আপোনাৰ অভিজ্ঞতা বা অন্যান্য তথ্য লিখক...",
            defaultMessage = "মই আলফা নিউজ সাংবাদিক হিচাপে কাম কৰিবলৈ আগ্ৰহী",
            rulesAgreeCheckbox = "মই ওপৰৰ সকলো নিয়ম পঢ়িছো আৰু সম্পূৰ্ণৰূপে সন্মত।",
            rulesAgreeError = "অনুগ্ৰহ কৰি ওপৰৰ নিয়মসমূহত সন্মতি দিয়ক *",
            rulesField = "নিয়মৰ সন্মতি",
            validationBanner = "অনুগ্ৰহ কৰি ৰঙা ৰঙেৰে চিহ্নিত সকলো প্ৰয়োজনীয় তথ্য সঠিককৈ পূৰণ কৰক।",
            toastFieldPrompt = { field -> "অনুগ্ৰহ কৰি $field সঠিককৈ লিখক" },
            submitButton = "আবেদন দাখিল কৰক",
            submitFailedToast = "আবেদন দাখিল কৰাত সমস্যা হৈছে। অনুগ্ৰহ কৰি পুনৰ চেষ্টা কৰক।",
            approvedTitle = "অভিনন্দন! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal ৰ বাবে আপোনাৰ আবেদন অনুমোদিত হৈছে। আপুনি এতিয়া আলফা নিউজৰ অনুমোদিত সাংবাদিক!" },
            reapplyTitle = "পৰীক্ষাধীন ⏳",
            reapplyMessage = "আপোনাৰ পুনৰ আবেদন সফলতাৰে দাখিল হৈছে। আমাৰ সম্পাদকীয় দলে শীঘ্ৰেই পৰীক্ষা কৰিব।",
            conflictTitle = "পৰীক্ষাধীন ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal অঞ্চলত ইতিমধ্যে এজন সক্ৰিয় সাংবাদিক$repInfo কৰ্মৰত আছে। সেয়ে আপোনাৰ আবেদন বিশেষ পৰ্যালোচনাৰ বাবে পঠিওৱা হৈছে।\n\nসম্পাদকীয় ডেস্ক চেটত আপোনালৈ বাৰ্তা পঠিওৱা হৈছে।" },
            conflictChatText = { name, mandal -> "নমস্কাৰ ${name.ifEmpty { "বন্ধু" }}, আপুনি বাছনি কৰা $mandal $subLocal অঞ্চলত ইতিমধ্যে এজন সক্ৰিয় সাংবাদিক আছে।\n\nসেয়ে আপোনাৰ আবেদন বিশেষ পৰ্যালোচনাৰ বাবে পঠিওৱা হৈছে। আমাৰ সম্পাদকীয় দলে শীঘ্ৰেই যোগাযোগ কৰিব। ধন্যবাদ!" },
            conflictNotifTitle = "আপোনাৰ আবেদন পৰীক্ষাধীন ⏳",
            submittedTitle = "আবেদন লাভ কৰা হ’ল",
            submittedMessage = "আপোনাৰ আবেদন সফলতাৰে লাভ কৰা হৈছে। আমাৰ দলে আপোনাৰ $subLocal বিৱৰণ পৰীক্ষা কৰি শীঘ্ৰেই যোগাযোগ কৰিব।",
            openChatButton = "সম্পাদকীয় ডেস্ক চেট",
            okButton = "ঠিক আছে (OK)",
            whatsappGroupButton = "WhatsApp গ্ৰুপত যোগ দিয়ক",
            supportHelpText = "যিকোনো কাৰিকৰী সমস্যা হ’লে $SUPPORT_WHATSAPP_NUMBER নম্বৰত WhatsApp বাৰ্তা পঠিয়াওক। অনুগ্ৰহ কৰি নম্বৰটো চেভ কৰক।",
            supportWhatsappButton = "WhatsApp সহায় ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER কপি হ’ল। অনুগ্ৰহ কৰি নম্বৰটো চেভ কৰক।"
        )
        Language.URDU -> ReporterFormStrings(
            loginRequiredTitle = "لاگ ان ضروری ہے",
            loginRequiredDesc = "بطور رپورٹر درخواست دینے کے لیے براہ کرم اپنے موبائل نمبر سے لاگ ان کریں۔",
            loginButton = "لاگ ان کریں",
            closeButton = "بند کریں (Close)",
            pendingTitle = "زیرِ جائزہ ہے (PENDING)",
            pendingDesc = "آپ پہلے ہی درخواست جمع کر چکے ہیں۔ ہماری ایڈیٹوریل ٹیم جلد اس کا جائزہ لے گی۔",
            rulesTitle = "رپورٹر ہدایات",
            rulesSubtitle = "الفا نیوز رپورٹر بننے کے لیے براہ کرم درج ذیل اصولوں پر عمل کریں:",
            rule1Title = "روزانہ کم از کم ایک خبر",
            rule1Desc = "باقاعدگی سے خبریں بھیجیں۔ آپ کی $subLocal سے روزانہ کم از کم ایک مقامی خبر لازمی ہے۔",
            rule2Title = "تیز اور درست معلومات",
            rule2Desc = "تازہ اور مصدقہ مقامی خبریں جلد از جلد قارئین تک پہنچائیں۔",
            rule3Title = "معیار اور ایڈیٹوریل اختیار",
            rule3Desc = "اگر باقاعدہ اور معیاری خبریں نہ بھیجی جائیں تو ایڈیٹوریل ڈیسک کو دوسرا رپورٹر مقرر کرنے کا اختیار ہوگا۔",
            appFormTitle = "رپورٹر درخواست فارم",
            fullNameLabel = "پورا نام (Full Name) *",
            fullNameError = "براہ کرم کم از کم 3 حروف کا پورا نام درج کریں",
            fullNameField = "پورا نام",
            fatherNameLabel = "والد کا نام (Father's Name) *",
            fatherNameError = "براہ کرم کم از کم 3 حروف کا والد کا نام درج کریں",
            fatherNameField = "والد کا نام",
            phoneLabel = "موبائل نمبر (10 ہندسے) *",
            phoneError = "براہ کرم درست 10 ہندسوں کا موبائل نمبر درج کریں (6-9 سے شروع)",
            phoneField = "10 ہندسوں کا موبائل نمبر",
            addressLabel = "مکمل پتہ (Address) *",
            addressError = "براہ کرم کم از کم 6 حروف کا پتہ درج کریں",
            addressField = "مکمل پتہ",
            regionDetailsTitle = "علاقے کی تفصیلات (Region Details)",
            selectStateLabel = "ریاست منتخب کریں (State) *",
            selectDistrictLabel = "ضلع منتخب کریں (District) *",
            districtError = "براہ کرم ضلع منتخب کریں",
            districtField = "ضلع",
            selectSubDistrictLabel = "$subLocal منتخب کریں ($subEn) *",
            subDistrictError = "براہ کرم $subLocal منتخب کریں",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "کوئی $subLocal دستیاب نہیں",
            positionLabel = "عہدہ (Position)",
            defaultPosition = "$subLocal رپورٹر ($subEn Reporter)",
            categoryLabel = "پسندیدہ زمرہ *",
            categoryError = "براہ کرم پسندیدہ زمرہ درج کریں",
            categoryField = "پسندیدہ زمرہ",
            educationLabel = "تعلیمی قابلیت *",
            educationError = "براہ کرم تعلیمی قابلیت درج کریں",
            educationField = "تعلیمی قابلیت",
            orgLabel = "موجودہ ادارہ / پیشہ *",
            orgError = "براہ کرم موجودہ ادارہ یا پیشہ درج کریں",
            orgField = "موجودہ ادارہ / پیشہ",
            additionalMessageLabel = "اضافی پیغام (اختیاری / Optional)",
            messagePlaceholder = "اپنا تجربہ یا دیگر تفصیلات لکھیں...",
            defaultMessage = "میں الفا نیوز رپورٹر کے طور پر کام کرنے کا خواہشمند ہوں",
            rulesAgreeCheckbox = "میں نے اوپر دی گئی تمام ہدایات پڑھ لی ہیں اور مکمل طور پر متفق ہوں۔",
            rulesAgreeError = "براہ کرم اوپر دی گئی ہدایات سے اتفاق کریں *",
            rulesField = "ہدایات سے اتفاق",
            validationBanner = "براہ کرم سرخ رنگ میں نشان زد تمام ضروری تفصیلات درست طریقے سے بھریں۔",
            toastFieldPrompt = { field -> "براہ کرم $field درست طریقے سے درج کریں" },
            submitButton = "درخواست جمع کریں",
            submitFailedToast = "درخواست جمع کرنے میں مسئلہ پیش آیا۔ دوبارہ کوشش کریں۔",
            approvedTitle = "مبارک ہو! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal کے لیے آپ کی درخواست منظور ہو گئی ہے۔ آپ اب الفا نیوز کے باضابطہ رپورٹر ہیں!" },
            reapplyTitle = "زیرِ جائزہ ہے ⏳",
            reapplyMessage = "آپ کی دوبارہ درخواست کامیابی سے جمع ہو گئی ہے۔ ہماری ایڈیٹوریل ٹیم جلد جائزہ لے گی۔",
            conflictTitle = "زیرِ جائزہ ہے ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal میں پہلے سے ایک فعال رپورٹر$repInfo موجود ہیں۔ اس لیے آپ کی درخواست خصوصی جائزے کے لیے بھیجی گئی ہے۔\n\nایڈیٹوریل ڈیسک چیٹ میں آپ کو پیغام بھیجا گیا ہے۔" },
            conflictChatText = { name, mandal -> "السلام علیکم ${name.ifEmpty { "دوست" }}، آپ کی منتخب کردہ $mandal $subLocal میں پہلے سے ایک فعال رپورٹر موجود ہیں۔\n\nاس لیے آپ کی درخواست خصوصی جائزے کے لیے بھیجی گئی ہے۔ ہماری ایڈیٹوریل ٹیم جلد رابطہ کرے گی۔ شکریہ!" },
            conflictNotifTitle = "آپ کی درخواست زیرِ جائزہ ہے ⏳",
            submittedTitle = "درخواست موصول ہو گئی",
            submittedMessage = "آپ کی درخواست کامیابی سے موصول ہو گئی ہے۔ ہماری ٹیم آپ کی $subLocal تفصیلات جانچ کر جلد رابطہ کرے گی۔",
            openChatButton = "ایڈیٹوریل ڈیسک چیٹ",
            okButton = "ٹھیک ہے (OK)",
            whatsappGroupButton = "WhatsApp گروپ میں شامل ہوں",
            supportHelpText = "اگر کوئی تکنیکی مسئلہ ہو تو $SUPPORT_WHATSAPP_NUMBER پر WhatsApp پیغام بھیجیں۔ براہ کرم یہ نمبر محفوظ کر لیں۔",
            supportWhatsappButton = "WhatsApp مدد ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER کاپی ہو گیا۔ براہ کرم نمبر محفوظ کریں۔"
        )
        Language.ENGLISH -> ReporterFormStrings(
            loginRequiredTitle = "Login Required",
            loginRequiredDesc = "Please sign in with your mobile number to apply as an Alfa News Reporter.",
            loginButton = "Login",
            closeButton = "Close",
            pendingTitle = "Under Review (PENDING)",
            pendingDesc = "You already have an active reporter application under review. Our editorial team will review it shortly.",
            rulesTitle = "Reporter Guidelines",
            rulesSubtitle = "Please follow these editorial guidelines to join as an Alfa News Reporter:",
            rule1Title = "At Least One Report Daily",
            rule1Desc = "Submit local news regularly. At least one verified news story from your $subEn every day is expected.",
            rule2Title = "Timely & Accurate Reporting",
            rule2Desc = "Deliver verified local updates to readers as promptly as possible.",
            rule3Title = "Quality & Editorial Standards",
            rule3Desc = "If consistent, quality reporting is not maintained, the Editorial Desk reserves the right to assign another reporter.",
            appFormTitle = "Reporter Application Form",
            fullNameLabel = "Full Name *",
            fullNameError = "Please enter your full name (at least 3 characters)",
            fullNameField = "Full Name",
            fatherNameLabel = "Father's Name *",
            fatherNameError = "Please enter father's name (at least 3 characters)",
            fatherNameField = "Father's Name",
            phoneLabel = "Phone Number (10 Digits) *",
            phoneError = "Please enter a valid 10-digit mobile number (starting with 6-9)",
            phoneField = "10-digit Phone Number",
            addressLabel = "Address *",
            addressError = "Please enter your full address (at least 6 characters)",
            addressField = "Address",
            regionDetailsTitle = "Region Details",
            selectStateLabel = "Select State *",
            selectDistrictLabel = "Select District *",
            districtError = "Please select a district",
            districtField = "District",
            selectSubDistrictLabel = "Select $subEn *",
            subDistrictError = "Please select your $subEn",
            subDistrictField = subEn,
            noSubDistrictsAvailable = "No $subEn available",
            positionLabel = "Position",
            defaultPosition = "$subEn Reporter",
            categoryLabel = "Interested Category *",
            categoryError = "Please enter your interested category",
            categoryField = "Interested Category",
            educationLabel = "Education Qualification *",
            educationError = "Please enter your education qualification",
            educationField = "Education Qualification",
            orgLabel = "Current Organization / Occupation *",
            orgError = "Please enter your current organization or occupation",
            orgField = "Current Organization",
            additionalMessageLabel = "Additional Message (Optional)",
            messagePlaceholder = "Share your reporting experience or notes...",
            defaultMessage = "Interested in working as an Alfa News Reporter",
            rulesAgreeCheckbox = "I have read and agree to all the reporter guidelines above.",
            rulesAgreeError = "Please read and accept the guidelines above *",
            rulesField = "Accept Guidelines",
            validationBanner = "Please fill in all required fields highlighted in red before submitting.",
            toastFieldPrompt = { field -> "Please enter $field properly" },
            submitButton = "Submit Application",
            submitFailedToast = "Submission failed. Please try again.",
            approvedTitle = "Congratulations! 🎉",
            approvedMessage = { mandal -> "Your application for $mandal $subEn has been approved. You are now an authorized Alfa News Reporter!" },
            reapplyTitle = "Under Review ⏳",
            reapplyMessage = "Your re-application has been submitted successfully. Our editorial team will review it shortly.",
            conflictTitle = "Under Review ⏳",
            conflictMessage = { mandal, repInfo -> "An active reporter$repInfo is already assigned to $mandal $subEn. Your application has been sent for special review by our Editorial Desk.\n\nA message has been sent to your Editorial Desk Chat where you can reply directly." },
            conflictChatText = { name, mandal -> "Hello ${name.ifEmpty { "Friend" }}, an active reporter is already assigned to $mandal $subEn.\n\nYour application has been forwarded for special review by our Editorial Desk. Our team will reach out shortly. You may reply directly here if you have any details to share. Thank you!" },
            conflictNotifTitle = "Your application is under review ⏳",
            submittedTitle = "Application Submitted",
            submittedMessage = "Your application has been received. Our editorial team will review your $subEn details and contact you soon.",
            openChatButton = "Editorial Desk Chat",
            okButton = "OK",
            whatsappGroupButton = "Join WhatsApp Group",
            supportHelpText = "If you face any technical issues, send a WhatsApp message to $SUPPORT_WHATSAPP_NUMBER. Please save this number.",
            supportWhatsappButton = "WhatsApp Support ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER copied! Please save this number."
        )
        Language.TELUGU -> ReporterFormStrings(
            loginRequiredTitle = "లాగిన్ అవసరం",
            loginRequiredDesc = "విలేకరిగా దరఖాస్తు చేసుకోవడానికి దయచేసి మీ మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి.",
            loginButton = "లాగిన్ అవ్వండి",
            closeButton = "రద్దు చేయి (Close)",
            pendingTitle = "పరిశీలనలో ఉంది (PENDING)",
            pendingDesc = "మీరు ఇప్పటికే ఒక దరఖాస్తును సమర్పించారు. అది ప్రస్తుతం పరిశీలనలో ఉంది. మా ప్రతినిధులు త్వరలోనే మీ దరఖాస్తును పరిశీలిస్తారు.",
            rulesTitle = "విలేకరి నిబంధనలు",
            rulesSubtitle = "ఆల్ఫా న్యూస్ విలేకరిగా చేరడానికి క్రింది నిబంధనలను పాటించాలి:",
            rule1Title = "ప్రతిరోజూ కనీసం ఒక వార్త",
            rule1Desc = "రెగ్యులర్‌గా వార్తలు పెట్టాలి. మీ $subLocal కు సంబంధించిన వార్త ప్రతిరోజూ కనీసం ఒక్కటైనా తప్పనిసరిగా ఉండాలి.",
            rule2Title = "త్వరితగతిన సమాచారం",
            rule2Desc = "వార్తలను వీలైనంత త్వరగా తాజా సమాచారంతో అందించగలగాలి.",
            rule3Title = "నాణ్యత & యాజమాన్య హక్కు",
            rule3Desc = "మీరు నాణ్యమైన వార్తలు అందించడంలో విఫలమైతే వెంటనే మిమ్మల్ని మార్చి వేరే విలేకరిని నియమించుకునే హక్కు యాజమాన్యానికి ఉంటుంది.",
            appFormTitle = "విలేకరి దరఖాస్తు ఫారం",
            fullNameLabel = "పూర్తి పేరు (Full Name) *",
            fullNameError = "కనీసం 3 అక్షరాలతో పూర్తి పేరు నమోదు చేయండి",
            fullNameField = "పూర్తి పేరు",
            fatherNameLabel = "తండ్రి పేరు (Father's Name) *",
            fatherNameError = "కనీసం 3 అక్షరాలతో తండ్రి పేరు నమోదు చేయండి",
            fatherNameField = "తండ్రి పేరు",
            phoneLabel = "ఫోన్ నంబర్ (10 అంకెలు) *",
            phoneError = "చెల్లుబాటు అయ్యే 10 అంకెల మొబైల్ నంబర్ నమోదు చేయండి (6-9 తో ప్రారంభం కావాలి)",
            phoneField = "10 అంకెల ఫోన్ నంబర్",
            addressLabel = "చిరునామా (Address) *",
            addressError = "కనీసం 6 అక్షరాలతో పూర్తి చిరునామా నమోదు చేయండి",
            addressField = "చిరునామా",
            regionDetailsTitle = "ప్రాంతం వివరాలు",
            selectStateLabel = "రాష్ట్రం ఎంచుకోండి *",
            selectDistrictLabel = "జిల్లా ఎంచుకోండి *",
            districtError = "దయచేసి జిల్లాను ఎంచుకోండి",
            districtField = "జిల్లా",
            selectSubDistrictLabel = "$subLocal ఎంచుకోండి *",
            subDistrictError = "దయచేసి $subLocal ను ఎంచుకోండి",
            subDistrictField = subLocal,
            noSubDistrictsAvailable = "మండలాలు అందుబాటులో లేవు",
            positionLabel = "హోదా (Position)",
            defaultPosition = "మండల రిపోర్టర్ ($subEn Reporter)",
            categoryLabel = "ఆసక్తి ఉన్న కేటగిరీ *",
            categoryError = "ఆసక్తి ఉన్న కేటగిరీని నమోదు చేయండి",
            categoryField = "ఆసక్తి ఉన్న కేటగిరీ",
            educationLabel = "విద్యార్హత *",
            educationError = "విద్యార్హతను నమోదు చేయండి",
            educationField = "విద్యార్హత",
            orgLabel = "ప్రస్తుత సంస్థ / వృత్తి *",
            orgError = "ప్రస్తుత సంస్థ లేదా వృత్తిని నమోదు చేయండి",
            orgField = "ప్రస్తుత సంస్థ",
            additionalMessageLabel = "సందేశం (ఐచ్ఛికం / Optional)",
            messagePlaceholder = "మీ అనుభవం లేదా అదనపు వివరాలు వ్రాయండి...",
            defaultMessage = "విలేకరిగా పనిచేయడానికి ఆసక్తిగా ఉన్నాను",
            rulesAgreeCheckbox = "నేను పై నిబంధనలన్నింటినీ చదివాను, వీటికి పూర్తిగా అంగీకరిస్తున్నాను.",
            rulesAgreeError = "దయచేసి పై నిబంధనలను చదివి అంగీకరించండి *",
            rulesField = "నిబంధనలు అంగీకరించండి",
            validationBanner = "దయచేసి ఎరుపు రంగులో ఉన్న వివరాలన్నీ సరిగ్గా నింపిన తర్వాతే సబ్మిట్ చేయండి.",
            toastFieldPrompt = { field -> "$field సరిగ్గా నమోదు చేయండి" },
            submitButton = "దరఖాస్తును సమర్పించండి",
            submitFailedToast = "సమర్పించడం విఫలమైంది. దయచేసి మళ్లీ ప్రయత్నించండి.",
            approvedTitle = "అభినందనలు! 🎉",
            approvedMessage = { mandal -> "$mandal $subLocal కు మీ దరఖాస్తు ఆమోదించబడింది. మీరు ఇప్పుడు ఆల్ఫా న్యూస్ రిపోర్టర్‌గా నియమించబడ్డారు!" },
            reapplyTitle = "పరిశీలనలో ఉంది ⏳",
            reapplyMessage = "మీ రీ-అప్లికేషన్ విజయవంతంగా సమర్పించబడింది. మా అడ్మిన్ ప్రతినిధులు త్వరలోనే పరిశీలిస్తారు.",
            conflictTitle = "పరిశీలనలో ఉంది ⏳",
            conflictMessage = { mandal, repInfo -> "$mandal $subLocal కు ఇప్పటికే క్రియాశీల విలేకరి$repInfo ఉన్నారు. అందువల్ల మీ దరఖాస్తు అడ్మిన్ ప్రత్యేక పరిశీలనకు పంపబడింది.\n\nఅడ్మిన్ డెస్క్ నుండి మీకు సందేశం (Message) వచ్చింది. మీరు చాట్ ఓపెన్ చేసి అడ్మిన్‌కు రిప్లై ఇవ్వవచ్చు." },
            conflictChatText = { name, mandal -> "నమస్కారం ${name.ifEmpty { "మిత్రమా" }}, మీరు కోరిన $mandal $subLocal కు ఇప్పటికే క్రియాశీల విలేకరి ఉన్నారు.\n\nఅందువల్ల మీ దరఖాస్తు అడ్మిన్ ప్రత్యేక పరిశీలనకు పంపబడింది. మా అడ్మిన్ టీమ్ పరిశీలించి త్వరలోనే మిమ్మల్ని సంప్రదిస్తారు. మీకు ఏవైనా సందేహాలున్నా లేదా మీ వివరాలు తెలియజేయాలన్నా ఇక్కడే అడ్మిన్‌కు నేరుగా మెసేజ్ / రిప్లై ఇవ్వవచ్చు. ధన్యవాదాలు!" },
            conflictNotifTitle = "మీ దరఖాస్తు పరిశీలనలో ఉంది ⏳",
            submittedTitle = "దరఖాస్తు సమర్పించబడింది",
            submittedMessage = "మీ దరఖాస్తు విజయవంతంగా మాకు అందింది. మీ $subLocal కు సంబంధించిన వివరాలను మా బృందం పరిశీలించి త్వరలో సంప్రదిస్తుంది.",
            openChatButton = "అడ్మిన్ డెస్క్ చాట్ (Open Chat)",
            okButton = "సరే (OK)",
            whatsappGroupButton = "WhatsApp గ్రూప్‌లో చేరండి",
            supportHelpText = "సాంకేతిక ఇబ్బందులు ఏమైనా ఉంటే $SUPPORT_WHATSAPP_NUMBER నంబర్‌కు WhatsApp లో మెసేజ్ చేయండి. దయచేసి ఈ నంబర్‌ను సేవ్ చేసుకోండి.",
            supportWhatsappButton = "WhatsApp సహాయం ($SUPPORT_WHATSAPP_NUMBER)",
            supportCopyToast = "$SUPPORT_WHATSAPP_NUMBER కాపీ చేయబడింది. దయచేసి సేవ్ చేసుకోండి."
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JoinReporterPageView(
    onClose: () -> Unit,
    onNavigateToLogin: () -> Unit,
    onOpenChat: (() -> Unit)? = null,
    prefill: RecruitmentApplyPrefill? = null
) {
    val context = LocalContext.current
    val prefs = remember { PreferenceManager.getInstance(context) }
    val currentUser = FirebaseService.auth.currentUser
    val isUserLoggedIn = currentUser != null

    var rulesCheckboxChecked by remember { mutableStateOf(false) }

    var fullName by remember { mutableStateOf("") }
    var fatherName by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var address by remember { mutableStateOf("") }
    var position by remember { mutableStateOf("") }
    var interestedArea by remember { mutableStateOf("") }
    var education by remember { mutableStateOf("") }
    var currentOrg by remember { mutableStateOf("") }

    val initialStateCode = remember(prefill) {
        prefill?.stateCode
            ?: EditionRegistry.resolveStateCode(null, prefill?.district)
            ?: prefs.getEffectiveStateCode()
    }
    var selectedState by remember(prefill) { mutableStateOf(initialStateCode.code) }
    var selectedDistrict by remember(prefill) {
        mutableStateOf(
            prefill?.district?.takeIf { it.isNotBlank() }
                ?: prefs.getEffectiveDistrict()
                ?: ""
        )
    }
    var selectedMandal by remember(prefill) {
        mutableStateOf(
            prefill?.mandal?.takeIf { it.isNotBlank() }
                ?: prefs.selectedMandal
                ?: ""
        )
    }
    var additionalMessage by remember { mutableStateOf("") }
    val isStateLocked = prefs.isRegionSetupDone

    var occupiedMandals by remember { mutableStateOf<Set<String>>(emptySet()) }
    var isLoadingOccupied by remember { mutableStateOf(false) }

    val scrollState = rememberScrollState()

    // Dropdown expanded states
    var stateExpanded by remember { mutableStateOf(false) }
    var districtExpanded by remember { mutableStateOf(false) }
    var mandalExpanded by remember { mutableStateOf(false) }

    var isSubmitting by remember { mutableStateOf(false) }
    var hasPendingApplication by remember { mutableStateOf(false) }
    var submissionResult by remember { mutableStateOf<SubmissionResult?>(null) }

    val scope = rememberCoroutineScope()

    val selectedStateCode = remember(selectedState) {
        StateCode.fromCode(selectedState) ?: StateCode.TS
    }
    val formLanguage = remember(selectedStateCode) {
        EditionRegistry.validateLanguageForState(selectedStateCode, prefs.language)
    }
    val strings = remember(selectedStateCode, formLanguage) {
        getReporterFormStrings(selectedStateCode, formLanguage)
    }
    val headlineFont: FontFamily = remember(formLanguage) { getHeadlineFontFamily(formLanguage) }
    val bodyFont: FontFamily = remember(formLanguage) { getBodyFontFamily(formLanguage) }

    val stateOptions = remember {
        EditionRegistry.ALL_EDITIONS_LIST.map { ed ->
            val label = if (ed.nameNative == ed.nameEn) ed.nameEn else "${ed.nameNative} (${ed.nameEn})"
            ed.stateCode.code to label
        }
    }
    val selectedStateName = stateOptions.find { it.first == selectedStateCode.code }?.second ?: ""

    val districtsList = remember(selectedStateCode) {
        EditionRegistry.EDITIONS[selectedStateCode]?.districts ?: emptyList()
    }

    // Ensure prefilled district belongs to selected state
    LaunchedEffect(selectedStateCode, districtsList) {
        if (selectedDistrict.isNotEmpty() && !districtsList.contains(selectedDistrict)) {
            selectedDistrict = ""
            selectedMandal = ""
        }
    }

    val mandalsList = remember(selectedStateCode, selectedDistrict) {
        if (selectedDistrict.isBlank()) {
            emptyList()
        } else {
            Constants.MANDAL_DATA[selectedDistrict]
                ?: EditionRegistry.getSubDistrictsForDistrict(selectedDistrict, selectedStateCode)
        }
    }

    // Validation focus markers (Positions relative to scrollable content)
    var fullNameY by remember { mutableFloatStateOf(0f) }
    var fatherNameY by remember { mutableFloatStateOf(0f) }
    var phoneY by remember { mutableFloatStateOf(0f) }
    var addressY by remember { mutableFloatStateOf(0f) }
    var districtY by remember { mutableFloatStateOf(0f) }
    var mandalY by remember { mutableFloatStateOf(0f) }
    var positionY by remember { mutableFloatStateOf(0f) }
    var areaY by remember { mutableFloatStateOf(0f) }
    var educationY by remember { mutableFloatStateOf(0f) }
    var orgY by remember { mutableFloatStateOf(0f) }
    var messageY by remember { mutableFloatStateOf(0f) }

    var hasAttemptedSubmit by remember { mutableStateOf(false) }

    val cleanPhone = remember(phone) {
        val digits = phone.filter { it.isDigit() }
        if (digits.length > 10) digits.takeLast(10) else digits
    }
    val isPhoneValid = remember(cleanPhone) {
        cleanPhone.length == 10 && cleanPhone.matches(Regex("^[6-9]\\d{9}$"))
    }
    val isFullNameValid = remember(fullName) { fullName.trim().length >= 3 }
    val isFatherNameValid = remember(fatherName) { fatherName.trim().length >= 3 }
    val isAddressValid = remember(address) { address.trim().length >= 6 }
    val isDistrictValid = remember(selectedDistrict) { selectedDistrict.isNotBlank() }
    val isMandalValid = remember(selectedMandal) { selectedMandal.isNotBlank() }
    val isCategoryValid = remember(interestedArea) { interestedArea.trim().length >= 2 }
    val isEducationValid = remember(education) { education.trim().length >= 2 }
    val isOrgValid = remember(currentOrg) { currentOrg.trim().length >= 2 }
    val isRulesValid = rulesCheckboxChecked

    val isFormValid = isFullNameValid && isFatherNameValid && isPhoneValid && isAddressValid &&
            isDistrictValid && isMandalValid && isCategoryValid && isEducationValid &&
            isOrgValid && isRulesValid

    // Coordinates of the scrollable content for relative calculation
    var contentCoordinates by remember { mutableStateOf<androidx.compose.ui.layout.LayoutCoordinates?>(null) }

    LaunchedEffect(Unit) {
        val currentUid = currentUser?.uid

        // 1. Check pending application status (strictly bounded query)
        if (!currentUid.isNullOrEmpty()) {
            launch {
                try {
                    val pendingSnap = withTimeoutOrNull(5000L) {
                        FirebaseService.db.collection("reporter_applications")
                            .whereEqualTo("userId", currentUid)
                            .whereEqualTo("status", "PENDING")
                            .limit(5)
                            .get()
                            .await()
                    }
                    if (pendingSnap != null) {
                        hasPendingApplication = !pendingSnap.isEmpty
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }

            // 2. Pre-fill user profile info if available
            launch {
                try {
                    val userDoc = withTimeoutOrNull(5000L) {
                        FirebaseService.db.collection("users").document(currentUid).get().await()
                    }
                    if (userDoc?.exists() == true) {
                        if (fullName.isEmpty()) fullName = userDoc.getString("name") ?: ""
                        if (phone.isEmpty()) {
                            val p = userDoc.getString("phone") ?: currentUser.phoneNumber ?: ""
                            val cleanDigits = p.replace("+91", "").filter { it.isDigit() }
                            phone = if (cleanDigits.length > 10) cleanDigits.takeLast(10) else cleanDigits
                        }
                        if (address.isEmpty()) address = userDoc.getString("address") ?: ""

                        val docDist = userDoc.getString("district")?.trim() ?: ""
                        val docStateRaw = userDoc.getString("stateCode") ?: userDoc.getString("state")
                        val resolvedDocState = EditionRegistry.resolveStateCode(docStateRaw, docDist)
                        if (!isStateLocked && resolvedDocState != null && selectedDistrict.isEmpty()) {
                            selectedState = resolvedDocState.code
                        }
                        if (selectedDistrict.isEmpty() && docDist.isNotEmpty()) {
                            val stateToCheck = if (isStateLocked) selectedStateCode else (resolvedDocState ?: selectedStateCode)
                            val allowedDistricts = EditionRegistry.EDITIONS[stateToCheck]?.districts ?: emptyList()
                            if (allowedDistricts.contains(docDist)) {
                                selectedDistrict = docDist
                            }
                        }
                    }
                } catch (e: Exception) {
                    e.printStackTrace()
                }
            }
        }
    }

    // 3. Strictly bounded, state-aware occupied sub-district lookup for the selected district
    LaunchedEffect(selectedStateCode, selectedDistrict) {
        if (selectedDistrict.isBlank()) {
            occupiedMandals = emptySet()
            isLoadingOccupied = false
            return@LaunchedEffect
        }
        isLoadingOccupied = true
        try {
            val usersSnapshot = withTimeoutOrNull(5000L) {
                FirebaseService.db.collection("users")
                    .whereIn("role", listOf("REPORTER", 2, 2.0, "2"))
                    .whereEqualTo("district", selectedDistrict.trim())
                    .limit(100)
                    .get()
                    .await()
            }
            if (usersSnapshot != null) {
                val userMandals = usersSnapshot.documents.mapNotNull { doc ->
                    if (doc.getBoolean("suspended") == true || doc.getBoolean("previouslyDowngraded") == true) {
                        return@mapNotNull null
                    }
                    val repStateRaw = (doc.get("stateCode") as? String) ?: (doc.get("state") as? String)
                    val repState = EditionRegistry.resolveStateCode(repStateRaw, null)
                    if (repState != null && repState != selectedStateCode) {
                        return@mapNotNull null
                    }
                    val dist = (doc.get("district") as? String)?.trim() ?: ""
                    val mandal = (doc.get("assignedMandal") as? String)?.trim()?.takeIf { it.isNotEmpty() }
                        ?: (doc.get("mandal") as? String)?.trim() ?: ""
                    if (dist.isNotEmpty() && mandal.isNotEmpty()) {
                        "${selectedStateCode.code}|${dist.lowercase()}|${mandal.lowercase()}"
                    } else null
                }
                occupiedMandals = userMandals.toSet()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        } finally {
            isLoadingOccupied = false
        }
    }

    LaunchedEffect(selectedState) {
        stateExpanded = false
        districtExpanded = false
        mandalExpanded = false
    }

    LaunchedEffect(selectedDistrict) {
        mandalExpanded = false
    }

    Box(
        modifier = Modifier.fillMaxSize()
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 16.dp)
                .onGloballyPositioned { contentCoordinates = it }
                .verticalScroll(scrollState),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Spacer(modifier = Modifier.height(4.dp))

            // 1. GATE 1: User Not Logged In
            if (!isUserLoggedIn) {
                ElevatedCard(
                    modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.elevatedCardColors(
                        containerColor = MaterialTheme.colorScheme.surface
                    ),
                    elevation = CardDefaults.elevatedCardElevation(defaultElevation = 3.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(72.dp)
                                .background(
                                    color = MaterialTheme.colorScheme.primaryContainer,
                                    shape = CircleShape
                                ),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Default.AccountCircle,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(44.dp)
                            )
                        }

                        Text(
                            text = strings.loginRequiredTitle,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = headlineFont,
                            color = MaterialTheme.colorScheme.primary,
                            textAlign = TextAlign.Center
                        )

                        Text(
                            text = strings.loginRequiredDesc,
                            fontSize = 15.sp,
                            fontFamily = bodyFont,
                            lineHeight = 22.sp,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        Button(
                            onClick = onNavigateToLogin,
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = MaterialTheme.colorScheme.primary
                            )
                        ) {
                            Icon(Icons.Default.Login, contentDescription = null, modifier = Modifier.size(20.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = strings.loginButton,
                                fontSize = 16.sp,
                                fontFamily = headlineFont
                            )
                        }

                        OutlinedButton(
                            onClick = onClose,
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text(
                                text = strings.closeButton,
                                fontFamily = bodyFont,
                                fontSize = 15.sp
                            )
                        }
                    }
                }
            } else {
                // Pending Application Banner
                if (hasPendingApplication) {
                    ElevatedCard(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        colors = CardDefaults.elevatedCardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(Icons.Default.Info, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                Text(
                                    text = strings.pendingTitle,
                                    fontSize = 18.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = headlineFont,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                            }
                            Text(
                                text = strings.pendingDesc,
                                fontSize = 14.sp,
                                fontFamily = bodyFont,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                        }
                    }
                }

                // Compact Guidelines / Rules Card
                ElevatedCard(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    elevation = CardDefaults.elevatedCardElevation(defaultElevation = 2.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Gavel,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(22.dp)
                            )
                            Text(
                                text = strings.rulesTitle,
                                fontSize = 17.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = headlineFont,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }

                        Text(
                            text = strings.rulesSubtitle,
                            fontSize = 13.sp,
                            fontFamily = bodyFont,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )

                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.35f))

                        RuleItem(
                            number = "1",
                            title = strings.rule1Title,
                            description = strings.rule1Desc,
                            headlineFont = headlineFont,
                            bodyFont = bodyFont
                        )
                        RuleItem(
                            number = "2",
                            title = strings.rule2Title,
                            description = strings.rule2Desc,
                            headlineFont = headlineFont,
                            bodyFont = bodyFont
                        )
                        RuleItem(
                            number = "3",
                            title = strings.rule3Title,
                            description = strings.rule3Desc,
                            headlineFont = headlineFont,
                            bodyFont = bodyFont
                        )
                    }
                }

                // Form Card 1: Personal Details
                ElevatedCard(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    elevation = CardDefaults.elevatedCardElevation(defaultElevation = 2.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        Text(
                            text = strings.appFormTitle,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold,
                            fontFamily = headlineFont,
                            color = MaterialTheme.colorScheme.primary
                        )

                        OutlinedTextField(
                            value = fullName,
                            onValueChange = { fullName = it },
                            label = { Text(strings.fullNameLabel, fontFamily = bodyFont) },
                            isError = hasAttemptedSubmit && !isFullNameValid,
                            supportingText = if (hasAttemptedSubmit && !isFullNameValid) {
                                { Text(strings.fullNameError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                            } else null,
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> fullNameY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            singleLine = true,
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                errorBorderColor = MaterialTheme.colorScheme.error
                            )
                        )

                        OutlinedTextField(
                            value = fatherName,
                            onValueChange = { fatherName = it },
                            label = { Text(strings.fatherNameLabel, fontFamily = bodyFont) },
                            isError = hasAttemptedSubmit && !isFatherNameValid,
                            supportingText = if (hasAttemptedSubmit && !isFatherNameValid) {
                                { Text(strings.fatherNameError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                            } else null,
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> fatherNameY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            singleLine = true,
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                errorBorderColor = MaterialTheme.colorScheme.error
                            )
                        )

                        OutlinedTextField(
                            value = phone,
                            onValueChange = { input ->
                                val digits = input.filter { it.isDigit() }
                                if (digits.length <= 10) {
                                    phone = digits
                                }
                            },
                            label = { Text(strings.phoneLabel, fontFamily = bodyFont) },
                            isError = hasAttemptedSubmit && !isPhoneValid,
                            supportingText = if (hasAttemptedSubmit && !isPhoneValid) {
                                { Text(strings.phoneError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                            } else null,
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> phoneY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(
                                keyboardType = KeyboardType.Phone
                            ),
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                errorBorderColor = MaterialTheme.colorScheme.error
                            )
                        )

                        OutlinedTextField(
                            value = address,
                            onValueChange = { address = it },
                            label = { Text(strings.addressLabel, fontFamily = bodyFont) },
                            isError = hasAttemptedSubmit && !isAddressValid,
                            supportingText = if (hasAttemptedSubmit && !isAddressValid) {
                                { Text(strings.addressError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                            } else null,
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> addressY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            singleLine = true,
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                errorBorderColor = MaterialTheme.colorScheme.error
                            )
                        )
                    }
                }

                // Form Card 2: Region Details (All 9 States -> District -> Mandal/Tehsil/Taluka/Sub-Division)
                ElevatedCard(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    elevation = CardDefaults.elevatedCardElevation(defaultElevation = 2.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        Text(strings.regionDetailsTitle, fontWeight = FontWeight.Bold, fontFamily = headlineFont)

                        // State Field (Locked to user's selected region once onboarding is done)
                        if (isStateLocked) {
                            OutlinedTextField(
                                value = selectedStateName,
                                onValueChange = {},
                                readOnly = true,
                                enabled = false,
                                label = { Text(strings.selectStateLabel, fontFamily = bodyFont) },
                                modifier = Modifier.fillMaxWidth(),
                                shape = MaterialTheme.shapes.medium,
                                colors = OutlinedTextFieldDefaults.colors(
                                    disabledTextColor = MaterialTheme.colorScheme.onSurface,
                                    disabledBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.4f),
                                    disabledLabelColor = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            )
                        } else {
                            ExposedDropdownMenuBox(
                                expanded = stateExpanded,
                                onExpandedChange = { stateExpanded = !stateExpanded }
                            ) {
                                OutlinedTextField(
                                    value = selectedStateName,
                                    onValueChange = {},
                                    readOnly = true,
                                    label = { Text(strings.selectStateLabel, fontFamily = bodyFont) },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = stateExpanded) },
                                    modifier = Modifier.fillMaxWidth().menuAnchor(),
                                    shape = MaterialTheme.shapes.medium,
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                                        unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
                                    )
                                )
                                ExposedDropdownMenu(
                                    expanded = stateExpanded,
                                    onDismissRequest = { stateExpanded = false }
                                ) {
                                    stateOptions.forEach { (stateCode, stateLabel) ->
                                        DropdownMenuItem(
                                            text = { Text(stateLabel) },
                                            onClick = {
                                                selectedState = stateCode
                                                selectedDistrict = ""
                                                selectedMandal = ""
                                                stateExpanded = false
                                            }
                                        )
                                    }
                                }
                            }
                        }

                        // District Dropdown
                        ExposedDropdownMenuBox(
                            expanded = districtExpanded,
                            onExpandedChange = { districtExpanded = !districtExpanded },
                            modifier = Modifier.onGloballyPositioned {
                                contentCoordinates?.let { parent -> districtY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            }
                        ) {
                            OutlinedTextField(
                                value = selectedDistrict,
                                onValueChange = {},
                                readOnly = true,
                                label = { Text(strings.selectDistrictLabel, fontFamily = bodyFont) },
                                isError = hasAttemptedSubmit && !isDistrictValid,
                                supportingText = if (hasAttemptedSubmit && !isDistrictValid) {
                                    { Text(strings.districtError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                                } else null,
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = districtExpanded) },
                                modifier = Modifier.fillMaxWidth().menuAnchor(),
                                shape = MaterialTheme.shapes.medium,
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedBorderColor = MaterialTheme.colorScheme.primary,
                                    unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                    errorBorderColor = MaterialTheme.colorScheme.error
                                )
                            )
                            ExposedDropdownMenu(
                                expanded = districtExpanded,
                                onDismissRequest = { districtExpanded = false }
                            ) {
                                districtsList.forEach { districtName: String ->
                                    DropdownMenuItem(
                                        text = { Text(districtName) },
                                        onClick = {
                                            selectedDistrict = districtName
                                            selectedMandal = ""
                                            districtExpanded = false
                                        }
                                    )
                                }
                            }
                        }

                        // Sub-District (Mandal / Tehsil / Taluka / Sub-Division) Dropdown
                        if (selectedDistrict.isNotEmpty()) {
                            ExposedDropdownMenuBox(
                                expanded = mandalExpanded,
                                onExpandedChange = { mandalExpanded = !mandalExpanded },
                                modifier = Modifier.onGloballyPositioned {
                                    contentCoordinates?.let { parent -> mandalY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                                }
                            ) {
                                OutlinedTextField(
                                    value = selectedMandal,
                                    onValueChange = {},
                                    readOnly = true,
                                    label = { Text(strings.selectSubDistrictLabel, fontFamily = bodyFont) },
                                    isError = hasAttemptedSubmit && !isMandalValid,
                                    supportingText = if (hasAttemptedSubmit && !isMandalValid) {
                                        { Text(strings.subDistrictError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                                    } else null,
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = mandalExpanded) },
                                    modifier = Modifier.fillMaxWidth().menuAnchor(),
                                    shape = MaterialTheme.shapes.medium,
                                    colors = OutlinedTextFieldDefaults.colors(
                                        focusedBorderColor = MaterialTheme.colorScheme.primary,
                                        unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                        errorBorderColor = MaterialTheme.colorScheme.error
                                    )
                                )
                                ExposedDropdownMenu(
                                    expanded = mandalExpanded,
                                    onDismissRequest = { mandalExpanded = false }
                                ) {
                                    if (mandalsList.isEmpty()) {
                                        DropdownMenuItem(text = { Text(strings.noSubDistrictsAvailable) }, onClick = {})
                                    } else {
                                        mandalsList.forEach { mandalName: String ->
                                            DropdownMenuItem(
                                                text = { Text(mandalName) },
                                                onClick = {
                                                    selectedMandal = mandalName
                                                    mandalExpanded = false
                                                }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Form Card 3: Role & Background
                ElevatedCard(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(16.dp),
                    elevation = CardDefaults.elevatedCardElevation(defaultElevation = 2.dp)
                ) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        OutlinedTextField(
                            value = strings.defaultPosition,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text(strings.positionLabel, fontFamily = bodyFont) },
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> positionY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
                            )
                        )

                        OutlinedTextField(
                            value = interestedArea,
                            onValueChange = { interestedArea = it },
                            label = { Text(strings.categoryLabel, fontFamily = bodyFont) },
                            isError = hasAttemptedSubmit && !isCategoryValid,
                            supportingText = if (hasAttemptedSubmit && !isCategoryValid) {
                                { Text(strings.categoryError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                            } else null,
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> areaY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            singleLine = true,
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                errorBorderColor = MaterialTheme.colorScheme.error
                            )
                        )

                        OutlinedTextField(
                            value = education,
                            onValueChange = { education = it },
                            label = { Text(strings.educationLabel, fontFamily = bodyFont) },
                            isError = hasAttemptedSubmit && !isEducationValid,
                            supportingText = if (hasAttemptedSubmit && !isEducationValid) {
                                { Text(strings.educationError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                            } else null,
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> educationY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            singleLine = true,
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                errorBorderColor = MaterialTheme.colorScheme.error
                            )
                        )

                        OutlinedTextField(
                            value = currentOrg,
                            onValueChange = { currentOrg = it },
                            label = { Text(strings.orgLabel, fontFamily = bodyFont) },
                            isError = hasAttemptedSubmit && !isOrgValid,
                            supportingText = if (hasAttemptedSubmit && !isOrgValid) {
                                { Text(strings.orgError, color = MaterialTheme.colorScheme.error, fontSize = 12.sp, fontFamily = bodyFont) }
                            } else null,
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> orgY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            singleLine = true,
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f),
                                errorBorderColor = MaterialTheme.colorScheme.error
                            )
                        )

                        OutlinedTextField(
                            value = additionalMessage,
                            onValueChange = { additionalMessage = it },
                            label = { Text(strings.additionalMessageLabel, fontFamily = bodyFont) },
                            modifier = Modifier.fillMaxWidth().onGloballyPositioned {
                                contentCoordinates?.let { parent -> messageY = parent.localPositionOf(it, androidx.compose.ui.geometry.Offset.Zero).y }
                            },
                            minLines = 3,
                            placeholder = { Text(strings.messagePlaceholder, fontFamily = bodyFont) },
                            shape = MaterialTheme.shapes.medium,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = MaterialTheme.colorScheme.primary,
                                unfocusedBorderColor = MaterialTheme.colorScheme.outline.copy(alpha = 0.5f)
                            )
                        )
                    }
                }

                // Agreement Checkbox
                Column(modifier = Modifier.fillMaxWidth()) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = if (hasAttemptedSubmit && !rulesCheckboxChecked) MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.25f) else MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.35f),
                        border = BorderStroke(
                            if (hasAttemptedSubmit && !rulesCheckboxChecked) 2.dp else 1.dp,
                            if (hasAttemptedSubmit && !rulesCheckboxChecked) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary.copy(alpha = 0.3f)
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { rulesCheckboxChecked = !rulesCheckboxChecked }
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Checkbox(
                                checked = rulesCheckboxChecked,
                                onCheckedChange = { rulesCheckboxChecked = it }
                            )
                            Text(
                                text = strings.rulesAgreeCheckbox,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Medium,
                                fontFamily = bodyFont,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                    if (hasAttemptedSubmit && !rulesCheckboxChecked) {
                        Text(
                            text = strings.rulesAgreeError,
                            color = MaterialTheme.colorScheme.error,
                            fontSize = 12.sp,
                            fontFamily = bodyFont,
                            modifier = Modifier.padding(start = 8.dp, top = 4.dp)
                        )
                    }
                }

                // Validation Warning Banner before Submit Button
                if (hasAttemptedSubmit && !isFormValid) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.errorContainer.copy(alpha = 0.7f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Default.ErrorOutline, contentDescription = null, tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(20.dp))
                            Text(
                                text = strings.validationBanner,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                fontFamily = bodyFont,
                                fontWeight = FontWeight.Medium,
                                fontSize = 14.sp
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(4.dp))

                Button(
                    onClick = {
                        hasAttemptedSubmit = true

                        if (!isFormValid) {
                            val firstEmptyField = when {
                                !isFullNameValid -> strings.fullNameField to fullNameY
                                !isFatherNameValid -> strings.fatherNameField to fatherNameY
                                !isPhoneValid -> strings.phoneField to phoneY
                                !isAddressValid -> strings.addressField to addressY
                                !isDistrictValid -> strings.districtField to districtY
                                !isMandalValid -> strings.subDistrictField to mandalY
                                !isCategoryValid -> strings.categoryField to areaY
                                !isEducationValid -> strings.educationField to educationY
                                !isOrgValid -> strings.orgField to orgY
                                !rulesCheckboxChecked -> strings.rulesField to Float.MAX_VALUE
                                else -> null
                            }

                            if (firstEmptyField != null) {
                                Toast.makeText(context, strings.toastFieldPrompt(firstEmptyField.first), Toast.LENGTH_SHORT).show()
                                if (firstEmptyField.second != Float.MAX_VALUE) {
                                    scope.launch {
                                        scrollState.animateScrollTo(maxOf(0, firstEmptyField.second.toInt() - 50))
                                    }
                                }
                            }
                            return@Button
                        }

                        val targetPosition = if (position.isNotBlank()) position.trim() else strings.defaultPosition
                        val finalFullName = fullName.trim()
                        val finalFatherName = fatherName.trim()
                        val finalPhone = cleanPhone
                        val finalAddress = address.trim()
                        val finalInterestedArea = interestedArea.trim()
                        val finalEducation = education.trim()
                        val finalCurrentOrg = currentOrg.trim()
                        val finalMessage = if (additionalMessage.isNotBlank()) additionalMessage.trim() else strings.defaultMessage

                        scope.launch {
                            isSubmitting = true
                            var submittedSuccessfully = false
                            var wasAutoApproved = false
                            var isReapplication = false
                            var isConflict = false
                            var existingRepName = ""

                            // 1. Try Cloud Function first (authoritative state-aware vacancy check + auto-approval)
                            try {
                                val result = FirebaseFunctionsService.submitReporterApplication(
                                    fullName = finalFullName,
                                    fatherName = finalFatherName,
                                    phone = finalPhone,
                                    address = finalAddress,
                                    position = targetPosition,
                                    interestedArea = finalInterestedArea,
                                    education = finalEducation,
                                    currentOrg = finalCurrentOrg,
                                    state = selectedStateCode.code,
                                    district = selectedDistrict.trim(),
                                    mandal = selectedMandal.trim(),
                                    message = finalMessage,
                                    userId = FirebaseService.auth.currentUser?.uid,
                                    language = formLanguage.code
                                )
                                if (result.isSuccess) {
                                    submittedSuccessfully = true
                                    val data = result.getOrNull()
                                    wasAutoApproved = data?.get("autoApproved") == true
                                    isReapplication = data?.get("isPreviouslyDowngraded") == true
                                    isConflict = data?.get("isConflict") == true
                                    existingRepName = data?.get("existingReporterName") as? String ?: ""
                                }
                            } catch (e: Exception) {
                                e.printStackTrace()
                            }

                            // 2. Fallback: Save directly to Firestore if Cloud Function didn't confirm success
                            if (!submittedSuccessfully) {
                                try {
                                    val currentUid = FirebaseService.auth.currentUser?.uid ?: ""
                                    var isPrevDown = false
                                    if (currentUid.isNotEmpty()) {
                                        val uDoc = FirebaseService.db.collection("users").document(currentUid).get().await()
                                        isPrevDown = uDoc.getBoolean("previouslyDowngraded") == true || uDoc.getBoolean("suspended") == true
                                    }
                                    isReapplication = isPrevDown
                                    val occupancyKey = "${selectedStateCode.code}|${selectedDistrict.trim().lowercase()}|${selectedMandal.trim().lowercase()}"
                                    val isVacant = !occupiedMandals.contains(occupancyKey)
                                    isConflict = !isVacant
                                    val finalStatus = if (currentUid.isNotEmpty() && !isPrevDown && isVacant) "JOINED" else "PENDING"
                                    val autoApp = (finalStatus == "JOINED")

                                    val appData = mapOf(
                                        "fullName" to finalFullName,
                                        "fatherName" to finalFatherName,
                                        "phone" to finalPhone,
                                        "address" to finalAddress,
                                        "position" to targetPosition,
                                        "interestedArea" to finalInterestedArea,
                                        "education" to finalEducation,
                                        "currentOrg" to finalCurrentOrg,
                                        "state" to selectedStateCode.code,
                                        "stateCode" to selectedStateCode.code,
                                        "language" to formLanguage.code,
                                        "district" to selectedDistrict.trim(),
                                        "mandal" to selectedMandal.trim(),
                                        "message" to finalMessage,
                                        "status" to finalStatus,
                                        "autoApproved" to autoApp,
                                        "isConflict" to isConflict,
                                        "isReapplication" to isPrevDown,
                                        "previouslyDowngraded" to isPrevDown,
                                        "agreedToRules" to true,
                                        "userId" to currentUid,
                                        "timestamp" to com.google.firebase.Timestamp.now()
                                    )
                                    FirebaseService.db.collection("reporter_applications").add(appData).await()

                                    if (autoApp && currentUid.isNotEmpty()) {
                                        val userRef = FirebaseService.db.collection("users").document(currentUid)
                                        val safeProfileUpdates = mapOf(
                                            "state" to selectedStateCode.code,
                                            "stateCode" to selectedStateCode.code,
                                            "language" to formLanguage.code,
                                            "district" to selectedDistrict.trim(),
                                            "mandal" to selectedMandal.trim(),
                                            "agreedToRules" to true,
                                            "name" to finalFullName,
                                            "phone" to finalPhone
                                        )
                                        try {
                                            userRef.set(safeProfileUpdates, com.google.firebase.firestore.SetOptions.merge()).await()
                                        } catch (e: Exception) {
                                            android.util.Log.w("JoinReporter", "Non-critical: user profile update in fallback: ${e.message}")
                                        }
                                    } else if (isConflict && currentUid.isNotEmpty()) {
                                        val conflictText = strings.conflictChatText(finalFullName, selectedMandal)
                                        val msgTimestamp = com.google.firebase.Timestamp.now()

                                        val convData = mapOf(
                                            "reporterId" to currentUid,
                                            "reporterName" to finalFullName,
                                            "reporterState" to selectedStateCode.code,
                                            "reporterDistrict" to selectedDistrict.trim(),
                                            "reporterMandal" to selectedMandal.trim(),
                                            "lastMessage" to conflictText,
                                            "lastMessageTime" to msgTimestamp,
                                            "lastSenderRole" to "ADMIN",
                                            "lastSenderId" to "SYSTEM_ADMIN",
                                            "unreadCountForReporter" to 1,
                                            "updatedAt" to msgTimestamp
                                        )
                                        FirebaseService.db.collection("reporter_conversations").document(currentUid).set(convData, com.google.firebase.firestore.SetOptions.merge()).await()

                                        val msgData = mapOf(
                                            "senderId" to "SYSTEM_ADMIN",
                                            "senderName" to "AlfaNews Editorial Desk",
                                            "senderRole" to "ADMIN",
                                            "text" to conflictText,
                                            "type" to "NOTICE",
                                            "read" to false,
                                            "timestamp" to msgTimestamp
                                        )
                                        FirebaseService.db.collection("reporter_conversations").document(currentUid).collection("messages").add(msgData).await()

                                        val userMsgData = mapOf(
                                            "title" to strings.conflictNotifTitle,
                                            "body" to conflictText,
                                            "senderName" to "AlfaNews Editorial Desk",
                                            "senderRole" to "ADMIN",
                                            "read" to false,
                                            "importance" to "HIGH",
                                            "type" to "REPORTER_APP_PENDING",
                                            "timestamp" to msgTimestamp
                                        )
                                        FirebaseService.db.collection("users").document(currentUid).collection("messages").add(userMsgData).await()
                                    }

                                    submittedSuccessfully = true
                                    wasAutoApproved = autoApp
                                } catch (e: Exception) {
                                    e.printStackTrace()
                                }
                            }

                            isSubmitting = false
                            if (submittedSuccessfully) {
                                if (wasAutoApproved) {
                                    submissionResult = SubmissionResult(
                                        title = strings.approvedTitle,
                                        message = strings.approvedMessage(selectedMandal),
                                        isConflict = false,
                                        isApproved = true
                                    )
                                } else if (isReapplication) {
                                    submissionResult = SubmissionResult(
                                        title = strings.reapplyTitle,
                                        message = strings.reapplyMessage,
                                        isConflict = false
                                    )
                                } else if (isConflict) {
                                    val repInfo = if (existingRepName.isNotBlank()) " ($existingRepName)" else ""
                                    submissionResult = SubmissionResult(
                                        title = strings.conflictTitle,
                                        message = strings.conflictMessage(selectedMandal, repInfo),
                                        isConflict = true
                                    )
                                } else {
                                    submissionResult = SubmissionResult(
                                        title = strings.submittedTitle,
                                        message = strings.submittedMessage,
                                        isConflict = false
                                    )
                                }
                            } else {
                                Toast.makeText(context, strings.submitFailedToast, Toast.LENGTH_LONG).show()
                            }
                        }
                    },
                    enabled = !isSubmitting,
                    modifier = Modifier.fillMaxWidth().height(56.dp),
                    shape = MaterialTheme.shapes.large,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isFormValid) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.primary.copy(alpha = 0.75f)
                    ),
                    elevation = ButtonDefaults.buttonElevation(defaultElevation = 8.dp)
                ) {
                    if (isSubmitting) {
                        CircularProgressIndicator(color = MaterialTheme.colorScheme.onPrimary, modifier = Modifier.size(24.dp))
                    } else {
                        Text(strings.submitButton, fontSize = 18.sp, fontFamily = headlineFont)
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))
        }
    }

    submissionResult?.let { res ->
        AlertDialog(
            onDismissRequest = { /* Prevent dismissal by clicking outside */ },
            title = { Text(res.title, fontFamily = headlineFont, fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text(res.message, fontFamily = bodyFont, fontSize = 15.sp, lineHeight = 22.sp)
                    if (res.isApproved) {
                        val clipboardManager = androidx.compose.ui.platform.LocalClipboardManager.current
                        Button(
                            onClick = {
                                // Opens WhatsApp group invite directly without closing this dialog
                                try {
                                    val waIntent = Intent(
                                        Intent.ACTION_VIEW,
                                        Uri.parse(WHATSAPP_REPORTERS_GROUP_URL)
                                    ).apply {
                                        setPackage("com.whatsapp")
                                    }
                                    context.startActivity(waIntent)
                                } catch (_: Exception) {
                                    try {
                                        context.startActivity(
                                            Intent(Intent.ACTION_VIEW, Uri.parse(WHATSAPP_REPORTERS_GROUP_URL))
                                        )
                                    } catch (_: Exception) {
                                        Toast.makeText(context, "WhatsApp లింక్ ఓపెన్ చేయలేకపోయాము", Toast.LENGTH_SHORT).show()
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFF25D366),
                                contentColor = Color.White
                            ),
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp)
                        ) {
                            Icon(
                                painter = painterResource(id = R.drawable.ic_whatsapp),
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = strings.whatsappGroupButton,
                                fontFamily = headlineFont,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp
                            )
                        }

                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.45f),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline.copy(alpha = 0.25f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = strings.supportHelpText,
                                    fontFamily = bodyFont,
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
                                                val waIntent = Intent(
                                                    Intent.ACTION_VIEW,
                                                    Uri.parse(SUPPORT_WHATSAPP_URL)
                                                ).apply {
                                                    setPackage("com.whatsapp")
                                                }
                                                context.startActivity(waIntent)
                                            } catch (_: Exception) {
                                                try {
                                                    context.startActivity(
                                                        Intent(Intent.ACTION_VIEW, Uri.parse(SUPPORT_WHATSAPP_URL))
                                                    )
                                                } catch (_: Exception) {
                                                    Toast.makeText(context, "WhatsApp ఓపెన్ చేయలేకపోయాము", Toast.LENGTH_SHORT).show()
                                                }
                                            }
                                        },
                                        modifier = Modifier.weight(1f),
                                        shape = RoundedCornerShape(10.dp),
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp)
                                    ) {
                                        Icon(
                                            painter = painterResource(id = R.drawable.ic_whatsapp),
                                            contentDescription = null,
                                            tint = Color(0xFF128C7E),
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = strings.supportWhatsappButton,
                                            fontFamily = headlineFont,
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    IconButton(
                                        onClick = {
                                            clipboardManager.setText(androidx.compose.ui.text.AnnotatedString(SUPPORT_WHATSAPP_NUMBER))
                                            Toast.makeText(context, strings.supportCopyToast, Toast.LENGTH_SHORT).show()
                                        }
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.ContentCopy,
                                            contentDescription = "Copy $SUPPORT_WHATSAPP_NUMBER",
                                            tint = MaterialTheme.colorScheme.primary
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {
                if (res.isConflict) {
                    Button(
                        onClick = {
                            submissionResult = null
                            if (onOpenChat != null) {
                                onOpenChat()
                            } else {
                                onClose()
                            }
                        }
                    ) {
                        Text(strings.openChatButton, fontFamily = headlineFont)
                    }
                } else {
                    Button(
                        onClick = {
                            submissionResult = null
                            onClose()
                        }
                    ) {
                        Text(strings.okButton, fontFamily = headlineFont)
                    }
                }
            },
            dismissButton = if (res.isConflict) {
                {
                    TextButton(
                        onClick = {
                            submissionResult = null
                            onClose()
                        }
                    ) {
                        Text(strings.okButton, fontFamily = headlineFont)
                    }
                }
            } else null
        )
    }
}

@Composable
private fun RuleItem(
    number: String,
    title: String,
    description: String,
    headlineFont: FontFamily,
    bodyFont: FontFamily
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(
                color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f),
                shape = RoundedCornerShape(10.dp)
            )
            .padding(horizontal = 10.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.Top
    ) {
        Box(
            modifier = Modifier
                .size(24.dp)
                .background(
                    color = MaterialTheme.colorScheme.primary.copy(alpha = 0.15f),
                    shape = CircleShape
                ),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = number,
                fontWeight = FontWeight.Bold,
                fontSize = 12.sp,
                fontFamily = headlineFont,
                color = MaterialTheme.colorScheme.primary
            )
        }

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = title,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                fontFamily = headlineFont,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = description,
                fontSize = 12.sp,
                fontFamily = bodyFont,
                lineHeight = 16.sp,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}
