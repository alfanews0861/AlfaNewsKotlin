package com.alfanews.telugu.views

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.view.LayoutInflater
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.alfanews.telugu.R
import com.alfanews.telugu.services.AdMobService
import com.alfanews.telugu.services.AdState
import com.alfanews.telugu.ui.theme.Ramabhadra
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.nativead.MediaView
import com.google.android.gms.ads.nativead.NativeAd
import com.google.android.gms.ads.nativead.NativeAdView

@Composable
private fun AdCardHeaderStrip() {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.75f))
            .padding(horizontal = 14.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(
            text = "ADVERTISEMENT • ప్రకటన",
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 0.8.sp,
            color = MaterialTheme.colorScheme.onSecondaryContainer
        )
        Text(
            text = "Sponsored",
            fontSize = 11.sp,
            fontWeight = FontWeight.Medium,
            color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.75f)
        )
    }
}

private fun bindNativeAdView(adView: NativeAdView, nativeAd: NativeAd) {
    adView.mediaView = adView.findViewById<MediaView>(R.id.ad_media)
    adView.headlineView = adView.findViewById<TextView>(R.id.ad_headline)
    adView.advertiserView = adView.findViewById<TextView>(R.id.ad_advertiser)
    adView.bodyView = adView.findViewById<TextView>(R.id.ad_body)
    adView.callToActionView = adView.findViewById<Button>(R.id.ad_call_to_action)
    adView.iconView = adView.findViewById<ImageView>(R.id.ad_app_icon)

    (adView.headlineView as? TextView)?.apply {
        text = nativeAd.headline
        visibility = if (nativeAd.headline.isNullOrEmpty()) android.view.View.GONE else android.view.View.VISIBLE
    }

    (adView.advertiserView as? TextView)?.apply {
        text = nativeAd.advertiser
        visibility = if (nativeAd.advertiser.isNullOrEmpty()) android.view.View.GONE else android.view.View.VISIBLE
    }

    (adView.bodyView as? TextView)?.apply {
        text = nativeAd.body
        visibility = if (nativeAd.body.isNullOrEmpty()) android.view.View.GONE else android.view.View.VISIBLE
    }

    (adView.callToActionView as? Button)?.apply {
        text = nativeAd.callToAction
        visibility = if (nativeAd.callToAction.isNullOrEmpty()) android.view.View.GONE else android.view.View.VISIBLE
    }

    (adView.iconView as? ImageView)?.apply {
        if (nativeAd.icon?.drawable != null) {
            setImageDrawable(nativeAd.icon?.drawable)
            visibility = android.view.View.VISIBLE
        } else {
            visibility = android.view.View.GONE
        }
    }

    nativeAd.mediaContent?.let { media ->
        adView.mediaView?.setMediaContent(media)
        adView.mediaView?.visibility = android.view.View.VISIBLE
    } ?: run {
        adView.mediaView?.visibility = android.view.View.GONE
    }

    adView.setNativeAd(nativeAd)
}

