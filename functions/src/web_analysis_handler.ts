import * as admin from "firebase-admin";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import Parser from "rss-parser";
import * as cheerio from "cheerio";
import {
    DeepAnalysisDataPoint,
    DeepAnalysisLanguageContent,
    DeepAnalysisMeta,
    DeepAnalysisSection,
    DeepAnalysisSlot,
    DeepAnalysisSource,
    DeepAnalysisStance,
    EditorialAutomationConfig,
    EditorialAutomationRunLog,
    StateNewsOutlet,
} from "./types";
import {
    EDITIONS,
    LanguageCode,
    StateCode,
} from "./editions";
import {
    buildAnalysisDocId,
    buildIdempotencyKey,
    countWords,
    DEFAULT_EDITORIAL_AUTOMATION_CONFIG,
    estimateReadingTimeMinutes,
    getIstDateParts,
    getStanceLabels,
    getTargetPublishAtMsIst,
    INDIAN_STATE_CODES_28,
    isSafeExternalHttpUrl,
    isSimilarHeadline,
    mergeEditorialConfig,
    proxyEdgeImageUrl,
    sanitizePublicEditorialText,
    STATE_ANALYSIS_REGISTRY,
    StateAnalysisSourceSpec,
} from "./web_analysis_sources";
import { GoogleGenAI } from "@google/genai";
import {
    parseAIJson,
    REGION,
    TEXT_MODELS,
} from "./utils";
import { clearFeedInstanceCache } from "./feed_cache_api";

if (admin.apps.length === 0) {
    admin.initializeApp();
}

const db = admin.firestore();
const SETTINGS_DOC_PATH = "settings/auto_web_analysis";
const LOGS_COLLECTION = "web_analysis_logs";

const rssParser = new Parser({
    timeout: 9000,
    headers: {
        "User-Agent": "Mozilla/5.0 (compatible; AlfaNewsEditorialReader/1.0; +https://alfanews.app)",
        Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    },
});

const FREE_KEY_ATTEMPT_TIMEOUT_MS = 45000;
const FREE_MODEL_COOLDOWN_MS = 60 * 1000;
const MAX_AI_CALLS_PER_STATE = 5; // 1 grounding + 1 EN + max 1 EN expand + 1 native + max 1 native expand
const MAX_COOLDOWN_MAP_ENTRIES = 64;
const freeKeyModelCooldowns = new Map<string, number>();

export interface AiCallBudget {
    used: number;
    max: number;
}

/**
 * Scrubs any Gemini / Google API key patterns or active env secrets from logs & Firestore error strings.
 */
export function redactSecrets(input: unknown, env: NodeJS.ProcessEnv = process.env): string {
    let out = String(input ?? "");
    if (!out) return "";
    out = out.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED_KEY]");
    const secretNames = [
        "PAID_GEMINI_API_KEY",
        "GEMINI_API_KEY",
        "API_KEY",
        "GEMINI_API_KEY_1", "GEMINI_API_KEY_2", "GEMINI_API_KEY_3", "GEMINI_API_KEY_4",
        "GEMINI_API_KEY_5", "GEMINI_API_KEY_6", "GEMINI_API_KEY_7", "GEMINI_API_KEY_8",
        "FREE_GEMINI_API_KEY_1", "FREE_GEMINI_API_KEY_2", "FREE_GEMINI_API_KEY_3", "FREE_GEMINI_API_KEY_4",
        "FREE_GEMINI_API_KEY_5", "FREE_GEMINI_API_KEY_6", "FREE_GEMINI_API_KEY_7", "FREE_GEMINI_API_KEY_8",
    ];
    for (const name of secretNames) {
        const val = String(env[name] || "").replace(/^["']|["']$/g, "").trim();
        if (val.length >= 12 && out.includes(val)) {
            out = out.split(val).join("[REDACTED_KEY]");
        }
    }
    return out;
}

function pruneCooldownMap(): void {
    if (freeKeyModelCooldowns.size <= MAX_COOLDOWN_MAP_ENTRIES) return;
    const now = Date.now();
    for (const [key, until] of freeKeyModelCooldowns.entries()) {
        if (now >= until) freeKeyModelCooldowns.delete(key);
    }
    if (freeKeyModelCooldowns.size > MAX_COOLDOWN_MAP_ENTRIES) {
        const oldestKey = freeKeyModelCooldowns.keys().next().value;
        if (oldestKey) freeKeyModelCooldowns.delete(oldestKey);
    }
}

/**
 * Returns ONLY explicitly free-tier Gemini API keys (1..8).
 * Strictly excludes PAID_GEMINI_API_KEY and generic GEMINI_API_KEY / API_KEY env vars
 * so this pipeline can NEVER incur paid API charges even if PAID_FALLBACK_ENABLED=true globally.
 */
export function getFreeOnlyApiKeys(env: NodeJS.ProcessEnv = process.env): string[] {
    const clean = (v?: string) => String(v || "").replace(/^["']|["']$/g, "").trim();
    const paidKey = clean(env.PAID_GEMINI_API_KEY);
    const rawKeys = [
        env.GEMINI_API_KEY_1 || env.FREE_GEMINI_API_KEY_1,
        env.GEMINI_API_KEY_2 || env.FREE_GEMINI_API_KEY_2,
        env.GEMINI_API_KEY_3 || env.FREE_GEMINI_API_KEY_3,
        env.GEMINI_API_KEY_4 || env.FREE_GEMINI_API_KEY_4,
        env.GEMINI_API_KEY_5 || env.FREE_GEMINI_API_KEY_5,
        env.GEMINI_API_KEY_6 || env.FREE_GEMINI_API_KEY_6,
        env.GEMINI_API_KEY_7 || env.FREE_GEMINI_API_KEY_7,
        env.GEMINI_API_KEY_8 || env.FREE_GEMINI_API_KEY_8,
    ];
    return Array.from(new Set(rawKeys.map(clean).filter((k) => k.length > 10 && (!paidKey || k !== paidKey))));
}

async function runWithFreeKeysOnly<T>(
    operation: (ai: GoogleGenAI, modelName: string) => Promise<T>,
    customModels?: string[],
    budget?: AiCallBudget
): Promise<T> {
    if (budget && budget.used >= budget.max) {
        throw new Error(`Per-state AI call cap reached (${budget.used}/${budget.max}). Stopping to prevent loops or quota burn.`);
    }
    const freeKeys = getFreeOnlyApiKeys();
    if (freeKeys.length === 0) {
        throw new Error("No free Gemini API keys configured (FREE_GEMINI_API_KEY_1..8 / GEMINI_API_KEY_1..8). Paid keys are strictly blocked.");
    }
    if (budget) budget.used++;

    pruneCooldownMap();
    const models = customModels && customModels.length > 0 ? customModels : TEXT_MODELS;
    const maxAttempts = Math.min(8, Math.max(4, freeKeys.length * 2));
    let attempts = 0;
    let lastError: any = null;

    for (let k = 0; k < freeKeys.length; k++) {
        const key = freeKeys[k];
        const ai = new GoogleGenAI({ apiKey: key });

        for (const modelName of models) {
            if (attempts >= maxAttempts) break;
            const cooldownKey = `${k}:${modelName}`;
            const cooldownUntil = freeKeyModelCooldowns.get(cooldownKey) || 0;
            if (Date.now() < cooldownUntil) continue;

            attempts++;
            let timer: NodeJS.Timeout | undefined;
            try {
                const opPromise = operation(ai, modelName);
                const timeoutPromise = new Promise<never>((_, reject) => {
                    timer = setTimeout(() => reject(new Error(`Free AI timeout after ${FREE_KEY_ATTEMPT_TIMEOUT_MS}ms`)), FREE_KEY_ATTEMPT_TIMEOUT_MS);
                });
                const result = await Promise.race([opPromise, timeoutPromise]);
                if (result !== null && result !== undefined) {
                    return result;
                }
            } catch (err: any) {
                lastError = new Error(redactSecrets(err?.message || err || "Unknown AI error"));
                const msg = lastError.message;
                if (/429|RESOURCE_EXHAUSTED|quota|rate/i.test(msg)) {
                    freeKeyModelCooldowns.set(cooldownKey, Date.now() + FREE_MODEL_COOLDOWN_MS);
                }
            } finally {
                if (timer) clearTimeout(timer);
            }
        }
        if (attempts >= maxAttempts) break;
    }

    throw lastError || new Error("Free Gemini API key quota exhausted for this wave. Skipping without using paid keys.");
}

interface CandidateStory {
    title: string;
    url: string;
    snippet: string;
    sourceName: string;
    sourceDomain: string;
    publishedAtMs: number;
    imageUrl?: string;
    isOfficialGov?: boolean;
}

export interface EventCluster {
    representativeTitle: string;
    articles: CandidateStory[];
    distinctDomains: string[];
    curatedOutletCount: number;
    morningStoryCount: number;
    publicInterestScore: number;
    sharedKeywords: string[];
}

const EVENT_STOPWORDS = new Set([
    "the", "and", "for", "with", "from", "that", "this", "into", "over", "after", "under", "amid", "says", "said",
    "new", "news", "latest", "today", "live", "update", "updates", "india", "indian", "state", "govt", "government",
    "chief", "minister", "cm", "pm", "will", "has", "have", "been", "are", "was", "were", "its", "his", "her",
    "their", "about", "more", "than", "also", "all", "two", "three", "out", "off", "how", "why", "what", "who",
    "when", "where", "here", "over", "near", "amid", "announces", "announced", "report", "reports", "ahead", "plan",
    "plans", "asks", "urges", "slams", "hits", "gets", "set", "sets", "may", "can", "could", "would",
]);

const HIGH_PUBLIC_INTEREST_REGEX = /\b(budget|scheme|welfare|subsidy|pension|ration|housing|infrastructure|highway|expressway|metro|rail|railway|airport|port|bridge|irrigation|dam|canal|river|water|power|electricity|tariff|solar|agriculture|farmer|farmers|msp|crop|fertilizer|drought|flood|cyclone|rain|education|school|college|university|exam|student|scholarship|health|hospital|clinic|medical|vaccine|jobs|recruitment|employment|unemployment|salary|pay|wage|industry|investment|factory|startup|gdp|tax|gst|inflation|price|police|court|high court|supreme court|verdict|bill|act|law|policy|cabinet|assembly|parliament|election|poll|audit|cag|tender|contract|scam|irregularities|compensation|relief|traffic|pollution|sanitation|municipal|panchayat)\b/i;

const LOW_PUBLIC_INTEREST_REGEX = /\b(celebrity|bigg boss|trailer|teaser|box office|movie review|ott release|gossip|affair|wedding pics|viral video|horoscope|astrology|rashifal|zodiac|fantasy team|dream11|live score|ipl auction|discount|amazon sale|flipkart sale|fashion tips|recipe)\b/i;

function extractEventKeywords(text: string, stateNameEn: string): string[] {
    const stateTokens = new Set(
        String(stateNameEn || "").toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length >= 2)
    );
    const tokens = String(text || "")
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]+/gu, " ")
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !EVENT_STOPWORDS.has(t) && !stateTokens.has(t));
    return Array.from(new Set(tokens));
}

