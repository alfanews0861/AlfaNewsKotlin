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
    buildCrossCheckRssSpecs,
    buildIdempotencyKey,
    buildStateDiscoveryRssSpecs,
    cleanSectionHeading,
    countWords,
    DEFAULT_EDITORIAL_AUTOMATION_CONFIG,
    estimateReadingTimeMinutes,
    getIstDateParts,
    getStanceLabels,
    getTargetPublishAtMsIst,
    hasUsableFreshCandidates,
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
const GROUNDING_QUOTA_COOLDOWN_MS = 15 * 60 * 1000; // Skip repeated 429 grounding probes within a wave
const MAX_WAVE_RUNTIME_MS = 380 * 1000; // Leave ~160s headroom before 540s Cloud Run timeout
const MAX_SCHEDULED_TRANSIENT_ATTEMPTS = 2; // Allow 1 retry for transient JSON/network errors
const MAX_AI_CALLS_PER_STATE = 5; // 1 grounding + 1 EN + max 1 EN expand + 1 native + max 1 native expand
const MAX_COOLDOWN_MAP_ENTRIES = 64;
const freeKeyModelCooldowns = new Map<string, number>();
let groundingQuotaCooldownUntil = 0;

export function isNoFreshNewsError(errorMsg?: string | null): boolean {
    return /No verified fresh news articles found/i.test(String(errorMsg || ""));
}

export function isQuotaExceededError(errorMsg?: string | null): boolean {
    return /429|RESOURCE_EXHAUSTED|quota|rate/i.test(String(errorMsg || ""));
}

export function shouldSkipPendingState(params: {
    enabled: boolean;
    completed: boolean;
    attemptCount: number;
    lastError?: string;
    triggeredBy: "SCHEDULED" | "MANUAL_ADMIN";
}): boolean {
    if (!params.enabled) return true;
    if (params.completed) return true;
    if (params.triggeredBy === "SCHEDULED") {
        if (params.attemptCount >= MAX_SCHEDULED_TRANSIENT_ATTEMPTS) return true;
        if (params.attemptCount >= 1 && isNoFreshNewsError(params.lastError)) return true;
    } else if (params.attemptCount >= 3) {
        return true;
    }
    return false;
}

