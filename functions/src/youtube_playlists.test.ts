import { EDITIONS } from "./editions";
import {
    assignVideoToGeoPlaylists,
    createPlaylistSessionCache,
    extractYouTubeVideoId,
    resolvePlaylistTargets,
    TELUGU_DISTRICT_EN_MAP
} from "./youtube_playlists";

function createMockFirestore(initialDocs: Record<string, any> = {}) {
    const store = new Map<string, any>(Object.entries(initialDocs));
    return {
        store,
        collection(colName: string) {
            return {
                doc(docId: string) {
                    const fullKey = `${colName}/${docId}`;
                    return {
                        async get() {
                            const data = store.get(fullKey);
                            return {
                                exists: data !== undefined,
                                data: () => data
                            };
                        },
                        async set(payload: any, opts?: { merge?: boolean }) {
                            const prev = opts?.merge ? (store.get(fullKey) || {}) : {};
                            store.set(fullKey, { ...prev, ...payload });
                        }
                    };
                }
            };
        }
    } as any;
}

describe("YouTube Geo Playlist Automation", () => {
    test("extracts YouTube video IDs from watch, short, share, and embed URLs", () => {
        expect(extractYouTubeVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
        expect(extractYouTubeVideoId("https://youtu.be/dQw4w9WgXcQ?si=abc")).toBe("dQw4w9WgXcQ");
        expect(extractYouTubeVideoId("https://www.youtube.com/shorts/abc123XYZ_-")).toBe("abc123XYZ_-");
        expect(extractYouTubeVideoId("https://www.youtube.com/embed/abc123XYZ_-")).toBe("abc123XYZ_-");
        expect(extractYouTubeVideoId("https://example.com/video.mp4")).toBeNull();
    });

    test("covers all 62 AP & TS districts from EDITIONS with English labels", () => {
        for (const dist of [...EDITIONS.AP.districts, ...EDITIONS.TS.districts]) {
            expect(TELUGU_DISTRICT_EN_MAP[dist]).toBeTruthy();
        }
    });

    test("resolves Guntur reporter/citizen post into State+Language and District+Local playlists", () => {
        const reporterTargets = resolvePlaylistTargets({
            state: "Andhra Pradesh",
            district: "గుంటూరు",
            language: "te",
            isReporter: true
        });
        expect(reporterTargets.map((t) => t.title)).toEqual([
            "Andhra Pradesh - Telugu",
            "Guntur - AP (గుంటూరు)"
        ]);

        const citizenTargets = resolvePlaylistTargets({
            district: "Guntur",
            isCitizen: true
        });
        expect(citizenTargets.map((t) => t.title)).toEqual([
            "Andhra Pradesh - Telugu",
            "Guntur - AP (గుంటూరు)"
        ]);
    });

    test("prevents cross-state collisions for same-name districts (Hamirpur UP vs HP) with local script", () => {
        const upTargets = resolvePlaylistTargets(
            { stateCode: "UP", district: "Hamirpur", language: "hi" },
            { collectionName: "news_hi" }
        );
        const hpTargets = resolvePlaylistTargets(
            { stateCode: "HP", district: "Hamirpur", language: "hi" },
            { collectionName: "news_hi" }
        );

        expect(upTargets.map((t) => t.title)).toEqual([
            "Uttar Pradesh - Hindi",
            "Hamirpur - UP (हमीरपुर)"
        ]);
        expect(hpTargets.map((t) => t.title)).toEqual([
            "Himachal Pradesh - Hindi",
            "Hamirpur - HP (हमीरपुर)"
        ]);
        expect(upTargets[1].key).not.toBe(hpTargets[1].key);
    });

    test("falls back to State playlist only when district is unknown or General", () => {
        const targets = resolvePlaylistTargets({
            stateCode: "TS",
            district: "General",
            language: "te"
        });
        expect(targets.map((t) => t.title)).toEqual(["Telangana - Telugu"]);
    });

    test("supports Punjab, Gujarat, and English-primary states", () => {
        const pb = resolvePlaylistTargets({ stateCode: "PB", district: "Amritsar", language: "pa" });
        expect(pb.map((t) => t.title)).toEqual(["Punjab - Punjabi", "Amritsar - PB (ਅੰਮ੍ਰਿਤਸਰ)"]);

        const gj = resolvePlaylistTargets({ stateCode: "GJ", district: "Surat", language: "gu" });
        expect(gj.map((t) => t.title)).toEqual(["Gujarat - Gujarati", "Surat - GJ (સુરત)"]);

        const ga = resolvePlaylistTargets({ stateCode: "GA", district: "North Goa", language: "en" });
        expect(ga.map((t) => t.title)).toEqual(["Goa - English", "North Goa - GA"]);
    });

    test("creates playlists once, caches in Firestore, avoids duplicates, and skips already-assigned IDs", async () => {
        const mockDb = createMockFirestore();
        let createdCounter = 0;
        const insertedItems: Array<{ playlistId: string; videoId: string }> = [];

        const mockYoutube = {
            playlists: {
                list: jest.fn().mockResolvedValue({
                    data: {
                        items: [
                            { id: "PL_EXISTING_AP", snippet: { title: "Andhra Pradesh - Telugu" } }
                        ]
                    }
                }),
                insert: jest.fn().mockImplementation(async ({ requestBody }) => {
                    createdCounter++;
                    return { data: { id: `PL_NEW_${createdCounter}`, snippet: requestBody.snippet } };
                })
            },
            playlistItems: {
                insert: jest.fn().mockImplementation(async ({ requestBody }) => {
                    insertedItems.push({
                        playlistId: requestBody.snippet.playlistId,
                        videoId: requestBody.snippet.resourceId.videoId
                    });
                    return { data: { id: "ITEM_1" } };
                })
            }
        };

        const cache = createPlaylistSessionCache();

        // Video 1 from Guntur: reuses existing AP playlist, creates Guntur playlist once
        const res1 = await assignVideoToGeoPlaylists({
            youtube: mockYoutube,
            videoId: "vid_11111111",
            postData: { stateCode: "AP", district: "Guntur", language: "te" },
            db: mockDb,
            cache
        });

        expect(res1.assigned).toBe(true);
        expect(res1.playlistIds).toEqual(["PL_EXISTING_AP", "PL_NEW_1"]);
        expect(mockYoutube.playlists.list).toHaveBeenCalledTimes(1);
        expect(mockYoutube.playlists.insert).toHaveBeenCalledTimes(1);

        // Video 2 from Guntur (fresh session cache, reads from Firestore cache -> 0 list/insert API calls!)
        const res2 = await assignVideoToGeoPlaylists({
            youtube: mockYoutube,
            videoId: "vid_22222222",
            postData: { stateCode: "AP", district: "గుంటూరు", language: "te" },
            db: mockDb,
            cache: createPlaylistSessionCache()
        });

        expect(res2.assigned).toBe(true);
        expect(res2.playlistIds).toEqual(["PL_EXISTING_AP", "PL_NEW_1"]);
        expect(mockYoutube.playlists.list).toHaveBeenCalledTimes(1);
        expect(mockYoutube.playlists.insert).toHaveBeenCalledTimes(1);

        // Idempotency: re-running Video 1 with existingPlaylistIds skips all API inserts
        const res3 = await assignVideoToGeoPlaylists({
            youtube: mockYoutube,
            videoId: "vid_11111111",
            postData: { stateCode: "AP", district: "Guntur", language: "te" },
            existingPlaylistIds: res1.playlistIds,
            db: mockDb,
            cache
        });

        expect(res3.assigned).toBe(true);
        expect(res3.addedCount).toBe(0);
        expect(res3.skippedAlreadyPresent).toBe(2);
        expect(insertedItems).toHaveLength(4);
    });

    test("self-heals cached 404 playlistNotFound and aborts cleanly on quotaExceeded", async () => {
        const mockDb = createMockFirestore({
            "youtube_playlists/state_AP_te": { playlistId: "PL_STALE_DELETED" }
        });

        let insertCalls = 0;
        const mockYoutube = {
            playlists: {
                list: jest.fn().mockResolvedValue({ data: { items: [] } }),
                insert: jest.fn().mockResolvedValue({ data: { id: "PL_RECREATED_AP" } })
            },
            playlistItems: {
                insert: jest.fn().mockImplementation(async ({ requestBody }) => {
                    insertCalls++;
                    if (requestBody.snippet.playlistId === "PL_STALE_DELETED") {
                        const err: any = new Error("Playlist not found");
                        err.code = 404;
                        err.errors = [{ reason: "playlistNotFound" }];
                        throw err;
                    }
                    return { data: { id: "OK" } };
                })
            }
        };

        const healRes = await assignVideoToGeoPlaylists({
            youtube: mockYoutube,
            videoId: "vid_33333333",
            postData: { stateCode: "AP", district: "General", language: "te" },
            db: mockDb
        });

        expect(healRes.assigned).toBe(true);
        expect(healRes.playlistIds).toEqual(["PL_RECREATED_AP"]);
        expect(insertCalls).toBe(2);

        // Quota exceeded circuit breaker test
        const quotaYoutube = {
            playlists: {
                list: jest.fn().mockResolvedValue({ data: { items: [] } }),
                insert: jest.fn().mockResolvedValue({ data: { id: "PL_QUOTA" } })
            },
            playlistItems: {
                insert: jest.fn().mockRejectedValue({
                    code: 403,
                    errors: [{ reason: "quotaExceeded" }],
                    message: "Quota exceeded"
                })
            }
        };

        const quotaRes = await assignVideoToGeoPlaylists({
            youtube: quotaYoutube,
            videoId: "vid_44444444",
            postData: { stateCode: "TS", district: "Hyderabad", language: "te" },
            db: createMockFirestore()
        });

        expect(quotaRes.assigned).toBe(false);
        expect(quotaRes.quotaExceeded).toBe(true);
        expect(quotaYoutube.playlistItems.insert).toHaveBeenCalledTimes(1);
    });
});
