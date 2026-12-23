import { EDITIONS } from "./editions";
import {
    buildAnalysisDocId,
    buildIdempotencyKey,
    countWords,
    estimateReadingTimeMinutes,
    getTargetPublishAtMsIst,
    INDIAN_STATE_CODES_28,
    isSafeExternalHttpUrl,
    isSimilarHeadline,
    mergeEditorialConfig,
    proxyEdgeImageUrl,
    sanitizePublicEditorialText,
    STATE_ANALYSIS_REGISTRY,
} from "./web_analysis_sources";
import {
    isPostAllowedForMobileFeed,
    serializeSlimNewsPost,
} from "./feed_cache_api";

describe("web_analysis_sources — 28-state registry & safeguards", () => {
    test("contains strictly all 28 major Indian states and excludes all 8 Union Territories", () => {
        expect(INDIAN_STATE_CODES_28).toHaveLength(28);
        const utCodes = ["DL", "JK", "LA", "CH", "PY", "DN", "AN", "LD"];
        for (const ut of utCodes) {
            expect(INDIAN_STATE_CODES_28).not.toContain(ut);
            expect(STATE_ANALYSIS_REGISTRY[ut]).toBeUndefined();
        }
        for (const code of INDIAN_STATE_CODES_28) {
            expect(EDITIONS[code].isUnionTerritory).not.toBe(true);
            const spec = STATE_ANALYSIS_REGISTRY[code];
            expect(spec).toBeDefined();
            expect(spec.outlets).toHaveLength(3);
            for (const outlet of spec.outlets) {
                expect(outlet.name.trim().length).toBeGreaterThan(1);
                expect(outlet.domain).toMatch(/^[a-z0-9.-]+\.[a-z]{2,}$/i);
            }
        }
    });

    test("builds deterministic idempotency keys and Firestore doc IDs", () => {
        expect(buildIdempotencyKey("AP", "2026-12-23", "afternoon_1pm")).toBe("AP_2026-12-23_afternoon_1pm");
        expect(buildAnalysisDocId("TS", "2026-12-23", "evening_8pm")).toBe("analysis_ts_20261223_8pm");
    });

    test("aligns IST target timestamps to 1:00 PM and 8:00 PM IST", () => {
        const pm1 = new Date(getTargetPublishAtMsIst("2026-12-23", "afternoon_1pm")).toISOString();
        const pm8 = new Date(getTargetPublishAtMsIst("2026-12-23", "evening_8pm")).toISOString();
        expect(pm1).toBe("2026-12-23T07:30:00.000Z");
        expect(pm8).toBe("2026-12-23T14:30:00.000Z");
    });

    test("blocks unsafe / internal / non-http URLs and allows public https news URLs", () => {
        expect(isSafeExternalHttpUrl("https://www.eenadu.net/telugu-news/ap")).toBe(true);
        expect(isSafeExternalHttpUrl("http://example.com/article")).toBe(true);
        expect(isSafeExternalHttpUrl("javascript:alert(1)")).toBe(false);
        expect(isSafeExternalHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
        expect(isSafeExternalHttpUrl("http://localhost:3000/secret")).toBe(false);
        expect(isSafeExternalHttpUrl("http://127.0.0.1/admin")).toBe(false);
        expect(isSafeExternalHttpUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
        expect(isSafeExternalHttpUrl("http://10.0.0.5/internal")).toBe(false);
        expect(isSafeExternalHttpUrl("http://192.168.1.1/router")).toBe(false);
    });

    test("proxies images strictly through wsrv.nl edge WebP cache", () => {
        const proxied = proxyEdgeImageUrl("https://firebasestorage.googleapis.com/v0/b/alfa/o/a.jpg?alt=media", 960);
        expect(proxied).toContain("https://wsrv.nl/?url=");
        expect(proxied).toContain("w=960");
        expect(proxied).toContain("output=webp");
        expect(proxyEdgeImageUrl("javascript:alert(1)")).toBe("");
    });

    test("sanitizes accidental AI / Gemini / bot mentions for human editorial framing", () => {
        const enClean = sanitizePublicEditorialText("This AI-generated analysis powered by Gemini reviews policy.", "en");
        expect(enClean.toLowerCase()).not.toContain("gemini");
        expect(enClean.toLowerCase()).not.toContain("ai-generated");

        const teClean = sanitizePublicEditorialText("ఇది జెమిని బాట్ ఆటోమేటిక్ విశ్లేషణ", "te");
        expect(teClean).not.toContain("జెమిని");
        expect(teClean).not.toContain("బాట్");
        expect(teClean).not.toContain("ఆటోమేటిక్");
    });

    test("counts words across Telugu and English and estimates reading time", () => {
        expect(countWords("Andhra Pradesh infrastructure budget rises sharply")).toBe(6);
        expect(countWords("ఆంధ్రప్రదేశ్ బడ్జెట్ పై పూర్తి లోతైన విశ్లేషణ")).toBe(6);
        expect(estimateReadingTimeMinutes(1200)).toBe(6);
    });

    test("detects duplicate headlines to prevent evening rewrite of afternoon story", () => {
        expect(
            isSimilarHeadline(
                "Telangana Budget 2026: Major Irrigation Allocation Announced",
                "Major irrigation allocation announced in Telangana Budget 2026"
            )
        ).toBe(true);
        expect(
            isSimilarHeadline(
                "Telangana Budget 2026: Major Irrigation Allocation Announced",
                "Hyderabad Metro Phase 2 DPR Cleared by State Cabinet"
            )
        ).toBe(false);
    });

    test("sanitizes and clamps automation config safely", () => {
        const cfg = mergeEditorialConfig({
            waveBatchSize: 50,
            minWordsPerLang: 200,
            maxWordsPerLang: 5000,
            states: {
                AP: {
                    enabled: false,
                    outlets: [
                        { name: "Eenadu", domain: "https://www.eenadu.net/news" },
                        { name: "Sakshi", domain: "sakshi.com" },
                        { name: "AJ", domain: "andhrajyothy.com" },
                        { name: "Extra", domain: "extra.com" },
                    ],
                },
            },
        });
        expect(cfg.waveBatchSize).toBe(8);
        expect(cfg.minWordsPerLang).toBe(700);
        expect(cfg.maxWordsPerLang).toBe(2000);
        expect(cfg.states.AP.enabled).toBe(false);
        expect(cfg.states.AP.outlets).toHaveLength(3);
        expect(cfg.states.AP.outlets[0].domain).toBe("eenadu.net");
    });
});

describe("feed_cache_api — webOnly mobile isolation & portal metadata", () => {
    test("blocks webOnly posts from mobile home/local feeds while allowing normal posts", () => {
        expect(isPostAllowedForMobileFeed({ approved: true, webOnly: true })).toBe(false);
        expect(isPostAllowedForMobileFeed({ approved: true, webOnly: false })).toBe(true);
        expect(isPostAllowedForMobileFeed({ approved: true })).toBe(true);
    });

    test("includes compact deep-analysis metadata ONLY when includeAnalysisMeta is true (portal)", () => {
        const sampleDoc = {
            headline: { telugu: "హెడ్‌లైన్", english: "Headline" },
            content: { telugu: "సారాంశం", english: "Summary" },
            webOnly: true,
            isSpecialStory: true,
            articleFormat: "deep_analysis",
            editionSlot: "afternoon_1pm",
            editionDateKey: "2026-12-23",
            readingTimeMinutes: 7,
            wordCount: 1280,
            stance: "negative",
            analysis: { hugePayload: "should-not-leak-into-list-endpoint" },
        };

        const mobileSerialized = serializeSlimNewsPost("p1", sampleDoc, "te", false);
        expect(mobileSerialized.articleFormat).toBeUndefined();
        expect(mobileSerialized.analysis).toBeUndefined();

        const portalSerialized = serializeSlimNewsPost("p1", sampleDoc, "te", true);
        expect(portalSerialized.articleFormat).toBe("deep_analysis");
        expect(portalSerialized.editionSlot).toBe("afternoon_1pm");
        expect(portalSerialized.readingTimeMinutes).toBe(7);
        expect(portalSerialized.wordCount).toBe(1280);
        expect(portalSerialized.stance).toBe("negative");
        expect(portalSerialized.analysis).toBeUndefined();
    });
});
