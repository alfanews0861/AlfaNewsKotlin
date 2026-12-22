import * as admin from 'firebase-admin';
import { onSchedule } from "firebase-functions/v2/scheduler";
import { logger } from "firebase-functions/v2";
import { getTopicName, slugify, isTopTeluguLeaderStatement } from './utils';
import {
    ALL_STATE_CODES,
    COLLECTION_TO_DEFAULT_LANG,
    EDITIONS,
    EXPANSION_NEWS_COLLECTIONS,
    NewsCollectionName,
    StateCode,
    resolveExpansionDistrict,
    resolvePostEditionState,
    resolveStateCode,
    getCollectionForEdition,
    getEditionTopic,
    getLocalizedField,
    loadMultiStateConfig
} from './editions';

// ==========================================
// DESIGN PHILOSOPHY
// ==========================================
// 1. isBreaking, notificationWorthy → AI news_handler.ts లో process చేసేటప్పుడే set అవుతాయి
//    notification time లో ఏ content-based logic అవసరం లేదు
//
// 2. Notification ranking → notificationWorthy=true వార్తలలో
//    highest longViews వున్నది select చేయాలి — media bonus వద్దు
//
// 3. Breaking trigger → isBreaking=true లేదా tone=BREAKING/URGENT అయినప్పుడు వెంటనే push
// ==========================================

const DISTRICTS = [
    // తెలంగాణ (33 జిల్లాలు)
    "ఆదిలాబాద్", "భద్రాద్రి కొత్తగూడెం", "హన్మకొండ", "హైదరాబాద్", "జగిత్యాల", "జనగాం", "జయశంకర్ భూపాలపల్లి",
    "జోగులాంబ గద్వాల", "కామారెడ్డి", "కరీంనగర్", "ఖమ్మం", "కుమ్రం భీమ్ ఆసిఫాబాద్", "మహబూబాబాద్", "మహబూబ్ నగర్",
    "మంచిర్యాల", "మెదక్", "మేడ్చల్ మల్కాజిగిరి", "ములుగు", "నాగర్ కర్నూల్", "నల్గొండ", "నారాయణపేట", "నిర్మల్",
    "నిజామాబాద్", "పెద్దపల్లి", "రాజన్న సిరిసిల్ల", "రంగారెడ్డి", "సంగారెడ్డి", "సిద్దిపేట", "సూర్యాపేట",
    "వికారాబాద్", "వనపర్తి", "వరంగల్", "యాదాద్రి భువనగిరి",
    // ఆంధ్రప్రదేశ్ (29 జిల్లాలు)
    "అల్లూరి సీతారామరాజు", "అనకాపల్లి", "అనంతపురం", "అన్నమయ్య", "బాపట్ల", "చిత్తూరు", "కోనసీమ",
    "తూర్పు గోదావరి", "ఏలూరు", "గుంటూరు", "కాకినాడ", "కృష్ణా", "కర్నూలు", "నంద్యాల", "ఎన్టీఆర్",
    "పల్నాడు", "పార్వతీపురం మన్యం", "ప్రకాశం", "మార్కాపురం", "పోలవరం", "మదనపల్లె", "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు", "శ్రీ సత్యసాయి",
    "శ్రీకాకుళం", "తిరుపతి", "విశాఖపట్నం", "విజయనగరం", "పశ్చిమ గోదావరి", "వైఎస్ఆర్ కడప"
];

const CATEGORY_TOPICS: Record<string, string> = {
    "రాజకీయం":    "cat_politics",
    "వినోదం":     "cat_cinema",
    "క్రైమ్":     "cat_crime",
    "క్రీడలు":    "cat_sports",
    "వ్యాపారం":   "cat_business",
    "టెక్నాలజీ": "cat_technology",
    "ఆరోగ్యం":   "cat_health",
    "విద్య":      "cat_education",
    "భక్తి":      "cat_spiritual",
    "వ్యవసాయం":  "cat_agriculture",
    "జాతీయం":    "cat_national",
    "ప్రపంచం":   "cat_international",
    "జీవనశైలి":  "cat_lifestyle",
};

// ==========================================
// CANONICAL DISTRICT NORMALIZER
// Maps various town/city names, aliases, and alternative spellings to official district names in DISTRICTS.
// Ensures local breaking news and scheduled pushes match exact topics and never leak to all_users.
// ==========================================
export function getCanonicalDistrict(raw: string | null | undefined): string | null {
    if (!raw || typeof raw !== 'string') return null;
    const clean = raw.trim();
    if (!clean) return null;

    if (DISTRICTS.includes(clean)) return clean;

    const aliasMap: Record<string, string> = {
        // AP Aliases
        "విజయవాడ": "ఎన్టీఆర్",
        "NTR": "ఎన్టీఆర్",
        "Vijayawada": "ఎన్టీఆర్",
        "రాజమండ్రి": "తూర్పు గోదావరి",
        "రాజమహేంద్రవరం": "తూర్పు గోదావరి",
        "East Godavari": "తూర్పు గోదావరి",
        "తూర్పుగోదావరి": "తూర్పు గోదావరి",
        "పశ్చిమగోదావరి": "పశ్చిమ గోదావరి",
        "West Godavari": "పశ్చిమ గోదావరి",
        "భీమవరం": "పశ్చిమ గోదావరి",
        "అమలాపురం": "కోనసీమ",
        "డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ": "కోనసీమ",
        "Konaseema": "కోనసీమ",
        "నెల్లూరు": "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు",
        "Nellore": "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు",
        "SPSR Nellore": "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు",
        "కడప": "వైఎస్ఆర్ కడప",
        "వైఎస్సార్ కడప": "వైఎస్ఆర్ కడప",
        "Kadapa": "వైఎస్ఆర్ కడప",
        "YSR Kadapa": "వైఎస్ఆర్ కడప",
        "రాయచోటి": "అన్నమయ్య",
        "Annamayya": "అన్నమయ్య",
        "పుట్టపర్తి": "శ్రీ సత్యసాయి",
        "సత్యసాయి": "శ్రీ సత్యసాయి",
        "Sri Sathya Sai": "శ్రీ సత్యసాయి",
        "ఒంగోలు": "ప్రకాశం",
        "Prakasam": "ప్రకాశం",
        "నరసరావుపేట": "పల్నాడు",
        "Palnadu": "పల్నాడు",
        "మన్యం": "పార్వతీపురం మన్యం",
        "పార్వతీపురం": "పార్వతీపురం మన్యం",
        "పాడేరు": "అల్లూరి సీతారామరాజు",
        "అల్లూరి": "అల్లూరి సీతారామరాజు",
        "మచిలీపట్నం": "కృష్ణా",
        "Krishna": "కృష్ణా",
        "తిరుమల": "తిరుపతి",
        "Tirupati": "తిరుపతి",
        "విశాఖ": "విశాఖపట్నం",
        "వైజాగ్": "విశాఖపట్నం",
        "Visakhapatnam": "విశాఖపట్నం",

        // TS Aliases
        "సైబరాబాద్": "హైదరాబాద్",
        "సికింద్రాబాద్": "హైదరాబాద్",
        "Hyderabad": "హైదరాబాద్",
        "కొత్తగూడెం": "భద్రాద్రి కొత్తగూడెం",
        "Kothagudem": "భద్రాద్రి కొత్తగూడెం",
        "భూపాలపల్లి": "జయశంకర్ భూపాలపల్లి",
        "గద్వాల": "జోగులాంబ గద్వాల",
        "Gadwal": "జోగులాంబ గద్వాల",
        "ఆసిఫాబాద్": "కుమ్రం భీమ్ ఆసిఫాబాద్",
        "Asifabad": "కుమ్రం భీమ్ ఆసిఫాబాద్",
        "మహబూబ్‌నగర్": "మహబూబ్ నగర్",
        "Mahabubnagar": "మహబూబ్ నగర్",
        "సిరిసిల్ల": "రాజన్న సిరిసిల్ల",
        "Sircilla": "రాజన్న సిరిసిల్ల",
        "వరంగల్ అర్బన్": "హన్మకొండ",
        "హనుమకొండ": "హన్మకొండ",
        "Hanamkonda": "హన్మకొండ",
        "వరంగల్ రూరల్": "వరంగల్",
        "Warangal": "వరంగల్",
        "భువనగిరి": "యాదాద్రి భువనగిరి",
        "యాదాద్రి": "యాదాద్రి భువనగిరి",
        "నల్లగొండ": "నల్గొండ",
        "నాగర్‌కర్నూల్": "నాగర్ కర్నూల్",
        "మేడ్చల్": "మేడ్చల్ మల్కాజిగిరి",
        "మల్కాజిగిరి": "మేడ్చల్ మల్కాజిగిరి"
    };

    if (aliasMap[clean]) return aliasMap[clean];

    for (const [alias, canonical] of Object.entries(aliasMap)) {
        if (clean.includes(alias)) return canonical;
    }
    for (const dist of DISTRICTS) {
        if (clean.includes(dist) || dist.includes(clean)) return dist;
    }

    // Check 7 expansion states' districts & aliases (UP, PB, UK, GA, MN, HP, GJ)
    const expansionMatch = resolveExpansionDistrict(clean);
    if (expansionMatch) return expansionMatch.district;

    return null;
}


