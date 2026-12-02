package com.alfanews.telugu.views

import androidx.annotation.DrawableRes
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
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
fun getStateIconRes(stateCode: StateCode): Int {
    return when (stateCode) {
        StateCode.AP -> R.drawable.ic_state_ap
        StateCode.TS -> R.drawable.ic_state_ts
        StateCode.UP -> R.drawable.ic_state_up
        StateCode.PB -> R.drawable.ic_state_pb
        StateCode.UK -> R.drawable.ic_state_uk
        StateCode.GA -> R.drawable.ic_state_ga
        StateCode.MN -> R.drawable.ic_state_mn
        StateCode.HP -> R.drawable.ic_state_hp
        StateCode.GJ -> R.drawable.ic_state_gj
    }
}

private data class RegionSetupLabels(
    val step1Title: String,
    val step1Subtitle: String,
    val step2Title: String,
    val changeState: String,
    val districtLabel: String,
    val selectDistrictHint: String,
    val selectMandalHint: String,
    val languageLabel: String,
    val confirmLabel: String,
    val cancelLabel: String
)

private fun getSetupLabels(lang: Language): RegionSetupLabels {
    return when (lang) {
        Language.TELUGU -> RegionSetupLabels(
            step1Title = "మీ రాష్ట్రాన్ని ఎంచుకోండి",
            step1Subtitle = "మీ ప్రాంతీయ వార్తల కోసం మీ రాష్ట్రంపై నొక్కండి",
            step2Title = "ప్రాంతం & భాష నిర్ధారించండి",
            changeState = "రాష్ట్రం మార్చండి",
            districtLabel = "జిల్లా (District)",
            selectDistrictHint = "జిల్లాను ఎంచుకోండి",
            selectMandalHint = "మండలాన్ని ఎంచుకోండి",
            languageLabel = "భాష (Language)",
            confirmLabel = "నిర్ధారించండి & కొనసాగండి",
            cancelLabel = "రద్దు"
        )
        Language.HINDI -> RegionSetupLabels(
            step1Title = "अपना राज्य चुनें",
            step1Subtitle = "अपने क्षेत्र की ताज़ा खबरों के लिए राज्य पर टैप करें",
            step2Title = "क्षेत्र और भाषा चुनें",
            changeState = "राज्य बदलें",
            districtLabel = "जिला (District)",
            selectDistrictHint = "जिला चुनें",
            selectMandalHint = "तहसील / क्षेत्र चुनें",
            languageLabel = "भाषा (Language)",
            confirmLabel = "पुष्टि करें और आगे बढ़ें",
            cancelLabel = "रद्द करें"
        )
        Language.PUNJABI -> RegionSetupLabels(
            step1Title = "ਆਪਣਾ ਰਾਜ ਚੁਣੋ",
            step1Subtitle = "ਆਪਣੇ ਇਲਾਕੇ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲਈ ਆਪਣਾ ਰਾਜ ਚੁਣੋ",
            step2Title = "ਇਲਾਕਾ ਅਤੇ ਭਾਸ਼ਾ ਚੁਣੋ",
            changeState = "ਰਾਜ ਬਦਲੋ",
            districtLabel = "ਜ਼ਿਲ੍ਹਾ (District)",
            selectDistrictHint = "ਜ਼ਿਲ੍ਹਾ ਚੁਣੋ",
            selectMandalHint = "ਤਹਿਸੀਲ ਚੁਣੋ",
            languageLabel = "ਭਾਸ਼ਾ (Language)",
            confirmLabel = "ਪੁਸ਼ਟੀ ਕਰੋ ਅਤੇ ਅੱਗੇ ਵਧੋ",
            cancelLabel = "ਰੱਦ ਕਰੋ"
        )
        Language.GUJARATI -> RegionSetupLabels(
            step1Title = "તમારું રાજ્ય પસંદ કરો",
            step1Subtitle = "તમારા વિસ્તારના સમાચાર માટે રાજ્ય પસંદ કરો",
            step2Title = "વિસ્તાર અને ભાષા પસંદ કરો",
            changeState = "રાજ્ય બદલો",
            districtLabel = "જિલ્લો (District)",
            selectDistrictHint = "જિલ્લો પસંદ કરો",
            selectMandalHint = "તાલુકો પસંદ કરો",
            languageLabel = "ભાષા (Language)",
            confirmLabel = "પુષ્ટિ કરો અને આગળ વધો",
            cancelLabel = "રદ કરો"
        )
        Language.ENGLISH -> RegionSetupLabels(
            step1Title = "Select Your State",
            step1Subtitle = "Tap your state to get hyper-local news in your language",
            step2Title = "Select Region & Language",
            changeState = "Change State",
            districtLabel = "District",
            selectDistrictHint = "Select District",
            selectMandalHint = "Select Sub-District",
            languageLabel = "Language",
            confirmLabel = "Confirm & Continue",
            cancelLabel = "Cancel"
        )
    }
}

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

    var currentStep by remember { mutableIntStateOf(1) }
    var selectedState by remember { mutableStateOf(resolvedInitialState) }
    var selectedLanguage by remember {
        mutableStateOf(
            EditionRegistry.validateLanguageForState(
                resolvedInitialState,
                initialLanguage ?: prefs.language
            )
        )
    }
    var selectedDistrict by remember {
        val validDistricts = EditionRegistry.EDITIONS[resolvedInitialState]?.districts.orEmpty()
        val candidate = initialDistrict ?: prefs.selectedDistrict
        mutableStateOf(
            if (!candidate.isNullOrBlank() && validDistricts.any { it.equals(candidate, ignoreCase = true) }) {
                validDistricts.first { it.equals(candidate, ignoreCase = true) }
            } else {
                ""
            }
        )
    }
    var selectedMandal by remember {
        mutableStateOf(initialMandal ?: prefs.selectedMandal ?: "")
    }

    var districtExpanded by remember { mutableStateOf(false) }
    var mandalExpanded by remember { mutableStateOf(false) }
    var languageExpanded by remember { mutableStateOf(false) }

    val activeEdition = EditionRegistry.EDITIONS[selectedState] ?: EditionRegistry.EDITIONS[StateCode.TS]!!
    val labels = remember(selectedLanguage) { getSetupLabels(selectedLanguage) }
    val headlineFont = getHeadlineFontFamily(selectedLanguage)
    val bodyFont = getBodyFontFamily(selectedLanguage)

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

    Dialog(
        onDismissRequest = { if (!isMandatory) onDismissRequest() },
        properties = DialogProperties(
            dismissOnBackPress = !isMandatory,
            dismissOnClickOutside = !isMandatory,
            usePlatformDefaultWidth = false
        )
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth(0.94f)
                .widthIn(max = 500.dp)
                .heightIn(max = 680.dp),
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

                Spacer(modifier = Modifier.height(14.dp))

                AnimatedContent(targetState = currentStep, label = "region_setup_step") { step ->
                    if (step == 1) {
                        // STEP 1: 9-State Grid with Icon + Name
                        LazyVerticalGrid(
                            columns = GridCells.Fixed(3),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 320.dp, max = 460.dp)
                        ) {
                            items(EditionRegistry.ALL_EDITIONS_LIST, key = { it.stateCode.code }) { edition ->
                                val isSelected = edition.stateCode == selectedState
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
                                            val switched = selectedState != edition.stateCode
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
                                        Image(
                                            painter = painterResource(id = getStateIconRes(edition.stateCode)),
                                            contentDescription = edition.nameEn,
                                            modifier = Modifier.size(44.dp)
                                        )
                                        Text(
                                            text = edition.nameNative,
                                            fontFamily = stateHeadlineFont,
                                            fontSize = 13.sp,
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
                    } else {
                        // STEP 2: District -> Mandal/Tehsil -> Strict State-Bound Language Dropdown
                        val subDistLabel = EditionRegistry.getLocalizedSubDistrictLabel(selectedState, selectedLanguage)
                        val canConfirm = selectedDistrict.isNotBlank() &&
                            (mandalsList.isEmpty() || selectedMandal.isNotBlank())

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .verticalScroll(rememberScrollState()),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            // Selected State Summary Card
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
                                        Image(
                                            painter = painterResource(id = getStateIconRes(selectedState)),
                                            contentDescription = activeEdition.nameEn,
                                            modifier = Modifier.size(38.dp)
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

                            // 2. Mandal / Tehsil / Taluka / Sub-Division Dropdown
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

                            Spacer(modifier = Modifier.height(6.dp))

                            // Confirm & Lock Button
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