@Composable
fun AdMobCardView(
    modifier: Modifier = Modifier,
    nativeAd: NativeAd?,
    isLoading: Boolean = false,
    isFailed: Boolean = false,
    isFullscreenSlot: Boolean = false,
    onFallbackClick: (() -> Unit)? = null
) {
    val containerModifier = if (isFullscreenSlot) {
        modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surfaceContainerLowest)
            .padding(horizontal = 16.dp, vertical = 20.dp)
    } else {
        modifier.fillMaxWidth()
    }

    Box(
        modifier = containerModifier,
        contentAlignment = Alignment.Center
    ) {
        if (isFailed) {
            if (onFallbackClick != null) {
                // Classifieds fallback: Promote posting a user's own ad
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(MaterialTheme.colorScheme.primaryContainer, shape = RoundedCornerShape(12.dp))
                        .padding(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.Center
                ) {
                    Text(
                        text = "మీ వ్యాపార ప్రకటనను ఇక్కడ ప్రచురించండి!",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        fontFamily = Ramabhadra,
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "తక్కువ ఖర్చుతో వేలాది మంది కస్టమర్లను చేరుకోండి",
                        style = MaterialTheme.typography.bodySmall,
                        fontFamily = Ramabhadra,
                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f),
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    Button(
                        onClick = onFallbackClick,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary
                        ),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(
                            text = "ప్రకటన పోస్ట్ చేయండి",
                            fontWeight = FontWeight.Bold,
                            fontFamily = Ramabhadra,
                            fontSize = 14.sp
                        )
                    }
                }
            } else {
                FallbackAdCardView(modifier = Modifier.fillMaxSize())
            }
        } else if (nativeAd != null) {
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .wrapContentHeight(),
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.outlineVariant),
                    shadowElevation = if (isFullscreenSlot) 4.dp else 2.dp
                ) {
                    Column(modifier = Modifier.fillMaxWidth()) {
                        AdCardHeaderStrip()
                        HorizontalDivider(
                            thickness = 1.dp,
                            color = MaterialTheme.colorScheme.outlineVariant
                        )
                        AndroidView(
                            factory = { context ->
                                LayoutInflater.from(context)
                                    .inflate(R.layout.native_ad_layout, null) as NativeAdView
                            },
                            update = { adView ->
                                bindNativeAdView(adView, nativeAd)
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .wrapContentHeight()
                        )
                    }
                }

                if (isFullscreenSlot) {
                    Spacer(modifier = Modifier.height(14.dp))
                    Text(
                        text = "తదుపరి వార్త కోసం పైకి స్వైప్ చేయండి • Swipe up for next news",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
                        textAlign = TextAlign.Center
                    )
                }
            }
        } else {
            // Distinct framed loading placeholder clearly labeled as Advertisement
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(if (isFullscreenSlot) 320.dp else 120.dp),
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(modifier = Modifier.fillMaxSize()) {
                    AdCardHeaderStrip()
                    HorizontalDivider(
                        thickness = 1.dp,
                        color = MaterialTheme.colorScheme.outlineVariant
                    )
                    Box(
                        modifier = Modifier.fillMaxSize(),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(24.dp),
                            color = MaterialTheme.colorScheme.primary.copy(alpha = 0.6f),
                            strokeWidth = 2.dp
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun FallbackAdCardView(modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.surfaceVariant)
            .padding(16.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
            modifier = Modifier.fillMaxWidth()
        ) {
            Box(
                modifier = Modifier
                    .size(64.dp)
                    .background(MaterialTheme.colorScheme.primary.copy(alpha = 0.1f), shape = CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = Icons.Default.Star,
                    contentDescription = null,
                    modifier = Modifier.size(32.dp),
                    tint = MaterialTheme.colorScheme.primary
                )
            }
            Spacer(modifier = Modifier.height(16.dp))
            Text(
                text = "అల్ఫా న్యూస్",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                fontFamily = Ramabhadra,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "మీ ప్రాంతీయ వార్తలు మరియు సమాచారం",
                style = MaterialTheme.typography.bodyMedium,
                fontFamily = Ramabhadra,
                color = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = 0.7f),
                textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
fun AdMobBannerAd(
    modifier: Modifier = Modifier,
    adUnitId: String = AdMobService.getBannerAdUnitId()
) {
    AndroidView(
        modifier = modifier,
        factory = { context ->
            AdView(context).apply {
                setAdSize(AdSize.BANNER)
                this.adUnitId = adUnitId
                AdMobService.loadBannerAd(this)
            }
        },
        update = { },
        onRelease = { adView ->
            adView.destroy()
        }
    )
}

@Composable
fun AdMobSquareAd(
    modifier: Modifier = Modifier,
    adUnitId: String = AdMobService.getNativeAdUnitId()
) {
    val context = LocalContext.current
    val activity = remember(context) { context.findActivity() }
    var adState by remember { mutableStateOf<AdState>(AdState.Loading) }

    DisposableEffect(activity) {
        if (activity != null && !activity.isFinishing && !activity.isDestroyed) {
            AdMobService.loadNativeAd(activity) { ad ->
                adState = if (ad != null) AdState.Success(ad) else AdState.Failed
            }
        } else {
            adState = AdState.Failed
        }
        onDispose {
            (adState as? AdState.Success)?.nativeAd?.destroy()
            adState = AdState.Failed
        }
    }

    when (val state = adState) {
        is AdState.Failed -> {
            // Collapse cleanly when no ad is available
            return
        }
        is AdState.Loading -> {
            Surface(
                modifier = modifier
                    .fillMaxWidth()
                    .padding(vertical = 12.dp)
                    .height(100.dp),
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.outlineVariant)
            ) {
                Column(modifier = Modifier.fillMaxSize()) {
                    AdCardHeaderStrip()
                    HorizontalDivider(
                        thickness = 1.dp,
                        color = MaterialTheme.colorScheme.outlineVariant
                    )
                    Box(
                        modifier = Modifier.fillMaxSize(),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(22.dp),
                            color = MaterialTheme.colorScheme.primary.copy(alpha = 0.6f),
                            strokeWidth = 2.dp
                        )
                    }
                }
            }
        }
        is AdState.Success -> {
            val currentAd = state.nativeAd
            Surface(
                modifier = modifier
                    .fillMaxWidth()
                    .padding(vertical = 12.dp),
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.outlineVariant),
                shadowElevation = 2.dp
            ) {
                Column(modifier = Modifier.fillMaxWidth()) {
                    AdCardHeaderStrip()
                    HorizontalDivider(
                        thickness = 1.dp,
                        color = MaterialTheme.colorScheme.outlineVariant
                    )
                    AndroidView(
                        modifier = Modifier
                            .fillMaxWidth()
                            .wrapContentHeight(),
                        factory = { ctx ->
                            LayoutInflater.from(ctx)
                                .inflate(R.layout.native_ad_box_layout, null) as NativeAdView
                        },
                        update = { adView ->
                            bindNativeAdView(adView, currentAd)
                        }
                    )
                }
            }
        }
    }
}

@Composable
fun AdMobBoxAd(
    modifier: Modifier = Modifier,
    adUnitId: String = AdMobService.getNativeAdUnitId()
) {
    AdMobSquareAd(modifier = modifier, adUnitId = adUnitId)
}