// ==========================================
// CLEAN HEADLINE BUILDER (Zero Emoji Clutter — Way2News Style)
// ==========================================
function getCleanNotificationHeadline(headline: string, curiosityTitle?: string): string {
    const raw = (curiosityTitle && curiosityTitle.trim().length >= 8)
        ? curiosityTitle.trim()
        : (headline || '').trim();
    const stripped = raw
        .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/gu, '')
        .replace(/^(?:Breaking|Urgent|బ్రేకింగ్|తాజా వార్త|శుభోదయం|సాయంత్రం అప్‌డేట్|రాత్రి వార్తలు)\s*[:\-]\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim();
    return stripped.length > 82 ? stripped.substring(0, 80).trim() + "..." : stripped;
}

// ==========================================
// WAY2NEWS STYLE 2-COLOR TITLE FORMATTER
// Highlights the meaningful punchline AFTER ":" / ".." or second half (NEVER emojis or half-words).
// Emits cleanHeadline + highlightText (for new RemoteViews cards) AND htmlTitle (backward-compatible).
// ==========================================
export function formatWay2NewsStyleTitle(rawTitle: string, lang: string = 'te'): {
    plainTitle: string;
    cleanHeadline: string;
    highlightText: string;
    htmlTitle: string;
} {
    const trimmed = String(rawTitle || '').trim();
    // Support explicit <hl>...</hl> highlight markup if provided by editorial pipeline
    const explicitMatch = trimmed.match(/<hl>(.*?)<\/hl>/i);
    let cleanHeadline = trimmed
        .replace(/<\/?hl>/gi, '')
        .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/gu, '')
        .replace(/^(?:Breaking|Urgent|బ్రేకింగ్|తాజా వార్త|శుభోదయం|సాయంత్రం అప్‌డేట్|రాత్రి వార్తలు)\s*[:\-]\s*/i, '')
        .replace(/\s+/g, ' ')
        .trim();

    if (!cleanHeadline) cleanHeadline = trimmed;

    let prefix = "";
    let highlightText = "";
    let suffix = "";

    if (explicitMatch && explicitMatch[1] && explicitMatch[1].trim().length >= 3) {
        highlightText = explicitMatch[1].trim();
        const idx = cleanHeadline.indexOf(highlightText);
        if (idx >= 0) {
            prefix = cleanHeadline.substring(0, idx);
            suffix = cleanHeadline.substring(idx + highlightText.length);
        }
    }

    if (!highlightText) {
        // Separator rule: highlight punchline AFTER ".." or ":" or " - " (exact Way2News rhythm)
        let sepIdx = -1;
        let sepLen = 0;
        if (cleanHeadline.includes("..")) {
            sepIdx = cleanHeadline.indexOf("..");
            sepLen = 2;
        } else if (cleanHeadline.includes(":")) {
            sepIdx = cleanHeadline.indexOf(":");
            sepLen = 1;
        } else if (cleanHeadline.includes(" - ")) {
            sepIdx = cleanHeadline.indexOf(" - ");
            sepLen = 3;
        }

        if (sepIdx > 0 && sepIdx + sepLen < cleanHeadline.length - 2) {
            const afterSep = cleanHeadline.substring(sepIdx + sepLen);
            const leadingSpaces = afterSep.match(/^\s*/)?.[0] || "";
            prefix = cleanHeadline.substring(0, sepIdx + sepLen) + leadingSpaces;
            highlightText = afterSep.trim();
            suffix = "";
        } else {
            // Phrase rule: highlight the meaningful second half / punchline clause
            const words = cleanHeadline.split(/\s+/).filter(Boolean);
            if (words.length >= 4) {
                const splitIdx = Math.floor(words.length / 2);
                prefix = words.slice(0, splitIdx).join(" ") + " ";
                highlightText = words.slice(splitIdx).join(" ");
            } else if (words.length >= 2) {
                prefix = words[0] + " ";
                highlightText = words.slice(1).join(" ");
            } else {
                prefix = "";
                highlightText = cleanHeadline;
            }
        }
    }

    const escape = (str: string) =>
        str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const fontAttr = String(lang || 'te').toLowerCase() === 'te' ? ' face="ramabhadra"' : '';
    const htmlTitle =
        `${prefix ? (fontAttr ? `<font${fontAttr}>${escape(prefix)}</font>` : escape(prefix)) : ''}` +
        `<font color="#E53935"${fontAttr}>${escape(highlightText)}</font>` +
        `${suffix ? (fontAttr ? `<font${fontAttr}>${escape(suffix)}</font>` : escape(suffix)) : ''}`;

    return {
        plainTitle: cleanHeadline,
        cleanHeadline,
        highlightText,
        htmlTitle,
    };
}

// ==========================================
// EDGE CACHE PROXY HELPER (ZERO FIREBASE EGRESS)
// Routes Firebase Storage URLs via Cloudflare wsrv.nl edge cache (~25KB WebP).
// External news CDNs (Eenadu, Sakshi, YouTube, TV9) pass through untouched at ₹0 cost.
// ==========================================
export function getEdgeProxiedImageUrl(imageUrl?: string | null): string | undefined {
    if (!imageUrl || typeof imageUrl !== 'string') return undefined;
    const trimmed = imageUrl.trim();
    if (!trimmed) return undefined;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return undefined;

    const isFirebaseStorage = trimmed.includes('firebasestorage.googleapis.com') ||
                              trimmed.includes('firebasestorage.app') ||
                              trimmed.includes('storage.googleapis.com');
    if (isFirebaseStorage) {
        return `https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&w=640&output=webp&q=75`;
    }
    return trimmed;
}

// ==========================================
// STABLE NOTIFICATION TAG GENERATOR
// Replaces stale notifications in the same logical slot cleanly instead of piling clutter.
// ==========================================
export function getSlotNotificationTag(
    channelId: string,
    topicOrToken: { topic: string } | { token: string },
    explicitTag?: string,
    newsId?: string
): string {
    if (explicitTag && explicitTag.trim()) return explicitTag.trim();
    const topic = 'topic' in topicOrToken ? (topicOrToken.topic || '') : '';
    if (channelId === 'breaking_news') {
        const base = topic.startsWith('district_') ? `alfa_breaking_${topic}` : `alfa_breaking_${topic || 'state'}`;
        const idSuffix = newsId ? String(newsId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 12) : '';
        return idSuffix ? `${base}_${idSuffix}` : base;
    }
    if (topic.startsWith('district_')) {
        return `alfa_local_${topic}`;
    }
    if (topic.startsWith('cat_')) {
        return `alfa_${topic}`;
    }
    return 'alfa_general_slot';
}

// ==========================================
// TRANSIENT FCM SEND WITH EXPONENTIAL BACKOFF RETRY
// Ensures temporary Google FCM blips never silently drop notifications.
// Permanent errors (invalid-argument, mismatched-credential, etc.) fail fast.
// ==========================================
const NON_RETRYABLE_FCM_CODES = new Set([
    'messaging/invalid-argument',
    'messaging/invalid-recipient',
    'messaging/mismatched-credential',
    'messaging/invalid-payload',
    'messaging/payload-size-limit-exceeded',
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
]);

export async function sendFcmWithRetry(
    message: admin.messaging.Message,
    options: { maxAttempts?: number; baseDelayMs?: number } = {}
): Promise<string> {
    const maxAttempts = Math.max(1, options.maxAttempts ?? 3);
    const baseDelayMs = Math.max(0, options.baseDelayMs ?? 300);
    let lastError: any;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await admin.messaging().send(message);
        } catch (err: any) {
            lastError = err;
            const code = String(err?.code || err?.errorInfo?.code || '').toLowerCase();
            if (NON_RETRYABLE_FCM_CODES.has(code) || attempt >= maxAttempts) {
                throw err;
            }
            const delayMs = baseDelayMs * Math.pow(3, attempt - 1);
            if (delayMs > 0) {
                await new Promise((resolve) => setTimeout(resolve, delayMs));
            }
        }
    }
    throw lastError;
}

// ==========================================
// PAUSE WINDOW CHECKER (AUTO-EXPIRES CLEANLY)
// ==========================================
export function isPauseActive(pauseUntil: unknown, nowMs: number = Date.now()): boolean {
    const ts = Number(pauseUntil || 0);
    return Number.isFinite(ts) && ts > 0 && nowMs < ts;
}

// ==========================================
// VIDEO POST DETECTOR (for Way2News-style inline VIDEO: prefix)
// ==========================================
export function isVideoNews(news: any): boolean {
    if (!news || typeof news !== 'object') return false;
    if (news.isVideo === true) return true;
    const mediaType = String(news.mediaType || news.type || news.postType || '').trim().toLowerCase();
    if (mediaType === 'video' || mediaType === 'youtube' || mediaType === 'short_video') return true;
    return Boolean(
        (typeof news.videoUrl === 'string' && news.videoUrl.trim()) ||
        (typeof news.youtubeUrl === 'string' && news.youtubeUrl.trim()) ||
        (typeof news.youtubeId === 'string' && news.youtubeId.trim())
    );
}

