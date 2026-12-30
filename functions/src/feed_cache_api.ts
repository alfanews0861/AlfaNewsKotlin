/**
 * Alfa News Server-Side Edge-Cached Feed API (/api/feed)
 *
 * Architecture & Zero-Egress Design:
 * - Runs in asia-south1 alongside Firestore (asia-south1): Internal Google VPC = ₹0 Firestore Internet Egress.
 * - Returns Gzip-compressed, slimmed, deduplicated JSON (~30-45 KB vs ~330 KB raw) so Firebase Hosting
 *   Outgoing Bandwidth drops by 85-90% immediately for both mobile and web clients.
 * - Pre-compresses & caches encoded buffers in RAM (350 keys, 120s TTL) + shares sub-query slices
 *   (main/state/greeting/surveys) across all districts with single-flight coalescing to slash
 *   Cloud Run CPU seconds and Firestore reads.
 * - Sets CDN Cache-Control (s-maxage=300..1800, stale-while-revalidate=180..600) so Firebase Hosting
 *   Edge CDN serves thousands of concurrent opens from a single Firestore fetch.
 * - Also serves CDN-cached `verified_reporters` and `occupied_mandals` to eliminate direct client
 *   Firestore reads on the `users` collection.
 */

import * as zlib from "zlib";
import * as admin from "firebase-admin";
import { onRequest } from "firebase-functions/v2/https";
import { REGION } from "./utils";
import {
    ALL_NEWS_COLLECTIONS,
    EDITIONS,
    EXPANSION_DISTRICT_ALIASES,
    NewsCollectionName,
    StateCode,
    isPostAllowedForStateEdition,
    resolveStateCode,
} from "./editions";
import { TELUGU_DISTRICT_ALIASES } from "./location_data";
import { getCanonicalDistrict } from "./notification_engine";
import { calculateIstCalendarDaysInactive } from "./reporter_tracking";

export interface EncodedCacheEntry {
    expiresAt: number;
    payload: Record<string, any>;
    jsonBuf: Buffer;
    gzipBuf: Buffer;
}

interface SliceCacheEntry<T> {
    expiresAt: number;
    data: T;
}

const INSTANCE_CACHE_TTL_MS = 120 * 1000; // 2 min warm instance RAM shield
const SHARED_SLICE_TTL_MS = 180 * 1000; // 3 min shared sub-query shield across all districts
const ACTIVE_REPORTERS_SNAPSHOT_TTL_MS = 30 * 60 * 1000; // 30 min RAM shield for single nationwide active reporters snapshot
const VERIFIED_REPORTERS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 min RAM shield for verified reporters list
const OCCUPIED_MANDALS_CACHE_TTL_MS = 30 * 60 * 1000; // 30 min RAM shield for nationwide occupied mandals map
const REPORTER_INACTIVITY_OVERRIDE_DAYS = 5; // Match reporter_handler.ts checkMandalVacancy()
const INSTANCE_CACHE_MAX_KEYS = 500;
const SHARED_SLICE_MAX_KEYS = 240;

const instanceCache = new Map<string, EncodedCacheEntry>();
const sharedSliceCache = new Map<string, SliceCacheEntry<any>>();
const inFlightSlices = new Map<string, Promise<any>>();
const inFlightPayloads = new Map<string, Promise<EncodedCacheEntry>>();

const VERIFIED_REPORTER_ROLES = [
    "REPORTER",
    "reporter",
    "STAFF_REPORTER",
    "staff_reporter",
    "REGIONAL_INCHARGE",
    "regional_incharge",
    2,
    "2",
    3,
    "3",
];

const EXCLUDED_AUTHOR_TOKENS = [
    "alfa news desk",
    "admin",
    "సిటిజెన్",
    "citizen",
    "అజ్ఞాత",
];

export type SupportedFeedLang =
    | "te" | "en" | "hi" | "pa" | "gu"
    | "ta" | "kn" | "ml" | "mr" | "bn" | "or" | "as" | "ur";

const LANG_FIELD_KEY_MAP: Record<SupportedFeedLang, string> = {
    te: "telugu",
    en: "english",
    hi: "hi",
    pa: "pa",
    gu: "gu",
    ta: "ta",
    kn: "kn",
    ml: "ml",
    mr: "mr",
    bn: "bn",
    or: "or",
    as: "as",
    ur: "ur",
};

export function normalizePreferredLang(raw?: unknown): SupportedFeedLang | null {
    if (typeof raw !== "string") return null;
    const clean = raw.trim().toLowerCase();
    if (!clean) return null;
    if (clean === "te" || clean === "telugu") return "te";
    if (clean === "en" || clean === "english") return "en";
    if (clean === "hi" || clean === "hindi") return "hi";
    if (clean === "pa" || clean === "punjabi") return "pa";
    if (clean === "gu" || clean === "gujarati") return "gu";
    if (clean === "ta" || clean === "tamil") return "ta";
    if (clean === "kn" || clean === "kannada") return "kn";
    if (clean === "ml" || clean === "malayalam") return "ml";
    if (clean === "mr" || clean === "marathi") return "mr";
    if (clean === "bn" || clean === "bengali") return "bn";
    if (clean === "or" || clean === "odia" || clean === "oriya") return "or";
    if (clean === "as" || clean === "assamese") return "as";
    if (clean === "ur" || clean === "urdu") return "ur";
    return null;
}

/**
 * When a client specifies `?lang=te` (or `en`/`hi`/`pa`/`gu`), trims multi-language maps
 * (`headline`, `content`, `fullStory`) to ONLY the requested language to cut payload size ~40%.
 * When `preferredLang` is null (older app versions), preserves the full object unchanged.
 */
export function trimLocalizedField(raw: any, preferredLang: SupportedFeedLang | null): any {
    if (!preferredLang || !raw || typeof raw !== "object" || Array.isArray(raw)) {
        return raw;
    }
    const targetKey = LANG_FIELD_KEY_MAP[preferredLang];
    const targetVal = raw[targetKey];
    if (typeof targetVal === "string" && targetVal.trim().length > 0) {
        return { [targetKey]: targetVal };
    }
    if (preferredLang !== "te" && preferredLang !== "en" && typeof raw.local === "string" && raw.local.trim().length > 0) {
        return { local: raw.local, [targetKey]: raw.local };
    }
    return raw;
}

