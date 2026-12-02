package com.alfanews.telugu.views

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.alfanews.telugu.models.Language
import com.alfanews.telugu.ui.theme.getBodyFontFamily
import com.alfanews.telugu.ui.theme.getHeadlineFontFamily
import com.alfanews.telugu.utils.EditionRegistry
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DistrictPickerDialog(
    activeDistrict: String?,
    onDistrictSelected: (String) -> Unit,
    onDismissRequest: () -> Unit,
    activeStateCode: StateCode? = null,
    activeLanguage: Language? = null,
    onEditionSelected: ((StateCode, String, Language) -> Unit)? = null,
    isRegionLocked: Boolean = true,
    onOpenRegionSettings: (() -> Unit)? = null
) {
    val context = LocalContext.current
    val prefs = remember { PreferenceManager.getInstance(context) }
    val showAllStates = !isRegionLocked || !prefs.isRegionSetupDone

    val initialState = remember(activeStateCode, activeDistrict) {
        activeStateCode
            ?: EditionRegistry.resolveStateCode(prefs.selectedState, activeDistrict)
            ?: prefs.getEffectiveStateCode()
    }
    var selectedState by remember { mutableStateOf(initialState) }
    var selectedLanguage by remember {
        mutableStateOf(
            EditionRegistry.validateLanguageForState(
                initialState,
                activeLanguage ?: prefs.language
            )
        )
    }
    var selectedDistrict by remember {
        val editionDistricts = EditionRegistry.EDITIONS[initialState]?.districts.orEmpty()
        mutableStateOf(
            if (activeDistrict != null && editionDistricts.contains(activeDistrict)) activeDistrict
            else editionDistricts.firstOrNull() ?: ""
        )
    }
    var selectedMandal by remember {
        mutableStateOf(prefs.selectedMandal ?: "")
    }

    var stateExpanded by remember { mutableStateOf(false) }
    var districtExpanded by remember { mutableStateOf(false) }
    var mandalExpanded by remember { mutableStateOf(false) }
    var languageExpanded by remember { mutableStateOf(false) }

    val activeEdition = EditionRegistry.EDITIONS[selectedState] ?: EditionRegistry.EDITIONS[StateCode.AP]!!
    val headlineFont = getHeadlineFontFamily(selectedLanguage)
    val bodyFont = getBodyFontFamily(selectedLanguage)

    val titleText = when (selectedLanguage) {
        Language.TELUGU -> if (showAllStates) "నివాస ప్రాంతం & భాష" else "మీ జిల్లా & మండలం"
        Language.HINDI -> if (showAllStates) "अपना राज्य, जिला और भाषा चुनें" else "अपना जिला और तहसील चुनें"
        Language.PUNJABI -> if (showAllStates) "ਆਪਣਾ ਰਾਜ, ਜ਼ਿਲ੍ਹਾ ਅਤੇ ਭਾਸ਼ਾ ਚੁਣੋ" else "ਆਪਣਾ ਜ਼ਿਲ੍ਹਾ ਅਤੇ ਤਹਿਸੀਲ ਚੁਣੋ"
        Language.GUJARATI -> if (showAllStates) "તમારું રાજ્ય, જિલ્લો અને ભાષા પસંદ કરો" else "તમારો જિલ્લો અને તાલુકો પસંદ કરો"
        Language.ENGLISH -> if (showAllStates) "Select State, District & Language" else "Select District & Area"
    }
    val stateLabel = when (selectedLanguage) {
        Language.TELUGU -> "రాష్ట్రం"
        Language.HINDI -> "राज्य"
        Language.PUNJABI -> "ਰਾਜ"
        Language.GUJARATI -> "રાજ્ય"
        Language.ENGLISH -> "State"
    }
    val districtLabel = when (selectedLanguage) {
        Language.TELUGU -> "జిల్లా"
        Language.HINDI -> "जिला"
        Language.PUNJABI -> "ਜ਼ਿਲ੍ਹਾ"
        Language.GUJARATI -> "જિલ્લો"
        Language.ENGLISH -> "District"
    }
    val languageLabel = when (selectedLanguage) {
        Language.TELUGU -> "భాష (రాష్ట్ర భాషలు మాత్రమే)"
        Language.HINDI -> "भाषा"
        Language.PUNJABI -> "ਭਾਸ਼ਾ"
        Language.GUJARATI -> "ભાષા"
        Language.ENGLISH -> "Language"
    }
    val cancelLabel = when (selectedLanguage) {
        Language.TELUGU -> "రద్దు"
        Language.HINDI -> "रद्द करें"
        Language.PUNJABI -> "ਰੱਦ ਕਰੋ"
        Language.GUJARATI -> "રદ કરો"
        Language.ENGLISH -> "Cancel"
    }
    val confirmLabel = when (selectedLanguage) {
        Language.TELUGU -> "నిర్ధారించండి"
        Language.HINDI -> "सहेजें"
        Language.PUNJABI -> "ਪੁਸ਼ਟੀ ਕਰੋ"
        Language.GUJARATI -> "પુષ્ટિ કરો"
        Language.ENGLISH -> "Apply"
    }

    AlertDialog(
        onDismissRequest = onDismissRequest,
        title = {
            Text(
                text = titleText,
                fontFamily = headlineFont,
                fontWeight = FontWeight.Normal
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
                if (showAllStates) {
                    // 1. STATE SELECTION DROPDOWN (Admin/Editor or before region lock)
                    ExposedDropdownMenuBox(
                        expanded = stateExpanded,
                        onExpandedChange = { stateExpanded = !stateExpanded }
                    ) {
                        val stateDisplay = if (activeEdition.nameNative == activeEdition.nameEn) {
                            activeEdition.nameEn
                        } else {
                            "${activeEdition.nameNative} (${activeEdition.nameEn})"
                        }
                        OutlinedTextField(
                            value = stateDisplay,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text(stateLabel, fontFamily = bodyFont, fontWeight = FontWeight.Normal) },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = stateExpanded) },
                            colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors(),
                            modifier = Modifier.menuAnchor().fillMaxWidth()
                        )

                        ExposedDropdownMenu(
                            expanded = stateExpanded,
                            onDismissRequest = { stateExpanded = false }
                        ) {
                            EditionRegistry.ALL_EDITIONS_LIST.forEach { edition ->
                                val itemLabel = if (edition.nameNative == edition.nameEn) {
                                    edition.nameEn
                                } else {
                                    "${edition.nameNative} (${edition.nameEn})"
                                }
                                DropdownMenuItem(
                                    text = { Text(itemLabel, fontFamily = bodyFont, fontWeight = FontWeight.Normal) },
                                    onClick = {
                                        selectedState = edition.stateCode
                                        selectedLanguage = EditionRegistry.validateLanguageForState(
                                            edition.stateCode,
                                            selectedLanguage
                                        )
                                        selectedDistrict = edition.districts.firstOrNull() ?: ""
                                        selectedMandal = ""
                                        stateExpanded = false
                                    }
                                )
                            }
                        }
                    }
                } else {
                    // Locked State Banner for standard users & reporters
                    Surface(
                        shape = androidx.compose.foundation.shape.RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                androidx.compose.foundation.Image(
                                    painter = androidx.compose.ui.res.painterResource(id = getStateIconRes(selectedState)),
                                    contentDescription = activeEdition.nameEn,
                                    modifier = Modifier.size(28.dp)
                                )
                                Text(
                                    text = if (activeEdition.nameNative == activeEdition.nameEn) {
                                        activeEdition.nameEn
                                    } else {
                                        "${activeEdition.nameNative} (${activeEdition.nameEn})"
                                    },
                                    fontFamily = bodyFont,
                                    fontSize = androidx.compose.ui.unit.TextUnit(13f, androidx.compose.ui.unit.TextUnitType.Sp),
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            if (onOpenRegionSettings != null) {
                                val settingsActionLabel = when (selectedLanguage) {
                                    Language.TELUGU -> "మార్చండి"
                                    Language.HINDI -> "बदलें"
                                    Language.PUNJABI -> "ਬਦਲੋ"
                                    Language.GUJARATI -> "બદલો"
                                    Language.ENGLISH -> "Change"
                                }
                                TextButton(
                                    onClick = onOpenRegionSettings,
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                                ) {
                                    Text(settingsActionLabel, fontFamily = bodyFont)
                                }
                            }
                        }
                    }
                }

                // 2. DISTRICT SELECTION DROPDOWN (Strictly inside active state)
                val districts = activeEdition.districts

                ExposedDropdownMenuBox(
                    expanded = districtExpanded,
                    onExpandedChange = { districtExpanded = !districtExpanded }
                ) {
                    OutlinedTextField(
                        value = selectedDistrict.ifBlank { districts.firstOrNull() ?: "" },
                        onValueChange = {},
                        readOnly = true,
                        label = { Text(districtLabel, fontFamily = bodyFont, fontWeight = FontWeight.Normal) },
                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = districtExpanded) },
                        colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors(),
                        modifier = Modifier.menuAnchor().fillMaxWidth()
                    )

                    ExposedDropdownMenu(
                        expanded = districtExpanded,
                        onDismissRequest = { districtExpanded = false }
                    ) {
                        districts.forEach { district ->
                            DropdownMenuItem(
                                text = { Text(district, fontFamily = bodyFont, fontWeight = FontWeight.Normal) },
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

                // 2b. SUB-DISTRICT (Mandal / Tehsil / Taluka) DROPDOWN within selected district
                val mandals = remember(selectedState, selectedDistrict) {
                    val dist = selectedDistrict.ifBlank { districts.firstOrNull() ?: "" }
                    if (dist.isBlank()) emptyList()
                    else EditionRegistry.getSubDistrictsForDistrict(dist, selectedState)
                }
                if (mandals.isNotEmpty()) {
                    val subDistLabel = EditionRegistry.getLocalizedSubDistrictLabel(selectedState, selectedLanguage)
                    val optionalHint = when (selectedLanguage) {
                        Language.TELUGU -> "మండలం ఎంచుకోండి (ఐచ్ఛికం)"
                        Language.HINDI -> "तहसील चुनें (वैकल्पिक)"
                        Language.PUNJABI -> "ਤਹਿਸੀਲ ਚੁਣੋ (ਵਿਕਲਪਿਕ)"
                        Language.GUJARATI -> "તાલુકો પસંદ કરો (વૈકલ્પિક)"
                        Language.ENGLISH -> "Select $subDistLabel (Optional)"
                    }
                    ExposedDropdownMenuBox(
                        expanded = mandalExpanded,
                        onExpandedChange = { mandalExpanded = !mandalExpanded }
                    ) {
                        OutlinedTextField(
                            value = selectedMandal,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text(subDistLabel, fontFamily = bodyFont, fontWeight = FontWeight.Normal) },
                            placeholder = { Text(optionalHint, fontFamily = bodyFont) },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = mandalExpanded) },
                            colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors(),
                            modifier = Modifier.menuAnchor().fillMaxWidth()
                        )

                        ExposedDropdownMenu(
                            expanded = mandalExpanded,
                            onDismissRequest = { mandalExpanded = false }
                        ) {
                            mandals.forEach { mandal ->
                                DropdownMenuItem(
                                    text = { Text(mandal, fontFamily = bodyFont, fontWeight = FontWeight.Normal) },
                                    onClick = {
                                        selectedMandal = mandal
                                        mandalExpanded = false
                                    }
                                )
                            }
                        }
                    }
                }

                if (showAllStates) {
                    // 3. STRICT STATE-BOUND LANGUAGE DROPDOWN (Only when unlocked/Admin)
                    ExposedDropdownMenuBox(
                        expanded = languageExpanded,
                        onExpandedChange = { languageExpanded = !languageExpanded }
                    ) {
                        OutlinedTextField(
                            value = selectedLanguage.displayName,
                            onValueChange = {},
                            readOnly = true,
                            label = { Text(languageLabel, fontFamily = bodyFont, fontWeight = FontWeight.Normal) },
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = languageExpanded) },
                            colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors(),
                            modifier = Modifier.menuAnchor().fillMaxWidth()
                        )

                        ExposedDropdownMenu(
                            expanded = languageExpanded,
                            onDismissRequest = { languageExpanded = false }
                        ) {
                            activeEdition.supportedLanguages.forEach { lang ->
                                DropdownMenuItem(
                                    text = {
                                        Text(
                                            text = lang.displayName,
                                            fontFamily = getBodyFontFamily(lang),
                                            fontWeight = FontWeight.Normal
                                        )
                                    },
                                    onClick = {
                                        selectedLanguage = lang
                                        languageExpanded = false
                                    }
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    val chosenDistrict = selectedDistrict.ifBlank { activeEdition.districts.firstOrNull() ?: "" }
                    val validLang = prefs.setEdition(
                        stateCode = selectedState,
                        district = chosenDistrict,
                        requestedLanguage = selectedLanguage,
                        mandal = selectedMandal.ifBlank { null },
                        markSetupDone = prefs.isRegionSetupDone
                    )
                    onEditionSelected?.invoke(selectedState, chosenDistrict, validLang)
                    onDistrictSelected(chosenDistrict)
                }
            ) {
                Text(confirmLabel, fontFamily = headlineFont, fontWeight = FontWeight.Normal)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismissRequest) {
                Text(cancelLabel, color = Color.Gray, fontFamily = bodyFont, fontWeight = FontWeight.Normal)
            }
        }
    )
}