// ==========================================
// SHARED: Build High-Priority Data-Only Android FCM + WebPush Payload
// ==========================================
export function buildNewsMessage(
    news: any,
    title: string,
    channelId: string,
    imageUrl: string,
    ttlMs: number,
    topicOrToken: { topic: string } | { token: string },
    options: { silent?: boolean; slotTag?: string; badgeLabel?: string; isBreaking?: boolean; isVideo?: boolean } = {}
): admin.messaging.Message {
    const isSilent = !!options.silent;
    const isBreaking = options.isBreaking === true || channelId === 'breaking_news';
    const isVideo = options.isVideo === true || isVideoNews(news);
    const rawCol = String(news._collection || news.collectionName || '').trim();
    const docLang = String(
        news.language ||
        (rawCol && (COLLECTION_TO_DEFAULT_LANG as Record<string, string>)[rawCol]) ||
        'te'
    ).trim().toLowerCase();
    const colName = rawCol || (docLang !== 'te' && docLang !== '' ? `news_${docLang}` : 'news');
    const headline = getLocalizedField(news.headline, docLang) || news.headline?.telugu || news.headline?.english || (typeof news.headline === 'string' ? news.headline : '');
    const defaultFallbackBody = docLang === 'te' ? 'ఆల్ఫా న్యూస్ తాజా వార్త' : 'Alfa News Latest Update';
    const body = String(headline).trim().substring(0, 150) || defaultFallbackBody;
    const { plainTitle, cleanHeadline, highlightText, htmlTitle } = formatWay2NewsStyleTitle(title, docLang);

    // 🛡️ 100% Zero-Cost Rich Notification Architecture via Cloudflare Edge Proxy
    const safeDrawerImageUrl = getEdgeProxiedImageUrl(imageUrl);
    const topic = 'topic' in topicOrToken ? (topicOrToken.topic || '') : '';
    const isDistrictTopic = topic.startsWith("district_");
    const canonicalDistrict = getCanonicalDistrict(news.district) || "";
    const slotTag = getSlotNotificationTag(channelId, topicOrToken, options.slotTag, news.id);
    const badgeLabel = (options.badgeLabel || (isDistrictTopic ? canonicalDistrict : '')).trim();
    const colQuery = colName && colName !== 'news' ? `?col=${encodeURIComponent(colName)}` : '';
    const webLink = `https://alfanews.app/news/${news.id}${colQuery}`;
    const actionUrl = `alfanews://news/${news.id}${colQuery}`;
    const ttlSeconds = Math.max(60, Math.floor(ttlMs / 1000));
    const displayTitle = isBreaking
        ? (badgeLabel ? `BREAKING • ${badgeLabel}: ${plainTitle}` : `BREAKING: ${plainTitle}`)
        : (isVideo ? `VIDEO: ${plainTitle}` : (badgeLabel ? `${badgeLabel}: ${plainTitle}` : plainTitle));

    // 🌟 HIGH-PRIORITY DATA-ONLY FCM FOR ANDROID (Way2News RemoteViews Architecture) + WebPush:
    // - Android (Foreground, Background & Killed): Omitting top-level `notification` and `android.notification`
    //   guarantees Google Play Services delivers the payload directly to MyFirebaseMessagingService.onMessageReceived(),
    //   rendering Way2News custom RemoteViews cards (left 64dp photo/logo + inline 16.5sp 2-color headline, max 3 cards)
    //   and running the client-side District & State Edition Gatekeepers.
    // - Web: `webpush` delivers native browser notification with `/app_icon.png`, BigPicture image, and direct link.
    return {
        android: {
            priority: isSilent ? 'normal' : 'high',
            ttl: ttlMs,
            directBootOk: true,
        },
        webpush: {
            headers: {
                Urgency: isSilent ? 'normal' : 'high',
                TTL: String(ttlSeconds)
            },
            notification: {
                title: displayTitle,
                body,
                icon: 'https://alfanews.app/app_icon.png',
                badge: 'https://alfanews.app/app_icon.png',
                tag: slotTag,
                renotify: !isSilent,
                ...(safeDrawerImageUrl ? { image: safeDrawerImageUrl } : {})
            },
            fcmOptions: {
                link: webLink
            }
        },
        data: {
            actionUrl,
            webUrl: webLink,
            newsId: String(news.id || ""),
            collectionName: colName,
            language: docLang,
            channelId,
            imageUrl: safeDrawerImageUrl || "",
            title: plainTitle,
            cleanHeadline,
            highlightText,
            htmlTitle,
            badgeLabel,
            isBreaking: isBreaking ? "true" : "false",
            isVideo: isVideo ? "true" : "false",
            body,
            silent: isSilent ? "true" : "false",
            // Always send canonical district name so Android District Gatekeeper never mismatches aliases
            district: canonicalDistrict,
            rawDistrict: String(news.district || ""),
            stateCode: String(news.stateCode || ""),
            newsType: isDistrictTopic ? "DISTRICT" : "MAIN",
            slotTag,
        },
        ...topicOrToken,
    };
}

// ==========================================
// UNIFIED QUALITY & ENGAGEMENT HELPERS
// Bridges `qualityScore` (0-10) written by news_handler & vps-scraper with legacy `score` (0-100),
// and reads engagement across `longViews`, `views`, and `viewCount`.
// ==========================================
export function getNormalizedQualityScore(n: any): number {
    if (!n || typeof n !== 'object') return 50;

    if (typeof n.qualityScore === 'number' && !isNaN(n.qualityScore)) {
        const scaled = n.qualityScore <= 10 ? n.qualityScore * 10 : n.qualityScore;
        return Math.max(0, Math.min(100, scaled));
    }
    if (typeof n.score === 'number' && !isNaN(n.score)) {
        const scaled = n.score <= 10 ? n.score * 10 : n.score;
        return Math.max(0, Math.min(100, scaled));
    }
    if (n.qualitySignals?.publicInterestScore !== undefined) {
        const pub = Number(n.qualitySignals.publicInterestScore) || 0.5;
        const inv = Number(n.qualitySignals.investigativeScore) || 0.0;
        return Math.max(0, Math.min(100, (pub * 6 + inv * 2 + 2) * 10));
    }
    return 50;
}

export function getEngagementViews(n: any): number {
    if (!n || typeof n !== 'object') return 0;
    return Math.max(
        Number(n.longViews) || 0,
        Number(n.views) || 0,
        Number(n.viewCount) || 0
    );
}

// ==========================================
// MAIN / PRADHAANA NEWS FILTER
// Ensures only state, national, global, breaking or high-impact news goes to all_users
// Single-mandal or purely local district stories are excluded from all_users
// ==========================================
export function isMainNews(n: any): boolean {
    const category = n.category || "";
    if (category === "జిల్లా వార్త" || category === "స్థానిక వార్తలు") {
        return false;
    }

    if (n.isGlobal === true) return true;
    const tone = (n.tone || "").toUpperCase();
    if (n.isBreaking === true || tone === 'BREAKING' || tone === 'URGENT') return true;

    const broadDistricts = ["State", "National", "International", "తెలంగాణ", "ఆంధ్రప్రదేశ్", "భారతదేశం", "ప్రపంచం", "General", "AP", "TS"];
    const hasBroadDistrict = Boolean(n.district && broadDistricts.some(d => d.toLowerCase() === (n.district + "").toLowerCase()));
    const hasSpecificDistrict = !hasBroadDistrict && Boolean(getCanonicalDistrict(n.district));

    // Universal categories that always appeal statewide/nationally
    const universalCategories = [
        "రాజకీయం", "జాతీయం", "ప్రపంచం", "క్రీడలు", "వినోదం",
        "వ్యాపారం", "టెక్నాలజీ", "ఆరోగ్యం", "విద్య"
    ];
    if (universalCategories.includes(category)) {
        // If tagged to a single specific district and not high quality/global, keep it local
        if (hasSpecificDistrict && getNormalizedQualityScore(n) < 75 && category !== "రాజకీయం" && category !== "వినోదం" && category !== "క్రీడలు") {
            return false;
        }
        return true;
    }

    if (hasBroadDistrict) {
        return true;
    }

    // Purely local mandal/district crime or agriculture stories stay in their district slot unless global/breaking
    if (hasSpecificDistrict) {
        return false;
    }

    return getNormalizedQualityScore(n) >= 75;
}

// ==========================================
// STATEWIDE VS LOCAL DISTRICT BREAKING SCOPE
// Only state, national, global, or high-magnitude news goes to all_users.
// Purely local mandal/district breaking news is routed to that specific district topic.
// ==========================================
export function isStatewideOrBroadBreaking(n: any): boolean {
    const rawCol = String(n?.collectionName || n?._collection || '').trim();
    const docLang = String(
        n?.language ||
        (rawCol && (COLLECTION_TO_DEFAULT_LANG as Record<string, string>)[rawCol]) ||
        'te'
    ).trim().toLowerCase();
    const localizedHeadline = getLocalizedField(n?.headline, docLang);
    const localizedContent = getLocalizedField(n?.content, docLang);
    const headline = localizedHeadline || n?.headline?.telugu || n?.headline?.english || (typeof n?.headline === 'string' ? n.headline : "");
    const fullText = `${localizedHeadline} ${localizedContent} ${n?.headline?.telugu || ""} ${n?.headline?.english || ""} ${typeof n?.headline === 'string' ? n.headline : ""} ${n?.content?.telugu || ""} ${typeof n?.content === 'string' ? n.content : ""} ${n?.body?.telugu || ""}`;
    const authorOrSource = String(n?.sourceName || n?.socialAuthorName || n?.reporter?.name || "");
    const isLeader = rawCol === '' || rawCol === 'news' ? isTopTeluguLeaderStatement(fullText, headline, authorOrSource) : false;

    // Pure local district/mandal news must NEVER leak to all_users unless genuinely a top Telugu leader statement
    if ((n.category === "జిల్లా వార్త" || n.category === "స్థానిక వార్తలు") && !isLeader) {
        return false;
    }

    if (n.isGlobal === true && n.category !== "జిల్లా వార్త" && n.category !== "స్థానిక వార్తలు") return true;
    if (String(n.stateCode || '').toUpperCase() === 'NATIONAL') return true;

    // 🏛️ Top Telugu Leaders direct statements/announcements are statewide breaking news
    if (isLeader) {
        return true;
    }

    const broadDistricts = ["State", "National", "International", "తెలంగాణ", "ఆంధ్రప్రదేశ్", "భారతదేశం", "ప్రపంచం", "General", "AP", "TS"];
    if (n.district && broadDistricts.some(d => d.toLowerCase() === (n.district + "").toLowerCase())) {
        return true;
    }
    const mainCategories = [
        "రాజకీయం", "జాతీయం", "ప్రపంచం", "క్రీడలు", "వ్యాపారం", "టెక్నాలజీ", "వినోదం", "విద్య", "ఆరోగ్యం",
        "National", "International", "Politics", "Sports", "Business", "Technology", "Entertainment", "Education", "Health", "State"
    ];
    if (mainCategories.includes(n.category) && n.category !== "జిల్లా వార్త" && getNormalizedQualityScore(n) >= 70) {
        return true;
    }
    if (fullText.includes("ముఖ్యమంత్రి") || fullText.includes("ప్రధానమంత్రి") || fullText.includes("కేబినెట్") || fullText.includes("బడ్జెట్") || fullText.includes("ఆర్డినెన్స్") || fullText.includes("హైకోర్టు") || fullText.includes("సుప్రీంకోర్టు") || fullText.includes("ఎన్నికల")) {
        if (n.category !== "జిల్లా వార్త" && n.category !== "స్థానిక వార్తలు") {
            return true;
        }
    }
    return false;
}