export function extractVerifiedReporterEntry(
    id: string,
    data: Record<string, any>
): { id: string; nameLower: string | null } | null {
    if (!id || !data) return null;
    if (data.suspended === true || data.previouslyDowngraded === true) return null;
    const roleStr = String(data.role || "").trim().toUpperCase();
    if (roleStr === "SUBSCRIBER" || roleStr === "GUEST" || roleStr === "1" || roleStr === "0") {
        return null;
    }
    const mandal = String(
        data.assignedMandal || data.mandal || data.mandalam || data.selectedMandal || ""
    ).trim();
    if (!mandal) return null;

    const rawName = String(data.name || "").trim();
    const lowerName = rawName.toLowerCase();
    const isExcludedName =
        !lowerName || EXCLUDED_AUTHOR_TOKENS.some((tok) => lowerName.includes(tok));

    return {
        id: id.trim(),
        nameLower: isExcludedName ? null : lowerName,
    };
}

function isReporterInactiveForOccupancy(
    data: Record<string, any>,
    nowMs: number = Date.now()
): boolean {
    if (data.exemptFromInactivity === true) return false;
    return calculateIstCalendarDaysInactive(data, nowMs) >= REPORTER_INACTIVITY_OVERRIDE_DAYS;
}

export function extractActiveOccupiedMandals(
    docs: Array<{ id: string; data: Record<string, any> }>,
    nowMs: number = Date.now()
): string[] {
    const occupied = new Set<string>();
    for (const { data } of docs) {
        if (!data) continue;
        if (data.suspended === true || data.previouslyDowngraded === true) continue;
        const roleStr = String(data.role || "").trim().toUpperCase();
        if (
            roleStr === "SUBSCRIBER" ||
            roleStr === "GUEST" ||
            roleStr === "1" ||
            roleStr === "0" ||
            roleStr === "ADMIN" ||
            roleStr === "EDITOR"
        ) {
            continue;
        }
        if (isReporterInactiveForOccupancy(data, nowMs)) continue;
        const candidates = [
            data.assignedMandal,
            data.mandal,
            data.mandalam,
            data.selectedMandal,
        ];
        for (const c of candidates) {
            const cleaned = String(c || "").trim();
            if (cleaned.length > 0) {
                occupied.add(cleaned);
                break;
            }
        }
    }
    return Array.from(occupied);
}

/**
 * Groups all active reporters' occupied mandals by canonical district name
 * into one compact nationwide map (~3-5 KB gzipped for all of India).
 * Excludes reporters who have been inactive for 5+ IST calendar days (unless exempt)
 * so recruitment ads display those mandals as vacant — matching checkMandalVacancy().
 */
export function buildOccupiedMandalsByDistrict(
    docs: Array<{ id: string; data: Record<string, any> }>,
    nowMs: number = Date.now()
): Record<string, string[]> {
    const byDistrictSets = new Map<string, Set<string>>();

    for (const { data } of docs) {
        if (!data) continue;
        if (data.suspended === true || data.previouslyDowngraded === true) continue;
        const roleStr = String(data.role || "").trim().toUpperCase();
        if (
            roleStr === "SUBSCRIBER" ||
            roleStr === "GUEST" ||
            roleStr === "1" ||
            roleStr === "0" ||
            roleStr === "ADMIN" ||
            roleStr === "EDITOR"
        ) {
            continue;
        }
        if (isReporterInactiveForOccupancy(data, nowMs)) continue;

        const rawDistrict = String(data.district || data.state_district || "").trim();
        if (!rawDistrict) continue;

        const mandal = [
            data.assignedMandal,
            data.mandal,
            data.mandalam,
            data.selectedMandal,
        ]
            .map((v) => String(v || "").trim())
            .find((v) => v.length > 0);
        if (!mandal) continue;

        const lowerDist = rawDistrict.toLowerCase();
        const canonicalDist =
            TELUGU_DISTRICT_ALIASES[rawDistrict] ||
            TELUGU_DISTRICT_ALIASES[lowerDist] ||
            EXPANSION_DISTRICT_ALIASES[rawDistrict] ||
            EXPANSION_DISTRICT_ALIASES[lowerDist] ||
            getCanonicalDistrict(rawDistrict) ||
            rawDistrict;

        let set = byDistrictSets.get(canonicalDist);
        if (!set) {
            set = new Set<string>();
            byDistrictSets.set(canonicalDist, set);
        }
        set.add(mandal);
    }

    const out: Record<string, string[]> = {};
    for (const [dist, set] of byDistrictSets.entries()) {
        if (set.size > 0) {
            out[dist] = Array.from(set);
        }
    }
    return out;
}

export function clearFeedInstanceCache(): void {
    instanceCache.clear();
    sharedSliceCache.clear();
}

export function resolveSafeCollection(raw?: string | null): NewsCollectionName {
    const clean = (raw || "").trim();
    if ((ALL_NEWS_COLLECTIONS as string[]).includes(clean)) {
        return clean as NewsCollectionName;
    }
    return "news";
}

export function clampLimit(raw: unknown, defaultVal: number, minVal = 5, maxVal = 35): number {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return defaultVal;
    return Math.max(minVal, Math.min(maxVal, Math.floor(parsed)));
}

export function extractTimestampMs(raw: any): number {
    if (!raw) return Date.now();
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (typeof raw?.toMillis === "function") return raw.toMillis();
    if (typeof raw?.seconds === "number") return raw.seconds * 1000;
    if (raw instanceof Date) return raw.getTime();
    return Date.now();
}

/**
 * Builds up to 10 deduplicated Firestore query aliases for a district
 * (canonical name + requested spelling + known English/Telugu/native aliases).
 */