export function computePublicInterestScore(title: string, snippet: string = ""): number {
    const combined = `${title || ""} ${snippet || ""}`;
    if (LOW_PUBLIC_INTEREST_REGEX.test(combined)) return -5;
    const matches = combined.match(new RegExp(HIGH_PUBLIC_INTEREST_REGEX.source, "gi")) || [];
    const uniqueHits = new Set(matches.map((m) => m.toLowerCase())).size;
    return Math.min(12, uniqueHits * 2 + (/\b(crore|lakh|percent|%|rs\.?|₹|billion|million)\b/i.test(combined) ? 2 : 0));
}

/**
 * Clusters candidate articles covering the SAME news event across multiple distinct media outlets.
 * Prioritizes: (1) 2–3+ distinct outlets reporting the same event, (2) curated state outlets,
 * (3) today morning-to-now freshness (IST), and (4) public-interest / citizen-impact relevance.
 */
export function clusterSameEventStories(
    items: CandidateStory[],
    stateNameEn: string,
    curatedDomains: string[],
    morningCutoffMs: number
): EventCluster[] {
    const curatedSet = new Set(curatedDomains.map((d) => d.toLowerCase().replace(/^www\./, "")));
    const filtered = items.filter((it) => computePublicInterestScore(it.title, it.snippet) >= 0);
    const pool = filtered.length > 0 ? filtered : items;

    type WorkingCluster = {
        articles: CandidateStory[];
        tokenSets: Array<Set<string>>;
        keywordFreq: Map<string, number>;
    };

    const clusters: WorkingCluster[] = [];

    for (const item of pool) {
        const kw = extractEventKeywords(`${item.title} ${item.snippet.slice(0, 140)}`, stateNameEn);
        const itemSet = new Set(kw);
        let bestIdx = -1;
        let bestScore = 0;

        for (let i = 0; i < clusters.length; i++) {
            const cl = clusters[i];
            for (const existingSet of cl.tokenSets) {
                let overlap = 0;
                for (const tok of itemSet) {
                    if (existingSet.has(tok)) overlap++;
                }
                const union = itemSet.size + existingSet.size - overlap;
                const jaccard = union > 0 ? overlap / union : 0;
                if (overlap >= 2 && (jaccard >= 0.22 || overlap >= 3)) {
                    const matchScore = jaccard + overlap * 0.05;
                    if (matchScore > bestScore) {
                        bestScore = matchScore;
                        bestIdx = i;
                    }
                }
            }
        }

        if (bestIdx >= 0) {
            const target = clusters[bestIdx];
            const domain = (item.sourceDomain || extractDomain(item.url)).toLowerCase();
            const alreadySameDomain = target.articles.some(
                (a) => (a.sourceDomain || extractDomain(a.url)).toLowerCase() === domain && isSimilarHeadline(a.title, item.title, 0.72)
            );
            if (!alreadySameDomain) {
                target.articles.push(item);
                target.tokenSets.push(itemSet);
                for (const tok of itemSet) {
                    target.keywordFreq.set(tok, (target.keywordFreq.get(tok) || 0) + 1);
                }
            }
        } else {
            const freq = new Map<string, number>();
            for (const tok of itemSet) freq.set(tok, 1);
            clusters.push({
                articles: [item],
                tokenSets: [itemSet],
                keywordFreq: freq,
            });
        }
    }

    const scored: EventCluster[] = clusters.map((cl) => {
        const distinctDomains = Array.from(
            new Set(cl.articles.map((a) => (a.sourceDomain || extractDomain(a.url)).toLowerCase()).filter(Boolean))
        );
        const curatedOutletCount = distinctDomains.filter((d) =>
            Array.from(curatedSet).some((cd) => d === cd || d.endsWith(`.${cd}`) || cd.endsWith(`.${d}`))
        ).length;
        const morningStoryCount = cl.articles.filter((a) => (a.publishedAtMs || 0) >= morningCutoffMs).length;
        const publicInterestScore = Math.max(...cl.articles.map((a) => computePublicInterestScore(a.title, a.snippet)));
        const sharedKeywords = Array.from(cl.keywordFreq.entries())
            .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
            .map(([tok]) => tok)
            .slice(0, 6);

        const representative = [...cl.articles].sort((a, b) => {
            const aCur = curatedSet.has((a.sourceDomain || "").toLowerCase()) ? 1 : 0;
            const bCur = curatedSet.has((b.sourceDomain || "").toLowerCase()) ? 1 : 0;
            if (aCur !== bCur) return bCur - aCur;
            return (b.publishedAtMs || 0) - (a.publishedAtMs || 0);
        })[0];

        return {
            representativeTitle: representative?.title || "",
            articles: cl.articles,
            distinctDomains,
            curatedOutletCount,
            morningStoryCount,
            publicInterestScore,
            sharedKeywords,
        };
    });

    scored.sort((a, b) => {
        // 1. Strongly prefer events corroborated by 2-3+ distinct media outlets
        const aMulti = a.distinctDomains.length >= 2 ? 1 : 0;
        const bMulti = b.distinctDomains.length >= 2 ? 1 : 0;
        if (aMulti !== bMulti) return bMulti - aMulti;
        if (a.distinctDomains.length !== b.distinctDomains.length) {
            return b.distinctDomains.length - a.distinctDomains.length;
        }
        // 2. Prefer events covered by today's morning news
        const aMorning = a.morningStoryCount > 0 ? 1 : 0;
        const bMorning = b.morningStoryCount > 0 ? 1 : 0;
        if (aMorning !== bMorning) return bMorning - aMorning;
        // 3. Prefer events covered by more curated prominent state outlets
        if (a.curatedOutletCount !== b.curatedOutletCount) return b.curatedOutletCount - a.curatedOutletCount;
        // 4. Prefer stronger public interest / impact score
        if (a.publicInterestScore !== b.publicInterestScore) return b.publicInterestScore - a.publicInterestScore;
        // 5. Tie-break by newest timestamp
        const aLatest = Math.max(...a.articles.map((x) => x.publishedAtMs || 0));
        const bLatest = Math.max(...b.articles.map((x) => x.publishedAtMs || 0));
        return bLatest - aLatest;
    });

    return scored;
}

function getMorningStartIstMs(dateKey: string): number {
    // 00:00 IST = previous day 18:30 UTC
    const [y, m, d] = dateKey.split("-").map(Number);
    if (!y || !m || !d) return Date.now() - 18 * 60 * 60 * 1000;
    const midnightIstUtc = Date.UTC(y, m - 1, d, 0, 0, 0) - 5.5 * 60 * 60 * 1000;
    return midnightIstUtc;
}

interface GeneratedLanguageDraft {
    headline: string;
    deck: string;
    topicCategory?: string;
    stance?: DeepAnalysisStance;
    keyTakeaways: string[];
    sections: DeepAnalysisSection[];
    dataPoints: DeepAnalysisDataPoint[];
    editorialVerdict: string;
    stakeholderImpact: string[];
    tags?: string[];
    entities?: {
        people?: string[];
        organizations?: string[];
        locations?: string[];
    };
}

function getDb() {
    return admin.firestore();
}