// ==========================================
// DAILY BREAKING NOTIFICATION ATOMIC LIMITER + ROLLBACK
// Caps statewide breaking alerts to max 6/day (and district breaking to 3/day)
// Incremented ONLY after all gates (Quiet Hours, Duplicate, Cooldown) pass!
// ==========================================
async function checkAndIncrementLimitAtomic(db: admin.firestore.Firestore, docName: string, maxLimit: number): Promise<boolean> {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const docRef = db.collection('settings').doc(docName);

    return await db.runTransaction(async (transaction) => {
        const doc = await transaction.get(docRef);
        const data = doc.data();

        let currentCount = 0;
        if (doc.exists && data && data.date === today) {
            currentCount = Number(data.count || 0);
        }

        if (currentCount >= maxLimit) {
            return false;
        }

        const nextCount = currentCount + 1;
        transaction.set(docRef, {
            date: today,
            count: nextCount,
            lastSentAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });

        return true;
    });
}

async function decrementLimitAtomic(db: admin.firestore.Firestore, docName: string): Promise<void> {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    const docRef = db.collection('settings').doc(docName);

    await db.runTransaction(async (transaction) => {
        const doc = await transaction.get(docRef);
        const data = doc.data();
        if (doc.exists && data && data.date === today && Number(data.count || 0) > 0) {
            transaction.set(docRef, {
                date: today,
                count: Number(data.count) - 1
            }, { merge: true });
        }
    }).catch(() => {});
}

// ==========================================
// TRENDING SCORE ALGORITHM (Quality-First + Real Engagement + Gentle Freshness Decay + Image Bonus)
// Guarantees a high-quality, engaging story (e.g. 3h old, qualityScore 9.0) cleanly beats 5m-old low-quality filler.
// ==========================================
export function calculateTrendingScore(n: any, nowMs: number = Date.now()): number {
    const views = getEngagementViews(n);
    const qualityScore100 = getNormalizedQualityScore(n);

    let ageHours = 1;
    const ts = n.timestamp;
    if (ts && typeof ts.toDate === 'function') {
        ageHours = Math.max(0.2, (nowMs - ts.toDate().getTime()) / (1000 * 60 * 60));
    } else if (ts && typeof ts._seconds === 'number') {
        ageHours = Math.max(0.2, (nowMs - ts._seconds * 1000) / (1000 * 60 * 60));
    } else if (typeof ts === 'number' && ts > 0) {
        ageHours = Math.max(0.2, (nowMs - ts) / (1000 * 60 * 60));
    }

    // Rich notification bonus: Articles with images get 20% ranking boost for BigPicture CTR
    const hasImage = !!(n.thumbnailUrl || n.mediaUrl);
    const imageMultiplier = hasImage ? 1.2 : 1.0;

    // Penalize low-quality or personal-praise filler stories so they never win over real journalism
    const isLowQualityOrPraise = qualityScore100 < 60 || n.qualitySignals?.isPersonalPraise === true;
    const qualityPenalty = isLowQualityOrPraise ? 0.65 : 1.0;

    // Quality-First + Engagement formula with gentle freshness decay:
    // (qualityScore100 * 6 + min(views * 1.5, 450)) / (ageHours + 2.5)^0.85
    const cappedEngagement = Math.min(views * 1.5, 450);
    const rawStrength = (qualityScore100 * 6) + cappedEngagement;
    return (rawStrength / Math.pow(ageHours + 2.5, 0.85)) * imageMultiplier * qualityPenalty;
}

// ==========================================
// 6 DAILY SCHEDULED SLOTS (IST) & DYNAMIC TTL
// 07:30 AM (General) | 10:30 AM (General) | 01:00 PM (District)
// 04:00 PM (General) | 06:30 PM (Category)| 09:00 PM (General Night Roundup)
// ==========================================
export type ScheduledSlotType = 'GENERAL' | 'DISTRICT' | 'CATEGORY';

export interface ScheduledSlotConfig {
    id: string;
    label: string;
    hour: number;
    minute: number;
    type: ScheduledSlotType;
    ttlMs: number;
}

export const DAILY_SCHEDULED_SLOTS: ScheduledSlotConfig[] = [
    { id: 'morning_730',     label: '7:30 AM Morning Top',     hour: 7,  minute: 30, type: 'GENERAL',  ttlMs: 3 * 60 * 60 * 1000 },
    { id: 'midmorning_1030', label: '10:30 AM Trending',       hour: 10, minute: 30, type: 'GENERAL',  ttlMs: 3 * 60 * 60 * 1000 },
    { id: 'district_1300',   label: '1:00 PM District Local',  hour: 13, minute: 0,  type: 'DISTRICT', ttlMs: 3 * 60 * 60 * 1000 },
    { id: 'afternoon_1600',  label: '4:00 PM Afternoon Buzz',  hour: 16, minute: 0,  type: 'GENERAL',  ttlMs: 2.5 * 60 * 60 * 1000 },
    { id: 'category_1830',   label: '6:30 PM Category Pick',   hour: 18, minute: 30, type: 'CATEGORY', ttlMs: 2.5 * 60 * 60 * 1000 },
    { id: 'night_2100',      label: '9:00 PM Night Roundup',   hour: 21, minute: 0,  type: 'GENERAL',  ttlMs: 1.5 * 60 * 60 * 1000 },
];

export function resolveScheduledSlot(istHour: number, istMinute: number): ScheduledSlotConfig | null {
    const totalMinutes = istHour * 60 + istMinute;
    for (const slot of DAILY_SCHEDULED_SLOTS) {
        const slotMinutes = slot.hour * 60 + slot.minute;
        if (Math.abs(totalMinutes - slotMinutes) <= 10) {
            return slot;
        }
    }
    return null;
}

export function getScheduledTTL(hour: number, minute: number = 0): number {
    const slot = resolveScheduledSlot(hour, minute);
    if (slot) return slot.ttlMs;
    if (hour === 21) return 1.5 * 60 * 60 * 1000;
    return 2.5 * 60 * 60 * 1000;
}

// ==========================================
// TIMESTAMP NORMALIZER FOR COOLDOWNS
// ==========================================
function toEpochMillis(val: any): number {
    if (!val) return 0;
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    if (typeof val.toMillis === 'function') return val.toMillis();
    if (typeof val.toDate === 'function') return val.toDate().getTime();
    if (typeof val._seconds === 'number') return val._seconds * 1000;
    const parsed = new Date(val).getTime();
    return Number.isFinite(parsed) ? parsed : 0;
}

// ==========================================
// PURE BREAKING GATE EVALUATOR (Testable without Firestore)
// Enforces exact gate ordering BEFORE any daily quota is consumed:
//   1. Global enabled / auto-expiring pause
//   2. Eligibility + quality floor + age <= 6h
//   3. Quiet Hours (11 PM - 6 AM IST, unless life-threatening)
//   4. Duplicate postId & storyFingerprint
//   5. Independent Per-Scope Cooldown (Statewide 45m, District 30m)
// ==========================================
export interface BreakingGateContext {
    postId: string;
    after: any;
    settingsData: any;
    nowMs?: number;
    istHour?: number;
}

export interface BreakingGateResult {
    allowed: boolean;
    reason?: string;
    isStatewide: boolean;
    canonicalDistrict: string | null;
    resolvedState?: StateCode | null;
    targetTopic: string;
    limitDocName: string;
    maxLimit: number;
    isLifeThreatening: boolean;
    isLeaderBreaking: boolean;
    tone: string;
    ageHours: number;
    districtSlug: string;
}