export function getDistrictQueryAliases(rawDistrict?: string | null): string[] {
    if (!rawDistrict || typeof rawDistrict !== "string") return [];
    const trimmed = rawDistrict.trim();
    if (!trimmed) return [];

    const set = new Set<string>();
    set.add(trimmed);

    const spaceNorm = trimmed.replace(/-/g, " ").replace(/\s+/g, " ").trim();
    const canonical = getCanonicalDistrict(trimmed) || (spaceNorm !== trimmed ? getCanonicalDistrict(spaceNorm) : null);
    if (canonical) set.add(canonical);

    const lower = trimmed.toLowerCase();
    const spaceLower = spaceNorm.toLowerCase();
    const mappedTelugu =
        TELUGU_DISTRICT_ALIASES[trimmed] ||
        TELUGU_DISTRICT_ALIASES[lower] ||
        TELUGU_DISTRICT_ALIASES[spaceNorm] ||
        TELUGU_DISTRICT_ALIASES[spaceLower];
    if (mappedTelugu) set.add(mappedTelugu);

    const mappedExpansion =
        EXPANSION_DISTRICT_ALIASES[trimmed] ||
        EXPANSION_DISTRICT_ALIASES[lower] ||
        EXPANSION_DISTRICT_ALIASES[spaceNorm] ||
        EXPANSION_DISTRICT_ALIASES[spaceLower];
    if (mappedExpansion) set.add(mappedExpansion);

    const targetSet = new Set<string>(
        [canonical, mappedTelugu, mappedExpansion, trimmed, spaceNorm]
            .filter((v): v is string => Boolean(v && v.trim()))
            .map((v) => v.trim().toLowerCase())
    );

    for (const [alias, target] of Object.entries(TELUGU_DISTRICT_ALIASES)) {
        if (targetSet.has(target.toLowerCase())) {
            set.add(alias);
            if (set.size >= 10) break;
        }
    }

    if (set.size < 10) {
        for (const [alias, target] of Object.entries(EXPANSION_DISTRICT_ALIASES)) {
            if (targetSet.has(target.toLowerCase())) {
                set.add(alias);
                if (set.size >= 10) break;
            }
        }
    }

    return Array.from(set).filter((v) => v.length > 0).slice(0, 10);
}

/**
 * Slim serializer returning ONLY fields needed by Android & Web NewsCard / ArticleView / FeedBlender.
 * Strips heavy internal/scraper/AI debug fields and optionally trims localized maps to active language.
 */
/**
 * Excludes web-only long-form analytical articles from mobile app home/local feeds.
 */
export function isPostAllowedForMobileFeed(data: Record<string, any> | null | undefined): boolean {
    return data?.webOnly !== true;
}

export function serializeSlimNewsPost(
    id: string,
    data: Record<string, any>,
    preferredLang: SupportedFeedLang | null = null,
    includeAnalysisMeta: boolean = false
): Record<string, any> {
    const out: Record<string, any> = {
        id,
        headline: trimLocalizedField(data.headline ?? "", preferredLang),
        content: trimLocalizedField(data.content ?? "", preferredLang),
        mediaUrl: data.mediaUrl ?? "",
        mediaType: data.mediaType ?? "IMAGE",
        postFormat: data.postFormat ?? "VERTICAL",
        reporter: data.reporter ?? { id: "", name: "" },
        location: data.location ?? "",
        timestamp: extractTimestampMs(data.timestamp ?? data.createdAt ?? data.publishedAt),
        categories: Array.isArray(data.categories) ? data.categories : [],
        likes: typeof data.likes === "number" ? data.likes : 0,
        comments: typeof data.comments === "number" ? data.comments : 0,
        shares: typeof data.shares === "number" ? data.shares : 0,
        approved: data.approved === true,
        district: data.district ?? "State",
        category: data.category ?? "General News",
    };

    if (data.fullStory) out.fullStory = trimLocalizedField(data.fullStory, preferredLang);
    if (Array.isArray(data.mediaUrls) && data.mediaUrls.length > 0) out.mediaUrls = data.mediaUrls;
    if (Array.isArray(data.mediaTypes) && data.mediaTypes.length > 0) out.mediaTypes = data.mediaTypes;
    if (data.youtubeUrl) out.youtubeUrl = data.youtubeUrl;
    if (data.thumbnailUrl) out.thumbnailUrl = data.thumbnailUrl;
    if (Array.isArray(data.tags) && data.tags.length > 0) out.tags = data.tags;
    if (data.localAdUrl) out.localAdUrl = data.localAdUrl;
    if (data.localAdContact) out.localAdContact = data.localAdContact;
    if (data.originalUrl) out.originalUrl = data.originalUrl;
    if (data.affiliateUrl) out.affiliateUrl = data.affiliateUrl;
    if (data.verificationStatus) out.verificationStatus = data.verificationStatus;
    if (data.type) out.type = data.type;
    if (data.aiProcessed === true) out.aiProcessed = true;
    if (data.isReporter === true) out.isReporter = true;
    if (data.isCitizen === true) out.isCitizen = true;
    if (data.isGlobal === true) out.isGlobal = true;
    if (data.isNationalBroadcast === true) out.isNationalBroadcast = true;
    if (data.broadcastGroupId) out.broadcastGroupId = data.broadcastGroupId;
    if (data.constituency) out.constituency = data.constituency;
    if (data.mandal) out.mandal = data.mandal;
    if (data.state) out.state = data.state;
    if (data.stateCode) out.stateCode = data.stateCode;
    if (data.language) out.language = data.language;
    if (data.status) out.status = data.status;
    if (data.webOnly === true) out.webOnly = true;
    if (data.isSpecialStory === true) out.isSpecialStory = true;
    if (typeof data.qualityScore === "number") out.qualityScore = data.qualityScore;
    if (data.originalReporterId) out.originalReporterId = data.originalReporterId;
    if (data.processingType) out.processingType = data.processingType;
    if (includeAnalysisMeta && data.articleFormat === "deep_analysis") {
        out.articleFormat = "deep_analysis";
        if (data.editionSlot) out.editionSlot = data.editionSlot;
        if (data.editionDateKey) out.editionDateKey = data.editionDateKey;
        if (typeof data.readingTimeMinutes === "number") out.readingTimeMinutes = data.readingTimeMinutes;
        if (typeof data.wordCount === "number") out.wordCount = data.wordCount;
        if (data.stance) out.stance = data.stance;
    }

    // Preserve survey interactive fields when serializing survey posts
    if (data.type === "survey") {
        if (Array.isArray(data.surveyQuestions) && data.surveyQuestions.length > 0) {
            out.surveyQuestions = data.surveyQuestions;
        }
        if (data.isMultiPage === true) out.isMultiPage = true;
        if (typeof data.fakeVotesBase === "number") out.fakeVotesBase = data.fakeVotesBase;
        if (data.surveyCreatedAt) out.surveyCreatedAt = extractTimestampMs(data.surveyCreatedAt);
        if (data.votes && typeof data.votes === "object") out.votes = data.votes;
        if (typeof data.realVotesCount === "number") out.realVotesCount = data.realVotesCount;
        if (typeof data.expiryTimestamp === "number") out.expiryTimestamp = data.expiryTimestamp;
    }

    return out;
}