export function shouldStartNextStateInWave(params: {
    indexInBatch: number;
    elapsedMs: number;
    maxRuntimeMs?: number;
}): boolean {
    if (params.indexInBatch <= 0) return true;
    const limitMs = params.maxRuntimeMs ?? MAX_WAVE_RUNTIME_MS;
    return params.elapsedMs < limitMs;
}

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
            const rawSource = (item as any)?.source;
            const parsedSourceName = typeof rawSource === "string"
                ? rawSource.trim()
                : typeof rawSource === "object" && rawSource !== null
                    ? String(rawSource._ || rawSource.title || rawSource.name || "").trim()
                    : "";
            const parsedSourceUrl = typeof rawSource === "object" && rawSource !== null
                ? String(rawSource.$?.url || rawSource.url || "").trim()
                : "";
            const titleTailSource = rawTitle.match(/\s+-\s+([^-]{2,40})$/)?.[1]?.trim() || "";
            const sourceName = (
                parsedSourceName && !parsedSourceName.includes("[object")
                    ? parsedSourceName
                    : titleTailSource || defaultSourceName || ""
            ).trim().slice(0, 60) || defaultSourceName;
            const sourceDomain =
                (parsedSourceUrl && isSafeExternalHttpUrl(parsedSourceUrl) ? extractDomain(parsedSourceUrl) : "") ||
                (defaultDomain && defaultDomain !== "news.google.com" ? defaultDomain : "") ||
                extractDomain(link);
            results.push({
                title: cleanTitle,
                url: link,
                snippet,
                sourceName,
                sourceDomain,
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
    crossCheckSources: CandidateStory[];
    primaryEventTitle: string;
}> {
    const discoverySpecs = buildStateDiscoveryRssSpecs(spec, outlets, customTopics);
    const tasks: Promise<CandidateStory[]>[] = discoverySpecs.map((ds) =>
        fetchRssCandidates(ds.url, ds.sourceName, ds.domain, ds.maxItems)
    );

    const maxAgeMs = 48 * 60 * 60 * 1000;
    const freshCutoffMs = Date.now() - maxAgeMs;
    const settled = await Promise.allSettled(tasks);
    const allFresh: CandidateStory[] = [];
    for (const res of settled) {
        if (res.status !== "fulfilled") continue;
        for (const item of res.value) {
            // Strictly drop stale evergreen stories older than 48 hours
            if (item.publishedAtMs && item.publishedAtMs < freshCutoffMs) {
                continue;
            }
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
    const primaryEventTitle = String(topCluster?.representativeTitle || top[0]?.title || "").trim();

    // Parallel zero-cost cross-verification:
    // 1) Official Central/State government, court, CAG, RBI & Parliament records
    // 2) Independent/national outlets, fact-checkers, and all-outlet regional spectrum (countering party-line media polarization)
    const [officialDocs, crossCheckSources] = await Promise.all([
        fetchOfficialGovDocsForCluster(spec, topCluster),
        fetchCrossCheckSpectrumForCluster(spec, topCluster, primaryEventTitle),
    ]);

    // Enrich top 3 cluster candidates + top 1 official doc + top 1 independent source with OG image/snippet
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
        ...crossCheckSources.slice(0, 2).map(async (xc) => {
            const meta = await extractOgImageAndSnippet(xc.url);
            if (meta.imageUrl && !xc.imageUrl) xc.imageUrl = meta.imageUrl;
            if (meta.snippet && meta.snippet.length > xc.snippet.length) xc.snippet = meta.snippet;
        }),
    ]);

    return { candidates: top, topCluster, officialDocs, crossCheckSources, primaryEventTitle };
}

async function fetchCrossCheckSpectrumForCluster(
    spec: StateAnalysisSourceSpec,
    cluster: EventCluster | null,
    primaryEventTitle: string
): Promise<CandidateStory[]> {
    const crossSpecs = buildCrossCheckRssSpecs(spec, cluster?.sharedKeywords || [], primaryEventTitle);
    if (crossSpecs.length === 0) return [];
    const settled = await Promise.allSettled(
        crossSpecs.map((cs) => fetchRssCandidates(cs.url, cs.sourceName, cs.domain, cs.maxItems))
    );
    const out: CandidateStory[] = [];
    const seenUrls = new Set<string>();
    const seenDomainCount = new Map<string, number>();

    for (let i = 0; i < settled.length; i++) {
        const res = settled[i];
        if (res.status !== "fulfilled") continue;
        const bucketLabel = crossSpecs[i].bucket === "factcheck"
            ? "Fact-Check"
            : crossSpecs[i].bucket === "independent"
                ? "Independent"
                : "Regional";
        for (const item of res.value) {
            if (seenUrls.has(item.url)) continue;
            const dom = (item.sourceDomain || extractDomain(item.url)).toLowerCase();
            const count = seenDomainCount.get(dom) || 0;
            if (count >= 2) continue; // Ensure broad diversity across outlets instead of repeating 1 outlet
            seenUrls.add(item.url);
            seenDomainCount.set(dom, count + 1);
            const cleanName = item.sourceName && !item.sourceName.includes(bucketLabel)
                ? `${item.sourceName} (${bucketLabel})`
                : item.sourceName;
            out.push({
                ...item,
                sourceName: cleanName,
                sourceDomain: dom,
            });
            if (out.length >= 10) return out;
        }
    }
    return out;
}

async function fetchOfficialGovDocsForCluster(
    spec: StateAnalysisSourceSpec,
    cluster: EventCluster | null
): Promise<CandidateStory[]> {
    const keywords = (cluster?.sharedKeywords || []).slice(0, 4).join(" ");
    const queries: string[] = [];
    if (keywords) {
        queries.push(`(${keywords}) "${spec.nameEn}" (site:pib.gov.in OR site:gov.in OR site:nic.in OR site:cag.gov.in OR site:rbi.org.in OR site:sansad.in)`);
    }
    queries.push(`"${spec.nameEn}" (site:pib.gov.in OR site:gov.in OR site:nic.in OR site:cag.gov.in OR site:rbi.org.in) (policy OR scheme OR budget OR cabinet OR notification OR order OR report)`);

    const results: CandidateStory[] = [];
    const seenUrls = new Set<string>();
    for (const q of queries.slice(0, 2)) {
        const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}+when:7d&hl=en-IN&gl=IN&ceid=IN:en`;
        const items = await fetchRssCandidates(rssUrl, "Official Government Source", "gov.in", 4);
        for (const it of items) {
            if (seenUrls.has(it.url)) continue;
            const urlHost = extractDomain(it.url);
            const resolvedHost = (it.sourceDomain && it.sourceDomain !== "news.google.com" ? it.sourceDomain : urlHost).toLowerCase();
            const looksGov =
                /(?:^|\.)(?:gov\.in|nic\.in|pib\.gov\.in|rbi\.org\.in|sansad\.in|cag\.gov\.in)$/.test(resolvedHost) ||
                /\b(pib|ministry|government|department|gazette|nic|cag|rbi|high court|supreme court|sansad)\b/i.test(`${it.sourceName} ${it.title}`);
            if (!looksGov) continue;
            seenUrls.add(it.url);
            results.push({
                ...it,
                isOfficialGov: true,
                sourceDomain: resolvedHost || it.sourceDomain,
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
    crossCheckSources: CandidateStory[],
    primaryEventTitle: string,
    dateKey: string,
    budget: AiCallBudget
): Promise<{ brief: string; groundedSources: DeepAnalysisSource[]; selectedHeadlineHint: string }> {
    const clusterLines = topCluster && topCluster.articles.length > 0
        ? topCluster.articles.slice(0, 6).map((c, i) =>
            `${i + 1}. [${c.sourceName} | ${c.sourceDomain}] ${c.title}${c.snippet ? ` — ${c.snippet}` : ""}`
        ).join("\n")
        : candidates.slice(0, 6).map((c, i) =>
            `${i + 1}. [${c.sourceName}] ${c.title}${c.snippet ? ` — ${c.snippet}` : ""}`
        ).join("\n");

    const crossLines = crossCheckSources.length > 0
        ? crossCheckSources.slice(0, 8).map((c, i) =>
            `${i + 1}. [${c.sourceName} | ${c.sourceDomain}] ${c.title}${c.snippet ? ` — ${c.snippet}` : ""}`
        ).join("\n")
        : "No extra independent/fact-check RSS hits returned — actively search national newspapers, rival regional outlets, and fact-checkers via Google Search.";

    const officialLines = officialDocs.length > 0
        ? officialDocs.map((d, i) =>
            `${i + 1}. [OFFICIAL: ${d.sourceName} | ${d.sourceDomain}] ${d.title}${d.snippet ? ` — ${d.snippet}` : ""}`
        ).join("\n")
        : "No direct .gov.in/.nic.in/pib.gov.in RSS hits returned — actively verify primary official press releases, GOs, budgets, RBI/CAG data, or court orders via Google Search.";

    const outletNames = outlets.map((o) => `${o.name} (${o.domain})`).join(", ");
    const clusterNote = topCluster && topCluster.distinctDomains.length >= 2
        ? `MULTI-OUTLET TODAY'S EVENT CONFIRMED (${topCluster.distinctDomains.length} distinct outlets covering the same story on ${dateKey}: ${topCluster.distinctDomains.join(", ")}).`
        : `ANCHOR TODAY'S LEAD REPORT (${dateKey}) strictly to this fetched story from ${outletNames}.`;

    const prompt = `You are an independent senior bureau chief compiling an unbiased, fact-verified reporting dossier for ${spec.nameEn}, India on ${dateKey}.
${clusterNote}

CRITICAL ANTI-BIAS RULE (MEDIA POLARIZATION CHECK):
Regional media outlets are frequently polarized along party lines (ruling-party aligned vs opposition aligned).
NEVER treat any single outlet's framing as objective truth. Cross-verify EVERY major claim across ALL sides: ruling-aligned media, opposition-aligned media, independent/national outlets, fact-checkers, and primary official documents (GOs, PIB, budget sheets, CAG, RBI, court orders, Assembly/Parliament replies).

MANDATORY TODAY'S NEWS ANCHOR (DO NOT DRIFT TO GENERIC TOPICS):
"${primaryEventTitle}"

Primary state media reports covering this event today (${dateKey}):
${clusterLines}

Cross-check reports (National / Independent / Fact-Check / Rival Regional Outlets):
${crossLines}

Official Government / Court / Audit Documents found:
${officialLines}

STRICT TASK:
1. Stick STRICTLY to this ONE specific news event from ${dateKey} ("${primaryEventTitle}"). DO NOT drift into vague evergreen essays.
2. Use Google Search to check BOTH ruling-side statements AND opposition-side counter-claims, plus independent/national coverage and primary official records for this exact event.
3. Explicitly separate:
   - What ruling-party / pro-government sources claimed
   - What opposition / critical outlets claimed
   - What independent / national outlets & fact-checkers verified
   - What primary official records/documents actually state (numbers, dates, orders)
   - Any omissions, exaggerations, or spin detected on ANY side!
4. Recommend the most honest factual stance (positive, negative, or critical_balanced) strictly justified by independently verified facts.
5. Respond with a crisp factual dossier in English (500–700 words):
   - SELECTED TODAY'S EVENT (exact event + date ${dateKey})
   - KEY VERIFIED NEWS FACTS (who, what, where, when, exact numbers)
   - POLARIZED MEDIA CHECK (Ruling-side vs Opposition-side vs Independent/National vs Fact-Checkers)
   - OFFICIAL DOCUMENTS & PRIMARY RECORDS (with exact numbers/dates)
   - CLAIMS VS VERIFIED FACTS (flagging spin/omissions from all sides)
   - STAKEHOLDER IMPACT`;

    if (Date.now() < groundingQuotaCooldownUntil) {
        console.log(`[WEB_ANALYSIS_GROUNDING] ${spec.stateCode} skipped (quota cooldown active); using RSS+Official dossier.`);
        return {
            brief: `MULTI-OUTLET REPORTS:\n${clusterLines}\n\nOFFICIAL GOVERNMENT DOCUMENTS:\n${officialLines}`,
            groundedSources: [],
            selectedHeadlineHint: topCluster?.representativeTitle || candidates[0]?.title || "",
        };
    }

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
        const safeErr = redactSecrets(err?.message || err);
        if (isQuotaExceededError(safeErr)) {
            groundingQuotaCooldownUntil = Date.now() + GROUNDING_QUOTA_COOLDOWN_MS;
        }
        console.warn(`[WEB_ANALYSIS_GROUNDING] ${spec.stateCode} fallback to RSS+Official dossier:`, safeErr);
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
            const heading = cleanSectionHeading(String(s?.heading || s?.title || "").trim(), lang);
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

function buildAnalysisJsonSchemaDescription(
    minWords: number,
    maxWords: number,
    targetLangNameEn: string = "English",
    isNativeNonEnglish: boolean = false
): string {
    const langHeadingRule = isNativeNonEnglish
        ? `STRICT ${targetLangNameEn} SUBHEADING RULE: Write EVERY "heading" strictly in natural, punchy ${targetLangNameEn} script (3-6 words). NEVER use English words, NEVER write "Section 1", "Part 1", or ANY leading numbers/prefixes.`
        : `STRICT SUBHEADING RULE: Write EVERY "heading" as a vivid, curiosity-sparking editorial subheading (3-7 words). NEVER write "Section 1", "Part 1", or ANY leading numbers/prefixes.`;

    const bulletFormatRule = isNativeNonEnglish
        ? `Format each bullet item as "కీలక అంశం: స్పష్టమైన వివరణ" in ${targetLangNameEn} (short 2-4 word lead phrase before colon + crisp factual detail).`
        : `Format each bullet item as "Lead Phrase: crisp factual detail" (short 2-4 word boldable lead phrase before colon + concrete fact).`;

    return `Return ONLY a valid JSON object (no markdown fences) with this exact schema:
{
  "headline": "Punchy, unforgettable front-page headline (7-11 words, active voice, sharp contrast or human stakes — NO stiff bureaucratic phrasing)",
  "deck": "Gripping 1-2 sentence hook summary explaining what is really at stake for ordinary citizens (28-45 words)",
  "topicCategory": "One of: Politics, Economy, Infrastructure, Agriculture, Education, Healthcare, Governance, Environment, Business",
  "stance": "positive" | "negative" | "critical_balanced",
  "keyTakeaways": ["4 to 5 sharp scannable takeaways in 'Lead Phrase: detail' format (14-22 words each)"],
  "sections": [
    {
      "heading": "<Evocative unnumbered ${targetLangNameEn} subheading capturing the core tension or hook>",
      "paragraphs": ["3 to 4 crisp, engaging paragraphs (2-3 punchy sentences each, ~60-80 words). Paragraph 1 MUST open with a vivid scene, stark paradox, or arresting number — NEVER a boring summary recap."],
      "subpoints": ["2-3 concise highlight-box bullets — ${bulletFormatRule}"]
    },
    {
      "heading": "<Evocative unnumbered ${targetLangNameEn} subheading on verified figures vs public claims>",
      "paragraphs": ["3 to 4 sharp paragraphs contrasting outlet reports against official records (~60-85 words each)"],
      "subpoints": ["2-3 crisp data/fact bullets — ${bulletFormatRule}"]
    },
    {
      "heading": "<Evocative unnumbered ${targetLangNameEn} subheading delivering the senior editor's core argument>",
      "paragraphs": ["3 to 4 fearless, memorable analytical paragraphs backed by evidence (~65-90 words each)"],
      "subpoints": []
    },
    {
      "heading": "<Evocative unnumbered ${targetLangNameEn} subheading on who gains and who pays>",
      "paragraphs": ["3 engaging paragraphs tracing real impact on households, farmers, students, taxpayers, and businesses (~60-85 words each)"],
      "subpoints": ["2-3 stakeholder bullets — ${bulletFormatRule}"]
    },
    {
      "heading": "<Evocative unnumbered ${targetLangNameEn} subheading on what happens next and key watchpoints>",
      "paragraphs": ["2 to 3 forward-looking paragraphs with concrete accountability milestones (~60-85 words each)"],
      "subpoints": ["2-3 measurable watchpoints — ${bulletFormatRule}"]
    }
  ],
  "dataPoints": [
    { "label": "Short metric title", "value": "Exact figure / % / Rs value", "context": "Brief explanation", "source": "Source name" }
  ],
  "editorialVerdict": "Powerful, quotable 2-3 sentence closing verdict written with senior-editor authority and grounded in facts (45-70 words)",
  "stakeholderImpact": ["3 to 4 crisp citizen/policy impact bullets — ${bulletFormatRule}"],
  "tags": ["5-7 clean SEO topic tags without #"],
  "entities": {
    "people": ["Key public officials/leaders mentioned"],
    "organizations": ["Ministries, agencies, courts, bodies mentioned"],
    "locations": ["State name and key cities/districts mentioned"]
  }
}
${langHeadingRule}
DO NOT copy placeholder angle-bracket descriptions into the output.
TARGET TOTAL WORD COUNT across all fields: strictly between ${minWords} and ${maxWords} words. Provide 5 to 6 rich dataPoints. NEVER invent fake statistics; mark approximations clearly as reported estimates. NEVER mention AI, Gemini, ChatGPT, bots, or automation anywhere.`;
}

function parseDraftFromAI(rawText: string, lang: string): GeneratedLanguageDraft | null {
    const parsed = parseAIJson(rawText);
    if (!parsed || typeof parsed !== "object") return null;
    const headline = String(parsed.headline || "").trim();
    const deck = String(parsed.deck || "").trim();
    const sections = normalizeSections(parsed.sections, lang);
    if (!headline || sections.length < 3) return null;
    const rawStance = String(parsed.stance || "critical_balanced").toLowerCase();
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

    const expandPrompt = `You are a veteran Chief Editor expanding a flagship ${langNameEn} analytical feature to meet broadsheet depth (${minWords}-${maxWords} words).
Current draft is only ~${currentWc} words — enrich EVERY section with sharper storytelling, deeper historical context, explicit media-report vs official-government-data comparison, and vivid citizen-impact examples while keeping paragraphs crisp (2-3 sentences each) and punchy to read.

STYLE LOCK:
- Keep the headline sharp, punchy, and memorable (NO bureaucratic stiffening).
- Keep the opening paragraph gripping and immediate (NO dull recap lead).
- Keep EVERY section heading strictly in natural ${langNameEn} with ZERO numbers and ZERO "Section N:" prefixes.
- Keep bullets in crisp "Lead Phrase: Detail" format.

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
    primaryEventTitle: string,
    dateKey: string,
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
    const englishPrompt = `You are a veteran Chief News Editor at Alfa News writing today's (${dateKey}) flagship news-anchored Special Story for web readers covering ${spec.nameEn}, India.

MANDATORY TODAY'S NEWS ANCHOR (STRICT — NO GENERIC EDITORIALS):
"${primaryEventTitle}"
This MUST be a concrete, news-driven Special Report about TODAY'S specific event above — NOT a generic evergreen opinion piece about general state finances or vague governance complaints!

Editorial Desk Rule: Synthesize reporting from ${outletList} AND verified official records for this exact event. Write completely ORIGINAL, gripping newsroom journalism — never copy sentences verbatim.

SENIOR EDITOR NEWS-FIRST CRAFT (NON-NEGOTIABLE):
- SPECIFIC & PUNCHY HEADLINE: Write a razor-sharp 7-11 word front-page headline that NAMES the actual event/subject/leader/decision from today's news (never a vague abstract slogan).
- GRIPPING NEWS OPENING: Paragraph 1 MUST break straight into what happened today (${dateKey}) — naming the concrete event, place, leader, decision, or striking figure — hooking readers immediately. BANNED boring openings like "In recent developments...", "Over the past few years...", or vague essay intros.
- REPORT FIRST, ANALYZE SECOND: Establish all verified news facts clearly first (who, what, where, when, exact numbers), then unpack deeper meaning, policy context, and impact on ordinary citizens.
- VIVID, READABLE RHYTHM: Keep paragraphs brisk (2-3 crisp sentences each) so readers glide effortlessly from start to verdict.
- UNNUMBERED SUBHEADINGS: Every section heading must read like a compelling magazine subhead (3-7 words) — strictly NO "Section 1:", NO numbers, NO generic boilerplate labels.
- ANTI-BIAS CROSS-SOURCE CONTRAST: Because regional media is often polarized along party lines, explicitly show how different sides framed today's event (ruling-aligned claims vs opposition-aligned claims vs independent/national & fact-check reporting vs primary official documents/data). Flag spin or omissions calmly using verified evidence — never parrot one partisan outlet as gospel.

TONE & ADSENSE SAFETY RULES:
- Ground every claim strictly in verified facts of TODAY'S event (${dateKey}). Let the facts determine the tone — positive, negative, or balanced critical analysis (do NOT invent outrage or force a generic political rant).
- STRICT AdSense & Legal Safety: NO hate speech, NO communal incitement, NO defamation, NO unverified accusations, NO cheap clickbait.
- STRICT Human Framing: ZERO mention of AI, Gemini, ChatGPT, algorithms, bots, or automation. Write as Alfa News Editorial Desk.

Research Dossier for ${spec.nameEn} (${dateKey}):
${dossier}

${buildAnalysisJsonSchemaDescription(minWords, maxWords, "English", false)}`;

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
            tags: enDraft.tags || [spec.nameEn, topicCategory, "Special Report"],
            entities: {
                people: enDraft.entities?.people || [],
                organizations: enDraft.entities?.organizations || [],
                locations: Array.from(new Set([spec.nameEn, ...(enDraft.entities?.locations || [])])),
            },
        };
    }

    const stanceInstruction = stance === "positive"
        ? "Maintain the same fact-backed positive news-analysis tone focused strictly on today's event."
        : stance === "negative"
            ? "Maintain the same sharp, evidence-backed accountability tone focused strictly on today's event."
            : "Maintain a sharp, fair, fact-first investigative news-analysis tone anchored strictly to today's event.";

    const nativePrompt = `You are a legendary Senior ${spec.primaryLanguageNameEn} News Editor at Alfa News writing today's (${dateKey}) flagship news-anchored Special Story for ${spec.nameEn} (${spec.nameNative}) readers.

MANDATORY TODAY'S NEWS ANCHOR (DO NOT TURN INTO A GENERIC EDITORIAL):
"${primaryEventTitle}"
Write directly about TODAY'S specific news event above (${dateKey}) — NOT a generic essay about state economy or broad politics!
Think and write originally like a master ${spec.primaryLanguageNameEn} front-page editor — natural cadence, sharp idioms, gripping storytelling, and vivid clarity. NEVER write stiff, robotic, sentence-by-sentence translations from English!
${stanceInstruction}

Use the verified facts, numbers, source attributions, and outline below to craft an unforgettable ${minWords}-${maxWords} word Special Story in ${spec.primaryLanguageNameEn}:

Today's Event Facts Blueprint (${dateKey}):
Headline Idea: ${englishContent.headline}
Deck Idea: ${englishContent.deck}
Key Facts: ${englishContent.keyTakeaways.join(" | ")}
Verified Data Points: ${JSON.stringify(englishContent.dataPoints)}
Research Notes & Outline: ${JSON.stringify(englishContent.sections)}
Core Verdict: ${englishContent.editorialVerdict}

SENIOR ${spec.primaryLanguageNameEn.toUpperCase()} EDITOR RULES (STRICT):
1. SPECIFIC, PUNCHY FRONT-PAGE HEADLINE: Craft a razor-sharp ${spec.primaryLanguageNameEn} headline (7-11 words) that clearly NAMES today's real event/leader/scheme/decision and stops readers mid-scroll. NO vague evergreen slogans!
2. GRIPPING NEWS-FIRST OPENING: Opening paragraph MUST lead straight with today's concrete event (${dateKey}) — what happened, who acted, where, and why it matters right now. NEVER open with dry background lines like "ఇటీవల రాష్ట్రంలో..." / "ప్రభుత్వం తాజాగా...".
3. SUBHEADINGS STRICTLY IN ${spec.primaryLanguageNameEn} WITH ZERO NUMBERS: Every section "heading" MUST be crisp, bold, evocative ${spec.primaryLanguageNameEn} (3-6 words). NEVER put English headings, NEVER write "Section 1", NEVER put "1.", "2.", "విభాగం 1:" or ANY number prefix!
4. SCANNABLE, ENGAGING PROSE: Write brisk 2-3 sentence paragraphs. Clearly separate today's factual news developments from deeper analytical insight and real citizen impact.
5. HIGHLIGHT-BOX BULLETS: Write every item in "keyTakeaways", "subpoints", and "stakeholderImpact" in scannable "కీలక పదం: స్పష్టమైన వివరణ" style (short boldable phrase before colon + crisp insight).
6. Output ALL reader-facing text strictly in natural ${spec.primaryLanguageNameEn} script (standard numerals or essential proper names/source names allowed where natural).
7. Set "stance" to "${stance}" and "topicCategory" to "${topicCategory}".
8. STRICT Human Framing: ZERO mention of AI, Gemini, ChatGPT, bots, or automation.
9. AdSense & Legal Safety: Evidence-backed, non-defamatory, no hate speech.

${buildAnalysisJsonSchemaDescription(minWords, maxWords, spec.primaryLanguageNameEn, true)}`;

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
    crossCheckSources: CandidateStory[],
    groundedSources: DeepAnalysisSource[],
    outlets: StateNewsOutlet[]
): DeepAnalysisSource[] {
    const list: DeepAnalysisSource[] = [];
    const seenUrls = new Set<string>();
    const seenDomainCount = new Map<string, number>();

    const pushSafe = (s: DeepAnalysisSource, maxPerDomain = 2) => {
        if (!isSafeExternalHttpUrl(s.url)) return;
        if (seenUrls.has(s.url)) return;
        const dom = (s.domain || extractDomain(s.url)).toLowerCase();
        const used = seenDomainCount.get(dom) || 0;
        if (dom && dom !== "news.google.com" && used >= maxPerDomain) return;
        seenUrls.add(s.url);
        if (dom) seenDomainCount.set(dom, used + 1);
        list.push(s);
    };

    // 1. Official Central/State government, court, audit & RBI docs first
    for (const doc of officialDocs.slice(0, 3)) {
        pushSafe({
            name: `${doc.sourceName} (Official)`,
            domain: doc.sourceDomain || extractDomain(doc.url),
            url: doc.url,
            title: doc.title,
        }, 1);
    }
    // 2. Diverse multi-outlet articles from the winning today's event cluster
    const primaryStories = topCluster && topCluster.articles.length > 0 ? topCluster.articles : candidates;
    for (const c of primaryStories.slice(0, 4)) {
        pushSafe({
            name: c.sourceName,
            domain: c.sourceDomain || extractDomain(c.url),
            url: c.url,
            title: c.title,
        }, 1);
    }
    // 3. Cross-verification sources: independent/national outlets, fact-checkers, and rival regional papers
    for (const xc of crossCheckSources.slice(0, 5)) {
        pushSafe({
            name: xc.sourceName,
            domain: xc.sourceDomain || extractDomain(xc.url),
            url: xc.url,
            title: xc.title,
        }, 1);
    }
    // 4. Google Search grounded web verification URLs
    for (const gs of groundedSources) {
        pushSafe(gs, 1);
    }
    // 5. Only add configured outlet roots if fewer than 2 verified article/official links were collected
    if (list.length < 2) {
        for (const outlet of outlets.slice(0, 3)) {
            const alreadyHaveDomain = list.some((s) => s.domain.toLowerCase().includes(outlet.domain.toLowerCase()));
            if (!alreadyHaveDomain) {
                pushSafe({
                    name: outlet.name,
                    domain: outlet.domain,
                    url: `https://${outlet.domain}`,
                    title: `${outlet.name}`,
                });
            }
        }
    }
    return list.slice(0, 10);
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

        // 2. Research top today's news across native + English + curated outlet feeds, cluster SAME event, and fetch official gov docs
        const budget: AiCallBudget = { used: 0, max: MAX_AI_CALLS_PER_STATE };
        const recentHeadlines = await loadRecentStateHeadlines(spec.stateCode, spec.firestoreCollection);
        const { candidates, topCluster, officialDocs, crossCheckSources, primaryEventTitle } = await researchStateCandidates(
            spec,
            outlets,
            customTopics,
            recentHeadlines,
            dateKey
        );

        // Hard Fresh-News Gate: never fabricate a generic evergreen editorial when today's real stories are missing
        if (!hasUsableFreshCandidates(candidates) || !primaryEventTitle) {
            throw new Error(
                `No verified fresh news articles found for ${spec.nameEn} on ${dateKey}; aborted to prevent generating a generic editorial.`
            );
        }

        // 3. Gather verified factual dossier strictly anchored to primaryEventTitle across all source sides (1 budgeted call)
        const { brief, groundedSources } = await gatherGroundedFactsBrief(
            spec,
            outlets,
            candidates,
            topCluster,
            officialDocs,
            crossCheckSources,
            primaryEventTitle,
            dateKey,
            budget
        );

        // 4. Write deep bilingual news-anchored Special Story (1000–1500 words per language) locked to today's event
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
            primaryEventTitle,
            dateKey,
            config.minWordsPerLang,
            config.maxWordsPerLang,
            budget
        );

        const sources = pickCleanSources(candidates, topCluster, officialDocs, crossCheckSources, groundedSources, outlets);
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

    // Bounded query to discover which states already published or failed permanently for today's slot
    const completedSet = new Set<string>();
    const attemptCountMap = new Map<string, number>();
    const lastErrorMap = new Map<string, string>();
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
            } else {
                if (typeof data.attemptCount === "number") {
                    attemptCountMap.set(code, data.attemptCount);
                }
                if (typeof data.error === "string" && data.error) {
                    lastErrorMap.set(code, data.error);
                }
            }
        }
    } catch {
        // Fallback: individual doc idempotency check inside generateAndPublishStateAnalysis handles safety
    }

    const pendingCodes = INDIAN_STATE_CODES_28.filter((code) => {
        const stCfg = config.states[code];
        return !shouldSkipPendingState({
            enabled: !(stCfg && stCfg.enabled === false),
            completed: completedSet.has(code),
            attemptCount: attemptCountMap.get(code) || 0,
            lastError: lastErrorMap.get(code),
            triggeredBy,
        });
    });

    const batchSize = Math.max(1, Math.min(5, config.waveBatchSize || 5));
    const batch = pendingCodes.slice(0, batchSize);
    const results: Array<{ stateCode: StateCode; status: string; postId?: string; error?: string }> = [];

    let published = 0;
    let skipped = 0;
    let failed = 0;
    const waveStartMs = Date.now();

    // Run sequentially with a tiny pause to stay gentle on free-tier API RPM quotas
    // and stop cleanly before Cloud Run's 540s hard request timeout.
    for (let i = 0; i < batch.length; i++) {
        const elapsedMs = Date.now() - waveStartMs;
        if (!shouldStartNextStateInWave({ indexInBatch: i, elapsedMs })) {
            console.log(
                `[WEB_ANALYSIS_WAVE_BUDGET] ${slot} stopping batch at ${i}/${batch.length} after ${Math.round(elapsedMs / 1000)}s to prevent 504 timeout; remaining states roll to next wave.`
            );
            break;
        }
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
        processed: results.length,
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