export function evaluateBreakingGate(ctx: BreakingGateContext): BreakingGateResult {
    const nowMs = ctx.nowMs ?? Date.now();
    const istHour = ctx.istHour ?? parseInt(new Intl.DateTimeFormat('en-GB', {
        hour: 'numeric',
        hour12: false,
        timeZone: 'Asia/Kolkata'
    }).format(new Date(nowMs)));

    const { postId, after, settingsData = {} } = ctx;
    const baseFail = (reason: string, extra: Partial<BreakingGateResult> = {}): BreakingGateResult => ({
        allowed: false,
        reason,
        isStatewide: true,
        canonicalDistrict: null,
        targetTopic: 'all_users',
        limitDocName: 'notif_daily_breaking',
        maxLimit: 6,
        isLifeThreatening: false,
        isLeaderBreaking: false,
        tone: String(after?.tone || '').toUpperCase(),
        ageHours: 0,
        districtSlug: '',
        ...extra
    });

    // 1. Kill-switch & auto-expiring pause
    if (settingsData?.breakingNotificationsEnabled === false) {
        return baseFail('globally_disabled');
    }
    if (isPauseActive(settingsData?.pauseBreakingUntil, nowMs)) {
        return baseFail('paused_temporarily');
    }

    // 2. Eligibility, quality floor & age
    const rawCol = String(after?.collectionName || after?._collection || '').trim();
    const docLang = String(
        after?.language ||
        (rawCol && (COLLECTION_TO_DEFAULT_LANG as Record<string, string>)[rawCol]) ||
        'te'
    ).trim().toLowerCase();
    const docCol = rawCol || (docLang !== 'te' && docLang !== '' ? `news_${docLang}` : 'news');
    const localizedHeadline = getLocalizedField(after?.headline, docLang);
    const localizedContent = getLocalizedField(after?.content, docLang);
    const fullText = `${localizedHeadline} ${localizedContent} ${after?.headline?.telugu || ""} ${after?.headline?.english || ""} ${typeof after?.headline === 'string' ? after.headline : ""} ${after?.content?.telugu || ""} ${typeof after?.content === 'string' ? after.content : ""} ${after?.body?.telugu || ""}`;
    const headline = localizedHeadline || after?.headline?.telugu || after?.headline?.english || (typeof after?.headline === 'string' ? after.headline : "");
    const authorOrSource = after?.sourceName || after?.socialAuthorName || after?.reporter?.name || "";
    const isLeaderBreaking = docCol === 'news' ? isTopTeluguLeaderStatement(fullText, headline, authorOrSource) : false;

    const lowerFullText = fullText.toLowerCase();
    const isLifeThreatening = [
        "భూకంపం", "తుఫాను", "వరదలు", "సునామి", "భారీ విపత్తు",
        "సైరన్", "ఎమర్జెన్సీ", "తీవ్ర ప్రమాదం", "కుప్పకూలిన",
        "విష వాయువు", "గ్యాస్ లీక్", "ఉగ్రవాద",
        "earthquake", "cyclone", "tsunami", "flash flood", "red alert", "gas leak", "terror attack",
        "भूकंप", "चक्रवात", "बाढ़", "सुनामी", "गैस लीक", "रेड अलर्ट", "आतंकी हमला"
    ].some(k => lowerFullText.includes(k));

    const quality100 = getNormalizedQualityScore(after);
    const tone = String(after?.tone || "").toUpperCase();
    // STRICT BREAKING QUALIFICATION:
    // Only explicit BREAKING/URGENT, life-threatening emergencies, or genuine direct leader announcements qualify.
    // Routine `IMPORTANT` articles belong in the 6 daily scheduled slots, NOT the Breaking channel!
    const isExplicitBreaking = after?.isBreaking === true || tone === 'BREAKING' || tone === 'URGENT';

    if (!isExplicitBreaking && !isLeaderBreaking && !isLifeThreatening) {
        return baseFail('not_breaking_eligible', { isLeaderBreaking, tone });
    }

    // Balanced quality floor for breaking: keeps genuine breaking alerts flowing without spam
    const minBreakingQuality = after?.isBreaking === true ? 60 : 65;
    if (!isLifeThreatening && quality100 < minBreakingQuality) {
        return baseFail('below_breaking_quality_floor', { isLeaderBreaking, tone });
    }

    // Age check — 6 గంటల కంటే పాత news కి breaking send వద్దు
    const tsMillis = toEpochMillis(after?.timestamp);
    const ageHours = tsMillis > 0 ? Math.max(0, (nowMs - tsMillis) / (1000 * 60 * 60)) : 0;
    if (ageHours > 6) {
        return baseFail('too_old', { ageHours, isLeaderBreaking, tone });
    }

    // Scope resolution (strictly isolates ALL 36 regions — including AP vs TS — so state news never leaks across borders)
    const isStatewide = isStatewideOrBroadBreaking(after);
    const canonicalDistrict = getCanonicalDistrict(after?.district);
    const resolvedState =
        resolveStateCode(after?.stateCode || after?.state, canonicalDistrict || after?.district) ||
        resolvePostEditionState(after);
    const isExpansionEdition = Boolean(resolvedState && resolvedState !== 'AP' && resolvedState !== 'TS');
    const isNonTeluguCollection = docCol !== 'news';
    const isLocalDistrictBreaking = !isStatewide && !!canonicalDistrict;
    const districtSlug = canonicalDistrict ? slugify(canonicalDistrict) : 'district';

    let targetTopic: string;
    let limitDocName: string;
    if (isLocalDistrictBreaking && !isExpansionEdition && !isNonTeluguCollection) {
        targetTopic = getTopicName("district", canonicalDistrict!);
        limitDocName = `notif_daily_breaking_${districtSlug}`;
    } else if (resolvedState) {
        const topicLang = (resolvedState === 'AP' || resolvedState === 'TS') && docLang !== 'en' ? 'te' : docLang;
        targetTopic = getEditionTopic(resolvedState, topicLang);
        limitDocName = `notif_daily_breaking_${targetTopic}`;
    } else if (isNonTeluguCollection || docLang === 'te') {
        targetTopic = `news_lang_${docLang || 'te'}`;
        limitDocName = `notif_daily_breaking_${targetTopic}`;
    } else {
        targetTopic = 'all_users';
        limitDocName = 'notif_daily_breaking';
    }
    const isEditionOrLangTopic = targetTopic.startsWith('edition_') || targetTopic.startsWith('news_lang_');
    const maxLimit = (targetTopic === 'all_users' || isEditionOrLangTopic) ? 6 : 3;

    const scopeInfo = {
        isStatewide: isStatewide || isEditionOrLangTopic,
        canonicalDistrict,
        resolvedState,
        targetTopic,
        limitDocName,
        maxLimit,
        isLifeThreatening,
        isLeaderBreaking,
        tone,
        ageHours,
        districtSlug
    };

    // 3. 🌙 QUIET HOURS (11:00 PM – 6:00 AM IST) — checked BEFORE quota increment!
    const isQuietHour = istHour >= 23 || istHour < 6;
    if (isQuietHour && !isLifeThreatening) {
        return baseFail('quiet_hours', scopeInfo);
    }

    // 4. Duplicate ID & Story Fingerprint check — checked BEFORE quota increment!
    const lastSentMap = settingsData?.lastSentNewsIdMap || {};
    const recentGeneralIds: string[] = Array.isArray(settingsData?.recentGeneralIds) ? settingsData.recentGeneralIds : [];
    const recentFingerprints: string[] = Array.isArray(settingsData?.recentFingerprints) ? settingsData.recentFingerprints : [];
    const fp = typeof after?.storyFingerprint === 'string' && !after.storyFingerprint.startsWith('gen_')
        ? after.storyFingerprint.trim()
        : '';

    const isLegacyGeneralDup =
        recentGeneralIds.includes(postId) ||
        (targetTopic === 'all_users' && lastSentMap['general'] === postId);
    if (
        isLegacyGeneralDup ||
        lastSentMap[targetTopic] === postId ||
        (fp && recentFingerprints.includes(fp))
    ) {
        return baseFail('duplicate_or_fingerprint', scopeInfo);
    }

    // 5. Independent Per-Scope Cooldown — checked BEFORE quota increment!
    // Edition/language breaking (AP, TS, and all 34 other regions): 45 min per-edition cooldown (`lastEditionBreakingAt[targetTopic]`)
    // District breaking: 30 min cooldown per district (`lastDistrictBreakingAt[districtSlug]`)
    if (!isLifeThreatening) {
        if (targetTopic === 'all_users') {
            const lastStateMs = toEpochMillis(settingsData?.lastStateBreakingAt) || toEpochMillis(settingsData?.lastBreakingAt);
            const elapsedMin = (nowMs - lastStateMs) / (60 * 1000);
            if (lastStateMs > 0 && elapsedMin < 45) {
                return baseFail('state_cooldown_active', scopeInfo);
            }
        } else if (isEditionOrLangTopic) {
            const edMap = settingsData?.lastEditionBreakingAt || {};
            const lastEdMs = toEpochMillis(edMap[targetTopic]);
            const elapsedMin = (nowMs - lastEdMs) / (60 * 1000);
            if (lastEdMs > 0 && elapsedMin < 45) {
                return baseFail('edition_cooldown_active', scopeInfo);
            }
        } else {
            const distMap = settingsData?.lastDistrictBreakingAt || {};
            const lastDistMs = toEpochMillis(distMap[districtSlug]);
            const elapsedMin = (nowMs - lastDistMs) / (60 * 1000);
            if (lastDistMs > 0 && elapsedMin < 30) {
                return baseFail('district_cooldown_active', scopeInfo);
            }
        }
    }

    return {
        allowed: true,
        ...scopeInfo
    };
}

