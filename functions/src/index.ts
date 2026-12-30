/**
 * Alfa News - Cloud Functions v18.0 (Refactored & Modular)
 */
import * as admin from "firebase-admin";
import { setGlobalOptions } from "firebase-functions/v2";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import * as nodemailer from "nodemailer";
import * as https from "https";
import { REGION } from "./utils";
import { getCanonicalDistrict, formatWay2NewsStyleTitle, sendFcmWithRetry } from "./notification_engine";
import {
    ALL_NEWS_COLLECTIONS,
    COLLECTION_TO_DEFAULT_LANG,
    NewsCollectionName,
    getLocalizedField,
    resolveStateCode,
    EDITIONS
} from "./editions";
import { isSafeExternalHttpUrl } from "./web_analysis_sources";

if (admin.apps.length === 0) {
    admin.initializeApp();
}
const db = admin.firestore();

setGlobalOptions({
    region: REGION,
    maxInstances: 5,
    memory: "512MiB",
    timeoutSeconds: 300,
    concurrency: 10
});

// 1. Export Scheduled/Auto-Content Functions
export {
    scheduleFestivalGreeting,
    scheduleQuoteOfTheDay,
    scheduleHistoryOfTheDay,
    generateDailyCartoon,
    triggerDailyCartoon,
    checkSevereWeatherAlerts,
    cleanupOldNews
} from "./auto_content_handler";

export {
    scheduleDailyAffiliateDeals
} from "./affiliate_handler";

// 2. Export Reporter Functions
export {
    processReporterSubmission,
    submitReporterApplication,
    backfillReporterPoints,
    verifyReporter,
    onUserCreated,
    onAnonymousDeviceCreated,
    onReporterApplicationCreated,
    autoApproveAllPendingApplications,
    runAutoApprovePendingBackfill,
    reactivateFalselyDemotedReporters,
    runReactivateDemotedReportersHttp,
    recordAppInstallReferral,
    restoreAllDowngradedReporters,
    cleanDuplicateApplications,
    cleanupExpiredReporterApplications
} from "./reporter_handler";

// 2b. Export Reporter Operating Rhythm (Manual Admin Trigger only)
export {
    triggerOperatingRhythmBeat
} from "./reporter_operating_rhythm";


// 3. Export Main News Functions
export {
    processNewsPost,
    onNewsPostCreated,
    onNewsPostUpdated,
    onNewsReprocessRequested,
    scheduleReprocessFailedReporterNews,
    recoverFalselyRejectedNewsHttp,
    reprocessUnprocessedNewsHttp,
    onNewsHiPostCreated,
    onNewsHiPostUpdated,
    onNewsPaPostCreated,
    onNewsPaPostUpdated,
    onNewsGuPostCreated,
    onNewsGuPostUpdated,
    onNewsEnPostCreated,
    onNewsEnPostUpdated,
    onNewsTaPostCreated,
    onNewsTaPostUpdated,
    onNewsKnPostCreated,
    onNewsKnPostUpdated,
    onNewsMlPostCreated,
    onNewsMlPostUpdated,
    onNewsMrPostCreated,
    onNewsMrPostUpdated,
    onNewsBnPostCreated,
    onNewsBnPostUpdated,
    onNewsOrPostCreated,
    onNewsOrPostUpdated,
    onNewsAsPostCreated,
    onNewsAsPostUpdated,
    onNewsUrPostCreated,
    onNewsUrPostUpdated
} from "./news_handler";

// 4. Export Notification Engine
export * from './notification_engine';

// 5. Export Reporter Monitoring
export * from './reporter_monitor';

// 6. Export Reporter Messaging
export {
    sendAdminReporterMessage,
    broadcastToAllReporters
} from './reporter_messaging';

// 7. Export News Reporting & Auto-Takedown
export {
    reportNewsPost
} from './report_handler';

// 8. Export Social Auto-Post Engine (Facebook & Instagram per District)
export {
    testDistrictSocialPost,
    manuallyTriggerSocialPost,
    initializeDistrictSocialConfigs,
    exchangeForPermanentToken
} from './social_auto_post';

// 9. Export AI Voice Agent Engine & Calling Handlers
export {
    triggerReporterVoiceCheck,
    triggerVoiceCampaign,
    simulateVoiceConversation,
    handleTelephonyWebhook
} from './voice_agent_handler';

// 10. Export Server-Side Edge-Cached Feed API (Zero Firestore Egress)
export {
    getCachedFeed
} from './feed_cache_api';

// 11. Export Web-Only 28-State Deep Analytical News Automation
export {
    scheduleWebAnalysisAfternoon,
    scheduleWebAnalysisEvening,
    triggerWebAnalysisState,
    triggerWebAnalysisWave,
    saveWebAnalysisConfig
} from './web_analysis_handler';




import { UserRole } from "./types";

/**
 * Push Broadcast Function (Manual Push - Admin Only)
 */
export const triggerPushBroadcast = onCall(async (request) => {
    const auth = request.auth;
    if (!auth || !auth.uid) {
        throw new HttpsError('unauthenticated', 'మీరు లాగిన్ అవ్వాలి.');
    }

    const senderDoc = await db.collection('users').doc(auth.uid).get();
    const senderRole = String(senderDoc.data()?.role || '').toUpperCase();
    const userEmail = String(auth.token?.email || '').toLowerCase();
    const isSuperAdmin = userEmail === 'alfanews0861@gmail.com';
    const isAdmin = isSuperAdmin || ['ADMIN', 'EDITOR', 'NEWS_DESK', 'SUPER_ADMIN', '4', '4.0', '5', '5.0', '6', '6.0', '7', '7.0'].includes(senderRole) || senderDoc.data()?.role === UserRole.ADMIN || senderDoc.data()?.role === UserRole.EDITOR;

    if (!isAdmin) {
        throw new HttpsError('permission-denied', 'పుష్ నోటిఫికేషన్లు పంపే అనుమతి కేవలం అడ్మిన్లకు మాత్రమే ఉంది.');
    }

    const { title, body, actionUrl, topic, imageUrl, newsId, channelId, silent, district, isVideo } = request.data;
    if (!title || !body) throw new HttpsError('invalid-argument', 'Title and Body are required.');

    const resolvedTopic = (topic && typeof topic === 'string' && topic.trim()) ? topic.trim() : 'all_users';
    const resolvedChannel = (channelId && typeof channelId === 'string' && channelId.trim()) ? channelId.trim() : 'general_news_v2';
    const isSilent = !!silent;
    const resolvedNewsId = (newsId && typeof newsId === 'string') ? newsId.trim() : '';
    const resolvedActionUrl = resolvedNewsId
        ? `alfanews://news/${resolvedNewsId}`
        : (actionUrl && typeof actionUrl === 'string' ? actionUrl.trim() : '');
    const webLink = resolvedNewsId
        ? `https://alfanews.app/news/${resolvedNewsId}`
        : 'https://alfanews.app/';
    const resolvedDistrict = district ? (getCanonicalDistrict(district) || String(district).trim()) : '';

    let finalImageUrl: string | undefined = undefined;
    if (imageUrl && typeof imageUrl === 'string' && imageUrl.trim().startsWith('http')) {
        const trimmedImg = imageUrl.trim();
        const isStorageUrl = trimmedImg.includes('firebasestorage.googleapis.com') ||
            trimmedImg.includes('firebasestorage.app') ||
            trimmedImg.includes('storage.googleapis.com');
        finalImageUrl = isStorageUrl
            ? `https://wsrv.nl/?url=${encodeURIComponent(trimmedImg)}&w=640&output=webp&q=75`
            : trimmedImg;
    }

    const slotTag = resolvedChannel === 'breaking_news'
        ? 'alfa_breaking_manual'
        : (resolvedTopic.startsWith('district_') ? `alfa_district_${resolvedTopic}` : 'alfa_manual_broadcast');

    const isBreaking = resolvedChannel === 'breaking_news';
    const isVideoFlag = isVideo === true || String(isVideo || '').toLowerCase() === 'true';
    const badgeLabel = resolvedTopic.startsWith('district_') ? resolvedDistrict : '';
    const { plainTitle, cleanHeadline, highlightText, htmlTitle } = formatWay2NewsStyleTitle(String(title));
    const displayTitle = isBreaking
        ? (badgeLabel ? `BREAKING • ${badgeLabel}: ${plainTitle}` : `BREAKING: ${plainTitle}`)
        : (isVideoFlag ? `VIDEO: ${plainTitle}` : (badgeLabel ? `${badgeLabel}: ${plainTitle}` : plainTitle));

    const message: admin.messaging.Message = {
        android: {
            priority: isSilent ? 'normal' : 'high',
            ttl: 2 * 60 * 60 * 1000,
            directBootOk: true,
        },
        webpush: {
            headers: {
                Urgency: isSilent ? 'normal' : 'high',
                TTL: '7200'
            },
            notification: {
                title: displayTitle,
                body,
                icon: 'https://alfanews.app/app_icon.png',
                badge: 'https://alfanews.app/app_icon.png',
                tag: slotTag,
                renotify: !isSilent,
                ...(finalImageUrl ? { image: finalImageUrl } : {})
            },
            fcmOptions: {
                link: webLink
            }
        },
        data: {
            actionUrl: resolvedActionUrl,
            webUrl: webLink,
            newsId: resolvedNewsId,
            channelId: resolvedChannel,
            title: plainTitle,
            cleanHeadline,
            highlightText,
            htmlTitle,
            badgeLabel,
            isBreaking: isBreaking ? 'true' : 'false',
            isVideo: isVideoFlag ? 'true' : 'false',
            body,
            silent: isSilent ? 'true' : 'false',
            district: resolvedDistrict,
            newsType: resolvedTopic.startsWith('district_') ? 'DISTRICT' : 'MAIN',
            slotTag,
            ...(finalImageUrl ? { imageUrl: finalImageUrl } : {})
        },
        topic: resolvedTopic
    };

    try {
        const response = await sendFcmWithRetry(message);
        await db.collection('settings').doc('notifications').set({
            lastManualBroadcastSummary: {
                title,
                newsId: resolvedNewsId,
                topic: resolvedTopic,
                channelId: resolvedChannel,
                deliveryMode: 'DATA_ONLY',
                silent: isSilent,
                sentAt: admin.firestore.FieldValue.serverTimestamp(),
                sentBy: auth.uid
            }
        }, { merge: true }).catch(() => {});
        return { success: true, messageId: response, topic: resolvedTopic, deliveryMode: 'HYBRID' };
    } catch (error: any) {
        throw new HttpsError('internal', error.message || 'Failed to send notification');
    }
});

/**
 * 4. Web FCM Topic Subscription
 * వెబ్ యూజర్లు నోటిఫికేషన్ టాపిక్స్ (all_users, etc.) కి సబ్‌స్క్రయిబ్ అవ్వడానికి ఉపయోగించే Cloud Function.
 */