async function isCallerAdminOrEditor(auth: any): Promise<boolean> {
    if (!auth || !auth.uid) return false;
    const email = String(auth.token?.email || "").toLowerCase();
    if (email === "alfanews0861@gmail.com") return true;
    try {
        const userSnap = await db.collection("users").doc(auth.uid).get();
        const role = String(userSnap.data()?.role || "").toUpperCase();
        return ["ADMIN", "EDITOR", "NEWS_DESK", "SUPER_ADMIN", "4", "4.0", "5", "5.0", "6", "6.0", "7", "7.0"].includes(role);
    } catch {
        return false;
    }
}

export async function loadEditorialAutomationConfig(): Promise<EditorialAutomationConfig> {
    try {
        const snap = await getDb().doc(SETTINGS_DOC_PATH).get();
        if (!snap.exists) {
            return { ...DEFAULT_EDITORIAL_AUTOMATION_CONFIG };
        }
        return mergeEditorialConfig(snap.data());
    } catch (err: any) {
        console.warn("[WEB_ANALYSIS_CFG] Failed to read config, using defaults:", err?.message || err);
        return { ...DEFAULT_EDITORIAL_AUTOMATION_CONFIG };
    }
}

async function fetchWithTimeout(url: string, timeoutMs = 6500): Promise<Response | null> {
    if (!isSafeExternalHttpUrl(url)) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            method: "GET",
            redirect: "follow",
            signal: controller.signal,
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            },
        });
        if (!res.ok) return null;
        if (res.url && !isSafeExternalHttpUrl(res.url)) return null;
        return res;
    } catch {
        return null;
    } finally {
        clearTimeout(timer);
    }
}

function stripHtmlTags(raw?: string | null): string {
    if (!raw) return "";
    return raw.replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}

function extractDomain(rawUrl: string): string {
    try {
        return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
        return "";
    }
}

function buildGoogleNewsRssUrl(query: string, spec: StateAnalysisSourceSpec): string {
    const encoded = encodeURIComponent(query);
    return `https://news.google.com/rss/search?q=${encoded}+when:1d&hl=${encodeURIComponent(spec.googleNewsHl)}&gl=${encodeURIComponent(spec.googleNewsGl)}&ceid=${encodeURIComponent(spec.googleNewsCeid)}`;
}

async function fetchRssCandidates(
    rssUrl: string,
    defaultSourceName: string,
    defaultDomain: string,
    maxItems = 8
): Promise<CandidateStory[]> {
    if (!isSafeExternalHttpUrl(rssUrl)) return [];
    try {
        const feed = await rssParser.parseURL(rssUrl);
        const items = Array.isArray(feed?.items) ? feed.items.slice(0, maxItems) : [];
        const results: CandidateStory[] = [];
        for (const item of items) {
            const rawTitle = String(item?.title || "").trim();
            const link = String(item?.link || "").trim();
            if (!rawTitle || !isSafeExternalHttpUrl(link)) continue;
            const cleanTitle = rawTitle.replace(/\s+-\s+[^-]{2,40}$/, "").trim() || rawTitle;
            const snippet = stripHtmlTags(item?.contentSnippet || item?.content || "").slice(0, 320);
            const pubMs = item?.pubDate ? Date.parse(item.pubDate) : Date.now();
            const sourceName = String((item as any)?.source || defaultSourceName || "").trim().slice(0, 60) || defaultSourceName;
            results.push({
                title: cleanTitle,
                url: link,
                snippet,
                sourceName,
                sourceDomain: defaultDomain || extractDomain(link),
                publishedAtMs: Number.isFinite(pubMs) ? pubMs : Date.now(),
            });
        }
        return results;
    } catch {
        return [];
    }
}

async function extractOgImageAndSnippet(url: string): Promise<{ imageUrl?: string; snippet?: string }> {
    const res = await fetchWithTimeout(url, 5500);
    if (!res) return {};
    const cType = String(res.headers.get("content-type") || "").toLowerCase();
    if (!cType.includes("html")) return {};
    try {
        const fullText = await res.text();
        const html = fullText.slice(0, 260_000);
        const $ = cheerio.load(html);
        const rawOgImg =
            $('meta[property="og:image"]').attr("content") ||
            $('meta[name="twitter:image"]').attr("content") ||
            $('meta[property="og:image:secure_url"]').attr("content") ||
            "";
        const imageUrl = rawOgImg && isSafeExternalHttpUrl(rawOgImg) ? rawOgImg.trim() : undefined;
        const rawDesc =
            $('meta[property="og:description"]').attr("content") ||
            $('meta[name="description"]').attr("content") ||
            "";
        const snippet = stripHtmlTags(rawDesc).slice(0, 350) || undefined;
        return { imageUrl, snippet };
    } catch {
        return {};
    }
}

async function loadRecentStateHeadlines(stateCode: StateCode, collectionName: string): Promise<string[]> {
    try {
        const cutoffMs = Date.now() - 48 * 60 * 60 * 1000;
        const snap = await db
            .collection(LOGS_COLLECTION)
            .where("stateCode", "==", stateCode)
            .where("createdAt", ">=", cutoffMs)
            .orderBy("createdAt", "desc")
            .limit(6)
            .get();
        const headlines: string[] = [];
        for (const d of snap.docs) {
            const data = d.data() || {};
            if (data.status === "published") {
                if (data.headlineEn) headlines.push(String(data.headlineEn));
                if (data.headlineNative) headlines.push(String(data.headlineNative));
            }
        }
        return headlines;
    } catch {
        // Fallback: bounded direct lookup on the state's news collection without composite index requirement
        try {
            const snap = await db
                .collection(collectionName)
                .where("articleFormat", "==", "deep_analysis")
                .limit(12)
                .get();
            return snap.docs
                .filter((d: any) => String(d.data()?.stateCode || "").toUpperCase() === stateCode)
                .flatMap((d: any) => {
                    const h = d.data()?.headline || {};
                    return [h.english, h.local, h.telugu].filter(Boolean).map(String);
                });
        } catch {
            return [];
        }
    }
}

async function researchStateCandidates(
    spec: StateAnalysisSourceSpec,
    outlets: StateNewsOutlet[],
    customTopics: string[],
    recentHeadlines: string[],
    dateKey: string
): Promise<{
    candidates: CandidateStory[];
    topCluster: EventCluster | null;
    officialDocs: CandidateStory[];
}> {
    const topicBoost = customTopics.length > 0 ? ` ${customTopics.slice(0, 3).join(" OR ")}` : "";
    const broadQuery = `${spec.nameEn} ${topicBoost || "government policy budget infrastructure agriculture education health welfare"}`;
    const broadRssUrl = buildGoogleNewsRssUrl(broadQuery, spec);

    const tasks: Promise<CandidateStory[]>[] = [
        fetchRssCandidates(broadRssUrl, "Google News India", "news.google.com", 14),
    ];

    for (const outlet of outlets.slice(0, 3)) {
        const outletRss = outlet.rssUrl && isSafeExternalHttpUrl(outlet.rssUrl)
            ? outlet.rssUrl
            : buildGoogleNewsRssUrl(`site:${outlet.domain} ${spec.nameEn}`, spec);
        tasks.push(fetchRssCandidates(outletRss, outlet.name, outlet.domain, 8));
    }

    const settled = await Promise.allSettled(tasks);
    const allFresh: CandidateStory[] = [];
    for (const res of settled) {
        if (res.status !== "fulfilled") continue;
        for (const item of res.value) {
            if (recentHeadlines.some((rh) => isSimilarHeadline(rh, item.title, 0.42))) {
                continue;
            }
            allFresh.push(item);
        }
    }

    const morningCutoffMs = getMorningStartIstMs(dateKey);
    const curatedDomains = outlets.map((o) => o.domain);
    const clusters = clusterSameEventStories(allFresh, spec.nameEn, curatedDomains, morningCutoffMs);
    const topCluster = clusters[0] || null;

    // Prioritized list: start with ALL stories from the winning multi-outlet cluster, then top remaining stories
    const prioritized: CandidateStory[] = [];
    const seenUrls = new Set<string>();
    const addUnique = (c: CandidateStory) => {
        if (seenUrls.has(c.url)) return;
        seenUrls.add(c.url);
        prioritized.push(c);
    };
    if (topCluster) {
        for (const a of topCluster.articles.slice(0, 6)) addUnique(a);
    }
    for (const cl of clusters.slice(1, 6)) {
        if (cl.articles[0]) addUnique(cl.articles[0]);
    }
    const top = prioritized.slice(0, 10);

    // Free official Central & State government document lookup (PIB / .gov.in / .nic.in) — ₹0 cost, max 2 RSS queries
    const officialDocs = await fetchOfficialGovDocsForCluster(spec, topCluster);

    // Enrich top 3 cluster candidates + top 1 official doc with OG image/snippet (bounded timeout, non-blocking)
    await Promise.allSettled([
        ...top.slice(0, 3).map(async (c) => {
            const meta = await extractOgImageAndSnippet(c.url);
            if (meta.imageUrl && !c.imageUrl) c.imageUrl = meta.imageUrl;
            if (meta.snippet && meta.snippet.length > c.snippet.length) c.snippet = meta.snippet;
        }),
        ...officialDocs.slice(0, 1).map(async (doc) => {
            const meta = await extractOgImageAndSnippet(doc.url);
            if (meta.snippet && meta.snippet.length > doc.snippet.length) doc.snippet = meta.snippet;
        }),
    ]);

    return { candidates: top, topCluster, officialDocs };
}