export function parseOptionalCursorMs(raw: unknown): number | null {
    if (raw === undefined || raw === null || raw === "") return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return Math.floor(parsed);
}

export function buildFeedCacheKey(
    type: string,
    col: NewsCollectionName,
    stateCode: StateCode | null,
    canonicalDistrict: string,
    limitVal: number,
    cursorTag = "",
    preferredLang: SupportedFeedLang | null = null
): string {
    const langPart = preferredLang ? `|${preferredLang}` : "";
    return cursorTag
        ? `${type}|${col}|${stateCode || "ALL"}|${canonicalDistrict || "NONE"}|${limitVal}|${cursorTag}${langPart}`
        : `${type}|${col}|${stateCode || "ALL"}|${canonicalDistrict || "NONE"}|${limitVal}${langPart}`;
}

export function encodePayloadWithGzip(payload: Record<string, any>): { jsonBuf: Buffer; gzipBuf: Buffer } {
    const jsonBuf = Buffer.from(JSON.stringify(payload), "utf8");
    const gzipBuf = zlib.gzipSync(jsonBuf, { level: 6 });
    return { jsonBuf, gzipBuf };
}

function getFromInstanceCache(key: string): EncodedCacheEntry | null {
    const entry = instanceCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        instanceCache.delete(key);
        return null;
    }
    return entry;
}

function setInInstanceCache(
    key: string,
    payload: Record<string, any>,
    ttlMs: number = INSTANCE_CACHE_TTL_MS
): EncodedCacheEntry {
    if (instanceCache.size >= INSTANCE_CACHE_MAX_KEYS) {
        const oldestKey = instanceCache.keys().next().value;
        if (oldestKey) instanceCache.delete(oldestKey);
    }
    const { jsonBuf, gzipBuf } = encodePayloadWithGzip(payload);
    const entry: EncodedCacheEntry = {
        expiresAt: Date.now() + ttlMs,
        payload,
        jsonBuf,
        gzipBuf,
    };
    instanceCache.set(key, entry);
    return entry;
}

/**
 * Shared sub-query RAM cache with single-flight coalescing.
 * Prevents 59+ districts from redundantly querying identical `main`, `statePosts`,
 * `greeting`, and `activeSurveys` slices on the same warm container.
 */
async function getOrFetchSharedSlice<T>(
    sliceKey: string,
    ttlMs: number,
    fetcher: () => Promise<T>
): Promise<T> {
    const cached = sharedSliceCache.get(sliceKey);
    if (cached && Date.now() <= cached.expiresAt) {
        return cached.data as T;
    }
    const existingFlight = inFlightSlices.get(sliceKey);
    if (existingFlight) {
        return existingFlight as Promise<T>;
    }
    const promise = (async () => {
        try {
            const data = await fetcher();
            if (sharedSliceCache.size >= SHARED_SLICE_MAX_KEYS) {
                const oldestKey = sharedSliceCache.keys().next().value;
                if (oldestKey) sharedSliceCache.delete(oldestKey);
            }
            sharedSliceCache.set(sliceKey, { expiresAt: Date.now() + ttlMs, data });
            return data;
        } finally {
            inFlightSlices.delete(sliceKey);
        }
    })();
    inFlightSlices.set(sliceKey, promise);
    return promise;
}

async function getOrBuildEncodedEntry(
    cacheKey: string,
    ttlMs: number,
    builder: () => Promise<Record<string, any>>
): Promise<{ entry: EncodedCacheEntry; cacheHit: boolean }> {
    const cached = getFromInstanceCache(cacheKey);
    if (cached) {
        return { entry: cached, cacheHit: true };
    }
    const inFlight = inFlightPayloads.get(cacheKey);
    if (inFlight) {
        const entry = await inFlight;
        return { entry, cacheHit: true };
    }
    const promise = (async () => {
        try {
            const payload = await builder();
            return setInInstanceCache(cacheKey, payload, ttlMs);
        } finally {
            inFlightPayloads.delete(cacheKey);
        }
    })();
    inFlightPayloads.set(cacheKey, promise);
    const entry = await promise;
    return { entry, cacheHit: false };
}

function sendEncodedResponse(
    req: { headers?: Record<string, any> },
    res: any,
    entry: EncodedCacheEntry,
    cacheControlHeader: string,
    cacheStatus: "HIT" | "MISS"
): void {
    const acceptEncoding = String(req.headers?.["accept-encoding"] || "").toLowerCase();
    const useGzip = acceptEncoding.includes("gzip");

    res.set("Content-Type", "application/json; charset=utf-8");
    res.set("Cache-Control", cacheControlHeader);
    res.set("Vary", "Accept-Encoding");
    res.set("X-Alfa-Cache", cacheStatus);

    if (useGzip) {
        res.set("Content-Encoding", "gzip");
        res.set("Content-Length", String(entry.gzipBuf.length));
        res.status(200).send(entry.gzipBuf);
    } else {
        res.set("Content-Length", String(entry.jsonBuf.length));
        res.status(200).send(entry.jsonBuf);
    }
}

interface RawDocRecord {
    id: string;
    data: Record<string, any>;
}

async function safeQueryDocRecords(
    q: admin.firestore.Query
): Promise<RawDocRecord[]> {
    try {
        const snap = await q.get();
        return snap.docs.map((d) => ({ id: d.id, data: d.data() || {} }));
    } catch (err: any) {
        console.warn("[getCachedFeed] Query warning:", err?.message || err);
        return [];
    }
}

