package com.alfanews.telugu.views

import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import com.alfanews.telugu.R
import com.alfanews.telugu.models.ClassifiedCategories
import com.alfanews.telugu.models.User
import com.alfanews.telugu.services.FirebaseService
import com.alfanews.telugu.utils.rememberImagePicker
import com.alfanews.telugu.utils.uploadImageToStorage
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

@Composable
private fun localizedClassifiedCategory(raw: String): String = when {
    raw.contains("స్థిరాస్తి") || raw.contains("Real Estate", ignoreCase = true) -> stringResource(R.string.cls_real_estate)
    raw.contains("వాహనాలు") || raw.contains("Vehicles", ignoreCase = true) -> stringResource(R.string.cls_vehicles)
    raw.contains("ఎలక్ట్రానిక్స్") || raw.contains("Electronics", ignoreCase = true) -> stringResource(R.string.cls_electronics)
    raw.contains("ఉద్యోగాలు") || raw.contains("Jobs", ignoreCase = true) -> stringResource(R.string.cls_jobs)
    raw.contains("సేవలు") || raw.contains("Services", ignoreCase = true) -> stringResource(R.string.cls_services)
    raw.contains("ఫర్నిచర్") || raw.contains("Furniture", ignoreCase = true) -> stringResource(R.string.cls_furniture)
    raw.contains("పర్సనల్") || raw.contains("Personal", ignoreCase = true) -> stringResource(R.string.cls_personal)
    else -> stringResource(R.string.cls_others)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PostClassifiedAdView(
    currentUser: User,
    onSuccess: () -> Unit,
    onCancel: () -> Unit
) {
    var title by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var price by remember { mutableStateOf("") }
    var category by remember { mutableStateOf(ClassifiedCategories.categories[0]) }
    var location by remember { mutableStateOf("") }
    var contactPhone by remember { mutableStateOf("") }
    var imageUri by remember { mutableStateOf<Uri?>(null) }
    var isSubmitting by remember { mutableStateOf(false) }

    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    fun handleSubmit() {
        if (title.isEmpty() || price.isEmpty() || imageUri == null) {
            Toast.makeText(context, context.getString(R.string.fill_details_error), Toast.LENGTH_SHORT).show()
            return
        }

        scope.launch {
            isSubmitting = true
            try {
                val imageUrl = imageUri?.let { uri ->
                    uploadImageToStorage(context, uri, "classifieds-media")
                } ?: ""

                if (imageUrl.isEmpty()) {
                    Toast.makeText(context, context.getString(R.string.choose_photo), Toast.LENGTH_SHORT).show()
                    isSubmitting = false
                    return@launch
                }

                val prefs = com.alfanews.telugu.utils.PreferenceManager.getInstance(context)
                val activeStateCode = prefs.getEffectiveStateCode()
                val activeDistrict = prefs.getEffectiveDistrict() ?: ""

                val adData = hashMapOf(
                    "userId" to currentUser.id,
                    "userName" to currentUser.name,
                    "title" to title,
                    "description" to description,
                    "price" to (price.toDoubleOrNull() ?: 0.0),
                    "category" to category,
                    "stateCode" to activeStateCode.code,
                    "district" to activeDistrict,
                    "location" to location.ifBlank { activeDistrict },
                    "contactPhone" to contactPhone,
                    "imageUrl" to imageUrl,
                    "timestamp" to com.google.firebase.Timestamp.now()
                )

                FirebaseService.db.collection("classifieds")
                    .add(adData)
                    .await()

                Toast.makeText(context, context.getString(R.string.post_ad), Toast.LENGTH_SHORT).show()
                onSuccess()
            } catch (e: Exception) {
                if (e !is kotlinx.coroutines.CancellationException) {
                    Toast.makeText(
                        context,
                        context.getString(R.string.error_occurred, e.message ?: ""),
                        Toast.LENGTH_SHORT
                    ).show()
                }
            } finally {
                isSubmitting = false
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = stringResource(R.string.post_new_classified),
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            TextButton(onClick = onCancel) {
                Text(stringResource(R.string.cancel), color = MaterialTheme.colorScheme.error, fontWeight = FontWeight.Bold)
            }
        }

        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)

        // Form
        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text(stringResource(R.string.headline)) },
            placeholder = { Text(stringResource(R.string.post_ad)) },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = price,
                onValueChange = { price = it },
                label = { Text("₹") },
                placeholder = { Text("₹") },
                modifier = Modifier.weight(1f),
                singleLine = true
            )

            var categoryExpanded by remember { mutableStateOf(false) }
            ExposedDropdownMenuBox(
                expanded = categoryExpanded,
                onExpandedChange = {
                    categoryExpanded = !categoryExpanded
                },
                modifier = Modifier.weight(1f)
            ) {
                OutlinedTextField(
                    modifier = Modifier.menuAnchor().fillMaxWidth(),
                    readOnly = true,
                    value = localizedClassifiedCategory(category),
                    onValueChange = {},
                    label = { Text(stringResource(R.string.category)) },
                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = categoryExpanded) },
                    colors = ExposedDropdownMenuDefaults.outlinedTextFieldColors()
                )
                ExposedDropdownMenu(
                    expanded = categoryExpanded,
                    onDismissRequest = { categoryExpanded = false }
                ) {
                    ClassifiedCategories.categories.forEach { cat ->
                        DropdownMenuItem(
                            text = { Text(localizedClassifiedCategory(cat)) },
                            onClick = {
                                category = cat
                                categoryExpanded = false
                            }
                        )
                    }
                }
            }
        }

        OutlinedTextField(
            value = location,
            onValueChange = { location = it },
            label = { Text(stringResource(R.string.location_placeholder)) },
            placeholder = { Text(stringResource(R.string.district)) },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )

        OutlinedTextField(
            value = contactPhone,
            onValueChange = { contactPhone = it },
            label = { Text(stringResource(R.string.phone_number)) },
            placeholder = { Text("9876543210") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )

        // Image Upload
        Card(
            modifier = Modifier.fillMaxWidth(),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f))
        ) {
            val pickImage = rememberImagePicker { uri ->
                imageUri = uri
            }

            Column(
                modifier = Modifier.padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(stringResource(R.string.select_media), fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.onSurface)
                Spacer(modifier = Modifier.height(8.dp))

                if (imageUri != null) {
                    AsyncImage(
                        model = imageUri,
                        contentDescription = stringResource(R.string.select_media),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(200.dp)
                            .clip(RoundedCornerShape(8.dp)),
                        contentScale = ContentScale.Crop
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                }

                Button(onClick = { pickImage() }) {
                    Text(stringResource(R.string.choose_photo))
                }
            }
        }

        OutlinedTextField(
            value = description,
            onValueChange = { description = it },
            label = { Text(stringResource(R.string.ad_details)) },
            placeholder = { Text(stringResource(R.string.message_placeholder)) },
            modifier = Modifier
                .fillMaxWidth()
                .height(120.dp),
            maxLines = 4
        )

        Button(
            onClick = { handleSubmit() },
            modifier = Modifier.fillMaxWidth(),
            enabled = !isSubmitting,
            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary)
        ) {
            if (isSubmitting) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), color = MaterialTheme.colorScheme.onPrimary)
                Spacer(modifier = Modifier.width(8.dp))
            }
            Text(
                if (isSubmitting) stringResource(R.string.sending) else stringResource(R.string.post_ad),
                fontSize = 18.sp,
                fontWeight = FontWeight.Bold
            )
        }
    }
}