const VALID_FCM_TOPIC_REGEX = /^[a-zA-Z0-9-_.~%]{1,120}$/;
const RESTRICTED_TOPIC_PREFIXES = ['admin_', 'staff_', 'reporters_', 'editors_', 'internal_'];

async function isCallerAdminOrEditor(auth: any): Promise<boolean> {
    if (!auth || !auth.uid) return false;
    const email = String(auth.token?.email || '').toLowerCase();
    if (email === 'alfanews0861@gmail.com') return true;
    try {
        const userSnap = await db.collection('users').doc(auth.uid).get();
        const role = String(userSnap.data()?.role || '').toUpperCase();
        return ['ADMIN', 'EDITOR', 'NEWS_DESK', 'SUPER_ADMIN', '4', '4.0', '5', '5.0', '6', '6.0', '7', '7.0'].includes(role);
    } catch {
        return false;
    }
}

export const subscribeToNewsTopic = onCall(async (request) => {
    const { token, topic } = request.data || {};
    const cleanToken = typeof token === 'string' ? token.trim() : '';
    const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
    if (!cleanToken || !cleanTopic || cleanToken.length > 512 || !VALID_FCM_TOPIC_REGEX.test(cleanTopic)) {
        throw new HttpsError('invalid-argument', 'Valid Token and Topic are required.');
    }
    const lowerTopic = cleanTopic.toLowerCase();
    if (RESTRICTED_TOPIC_PREFIXES.some(p => lowerTopic.startsWith(p)) || lowerTopic === 'admin_alerts') {
        const allowed = await isCallerAdminOrEditor(request.auth);
        if (!allowed) {
            throw new HttpsError('permission-denied', 'Restricted topic subscription requires Admin or Editor privileges.');
        }
    }
    try {
        await admin.messaging().subscribeToTopic([cleanToken], cleanTopic);
        console.log(`[FCM_TOPIC_SUB] Successfully subscribed token to ${cleanTopic}`);
        return { success: true };
    } catch (error: any) {
        console.error(`[FCM_TOPIC_SUB_ERROR] Failed to subscribe to ${cleanTopic}:`, error.message);
        throw new HttpsError('internal', error.message || 'Failed to subscribe to topic');
    }
});

export const unsubscribeFromNewsTopic = onCall(async (request) => {
    const { token, topic } = request.data || {};
    const cleanToken = typeof token === 'string' ? token.trim() : '';
    const cleanTopic = typeof topic === 'string' ? topic.trim() : '';
    if (!cleanToken || !cleanTopic || cleanToken.length > 512 || !VALID_FCM_TOPIC_REGEX.test(cleanTopic)) {
        throw new HttpsError('invalid-argument', 'Valid Token and Topic are required.');
    }
    try {
        await admin.messaging().unsubscribeFromTopic([cleanToken], cleanTopic);
        console.log(`[FCM_TOPIC_UNSUB] Successfully unsubscribed token from ${cleanTopic}`);
        return { success: true };
    } catch (error: any) {
        console.error(`[FCM_TOPIC_UNSUB_ERROR] Failed to unsubscribe from ${cleanTopic}:`, error.message);
        throw new HttpsError('internal', error.message || 'Failed to unsubscribe from topic');
    }
});

export const sendContactEmail = onCall({ secrets: ["EMAIL_USER", "EMAIL_PASS"] }, async (request) => {
    const raw = request.data || {};
    const name = String(raw.name || '').replace(/[\r\n]+/g, ' ').trim();
    const phone = String(raw.phone || '').replace(/[\r\n]+/g, ' ').trim();
    const message = String(raw.message || '').trim();
    if (!name || !message || name.length > 120 || phone.length > 30 || message.length > 3000) {
        throw new HttpsError('invalid-argument', 'Please provide a valid name and message.');
    }
    const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS } });
    await transporter.sendMail({
        from: process.env.EMAIL_USER,
        to: 'alfanews0861@gmail.com',
        subject: `Contact: ${name.substring(0, 80)}`,
        text: `Name: ${name}\nPhone: ${phone || 'N/A'}\n\n${message}`
    });
    return { success: true };
});

function escapeHtml(str: string): string {
    if (!str) return "";
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function escapeXml(str: string): string {
    if (!str) return "";
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

function wrapText(text: string, maxCharsPerLine: number = 28, maxLines: number = 4): string[] {
    if (!text) return [];
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let currentLine = "";

    for (const word of words) {
        if ((currentLine + " " + word).trim().length <= maxCharsPerLine) {
            currentLine = (currentLine + " " + word).trim();
        } else {
            if (currentLine) lines.push(currentLine);
            currentLine = word;
            if (lines.length >= maxLines - 1) {
                break;
            }
        }
    }
    if (currentLine && lines.length < maxLines) {
        lines.push(currentLine);
    }
    return lines;
}

import { createCanvas, GlobalFonts, loadImage } from '@napi-rs/canvas';
import * as fs from 'fs';
import * as path from 'path';
const sharp = require('sharp');

try {
    const fontsDir = path.join(__dirname, '..', 'fonts');
    const mallannaPath = path.join(fontsDir, 'mallanna_regular.ttf');
    const ramabhadraPath = path.join(fontsDir, 'ramabhadra_regular.ttf');
    if (fs.existsSync(mallannaPath)) {
        GlobalFonts.registerFromPath(mallannaPath, 'Mallanna');
    }
    if (fs.existsSync(ramabhadraPath)) {
        GlobalFonts.registerFromPath(ramabhadraPath, 'Ramabhadra');
    }
    // Auto-register any additional Pan-India Noto / Indic / Urdu fonts dropped into functions/fonts/
    const extraFontMap: Array<[string, string]> = [
        ['NotoSansDevanagari-Regular.ttf', 'Noto Sans Devanagari'],
        ['NotoSansGurmukhi-Regular.ttf', 'Noto Sans Gurmukhi'],
        ['NotoSansGujarati-Regular.ttf', 'Noto Sans Gujarati'],
        ['NotoSansTamil-Regular.ttf', 'Noto Sans Tamil'],
        ['NotoSansKannada-Regular.ttf', 'Noto Sans Kannada'],
        ['NotoSansMalayalam-Regular.ttf', 'Noto Sans Malayalam'],
        ['NotoSansBengali-Regular.ttf', 'Noto Sans Bengali'],
        ['NotoSansOriya-Regular.ttf', 'Noto Sans Oriya'],
        ['NotoNastaliqUrdu-Regular.ttf', 'Noto Nastaliq Urdu'],
        ['NotoNaskhArabic-Regular.ttf', 'Noto Naskh Arabic'],
    ];
    for (const [fileName, family] of extraFontMap) {
        const fPath = path.join(fontsDir, fileName);
        if (fs.existsSync(fPath)) {
            GlobalFonts.registerFromPath(fPath, family);
        }
    }
} catch (e) {
    console.warn("Could not register fonts with Skia Canvas:", e);
}

function getCanvasFontStacks(lang: string): { headline: string; body: string; isRtl: boolean } {
    switch (String(lang || 'te').toLowerCase()) {
        case 'te':
            return { headline: 'Ramabhadra, Noto Sans Telugu, sans-serif', body: 'Mallanna, Noto Sans Telugu, sans-serif', isRtl: false };
        case 'pa':
            return { headline: 'Noto Sans Gurmukhi, Lohit Punjabi, sans-serif', body: 'Noto Sans Gurmukhi, Lohit Punjabi, sans-serif', isRtl: false };
        case 'hi':
        case 'mr':
            return { headline: 'Noto Sans Devanagari, Lohit Devanagari, sans-serif', body: 'Noto Sans Devanagari, Lohit Devanagari, sans-serif', isRtl: false };
        case 'gu':
            return { headline: 'Noto Sans Gujarati, Lohit Gujarati, sans-serif', body: 'Noto Sans Gujarati, Lohit Gujarati, sans-serif', isRtl: false };
        case 'ta':
            return { headline: 'Noto Sans Tamil, Lohit Tamil, sans-serif', body: 'Noto Sans Tamil, Lohit Tamil, sans-serif', isRtl: false };
        case 'kn':
            return { headline: 'Noto Sans Kannada, Lohit Kannada, sans-serif', body: 'Noto Sans Kannada, Lohit Kannada, sans-serif', isRtl: false };
        case 'ml':
            return { headline: 'Noto Sans Malayalam, Lohit Malayalam, sans-serif', body: 'Noto Sans Malayalam, Lohit Malayalam, sans-serif', isRtl: false };
        case 'bn':
        case 'as':
            return { headline: 'Noto Sans Bengali, Lohit Bengali, sans-serif', body: 'Noto Sans Bengali, Lohit Bengali, sans-serif', isRtl: false };
        case 'or':
            return { headline: 'Noto Sans Oriya, Lohit Odia, sans-serif', body: 'Noto Sans Oriya, Lohit Odia, sans-serif', isRtl: false };
        case 'ur':
            return { headline: 'Noto Nastaliq Urdu, Noto Naskh Arabic, DejaVu Sans, sans-serif', body: 'Noto Naskh Arabic, Noto Nastaliq Urdu, DejaVu Sans, sans-serif', isRtl: true };
        default:
            return { headline: '-apple-system, BlinkMacSystemFont, DejaVu Sans, sans-serif', body: '-apple-system, BlinkMacSystemFont, DejaVu Sans, sans-serif', isRtl: false };
    }
}

function wrapAllLines(ctx: any, text: string, maxWidth: number): string[] {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const words = clean.split(' ');
    const lines: string[] = [];
    let currentLine = '';

    for (const word of words) {
        const testLine = currentLine ? `${currentLine} ${word}` : word;
        if (ctx.measureText(testLine).width <= maxWidth) {
            currentLine = testLine;
        } else {
            if (currentLine) {
                lines.push(currentLine);
                currentLine = '';
            }
            if (ctx.measureText(word).width <= maxWidth) {
                currentLine = word;
            } else {
                // Break ultra-long unbroken tokens safely so nothing overflows horizontally
                let chunk = '';
                for (const ch of Array.from(word)) {
                    if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
                        lines.push(chunk);
                        chunk = ch;
                    } else {
                        chunk += ch;
                    }
                }
                if (chunk) currentLine = chunk;
            }
        }
    }
    if (currentLine) {
        lines.push(currentLine);
    }
    return lines;
}

function formatCardTimestampIST(rawTimestamp: any): string {
    try {
        let ms: number;
        if (rawTimestamp && typeof rawTimestamp.toMillis === 'function') {
            ms = rawTimestamp.toMillis();
        } else if (typeof rawTimestamp === 'number' && Number.isFinite(rawTimestamp)) {
            ms = rawTimestamp;
        } else if (typeof rawTimestamp === 'string' && rawTimestamp.trim()) {
            const parsed = Date.parse(rawTimestamp);
            ms = Number.isFinite(parsed) ? parsed : 0;
        } else {
            ms = 0;
        }
        if (!ms) return '';
        const formatter = new Intl.DateTimeFormat('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: '2-digit',
            year: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true
        });
        return formatter.format(new Date(ms)).replace(/\//g, '-').toUpperCase();
    } catch {
        return '';
    }
}

async function encodeWhatsAppSafeJpeg(canvas: any, maxBytes: number = 240 * 1024): Promise<Buffer> {
    // 4:4:4 chroma subsampling with mozjpeg produces noticeably smoother, ringing-free text edges
    // on light backgrounds while keeping files compact (< 240 KB, strictly below WhatsApp's 300 KB cap).
    try {
        const pngBuf: Buffer = canvas.toBuffer('image/png');
        let imageBuf: Buffer = await sharp(pngBuf)
            .jpeg({ quality: 82, mozjpeg: true, chromaSubsampling: '4:4:4' })
            .toBuffer();

        for (const q of [76, 70, 64, 58]) {
            if (imageBuf.length <= maxBytes) return imageBuf;
            imageBuf = await sharp(pngBuf)
                .jpeg({ quality: q, mozjpeg: true, chromaSubsampling: '4:4:4' })
                .toBuffer();
        }

        // If a very detailed photo keeps size high, fall back to standard 4:2:0 mozjpeg
        for (const q of [78, 70, 62, 54, 46]) {
            if (imageBuf.length <= maxBytes) return imageBuf;
            imageBuf = await sharp(pngBuf)
                .jpeg({ quality: q, mozjpeg: true })
                .toBuffer();
        }

        // Ultimate safety net: slightly reduce dimensions so WhatsApp never rejects the preview
        for (const w of [800, 720, 640]) {
            if (imageBuf.length <= maxBytes) return imageBuf;
            imageBuf = await sharp(pngBuf)
                .resize({ width: w })
                .jpeg({ quality: 68, mozjpeg: true })
                .toBuffer();
        }
        return imageBuf;
    } catch (sharpErr) {
        console.warn('sharp JPEG encode failed, falling back to canvas encodeSync:', sharpErr);
        for (const q of [78, 70, 62, 54, 46]) {
            const buf: Buffer = canvas.encodeSync('jpeg', q);
            if (buf.length <= maxBytes) return buf;
        }
        return canvas.encodeSync('jpeg', 42);
    }
}

function drawHeart(ctx: any, x: number, y: number, size: number) {
    ctx.save();
    ctx.beginPath();
    const topCurveHeight = size * 0.3;
    ctx.moveTo(x, y + topCurveHeight);
    ctx.bezierCurveTo(x, y, x - size / 2, y, x - size / 2, y + topCurveHeight);
    ctx.bezierCurveTo(x - size / 2, y + (size + topCurveHeight) / 2, x, y + (size + topCurveHeight) / 1.4, x, y + size);
    ctx.bezierCurveTo(x, y + (size + topCurveHeight) / 1.4, x + size / 2, y + (size + topCurveHeight) / 2, x + size / 2, y + topCurveHeight);
    ctx.bezierCurveTo(x + size / 2, y, x, y, x, y + topCurveHeight);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
}

function drawShareIcon(ctx: any, x: number, y: number, size: number) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    
    const n1x = x + size * 0.3, n1y = y - size * 0.25;
    const n2x = x - size * 0.3, n2y = y;
    const n3x = x + size * 0.3, n3y = y + size * 0.25;
    const r = size * 0.12;

    ctx.beginPath();
    ctx.moveTo(n2x, n2y); ctx.lineTo(n1x, n1y);
    ctx.moveTo(n2x, n2y); ctx.lineTo(n3x, n3y);
    ctx.stroke();

    ctx.beginPath(); ctx.arc(n1x, n1y, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(n2x, n2y, r, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(n3x, n3y, r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
}

function drawCommentIcon(ctx: any, x: number, y: number, size: number) {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    const w = size * 0.8;
    const h = size * 0.55;
    const rx = x - w / 2;
    const ry = y - h / 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(rx, ry, w, h, 6); else ctx.rect(rx, ry, w, h);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rx + 6, ry + h);
    ctx.lineTo(rx + 2, ry + h + 8);
    ctx.lineTo(rx + 16, ry + h);
    ctx.fill();
    ctx.restore();
}

async function loadPhotoFast(mediaUrl: string, timeoutMs = 8000): Promise<any> {
    if (!mediaUrl || typeof mediaUrl !== 'string') return null;
    let cleanUrl = mediaUrl.trim();
    if (cleanUrl.startsWith('//')) cleanUrl = 'https:' + cleanUrl;
    if (!cleanUrl.startsWith('http')) return null;

    // Fast path: Direct Firebase Storage / Google Cloud Storage download via admin SDK (same GCP network, instant & never blocked)
    if (cleanUrl.includes('firebasestorage.googleapis.com') || cleanUrl.includes('storage.googleapis.com')) {
        try {
            const urlObj = new URL(cleanUrl);
            if (urlObj.hostname === 'firebasestorage.googleapis.com') {
                const match = urlObj.pathname.match(/\/b\/([^/]+)\/o\/(.+)$/);
                if (match) {
                    const bucketName = decodeURIComponent(match[1]);
                    const filePath = decodeURIComponent(match[2]);
                    const bucket = admin.storage().bucket(bucketName);
                    const [buf] = await bucket.file(filePath).download();
                    const img = await loadImage(buf);
                    if (img && img.width > 0 && img.height > 0) return img;
                }
            } else if (urlObj.hostname === 'storage.googleapis.com') {
                const parts = urlObj.pathname.split('/').filter(Boolean);
                if (parts.length >= 2) {
                    const bucketName = parts[0];
                    const filePath = decodeURIComponent(parts.slice(1).join('/'));
                    const bucket = admin.storage().bucket(bucketName);
                    const [buf] = await bucket.file(filePath).download();
                    const img = await loadImage(buf);
                    if (img && img.width > 0 && img.height > 0) return img;
                }
            }
        } catch (storageErr) {
            console.warn("Direct storage download failed, falling back to HTTP fetch:", storageErr);
        }
    }

    // Standard HTTP fetch with realistic browser User-Agent and retry
    for (let attempt = 1; attempt <= 2; attempt++) {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), timeoutMs);
            const res = await fetch(cleanUrl, {
                signal: controller.signal,
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                    'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
                }
            });
            clearTimeout(timer);
            if (!res.ok) {
                if (attempt === 1) continue;
                return null;
            }
            const buf = await res.arrayBuffer();
            const img = await loadImage(Buffer.from(buf));
            if (img && img.width > 0 && img.height > 0) return img;
        } catch (e) {
            if (attempt === 1) {
                await new Promise(r => setTimeout(r, 200));
            }
        }
    }
    return null;
}