export const getCachedFeed = onRequest(
    {
        region: REGION,
        cors: true,
        memory: "512MiB",
        maxInstances: 10,
        concurrency: 80,
        timeoutSeconds: 15,
    },
    async (req, res) => {
        if (req.method !== "GET" && req.method !== "HEAD") {
            res.status(405).json({ ok: false, error: "Method not allowed" });
            return;
        }

        try {
            const rawType = String(req.query.type || "home").toLowerCase().trim();

            const loadNationwideActiveReporters = () =>
                getOrFetchSharedSlice("active_reporters_snapshot|v2", ACTIVE_REPORTERS_SNAPSHOT_TTL_MS, () => {
                    const db = admin.firestore();
                    return safeQueryDocRecords(
                        db.collection("users")
                            .where("role", "in", VERIFIED_REPORTER_ROLES.slice(0, 10))
                            .select(
                                "role",
                                "name",
                                "district",
                                "state_district",
                                "assignedMandal",
                                "mandal",
                                "mandalam",
                                "selectedMandal",
                                "suspended",
                                "previouslyDowngraded",
                                "exemptFromInactivity",
                                "lastPostTimestamp",
                                "reporterActivity.lastApprovedPostAt",
                                "promotedAt",
                                "rejoinedAt",
                                "roleUpdatedAt",
                                "joinedAt",
                                "createdAt",
                                "timestamp"
                            )
                            .limit(2500)
                    );
                });

            if (rawType === "verified_reporters") {
                const vrCacheKey = "verified_reporters|v1";
                const vrCacheControl = "public, max-age=900, s-maxage=3600, stale-while-revalidate=1800";

                const { entry, cacheHit } = await getOrBuildEncodedEntry(
                    vrCacheKey,
                    VERIFIED_REPORTERS_CACHE_TTL_MS,
                    async () => {
                        const snapDocs = await loadNationwideActiveReporters();

                        const idSet = new Set<string>();
                        const nameSet = new Set<string>();
                        for (const d of snapDocs) {
                            const parsed = extractVerifiedReporterEntry(d.id, d.data);
                            if (!parsed) continue;
                            idSet.add(parsed.id);
                            if (parsed.nameLower) nameSet.add(parsed.nameLower);
                        }

                        return {
                            ok: true,
                            type: "verified_reporters",
                            cachedAt: Date.now(),
                            ids: Array.from(idSet),
                            names: Array.from(nameSet),
                        };
                    }
                );

                sendEncodedResponse(req, res, entry, vrCacheControl, cacheHit ? "HIT" : "MISS");
                return;
            }

            if (rawType === "occupied_mandals_map") {
                // Single global URL across ALL of India (all 750+ districts share 1 CDN object for 2 hours).
                // Zero query-param fragmentation, zero cache-busting risk, ~3-5 KB gzipped.
                const mapCacheKey = "occupied_mandals_map|v2";
                const mapCacheControl = "public, max-age=1800, s-maxage=7200, stale-while-revalidate=3600";

                const { entry, cacheHit } = await getOrBuildEncodedEntry(
                    mapCacheKey,
                    OCCUPIED_MANDALS_CACHE_TTL_MS,
                    async () => {
                        const snapDocs = await loadNationwideActiveReporters();
                        const byDistrict = buildOccupiedMandalsByDistrict(snapDocs);
                        return {
                            ok: true,
                            type: "occupied_mandals_map",
                            cachedAt: Date.now(),
                            byDistrict,
                        };
                    }
                );

                sendEncodedResponse(req, res, entry, mapCacheControl, cacheHit ? "HIT" : "MISS");
                return;
            }

            if (rawType === "occupied_mandals") {
                const rawDistrict = req.query.district ? String(req.query.district).trim() : "";
                if (!rawDistrict) {
                    res.status(400).json({ ok: false, error: "Missing district parameter" });
                    return;
                }
                const canonicalDistrict =
                    getCanonicalDistrict(rawDistrict) ||
                    EXPANSION_DISTRICT_ALIASES[rawDistrict] ||
                    EXPANSION_DISTRICT_ALIASES[rawDistrict.toLowerCase()] ||
                    rawDistrict;

                const omCacheKey = `occupied_mandals|${canonicalDistrict.toLowerCase()}`;
                const omCacheControl = "public, max-age=1800, s-maxage=7200, stale-while-revalidate=3600";

                // Served from the single nationwide active reporters RAM snapshot (ZERO per-district Firestore queries!)
                const { entry, cacheHit } = await getOrBuildEncodedEntry(
                    omCacheKey,
                    OCCUPIED_MANDALS_CACHE_TTL_MS,
                    async () => {
                        const snapDocs = await loadNationwideActiveReporters();
                        const byDistrict = buildOccupiedMandalsByDistrict(snapDocs);
                        const aliases = getDistrictQueryAliases(rawDistrict);
                        const aliasSet = new Set(
                            [rawDistrict, canonicalDistrict, ...aliases].map((a) => a.trim().toLowerCase())
                        );

                        const matched = new Set<string>();
                        for (const [distKey, mandals] of Object.entries(byDistrict)) {
                            if (aliasSet.has(distKey.trim().toLowerCase())) {
                                for (const m of mandals) matched.add(m);
                            }
                        }

                        return {
                            ok: true,
                            type: "occupied_mandals",
                            district: canonicalDistrict,
                            cachedAt: Date.now(),
                            occupiedMandals: Array.from(matched),
                        };
                    }
                );

                sendEncodedResponse(req, res, entry, omCacheControl, cacheHit ? "HIT" : "MISS");
                return;
            }

            const feedType: "home" | "local" | "portal" =
                rawType === "local" ? "local" : rawType === "portal" ? "portal" : "home";

            const col = resolveSafeCollection(req.query.col ? String(req.query.col) : "news");
            const rawState = req.query.state ? String(req.query.state).trim() : "";
            const rawDistrict = req.query.district ? String(req.query.district).trim() : "";
            const preferredLang = normalizePreferredLang(req.query.lang);

            const resolvedState: StateCode | null =
                resolveStateCode(rawState, rawDistrict) || null;
            const districtAliases = getDistrictQueryAliases(rawDistrict);
            const canonicalDistrict =
                getCanonicalDistrict(rawDistrict) ||
                EXPANSION_DISTRICT_ALIASES[rawDistrict] ||
                EXPANSION_DISTRICT_ALIASES[rawDistrict.toLowerCase()] ||
                rawDistrict;

            const defaultLimit = feedType === "portal" ? 30 : feedType === "local" ? 20 : 25;
            const reqLimit = clampLimit(req.query.limit, defaultLimit, 5, 35);

            const beforeMs = parseOptionalCursorMs(req.query.beforeMs);
            const mainBeforeMs = parseOptionalCursorMs(req.query.mainBeforeMs) ?? beforeMs;
            const localBeforeMs = parseOptionalCursorMs(req.query.localBeforeMs) ?? beforeMs;
            const rawCats = req.query.cat ? String(req.query.cat).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 10) : [];
            const stateOnly = String(req.query.stateOnly || "") === "1";
            const isPaginated = mainBeforeMs !== null || localBeforeMs !== null;
            const portalTag = feedType === "portal"
                ? `p${beforeMs || 0}_s${stateOnly ? 1 : 0}_c${rawCats.join("+")}`
                : "";
            const cursorTag = isPaginated
                ? `m${mainBeforeMs || 0}_l${localBeforeMs || 0}${portalTag ? `_${portalTag}` : ""}`
                : portalTag;

            const cacheKey = buildFeedCacheKey(
                feedType,
                col,
                resolvedState,
                canonicalDistrict,
                reqLimit,
                cursorTag,
                preferredLang
            );

            const cacheControlHeader = isPaginated
                ? "public, max-age=180, s-maxage=600, stale-while-revalidate=300"
                : "public, max-age=60, s-maxage=300, stale-while-revalidate=180";

            const { entry, cacheHit } = await getOrBuildEncodedEntry(
                cacheKey,
                INSTANCE_CACHE_TTL_MS,
                async () => {
                    const db = admin.firestore();
                    const newsRef = db.collection(col);
                    const stateAliases = resolvedState
                        ? (EDITIONS[resolvedState]?.stateAliases || [resolvedState]).slice(0, 10)
                        : [];

                    if (feedType === "home") {
                        const mainSliceKey = `main|${col}|${reqLimit}|${mainBeforeMs || 0}`;
                        const stateSliceKey = stateAliases.length > 0
                            ? `state|${col}|${resolvedState}|${mainBeforeMs || 0}`
                            : null;
                        const localSliceKey = districtAliases.length > 0
                            ? `local|${col}|${canonicalDistrict}|12|${localBeforeMs || 0}`
                            : null;
                        const greetingSliceKey = !isPaginated ? `greeting|${col}` : null;
                        const surveysSliceKey = !isPaginated ? `surveys|${col}` : null;

                        const [mainDocs, stateDocs, localDocs, greetingDocs, surveyDocs] = await Promise.all([
                            getOrFetchSharedSlice(mainSliceKey, SHARED_SLICE_TTL_MS, () => {
                                const mainBase = newsRef
                                    .where("approved", "==", true)
                                    .orderBy("timestamp", "desc");
                                const mainQuery = (mainBeforeMs !== null
                                    ? mainBase.startAfter(admin.firestore.Timestamp.fromMillis(mainBeforeMs))
                                    : mainBase
                                ).limit(reqLimit);
                                return safeQueryDocRecords(mainQuery);
                            }),
                            stateSliceKey
                                ? getOrFetchSharedSlice(stateSliceKey, SHARED_SLICE_TTL_MS, () => {
                                    const stateBase = newsRef
                                        .where("approved", "==", true)
                                        .where("state", "in", stateAliases)
                                        .orderBy("timestamp", "desc");
                                    const stateQuery = (mainBeforeMs !== null
                                        ? stateBase.startAfter(admin.firestore.Timestamp.fromMillis(mainBeforeMs))
                                        : stateBase
                                    ).limit(12);
                                    return safeQueryDocRecords(stateQuery);
                                })
                                : Promise.resolve([] as RawDocRecord[]),
                            localSliceKey
                                ? getOrFetchSharedSlice(localSliceKey, SHARED_SLICE_TTL_MS, () => {
                                    const localBase = districtAliases.length > 1
                                        ? newsRef
                                            .where("approved", "==", true)
                                            .where("district", "in", districtAliases)
                                            .orderBy("timestamp", "desc")
                                        : newsRef
                                            .where("approved", "==", true)
                                            .where("district", "==", districtAliases[0])
                                            .orderBy("timestamp", "desc");
                                    const localQuery = (localBeforeMs !== null
                                        ? localBase.startAfter(admin.firestore.Timestamp.fromMillis(localBeforeMs))
                                        : localBase
                                    ).limit(12);
                                    return safeQueryDocRecords(localQuery);
                                })
                                : Promise.resolve([] as RawDocRecord[]),
                            greetingSliceKey
                                ? getOrFetchSharedSlice(greetingSliceKey, SHARED_SLICE_TTL_MS, () =>
                                    safeQueryDocRecords(
                                        newsRef
                                            .where("approved", "==", true)
                                            .where("type", "==", "greeting")
                                            .orderBy("timestamp", "desc")
                                            .limit(1)
                                    )
                                )
                                : Promise.resolve([] as RawDocRecord[]),
                            surveysSliceKey
                                ? getOrFetchSharedSlice(surveysSliceKey, SHARED_SLICE_TTL_MS, () =>
                                    safeQueryDocRecords(
                                        newsRef
                                            .where("type", "==", "survey")
                                            .where("approved", "==", true)
                                            .orderBy("timestamp", "desc")
                                            .limit(3)
                                    )
                                )
                                : Promise.resolve([] as RawDocRecord[]),
                        ]);

                        const main = mainDocs
                            .filter((d) => isPostAllowedForMobileFeed(d.data) && isPostAllowedForStateEdition(d.data, resolvedState))
                            .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang));
                        const mainIdSet = new Set(main.map((p) => p.id));

                        // Preserve exact stateLastTs cursor BEFORE deduplicating statePosts against main
                        const stateLastTs = stateDocs.length > 0
                            ? extractTimestampMs(
                                stateDocs[stateDocs.length - 1].data.timestamp ??
                                stateDocs[stateDocs.length - 1].data.createdAt ??
                                stateDocs[stateDocs.length - 1].data.publishedAt
                            )
                            : null;

                        // Eliminate 100% redundant duplicate posts already present in `main` (~70 KB savings!)
                        const statePosts = stateDocs
                            .filter((d) => !mainIdSet.has(d.id) && isPostAllowedForMobileFeed(d.data) && isPostAllowedForStateEdition(d.data, resolvedState))
                            .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang));

                        const local = localDocs
                            .filter((d) => isPostAllowedForMobileFeed(d.data) && isPostAllowedForStateEdition(d.data, resolvedState))
                            .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang));
                        const greeting = greetingDocs.length > 0
                            ? serializeSlimNewsPost(greetingDocs[0].id, greetingDocs[0].data, preferredLang)
                            : null;
                        const activeSurveys = !isPaginated
                            ? surveyDocs
                                .filter((d) => isPostAllowedForMobileFeed(d.data) && isPostAllowedForStateEdition(d.data, resolvedState))
                                .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang))
                            : undefined;

                        const homePayload: Record<string, any> = {
                            ok: true,
                            type: "home",
                            col,
                            state: resolvedState,
                            district: canonicalDistrict || null,
                            cachedAt: Date.now(),
                            main,
                            statePosts,
                            local,
                            greeting,
                            cursors: {
                                mainLastTs: main.length > 0 ? main[main.length - 1].timestamp : null,
                                stateLastTs,
                                localLastTs: local.length > 0 ? local[local.length - 1].timestamp : null,
                            },
                        };
                        if (activeSurveys !== undefined) {
                            homePayload.activeSurveys = activeSurveys;
                        }
                        return homePayload;
                    }

                    if (feedType === "local") {
                        const localFullSliceKey = `local_full|${col}|${resolvedState || "ALL"}|${canonicalDistrict || "NONE"}|${reqLimit}|${localBeforeMs || 0}`;
                        const docs = await getOrFetchSharedSlice(localFullSliceKey, SHARED_SLICE_TTL_MS, async () => {
                            let fetched: RawDocRecord[] = [];
                            const localStartAfter = localBeforeMs !== null
                                ? admin.firestore.Timestamp.fromMillis(localBeforeMs)
                                : null;

                            if (districtAliases.length > 0) {
                                const primaryBase = districtAliases.length > 1
                                    ? newsRef
                                        .where("approved", "==", true)
                                        .where("district", "in", districtAliases)
                                        .orderBy("timestamp", "desc")
                                    : newsRef
                                        .where("approved", "==", true)
                                        .where("district", "==", districtAliases[0])
                                        .orderBy("timestamp", "desc");
                                const primaryQuery = (localStartAfter
                                    ? primaryBase.startAfter(localStartAfter)
                                    : primaryBase
                                ).limit(reqLimit);

                                fetched = await safeQueryDocRecords(primaryQuery);

                                if (fetched.length === 0) {
                                    const catBase = newsRef
                                        .where("approved", "==", true)
                                        .where("categories", "array-contains-any", districtAliases)
                                        .orderBy("timestamp", "desc");
                                    const catFallback = (localStartAfter
                                        ? catBase.startAfter(localStartAfter)
                                        : catBase
                                    ).limit(reqLimit);
                                    fetched = await safeQueryDocRecords(catFallback);
                                }
                            }

                            if (fetched.length === 0 && !localStartAfter && stateAliases.length > 0) {
                                const stateFallback = newsRef
                                    .where("approved", "==", true)
                                    .where("state", "in", stateAliases)
                                    .orderBy("timestamp", "desc")
                                    .limit(Math.min(reqLimit, 15));
                                fetched = await safeQueryDocRecords(stateFallback);
                            }

                            if (fetched.length === 0 && !localStartAfter) {
                                const generalFallback = newsRef
                                    .where("approved", "==", true)
                                    .orderBy("timestamp", "desc")
                                    .limit(Math.min(reqLimit, 15));
                                fetched = await safeQueryDocRecords(generalFallback);
                            }
                            return fetched;
                        });

                        const posts = docs
                            .filter((d) => isPostAllowedForMobileFeed(d.data) && isPostAllowedForStateEdition(d.data, resolvedState))
                            .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang));
                        return {
                            ok: true,
                            type: "local",
                            col,
                            state: resolvedState,
                            district: canonicalDistrict || null,
                            cachedAt: Date.now(),
                            posts,
                            cursors: {
                                lastTs: posts.length > 0 ? posts[posts.length - 1].timestamp : null,
                            },
                        };
                    }

                    // type === "portal": combined homepage snapshot or filtered category/district/state/paginated slice for Web Portal
                    const portalStartAfter = beforeMs !== null
                        ? admin.firestore.Timestamp.fromMillis(beforeMs)
                        : null;

                    if (districtAliases.length > 0) {
                        const distBase = districtAliases.length > 1
                            ? newsRef.where("approved", "==", true).where("district", "in", districtAliases).orderBy("timestamp", "desc")
                            : newsRef.where("approved", "==", true).where("district", "==", districtAliases[0]).orderBy("timestamp", "desc");
                        const distQuery = (portalStartAfter ? distBase.startAfter(portalStartAfter) : distBase).limit(reqLimit);
                        let distDocs = await safeQueryDocRecords(distQuery);
                        if (distDocs.length === 0) {
                            const catBase = newsRef
                                .where("approved", "==", true)
                                .where("categories", "array-contains-any", districtAliases)
                                .orderBy("timestamp", "desc");
                            const catFallback = (portalStartAfter ? catBase.startAfter(portalStartAfter) : catBase).limit(reqLimit);
                            distDocs = await safeQueryDocRecords(catFallback);
                        }
                        if (distDocs.length === 0 && !portalStartAfter && stateAliases.length > 0) {
                            const stateScanSliceKey = `portal_state_scan|${col}|${resolvedState}`;
                            const statePool = await getOrFetchSharedSlice(stateScanSliceKey, SHARED_SLICE_TTL_MS, () =>
                                safeQueryDocRecords(
                                    newsRef
                                        .where("approved", "==", true)
                                        .where("state", "in", stateAliases)
                                        .orderBy("timestamp", "desc")
                                        .limit(80)
                                )
                            );
                            const aliasLowerList = districtAliases
                                .map((a) => a.toLowerCase().trim())
                                .filter((a) => a.length >= 3);
                            distDocs = statePool.filter((d) => {
                                const data = d.data || {};
                                const haystack = [
                                    data.district,
                                    data.location,
                                    data.mandal,
                                    data.constituency,
                                    ...(Array.isArray(data.categories) ? data.categories : []),
                                    ...(Array.isArray(data.tags) ? data.tags : []),
                                    typeof data.headline === "string"
                                        ? data.headline
                                        : [data.headline?.telugu, data.headline?.english, data.headline?.local, data.headline?.hi, data.headline?.pa, data.headline?.gu].filter(Boolean).join(" "),
                                ]
                                    .filter(Boolean)
                                    .join(" ")
                                    .toLowerCase();
                                return aliasLowerList.some((tok) => haystack.includes(tok));
                            }).slice(0, reqLimit);
                        }
                        const posts = distDocs
                            .filter((d) => isPostAllowedForStateEdition(d.data, resolvedState))
                            .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang, true));
                        return {
                            ok: true,
                            type: "portal",
                            col,
                            state: resolvedState || "AP",
                            district: canonicalDistrict || null,
                            cachedAt: Date.now(),
                            posts,
                            cursors: { lastTs: posts.length > 0 ? posts[posts.length - 1].timestamp : null },
                        };
                    }

                    if (rawCats.length > 0) {
                        const catBase = rawCats.length > 1
                            ? newsRef.where("approved", "==", true).where("categories", "array-contains-any", rawCats).orderBy("timestamp", "desc")
                            : newsRef.where("approved", "==", true).where("categories", "array-contains", rawCats[0]).orderBy("timestamp", "desc");
                        const catQuery = (portalStartAfter ? catBase.startAfter(portalStartAfter) : catBase).limit(reqLimit);
                        const catDocs = await safeQueryDocRecords(catQuery);
                        const posts = catDocs
                            .filter((d) => isPostAllowedForStateEdition(d.data, resolvedState))
                            .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang, true));
                        return {
                            ok: true,
                            type: "portal",
                            col,
                            state: resolvedState || "AP",
                            cachedAt: Date.now(),
                            posts,
                            cursors: { lastTs: posts.length > 0 ? posts[posts.length - 1].timestamp : null },
                        };
                    }

                    if (stateOnly && stateAliases.length > 0) {
                        const stBase = newsRef
                            .where("approved", "==", true)
                            .where("state", "in", stateAliases)
                            .orderBy("timestamp", "desc");
                        const stQuery = (portalStartAfter ? stBase.startAfter(portalStartAfter) : stBase).limit(reqLimit);
                        const stDocs = await safeQueryDocRecords(stQuery);
                        const posts = stDocs
                            .filter((d) => isPostAllowedForStateEdition(d.data, resolvedState))
                            .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang, true));
                        return {
                            ok: true,
                            type: "portal",
                            col,
                            state: resolvedState || "AP",
                            cachedAt: Date.now(),
                            posts,
                            cursors: { lastTs: posts.length > 0 ? posts[posts.length - 1].timestamp : null },
                        };
                    }

                    if (portalStartAfter) {
                        const pageDocs = await safeQueryDocRecords(
                            newsRef
                                .where("approved", "==", true)
                                .orderBy("timestamp", "desc")
                                .startAfter(portalStartAfter)
                                .limit(reqLimit)
                        );
                        const posts = pageDocs
                            .filter((d) => isPostAllowedForStateEdition(d.data, resolvedState))
                            .map((d) => serializeSlimNewsPost(d.id, d.data, preferredLang, true));
                        return {
                            ok: true,
                            type: "portal",
                            col,
                            state: resolvedState || "AP",
                            cachedAt: Date.now(),
                            posts,
                            cursors: { lastTs: posts.length > 0 ? posts[posts.length - 1].timestamp : null },
                        };
                    }

                    const isExpansion = resolvedState !== null && resolvedState !== "AP" && resolvedState !== "TS";
                    const primaryQuery = isExpansion
                        ? newsRef
                            .where("approved", "==", true)
                            .where("stateCode", "==", resolvedState)
                            .orderBy("timestamp", "desc")
                            .limit(reqLimit)
                        : newsRef
                            .where("approved", "==", true)
                            .orderBy("timestamp", "desc")
                            .limit(reqLimit);

                    const extraQueries: Promise<RawDocRecord[]>[] = isExpansion
                        ? [
                            safeQueryDocRecords(
                                newsRef.where("approved", "==", true).where("categories", "array-contains", "Politics").orderBy("timestamp", "desc").limit(10)
                            ),
                            safeQueryDocRecords(
                                newsRef.where("approved", "==", true).where("categories", "array-contains", "Sports").orderBy("timestamp", "desc").limit(10)
                            ),
                            stateAliases.length > 0
                                ? safeQueryDocRecords(
                                    newsRef.where("approved", "==", true).where("state", "in", stateAliases).orderBy("timestamp", "desc").limit(12)
                                )
                                : Promise.resolve([]),
                        ]
                        : [
                            safeQueryDocRecords(
                                newsRef.where("approved", "==", true).where("categories", "array-contains", "Politics").orderBy("timestamp", "desc").limit(10)
                            ),
                            safeQueryDocRecords(
                                newsRef.where("approved", "==", true).where("categories", "array-contains", "Cinema").orderBy("timestamp", "desc").limit(10)
                            ),
                            safeQueryDocRecords(
                                newsRef.where("approved", "==", true).where("categories", "array-contains", "Sports").orderBy("timestamp", "desc").limit(10)
                            ),
                            stateAliases.length > 0
                                ? safeQueryDocRecords(
                                    newsRef.where("approved", "==", true).where("state", "in", stateAliases).orderBy("timestamp", "desc").limit(15)
                                )
                                : Promise.resolve([]),
                        ];

                    let primaryDocs = await safeQueryDocRecords(primaryQuery);
                    if (primaryDocs.length === 0 && isExpansion) {
                        primaryDocs = await safeQueryDocRecords(
                            newsRef.where("approved", "==", true).orderBy("timestamp", "desc").limit(reqLimit)
                        );
                    }

                    const extraResults = await Promise.all(extraQueries);
                    const seen = new Set<string>();
                    const merged: Record<string, any>[] = [];

                    for (const docList of [primaryDocs, ...extraResults]) {
                        for (const d of docList) {
                            if (!seen.has(d.id) && isPostAllowedForStateEdition(d.data, resolvedState)) {
                                seen.add(d.id);
                                merged.push(serializeSlimNewsPost(d.id, d.data, preferredLang, true));
                            }
                        }
                    }
                    merged.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

                    return {
                        ok: true,
                        type: "portal",
                        col,
                        state: resolvedState || "AP",
                        cachedAt: Date.now(),
                        posts: merged,
                        cursors: {
                            lastTs: merged.length > 0 ? merged[merged.length - 1].timestamp : null,
                        },
                    };
                }
            );

            sendEncodedResponse(req, res, entry, cacheControlHeader, cacheHit ? "HIT" : "MISS");
        } catch (err: any) {
            console.error("[getCachedFeed] Unexpected error:", err?.message || err);
            res.status(500).json({ ok: false, error: "Feed temporarily unavailable" });
        }
    }
);
