import { EDITIONS } from "./editions";
import {
    buildAnalysisDocId,
    buildCrossCheckRssSpecs,
    buildIdempotencyKey,
    buildStateDiscoveryRssSpecs,
    cleanSectionHeading,
    countWords,
    estimateReadingTimeMinutes,
    getTargetPublishAtMsIst,
    hasUsableFreshCandidates,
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
import {
    isNoFreshNewsError,
    isQuotaExceededError,
    shouldSkipPendingState,
    shouldStartNextStateInWave,
} from "./web_analysis_handler";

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

    test("strips English and Indic section prefixes/numbers while keeping genuine numeric titles", () => {
        expect(cleanSectionHeading("Section 1: Context and Core Developments", "en")).toBe("Context and Core Developments");
        expect(cleanSectionHeading("Section 3 - Editorial Analysis", "en")).toBe("Editorial Analysis");
        expect(cleanSectionHeading("విభాగం 2: వాస్తవ గణాంకాలు", "te")).toBe("వాస్తవ గణాంకాలు");
        expect(cleanSectionHeading("1. అసలు కారణం ఇదే", "te")).toBe("అసలు కారణం ఇదే");
        expect(cleanSectionHeading("02) ప్రభుత్వ వాదనలో లోపాలు", "te")).toBe("ప్రభుత్వ వాదనలో లోపాలు");
        expect(cleanSectionHeading("100 రోజుల్లో పూర్తికాని పనులు", "te")).toBe("100 రోజుల్లో పూర్తికాని పనులు");
        expect(cleanSectionHeading("2026 బడ్జెట్ లెక్కలు", "te")).toBe("2026 బడ్జెట్ లెక్కలు");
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

    test("builds native + English OR discovery RSS queries without AND-stacking generic topic words", () => {
        const apSpec = STATE_ANALYSIS_REGISTRY.AP;
        const specs = buildStateDiscoveryRssSpecs(apSpec, apSpec.outlets, []);
        // 1 EN broad + 1 Telugu broad + 3 curated outlet site queries
        expect(specs).toHaveLength(5);
        expect(decodeURIComponent(specs[0].url)).toContain('"Andhra Pradesh"');
        expect(decodeURIComponent(specs[0].url)).not.toContain("government policy budget infrastructure");
        expect(decodeURIComponent(specs[1].url)).toContain('"ఆంధ్రప్రదేశ్"');
        expect(specs[1].url).toContain("hl=te-IN");
        expect(decodeURIComponent(specs[2].url)).toContain('site:eenadu.net ("ఆంధ్రప్రదేశ్" OR "Andhra Pradesh")');
        expect(decodeURIComponent(specs[3].url)).toContain('site:sakshi.com ("ఆంధ్రప్రదేశ్" OR "Andhra Pradesh")');
        expect(decodeURIComponent(specs[4].url)).toContain('site:andhrajyothy.com ("ఆంధ్రప్రదేశ్" OR "Andhra Pradesh")');
    });

    test("blocks generic evergreen fallback when no valid fresh candidates exist", () => {
        const now = Date.parse("2026-12-23T15:00:00Z");
        expect(hasUsableFreshCandidates([], now)).toBe(false);
        expect(
            hasUsableFreshCandidates(
                [
                    {
                        title: "Very old AP budget story from last week",
                        url: "https://www.eenadu.net/old-story",
                        snippet: "Old snippet",
                        sourceName: "Eenadu",
                        sourceDomain: "eenadu.net",
                        publishedAtMs: now - 80 * 60 * 60 * 1000,
                    },
                ],
                now
            )
        ).toBe(false);
        expect(
            hasUsableFreshCandidates(
                [
                    {
                        title: "CM inaugurates Action Tesa industrial plant in Andhra Pradesh",
                        url: "https://www.eenadu.net/ap/action-tesa",
                        snippet: "Today's inauguration details",
                        sourceName: "Eenadu",
                        sourceDomain: "eenadu.net",
                        publishedAtMs: now - 4 * 60 * 60 * 1000,
                    },
                ],
                now
            )
        ).toBe(true);
    });

    test("builds cross-spectrum verification RSS queries across national, fact-check, and all regional sources", () => {
        const apSpec = STATE_ANALYSIS_REGISTRY.AP;
        const specs = buildCrossCheckRssSpecs(apSpec, ["action", "tesa", "plant"], "CM inaugurates Action Tesa plant");
        expect(specs).toHaveLength(3);
        expect(specs[0].bucket).toBe("independent");
        expect(decodeURIComponent(specs[0].url)).toContain("site:thehindu.com");
        expect(specs[1].bucket).toBe("factcheck");
        expect(decodeURIComponent(specs[1].url)).toContain("site:factly.in");
        expect(specs[2].bucket).toBe("all_outlets_regional");
        expect(decodeURIComponent(specs[2].url)).toContain('"ఆంధ్రప్రదేశ్"');
        expect(specs[2].url).toContain("hl=te-IN");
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

describe("web_analysis_handler — retry, quota & timeout guards", () => {
    test("detects fresh-news gate and quota errors accurately", () => {
        expect(isNoFreshNewsError("No verified fresh news articles found for Bihar on 2026-12-29; aborted.")).toBe(true);
        expect(isNoFreshNewsError("Invalid AI JSON response")).toBe(false);
        expect(isQuotaExceededError('{"error":{"code":429,"message":"You exceeded your current quota"}}')).toBe(true);
        expect(isQuotaExceededError("RESOURCE_EXHAUSTED")).toBe(true);
        expect(isQuotaExceededError("Network timeout")).toBe(false);
    });

    test("skips wasted retries on missing fresh news while keeping 1 transient retry for scheduled runs", () => {
        // Fresh-news abort: skip on next scheduled wave after 1st attempt
        expect(
            shouldSkipPendingState({
                enabled: true,
                completed: false,
                attemptCount: 1,
                lastError: "No verified fresh news articles found for Assam on 2026-12-29",
                triggeredBy: "SCHEDULED",
            })
        ).toBe(true);

        // Transient JSON/network error: allow 1 retry (attemptCount=1 -> run), stop at 2
        expect(
            shouldSkipPendingState({
                enabled: true,
                completed: false,
                attemptCount: 1,
                lastError: "Invalid AI JSON response",
                triggeredBy: "SCHEDULED",
            })
        ).toBe(false);
        expect(
            shouldSkipPendingState({
                enabled: true,
                completed: false,
                attemptCount: 2,
                lastError: "Invalid AI JSON response",
                triggeredBy: "SCHEDULED",
            })
        ).toBe(true);

        // Manual admin wave still allows retrying a fresh-news miss up to attempt 3
        expect(
            shouldSkipPendingState({
                enabled: true,
                completed: false,
                attemptCount: 1,
                lastError: "No verified fresh news articles found for Assam on 2026-12-29",
                triggeredBy: "MANUAL_ADMIN",
            })
        ).toBe(false);
        expect(
            shouldSkipPendingState({
                enabled: true,
                completed: false,
                attemptCount: 0,
                triggeredBy: "SCHEDULED",
            })
        ).toBe(false);
    });

    test("stops starting new states once wave runtime budget is reached to prevent 504 timeouts", () => {
        expect(shouldStartNextStateInWave({ indexInBatch: 0, elapsedMs: 400_000 })).toBe(true);
        expect(shouldStartNextStateInWave({ indexInBatch: 3, elapsedMs: 379_000 })).toBe(true);
        expect(shouldStartNextStateInWave({ indexInBatch: 3, elapsedMs: 380_000 })).toBe(false);
        expect(shouldStartNextStateInWave({ indexInBatch: 4, elapsedMs: 450_000 })).toBe(false);
    });
});