// ==========================================
// SCHEDULED NOTIFICATIONS — 6 times/day IST
// 7:30 AM (General) | 10:30 AM (General) | 1:00 PM (District)
// 4:00 PM (General) | 6:30 PM (Category) | 9:00 PM (Night Roundup)
// Ranking: Quality-First Trending Score (QualityScore + Real Views + Gentle Freshness + Image Bonus)
// ==========================================
export const sendPersonalizedNotification = onSchedule({
    schedule: "0,30 7,10,13,16,18,21 * * *",
    timeZone: "Asia/Kolkata",
    timeoutSeconds: 540,
    memory: "1GiB"
}, async () => {
    const db = admin.firestore();

    const settingsRef = db.collection('settings').doc('notifications');
    const settingsDoc = await settingsRef.get();
    const settingsData = settingsDoc.exists ? settingsDoc.data() : {};

    if (settingsData?.scheduledNotificationsEnabled === false) {
        logger.log(`[NOTIF] Scheduled notifications globally disabled in settings/notifications. Skipping run.`);
        return;
    }
    if (isPauseActive(settingsData?.pauseScheduledUntil)) {
        const remainingHours = ((Number(settingsData?.pauseScheduledUntil) - Date.now()) / (1000 * 60 * 60)).toFixed(1);
        logger.log(`[NOTIF] Scheduled notifications paused for next ${remainingHours}h via pauseScheduledUntil. Skipping run.`);
        return;
    }

    const lastSentMap = settingsData?.lastSentNewsIdMap || {};
    const recentGeneralIds: string[] = Array.isArray(settingsData?.recentGeneralIds)
        ? [...settingsData.recentGeneralIds]
        : (lastSentMap['general'] ? [lastSentMap['general']] : []);
    const recentFingerprints: string[] = Array.isArray(settingsData?.recentFingerprints)
        ? [...settingsData.recentFingerprints]
        : [];
    const updatedMap = { ...lastSentMap };

    const nowDate = new Date();
    const istParts = new Intl.DateTimeFormat('en-GB', {
        hour: 'numeric',
        minute: 'numeric',
        hour12: false,
        timeZone: 'Asia/Kolkata'
    }).formatToParts(nowDate);
    const istHour = parseInt(istParts.find(p => p.type === 'hour')?.value || '0', 10);
    const istMinute = parseInt(istParts.find(p => p.type === 'minute')?.value || '0', 10);

    logger.log(`[NOTIF] Scheduled tick at IST ${String(istHour).padStart(2, '0')}:${String(istMinute).padStart(2, '0')}`);

    // 🛡️ NIGHT-TIME SHIELD (10 PM to 7 AM IST):
    if (istHour >= 22 || istHour < 7) {
        logger.log(`[NOTIF] Night-time guard active (IST ${istHour}h). Skipping scheduled run.`);
        return;
    }

    // Only execute on the exact 6 designated IST slot windows
    const activeSlot = resolveScheduledSlot(istHour, istMinute);
    if (!activeSlot) {
        logger.log(`[NOTIF] Non-slot tick (${istHour}:${String(istMinute).padStart(2, '0')}). Skipping.`);
        return;
    }

    logger.log(`[NOTIF] Active slot matched: ${activeSlot.id} (${activeSlot.label}, type=${activeSlot.type})`);

    const windowMillis = 24 * 60 * 60 * 1000;
    const sinceTime = new Date(Date.now() - windowMillis);

    // 1. Fetch news: notificationWorthy=true వార్తలు (Strictly bounded to 100 reads)
    const newsMap = new Map<string, any>();
    const newsSnapshot = await db.collection('news')
        .where('approved', '==', true)
        .where('notificationWorthy', '==', true)
        .where('timestamp', '>', sinceTime)
        .orderBy('timestamp', 'desc')
        .limit(100)
        .get();

    for (const doc of newsSnapshot.docs) {
        newsMap.set(doc.id, { id: doc.id, ...doc.data() });
    }

    // Fallback if explicit notificationWorthy pool is sparse (<15)
    if (newsMap.size < 15) {
        logger.log(`[NOTIF] Worthy pool has ${newsMap.size} docs. Augmenting with bounded approved news (limit 100)...`);
        const fallbackSnapshot = await db.collection('news')
            .where('approved', '==', true)
            .where('timestamp', '>', sinceTime)
            .orderBy('timestamp', 'desc')
            .limit(100)
            .get();

        for (const doc of fallbackSnapshot.docs) {
            const d = doc.data();
            if (d.notificationWorthy !== false && !newsMap.has(doc.id)) {
                newsMap.set(doc.id, { id: doc.id, ...d });
            }
        }
    }

    // At 1:00 PM District Slot, also fetch bounded local district news (limit 100) so AP & TS districts aren't starved
    if (activeSlot.type === 'DISTRICT') {
        try {
            const districtSnapshot = await db.collection('news')
                .where('approved', '==', true)
                .where('category', '==', 'జిల్లా వార్త')
                .where('timestamp', '>', sinceTime)
                .orderBy('timestamp', 'desc')
                .limit(100)
                .get();

            for (const doc of districtSnapshot.docs) {
                const d = doc.data();
                if (d.notificationWorthy !== false && !newsMap.has(doc.id)) {
                    newsMap.set(doc.id, { id: doc.id, ...d });
                }
            }
        } catch (distQueryErr: any) {
            logger.warn(`[NOTIF] 1 PM supplemental district query skipped (index/fallback): ${distQueryErr.message}`);
        }
    }

    const allNews = Array.from(newsMap.values());

    // Ranking: Quality-First Trending Score
    allNews.sort((a: any, b: any) => calculateTrendingScore(b) - calculateTrendingScore(a));

    // Apply quality floor (>= 60 on 0-100 scale) for scheduled notifications, with graceful fallback
    const qualityFiltered = allNews.filter((n: any) => getNormalizedQualityScore(n) >= 60);
    const rankedPool = qualityFiltered.length > 0 ? qualityFiltered : allNews;

    const mainNewsList = rankedPool.filter(isMainNews);
    const candidateMainNews = mainNewsList.length > 0 ? mainNewsList : rankedPool;

    const isFreshFingerprint = (n: any) => {
        const fp = typeof n?.storyFingerprint === 'string' && !n.storyFingerprint.startsWith('gen_')
            ? n.storyFingerprint.trim()
            : '';
        return !fp || !recentFingerprints.includes(fp);
    };
    const recordFingerprint = (n: any) => {
        const fp = typeof n?.storyFingerprint === 'string' && !n.storyFingerprint.startsWith('gen_')
            ? n.storyFingerprint.trim()
            : '';
        if (fp && !recentFingerprints.includes(fp)) {
            recentFingerprints.unshift(fp);
        }
    };

    const runStartedAt = Date.now();
    let sentTopicsCount = 0;
    let failedTopicsCount = 0;
    let lastSentHeadline = "";
    let lastSentNewsId = "";

    // =========================================================================
    // 🛡️ SINGLE DEDICATED PURPOSE PER SLOT (6 Curated Daily IST Slots):
    // 07:30 AM -> General Morning Top Story (all_users)
    // 10:30 AM -> General Mid-Morning Trending (all_users)
    // 01:00 PM -> District Local News (district_*)
    // 04:00 PM -> General Afternoon Buzz / Utility (all_users)
    // 06:30 PM -> Personalized Category Pick (cat_*)
    // 09:00 PM -> General Night Prime Roundup (all_users)
    // =========================================================================

    // --- 1. Legacy National/Universal Fallback on `all_users` — 7:30 AM, 10:30 AM, 4:00 PM, 9:00 PM ---
    // Strictly National/Universal ONLY (NEVER AP-only or TS-only state news, protecting older APKs from cross-state leaks)
    if (activeSlot.type === 'GENERAL') {
        const primaryUniversal = candidateMainNews.filter((n: any) => !resolvePostEditionState(n));
        const fallbackUniversal = primaryUniversal.length > 0
            ? primaryUniversal
            : allNews.filter((n: any) => !resolvePostEditionState(n));
        let topNews = fallbackUniversal.find((n: any) => !recentGeneralIds.includes(n.id) && isFreshFingerprint(n));
        if (!topNews) {
            topNews = fallbackUniversal.find((n: any) => !recentGeneralIds.includes(n.id))
                || fallbackUniversal.find((n: any) => lastSentMap['general'] !== n.id)
                || fallbackUniversal[0];
        }

        if (topNews) {
            const headline = topNews.headline?.telugu || topNews.headline?.english || topNews.headline || "నేటి ముఖ్య వార్తలు";
            const curiosityTitle = topNews.notificationTitle || "";
            const cleanTitle = getCleanNotificationHeadline(headline, curiosityTitle);
            // Fast zero-AI path: wsrv.nl resizes mediaUrl at the Cloudflare edge in <50ms at ₹0 Firebase egress
            const imageUrl = topNews.thumbnailUrl || topNews.mediaUrl || "";

            try {
                const message = buildNewsMessage(
                    topNews,
                    cleanTitle,
                    "general_news_v2",
                    imageUrl,
                    activeSlot.ttlMs,
                    { topic: 'all_users' },
                    { slotTag: `alfa_${activeSlot.id}` }
                );

                await sendFcmWithRetry(message);
                updatedMap['general'] = topNews.id;
                recentGeneralIds.unshift(topNews.id);
                recordFingerprint(topNews);
                sentTopicsCount++;
                lastSentHeadline = String(cleanTitle).substring(0, 120);
                lastSentNewsId = topNews.id;
                logger.log(`[NOTIF] Pradhaana Vaartha (${activeSlot.id}) sent: newsId=${topNews.id}, quality=${getNormalizedQualityScore(topNews)}, views=${getEngagementViews(topNews)}`);
            } catch (e: any) {
                failedTopicsCount++;
                logger.error(`[NOTIF] General send failed:`, e.message);
            }
        }
    }

    // --- 2. District Notification — 1:00 PM Slot ONLY (Batched parallel dispatch, zero Gemini stall) ---
    if (activeSlot.type === 'DISTRICT') {
        const pendingDistricts: Array<{ district: string; topicName: string; districtNews: any; cleanTitle: string; message: admin.messaging.Message }> = [];
        for (const district of DISTRICTS) {
            const districtNews = rankedPool.find((n: any) => {
                const canonicalDist = getCanonicalDistrict(n.district);
                const isCatMatch = n.category === "జిల్లా వార్త" && Array.isArray(n.categories) &&
                    n.categories.some((c: string) => getCanonicalDistrict(c) === district);
                return (canonicalDist === district || isCatMatch) &&
                       lastSentMap[district] !== n.id &&
                       lastSentMap['general'] !== n.id &&
                       isFreshFingerprint(n);
            }) || allNews.find((n: any) => {
                const canonicalDist = getCanonicalDistrict(n.district);
                return canonicalDist === district && lastSentMap[district] !== n.id && lastSentMap['general'] !== n.id;
            });

            if (!districtNews) continue;

            const rawNotifTitle = districtNews.notificationTitle || districtNews.headline?.telugu || `${district} తాజా వార్త`;
            const cleanTitle = getCleanNotificationHeadline(rawNotifTitle);
            // Fast zero-AI path: avoids Gemini 429/503 retries stalling the 1 PM slot for 2+ minutes
            const imageUrl = districtNews.thumbnailUrl || districtNews.mediaUrl || "";
            const topicName = getTopicName("district", district);
            const message = buildNewsMessage(
                { ...districtNews, district },
                cleanTitle,
                "local_news_v2",
                imageUrl,
                activeSlot.ttlMs,
                { topic: topicName },
                { badgeLabel: district }
            );
            pendingDistricts.push({ district, topicName, districtNews, cleanTitle, message });
        }

        const DISTRICT_BATCH_SIZE = 10;
        for (let i = 0; i < pendingDistricts.length; i += DISTRICT_BATCH_SIZE) {
            const batch = pendingDistricts.slice(i, i + DISTRICT_BATCH_SIZE);
            await Promise.allSettled(
                batch.map(async ({ district, topicName, districtNews, cleanTitle, message }) => {
                    try {
                        await sendFcmWithRetry(message);
                        updatedMap[district] = districtNews.id;
                        recordFingerprint(districtNews);
                        sentTopicsCount++;
                        if (!lastSentHeadline) {
                            lastSentHeadline = `${district}: ${cleanTitle}`;
                            lastSentNewsId = districtNews.id;
                        }
                        logger.log(`[NOTIF] District ${district}: newsId=${districtNews.id}, quality=${getNormalizedQualityScore(districtNews)}, views=${getEngagementViews(districtNews)}`);
                    } catch (e: any) {
                        failedTopicsCount++;
                        logger.error(`[NOTIF] Error in district topic ${topicName}:`, e.message);
                    }
                })
            );
        }
    }

    // --- 3. Category Notification — 6:30 PM Slot ONLY (Batched parallel dispatch) ---
    if (activeSlot.type === 'CATEGORY') {
        const pendingCategories: Array<{ teluguCat: string; topicName: string; catKey: string; catNews: any; cleanTitle: string; message: admin.messaging.Message }> = [];
        for (const [teluguCat, topicName] of Object.entries(CATEGORY_TOPICS)) {
            const catKey = topicName;

            const isMatchingUniversalCat = (n: any) => {
                const isCat = n.category === teluguCat || (Array.isArray(n.categories) && n.categories.includes(teluguCat));
                return isCat &&
                       !resolvePostEditionState(n) &&
                       lastSentMap['general'] !== n.id &&
                       lastSentMap[catKey] !== n.id;
            };
            const catNews = rankedPool.find((n: any) => isMatchingUniversalCat(n) && isFreshFingerprint(n))
                || allNews.find((n: any) => isMatchingUniversalCat(n));

            if (!catNews) continue;

            const rawNotifTitle = catNews.notificationTitle || catNews.headline?.telugu || catNews.headline?.english || "";
            const cleanTitle = getCleanNotificationHeadline(rawNotifTitle);
            const imageUrl = catNews.thumbnailUrl || catNews.mediaUrl || "";
            const message = buildNewsMessage(
                catNews,
                cleanTitle,
                "general_news_v2",
                imageUrl,
                activeSlot.ttlMs,
                { topic: topicName },
                { badgeLabel: teluguCat }
            );
            pendingCategories.push({ teluguCat, topicName, catKey, catNews, cleanTitle, message });
        }

        const CAT_BATCH_SIZE = 10;
        for (let i = 0; i < pendingCategories.length; i += CAT_BATCH_SIZE) {
            const batch = pendingCategories.slice(i, i + CAT_BATCH_SIZE);
            await Promise.allSettled(
                batch.map(async ({ teluguCat, topicName, catKey, catNews, cleanTitle, message }) => {
                    try {
                        await sendFcmWithRetry(message);
                        updatedMap[catKey] = catNews.id;
                        recordFingerprint(catNews);
                        sentTopicsCount++;
                        if (!lastSentHeadline) {
                            lastSentHeadline = `${teluguCat}: ${cleanTitle}`;
                            lastSentNewsId = catNews.id;
                        }
                        logger.log(`[NOTIF] Category ${teluguCat}: newsId=${catNews.id}, topic=${topicName}`);
                    } catch (e: any) {
                        failedTopicsCount++;
                        logger.error(`[NOTIF] Error in category topic ${topicName}:`, e.message);
                    }
                })
            );
        }
    }

    // --- 4. All-36-Region Edition Topic Notifications (AP, TS, and all 34 Pan-India States & UTs) ---
    // Strictly isolates EVERY state (including AP vs TS) to its own edition_<lang>_<state> topic.
    const multiStateCfg = await loadMultiStateConfig(db);
    const activeNotifLangSet = new Set<string>(multiStateCfg.notificationLanguages);
    const activeExpansionCollections = EXPANSION_NEWS_COLLECTIONS.filter((colName) => {
        const lang = COLLECTION_TO_DEFAULT_LANG[colName];
        return activeNotifLangSet.has(lang);
    });

    const editionStatesToDispatch: StateCode[] = activeSlot.type === 'DISTRICT'
        ? ALL_STATE_CODES.filter((c) => c !== 'AP' && c !== 'TS')
        : ALL_STATE_CODES;
    const editionDocsByCollection = new Map<NewsCollectionName, any[]>();
    editionDocsByCollection.set('news', rankedPool);
    await Promise.all(
        activeExpansionCollections.map(async (colName) => {
            try {
                const snap = await db.collection(colName)
                    .where('approved', '==', true)
                    .where('timestamp', '>', sinceTime)
                    .orderBy('timestamp', 'desc')
                    .limit(35)
                    .get();
                const docs = snap.docs
                    .map((d) => ({ id: d.id, _collection: colName, ...d.data() }))
                    .filter((d: any) => d.notificationWorthy !== false);
                docs.sort((a: any, b: any) => calculateTrendingScore(b) - calculateTrendingScore(a));
                editionDocsByCollection.set(colName, docs);
            } catch (colErr: any) {
                logger.warn(`[NOTIF_EDITION] Bounded fetch skipped for ${colName}: ${colErr?.message}`);
                editionDocsByCollection.set(colName, []);
            }
        })
    );

    const pendingEditionDispatches: Array<{
        stateCode: StateCode;
        targetLang: string;
        targetCollection: NewsCollectionName;
        topicName: string;
        dedupKey: string;
        chosen: any;
        cleanHeadline: string;
        message: admin.messaging.Message;
    }> = [];

    for (const stateCode of editionStatesToDispatch) {
        const edition = EDITIONS[stateCode];
        const isApOrTs = stateCode === 'AP' || stateCode === 'TS';
        for (const targetLang of edition.supportedLanguages) {
            if (!activeNotifLangSet.has(targetLang) && !(isApOrTs && targetLang === 'te')) continue;
            const targetCollection = getCollectionForEdition(stateCode, targetLang);
            const pool = editionDocsByCollection.get(targetCollection) || [];
            if (pool.length === 0) continue;

            const topicName = getEditionTopic(stateCode, targetLang);
            const dedupKey = topicName;

            // Strictly isolate state-specific posts (NEVER send AP to TS or TS to AP, or any state's local news elsewhere);
            // fallback ONLY to truly national/universal posts in the same language (st === null or NATIONAL).
            const stateSpecific = pool.filter((n: any) => {
                const rawSt = String(n.stateCode || n.state || '').trim().toUpperCase();
                if (rawSt === 'NATIONAL' || n.isNationalBroadcast === true) return false;
                const st = resolvePostEditionState(n);
                return st === stateCode;
            });
            const universalSameLang = pool.filter((n: any) => {
                const rawSt = String(n.stateCode || n.state || '').trim().toUpperCase();
                if (rawSt === 'NATIONAL' || n.isNationalBroadcast === true) return true;
                const st = resolvePostEditionState(n);
                return !st;
            });
            const candidates = stateSpecific.length > 0 ? stateSpecific : universalSameLang;

            const chosen = candidates.find((n: any) => lastSentMap[dedupKey] !== n.id && isFreshFingerprint(n))
                || candidates.find((n: any) => lastSentMap[dedupKey] !== n.id);
            if (!chosen) continue;

            const localizedHeadline = chosen.notificationTitle || getLocalizedField(chosen.headline, targetLang);
            if (!localizedHeadline) continue;

            const cleanHeadline = getCleanNotificationHeadline(localizedHeadline);
            const rawImg = String(chosen.thumbnailUrl || chosen.mediaUrl || '').trim();
            const edgeProxiedImg = getEdgeProxiedImageUrl(rawImg) || '';

            const message = buildNewsMessage(
                { ...chosen, stateCode, language: targetLang, collectionName: targetCollection },
                cleanHeadline,
                activeSlot.type === 'DISTRICT' ? 'local_news_v2' : 'general_news_v2',
                edgeProxiedImg,
                activeSlot.ttlMs,
                { topic: topicName },
                {
                    slotTag: `alfa_${stateCode.toLowerCase()}_${targetLang}_${activeSlot.id}`,
                    badgeLabel: edition.nameNative || ''
                }
            );
            pendingEditionDispatches.push({
                stateCode,
                targetLang,
                targetCollection,
                topicName,
                dedupKey,
                chosen,
                cleanHeadline,
                message,
            });
        }
    }

    const FCM_BATCH_SIZE = 10;
    for (let i = 0; i < pendingEditionDispatches.length; i += FCM_BATCH_SIZE) {
        const batch = pendingEditionDispatches.slice(i, i + FCM_BATCH_SIZE);
        await Promise.allSettled(
            batch.map(async (item) => {
                try {
                    await sendFcmWithRetry(item.message);
                    updatedMap[item.dedupKey] = item.chosen.id;
                    recordFingerprint(item.chosen);
                    sentTopicsCount++;
                    if (!lastSentHeadline) {
                        lastSentHeadline = `[${item.stateCode}/${item.targetLang}] ${item.cleanHeadline}`;
                        lastSentNewsId = item.chosen.id;
                    }
                    logger.log(`[NOTIF_EDITION] Sent ${item.topicName}: newsId=${item.chosen.id}, col=${item.targetCollection}, slot=${activeSlot.id}`);
                } catch (edErr: any) {
                    failedTopicsCount++;
                    logger.error(`[NOTIF_EDITION] Failed topic ${item.topicName}:`, edErr?.message);
                }
            })
        );
    }

    if (allNews.length === 0 && sentTopicsCount === 0) {
        logger.log(`[NOTIF] No approved news found across any collection in last 24h. Exiting.`);
        return;
    }

    const runDurationMs = Date.now() - runStartedAt;
    const updatedRecentGeneral = Array.from(new Set(recentGeneralIds)).slice(0, 30);
    const updatedRecentFingerprints = Array.from(new Set(recentFingerprints)).slice(0, 200);

    await settingsRef.set({
        lastSentNewsIdMap: updatedMap,
        recentGeneralIds: updatedRecentGeneral,
        recentFingerprints: updatedRecentFingerprints,
        lastRunAt: admin.firestore.FieldValue.serverTimestamp(),
        lastScheduledSummary: {
            slotHour: istHour,
            slotMinute: istMinute,
            slotId: activeSlot.id,
            slotLabel: activeSlot.label,
            deliveryMode: 'HYBRID',
            sentTopicsCount,
            failedTopicsCount,
            durationMs: runDurationMs,
            candidateCount: allNews.length,
            headline: lastSentHeadline,
            newsId: lastSentNewsId,
            sentAt: admin.firestore.FieldValue.serverTimestamp()
        }
    }, { merge: true });

    // Update scheduled run record for monitoring
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
    await db.collection('settings').doc('notif_daily_scheduled').set({
        date: today,
        lastRunHour: istHour,
        lastRunSlotId: activeSlot.id,
        deliveryMode: 'HYBRID',
        sentTopicsCount,
        failedTopicsCount,
        durationMs: runDurationMs,
        lastRunAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).catch(() => {});
});

// ==========================================
// BREAKING / IMPORTANT NEWS INSTANT TRIGGER
// Statewide max 6/day (45m cooldown) | District max 3/day (30m per-district cooldown)
// Quiet Hours, Duplicates & Cooldowns are strictly validated BEFORE consuming daily quota!
// ==========================================
export async function dispatchBreakingNotification(postId: string, after: any, _before?: any): Promise<boolean> {
    const db = admin.firestore();
    const settingsRef = db.collection('settings').doc('notifications');
    const settingsDoc = await settingsRef.get().catch(() => null);
    const settingsData = settingsDoc?.exists ? settingsDoc.data() : {};

    const gate = evaluateBreakingGate({ postId, after, settingsData });
    if (!gate.allowed) {
        logger.log(`[BREAKING] Suppressed ${postId}: reason=${gate.reason} (topic=${gate.targetTopic}, age=${gate.ageHours.toFixed(1)}h)`);
        return false;
    }

    // All non-quota gates passed (Enabled, Eligible, Quality, Age, Quiet Hours, Duplicate, Per-Scope Cooldown).
    // Now atomically reserve daily quota slot — rollback if FCM send fails!
    const quotaReserved = await checkAndIncrementLimitAtomic(db, gate.limitDocName, gate.maxLimit);
    if (!quotaReserved && !gate.isLifeThreatening) {
        logger.log(`[BREAKING] Daily cap reached (${gate.limitDocName}, max ${gate.maxLimit}). Suppressing ${postId}`);
        return false;
    }

    const resolvedTopic = gate.targetTopic;
    const isLegacyAllUsers = resolvedTopic === 'all_users';
    const isLegacyDistrict = resolvedTopic.startsWith('district_');

    const rawNotifTitle = after.notificationTitle || getLocalizedField(after.headline, after.language) || (after.language && after.language !== 'te' ? "Breaking News" : "తాజా వార్త");
    const cleanBreaking = getCleanNotificationHeadline(rawNotifTitle);
    const imageUrl = after.thumbnailUrl || after.mediaUrl || "";

    try {
        const news = {
            id: postId,
            ...after,
            stateCode: gate.resolvedState || after.stateCode || "",
            district: gate.canonicalDistrict || after.district || ""
        };

        const message = buildNewsMessage(
            news,
            cleanBreaking,
            "breaking_news",
            imageUrl,
            1800000, // 30 min TTL
            { topic: resolvedTopic },
            {
                silent: false,
                isBreaking: true,
                badgeLabel: isLegacyDistrict && gate.canonicalDistrict ? gate.canonicalDistrict : ''
            }
        );
        await sendFcmWithRetry(message);
        if (resolvedTopic === 'news_lang_te') {
            // Backward-compatible delivery for older Telugu APKs still on `all_users` (National/Universal only — never AP/TS state news)
            await sendFcmWithRetry({ ...message, topic: 'all_users' }).catch((mirrorErr: any) => {
                logger.warn(`[BREAKING_MIRROR_WARN] Failed legacy all_users mirror for ${postId}:`, mirrorErr?.message);
            });
        }

        const lastSentMap = settingsData?.lastSentNewsIdMap || {};
        const recentGeneralIds: string[] = Array.isArray(settingsData?.recentGeneralIds) ? settingsData.recentGeneralIds : [];
        const recentFingerprints: string[] = Array.isArray(settingsData?.recentFingerprints) ? settingsData.recentFingerprints : [];
        const category = after.category || after.categories?.[0] || "";
        const catKey = getCategoryTopic(category) || (category ? `cat_${category}` : "");

        const updatedHistory: any = {
            ...lastSentMap,
            [resolvedTopic]: postId
        };
        if (isLegacyAllUsers) {
            updatedHistory['general'] = postId;
            if (catKey) {
                updatedHistory[catKey] = postId;
            }
        }

        const updatedRecentGeneral = isLegacyAllUsers
            ? [postId, ...recentGeneralIds.filter(id => id !== postId)].slice(0, 30)
            : recentGeneralIds;

        const fp = typeof after?.storyFingerprint === 'string' && !after.storyFingerprint.startsWith('gen_')
            ? after.storyFingerprint.trim()
            : '';
        const updatedFingerprints = fp
            ? [fp, ...recentFingerprints.filter(x => x !== fp)].slice(0, 200)
            : recentFingerprints;

        const nowMs = Date.now();
        const cooldownUpdate: Record<string, any> = {};
        if (isLegacyAllUsers) {
            cooldownUpdate.lastBreakingAt = admin.firestore.FieldValue.serverTimestamp();
            cooldownUpdate.lastStateBreakingAt = admin.firestore.FieldValue.serverTimestamp();
        } else if (isLegacyDistrict) {
            const existingDistrictCooldowns = { ...(settingsData?.lastDistrictBreakingAt || {}) };
            existingDistrictCooldowns[gate.districtSlug] = nowMs;
            cooldownUpdate.lastDistrictBreakingAt = existingDistrictCooldowns;
        } else {
            const existingEditionCooldowns = { ...(settingsData?.lastEditionBreakingAt || {}) };
            existingEditionCooldowns[resolvedTopic] = nowMs;
            cooldownUpdate.lastEditionBreakingAt = existingEditionCooldowns;
        }

        await settingsRef.set({
            lastSentNewsIdMap: updatedHistory,
            recentGeneralIds: updatedRecentGeneral,
            recentFingerprints: updatedFingerprints,
            ...cooldownUpdate,
            lastBreakingSummary: {
                newsId: postId,
                headline: cleanBreaking,
                topic: resolvedTopic,
                isStatewide: gate.isStatewide,
                district: gate.canonicalDistrict || "",
                sentAt: admin.firestore.FieldValue.serverTimestamp()
            }
        }, { merge: true });

        logger.log(`[BREAKING] ✅ Sent Hybrid FCM to ${resolvedTopic} for ${postId} (isStatewide=${gate.isStatewide}, tone=${gate.tone}, age=${gate.ageHours.toFixed(1)}h)`);
        return true;
    } catch (err: any) {
        if (quotaReserved) {
            await decrementLimitAtomic(db, gate.limitDocName);
        }
        logger.error(`[BREAKING_ERR] ${postId}:`, err.message);
        return false;
    }
}

// Note: Standalone onNewsPostApprovedNotify trigger was consolidated into the unified
// onNewsPostCreated / onNewsPostUpdated triggers in news_handler.ts to eliminate 5x trigger storms.

// ==========================================
// CATEGORY TOPIC NAME HELPER
// ==========================================
export function getCategoryTopic(category: string): string | null {
    return CATEGORY_TOPICS[category] || null;
}

