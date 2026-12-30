import * as zlib from "zlib";
import {
    buildFeedCacheKey,
    buildOccupiedMandalsByDistrict,
    clampLimit,
    encodePayloadWithGzip,
    extractActiveOccupiedMandals,
    extractTimestampMs,
    extractVerifiedReporterEntry,
    getDistrictQueryAliases,
    normalizePreferredLang,
    parseOptionalCursorMs,
    resolveSafeCollection,
    serializeSlimNewsPost,
    trimLocalizedField,
} from "./feed_cache_api";

describe("feed_cache_api helpers", () => {
    test("resolveSafeCollection allowlists only valid edition collections", () => {
        expect(resolveSafeCollection("news")).toBe("news");
        expect(resolveSafeCollection("news_hi")).toBe("news_hi");
        expect(resolveSafeCollection("news_pa")).toBe("news_pa");
        expect(resolveSafeCollection("news_gu")).toBe("news_gu");
        expect(resolveSafeCollection("news_en")).toBe("news_en");
        expect(resolveSafeCollection("users")).toBe("news");
        expect(resolveSafeCollection("../secret")).toBe("news");
        expect(resolveSafeCollection(null)).toBe("news");
    });

    test("clampLimit enforces strict bounded Firestore read limits", () => {
        expect(clampLimit(undefined, 25)).toBe(25);
        expect(clampLimit("20", 25)).toBe(20);
        expect(clampLimit("500", 25, 5, 35)).toBe(35);
        expect(clampLimit("1", 25, 5, 35)).toBe(5);
        expect(clampLimit("-10", 25, 5, 35)).toBe(25);
        expect(clampLimit("not-a-num", 25, 5, 35)).toBe(25);
    });

    test("getDistrictQueryAliases expands Telugu and expansion district aliases up to 10", () => {
        const nelloreAliases = getDistrictQueryAliases("Nellore");
        expect(nelloreAliases).toContain("Nellore");
        expect(nelloreAliases).toContain("శ్రీ పొట్టి శ్రీరాములు నెల్లూరు");
        expect(nelloreAliases.length).toBeLessThanOrEqual(10);

        const lucknowAliases = getDistrictQueryAliases("लखनऊ");
        expect(lucknowAliases).toContain("लखनऊ");
        expect(lucknowAliases).toContain("Lucknow");
        expect(lucknowAliases.length).toBeLessThanOrEqual(10);

        expect(getDistrictQueryAliases("")).toEqual([]);
    });

    test("serializeSlimNewsPost retains required display fields and strips heavy internal fields", () => {
        const slim = serializeSlimNewsPost("post_123", {
            headline: { telugu: "హెడ్‌లైన్", english: "Headline" },
            content: { telugu: "సారాంశం", english: "Summary" },
            fullStory: { telugu: "పూర్తి వార్త", english: "Full story" },
            mediaUrl: "https://example.com/pic.jpg",
            timestamp: { toMillis: () => 1730000000000 },
            approved: true,
            district: "గుంటూరు",
            categories: ["Politics"],
            likes: 12,
            // Heavy internal fields that MUST be stripped:
            rawText: "HUGE_RAW_SCRAPED_TEXT".repeat(100),
            scrapedHtml: "<html>HUGE</html>",
            aiDebugLog: { prompt: "...", rawResponse: "..." },
            internalEmbedding: [0.1, 0.2, 0.3],
        });

        expect(slim.id).toBe("post_123");
        expect(slim.timestamp).toBe(1730000000000);
        expect(slim.approved).toBe(true);
        expect(slim.fullStory).toEqual({ telugu: "పూర్తి వార్త", english: "Full story" });
        expect(slim.rawText).toBeUndefined();
        expect(slim.scrapedHtml).toBeUndefined();
        expect(slim.aiDebugLog).toBeUndefined();
        expect(slim.internalEmbedding).toBeUndefined();
    });

    test("serializeSlimNewsPost trims localized fields when preferredLang is specified and preserves survey fields", () => {
        const teOnly = serializeSlimNewsPost(
            "post_te",
            {
                headline: { telugu: "తెలుగు హెడ్‌లైన్", english: "English Headline" },
                content: { telugu: "తెలుగు సారాంశం", english: "English Summary" },
                fullStory: { telugu: "పూర్తి కథనం", english: "Full English Story" },
                approved: true,
                type: "survey",
                surveyQuestions: [{ id: "q1", questionText: { telugu: "ప్రశ్న" }, options: [{ id: "o1", text: { telugu: "అవును" } }] }],
                votes: { o1: 5 },
                realVotesCount: 5,
                fakeVotesBase: 11000,
                expiryTimestamp: 1800000000000,
            },
            "te"
        );

        expect(teOnly.headline).toEqual({ telugu: "తెలుగు హెడ్‌లైన్" });
        expect(teOnly.content).toEqual({ telugu: "తెలుగు సారాంశం" });
        expect(teOnly.fullStory).toEqual({ telugu: "పూర్తి కథనం" });
        expect(teOnly.surveyQuestions).toHaveLength(1);
        expect(teOnly.votes).toEqual({ o1: 5 });
        expect(teOnly.expiryTimestamp).toBe(1800000000000);
    });

    test("normalizePreferredLang and trimLocalizedField safely handle all languages and fallbacks", () => {
        expect(normalizePreferredLang("te")).toBe("te");
        expect(normalizePreferredLang("TELUGU")).toBe("te");
        expect(normalizePreferredLang("en")).toBe("en");
        expect(normalizePreferredLang("hi")).toBe("hi");
        expect(normalizePreferredLang("pa")).toBe("pa");
        expect(normalizePreferredLang("gu")).toBe("gu");
        expect(normalizePreferredLang("unknown")).toBeNull();
        expect(normalizePreferredLang(undefined)).toBeNull();

        expect(trimLocalizedField({ telugu: "తెలుగు", english: "Eng" }, "en")).toEqual({ english: "Eng" });
        // Falls back to original object when requested language is missing
        expect(trimLocalizedField({ telugu: "తెలుగు" }, "en")).toEqual({ telugu: "తెలుగు" });
    });

    test("encodePayloadWithGzip produces valid compressed gzip buffer significantly smaller than raw JSON", () => {
        const sample = {
            ok: true,
            main: Array.from({ length: 15 }, (_, i) => ({
                id: `post_${i}`,
                headline: { telugu: "ఆంధ్రప్రదేశ్ తాజా వార్తలు - ముఖ్యమంత్రి కీలక సమీక్ష" },
                content: { telugu: "రాష్ట్ర అభివృద్ధి ప్రాజెక్టులపై సమగ్ర సమీక్ష నిర్వహించారు. ".repeat(6) },
            })),
        };
        const { jsonBuf, gzipBuf } = encodePayloadWithGzip(sample);
        expect(gzipBuf.length).toBeLessThan(jsonBuf.length * 0.4);
        const inflated = JSON.parse(zlib.gunzipSync(gzipBuf).toString("utf8"));
        expect(inflated.ok).toBe(true);
        expect(inflated.main).toHaveLength(15);
    });

    test("extractTimestampMs handles numbers, Firestore-like timestamps, and Dates", () => {
        expect(extractTimestampMs(1700000000000)).toBe(1700000000000);
        expect(extractTimestampMs({ toMillis: () => 1710000000000 })).toBe(1710000000000);
        expect(extractTimestampMs({ seconds: 1720000000 })).toBe(1720000000000);
        expect(extractTimestampMs(new Date(1725000000000))).toBe(1725000000000);
    });

    test("buildFeedCacheKey produces deterministic normalized cache keys including optional lang", () => {
        const key1 = buildFeedCacheKey("home", "news", "AP", "గుంటూరు", 25);
        const key2 = buildFeedCacheKey("home", "news", "AP", "గుంటూరు", 25);
        const key3 = buildFeedCacheKey("local", "news_hi", "UP", "Lucknow", 20);
        const key4 = buildFeedCacheKey("home", "news", "AP", "గుంటూరు", 20, "m1700000000000_l1700000000000");
        const key5 = buildFeedCacheKey("home", "news", "AP", "గుంటూరు", 25, "", "te");
        expect(key1).toBe(key2);
        expect(key1).not.toBe(key3);
        expect(key1).not.toBe(key4);
        expect(key1).not.toBe(key5);
    });

    test("parseOptionalCursorMs validates positive epoch ms cursors", () => {
        expect(parseOptionalCursorMs(undefined)).toBeNull();
        expect(parseOptionalCursorMs("")).toBeNull();
        expect(parseOptionalCursorMs("-100")).toBeNull();
        expect(parseOptionalCursorMs("abc")).toBeNull();
        expect(parseOptionalCursorMs("1730000000000")).toBe(1730000000000);
    });

    test("extractVerifiedReporterEntry filters inactive/unassigned users and strips heavy profile maps", () => {
        expect(
            extractVerifiedReporterEntry("rep1", {
                role: "REPORTER",
                name: "Ravi Kumar",
                assignedMandal: "నెల్లూరు అర్బన్",
                tagScores: { huge: 999 },
            })
        ).toEqual({ id: "rep1", nameLower: "ravi kumar" });

        expect(
            extractVerifiedReporterEntry("rep2", {
                role: "REPORTER",
                name: "Alfa News Desk",
                mandal: "Guntur",
            })
        ).toEqual({ id: "rep2", nameLower: null });

        expect(
            extractVerifiedReporterEntry("rep3", {
                role: "REPORTER",
                name: "Suspended",
                assignedMandal: "Tirupati",
                suspended: true,
            })
        ).toBeNull();

        expect(
            extractVerifiedReporterEntry("sub1", {
                role: "SUBSCRIBER",
                name: "Reader",
                assignedMandal: "Tirupati",
            })
        ).toBeNull();
    });

    test("extractActiveOccupiedMandals returns only active reporter mandals and excludes suspended/subscribers", () => {
        const occupied = extractActiveOccupiedMandals([
            { id: "r1", data: { role: "REPORTER", assignedMandal: "గుంటూరు తూర్పు" } },
            { id: "r2", data: { role: "STAFF_REPORTER", mandal: "తెనాలి" } },
            { id: "r3", data: { role: "REPORTER", assignedMandal: "మంగళగిరి", suspended: true } },
            { id: "r4", data: { role: "SUBSCRIBER", selectedMandal: "పొన్నూరు" } },
        ]);
        expect(occupied).toEqual(["గుంటూరు తూర్పు", "తెనాలి"]);
    });

    test("buildOccupiedMandalsByDistrict groups nationwide active reporters by canonical district", () => {
        const map = buildOccupiedMandalsByDistrict([
            { id: "r1", data: { role: "REPORTER", district: "Guntur", assignedMandal: "తెనాలి" } },
            { id: "r2", data: { role: "STAFF_REPORTER", district: "గుంటూరు", mandal: "మంగళగిరి" } },
            { id: "r3", data: { role: "REPORTER", district: "Lucknow", assignedMandal: "Bakshi Ka Talab" } },
            { id: "r4", data: { role: "REPORTER", district: "Guntur", assignedMandal: "పొన్నూరు", suspended: true } },
            { id: "r5", data: { role: "SUBSCRIBER", district: "Lucknow", selectedMandal: "Malihabad" } },
        ]);
        expect(map["Lucknow"]).toEqual(["Bakshi Ka Talab"]);
        const gunturMandals = Object.values(map).flat();
        expect(gunturMandals).toContain("తెనాలి");
        expect(gunturMandals).toContain("మంగళగిరి");
        expect(gunturMandals).not.toContain("పొన్నూరు");
        expect(gunturMandals).not.toContain("Malihabad");
    });

    test("buildOccupiedMandalsByDistrict excludes 5+ day inactive reporters while respecting grace period, exempt, and co-assigned active reporters", () => {
        const DAY_MS = 24 * 60 * 60 * 1000;
        const nowMs = Date.UTC(2026, 11, 30, 12, 0, 0); // 2026-12-30 17:30 IST

        const docs = [
            // Active (posted 2 days ago) -> OCCUPIED
            {
                id: "active_recent",
                data: { role: "REPORTER", district: "Guntur", assignedMandal: "తెనాలి", lastPostTimestamp: nowMs - 2 * DAY_MS },
            },
            // Inactive (last post 6 days ago) -> VACANT
            {
                id: "inactive_6d",
                data: { role: "REPORTER", district: "Guntur", assignedMandal: "మంగళగిరి", lastPostTimestamp: nowMs - 6 * DAY_MS },
            },
            // Inactive (10 days ago) but exempt -> OCCUPIED
            {
                id: "inactive_exempt",
                data: {
                    role: "REPORTER",
                    district: "Guntur",
                    assignedMandal: "తాడేపల్లి",
                    lastPostTimestamp: nowMs - 10 * DAY_MS,
                    exemptFromInactivity: true,
                },
            },
            // Newly promoted 2 days ago (no posts yet) -> OCCUPIED (grace period)
            {
                id: "newly_joined",
                data: { role: "REPORTER", district: "Guntur", assignedMandal: "పొన్నూరు", promotedAt: nowMs - 2 * DAY_MS },
            },
            // Legacy lastPostTimestamp stale (10d) but reporterActivity.lastApprovedPostAt is 1d -> OCCUPIED
            {
                id: "activity_recent",
                data: {
                    role: "REPORTER",
                    district: "Guntur",
                    assignedMandal: "బాపట్ల",
                    lastPostTimestamp: nowMs - 10 * DAY_MS,
                    reporterActivity: { lastApprovedPostAt: nowMs - 1 * DAY_MS },
                },
            },
            // Co-assigned mandal: 1 inactive + 1 active -> OCCUPIED
            {
                id: "co_inactive",
                data: { role: "REPORTER", district: "Guntur", assignedMandal: "సత్తెనపల్లి", lastPostTimestamp: nowMs - 12 * DAY_MS },
            },
            {
                id: "co_active",
                data: { role: "REPORTER", district: "Guntur", assignedMandal: "సత్తెనపల్లి", lastPostTimestamp: nowMs - 1 * DAY_MS },
            },
            // Inactive (6d) via reporterActivity only -> VACANT
            {
                id: "inactive_only_activity",
                data: {
                    role: "REPORTER",
                    district: "Guntur",
                    assignedMandal: "చిలకలూరిపేట",
                    reporterActivity: { lastApprovedPostAt: nowMs - 6 * DAY_MS },
                },
            },
        ];

        const map = buildOccupiedMandalsByDistrict(docs, nowMs);
        const occupied = Object.values(map).flat();
        expect(occupied).toContain("తెనాలి");
        expect(occupied).toContain("తాడేపల్లి");
        expect(occupied).toContain("పొన్నూరు");
        expect(occupied).toContain("బాపట్ల");
        expect(occupied).toContain("సత్తెనపల్లి");
        expect(occupied).not.toContain("మంగళగిరి");
        expect(occupied).not.toContain("చిలకలూరిపేట");

        const flatList = extractActiveOccupiedMandals(docs, nowMs);
        expect(flatList).not.toContain("మంగళగిరి");
        expect(flatList).not.toContain("చిలకలూరిపేట");
        expect(flatList).toContain("తెనాలి");
    });
});