async function findNewsDocAcrossCollections(
    id: string,
    preferredCol?: string | null
): Promise<{ doc: admin.firestore.DocumentSnapshot | null; collectionName: NewsCollectionName }> {
    const validPreferred = preferredCol && (ALL_NEWS_COLLECTIONS as string[]).includes(preferredCol)
        ? (preferredCol as NewsCollectionName)
        : null;

    if (validPreferred) {
        const direct = await db.collection(validPreferred).doc(id).get().catch(() => null);
        if (direct && direct.exists) return { doc: direct, collectionName: validPreferred };
    }

    // Check legacy 'news' first (if not already checked)
    if (validPreferred !== 'news') {
        const legacyDoc = await db.collection('news').doc(id).get().catch(() => null);
        if (legacyDoc && legacyDoc.exists) return { doc: legacyDoc, collectionName: 'news' };
    }

    // Skip expensive 12-collection fanout and prefix query on malformed/truncated crawler URLs
    const isAsciiDocId = /^[A-Za-z0-9._-]{2,150}$/.test(id);
    if (!isAsciiDocId) {
        return { doc: null, collectionName: validPreferred || 'news' };
    }

    // Parallel point-read across remaining expansion collections
    const remaining = ALL_NEWS_COLLECTIONS.filter((c) => c !== 'news' && c !== validPreferred);
    const hits = await Promise.all(
        remaining.map(async (col) => {
            const snap = await db.collection(col).doc(id).get().catch(() => null);
            return snap && snap.exists ? { doc: snap, collectionName: col } : null;
        })
    );
    const found = hits.find(Boolean);
    if (found) return found;

    // Prefix fallback on primary collection ('news' or validPreferred)
    const fallbackCol: NewsCollectionName = validPreferred || 'news';
    if (id.length >= 5) {
        const prefix = id.substring(0, 5);
        const snap = await db.collection(fallbackCol)
            .where(admin.firestore.FieldPath.documentId(), '>=', prefix)
            .where(admin.firestore.FieldPath.documentId(), '<=', prefix + '\uf8ff')
            .limit(20)
            .get()
            .catch(() => null);
        const matched = snap?.docs.find(d =>
            d.id.toLowerCase() === id.toLowerCase() ||
            d.id.toLowerCase().startsWith(id.toLowerCase())
        ) || (snap && snap.docs.length === 1 ? snap.docs[0] : null);
        if (matched) return { doc: matched, collectionName: fallbackCol };
    }

    return { doc: null, collectionName: fallbackCol };
}

const NEWS_CARD_CACHE_MAX = 80;
const NEWS_CARD_CACHE_TTL_MS = 30 * 60 * 1000;
const newsCardImageCache = new Map<string, { buf: Buffer; cacheHeader: string; expiresAt: number }>();