async function fetchOfficialGovDocsForCluster(
    spec: StateAnalysisSourceSpec,
    cluster: EventCluster | null
): Promise<CandidateStory[]> {
    const keywords = (cluster?.sharedKeywords || []).slice(0, 4).join(" ");
    const queries: string[] = [];
    if (keywords) {
        queries.push(`(${keywords}) "${spec.nameEn}" (site:pib.gov.in OR site:gov.in OR site:nic.in)`);
    }
    queries.push(`"${spec.nameEn}" (site:pib.gov.in OR site:gov.in OR site:nic.in) (policy OR scheme OR budget OR cabinet OR notification OR report)`);

    const results: CandidateStory[] = [];
    const seenUrls = new Set<string>();
    for (const q of queries.slice(0, 2)) {
        const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}+when:7d&hl=en-IN&gl=IN&ceid=IN:en`;
        const items = await fetchRssCandidates(rssUrl, "Official Government Source", "gov.in", 4);
        for (const it of items) {
            if (seenUrls.has(it.url)) continue;
            const host = extractDomain(it.url);
            const looksGov = /(?:^|\.)(?:gov\.in|nic\.in|pib\.gov\.in)$/.test(host) || /\b(pib|ministry|government|department|gazette|nic)\b/i.test(`${it.sourceName} ${it.title}`);
            if (!looksGov) continue;
            seenUrls.add(it.url);
            results.push({
                ...it,
                isOfficialGov: true,
                sourceDomain: host || it.sourceDomain,
            });
            if (results.length >= 4) return results;
        }
        if (results.length >= 2) break;
    }
    return results;
}

/**
 * Gathers verified factual context and cross-checks media outlet claims against Central/State official documents
 * via free-tier Gemini with Google Search grounding (strictly bounded to 1 call in budget).
 * Gracefully degrades to clustered multi-source RSS + official doc dossier if grounding is unavailable on free keys.
 */
async function gatherGroundedFactsBrief(
    spec: StateAnalysisSourceSpec,
    outlets: StateNewsOutlet[],
    candidates: CandidateStory[],
    topCluster: EventCluster | null,
    officialDocs: CandidateStory[],
    budget: AiCallBudget
): Promise<{ brief: string; groundedSources: DeepAnalysisSource[]; selectedHeadlineHint: string }> {
    const clusterLines = topCluster && topCluster.articles.length > 0
        ? topCluster.articles.slice(0, 5).map((c, i) =>
            `${i + 1}. [${c.sourceName} | ${c.sourceDomain}] ${c.title}${c.snippet ? ` — ${c.snippet}` : ""}`
        ).join("\n")
        : candidates.slice(0, 6).map((c, i) =>
            `${i + 1}. [${c.sourceName}] ${c.title}${c.snippet ? ` — ${c.snippet}` : ""}`
        ).join("\n");

    const officialLines = officialDocs.length > 0
        ? officialDocs.map((d, i) =>
            `${i + 1}. [OFFICIAL: ${d.sourceName} | ${d.sourceDomain}] ${d.title}${d.snippet ? ` — ${d.snippet}` : ""}`
        ).join("\n")
        : "No direct .gov.in/.nic.in/pib.gov.in RSS hits returned — actively search official Central and State government press releases, budgets, PIB notes, ministry dashboards, Assembly/Parliament replies, or CAG/court records via Google Search.";

    const outletNames = outlets.map((o) => `${o.name} (${o.domain})`).join(", ");
    const clusterNote = topCluster && topCluster.distinctDomains.length >= 2
        ? `MULTI-OUTLET CLUSTER CONFIRMED (${topCluster.distinctDomains.length} distinct outlets covering the same event: ${topCluster.distinctDomains.join(", ")}). Focus strictly on this event unless official verification shows it is false/trivial.`
        : `Focus on today's highest-impact public-interest event from morning onwards in ${spec.nameEn}, cross-checking across ${outletNames}.`;

    const prompt = `You are a senior bureau chief conducting a multi-source investigative brief for ${spec.nameEn}, India.
${clusterNote}

Media reports covering this event (morning to now):
${clusterLines || `Identify today's most important public-interest news event in ${spec.nameEn}, India.`}

Official Central/State Government Documents found:
${officialLines}

Task:
1. Verify this ONE major public-interest story in ${spec.nameEn} (NO celebrity gossip, NO trivial crime blurbs, NO unverified rumors).
2. Use Google Search to locate additional verified facts, Central/State official documents (PIB, ministry releases, state gazettes, budget numbers, CAG/audit reports, court orders), exact dates, amounts, percentages, and government vs opposition statements.
3. Explicitly map OUTLET CLAIMS vs OFFICIAL FACTS: note what each named outlet emphasized/claimed AND how official government figures confirm, add nuance to, or contradict those claims.
4. Decide whether verified evidence warrants a STRONG POSITIVE (measurable delivery/progress) stance or a STRONG NEGATIVE (verified delay/failure/policy flaw/public hardship) stance.
5. Respond with a crisp factual research dossier in English (450–600 words):
   - SELECTED TOPIC
   - MULTI-SOURCE COVERAGE SUMMARY (Outlet A vs Outlet B vs Outlet C)
   - OFFICIAL CENTRAL/STATE GOVERNMENT DATA & DOCUMENTS (with exact numbers/dates)
   - CLAIMS VS VERIFIED FACTS (direct comparison points)
   - STANCE (positive or negative) + WHY
   - STAKEHOLDER IMPACT`;

    try {
        const res = await runWithFreeKeysOnly(async (ai, modelName) => {
            const response = await ai.models.generateContent({
                model: modelName,
                contents: prompt,
                config: {
                    tools: [{ googleSearch: {} }],
                    temperature: 0.2,
                    maxOutputTokens: 2048,
                },
            } as any);
            const text = String(response?.text || response?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
            if (!text) return null;
            const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
            const groundedSources: DeepAnalysisSource[] = [];
            for (const ch of chunks) {
                const uri = String(ch?.web?.uri || "").trim();
                const title = String(ch?.web?.title || "").trim();
                if (!isSafeExternalHttpUrl(uri)) continue;
                const domain = extractDomain(uri);
                groundedSources.push({
                    name: title || domain || "Verified Source",
                    domain: domain || "web",
                    url: uri,
                    title: title || undefined,
                });
                if (groundedSources.length >= 6) break;
            }
            return { brief: text, groundedSources };
        }, TEXT_MODELS, budget);

        if (res?.brief) {
            const firstTopicLine = res.brief.match(/SELECTED TOPIC[:\s-]+(.+)/i)?.[1]?.trim() || "";
            return {
                brief: res.brief,
                groundedSources: res.groundedSources || [],
                selectedHeadlineHint: firstTopicLine,
            };
        }
    } catch (err: any) {
        console.warn(`[WEB_ANALYSIS_GROUNDING] ${spec.stateCode} fallback to RSS+Official dossier:`, redactSecrets(err?.message || err));
    }

    return {
        brief: `MULTI-OUTLET REPORTS:\n${clusterLines}\n\nOFFICIAL GOVERNMENT DOCUMENTS:\n${officialLines}`,
        groundedSources: [],
        selectedHeadlineHint: topCluster?.representativeTitle || candidates[0]?.title || "",
    };
}

function normalizeSections(rawSections: any, lang: string): DeepAnalysisSection[] {
    if (!Array.isArray(rawSections)) return [];
    return rawSections
        .map((s, idx) => {
            const heading = sanitizePublicEditorialText(String(s?.heading || s?.title || "").trim(), lang);
            const rawParas = Array.isArray(s?.paragraphs)
                ? s.paragraphs
                : typeof s?.body === "string"
                    ? s.body.split(/\n\s*\n/)
                    : [];
            const paragraphs = rawParas
                .map((p: any) => sanitizePublicEditorialText(String(p || "").trim(), lang))
                .filter((p: string) => p.length > 0);
            const subpoints = Array.isArray(s?.subpoints)
                ? s.subpoints.map((pt: any) => sanitizePublicEditorialText(String(pt || "").trim(), lang)).filter(Boolean).slice(0, 6)
                : [];
            if (!heading || paragraphs.length === 0) return null;
            return {
                id: `sec-${idx + 1}`,
                heading,
                paragraphs,
                ...(subpoints.length > 0 ? { subpoints } : {}),
            } as DeepAnalysisSection;
        })
        .filter((s): s is DeepAnalysisSection => Boolean(s));
}

function normalizeDataPoints(rawPoints: any, lang: string): DeepAnalysisDataPoint[] {
    if (!Array.isArray(rawPoints)) return [];
    return rawPoints
        .map((dp) => {
            const label = sanitizePublicEditorialText(String(dp?.label || "").trim(), lang);
            const value = sanitizePublicEditorialText(String(dp?.value || "").trim(), lang);
            const context = sanitizePublicEditorialText(String(dp?.context || "").trim(), lang);
            const source = dp?.source ? sanitizePublicEditorialText(String(dp.source).trim(), lang) : undefined;
            if (!label || !value) return null;
            return { label, value, context: context || "", ...(source ? { source } : {}) };
        })
        .filter((dp): dp is DeepAnalysisDataPoint => Boolean(dp))
        .slice(0, 8);
}

function buildPlainTextFromAnalysis(langContent: DeepAnalysisLanguageContent): string {
    const parts: string[] = [];
    if (langContent.deck) parts.push(langContent.deck);
    if (langContent.keyTakeaways.length > 0) {
        parts.push(langContent.keyTakeaways.map((k) => `• ${k}`).join("\n"));
    }
    for (const sec of langContent.sections) {
        parts.push(sec.heading);
        for (const p of sec.paragraphs) parts.push(p);
        if (sec.subpoints && sec.subpoints.length > 0) {
            parts.push(sec.subpoints.map((pt) => `• ${pt}`).join("\n"));
        }
    }
    if (langContent.editorialVerdict) {
        parts.push(langContent.editorialVerdict);
    }
    return parts.join("\n\n");
}

function computeDraftWordCount(draft: GeneratedLanguageDraft): number {
    const blob = [
        draft.headline,
        draft.deck,
        ...(draft.keyTakeaways || []),
        ...(draft.sections || []).flatMap((s) => [s.heading, ...(s.paragraphs || []), ...(s.subpoints || [])]),
        draft.editorialVerdict,
        ...(draft.stakeholderImpact || []),
    ].join(" ");
    return countWords(blob);
}

function finalizeLanguageContent(draft: GeneratedLanguageDraft, lang: string): DeepAnalysisLanguageContent {
    const headline = sanitizePublicEditorialText(draft.headline, lang);
    const deck = sanitizePublicEditorialText(draft.deck, lang);
    const keyTakeaways = (draft.keyTakeaways || [])
        .map((k) => sanitizePublicEditorialText(k, lang))
        .filter(Boolean)
        .slice(0, 6);
    const sections = normalizeSections(draft.sections, lang);
    const dataPoints = normalizeDataPoints(draft.dataPoints, lang);
    const editorialVerdict = sanitizePublicEditorialText(draft.editorialVerdict, lang);
    const stakeholderImpact = (draft.stakeholderImpact || [])
        .map((s) => sanitizePublicEditorialText(s, lang))
        .filter(Boolean)
        .slice(0, 6);

    const wc = countWords(
        [
            headline,
            deck,
            ...keyTakeaways,
            ...sections.flatMap((s) => [s.heading, ...s.paragraphs, ...(s.subpoints || [])]),
            ...dataPoints.map((d) => `${d.label} ${d.value} ${d.context}`),
            editorialVerdict,
            ...stakeholderImpact,
        ].join(" ")
    );

    return {
        lang,
        headline,
        deck,
        keyTakeaways,
        sections,
        dataPoints,
        editorialVerdict,
        ...(stakeholderImpact.length > 0 ? { stakeholderImpact } : {}),
        wordCount: wc,
        readingTimeMinutes: estimateReadingTimeMinutes(wc),
    };
}

function buildAnalysisJsonSchemaDescription(minWords: number, maxWords: number): string {
    return `Return ONLY a valid JSON object (no markdown fences) with this exact schema:
{
  "headline": "Sharp broadsheet editorial headline (10-16 words)",
  "deck": "2-sentence compelling analytical summary deck (35-55 words)",
  "topicCategory": "One of: Politics, Economy, Infrastructure, Agriculture, Education, Healthcare, Governance, Environment, Business",
  "stance": "positive" | "negative",
  "keyTakeaways": ["4 to 5 sharp factual takeaways (15-22 words each)"],
  "sections": [
    {
      "heading": "Section 1: Context and Core Developments",
      "paragraphs": ["3 substantial, well-researched paragraphs (~75-95 words each)"],
      "subpoints": ["2-3 concise supporting bullet points"]
    },
    {
      "heading": "Section 2: Verified Numbers and Ground Reality",
      "paragraphs": ["3 substantial paragraphs unpacking figures, timelines, and budgets (~75-95 words each)"],
      "subpoints": ["2-3 concise bullet points"]
    },
    {
      "heading": "Section 3: Editorial Analysis — The Core Case",
      "paragraphs": ["3 bold, decisive analytical paragraphs arguing strongly positive or strongly negative strictly based on verified evidence (~85-100 words each)"],
      "subpoints": []
    },
    {
      "heading": "Section 4: Who Gains, Who Pays — Stakeholder & Public Impact",
      "paragraphs": ["2-3 rich paragraphs examining citizens, taxpayers, districts, businesses, and vulnerable groups (~80-95 words each)"],
      "subpoints": ["2-3 concise stakeholder bullet points"]
    },
    {
      "heading": "Section 5: The Road Ahead and Key Watchpoints",
      "paragraphs": ["2-3 forward-looking paragraphs outlining policy fixes, accountability milestones, and next 90 days (~75-95 words each)"],
      "subpoints": ["2-3 measurable watchpoints"]
    }
  ],
  "dataPoints": [
    { "label": "Short metric title", "value": "Exact figure / % / Rs value", "context": "Brief explanation", "source": "Source name" }
  ],
  "editorialVerdict": "Powerful 2-3 sentence closing verdict summarizing the firm editorial stance anchored in facts (55-80 words)",
  "stakeholderImpact": ["3 concise bullets on citizen/policy impact"],
  "tags": ["5-7 clean SEO topic tags without #"],
  "entities": {
    "people": ["Key public officials/leaders mentioned"],
    "organizations": ["Ministries, agencies, courts, bodies mentioned"],
    "locations": ["State name and key cities/districts mentioned"]
  }
}
TARGET TOTAL WORD COUNT across all fields: strictly between ${minWords} and ${maxWords} words. Provide 5 to 6 rich dataPoints. NEVER invent fake statistics; mark approximations clearly as reported estimates. NEVER mention AI, Gemini, ChatGPT, bots, or automation anywhere.`;
}

function parseDraftFromAI(rawText: string, lang: string): GeneratedLanguageDraft | null {
    const parsed = parseAIJson(rawText);
    if (!parsed || typeof parsed !== "object") return null;
    const headline = String(parsed.headline || "").trim();
    const deck = String(parsed.deck || "").trim();
    const sections = normalizeSections(parsed.sections, lang);
    if (!headline || sections.length < 3) return null;
    const rawStance = String(parsed.stance || "negative").toLowerCase();
    const stance: DeepAnalysisStance = rawStance === "positive" ? "positive" : rawStance === "negative" ? "negative" : "critical_balanced";
    return {
        headline,
        deck,
        topicCategory: String(parsed.topicCategory || "Politics").trim(),
        stance,
        keyTakeaways: Array.isArray(parsed.keyTakeaways) ? parsed.keyTakeaways.map(String) : [],
        sections,
        dataPoints: normalizeDataPoints(parsed.dataPoints, lang),
        editorialVerdict: String(parsed.editorialVerdict || "").trim(),
        stakeholderImpact: Array.isArray(parsed.stakeholderImpact) ? parsed.stakeholderImpact.map(String) : [],
        tags: Array.isArray(parsed.tags) ? parsed.tags.map((t: any) => String(t || "").replace(/^#/, "").trim()).filter(Boolean).slice(0, 8) : [],
        entities: parsed.entities && typeof parsed.entities === "object"
            ? {
                people: Array.isArray(parsed.entities.people) ? parsed.entities.people.map(String).filter(Boolean).slice(0, 6) : [],
                organizations: Array.isArray(parsed.entities.organizations) ? parsed.entities.organizations.map(String).filter(Boolean).slice(0, 6) : [],
                locations: Array.isArray(parsed.entities.locations) ? parsed.entities.locations.map(String).filter(Boolean).slice(0, 6) : [],
            }
            : undefined,
    };
}

async function callFreeJsonWriter(
    prompt: string,
    maxTokens = 8192,
    budget?: AiCallBudget
): Promise<string | null> {
    return runWithFreeKeysOnly(async (ai, modelName) => {
        const res = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                temperature: 0.45,
                maxOutputTokens: maxTokens,
            },
        } as any);
        const txt = String(res?.text || res?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
        return txt.length > 200 ? txt : null;
    }, TEXT_MODELS, budget);
}

async function expandDraftIfShort(
    draft: GeneratedLanguageDraft,
    langNameEn: string,
    langCode: string,
    minWords: number,
    maxWords: number,
    dossier: string,
    budget: AiCallBudget
): Promise<GeneratedLanguageDraft> {
    const currentWc = computeDraftWordCount(draft);
    if (currentWc >= Math.floor(minWords * 0.85)) return draft;
    if (budget.used >= budget.max) return draft;

    const expandPrompt = `You are a senior editor expanding a long-form ${langNameEn} editorial analysis to meet broadsheet depth (${minWords}-${maxWords} words).
Current draft is only ~${currentWc} words — expand EVERY section with deeper historical context, explicit media-report vs official-government-data comparison, concrete citizen impact examples, and institutional accountability details.

Verified research brief:
${dossier.slice(0, 3500)}

Current JSON draft:
${JSON.stringify(draft).slice(0, 12000)}

Return the FULL expanded JSON in the EXACT same schema and language (${langNameEn}). Do NOT shorten any existing section. Ensure total word count reaches ${minWords}-${maxWords} words. Keep AdSense-safe, defamation-free, factual journalism with ZERO mention of AI/bots/automation.`;

    try {
        const raw = await callFreeJsonWriter(expandPrompt, 8192, budget);
        if (!raw) return draft;
        const expanded = parseDraftFromAI(raw, langCode);
        if (expanded && computeDraftWordCount(expanded) > currentWc + 120) {
            return expanded;
        }
    } catch (err: any) {
        console.warn(`[WEB_ANALYSIS_EXPAND] Skipped expansion for ${langCode}:`, redactSecrets(err?.message || err));
    }
    return draft;
}

async function generateBilingualAnalysisDrafts(
    spec: StateAnalysisSourceSpec,
    outlets: StateNewsOutlet[],
    dossier: string,
    minWords: number,
    maxWords: number,
    budget: AiCallBudget
): Promise<{
    nativeContent: DeepAnalysisLanguageContent;
    englishContent: DeepAnalysisLanguageContent;
    stance: DeepAnalysisStance;
    topicCategory: string;
    tags: string[];
    entities: { people: string[]; organizations: string[]; locations: string[] };
}> {
    const outletList = outlets.map((o) => o.name).join(", ");
    const englishPrompt = `You are the Chief Editorial Writer at Alfa News writing a flagship long-form analytical article exclusively for web readers covering ${spec.nameEn}, India.
Editorial Desk Rule: Synthesize reporting from ${outletList} AND official Central/State government documents/records. Write completely ORIGINAL, deeply analytical journalism — never copy sentences verbatim.

MANDATORY INLINE CROSS-SOURCE STYLE:
- Do NOT only list links at the end. Inside the article prose itself, explicitly cite and contrast what specific outlets reported against verified official Central/State government documents/data (for example: "While [Outlet A] highlighted X and [Outlet B] focused on Y, official [State/Central Department or PIB] figures show Z...").
- Clearly distinguish verified government figures from claims, political rhetoric, or projections.

TONE & ADSENSE SAFETY RULES:
- Take a STRONG, UNAPOLOGETIC editorial stance: if the verified facts show real success/progress, write a forceful, well-evidenced POSITIVE analysis. If facts show failure, delay, policy flaw, or public hardship, write a sharp, fearless, evidence-backed NEGATIVE critique.
- Anchor EVERY strong criticism or praise in verified facts, official statistics, policy timelines, and attributed reporting.
- STRICT AdSense & Legal Safety: NO hate speech, NO communal incitement, NO defamation, NO unverified criminal accusations against private individuals, NO sensational clickbait.
- STRICT Human Framing: ZERO mention of AI, Gemini, ChatGPT, algorithms, bots, or automation. Write as Alfa News Editorial Desk.

Research Dossier for ${spec.nameEn}:
${dossier}

${buildAnalysisJsonSchemaDescription(minWords, maxWords)}`;

    const rawEn = await callFreeJsonWriter(englishPrompt, 8192, budget);
    if (!rawEn) throw new Error(`English editorial draft generation returned empty output for ${spec.stateCode}`);
    let enDraft = parseDraftFromAI(rawEn, "en");
    if (!enDraft) throw new Error(`Failed to parse English editorial JSON for ${spec.stateCode}`);
    enDraft = await expandDraftIfShort(enDraft, "English", "en", minWords, maxWords, dossier, budget);

    const stance: DeepAnalysisStance = enDraft.stance || "critical_balanced";
    const topicCategory = enDraft.topicCategory || "Politics";
    const englishContent = finalizeLanguageContent(enDraft, "en");

    // If primary language is English (e.g., Goa, Manipur, Arunachal, Meghalaya, Mizoram, Nagaland, Sikkim), reuse full English article
    if (spec.primaryLanguage === "en") {
        return {
            nativeContent: { ...englishContent },
            englishContent,
            stance,
            topicCategory,
            tags: enDraft.tags || [spec.nameEn, topicCategory, "Deep Analysis"],
            entities: {
                people: enDraft.entities?.people || [],
                organizations: enDraft.entities?.organizations || [],
                locations: Array.from(new Set([spec.nameEn, ...(enDraft.entities?.locations || [])])),
            },
        };
    }

    const stanceInstruction = stance === "positive"
        ? "Maintain the same STRONG POSITIVE, progress-focused, evidence-backed editorial stance."
        : "Maintain the same STRONG NEGATIVE, accountability-focused, sharply critical yet fact-backed editorial stance.";

    const nativePrompt = `You are the Chief ${spec.primaryLanguageNameEn} Editorial Writer at Alfa News writing a flagship long-form analytical article for ${spec.nameEn} (${spec.nameNative}) readers.
Write NATURALLY, powerfully, and idiomatically in ${spec.primaryLanguageNameEn} script (broadsheet newspaper quality — NOT robotic literal translation).
${stanceInstruction}

Use this verified English editorial blueprint and preserve EVERY data point, number, source attribution, and logical argument, expanding smoothly to ${minWords}-${maxWords} words in ${spec.primaryLanguageNameEn}:

English Blueprint:
Headline: ${englishContent.headline}
Deck: ${englishContent.deck}
Takeaways: ${englishContent.keyTakeaways.join(" | ")}
Data Points: ${JSON.stringify(englishContent.dataPoints)}
Sections: ${JSON.stringify(englishContent.sections)}
Verdict: ${englishContent.editorialVerdict}

RULES:
- Output ALL reader-facing text (headline, deck, keyTakeaways, sections, dataPoints labels/context, editorialVerdict, stakeholderImpact) strictly in natural ${spec.primaryLanguageNameEn} (standard numerals or short proper names/source names allowed where clear).
- Set "stance" to "${stance}".
- Set "topicCategory" to "${topicCategory}".
- STRICT Human Framing: ZERO mention of AI, Gemini, ChatGPT, bots, or automation.
- AdSense & Legal Safety: Evidence-backed, non-defamatory, no hate speech.

${buildAnalysisJsonSchemaDescription(minWords, maxWords)}`;

    const rawNative = await callFreeJsonWriter(nativePrompt, 8192, budget);
    if (!rawNative) throw new Error(`${spec.primaryLanguageNameEn} editorial draft generation returned empty output for ${spec.stateCode}`);
    let nativeDraft = parseDraftFromAI(rawNative, spec.primaryLanguage);
    if (!nativeDraft) throw new Error(`Failed to parse ${spec.primaryLanguageNameEn} editorial JSON for ${spec.stateCode}`);
    nativeDraft = await expandDraftIfShort(nativeDraft, spec.primaryLanguageNameEn, spec.primaryLanguage, minWords, maxWords, dossier, budget);

    const nativeContent = finalizeLanguageContent(nativeDraft, spec.primaryLanguage);

    return {
        nativeContent,
        englishContent,
        stance,
        topicCategory,
        tags: Array.from(new Set([...(enDraft.tags || []), ...(nativeDraft.tags || [])])).slice(0, 10),
        entities: {
            people: Array.from(new Set([...(enDraft.entities?.people || []), ...(nativeDraft.entities?.people || [])])).slice(0, 8),
            organizations: Array.from(new Set([...(enDraft.entities?.organizations || []), ...(nativeDraft.entities?.organizations || [])])).slice(0, 8),
            locations: Array.from(new Set([spec.nameEn, spec.nameNative, ...(enDraft.entities?.locations || [])])).slice(0, 8),
        },
    };
}

function buildLocalizedMap(primaryLang: LanguageCode, nativeText: string, englishText: string): Record<string, string> {
    const map: Record<string, string> = {
        telugu: primaryLang === "te" ? nativeText : "",
        english: englishText,
        local: nativeText,
    };
    if (primaryLang !== "te" && primaryLang !== "en") {
        map[primaryLang] = nativeText;
    }
    return map;
}

function pickCleanSources(
    candidates: CandidateStory[],
    topCluster: EventCluster | null,
    officialDocs: CandidateStory[],
    groundedSources: DeepAnalysisSource[],
    outlets: StateNewsOutlet[]
): DeepAnalysisSource[] {
    const list: DeepAnalysisSource[] = [];
    const seenUrls = new Set<string>();

    const pushSafe = (s: DeepAnalysisSource) => {
        if (!isSafeExternalHttpUrl(s.url)) return;
        if (seenUrls.has(s.url)) return;
        seenUrls.add(s.url);
        list.push(s);
    };

    // 1. Official Central/State government docs first for transparent verification
    for (const doc of officialDocs.slice(0, 3)) {
        pushSafe({
            name: `${doc.sourceName} (Official)`,
            domain: doc.sourceDomain || extractDomain(doc.url),
            url: doc.url,
            title: doc.title,
        });
    }
    // 2. Actual articles from the winning multi-outlet event cluster
    const primaryStories = topCluster && topCluster.articles.length > 0 ? topCluster.articles : candidates;
    for (const c of primaryStories.slice(0, 4)) {
        pushSafe({
            name: c.sourceName,
            domain: c.sourceDomain || extractDomain(c.url),
            url: c.url,
            title: c.title,
        });
    }
    // 3. Google Search grounded web verification URLs
    for (const gs of groundedSources) {
        pushSafe(gs);
    }
    // 4. Fill with configured prominent state outlets if needed
    for (const outlet of outlets.slice(0, 3)) {
        const alreadyHaveDomain = list.some((s) => s.domain.toLowerCase().includes(outlet.domain.toLowerCase()));
        if (!alreadyHaveDomain) {
            pushSafe({
                name: outlet.name,
                domain: outlet.domain,
                url: `https://${outlet.domain}`,
                title: `${outlet.name} — Regional Desk`,
            });
        }
    }
    return list.slice(0, 8);
}

