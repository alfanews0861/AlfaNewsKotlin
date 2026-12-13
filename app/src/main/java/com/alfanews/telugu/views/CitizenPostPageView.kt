package com.alfanews.telugu.views

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Geocoder
import android.net.Uri
import android.util.Log
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import coil3.compose.AsyncImage
import com.alfanews.telugu.R
import com.alfanews.telugu.models.User
import com.alfanews.telugu.services.FirebaseFunctionsService
import com.alfanews.telugu.services.FirebaseService
import com.alfanews.telugu.ui.theme.AlfaNewsTheme
import com.alfanews.telugu.utils.Constants
import com.alfanews.telugu.utils.EditionRegistry
import com.alfanews.telugu.utils.PreferenceManager
import com.alfanews.telugu.utils.StateCode
import com.alfanews.telugu.utils.uploadMediaToStorage
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.io.File
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CitizenPostPageView(user: User, onClose: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember { PreferenceManager.getInstance(context) }

    var content by remember { mutableStateOf("") }
    var mediaUri by remember { mutableStateOf<Uri?>(null) }
    var selectedState by remember { mutableStateOf(prefs.getEffectiveStateCode().code) }
    var selectedDistrict by remember { mutableStateOf(prefs.getEffectiveDistrict() ?: "") }
    var selectedMandal by remember { mutableStateOf(prefs.selectedMandal ?: "") }
    var isAnonymous by remember { mutableStateOf(false) }
    var agreedToTerms by remember { mutableStateOf(false) }
    var isSubmitting by remember { mutableStateOf(false) }
    var statusMessage by remember { mutableStateOf("") }
    var showMediaSourceDialog by remember { mutableStateOf(false) }

    val activeStateCode = remember(selectedState) {
        StateCode.fromCode(selectedState) ?: prefs.getEffectiveStateCode()
    }
    val activeEdition = EditionRegistry.EDITIONS[activeStateCode] ?: EditionRegistry.EDITIONS[StateCode.TS]!!
    val isStateLocked =
        user.role != com.alfanews.telugu.models.UserRole.ADMIN &&
        user.role != com.alfanews.telugu.models.UserRole.EDITOR &&
        user.role != com.alfanews.telugu.models.UserRole.NEWS_DESK

    val districts = activeEdition.districts
    val mandals = remember(activeStateCode, selectedDistrict) {
        if (selectedDistrict.isBlank()) emptyList()
        else EditionRegistry.getSubDistrictsForDistrict(selectedDistrict, activeStateCode)
    }

    val fusedLocationClient = LocationServices.getFusedLocationProviderClient(context)

    val requestCameraPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { isGranted ->
        if (!isGranted) {
            Toast.makeText(context, "కెమెరా అనుమతి అవసరం.", Toast.LENGTH_SHORT).show()
        }
    }

    val requestLocationPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { permissions ->
        val isGranted = permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (!isGranted) {
            Toast.makeText(context, "లొకేషన్ అనుమతి అవసరం.", Toast.LENGTH_SHORT).show()
        }
    }

    val galleryLauncher = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        mediaUri = uri
    }

    val cameraLauncher = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { success ->
        if (!success) {
            mediaUri = null // Clear URI if camera was cancelled
        }
    }

    fun getAddressFromLocation(lat: Double, lon: Double) {
        val geocoder = Geocoder(context, Locale.getDefault())
        try {
            @Suppress("DEPRECATION")
            val addresses = geocoder.getFromLocation(lat, lon, 1)
            if (addresses?.isNotEmpty() == true) {
                val address = addresses[0]
                val districtName = address.subAdminArea
                val mandalName = address.locality

                if (districtName != null) {
                    val matchedInActive = activeEdition.districts.find { it.equals(districtName, ignoreCase = true) }
                    val resolvedFromAll = if (!isStateLocked && matchedInActive == null) {
                        EditionRegistry.resolveStateCode(null, districtName)
                    } else null

                    var found = false
                    if (matchedInActive != null) {
                        selectedDistrict = matchedInActive
                        found = true
                    } else if (resolvedFromAll != null) {
                        val ed = EditionRegistry.EDITIONS[resolvedFromAll]
                        val distMatch = ed?.districts?.find { it.equals(districtName, ignoreCase = true) }
                        if (distMatch != null) {
                            selectedState = resolvedFromAll.code
                            selectedDistrict = distMatch
                            found = true
                        }
                    }

                    if (found && mandalName != null) {
                        val currentMandals = EditionRegistry.getSubDistrictsForDistrict(selectedDistrict, StateCode.fromCode(selectedState))
                        selectedMandal = currentMandals.find { it.equals(mandalName, ignoreCase = true) } ?: ""
                    } else if (found) {
                        selectedMandal = ""
                    } else {
                        Toast.makeText(context, "మీ జిల్లాను గుర్తించలేకపోయాము.", Toast.LENGTH_SHORT).show()
                    }
                }
            }
        } catch (e: Exception) {
            Toast.makeText(context, "చిరునామాను పొందడంలో విఫలమైంది.", Toast.LENGTH_SHORT).show()
        }
    }

    fun fetchCurrentLocation() {
        val hasPermission = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (hasPermission) {
            scope.launch {
                try {
                    val location = fusedLocationClient.getCurrentLocation(
                        com.google.android.gms.location.Priority.PRIORITY_BALANCED_POWER_ACCURACY,
                        null
                    ).await()
                    if (location != null) {
                        getAddressFromLocation(location.latitude, location.longitude)
                    } else {
                        Toast.makeText(context, "లొకేషన్‌ను తిరిగి పొందడం సాధ్యం కాలేదు.", Toast.LENGTH_SHORT).show()
                    }
                } catch (e: Exception) {
                    Toast.makeText(context, "లొకేషన్ పొందడంలో లోపం.", Toast.LENGTH_SHORT).show()
                }
            }
        } else {
            requestLocationPermission.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        }
    }

    fun launchCamera() {
        when (PackageManager.PERMISSION_GRANTED) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) -> {
                try {
                    val cacheBase = context.externalCacheDir ?: context.cacheDir
                    val imagesDir = File(cacheBase, "images").apply { mkdirs() }
                    val photoFile = File(imagesDir, "photo_${System.currentTimeMillis()}.jpg")
                    val newPhotoUri = FileProvider.getUriForFile(context, context.packageName + ".fileprovider", photoFile)
                    mediaUri = newPhotoUri
                    cameraLauncher.launch(newPhotoUri)
                } catch (e: Exception) {
                    Toast.makeText(context, "కెమెరా తెరవడంలో లోపం.", Toast.LENGTH_SHORT).show()
                }
            }
            else -> {
                requestCameraPermission.launch(Manifest.permission.CAMERA)
            }
        }
    }

    fun handleSubmit() {
        if (content.isBlank() || selectedDistrict.isBlank()) {
            Toast.makeText(context, "దయచేసి అవసరమైన అన్ని ఫీల్డ్‌లను పూరించండి.", Toast.LENGTH_SHORT).show()
            return
        }
        if (!agreedToTerms) {
            Toast.makeText(context, "దయచేసి నిబంధనలను అంగీకరించండి.", Toast.LENGTH_SHORT).show()
            return
        }

        scope.launch {
            isSubmitting = true
            try {
                var mediaUrl = ""
                val localMediaUri = mediaUri
                if (localMediaUri != null) {
                    statusMessage = "మీడియా అప్‌లోడ్ చేయబడుతోంది..."
                    val mimeType = try { context.contentResolver.getType(localMediaUri) } catch (e: Exception) { null }
                    val isVideo = mimeType?.startsWith("video/") == true
                    
                    try {
                        mediaUrl = uploadMediaToStorage(context, localMediaUri, "citizen-media", isVideo)
                    } catch (e: Exception) {
                        Toast.makeText(context, "మీడియా అప్‌లోడ్ విఫలమైంది: ${e.message}", Toast.LENGTH_SHORT).show()
                        isSubmitting = false
                        return@launch
                    }
                }

                statusMessage = context.getString(R.string.sending_news_to_server)
                val resolvedLang = EditionRegistry.validateLanguageForState(activeStateCode, prefs.language)
                val defaultCategory = if (resolvedLang == com.alfanews.telugu.models.Language.TELUGU) "జనరల్" else "General"
                val finalCategories = listOf(defaultCategory, selectedDistrict).filter { it.isNotBlank() }
                val shortHeadline = if (content.length > 50) content.take(50) + "..." else content

                val headlinePayload = hashMapOf<String, String>("local" to shortHeadline).apply {
                    when (resolvedLang) {
                        com.alfanews.telugu.models.Language.TELUGU -> put("telugu", shortHeadline)
                        com.alfanews.telugu.models.Language.ENGLISH -> put("english", shortHeadline)
                        else -> put(resolvedLang.code, shortHeadline)
                    }
                }
                val contentPayload = hashMapOf<String, String>("local" to content).apply {
                    when (resolvedLang) {
                        com.alfanews.telugu.models.Language.TELUGU -> put("telugu", content)
                        com.alfanews.telugu.models.Language.ENGLISH -> put("english", content)
                        else -> put(resolvedLang.code, content)
                    }
                }
                val reporterDisplayName = if (isAnonymous) {
                    if (resolvedLang == com.alfanews.telugu.models.Language.TELUGU) "అజ్ఞాత పౌరుడు" else "Citizen Reporter"
                } else {
                    user.name.ifBlank { if (resolvedLang == com.alfanews.telugu.models.Language.TELUGU) "సిటిజెన్ పోస్ట్" else "Citizen Reporter" }
                }

                val newsData = hashMapOf(
                    "headline" to headlinePayload,
                    "content" to contentPayload,
                    "mediaUrl" to mediaUrl,
                    "mediaUrls" to listOf(mediaUrl).filter { it.isNotBlank() },
                    "mediaType" to if (mediaUrl.contains(".mp4") || mediaUrl.contains("video")) "VIDEO" else "IMAGE",
                    "mediaTypes" to listOf(if (mediaUrl.contains(".mp4") || mediaUrl.contains("video")) "VIDEO" else "IMAGE"),
                    "location" to selectedMandal.ifBlank { selectedDistrict },
                    "mandal" to selectedMandal,
                    "categories" to finalCategories,
                    "reporter" to mapOf("id" to user.id, "name" to reporterDisplayName),
                    "category" to defaultCategory,
                    "district" to selectedDistrict,
                    "state" to activeEdition.nameEn,
                    "stateCode" to activeStateCode.code,
                    "language" to resolvedLang.code,
                    "likes" to 0,
                    "comments" to 0,
                    "shares" to 0,
                    "verificationStatus" to "VERIFIED",
                    "verificationReason" to "VERIFIED BY CITIZEN",
                    "isCitizen" to true,
                    "isReporter" to false,
                    "userConfirmed" to true
                )

                // Background Processing & Submission
                statusMessage = context.getString(R.string.sending_news_to_server)
                try {
                    // Send to Cloud Function for unified processing
                    val result = FirebaseFunctionsService.processNewsPost(postData = newsData).getOrThrow()
                    Toast.makeText(context, "ధన్యవాదాలు! మీ ప్రజా సమస్య విజయవంతంగా పంపబడింది. పరిశీలన తర్వాత ప్రచురించబడుతుంది.", Toast.LENGTH_LONG).show()
                    onClose()
                } catch (e: Exception) {
                    if (e is kotlinx.coroutines.CancellationException) throw e
                    Toast.makeText(context, "పంపడంలో లోపం: ${e.message}", Toast.LENGTH_LONG).show()
                }
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                Toast.makeText(context, "అనిరీక్షిత లోపం: ${e.message}", Toast.LENGTH_LONG).show()
            } finally {
                isSubmitting = false
            }
        }
    }

    if (showMediaSourceDialog) {
        AlertDialog(
            onDismissRequest = { showMediaSourceDialog = false },
            title = { Text("మీడియాను ఎంచుకోండి") },
            text = { Text("మీరు ఫోటో తీయాలనుకుంటున్నారా లేదా గ్యాలరీ నుండి ఎంచుకోవాలనుకుంటున్నారా?") },
            confirmButton = {
                Button(onClick = { showMediaSourceDialog = false; launchCamera() }) { Text("కెమెరా") }
            },
            dismissButton = {
                Button(onClick = {
                    showMediaSourceDialog = false
                    try {
                        galleryLauncher.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageAndVideo))
                    } catch (e: Exception) {
                        Log.e("CitizenPostPageView", "Failed to launch visual media picker", e)
                    }
                }) { Text("గ్యాలరీ") }
            }
        )
    }

    Scaffold(
            topBar = {
                TopAppBar(
                    title = { Text("సిటిజెన్ జర్నలిజం") },
                    navigationIcon = { IconButton(onClick = onClose) { Icon(Icons.Default.Close, contentDescription = "Close") } },
                    windowInsets = WindowInsets(0, 0, 0, 0),
                    colors = TopAppBarDefaults.topAppBarColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        titleContentColor = MaterialTheme.colorScheme.onPrimary,
                        navigationIconContentColor = MaterialTheme.colorScheme.onPrimary
                    )
                )
            },
            content = {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(it)
                        .padding(16.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    Card(
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer),
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("ముఖ్య గమనిక:", style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onErrorContainer)
                            Text("• ప్రజా సమస్యలు, రోడ్లు, డ్రైనేజీ సమస్యల వంటివి మాత్రమే పంపండి.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onErrorContainer)
                            Text("• పుట్టినరోజులు, పెళ్లిళ్లు, వ్యక్తిగత వార్తలు నిషిద్ధం.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onErrorContainer)
                            Text("• మా సిస్టమ్ వ్యక్తిగత వార్తలను గుర్తించి తిరస్కరిస్తుంది.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onErrorContainer)
                        }
                    }

                    Card(elevation = CardDefaults.cardElevation(defaultElevation = 2.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                            Text("సమస్య వివరాలు", style = MaterialTheme.typography.titleLarge)
                            OutlinedTextField(
                                value = content,
                                onValueChange = { content = it },
                                label = { Text("ఇక్కడ సమస్యను వివరించండి") },
                                placeholder = { Text("రోడ్లు బాలేవు, నీటి సమస్య ఉంది వంటి వివరాలు రాయండి...") },
                                modifier = Modifier.fillMaxWidth().height(150.dp),
                            )
                        }
                    }

                    Card(elevation = CardDefaults.cardElevation(defaultElevation = 2.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                            Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("ప్రాంతం వివరాలు", style = MaterialTheme.typography.titleLarge)
                                TextButton(onClick = { fetchCurrentLocation() }) {
                                    Icon(Icons.Default.MyLocation, contentDescription = "Get Location", modifier = Modifier.size(18.dp))
                                    Spacer(modifier = Modifier.size(4.dp))
                                    Text("Get Location")
                                }
                            }
                            val stateFieldLabel = stringResource(R.string.state)
                            val districtFieldLabel = stringResource(R.string.district)
                            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                                if (isStateLocked) {
                                    OutlinedTextField(
                                        value = if (activeEdition.nameNative == activeEdition.nameEn) activeEdition.nameEn else "${activeEdition.nameNative} (${activeEdition.nameEn})",
                                        onValueChange = {},
                                        readOnly = true,
                                        enabled = false,
                                        label = { Text(stateFieldLabel) },
                                        modifier = Modifier.weight(1f)
                                    )
                                } else {
                                    val stateCodes = EditionRegistry.ALL_EDITIONS_LIST.map { it.stateCode.code }
                                    Dropdown(
                                        label = stateFieldLabel,
                                        options = stateCodes,
                                        selected = selectedState,
                                        onSelected = { s -> selectedState = s; selectedDistrict = ""; selectedMandal = "" },
                                        modifier = Modifier.weight(1f)
                                    ) { code ->
                                        val ed = EditionRegistry.EDITIONS[StateCode.fromCode(code)]
                                        ed?.nameNative ?: code
                                    }
                                }
                                Dropdown(label = districtFieldLabel, options = districts, selected = selectedDistrict, onSelected = { d -> selectedDistrict = d; selectedMandal = "" }, modifier = Modifier.weight(1f))
                            }
                            Dropdown(
                                label = EditionRegistry.getLocalizedSubDistrictLabel(activeStateCode, prefs.language),
                                options = mandals,
                                selected = selectedMandal,
                                onSelected = { selectedMandal = it },
                                enabled = mandals.isNotEmpty()
                            )
                        }
                    }

                    Card(elevation = CardDefaults.cardElevation(defaultElevation = 2.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Text("ఫోటో లేదా వీడియో (ఐచ్ఛికం)", style = MaterialTheme.typography.titleLarge)
                            if (mediaUri != null) {
                                AsyncImage(
                                    model = mediaUri,
                                    contentDescription = "Selected Media",
                                    modifier = Modifier.fillMaxWidth().height(200.dp).clip(MaterialTheme.shapes.medium),
                                    contentScale = ContentScale.Crop,
                                    alignment = Alignment.TopCenter
                                )
                            }
                            Button(onClick = { showMediaSourceDialog = true }) {
                                Text(if (mediaUri != null) "మీడియాను మార్చండి" else "మీడియాను ఎంచుకోండి")
                            }
                        }
                    }

                    Card(elevation = CardDefaults.cardElevation(defaultElevation = 2.dp), modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { isAnonymous = !isAnonymous }) {
                                Checkbox(checked = isAnonymous, onCheckedChange = { isAnonymous = it })
                                Text("పేరు వెల్లడించవద్దు (Anonymous)")
                            }
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { agreedToTerms = !agreedToTerms }) {
                                Checkbox(checked = agreedToTerms, onCheckedChange = { agreedToTerms = it })
                                Text("నిబంధనలు మరియు షరతులు అంగీకరిస్తున్నాను")
                            }
                        }
                    }

                    Button(
                        onClick = { handleSubmit() },
                        enabled = !isSubmitting,
                        modifier = Modifier.fillMaxWidth().height(56.dp)
                    ) {
                        if (isSubmitting) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                CircularProgressIndicator(modifier = Modifier.size(24.dp), color = MaterialTheme.colorScheme.onPrimary)
                                Text(statusMessage)
                            }
                        } else {
                            Text("సమస్యను పంపండి", fontSize = 18.sp)
                        }
                    }
                }
            }
        )
    }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Dropdown(
    label: String,
    options: List<String>,
    selected: String,
    onSelected: (String) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    displayTransform: (String) -> String = { it }
) {
    var expanded by remember { mutableStateOf(false) }

    ExposedDropdownMenuBox(
        expanded = expanded && enabled,
        onExpandedChange = { if (enabled) expanded = !expanded },
        modifier = modifier
    ) {
        OutlinedTextField(
            value = if (selected.isNotEmpty()) displayTransform(selected) else "",
            onValueChange = {},
            readOnly = true,
            label = { Text(label) },
            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
            modifier = Modifier.fillMaxWidth().menuAnchor(),
            enabled = enabled
        )
        ExposedDropdownMenu(
            expanded = expanded && enabled,
            onDismissRequest = { expanded = false }
        ) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(displayTransform(option)) },
                    onClick = {
                        onSelected(option)
                        expanded = false
                    }
                )
            }
        }
    }
}