export const getNewsCardImage = onRequest({
    region: REGION,
    memory: "512MiB",
    cpu: 1,
    maxInstances: 5,
    concurrency: 20
}, async (req, res) => {
    const pathSegments = req.path.split('/').filter(Boolean);
    let fileName = pathSegments.pop() || "";
    const id = fileName.replace(/\.jpg$|\.jpeg$|\.png$|\.webp$/i, "");

    if (!id || id === 'news' || id === 'news-card') {
        res.status(404).send("Not found");
        return;
    }

    const isAd = pathSegments.includes('ad');
    const requestedCol = typeof req.query.col === 'string' ? req.query.col.trim() : null;
    const cacheKey = `${isAd ? 'ad' : (requestedCol || 'news')}:v2:${id}`;
    const cached = newsCardImageCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        res.set({
            'Content-Type': 'image/jpeg',
            'Cache-Control': cached.cacheHeader,
            'Content-Length': cached.buf.length.toString(),
            'Access-Control-Allow-Origin': '*'
        });
        res.status(200).send(cached.buf);
        return;
    }

    try {
        let doc: admin.firestore.DocumentSnapshot | null = null;

        if (isAd) {
            const primaryAd = await db.collection('local_ads').doc(id).get();
            doc = primaryAd.exists ? primaryAd : await db.collection('localAds').doc(id).get();
        } else {
            const resolved = await findNewsDocAcrossCollections(id, requestedCol);
            doc = resolved.doc;
        }

        if (!doc || !doc.exists) {
            res.status(404).send("Post not found");
            return;
        }

        const data = doc.data() || {};
        const docLang = String(data.language || 'te').toLowerCase();
        const resolvedState = resolveStateCode(data.stateCode || data.state, data.district);
        const defaultLocation = resolvedState ? EDITIONS[resolvedState].nameNative : (docLang === 'te' ? "ఆల్ఫా న్యూస్" : "Alfa News");
        const fontStacks = getCanvasFontStacks(docLang);
        const title = getLocalizedField(data.headline, docLang) || data.title || data.businessName || "Alfa News";
        const content = getLocalizedField(data.content, docLang) || getLocalizedField(data.summary, docLang) || data.description || "";
        const location = data.location || data.district || defaultLocation;
        const mandal = data.mandal || location;
        const reporterName = data.reporter?.name || data.reporterName || (docLang === 'te' ? "ఆల్ఫా న్యూస్ డెస్క్" : "Alfa News Desk");
        const formattedTime = formatCardTimestampIST(data.timestamp);

        const candidateUrls: string[] = [];
        const addCandidate = (urlCandidate: any) => {
            if (!urlCandidate) return;
            if (typeof urlCandidate === 'string') {
                let s = urlCandidate.trim();
                if (s.startsWith('//')) s = 'https:' + s;
                if (s.startsWith('http')) {
                    // Zero Egress Policy: route Firebase Storage URLs through Cloudflare Edge Cache Proxy
                    if (s.includes('firebasestorage.googleapis.com')) {
                        s = `https://wsrv.nl/?url=${encodeURIComponent(s)}&w=900&output=webp&q=80`;
                    }
                    if (!candidateUrls.includes(s)) candidateUrls.push(s);
                }
            } else if (typeof urlCandidate === 'object') {
                if (typeof urlCandidate.url === 'string') addCandidate(urlCandidate.url);
                if (typeof urlCandidate.mediaUrl === 'string') addCandidate(urlCandidate.mediaUrl);
                if (typeof urlCandidate.imageUrl === 'string') addCandidate(urlCandidate.imageUrl);
            }
        };

        addCandidate(data.mediaUrl);
        addCandidate(data.imageUrl);
        if (Array.isArray(data.mediaUrls)) data.mediaUrls.forEach(addCandidate);
        if (Array.isArray(data.images)) data.images.forEach(addCandidate);
        addCandidate(data.thumbnailUrl);
        addCandidate(data.videoThumbnailUrl);

        // YouTube thumbnail extraction
        const ytCandidate = data.youtubeUrl || (typeof data.mediaUrl === 'string' && data.mediaUrl.includes('youtube') ? data.mediaUrl : null);
        if (ytCandidate && typeof ytCandidate === 'string') {
            const ytMatch = ytCandidate.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
            if (ytMatch && ytMatch[1]) {
                addCandidate(`https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg`);
            }
        }

        let photo: any = null;
        for (const candidate of candidateUrls) {
            photo = await loadPhotoFast(candidate, 8000);
            if (photo && photo.width > 0 && photo.height > 0) break;
        }

        // Light-Mode, Smooth-Typography, Full-Text, WhatsApp-Friendly News Card
        // Virtual coordinate space: 1080 wide (scaled cleanly to targetWidth = 900).
        // Standard height: 1400 (exact 9:14 ratio). For exceptionally long articles, height expands
        // gently up to 1600 (9:16 WhatsApp-safe max) so zero words are ever cut off.
        const targetWidth = 900;
        const baseTargetHeight = 1400;
        const maxTargetHeight = 1600;
        const vW = 1080;
        const scale = targetWidth / vW;
        const baseVH = Math.round(baseTargetHeight / scale); // 1680
        const maxVH = Math.round(maxTargetHeight / scale);   // 1920

        const padX = 44;
        const textW = vW - padX * 2; // 992px (full readable width, no right gutter clipping)
        const headerH = 82;
        const footerH = 74;
        const topGapAfterPhoto = 26;
        const bottomSafePad = 28;
        const metaRowH = 38;
        const dividerBlockH = 30;

        // Normalize paragraphs cleanly without dropping any words
        const paragraphs = String(content || '')
            .split(/\r?\n\s*\r?\n|\r?\n/)
            .map((p: string) => p.trim())
            .filter(Boolean);

        // Measure pass using a tiny scratch canvas so we can choose the cleanest typography & height
        const measureCtx = createCanvas(10, 10).getContext('2d');
        measureCtx.textRendering = 'optimizeLegibility';

        interface LayoutPreset {
            photoH: number;
            hFont: number;
            hLH: number;
            bFont: number;
            bLH: number;
            pGap: number;
        }
        const presets: LayoutPreset[] = [
            { photoH: 520, hFont: 46, hLH: 68, bFont: 38, bLH: 56, pGap: 22 },
            { photoH: 500, hFont: 44, hLH: 65, bFont: 36, bLH: 53, pGap: 20 },
            { photoH: 470, hFont: 42, hLH: 62, bFont: 34, bLH: 50, pGap: 18 },
            { photoH: 450, hFont: 40, hLH: 59, bFont: 32, bLH: 47, pGap: 16 },
            { photoH: 420, hFont: 38, hLH: 56, bFont: 30, bLH: 44, pGap: 14 },
            { photoH: 390, hFont: 36, hLH: 53, bFont: 28, bLH: 41, pGap: 12 },
            { photoH: 360, hFont: 34, hLH: 50, bFont: 26, bLH: 38, pGap: 10 },
        ];
        const ultraLongPresets: LayoutPreset[] = [
            { photoH: 340, hFont: 32, hLH: 47, bFont: 24, bLH: 35, pGap: 9 },
            { photoH: 320, hFont: 30, hLH: 44, bFont: 22, bLH: 32, pGap: 8 },
            { photoH: 300, hFont: 28, hLH: 41, bFont: 20, bLH: 29, pGap: 7 },
        ];

        const measureLayout = (preset: LayoutPreset) => {
            // Strict Zero-Bold (weight 400): Ramabhadra & Mallanna are natively weighted rounded fonts;
            // faux bold (600/700) causes harsh, jagged strokes in Skia.
            measureCtx.font = `400 ${preset.hFont}px ${fontStacks.headline}`;
            const tLines = wrapAllLines(measureCtx, title, textW);

            measureCtx.font = `400 ${preset.bFont}px ${fontStacks.body}`;
            const bBlocks = paragraphs.map((para: string) => wrapAllLines(measureCtx, para, textW));
            const totalBodyLines = bBlocks.reduce((sum: number, arr: string[]) => sum + arr.length, 0);

            const titleBlockH = tLines.length > 0
                ? ((tLines.length - 1) * preset.hLH) + preset.hFont + Math.round(preset.hFont * 0.65)
                : 0;
            const bodyBlockH = totalBodyLines > 0
                ? (totalBodyLines * preset.bLH) + Math.max(0, bBlocks.length - 1) * preset.pGap
                : 0;
            const neededVH = headerH + preset.photoH + topGapAfterPhoto + titleBlockH + 34 + metaRowH + dividerBlockH + bodyBlockH + bottomSafePad + footerH;
            return { tLines, bBlocks, neededVH };
        };

        let chosenPreset = presets[0];
        let layout = measureLayout(chosenPreset);
        let fittedInBase = false;

        for (const p of presets) {
            const candidate = measureLayout(p);
            chosenPreset = p;
            layout = candidate;
            if (candidate.neededVH <= baseVH) {
                fittedInBase = true;
                break;
            }
        }

        // If full article needs slightly more room, expand height cleanly up to 9:16 (maxVH = 1920)
        // while keeping body readable (26px) — zero truncation!
        let vH = baseVH;
        if (!fittedInBase) {
            if (layout.neededVH <= maxVH) {
                vH = layout.neededVH;
            } else {
                vH = maxVH;
                for (const p of ultraLongPresets) {
                    const candidate = measureLayout(p);
                    chosenPreset = p;
                    layout = candidate;
                    if (candidate.neededVH <= maxVH) break;
                }
            }
        }

        const targetHeight = Math.min(maxTargetHeight, Math.max(baseTargetHeight, Math.round(vH * scale)));
        const actualScale = targetHeight / vH;
        const canvas = createCanvas(targetWidth, targetHeight);
        const ctx = canvas.getContext('2d');

        // Smooth anti-aliasing and legibility-focused glyph rendering
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.textRendering = 'optimizeLegibility';
        ctx.scale(scale, actualScale);

        // 1. Crisp Light Mode Background
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, vW, vH);

        // 2. Top Header Bar (Light slate strip + brand red accent)
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(0, 0, vW, headerH);
        ctx.fillStyle = '#E11D48';
        ctx.fillRect(0, 0, vW, 5);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, headerH);
        ctx.lineTo(vW, headerH);
        ctx.stroke();

        // Brand dot + wordmark
        if (fontStacks.isRtl) {
            ctx.fillStyle = '#E11D48';
            ctx.beginPath();
            ctx.arc(vW - 30, 44, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0F172A';
            ctx.font = '700 34px -apple-system, BlinkMacSystemFont, DejaVu Sans, sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText('alfanews', vW - 46, 54);
            ctx.textAlign = 'left';
            ctx.font = `400 30px ${fontStacks.body}`;
            ctx.fillStyle = '#334155';
            ctx.fillText(location, padX, 54);
        } else {
            ctx.fillStyle = '#E11D48';
            ctx.beginPath();
            ctx.arc(30, 44, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0F172A';
            ctx.font = '700 34px -apple-system, BlinkMacSystemFont, DejaVu Sans, sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('alfanews', 46, 54);
            ctx.font = `400 30px ${fontStacks.body}`;
            ctx.textAlign = 'right';
            ctx.fillStyle = '#334155';
            ctx.fillText(location, vW - padX, 54);
            ctx.textAlign = 'left';
        }

        // 3. News Photo (aspect-ratio preserving cover crop)
        const photoY = headerH;
        const photoH = chosenPreset.photoH;
        if (!photo && candidateUrls.length > 0) {
            photo = await loadPhotoFast(candidateUrls[0], 8000);
        }
        if (!photo) {
            photo = await loadPhotoFast('https://wsrv.nl/?url=https%3A%2F%2Falfanews.app%2Fdefault_news_image.jpg&w=900&output=webp&q=80', 5000);
        }
        if (photo && photo.width > 0 && photo.height > 0) {
            try {
                const imgRatio = photo.width / photo.height;
                const targetRatio = vW / photoH;
                let sx = 0, sy = 0, sw = photo.width, sh = photo.height;
                if (imgRatio > targetRatio) {
                    sw = photo.height * targetRatio;
                    sx = (photo.width - sw) / 2;
                } else {
                    sh = photo.width / targetRatio;
                    sy = Math.max(0, (photo.height - sh) * 0.12); // Head-safe upper framing
                }
                ctx.drawImage(photo, sx, sy, sw, sh, 0, photoY, vW, photoH);
            } catch (e) {
                ctx.fillStyle = '#E2E8F0';
                ctx.fillRect(0, photoY, vW, photoH);
            }
        } else {
            ctx.fillStyle = '#E2E8F0';
            ctx.fillRect(0, photoY, vW, photoH);
        }

        // Subtle photo bottom gradient & source credit
        const photoGrad = ctx.createLinearGradient(0, photoY + photoH - 86, 0, photoY + photoH);
        photoGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
        photoGrad.addColorStop(1, 'rgba(15, 23, 42, 0.72)');
        ctx.fillStyle = photoGrad;
        ctx.fillRect(0, photoY + photoH - 86, vW, 86);

        const sourceLabelByLang: Record<string, string> = {
            te: 'మూలం', hi: 'स्रोत', pa: 'ਸਰੋਤ', gu: 'સ્રોત',
            ta: 'மூலம்', kn: 'ಮೂಲ', ml: 'ഉറവിടം', mr: 'स्रोत',
            bn: 'সূত্র', or: 'ସୂତ୍ର', as: 'সূত্ৰ', ur: 'ماخذ', en: 'Source',
        };
        const sourcePrefix = sourceLabelByLang[docLang] || 'Source';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
        ctx.font = `400 26px ${fontStacks.body}`;
        ctx.textAlign = fontStacks.isRtl ? 'right' : 'left';
        ctx.fillText(`${sourcePrefix}: ${reporterName}`, fontStacks.isRtl ? vW - padX : padX, photoY + photoH - 20);
        ctx.textAlign = 'left';

        // 4. Headline (Regular weight 400 — smooth rounded Ramabhadra/Indic glyphs, generous vattulu space)
        const textAlignX = fontStacks.isRtl ? vW - padX : padX;
        ctx.textAlign = fontStacks.isRtl ? 'right' : 'left';
        ctx.fillStyle = '#111827';
        ctx.font = `400 ${chosenPreset.hFont}px ${fontStacks.headline}`;
        let curY = photoY + photoH + topGapAfterPhoto + chosenPreset.hFont;
        let lastTitleBaseline = curY;
        for (const line of layout.tLines) {
            ctx.fillText(line, textAlignX, curY);
            lastTitleBaseline = curY;
            curY += chosenPreset.hLH;
        }

        // 5. Meta Info Line (with extra vertical clearance below Telugu subscript vattulu)
        curY = lastTitleBaseline + Math.round(chosenPreset.hFont * 0.65) + 34;
        ctx.font = `400 27px ${fontStacks.body}`;
        const metaSuffixParts = [mandal];
        if (formattedTime) metaSuffixParts.push(formattedTime);
        const metaSuffix = `  |  ${metaSuffixParts.join('  |  ')}`;

        if (fontStacks.isRtl) {
            ctx.fillStyle = '#DC2626';
            ctx.fillText(reporterName, textAlignX, curY);
            const repW = ctx.measureText(reporterName).width;
            ctx.fillStyle = '#475569';
            ctx.fillText(metaSuffix, textAlignX - repW, curY);
        } else {
            ctx.fillStyle = '#DC2626';
            ctx.fillText(reporterName, textAlignX, curY);
            const repW = ctx.measureText(reporterName).width;
            ctx.fillStyle = '#475569';
            ctx.fillText(metaSuffix, textAlignX + repW, curY);
        }

        // 6. Soft Dotted Divider
        curY += 20;
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(padX, curY);
        ctx.lineTo(vW - padX, curY);
        ctx.stroke();
        ctx.setLineDash([]);

        // 7. Full Story Body (smooth regular weight, zero arbitrary line truncation)
        curY += 18 + chosenPreset.bFont;
        const footerY = vH - footerH;
        ctx.fillStyle = '#1F2937';
        ctx.font = `400 ${chosenPreset.bFont}px ${fontStacks.body}`;
        for (const block of layout.bBlocks) {
            for (const line of block) {
                if (curY > footerY - 18) break;
                ctx.fillText(line, textAlignX, curY);
                curY += chosenPreset.bLH;
            }
            if (curY > footerY - 18) break;
            curY += chosenPreset.pGap;
        }
        ctx.textAlign = 'left';

        // 8. Clean Light Footer Bar
        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(0, footerY, vW, footerH);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, footerY);
        ctx.lineTo(vW, footerY);
        ctx.stroke();

        const footerCtaByLang: Record<string, string> = {
            te: 'మరిన్ని తాజా స్థానిక వార్తలకు Alfa News యాప్‌ను డౌన్‌లోడ్ చేసుకోండి',
            hi: 'अधिक ताज़ा स्थानीय खबरों के लिए Alfa News ऐप डाउनलोड करें',
            en: 'Download Alfa News app for the latest local news updates',
        };
        const footerCta = footerCtaByLang[docLang] || footerCtaByLang.en;
        ctx.fillStyle = '#475569';
        ctx.font = `400 25px ${fontStacks.body}`;
        ctx.textAlign = fontStacks.isRtl ? 'right' : 'left';
        ctx.fillText(footerCta, fontStacks.isRtl ? vW - padX : padX, footerY + 46);
        ctx.fillStyle = '#E11D48';
        ctx.font = '700 24px -apple-system, BlinkMacSystemFont, DejaVu Sans, sans-serif';
        ctx.textAlign = fontStacks.isRtl ? 'left' : 'right';
        ctx.fillText('alfanews.app', fontStacks.isRtl ? padX : vW - padX, footerY + 46);
        ctx.textAlign = 'left';

        // Dynamic compression guarantee: strictly < 240 KB (WhatsApp hard threshold is 300 KB)
        const imageBuf = await encodeWhatsAppSafeJpeg(canvas, 240 * 1024);

        const hasMissingPhoto = !photo && candidateUrls.length > 0;
        // Even when photo download has temporary issue, cache the generated branded text card in CDN for 2 hours (s-maxage=7200)
        // to prevent crawler repeat storms from causing runaway Egress and function invocations.
        const cacheHeader = hasMissingPhoto
            ? 'public, max-age=1800, s-maxage=7200, stale-while-revalidate=3600'
            : 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400';

        if (!hasMissingPhoto) {
            if (newsCardImageCache.size >= NEWS_CARD_CACHE_MAX) {
                const oldestKey = newsCardImageCache.keys().next().value;
                if (oldestKey) newsCardImageCache.delete(oldestKey);
            }
            newsCardImageCache.set(cacheKey, {
                buf: imageBuf,
                cacheHeader,
                expiresAt: Date.now() + NEWS_CARD_CACHE_TTL_MS
            });
        }

        res.set({
            'Content-Type': 'image/jpeg',
            'Cache-Control': cacheHeader,
            'Content-Length': imageBuf.length.toString(),
            'Access-Control-Allow-Origin': '*'
        });
        res.status(200).send(imageBuf);
    } catch (e) {
        console.error("Error generating news card image:", e);
        res.status(500).send("Error generating image");
    }
});