async function writeRunLog(log: EditorialAutomationRunLog): Promise<void> {
    const logId = buildAnalysisDocId(log.stateCode, log.editionDateKey, log.editionSlot);
    await db.collection(LOGS_COLLECTION).doc(logId).set({
        ...log,
        id: logId,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
}

export async function generateAndPublishStateAnalysis(params: {
    stateCode: StateCode;
    slot: DeepAnalysisSlot;
    dateKey?: string;
    triggeredBy: "SCHEDULED" | "MANUAL_ADMIN";
    forceOverwrite?: boolean;
    config?: EditorialAutomationConfig;
}): Promise<{
    stateCode: StateCode;
    status: "published" | "skipped_duplicate" | "failed";
    postId?: string;
    headlineEn?: string;
    wordCountNative?: number;
    wordCountEn?: number;
    error?: string;
}> {
    const startMs = Date.now();
    const spec = STATE_ANALYSIS_REGISTRY[params.stateCode];
    if (!spec) {
        return { stateCode: params.stateCode, status: "failed", error: `Unsupported state code: ${params.stateCode}` };
    }

    const istNow = getIstDateParts();
    const dateKey = params.dateKey || istNow.dateKey;
    const idempotencyKey = buildIdempotencyKey(spec.stateCode, dateKey, params.slot);
    const docId = buildAnalysisDocId(spec.stateCode, dateKey, params.slot);
    const colRef = db.collection(spec.firestoreCollection);
    const docRef = colRef.doc(docId);

    // 1. Idempotency guard: skip if already published for this state + date + slot (unless manual forceOverwrite)
    if (!params.forceOverwrite) {
        const existing = await docRef.get();
        if (existing.exists) {
            return { stateCode: spec.stateCode, status: "skipped_duplicate", postId: docId };
        }
    }

    const config = params.config || await loadEditorialAutomationConfig();
    const stateCfg = config.states[spec.stateCode];
    const outlets = (stateCfg?.outlets && stateCfg.outlets.length > 0 ? stateCfg.outlets : spec.outlets).slice(0, 3);
    const customTopics = stateCfg?.customTopics || [];

    // Check attempt count in existing log
    let attemptCount = 1;
    try {
        const prevLog = await db.collection(LOGS_COLLECTION).doc(docId).get();
        if (prevLog.exists) {
            attemptCount = Number(prevLog.data()?.attemptCount || 0) + 1;
        }
    } catch {
        attemptCount = 1;
    }

    try {
        await writeRunLog({
            stateCode: spec.stateCode,
            stateNameEn: spec.nameEn,
            collectionName: spec.firestoreCollection,
            editionDateKey: dateKey,
            editionSlot: params.slot,
            status: "running",
            attemptCount,
            durationMs: 0,
            sourcesConsulted: outlets.map((o) => o.name),
            triggeredBy: params.triggeredBy,
            createdAt: Date.now(),
        });

        // 2. Research top morning-to-now news, cluster SAME event across 2–3 outlets, and fetch official gov docs
        const budget: AiCallBudget = { used: 0, max: MAX_AI_CALLS_PER_STATE };
        const recentHeadlines = await loadRecentStateHeadlines(spec.stateCode, spec.firestoreCollection);
        const { candidates, topCluster, officialDocs } = await researchStateCandidates(
            spec,
            outlets,
            customTopics,
            recentHeadlines,
            dateKey
        );

        // 3. Gather verified factual dossier with grounded web search + official government data (1 budgeted call)
        const { brief, groundedSources } = await gatherGroundedFactsBrief(
            spec,
            outlets,
            candidates,
            topCluster,
            officialDocs,
            budget
        );

        // 4. Write deep bilingual analytical article (1000–1500 words per language) with inline source contrast
        const {
            nativeContent,
            englishContent,
            stance,
            topicCategory,
            tags,
            entities,
        } = await generateBilingualAnalysisDrafts(
            spec,
            outlets,
            brief,
            config.minWordsPerLang,
            config.maxWordsPerLang,
            budget
        );

        const sources = pickCleanSources(candidates, topCluster, officialDocs, groundedSources, outlets);
        const stanceLabels = getStanceLabels(spec.primaryLanguage, stance);
        const targetPublishAtMs = getTargetPublishAtMsIst(dateKey, params.slot);
        // Align timestamp to slot mark (1 PM or 8 PM IST) when prepared before slot, or now when triggered later
        const nowMs = Date.now();
        // Ensure created doc appears immediately once published: manual admin runs use min(slot, now),
        // scheduled waves cap at now + 60s so newly published analysis is immediately visible on the web portal.
        const finalTimestampMs = params.triggeredBy === "MANUAL_ADMIN"
            ? Math.min(targetPublishAtMs, nowMs)
            : Math.min(targetPublishAtMs, nowMs + 60_000);

        const rawCoverImage = candidates.find((c) => Boolean(c.imageUrl))?.imageUrl || "";
        const proxiedImageUrl = rawCoverImage ? proxyEdgeImageUrl(rawCoverImage, 960) : "";

        const nativePlainFull = buildPlainTextFromAnalysis(nativeContent);
        const englishPlainFull = buildPlainTextFromAnalysis(englishContent);
        const wordCountTotal = spec.primaryLanguage === "en"
            ? englishContent.wordCount
            : nativeContent.wordCount + englishContent.wordCount;

        const analysisMeta: DeepAnalysisMeta = {
            format: "deep_analysis",
            editionSlot: params.slot,
            editionDateKey: dateKey,
            primaryLanguage: spec.primaryLanguage,
            stance,
            stanceLabelNative: stanceLabels.native,
            stanceLabelEn: stanceLabels.en,
            deskBylineNative: spec.deskBylineNative,
            deskBylineEn: spec.deskBylineEn,
            native: nativeContent,
            english: englishContent,
            sources,
            wordCountTotal,
            readingTimeMinutes: Math.max(nativeContent.readingTimeMinutes, englishContent.readingTimeMinutes),
            targetPublishAtMs,
        };

        const postPayload: Record<string, any> = {
            id: docId,
            headline: buildLocalizedMap(spec.primaryLanguage, nativeContent.headline, englishContent.headline),
            content: buildLocalizedMap(spec.primaryLanguage, nativeContent.deck, englishContent.deck),
            fullStory: buildLocalizedMap(spec.primaryLanguage, nativePlainFull, englishPlainFull),
            mediaUrl: proxiedImageUrl,
            mediaType: "image",
            postFormat: "16:9",
            reporter: {
                id: "ALFA_EDITORIAL_DESK",
                name: spec.primaryLanguage === "te" ? spec.deskBylineNative : spec.deskBylineEn,
            },
            location: spec.nameNative,
            state: spec.nameEn,
            stateCode: spec.stateCode,
            district: "State",
            language: spec.primaryLanguage,
            category: topicCategory,
            categories: Array.from(new Set([
                spec.nameEn,
                spec.nameNative,
                "స్పెషల్ స్టోరీస్",
                "Deep Analysis",
                topicCategory,
            ])),
            tags: Array.from(new Set([spec.nameEn, "Deep Analysis", ...tags])).slice(0, 10),
            keywords: Array.from(new Set([spec.nameEn, spec.nameNative, topicCategory, ...tags])).slice(0, 12),
            entities,
            likes: 0,
            comments: 0,
            shares: 0,
            originalUrl: sources[0]?.url || "",
            timestamp: admin.firestore.Timestamp.fromMillis(finalTimestampMs),
            publishedAtMs: targetPublishAtMs,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            approved: true,
            status: "PUBLISHED",
            // Strict Web-Only & Zero Mobile Trigger Side-Effects:
            webOnly: true,
            isSpecialStory: true,
            isReporter: false,
            isCitizen: false,
            aiProcessed: true,
            pipelineHandled: true,
            notificationHandled: true,
            socialAutoPosted: true,
            activityCounted: true,
            qualityScore: 95,
            // Long-form editorial metadata:
            articleFormat: "deep_analysis",
            editionSlot: params.slot,
            editionDateKey: dateKey,
            readingTimeMinutes: analysisMeta.readingTimeMinutes,
            wordCount: nativeContent.wordCount,
            stance,
            sources,
            analysis: analysisMeta,
            idempotencyKey,
        };

        await docRef.set(postPayload, { merge: false });
        clearFeedInstanceCache();

        const durationMs = Date.now() - startMs;
        await writeRunLog({
            stateCode: spec.stateCode,
            stateNameEn: spec.nameEn,
            collectionName: spec.firestoreCollection,
            editionDateKey: dateKey,
            editionSlot: params.slot,
            status: "published",
            postId: docId,
            headlineEn: englishContent.headline,
            headlineNative: nativeContent.headline,
            stance,
            wordCountNative: nativeContent.wordCount,
            wordCountEn: englishContent.wordCount,
            sourcesConsulted: sources.map((s) => s.name),
            attemptCount,
            durationMs,
            triggeredBy: params.triggeredBy,
            createdAt: Date.now(),
        });

        console.log(
            `[WEB_ANALYSIS_OK] ${spec.stateCode} (${params.slot}) published ${docId} | native=${nativeContent.wordCount}w en=${englishContent.wordCount}w | ${Math.round(durationMs / 1000)}s`
        );

        return {
            stateCode: spec.stateCode,
            status: "published",
            postId: docId,
            headlineEn: englishContent.headline,
            wordCountNative: nativeContent.wordCount,
            wordCountEn: englishContent.wordCount,
        };
    } catch (err: any) {
        const durationMs = Date.now() - startMs;
        const msg = redactSecrets(err?.message || err || "Unknown error").slice(0, 300);
        console.error(`[WEB_ANALYSIS_FAIL] ${spec.stateCode} (${params.slot}):`, msg);
        await writeRunLog({
            stateCode: spec.stateCode,
            stateNameEn: spec.nameEn,
            collectionName: spec.firestoreCollection,
            editionDateKey: dateKey,
            editionSlot: params.slot,
            status: "failed",
            attemptCount,
            durationMs,
            error: msg,
            sourcesConsulted: outlets.map((o) => o.name),
            triggeredBy: params.triggeredBy,
            createdAt: Date.now(),
        }).catch(() => {});

        return { stateCode: spec.stateCode, status: "failed", error: msg };
    }
}

async function runWaveBatch(
    slot: DeepAnalysisSlot,
    triggeredBy: "SCHEDULED" | "MANUAL_ADMIN",
    overrideDateKey?: string
): Promise<{
    slot: DeepAnalysisSlot;
    dateKey: string;
    processed: number;
    published: number;
    skipped: number;
    failed: number;
    results: Array<{ stateCode: StateCode; status: string; postId?: string; error?: string }>;
}> {
    const istNow = getIstDateParts();
    const dateKey = overrideDateKey || istNow.dateKey;
    const config = await loadEditorialAutomationConfig();

    if (triggeredBy === "SCHEDULED") {
        if (!config.globalEnabled) {
            return { slot, dateKey, processed: 0, published: 0, skipped: 0, failed: 0, results: [] };
        }
        if (slot === "afternoon_1pm" && !config.afternoonEnabled) {
            return { slot, dateKey, processed: 0, published: 0, skipped: 0, failed: 0, results: [] };
        }
        if (slot === "evening_8pm" && !config.eveningEnabled) {
            return { slot, dateKey, processed: 0, published: 0, skipped: 0, failed: 0, results: [] };
        }
    }

    // Bounded query to discover which states already published for today's slot
    const completedSet = new Set<string>();
    const attemptCountMap = new Map<string, number>();
    try {
        const snap = await db
            .collection(LOGS_COLLECTION)
            .where("editionDateKey", "==", dateKey)
            .where("editionSlot", "==", slot)
            .limit(40)
            .get();
        for (const d of snap.docs) {
            const data = d.data() || {};
            const code = String(data.stateCode || "").toUpperCase();
            if (data.status === "published" || data.status === "skipped_duplicate") {
                completedSet.add(code);
            } else if (typeof data.attemptCount === "number") {
                attemptCountMap.set(code, data.attemptCount);
            }
        }
    } catch {
        // Fallback: individual doc idempotency check inside generateAndPublishStateAnalysis handles safety
    }

    const pendingCodes = INDIAN_STATE_CODES_28.filter((code) => {
        const stCfg = config.states[code];
        if (stCfg && stCfg.enabled === false) return false;
        if (completedSet.has(code)) return false;
        if ((attemptCountMap.get(code) || 0) >= 3) return false;
        return true;
    });

    const batchSize = Math.max(1, Math.min(5, config.waveBatchSize || 5));
    const batch = pendingCodes.slice(0, batchSize);
    const results: Array<{ stateCode: StateCode; status: string; postId?: string; error?: string }> = [];

    let published = 0;
    let skipped = 0;
    let failed = 0;

    // Run sequentially with a tiny pause to stay gentle on free-tier API RPM quotas
    for (let i = 0; i < batch.length; i++) {
        const code = batch[i];
        const res = await generateAndPublishStateAnalysis({
            stateCode: code,
            slot,
            dateKey,
            triggeredBy,
            config,
        });
        results.push(res);
        if (res.status === "published") published++;
        else if (res.status === "skipped_duplicate") skipped++;
        else failed++;

        if (i < batch.length - 1) {
            await new Promise((r) => setTimeout(r, 1500));
        }
    }

    return {
        slot,
        dateKey,
        processed: batch.length,
        published,
        skipped,
        failed,
        results,
    };
}

/**
 * Afternoon Edition Prep Waves (12:00, 12:10, 12:20, 12:30, 12:40, 12:50 PM IST)
 * Prepares up to 5 states per wave so all 28 Indian states are published by 1:00 PM IST.
 */
export const scheduleWebAnalysisAfternoon = onSchedule({
    schedule: "0,10,20,30,40,50 12 * * *",
    timeZone: "Asia/Kolkata",
    region: REGION,
    memory: "1GiB",
    timeoutSeconds: 540,
    maxInstances: 1,
}, async () => {
    const summary = await runWaveBatch("afternoon_1pm", "SCHEDULED");
    console.log("[WEB_ANALYSIS_WAVE_1PM]", JSON.stringify(summary));
});

/**
 * Evening Edition Prep Waves (7:00, 7:10, 7:20, 7:30, 7:40, 7:50 PM IST)
 * Prepares up to 5 states per wave so all 28 Indian states are published by 8:00 PM IST.
 */
export const scheduleWebAnalysisEvening = onSchedule({
    schedule: "0,10,20,30,40,50 19 * * *",
    timeZone: "Asia/Kolkata",
    region: REGION,
    memory: "1GiB",
    timeoutSeconds: 540,
    maxInstances: 1,
}, async () => {
    const summary = await runWaveBatch("evening_8pm", "SCHEDULED");
    console.log("[WEB_ANALYSIS_WAVE_8PM]", JSON.stringify(summary));
});

/**
 * Protected Admin Callable: Run a single state edition immediately.
 */
export const triggerWebAnalysisState = onCall({
    region: REGION,
    memory: "1GiB",
    timeoutSeconds: 300,
}, async (request) => {
    const allowed = await isCallerAdminOrEditor(request.auth);
    if (!allowed) {
        throw new HttpsError("permission-denied", "Admin or Editor privileges required.");
    }
    const rawState = String(request.data?.stateCode || "").trim().toUpperCase() as StateCode;
    if (!STATE_ANALYSIS_REGISTRY[rawState] || EDITIONS[rawState]?.isUnionTerritory) {
        throw new HttpsError("invalid-argument", "Valid Indian stateCode (28 states) is required.");
    }
    const rawSlot = String(request.data?.slot || "afternoon_1pm");
    const slot: DeepAnalysisSlot = rawSlot === "evening_8pm" ? "evening_8pm" : "afternoon_1pm";
    const forceOverwrite = request.data?.forceOverwrite === true;

    return generateAndPublishStateAnalysis({
        stateCode: rawState,
        slot,
        triggeredBy: "MANUAL_ADMIN",
        forceOverwrite,
    });
});

/**
 * Protected Admin Callable: Trigger the next pending batch (up to 5 states) immediately.
 */
export const triggerWebAnalysisWave = onCall({
    region: REGION,
    memory: "1GiB",
    timeoutSeconds: 540,
}, async (request) => {
    const allowed = await isCallerAdminOrEditor(request.auth);
    if (!allowed) {
        throw new HttpsError("permission-denied", "Admin or Editor privileges required.");
    }
    const ist = getIstDateParts();
    const defaultSlot: DeepAnalysisSlot = ist.hour >= 15 ? "evening_8pm" : "afternoon_1pm";
    const slot: DeepAnalysisSlot = request.data?.slot === "evening_8pm"
        ? "evening_8pm"
        : request.data?.slot === "afternoon_1pm"
            ? "afternoon_1pm"
            : defaultSlot;

    return runWaveBatch(slot, "MANUAL_ADMIN");
});

/**
 * Protected Admin Callable: Save validated 28-state sources & scheduling configuration.
 */
export const saveWebAnalysisConfig = onCall({
    region: REGION,
    memory: "256MiB",
    timeoutSeconds: 30,
}, async (request) => {
    const allowed = await isCallerAdminOrEditor(request.auth);
    if (!allowed) {
        throw new HttpsError("permission-denied", "Admin or Editor privileges required.");
    }
    const merged = mergeEditorialConfig(request.data?.config || request.data || {});
    const payload: EditorialAutomationConfig = {
        ...merged,
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedBy: String(request.auth?.token?.email || request.auth?.uid || "admin"),
    };
    await db.doc(SETTINGS_DOC_PATH).set(payload, { merge: false });
    return { ok: true, config: { ...merged, updatedAt: Date.now() } };
});