let cachedWebIndexHtml: string | null = null;
let cachedWebIndexHtmlTime = 0;

function fetchBaseWebHtml(): Promise<string> {
    const now = Date.now();
    if (cachedWebIndexHtml && now - cachedWebIndexHtmlTime < 5 * 60 * 1000) {
        return Promise.resolve(cachedWebIndexHtml);
    }
    return new Promise((resolve) => {
        https.get('https://alfanews.app/index.html', (resp) => {
            let data = '';
            resp.on('data', (chunk) => data += chunk);
            resp.on('end', () => {
                if (resp.statusCode === 200 && data.includes('<div id="root">')) {
                    cachedWebIndexHtml = data;
                    cachedWebIndexHtmlTime = now;
                    resolve(data);
                } else {
                    resolve('');
                }
            });
        }).on('error', () => resolve(''));
    });
}

export const shareNews = onRequest({
    region: REGION,
    memory: "512MiB",
    maxInstances: 5,
    concurrency: 60
}, async (req, res) => {
    const rawRef = (req.query.ref as string) || (req.query.referrer as string) || (req.query.referrer_uid as string) || '';
    const cleanRef = typeof rawRef === 'string' ? rawRef.trim() : '';

    const pathSegments = req.path.split('/').filter(Boolean);
    const isAd = pathSegments.includes('ad');
    let rawId = pathSegments.pop() || '';
    if (rawId.includes('--')) {
        rawId = rawId.split('--').pop() || rawId;
    }
    const id = rawId;

    if (!id || id === 'news' || id === 'ad') {
        res.redirect("https://alfanews.app/");
        return;
    }

    try {
        const requestedCol = typeof req.query.col === 'string' ? req.query.col.trim() : null;
        let doc: admin.firestore.DocumentSnapshot | null = null;
        let resolvedCollection: string = isAd ? 'localAds' : 'news';

        if (isAd) {
            const primaryAd = await db.collection('local_ads').doc(id).get();
            doc = primaryAd.exists ? primaryAd : await db.collection('localAds').doc(id).get();
            resolvedCollection = primaryAd.exists ? 'local_ads' : 'localAds';
        } else {
            const resolved = await findNewsDocAcrossCollections(id, requestedCol);
            doc = resolved.doc;
            resolvedCollection = resolved.collectionName;
        }

        if (!doc || !doc.exists) {
            res.set('Cache-Control', 'public, max-age=300, s-maxage=3600');
            res.redirect("https://alfanews.app/");
            return;
        }

        const data = doc.data() || {};
        const docLang = String(data.language || COLLECTION_TO_DEFAULT_LANG[resolvedCollection as NewsCollectionName] || 'te').toLowerCase();
        const resolvedState = resolveStateCode(data.stateCode || data.state, data.district);
        const defaultLoc = resolvedState ? EDITIONS[resolvedState].nameNative : (docLang === 'te' ? "ఆల్ఫా న్యూస్" : "Alfa News");
        const titleRaw = getLocalizedField(data.headline, docLang) || data.title || data.businessName || "Alfa News";
        const reporterName = data.reporter?.name || data.reporterName || (docLang === 'te' ? "ఆల్ఫా న్యూస్ డెస్క్" : "Alfa News Desk");
        const location = data.location || data.district || defaultLoc;
        const colParam = !isAd && resolvedCollection !== 'news' ? `col=${encodeURIComponent(resolvedCollection)}` : '';
        
        // Always prioritize the light-mode, full-text, WhatsApp-safe branded news card (v=2 busts old dark cache)!
        const cardQueryParts: string[] = [];
        if (colParam) cardQueryParts.push(colParam);
        cardQueryParts.push('v=2');
        const directImageUrl = `https://alfanews.app/news-card/${doc.id}.jpg?${cardQueryParts.join('&')}`;

        const fullDesc = getLocalizedField(data.summary, docLang) || getLocalizedField(data.content, docLang) || data.description || "";
        const descRaw = fullDesc.length > 100 ? fullDesc.substring(0, 100) + "..." : fullDesc;
        const safeTitle = escapeHtml(titleRaw);
        const safeDesc = escapeHtml(descRaw);
        const safeImage = escapeHtml(directImageUrl);
        const queryParts: string[] = [];
        if (cleanRef) queryParts.push(`ref=${encodeURIComponent(cleanRef)}`);
        if (colParam) queryParts.push(colParam);
        const refQuery = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
        const postUrl = `https://alfanews.app/${isAd ? 'ad' : 'news'}/${doc.id}${refQuery}`;
        const intentScheme = `alfanews://${isAd ? 'ad' : 'news'}/${doc.id}${refQuery}`;

        // Build Google Play Store URL with full tracking: preserves news_id AND referral user code!
        const refParam = cleanRef ? `&ref_${encodeURIComponent(cleanRef)}&referrer_uid=${encodeURIComponent(cleanRef)}&utm_campaign=referral_${encodeURIComponent(cleanRef)}` : '';
        const referrerParam = encodeURIComponent(`news_id=${doc.id}${refParam}`);
        const playStoreUrl = `https://play.google.com/store/apps/details?id=com.alfanews.telugu&referrer=${referrerParam}`;
        const playStoreIntentUrl = `intent://details?id=com.alfanews.telugu&referrer=${referrerParam}#Intent;scheme=market;package=com.android.vending;end`;

        const userAgent = (req.headers['user-agent'] as string) || '';
        const isSearchEngine = /Googlebot|Google-InspectionTool|Mediapartners-Google|AdsBot-Google|Feedfetcher-Google|Chrome-Lighthouse|bingbot|DuckDuckBot|Baiduspider|YandexBot|Applebot|Bytespider|PetalBot|AhrefsBot|SemrushBot|DotBot|MJ12bot|CCBot|GPTBot|ChatGPT-User|ClaudeBot|anthropic-ai|PerplexityBot|TurnitinBot|DataForSeoBot|bot|crawler|spider|slurp|headless|phantom|puppeteer/i.test(userAgent);
        const isSocialBot = /facebookexternalhit|WhatsApp|Twitterbot|TelegramBot|LinkedInBot|Discordbot|Slackbot|SkypeUriPreview/i.test(userAgent);
        const isCrawler = isSearchEngine || isSocialBot;

        // Note: We do NOT force redirect mobile users to Play Store anymore.
        // Instead, users without the app land directly on the web page to read the news article.
        // Once reading, an attractive in-page prompt and CTA buttons allow them to open the native Play Store app via Android Intent!

        let publishedIso = new Date().toISOString();
        if (data.timestamp) {
            const ms = data.timestamp.toMillis ? data.timestamp.toMillis() : (typeof data.timestamp === 'number' ? data.timestamp : Date.now());
            publishedIso = new Date(ms).toISOString();
        }
        const category = data.category || (Array.isArray(data.categories) ? data.categories[0] : 'వార్తలు') || 'వార్తలు';

        const isTeluguDoc = docLang === 'te';
        const isUrduDoc = docLang === 'ur';
        const ssrCopyByLang: Record<string, {
            brand: string; home: string; reporter: string; location: string; desk: string;
            ctaTitle: string; ctaSub: string; ctaBtn: string; readWeb: string; openApp: string; playStore: string; footer: string;
        }> = {
            te: {
                brand: 'Alfa News Telugu', home: 'హోమ్', reporter: 'రిపోర్టర్', location: 'స్థలం', desk: 'ఆల్ఫా న్యూస్ డెస్క్',
                ctaTitle: 'మరిన్ని మీ ప్రాంత స్థానిక వార్తల కోసం', ctaSub: 'మన Alfa News యాప్‌ను ఇప్పుడే డౌన్‌లోడ్ చేసుకోండి!',
                ctaBtn: '📲 ప్లే స్టోర్ నుండి యాప్ డౌన్‌లోడ్ చేసుకోండి', readWeb: '🌐 వెబ్‌లో చదవండి (Read on Web)',
                openApp: '📲 యాప్‌లో తెరవండి (Open in App)', playStore: '📲 Google Play Store డౌన్‌లోడ్', footer: 'Alfa News - వేగవంతమైన తెలుగు వార్తలు'
            },
            hi: {
                brand: 'Alfa News Hindi', home: 'होम', reporter: 'रिपोर्टर', location: 'स्थान', desk: 'अल्फा न्यूज़ डेस्क',
                ctaTitle: 'अपने क्षेत्र की ताज़ा स्थानीय खबरों के लिए', ctaSub: 'अभी Alfa News ऐप डाउनलोड करें!',
                ctaBtn: '📲 Google Play से ऐप डाउनलोड करें', readWeb: '🌐 वेब पर पढ़ें (Read on Web)',
                openApp: '📲 ऐप में खोलें (Open in App)', playStore: '📲 Google Play Store डाउनलोड', footer: 'Alfa News - तेज़ और सटीक स्थानीय समाचार'
            },
            en: {
                brand: 'Alfa News', home: 'Home', reporter: 'Reporter', location: 'Location', desk: 'Alfa News Desk',
                ctaTitle: 'Get instant hyper-local news from your district', ctaSub: 'Download the Alfa News app now!',
                ctaBtn: '📲 Download from Google Play', readWeb: '🌐 Read on Web',
                openApp: '📲 Open in App', playStore: '📲 Download on Google Play', footer: 'Alfa News - Pan-India Hyper-Local News'
            }
        };
        const ssrCopy = ssrCopyByLang[docLang] || ssrCopyByLang.en;
        const safeBrand = escapeHtml(ssrCopy.brand);
        const dirAttr = isUrduDoc ? 'rtl' : 'ltr';

        // For Search Engines (Googlebot, Bing) and Desktop Users:
        // Serve the full web app with injected SEO meta tags, NewsArticle JSON-LD, and pre-rendered semantic HTML
        if (isSearchEngine || !isCrawler) {
            const baseHtml = await fetchBaseWebHtml();
            if (baseHtml) {
                let hydratedHtml = baseHtml;
                hydratedHtml = hydratedHtml.replace(/<html[^>]*>/i, `<html lang="${escapeHtml(docLang)}" dir="${dirAttr}">`);
                hydratedHtml = hydratedHtml.replace(/<title>.*?<\/title>/i, `<title>${safeTitle} | ${safeBrand}</title>`);
                hydratedHtml = hydratedHtml.replace(/<meta name="description" content=".*?"\s*\/?>/i, `<meta name="description" content="${safeDesc}">`);
                hydratedHtml = hydratedHtml.replace(/<meta property="og:title" content=".*?"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}">`);
                hydratedHtml = hydratedHtml.replace(/<meta property="og:description" content=".*?"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}">`);
                hydratedHtml = hydratedHtml.replace(/<meta property="og:image" content=".*?"\s*\/?>/i, `<meta property="og:image" content="${safeImage}">`);
                hydratedHtml = hydratedHtml.replace(/<meta property="og:url" content=".*?"\s*\/?>/i, `<meta property="og:url" content="${postUrl}">`);
                hydratedHtml = hydratedHtml.replace(/<link rel="canonical" href=".*?"\s*\/?>/i, `<link rel="canonical" href="${postUrl}">`);

                const isDeepAnalysis = data.articleFormat === 'deep_analysis' && data.analysis;
                const analysisObj = isDeepAnalysis ? data.analysis : null;
                const primaryWordCount = isDeepAnalysis
                    ? Number(analysisObj?.native?.wordCount || data.wordCount || 0)
                    : 0;

                const schemaJson = JSON.stringify({
                    '@context': 'https://schema.org',
                    '@type': 'NewsArticle',
                    mainEntityOfPage: {
                        '@type': 'WebPage',
                        '@id': postUrl,
                    },
                    headline: titleRaw,
                    image: [safeImage],
                    datePublished: publishedIso,
                    dateModified: publishedIso,
                    author: {
                        '@type': 'Organization',
                        name: reporterName || ssrCopy.desk
                    },
                    publisher: {
                        '@type': 'NewsMediaOrganization',
                        name: ssrCopy.brand,
                        url: 'https://alfanews.app',
                        logo: {
                            '@type': 'ImageObject',
                            url: 'https://alfanews.app/app_icon.png',
                            width: 512,
                            height: 512
                        }
                    },
                    description: descRaw,
                    articleSection: category,
                    inLanguage: `${docLang}-IN`,
                    isAccessibleForFree: true,
                    ...(primaryWordCount > 0 ? { wordCount: primaryWordCount } : {})
                });
                hydratedHtml = hydratedHtml.replace('</head>', `<script type="application/ld+json">${schemaJson}</script></head>`);

                // Pre-render semantic article content inside <div id="root">
                // Search engines (Googlebot, Bing, Mediapartners-Google, AdsBot-Google) index the full article text immediately without waiting for JS execution!
                let bodyParagraphsHtml = '';
                if (isDeepAnalysis && analysisObj) {
                    const renderLangBlock = (langBlock: any, headingLabel: string, langAttr: string) => {
                        if (!langBlock || !Array.isArray(langBlock.sections)) return '';
                        const takeawaysHtml = Array.isArray(langBlock.keyTakeaways) && langBlock.keyTakeaways.length > 0
                            ? `<section style="background:#f8fafc;border:1px solid #e2e8f0;padding:16px 20px;margin:20px 0;">
  <h2 style="font-size:18px;margin:0 0 10px 0;color:#0f172a;">Key Takeaways</h2>
  <ul style="margin:0;padding-left:20px;line-height:1.7;">${langBlock.keyTakeaways.map((kt: string) => `<li>${escapeHtml(String(kt))}</li>`).join('')}</ul>
</section>`
                            : '';
                        const sectionsHtml = langBlock.sections.map((sec: any) => {
                            const paras = Array.isArray(sec.paragraphs)
                                ? sec.paragraphs.map((p: string) => `<p style="margin-bottom:16px;font-size:18px;line-height:1.85;">${escapeHtml(String(p))}</p>`).join('\n')
                                : '';
                            const sub = Array.isArray(sec.subpoints) && sec.subpoints.length > 0
                                ? `<ul style="margin:0 0 18px 0;padding-left:20px;line-height:1.75;">${sec.subpoints.map((pt: string) => `<li>${escapeHtml(String(pt))}</li>`).join('')}</ul>`
                                : '';
                            return `<section style="margin-top:26px;"><h2 style="font-size:22px;line-height:1.35;color:#0f172a;margin:0 0 12px 0;border-bottom:1px solid #e2e8f0;padding-bottom:6px;">${escapeHtml(String(sec.heading || ''))}</h2>${paras}${sub}</section>`;
                        }).join('\n');
                        const dpHtml = Array.isArray(langBlock.dataPoints) && langBlock.dataPoints.length > 0
                            ? `<section style="margin:26px 0;"><h2 style="font-size:20px;color:#0f172a;margin:0 0 10px 0;">Key Data Points</h2><table style="width:100%;border-collapse:collapse;font-size:15px;"><tbody>${langBlock.dataPoints.map((dp: any) => `<tr style="border-bottom:1px solid #e2e8f0;"><td style="padding:10px 8px;font-weight:600;color:#0f172a;">${escapeHtml(String(dp.label || ''))}</td><td style="padding:10px 8px;font-weight:700;color:#991b1b;">${escapeHtml(String(dp.value || ''))}</td><td style="padding:10px 8px;color:#475569;">${escapeHtml(String(dp.context || ''))}</td></tr>`).join('')}</tbody></table></section>`
                            : '';
                        const verdictHtml = langBlock.editorialVerdict
                            ? `<section style="margin:26px 0;padding:18px 20px;background:#fef2f2;border:1px solid #fecaca;"><h2 style="font-size:18px;color:#7f1d1d;margin:0 0 8px 0;">Editorial Verdict</h2><p style="margin:0;font-size:17px;line-height:1.75;color:#1e293b;">${escapeHtml(String(langBlock.editorialVerdict))}</p></section>`
                            : '';
                        return `<div lang="${escapeHtml(langAttr)}" style="margin-bottom:36px;">
  ${headingLabel ? `<h2 style="font-size:24px;color:#0f172a;margin:24px 0 8px 0;">${escapeHtml(headingLabel)}</h2>` : ''}
  ${langBlock.deck ? `<p style="font-size:19px;line-height:1.7;color:#334155;font-weight:500;margin-bottom:16px;">${escapeHtml(String(langBlock.deck))}</p>` : ''}
  ${takeawaysHtml}
  ${sectionsHtml}
  ${dpHtml}
  ${verdictHtml}
</div>`;
                    };

                    const nativeBlockHtml = renderLangBlock(analysisObj.native, '', docLang);
                    const hasSeparateEnglish = analysisObj.primaryLanguage && analysisObj.primaryLanguage !== 'en' && analysisObj.english;
                    const englishBlockHtml = hasSeparateEnglish
                        ? `<hr style="margin:36px 0;border:none;border-top:2px solid #e2e8f0;" />${renderLangBlock(analysisObj.english, String(analysisObj.english.headline || 'English Edition'), 'en')}`
                        : '';
                    const safeSourcesList = Array.isArray(analysisObj.sources)
                        ? analysisObj.sources.filter((s: any) => isSafeExternalHttpUrl(s?.url))
                        : [];
                    const sourcesHtml = safeSourcesList.length > 0
                        ? `<section style="margin-top:28px;border-top:1px solid #e2e8f0;padding-top:16px;"><h2 style="font-size:17px;color:#0f172a;margin:0 0 10px 0;">Sources Reviewed</h2><ul style="margin:0;padding-left:20px;line-height:1.7;">${safeSourcesList.map((s: any) => `<li><a href="${escapeHtml(String(s.url))}" rel="noopener noreferrer" style="color:#b91c1c;">${escapeHtml(String(s.name || s.domain || s.url))}</a></li>`).join('')}</ul></section>`
                        : '';
                    bodyParagraphsHtml = `${nativeBlockHtml}${englishBlockHtml}${sourcesHtml}`;
                } else {
                    const bodyParagraphs = fullDesc.split(/\r?\n\r?\n|\n/).map((p: string) => p.trim()).filter(Boolean);
                    bodyParagraphsHtml = bodyParagraphs.length > 0
                        ? bodyParagraphs.map((p: string) => `<p style="margin-bottom: 16px; font-size: 18px; line-height: 1.8;">${escapeHtml(p)}</p>`).join('\n')
                        : `<p style="margin-bottom: 16px; font-size: 18px; line-height: 1.8;">${safeDesc}</p>`;
                }

                const preRenderedArticle = `<div id="root"><article dir="${dirAttr}" style="max-width: 800px; margin: 0 auto; padding: 24px 16px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b;">
    <nav style="font-size: 14px; margin-bottom: 16px; color: #64748b;">
      <a href="https://alfanews.app/" style="color: #dc2626; text-decoration: none; font-weight: 600;">${escapeHtml(ssrCopy.home)}</a> &gt; 
      <a href="https://alfanews.app/category/${encodeURIComponent(category)}" style="color: #dc2626; text-decoration: none; font-weight: 600;">${escapeHtml(category)}</a>
    </nav>
    <h1 style="font-size: 28px; line-height: 1.35; margin-bottom: 14px; color: #0f172a; font-weight: 700;">${safeTitle}</h1>
    <div style="font-size: 14px; color: #64748b; margin-bottom: 20px; border-bottom: 1px solid #e2e8f0; padding-bottom: 12px; display: flex; flex-wrap: wrap; gap: 12px;">
      <span>${escapeHtml(ssrCopy.reporter)}: <strong>${escapeHtml(reporterName)}</strong></span>
      <span>${escapeHtml(ssrCopy.location)}: <strong>${escapeHtml(location)}</strong></span>
      <time datetime="${publishedIso}">${publishedIso.split('T')[0]}</time>
      ${primaryWordCount > 0 ? `<span>${primaryWordCount} words</span>` : ''}
    </div>
    <div style="font-size: 18px; color: #334155;">
      ${bodyParagraphsHtml}
    </div>
    <div style="margin-top: 28px; padding: 20px; background: linear-gradient(135deg, #fff1f2, #ffe4e6); border: 1px solid #fecdd3; border-radius: 16px; text-align: center;">
      <h3 style="font-size: 18px; color: #9f1239; margin-bottom: 8px; font-weight: 700;">${escapeHtml(ssrCopy.ctaTitle)}</h3>
      <p style="font-size: 14px; color: #64748b; margin-bottom: 16px;">${escapeHtml(ssrCopy.ctaSub)}</p>
      <a href="${playStoreIntentUrl}" style="display: inline-block; background: #dc2626; color: white; padding: 12px 24px; border-radius: 12px; font-size: 15px; font-weight: 700; text-decoration: none; box-shadow: 0 4px 10px rgba(220, 38, 38, 0.3);">${escapeHtml(ssrCopy.ctaBtn)}</a>
    </div>
</article></div>`;

                hydratedHtml = hydratedHtml.replace('<div id="root"></div>', preRenderedArticle);

                if (isSearchEngine) {
                    // Search engines (Googlebot, Bingbot, Mediapartners-Google, AdsBot-Google) need semantic HTML,
                    // JSON-LD structured data, and the Google AdSense verification script.
                    // Strip client-side module/app scripts so headless crawlers do not execute React hydration and blast Firestore reads.
                    hydratedHtml = hydratedHtml.replace(/<script\b(?![^>]*(?:application\/ld\+json|pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js))[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
                }

                res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400');
                res.status(200).send(hydratedHtml);
                return;
            }
        }

        // For Social Media Crawlers (WhatsApp, Facebook, Telegram) or Fallback:
        const html = `<!DOCTYPE html>
<html lang="${escapeHtml(docLang)}" dir="${dirAttr}" prefix="og: http://ogp.me/ns#">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
    <title>${safeTitle} - ${safeBrand}</title>

    <meta property="og:site_name" content="${isTeluguDoc ? 'Alfa News Telugu' : 'Alfa News'}">
    <meta property="og:title" content="${safeTitle}">
    <meta property="og:description" content="${safeDesc}">
    <meta property="og:type" content="article">
    <meta property="og:url" content="${postUrl}">
    <meta property="og:image" content="${safeImage}">
    <meta property="og:image:secure_url" content="${safeImage}">
    <meta property="og:image:type" content="image/jpeg">
    <meta property="og:image:width" content="900">
    <meta property="og:image:height" content="1400">

    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${safeTitle}">
    <meta name="twitter:description" content="${safeDesc}">
    <meta name="twitter:image" content="${safeImage}">

    <meta name="google-play-app" content="app-id=com.alfanews.telugu">
    <meta property="al:android:url" content="${intentScheme}">
    <meta property="al:android:package" content="com.alfanews.telugu">
    <meta property="al:android:app_name" content="Alfa News">
    <meta property="al:web:url" content="${postUrl}">
    <link rel="canonical" href="${postUrl}">

    <style>
        * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; }
        body { background: #0f172a; color: #f8fafc; display: flex; justify-content: center; align-items: center; min-height: 100vh; padding: 16px; }
        .card { background: #1e293b; border-radius: 16px; max-width: 480px; width: 100%; overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.5); border: 1px solid #334155; }
        .media-container { width: 100%; height: 320px; background: #000; overflow: hidden; position: relative; }
        .media-container img { width: 100%; height: 100%; object-fit: cover; cursor: pointer; }
        .badge { position: absolute; top: 12px; left: 12px; background: #ef4444; color: white; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; box-shadow: 0 2px 8px rgba(0,0,0,0.4); }
        .content { padding: 20px; }
        h1 { font-size: 18px; line-height: 1.4; color: #ffffff; margin-bottom: 12px; font-weight: 700; }
        p { font-size: 14px; line-height: 1.6; color: #94a3b8; margin-bottom: 20px; }
        .btn-primary { display: block; width: 100%; background: linear-gradient(135deg, #ef4444, #dc2626); color: white; text-align: center; padding: 14px; border-radius: 12px; font-size: 16px; font-weight: 700; text-decoration: none; box-shadow: 0 4px 12px rgba(239, 68, 68, 0.4); margin-bottom: 10px; transition: transform 0.1s ease; }
        .btn-primary:active { transform: scale(0.98); }
        .btn-secondary { display: block; width: 100%; background: #334155; color: #cbd5e1; text-align: center; padding: 12px; border-radius: 12px; font-size: 14px; font-weight: 600; text-decoration: none; margin-bottom: 8px; }
        .footer-note { text-align: center; font-size: 12px; color: #64748b; margin-top: 16px; }
    </style>
</head>
<body>
    <div class="card">
        <div class="media-container">
            <a href="${postUrl}" style="display:block;width:100%;height:100%;text-decoration:none;">
                <img src="${safeImage}" alt="${safeTitle}">
                <div class="badge">Alfa News</div>
            </a>
        </div>
        <div class="content">
            <h1>${safeTitle}</h1>
            <p>${safeDesc}</p>
            <a href="${postUrl}" class="btn-primary">${escapeHtml(ssrCopy.readWeb)}</a>
            <a id="openAppBtn" href="${intentScheme}" class="btn-secondary">${escapeHtml(ssrCopy.openApp)}</a>
            <a href="${playStoreIntentUrl}" class="btn-secondary">${escapeHtml(ssrCopy.playStore)}</a>
            <div class="footer-note">${escapeHtml(ssrCopy.footer)}</div>
        </div>
    </div>
</body>
</html>`;

        res.set('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=1800');
        res.status(200).send(html);
    } catch (e) {
        console.error("Error in shareNews SSR:", e);
        res.redirect("https://alfanews.app/");
    }
});

// Dynamic SEO & Google News Sitemap Generator for Search Engines (Google, Bing)
// Cost-optimized, loop-free, and partitioned to handle 100,000+ news articles cleanly.
export const serveSitemap = onRequest({
    region: REGION,
    memory: "512MiB",
    maxInstances: 2,
    concurrency: 40
}, async (req, res) => {
    try {
        const baseUrl = "https://alfanews.app";
        const path = (req.path || "").toLowerCase();

        // 10 Deterministic non-overlapping character ranges covering 100% of auto-generated Firestore document IDs [0-9, A-Z, a-z]
        const CHUNK_RANGES = [
            { id: 1, start: '0', end: '4\uffff' },
            { id: 2, start: '5', end: '9\uffff' },
            { id: 3, start: 'A', end: 'F\uffff' },
            { id: 4, start: 'G', end: 'M\uffff' },
            { id: 5, start: 'N', end: 'S\uffff' },
            { id: 6, start: 'T', end: 'Z\uffff' },
            { id: 7, start: 'a', end: 'f\uffff' },
            { id: 8, start: 'g', end: 'm\uffff' },
            { id: 9, start: 'n', end: 's\uffff' },
            { id: 10, start: 't', end: 'z\uffff' }
        ];

        // -------------------------------------------------------------
        // Case 1: Google News Sitemap (/news-sitemap.xml)
        // Only returns breaking/fresh news from the last 48 hours (<news:news> schema).
        // Minimal Firestore reads (capped at 200 docs), cached 1 hour on CDN.
        // -------------------------------------------------------------
        if (path.includes('news-sitemap')) {
            const twoDaysAgo = Date.now() - (48 * 60 * 60 * 1000);
            const collectionLimits: Array<{ col: NewsCollectionName; limit: number; defaultLang: string }> =
                ALL_NEWS_COLLECTIONS.map((col) => ({
                    col,
                    limit: col === 'news' ? 100 : 10,
                    defaultLang: COLLECTION_TO_DEFAULT_LANG[col] || 'en'
                }));

            const snapshots = await Promise.all(
                collectionLimits.map(async (cfg) => {
                    try {
                        const snap = await db.collection(cfg.col)
                            .where("approved", "==", true)
                            .orderBy("timestamp", "desc")
                            .limit(cfg.limit)
                            .select("timestamp", "headline", "title", "language")
                            .get();
                        return { cfg, docs: snap.docs };
                    } catch {
                        return { cfg, docs: [] as admin.firestore.QueryDocumentSnapshot[] };
                    }
                })
            );

            let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n';
            for (const { cfg, docs } of snapshots) {
                for (const d of docs) {
                    const data = d.data();
                    let timestampMs = Date.now();
                    if (data.timestamp) {
                        timestampMs = data.timestamp.toMillis ? data.timestamp.toMillis() : (typeof data.timestamp === 'number' ? data.timestamp : Date.now());
                    }
                    if (timestampMs < twoDaysAgo) continue;

                    const dateStr = new Date(timestampMs).toISOString();
                    const lang = String(data.language || cfg.defaultLang).toLowerCase();
                    const titleRaw = getLocalizedField(data.headline, lang) || data.title || "Alfa News";
                    const safeTitleXml = escapeHtml(titleRaw);
                    const locUrl = cfg.col === 'news' ? `${baseUrl}/news/${d.id}` : `${baseUrl}/news/${d.id}?col=${cfg.col}`;
                    const pubName = lang === 'te' ? 'Alfa News Telugu' : 'Alfa News';

                    xml += `  <url>\n    <loc>${locUrl}</loc>\n    <news:news>\n      <news:publication>\n        <news:name>${pubName}</news:name>\n        <news:language>${lang}</news:language>\n      </news:publication>\n      <news:publication_date>${dateStr}</news:publication_date>\n      <news:title>${safeTitleXml}</news:title>\n    </news:news>\n  </url>\n`;
                }
            }
            xml += '</urlset>';

            res.set("Content-Type", "application/xml; charset=utf-8");
            res.set("Cache-Control", "public, max-age=1800, s-maxage=3600");
            res.status(200).send(xml);
            return;
        }

        // -------------------------------------------------------------
        // Case 2: Static & Category Pages (/sitemaps/pages.xml)
        // All categories & static site routes. ZERO Firestore reads!
        // -------------------------------------------------------------
        if (path.includes('pages')) {
            const staticRoutes = [
                { path: "", changefreq: "always", priority: "1.0" },
                { path: "category/andhra-pradesh", changefreq: "hourly", priority: "0.9" },
                { path: "category/telangana", changefreq: "hourly", priority: "0.9" },
                { path: "category/districts", changefreq: "hourly", priority: "0.9" },
                { path: "category/politics", changefreq: "hourly", priority: "0.8" },
                { path: "category/cinema", changefreq: "hourly", priority: "0.8" },
                { path: "category/sports", changefreq: "hourly", priority: "0.8" },
                { path: "category/crime", changefreq: "hourly", priority: "0.7" },
                { path: "category/business", changefreq: "hourly", priority: "0.7" },
                { path: "category/national", changefreq: "hourly", priority: "0.7" },
                { path: "category/international", changefreq: "hourly", priority: "0.7" },
                { path: "category/special", changefreq: "hourly", priority: "0.7" },
                { path: "classifieds", changefreq: "daily", priority: "0.7" },
                { path: "about", changefreq: "monthly", priority: "0.5" },
                { path: "contact", changefreq: "monthly", priority: "0.5" },
                { path: "privacy-policy", changefreq: "monthly", priority: "0.4" },
                { path: "terms", changefreq: "monthly", priority: "0.4" },
                { path: "content-policy", changefreq: "monthly", priority: "0.4" },
                { path: "disclaimer", changefreq: "monthly", priority: "0.4" },
                { path: "ad-policy", changefreq: "monthly", priority: "0.4" },
                { path: "data-collection", changefreq: "monthly", priority: "0.4" }
            ];

            let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
            for (const route of staticRoutes) {
                const loc = route.path ? `${baseUrl}/${route.path}` : baseUrl;
                xml += `  <url>\n    <loc>${loc}</loc>\n    <changefreq>${route.changefreq}</changefreq>\n    <priority>${route.priority}</priority>\n  </url>\n`;
            }
            xml += '</urlset>';

            res.set("Content-Type", "application/xml; charset=utf-8");
            res.set("Cache-Control", "public, max-age=86400, s-maxage=604800");
            res.status(200).send(xml);
            return;
        }

        // -------------------------------------------------------------
        // Case 3: Archive News Chunks (/sitemaps/news-1.xml .. news-10.xml)
        // Permanently disabled live Firestore scans (saving millions of reads).
        // Returns an empty urlset cached on Cloud CDN for 7 days so crawlers cost 0 Firestore reads.
        // -------------------------------------------------------------
        const chunkMatch = path.match(/news-(\d+)\.xml/);
        if (chunkMatch) {
            const emptyXml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n</urlset>';
            res.set("Content-Type", "application/xml; charset=utf-8");
            res.set("Cache-Control", "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400");
            res.status(200).send(emptyXml);
            return;
        }

        // -------------------------------------------------------------
        // Case 4: Default / Master Sitemap Index (/sitemap.xml)
        // Returns the clean master index linking only to fresh breaking news (last 48h) and active category pages.
        // Drops legacy 100,000 archive chunks to permanently stop crawlers from making millions of dead document queries.
        // -------------------------------------------------------------
        let xml = '<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
        xml += `  <sitemap>\n    <loc>${baseUrl}/news-sitemap.xml</loc>\n    <lastmod>${new Date().toISOString()}</lastmod>\n  </sitemap>\n`;
        xml += `  <sitemap>\n    <loc>${baseUrl}/sitemaps/pages.xml</loc>\n  </sitemap>\n`;
        xml += '</sitemapindex>';

        res.set("Content-Type", "application/xml; charset=utf-8");
        res.set("Cache-Control", "public, max-age=86400, s-maxage=86400");
        res.status(200).send(xml);
        return;
    } catch (e) {
        console.error("Error generating sitemap:", e);
        res.set("Content-Type", "application/xml; charset=utf-8");
        res.status(500).send('<?xml version="1.0" encoding="UTF-8"?><error>Error generating sitemap</error>');
    }
});

export const youtubeAuthStart = onRequest({ secrets: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"] }, async (req, res) => {
    const authHeader = String(req.headers?.authorization || '');
    const tokenFromHeader = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || '';
    const tokenFromQuery = typeof req.query.idToken === 'string' ? req.query.idToken.trim() : '';
    const idToken = tokenFromHeader || tokenFromQuery;
    if (!idToken) {
        res.status(401).send("Unauthorized: Admin authentication required to start YouTube OAuth.");
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(idToken);
        const isAdmin = await isCallerAdminOrEditor({ uid: decoded.uid, token: decoded });
        if (!isAdmin) {
            res.status(403).send("Forbidden: Admin privileges required.");
            return;
        }
    } catch {
        res.status(401).send("Unauthorized: Invalid or expired Admin token.");
        return;
    }

    const crypto = require('crypto');
    const oauthState = crypto.randomBytes(24).toString('hex');
    await db.collection('settings').doc('youtube_oauth_state').set({
        state: oauthState,
        expiresAt: Date.now() + 10 * 60 * 1000,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    const { google } = require('googleapis');
    const youtubeAuth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET, `https://${REGION}-alfa-news-31bf7.cloudfunctions.net/youtubeAuthCallback`);
    res.redirect(youtubeAuth.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        state: oauthState,
        scope: [
            'https://www.googleapis.com/auth/youtube',
            'https://www.googleapis.com/auth/youtube.upload'
        ]
    }));
});

export { backfillYouTubePlaylistsHttp } from './youtube_playlists';

export const youtubeAuthCallback = onRequest({ secrets: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"] }, async (req, res) => {
    const { code, state } = req.query;
    if (!code || typeof code !== 'string' || !state || typeof state !== 'string') {
        res.status(400).send("Authorization code or state missing.");
        return;
    }
    const stateRef = db.collection('settings').doc('youtube_oauth_state');
    const stateDoc = await stateRef.get();
    const stateData = stateDoc.data();
    if (!stateDoc.exists || !stateData || stateData.state !== state || Date.now() > Number(stateData.expiresAt || 0)) {
        res.status(403).send("Invalid or expired OAuth state.");
        return;
    }
    await stateRef.delete().catch(() => {});

    const { google } = require('googleapis');
    const youtubeAuth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET, `https://${REGION}-alfa-news-31bf7.cloudfunctions.net/youtubeAuthCallback`);
    try {
        const { tokens } = await youtubeAuth.getToken(code);
        if (tokens.refresh_token) {
            await db.collection('settings').doc('youtube').set({ refreshToken: tokens.refresh_token, updatedAt: admin.firestore.FieldValue.serverTimestamp() }, { merge: true });
            res.status(200).send("<h1>Success! ✅</h1><p>Refresh Token Saved.</p>");
        } else {
            res.status(400).send("No refresh token received.");
        }
    } catch (e: any) {
        res.status(500).send(`Error: ${escapeHtml(e.message || 'OAuth exchange failed')}`);
    }
});
