import * as admin from "firebase-admin";
import { logger } from "firebase-functions/v2";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { Type } from "@google/genai";
import {
    runWithAIFallback,
    getISTDateString,
    parseAIJson,
    saveBufferToStorage,
    generateImageWithRetry,
    SCHEDULED_MODEL,
    getTopicName,
    formatIntoParagraphs,
    REGION
} from "./utils";
import {
    CartoonDraft,
    CartoonState,
    RawNewsItem,
    buildCaricatureImagePrompt,
    buildCartoonConceptPrompt,
    getGuaranteedSafeCaricaturePrompt,
    selectFreshStateNewsForCartoon,
    validateCartoonDraft
} from "./cartoon_engine";
import { UserRole } from "./types";
import { ALL_NEWS_COLLECTIONS, LanguageCode, getCollectionForLanguage, loadMultiStateConfig } from "./editions";

const db = admin.firestore();

const AUTO_CONTENT_LANG_NAMES: Record<LanguageCode, string> = {
    te: "Telugu", hi: "Hindi (Devanagari)", pa: "Punjabi (Gurmukhi)", gu: "Gujarati",
    en: "English", ta: "Tamil", kn: "Kannada", ml: "Malayalam", mr: "Marathi (Devanagari)",
    bn: "Bengali", or: "Odia", as: "Assamese", ur: "Urdu (Perso-Arabic)",
};

/**
 * Config-gated single-call multi-language publisher for daily Greetings / Quotes / History.
 * Zero extra AI calls or Firestore writes when only 'te' is enabled in settings/multi_state_config.
 */
async function fanOutAutoContentToEnabledLanguages(
    ai: any,
    modelName: string,
    payload: {
        type: 'greeting' | 'history';
        postFormat?: string;
        headlineEn: string;
        contentEn: string;
        mediaUrl: string;
        categoryEn: string;
    }
): Promise<void> {
    const cfg = await loadMultiStateConfig(db);
    const targetLangs = cfg.autoContentLanguages.filter((l) => l !== 'te');
    if (targetLangs.length === 0) return;

    const nonEnLangs = targetLangs.filter((l) => l !== 'en');
    let translations: Record<string, { headline?: string; content?: string; category?: string }> = {};

    if (nonEnLangs.length > 0) {
        const langDesc = nonEnLangs.map((l) => `"${l}": ${AUTO_CONTENT_LANG_NAMES[l]}`).join(", ");
        const prompt = `Translate this short news/editorial card into the following Indian languages in natural journalistic native script ONLY.
Source Headline (English): ${payload.headlineEn}
Source Content (English): ${payload.contentEn}
Source Category: ${payload.categoryEn}
Target languages: ${langDesc}
Return JSON object where each key is the language code (${nonEnLangs.join(", ")}) and value is {"headline":"...","content":"...","category":"..."}.`;
        try {
            const res = await ai.models.generateContent({
                model: modelName,
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                config: { responseMimeType: "application/json", temperature: 0.2 }
            } as any);
            translations = parseAIJson(res.text || "{}") || {};
        } catch (err: any) {
            console.warn("[AUTO_CONTENT_FANOUT] Batch translation skipped:", err?.message);
            return;
        }
    }

    const batch = db.batch();
    let count = 0;
    for (const lang of targetLangs) {
        const colName = getCollectionForLanguage(lang);
        if (colName === 'news') continue;
        const localized = lang === 'en'
            ? { headline: payload.headlineEn, content: payload.contentEn, category: payload.categoryEn }
            : translations[lang];
        if (!localized?.headline || !localized?.content) continue;

        const docRef = db.collection(colName).doc();
        const headlineObj: Record<string, string> = { local: localized.headline, english: payload.headlineEn };
        const contentObj: Record<string, string> = { local: localized.content, english: payload.contentEn };
        if (lang !== 'en') {
            headlineObj[lang] = localized.headline;
            contentObj[lang] = localized.content;
        }
        batch.set(docRef, {
            type: payload.type,
            ...(payload.postFormat ? { postFormat: payload.postFormat } : {}),
            likes: 1,
            comments: 0,
            shares: 0,
            headline: headlineObj,
            content: contentObj,
            ...(payload.type === 'history' ? { fullStory: { ...contentObj } } : {}),
            mediaUrl: payload.mediaUrl,
            category: localized.category || payload.categoryEn,
            stateCode: 'NATIONAL',
            state: 'National',
            language: lang,
            isGlobal: true,
            isNationalBroadcast: true,
            pipelineHandled: true,
            reporter: { id: 'system', name: 'AlfaNews Team' },
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            status: 'published',
            approved: true,
            aiProcessed: true,
        });
        count++;
    }
    if (count > 0) {
        await batch.commit();
        console.log(`[AUTO_CONTENT_FANOUT] Published ${payload.type} to ${count} enabled language editions.`);
    }
}

/**
 * 2. Festival Greeting Function
 */
export const scheduleFestivalGreeting = onSchedule({ schedule: "0 5 * * *", timeZone: "Asia/Kolkata", memory: "1GiB", timeoutSeconds: 540 }, async (event) => {
    const dateStr = getISTDateString();
    console.log(`[FESTIVAL] Checking festivals for ${dateStr}...`);

    const schema = {
        type: Type.OBJECT,
        properties: { isFestival: { type: Type.BOOLEAN }, festivalTe: { type: Type.STRING }, greetingTe: { type: Type.STRING }, greetingEn: { type: Type.STRING }, imagePrompt: { type: Type.STRING } },
        required: ["isFestival", "festivalTe", "greetingTe", "greetingEn", "imagePrompt"]
    };

    try {
        await runWithAIFallback(async (ai, modelName) => {
            const checkRes = await ai.models.generateContent({
                model: modelName,
                contents: [{ role: "user", parts: [{ text: `Today's exact date is ${dateStr}.
                Check if there is ANY festival, important religious day, Jayanti (anniversary of a great person), or cultural event celebrated by Telugu people (Hindu, Muslim, Christian, or National holidays) on this date.
                Include not just major festivals, but also regional, minor, and community-specific events (like Ekadashi, Masa Shivaratri, specific Jayantis, or local Telugu traditions).
                Do not invent events. If there is absolutely no special day today, return isFestival: false. Otherwise, return the details in JSON.` }] }],
                config: {
                    systemInstruction: { role: "system", parts: [{ text: "Output JSON only. Be accurate with the Telugu calendar and regional events." }] },
                    temperature: 0.2,
                    responseMimeType: "application/json",
                    responseSchema: schema
                }
            } as any);
            const data = parseAIJson(checkRes.text || "{}");

            if (!data.isFestival || !data.festivalTe || data.festivalTe === "None") {
                console.log(`[FESTIVAL] No major festival found for today (${dateStr}).`);
                return;
            }

            console.log(`[FESTIVAL] Found festival: ${data.festivalTe}. Generating greeting...`);

            let mediaUrl = "";
            const buffer = await generateImageWithRetry(ai, `A stunning, high-quality traditional Indian spiritual art illustration for the festival of ${data.festivalTe}.
            Details: ${data.imagePrompt}.
            Style: Divine aesthetic, vibrant festival colors, rich textures, heavenly golden lighting, masterpiece quality.
            Note: Focus on cultural symbols and joyous atmosphere. No text, no human faces looking directly at camera.`, '9:16');
            if (buffer) {
                mediaUrl = await saveBufferToStorage(buffer, "GREETING") || "";
            }

            await db.collection('news').add({
                type: 'greeting',
                postFormat: 'VERTICAL',
                likes: 0,
                comments: 0,
                shares: 0,
                headline: { telugu: `${data.festivalTe} శుభాకాంక్షలు!`, english: `Happy ${data.festivalTe}!` },
                content: { telugu: data.greetingTe, english: data.greetingEn },
                mediaUrl,
                category: 'పండుగలు',
                stateCode: 'NATIONAL',
                isGlobal: true,
                pipelineHandled: true,
                reporter: { id: 'system', name: 'AlfaNews Team' },
                timestamp: admin.firestore.FieldValue.serverTimestamp(),
                status: "published",
                approved: true,
                aiProcessed: true
            });
            await fanOutAutoContentToEnabledLanguages(ai, modelName, {
                type: 'greeting',
                postFormat: 'VERTICAL',
                headlineEn: `Happy ${data.festivalTe}!`,
                contentEn: data.greetingEn,
                mediaUrl,
                categoryEn: 'Festivals',
            });
            console.log(`[FESTIVAL] Successfully created greeting post for ${data.festivalTe}.`);
        });
    } catch (e: any) { console.error("[FESTIVAL] Error:", e.message); }
});

/**
 * 3. Quote of the Day Function
 */
export const scheduleQuoteOfTheDay = onSchedule({ schedule: "0 4 * * *", timeZone: "Asia/Kolkata", memory: "1GiB", timeoutSeconds: 540 }, async (event) => {
    const authorsAndThemes = ['Swami Vivekananda', 'APJ Abdul Kalam', 'Gautam Buddha', 'Mahatma Gandhi', 'Bhagavad Gita', 'Vemana', 'Sumathi Satakam', 'Chanakya', 'Socrates', 'Albert Einstein', 'Confucius', 'Telugu Proverbs', 'Rumi', 'Thirukkural', 'Jiddu Krishnamurti', 'Osho', 'Marcus Aurelius', 'Mother Teresa'];
    const todayStr = getISTDateString();
    const randomSeed = Math.floor(Math.random() * authorsAndThemes.length);
    const selectedTheme = authorsAndThemes[randomSeed];

    const schema = {
        type: Type.OBJECT,
        properties: { quoteTe: { type: Type.STRING }, quoteEn: { type: Type.STRING }, author: { type: Type.STRING }, imagePrompt: { type: Type.STRING } },
        required: ["quoteTe", "quoteEn", "author", "imagePrompt"]
    };
    try {
        await runWithAIFallback(async (ai, modelName) => {
            const res = await ai.models.generateContent({
                model: modelName,
                contents: [{ role: "user", parts: [{ text: `Today is ${todayStr}. Provide a highly unique, rare, and deeply inspirational Telugu quote by ${selectedTheme}. Do NOT repeat common quotes. Make sure it is 100% unique for this specific date. Output JSON.` }] }],
                config: {
                    responseMimeType: "application/json",
                    responseSchema: schema,
                    temperature: 0.8
                }
            } as any);
            const data = parseAIJson(res.text || "{}");
            if (!data.quoteTe) return;

            let mediaUrl = "";
            const buffer = await generateImageWithRetry(ai, `A breathtakingly beautiful and artistic aesthetic background.
            Theme: ${data.imagePrompt}.
            Style: Digital art, soft bokeh, cinematic atmospheric lighting, peaceful, minimalist and inspirational.
            Quality: 8k resolution, harmonious colors. Absolutely no text, no words, no letters, no characters.`, '9:16');
            if (buffer) {
                mediaUrl = await saveBufferToStorage(buffer, "QUOTE") || "";
            }

            await db.collection('news').add({
                type: 'greeting',
                postFormat: 'VERTICAL',
                likes: 1,
                comments: 0,
                shares: 0,
                headline: { telugu: "నేటి మంచి మాట", english: "Quote of the Day" },
                content: { telugu: `${data.quoteTe}\n\n- ${data.author}`, english: `${data.quoteEn}\n\n- ${data.author}` },
                mediaUrl,
                category: 'ప్రేరణ',
                stateCode: 'NATIONAL',
                isGlobal: true,
                pipelineHandled: true,
                reporter: { id: 'system', name: 'AlfaNews Team' },
                timestamp: admin.firestore.FieldValue.serverTimestamp(),
                status: "published",
                approved: true,
                aiProcessed: true
            });
            await fanOutAutoContentToEnabledLanguages(ai, modelName, {
                type: 'greeting',
                postFormat: 'VERTICAL',
                headlineEn: 'Quote of the Day',
                contentEn: `${data.quoteEn}\n\n- ${data.author}`,
                mediaUrl,
                categoryEn: 'Inspiration',
            });
        });
    } catch (e: any) { console.error("[QUOTE] Error:", e.message); }
});

/**
 * 4. On This Day Function
 */
export const scheduleHistoryOfTheDay = onSchedule({ schedule: "30 4 * * *", timeZone: "Asia/Kolkata", memory: "1GiB", timeoutSeconds: 540 }, async (event) => {
    const dateStr = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long' });

    const schema = {
        type: Type.OBJECT,
        properties: { headlineTe: { type: Type.STRING }, contentTe: { type: Type.STRING }, headlineEn: { type: Type.STRING }, contentEn: { type: Type.STRING }, imagePrompt: { type: Type.STRING } },
        required: ["headlineTe", "contentTe", "headlineEn", "contentEn", "imagePrompt"]
    };

    try {
        await runWithAIFallback(async (ai, modelName) => {
            const res = await ai.models.generateContent({
                model: modelName,
                contents: [{ role: "user", parts: [{ text: `Pick the single most significant verified historical event that happened on ${dateStr}.
                Write a crisp, natural Telugu short news item (50-65 words, single paragraph, pure Telugu script, lead-first style without filler) and its accurate English translation.
                Write a clear, natural Telugu headline (6-10 words, no colons or quotes) and matching English headline.
                Also provide a detailed, era-appropriate, safe image prompt without living politicians or text. Output JSON only.` }] }],
                config: {
                    responseMimeType: "application/json",
                    responseSchema: schema,
                    temperature: 0.3
                }
            } as any);
            const data = parseAIJson(res.text || "{}");
            if (!data.headlineTe) return;

            let mediaUrl = "";
            const buffer = await generateImageWithRetry(ai, `A grand cinematic historical reconstruction of the following scene: ${data.imagePrompt}.
            Style: Epic historical movie scene, highly detailed environment, era-appropriate architecture and attire, dramatic atmospheric lighting, photorealistic digital masterpiece.
            Note: Capture the scale and gravity of the moment. No text, no modern objects.`, '16:9');
            if (buffer) {
                mediaUrl = await saveBufferToStorage(buffer, "HISTORY") || "";
            }

            await db.collection('news').add({
                type: 'history',
                headline: { telugu: data.headlineTe, english: data.headlineEn },
                content: { telugu: data.contentTe, english: data.contentEn },
                fullStory: { telugu: formatIntoParagraphs(data.contentTe), english: formatIntoParagraphs(data.contentEn) },
                mediaUrl,
                category: 'చరిత్ర',
                stateCode: 'NATIONAL',
                isGlobal: true,
                pipelineHandled: true,
                reporter: { id: 'system', name: 'AlfaNews Team' },
                timestamp: admin.firestore.FieldValue.serverTimestamp(),
                status: "published",
                approved: true,
                aiProcessed: true
            });
            await fanOutAutoContentToEnabledLanguages(ai, modelName, {
                type: 'history',
                headlineEn: data.headlineEn,
                contentEn: data.contentEn,
                mediaUrl,
                categoryEn: 'History',
            });
        });
    } catch (e: any) { console.error("[HISTORY] Error:", e.message); }
});

/**
 * 5. Daily Political Satire Cartoon Engine (Fresh 48h News + Ruling-Government Watchdog Satire + Caricature Art)
 */
function extractTimestampMs(ts: any): number {
    if (!ts) return 0;
    if (typeof ts.toMillis === "function") return ts.toMillis();
    if (typeof ts._seconds === "number") return ts._seconds * 1000;
    if (typeof ts.seconds === "number") return ts.seconds * 1000;
    if (typeof ts === "number") return ts;
    const parsed = Date.parse(String(ts));
    return Number.isNaN(parsed) ? 0 : parsed;
}

async function fetchLiveNewsPoolForCartoons(): Promise<{
    rawNews: RawNewsItem[];
    recentCartoonHeadlines: Record<CartoonState, string[]>;
}> {
    const recentCartoonHeadlines: Record<CartoonState, string[]> = {
        "Andhra Pradesh": [],
        "Telangana": []
    };

    const [generalRes, politicalRes, cartoonsRes] = await Promise.allSettled([
        db.collection("news")
            .where("approved", "==", true)
            .orderBy("timestamp", "desc")
            .limit(70)
            .get(),
        db.collection("news")
            .where("approved", "==", true)
            .where("categories", "array-contains", "రాజకీయం")
            .orderBy("timestamp", "desc")
            .limit(20)
            .get(),
        db.collection("news")
            .where("approved", "==", true)
            .where("type", "==", "cartoon")
            .orderBy("timestamp", "desc")
            .limit(6)
            .get()
    ]);

    const seenIds = new Set<string>();
    const rawNews: RawNewsItem[] = [];

    const ingestSnapshot = (snap: admin.firestore.QuerySnapshot) => {
        for (const doc of snap.docs) {
            if (seenIds.has(doc.id)) continue;
            seenIds.add(doc.id);
            const data = doc.data();
            rawNews.push({
                id: doc.id,
                type: data.type,
                category: data.category,
                categories: Array.isArray(data.categories) ? data.categories : [],
                location: data.location,
                district: data.district,
                state: data.state,
                headline: data.headline,
                content: data.content,
                timestampMs: extractTimestampMs(data.timestamp)
            });
        }
    };

    if (politicalRes.status === "fulfilled") {
        ingestSnapshot(politicalRes.value);
    } else {
        console.warn("[CARTOON] Political category query failed:", politicalRes.reason?.message || politicalRes.reason);
    }

    if (generalRes.status === "fulfilled") {
        ingestSnapshot(generalRes.value);
    } else {
        console.warn("[CARTOON] General news query failed:", generalRes.reason?.message || generalRes.reason);
    }

    if (cartoonsRes.status === "fulfilled") {
        for (const doc of cartoonsRes.value.docs) {
            const data = doc.data();
            const headline = String(data.headline?.telugu || "").trim();
            if (!headline) continue;
            const st = String(data.state || data.location || "").toLowerCase();
            if (st.includes("telangana") || st.includes("తెలంగాణ")) {
                recentCartoonHeadlines["Telangana"].push(headline);
            } else if (st.includes("andhra") || st.includes("ఆంధ్ర")) {
                recentCartoonHeadlines["Andhra Pradesh"].push(headline);
            }
        }
    }

    return { rawNews, recentCartoonHeadlines };
}

async function generateAndPublishCartoonForState(
    state: CartoonState,
    todayStr: string,
    rawNews: RawNewsItem[],
    recentCartoonHeadlines: string[]
): Promise<{ success: boolean; state: CartoonState; postId?: string; headline?: string; mediaUrl?: string; error?: string }> {
    const freshNews = selectFreshStateNewsForCartoon(rawNews, state, Date.now(), 8);
    console.log(`[CARTOON] Selected ${freshNews.length} fresh (<=72h) live news stories for ${state}.`);

    const schema = {
        type: Type.OBJECT,
        properties: {
            topic: { type: Type.STRING, description: "Short Telugu topic name based on today's live news" },
            basedOnNewsHeadline: { type: Type.STRING, description: "Exact live news headline from the provided list that inspired this cartoon" },
            targetEntity: { type: Type.STRING, description: "Must be 'ruling_government' or 'public_issue_governance'. NEVER 'opposition'." },
            visualPrompt: { type: Type.STRING, description: "Detailed Indian newspaper caricature scene description using fictional archetypes & metaphors; zero real politician names, zero text/speech bubbles" },
            safeFallbackVisualPrompt: { type: Type.STRING, description: "Simpler whimsical 100% policy-safe Indian comic caricature scene of Common Man and cartoon official with symbolic prop; zero text/names" },
            teluguPunchline: { type: Type.STRING, description: "Sharp, witty 1-2 line Telugu dialogue from the common citizen's perspective holding the ruling administration accountable" },
            teluguHeadline: { type: Type.STRING, description: "Catchy pure Telugu headline (max 45 chars, no colons)" }
        },
        required: [
            "topic",
            "basedOnNewsHeadline",
            "targetEntity",
            "visualPrompt",
            "safeFallbackVisualPrompt",
            "teluguPunchline",
            "teluguHeadline"
        ]
    };

    return await runWithAIFallback(async (ai, modelName) => {
        let cartoonData: CartoonDraft = {};
        let correctionFeedback: string | undefined;

        // Up to 2 attempts to guarantee the satire targets the ruling government/current issue (NEVER the opposition)
        for (let attempt = 1; attempt <= 2; attempt++) {
            const promptText = buildCartoonConceptPrompt({
                state,
                todayStr,
                freshNews,
                recentCartoonHeadlines,
                correctionFeedback
            });

            const topicRes = await ai.models.generateContent({
                model: modelName,
                contents: [{ role: "user", parts: [{ text: promptText }] }],
                config: {
                    temperature: attempt === 1 ? 0.75 : 0.55,
                    responseMimeType: "application/json",
                    responseSchema: schema
                }
            } as any);

            cartoonData = parseAIJson(topicRes.text || "{}");
            const check = validateCartoonDraft(cartoonData, state);
            if (check.valid) {
                break;
            }

            console.warn(`[CARTOON] Draft validation rejected on attempt ${attempt} for ${state}: ${check.reason}`);
            correctionFeedback = `${check.reason} Rewrite completely so the cartoon strictly questions the CURRENT RULING GOVERNMENT in ${state} based ONLY on today's live news list, without attacking or mocking the opposition.`;
        }

        const finalCheck = validateCartoonDraft(cartoonData, state);
        if (!finalCheck.valid) {
            throw new Error(`Cartoon editorial guardrail rejected draft for ${state}: ${finalCheck.reason}`);
        }

        // Build 3-tier policy-safe CARICATURE prompts so image generation never fails on civic/person safety filters
        const primaryCaricaturePrompt = buildCaricatureImagePrompt(cartoonData.visualPrompt || "", "primary");
        const fallbackCaricaturePrompt = buildCaricatureImagePrompt(
            cartoonData.safeFallbackVisualPrompt || cartoonData.visualPrompt || "",
            "ultra_safe"
        );
        const guaranteedCaricaturePrompt = getGuaranteedSafeCaricaturePrompt(state);

        const buffer = await generateImageWithRetry(
            ai,
            primaryCaricaturePrompt,
            "9:16",
            3,
            [fallbackCaricaturePrompt, guaranteedCaricaturePrompt]
        );

        if (!buffer) {
            console.error(`[CARTOON] All caricature image generation tiers failed for ${state}. Skipping empty/image-less cartoon post.`);
            return {
                success: false,
                state,
                error: "Caricature image generation returned no image buffer."
            };
        }

        const mediaUrl = await saveBufferToStorage(buffer, `CARTOON_${state.replace(/\s+/g, "")}`) || "";
        if (!mediaUrl) {
            console.error(`[CARTOON] Failed to upload generated caricature buffer to storage for ${state}.`);
            return {
                success: false,
                state,
                error: "Failed to save cartoon image to storage."
            };
        }

        const punchline = (cartoonData.teluguPunchline || cartoonData.teluguHeadline || "నేటి రాజకీయ కార్టూన్").trim();
        const headlineTe = `${state === "Andhra Pradesh" ? "ఆంధ్రప్రదేశ్" : "తెలంగాణ"} కార్టూన్: ${(cartoonData.teluguHeadline || cartoonData.topic || "నేటి వ్యంగ్యం").trim()}`;

        const docRef = await db.collection("news").add({
            type: "cartoon",
            postFormat: "VERTICAL",
            likes: 0,
            comments: 0,
            shares: 0,
            headline: {
                telugu: headlineTe,
                english: `${state} Daily Cartoon`
            },
            content: {
                telugu: punchline,
                english: cartoonData.topic || "Daily Political Satire"
            },
            mediaUrl,
            mediaUrls: [mediaUrl],
            category: "కార్టూన్",
            location: state,
            district: state,
            state,
            basedOnHeadline: cartoonData.basedOnNewsHeadline || "",
            targetEntity: cartoonData.targetEntity || "ruling_government",
            cartoonStyle: "caricature",
            reporter: { id: "BOT_Cartoonist", name: "Alfa Cartoonist" },
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            status: "published",
            approved: true,
            aiProcessed: true
        });

        console.log(`[CARTOON] Successfully published caricature cartoon for ${state} (postId=${docRef.id}, basedOn="${(cartoonData.basedOnNewsHeadline || "").slice(0, 60)}").`);
        return {
            success: true,
            state,
            postId: docRef.id,
            headline: headlineTe,
            mediaUrl
        };
    });
}

export const generateDailyCartoon = onSchedule({ schedule: "0 6 * * *", timeZone: "Asia/Kolkata", memory: "1GiB", timeoutSeconds: 540 }, async (_event) => {
    const states: CartoonState[] = ["Andhra Pradesh", "Telangana"];
    const todayStr = getISTDateString();

    const { rawNews, recentCartoonHeadlines } = await fetchLiveNewsPoolForCartoons();
    console.log(`[CARTOON] Daily run for ${todayStr} loaded ${rawNews.length} recent approved articles.`);

    for (const state of states) {
        try {
            await generateAndPublishCartoonForState(
                state,
                todayStr,
                rawNews,
                recentCartoonHeadlines[state] || []
            );
        } catch (e: any) {
            console.error(`[CARTOON] Error for ${state}:`, e?.message || e);
        }
    }
});

/**
 * Manual Admin Callable to generate today's fresh caricature cartoon on demand.
 */
export const triggerDailyCartoon = onCall({ memory: "1GiB", timeoutSeconds: 540 }, async (request) => {
    const auth = request.auth;
    if (!auth || !auth.uid) {
        throw new HttpsError("unauthenticated", "మీరు లాగిన్ అవ్వాలి.");
    }

    const senderDoc = await db.collection("users").doc(auth.uid).get();
    const senderRole = String(senderDoc.data()?.role || "").toUpperCase();
    const userEmail = String(auth.token?.email || "").toLowerCase();
    const isSuperAdmin = userEmail === "alfanews0861@gmail.com";
    const isAdmin = isSuperAdmin ||
        ["ADMIN", "EDITOR", "NEWS_DESK", "SUPER_ADMIN", "4", "4.0", "5", "5.0", "6", "6.0", "7", "7.0"].includes(senderRole) ||
        senderDoc.data()?.role === UserRole.ADMIN ||
        senderDoc.data()?.role === UserRole.EDITOR;

    if (!isAdmin) {
        throw new HttpsError("permission-denied", "కార్టూన్ రూపొందించే అనుమతి కేవలం అడ్మిన్/ఎడిటర్లకు మాత్రమే ఉంది.");
    }

    const requestedState = request.data?.state;
    const states: CartoonState[] =
        requestedState === "Andhra Pradesh" || requestedState === "Telangana"
            ? [requestedState]
            : ["Andhra Pradesh", "Telangana"];

    const todayStr = getISTDateString();
    const { rawNews, recentCartoonHeadlines } = await fetchLiveNewsPoolForCartoons();
    const results = [];

    for (const state of states) {
        try {
            const res = await generateAndPublishCartoonForState(
                state,
                todayStr,
                rawNews,
                recentCartoonHeadlines[state] || []
            );
            results.push(res);
        } catch (e: any) {
            console.error(`[CARTOON_MANUAL] Error for ${state}:`, e?.message || e);
            results.push({ success: false, state, error: e?.message || "Unknown error" });
        }
    }

    return {
        success: results.some(r => r.success),
        date: todayStr,
        results
    };
});

// ==========================================
// HYPER-LOCAL WEATHER ALERT SYSTEM — User-Driven Dynamic Grid
// ==========================================
// Design:
//   - No hardcoded seed points. Backend reads ONLY the grids where real users exist.
//   - Android writes user's grid key to Firestore settings/active_weather_grids on subscribe.
//   - Backend reads that doc once per run (1 Firestore read) → API call only for live grids.
//   - Schedule: 6AM–8PM IST, every 2 hours (8 runs/day)
//     → ~400 grids × 8 = 3,200 Open-Meteo calls/day (well within free tier)
//   - Sleep hours (8PM–6AM) skipped → no midnight disturbances
//   - Cooldown: 4h per grid key per alert type
//   - FCM topic per grid: "weather_grid_{latKey}_{lonKey}" (0.1° ≈ 10km)
// ==========================================

/**
 * ఒక grid cell కి unique FCM topic name తయారుచేస్తుంది.
 * lat/lon ను 0.1° (≈10km) కి round చేసి safe topic name తయారుచేస్తుంది.
 * Android లో getWeatherGridTopic() తో exactly match అవుతుంది.
 * Example: lat=14.44, lon=79.98 → "weather_grid_144_800"
 */
function getWeatherGridTopic(lat: number, lon: number): string {
    const latKey = Math.round(lat * 10);
    const lonKey = Math.round(lon * 10);
    return `weather_grid_${latKey}_${lonKey}`;
}

/**
 * Weather code + forecast data బట్టి alert తయారుచేస్తుంది.
 * hoursFromNow: రాబోయే ఎన్ని గంటల్లో (0 = ఇప్పుడే, 1 = 1 గంటలో)
 * precipitation: mm/hr
 * Returns { title, body, severity, type } or null (alert అవసరం లేకపోతే)
 *
 * 🛡️ SPAM & FALSE ALARM GUARD:
 * - తేలికపాటి చినుకులు (Drizzle 51-57) లేదా 0.1mm అంచనాలకు పుష్ నోటిఫికేషన్లు పంపకూడదు.
 * - కేవలం నిజమైన అత్యవసర/తీవ్ర వాతావరణం (పిడుగులు, భారీ వర్షం, తీవ్ర గాలులు, తీవ్ర ఎండ) మాత్రమే అలర్ట్ పంపుతుంది.
 */
function isTeluguRegionGrid(lat: number, lon: number): boolean {
    // Approximate geographic bounds covering Andhra Pradesh & Telangana
    return lat >= 12.6 && lat <= 19.9 && lon >= 76.7 && lon <= 84.8;
}

function buildWeatherAlert(
    weatherCode: number,
    temp: number,
    windSpeed: number,
    hoursFromNow: number,
    precipitation: number,
    isTeluguRegion: boolean = true
): { title: string; body: string; severity: string; type: string } | null {

    const timeStrTe = hoursFromNow === 0
        ? "ఇప్పుడే"
        : hoursFromNow === 1
            ? "1 గంటలో"
            : `${hoursFromNow} గంటల్లో`;
    const timeStrEn = hoursFromNow === 0
        ? "Now"
        : hoursFromNow === 1
            ? "in 1 hr"
            : `in ${hoursFromNow} hrs`;

    // 1. ⚡ పిడుగులు / ఉరుములు (Thunderstorms)
    if (weatherCode === 95 || weatherCode === 96 || weatherCode === 99) {
        return isTeluguRegion ? {
            title: `⚡ పిడుగుల హెచ్చరిక — ${timeStrTe}`,
            body: `మీ ప్రాంతంలో ${timeStrTe} ఉరుములు మెరుపులతో కూడిన భారీ వర్షం పడే ప్రమాదం ఉంది. చెట్ల కింద, తెరిచిన ప్రదేశాల్లో నిలబడవద్దు — సురక్షితమైన భవనంలో ఉండండి.`,
            severity: "SEVERE",
            type: "THUNDERSTORM"
        } : {
            title: `⚡ Thunderstorm Alert — ${timeStrEn}`,
            body: `Severe thunderstorm & lightning expected in your area ${timeStrEn.toLowerCase()}. Stay indoors and avoid open grounds or trees.`,
            severity: "SEVERE",
            type: "THUNDERSTORM"
        };
    }

    // 2. ⛈️ కుండపోత / అతి భారీ వర్షం
    if (((weatherCode === 65 || weatherCode === 82) && precipitation >= 10.0) || precipitation >= 15.0) {
        return isTeluguRegion ? {
            title: `⛈️ భారీ వర్ష హెచ్చరిక — ${timeStrTe}`,
            body: `మీ ప్రాంతంలో ${timeStrTe} కుండపోత భారీ వర్షం పడే అవకాశం ఉంది. లోతట్టు ప్రాంతాల ప్రజలు, వాహనచోదకులు అప్రమత్తంగా ఉండాలి.`,
            severity: "SEVERE",
            type: "HEAVY_RAIN"
        } : {
            title: `⛈️ Heavy Rain Alert — ${timeStrEn}`,
            body: `Torrential rainfall expected in your area ${timeStrEn.toLowerCase()}. Commuters and low-lying residents please stay alert.`,
            severity: "SEVERE",
            type: "HEAVY_RAIN"
        };
    }

    // 3. 🌪️ తీవ్ర ఈదురుగాలులు (High winds: >= 60 km/h)
    if (windSpeed >= 60) {
        return isTeluguRegion ? {
            title: `🌪️ తీవ్ర గాలుల హెచ్చరిక — ${timeStrTe}`,
            body: `మీ ప్రాంతంలో ${timeStrTe} ${Math.round(windSpeed)} km/h వేగంతో తీవ్రమైన ఈదురుగాలులు వీచే అవకాశం ఉంది. చెట్లు, విద్యుత్ స్తంభాలు, ఫ్లెక్సీల వద్ద జాగ్రత్తగా ఉండండి.`,
            severity: "WARNING",
            type: "HIGH_WIND"
        } : {
            title: `🌪️ High Wind Warning — ${timeStrEn}`,
            body: `Strong winds up to ${Math.round(windSpeed)} km/h expected in your area ${timeStrEn.toLowerCase()}. Stay clear of trees, poles, and hoardings.`,
            severity: "WARNING",
            type: "HIGH_WIND"
        };
    }

    // 4. 🌫️ దట్టమైన పొగమంచు (Dense fog: codes 45, 48)
    if (weatherCode === 45 || weatherCode === 48) {
        return isTeluguRegion ? {
            title: `🌫️ దట్టమైన పొగమంచు హెచ్చరిక — ${timeStrTe}`,
            body: `మీ ప్రాంతంలో ${timeStrTe} దట్టమైన పొగమంచు ఉంటుంది. వాహనదారులు ఫాగ్ లైట్లు వాడుతూ నెమ్మదిగా ప్రయాణించండి.`,
            severity: "WARNING",
            type: "DENSE_FOG"
        } : {
            title: `🌫️ Dense Fog Warning — ${timeStrEn}`,
            body: `Dense fog expected in your area ${timeStrEn.toLowerCase()}. Drive slowly with fog lights on.`,
            severity: "WARNING",
            type: "DENSE_FOG"
        };
    }

    // 5. 🔥 తీవ్ర ఎండ / వడగాల్పులు (Extreme heatwave: >= 43°C)
    if (temp >= 43) {
        return isTeluguRegion ? {
            title: `🔥 తీవ్ర ఎండ హెచ్చరిక`,
            body: `మీ ప్రాంతంలో ఉష్ణోగ్రత ${Math.round(temp)}°C కి చేరింది. మధ్యాహ్నం బయటకు రాకండి, తగినంత నీరు తాగండి — వడదెబ్బ తగిలే ప్రమాదం ఉంది.`,
            severity: "SEVERE",
            type: "HEATWAVE"
        } : {
            title: `🔥 Severe Heatwave Alert`,
            body: `Temperature has reached ${Math.round(temp)}°C in your area. Stay hydrated and avoid direct sun during peak afternoon hours.`,
            severity: "SEVERE",
            type: "HEATWAVE"
        };
    }

    return null;
}

/**
 * వాతావరణ హెచ్చరిక function.
 *
 * Schedule: ఉదయం 6 నుండి రాత్రి 8 వరకు, 2 గంటలకు ఒకసారి.
 *   Cron: "0 6,8,10,12,14,16,18,20 * * *" IST
 *   = రోజుకు 8 runs మాత్రమే (~3,200 API calls/day — free tier లో safe)
 *   రాత్రి 8 తర్వాత run అవ్వదు → నిద్రపోయే వేళ notification రాదు.
 *
 * Active grids: Firestore settings/active_weather_grids చదివి
 *   real users ఉన్న grid cells మాత్రమే check చేస్తాం.
 *   (Android user subscribe అయినప్పుడు తన gridKey ని ఆ doc లో save చేస్తుంది)
 */
export const checkSevereWeatherAlerts = onSchedule({
    schedule: "0 7,12,17 * * *",
    timeZone: "Asia/Kolkata",
    memory: "512MiB",
    timeoutSeconds: 540,
}, async (_event) => {
    console.log("[WEATHER_GRID] Starting user-driven hyper-local weather check...");

    // ── Step 1: Active grid keys fetch (1 Firestore read per run) ──────────
    // Structure: { "weather_grid_144_800": true, "weather_grid_174_785": true, ... }
    const activeGridsRef = db.collection('settings').doc('active_weather_grids');
    const activeGridsDoc = await activeGridsRef.get();

    if (!activeGridsDoc.exists) {
        console.log("[WEATHER_GRID] No active grids registered yet. Skipping.");
        return;
    }

    const activeGridsData = activeGridsDoc.data() || {};
    // Filter: only keys that map to `true` (active subscribers)
    const activeGridKeys = Object.keys(activeGridsData).filter(k => activeGridsData[k] === true);

    if (activeGridKeys.length === 0) {
        console.log("[WEATHER_GRID] active_weather_grids doc exists but no active keys.");
        return;
    }

    console.log(`[WEATHER_GRID] Checking ${activeGridKeys.length} active grid cells...`);

    // ── Step 2: Alert state fetch (1 Firestore read per run) ───────────────
    const alertStateRef  = db.collection('settings').doc('weather_alerts_v2');
    const alertStateDoc  = await alertStateRef.get();
    const alertState: Record<string, any> = alertStateDoc.exists ? alertStateDoc.data() || {} : {};

    const COOLDOWN_SAME_TYPE_MS = 12 * 60 * 60 * 1000; // 12 గంటలు — అదే అలర్ట్ రకానికి కూల్‌డౌన్
    const COOLDOWN_ANY_ALERT_MS = 8 * 60 * 60 * 1000;  // 8 గంటలు — ఏ వెదర్ అలర్ట్ కైనా కనీస విరామం (నోటిఫికేషన్ స్పామ్ నివారణ)
    const FORECAST_HOURS = 2;                          // కేవలం రాబోయే 2 గంటల నమ్మకమైన ఫోర్‌కాస్ట్ మాత్రమే
    const updatedState: Record<string, any> = {};

    // Current IST time string (e.g. "2026-09-03T15:00") to accurately align hourly data
    const istParts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        hour12: false
    }).formatToParts(new Date());
    const getPart = (type: string) => istParts.find(x => x.type === type)?.value || '';
    const currentIstHourStr = `${getPart('year')}-${getPart('month')}-${getPart('day')}T${getPart('hour')}:00`;

    // ── Step 3: Per-grid weather check ─────────────────────────────────────
    // gridKey format: "weather_grid_{latKey}_{lonKey}"
    // e.g. "weather_grid_144_800" → lat=14.4, lon=80.0
    for (const gridKey of activeGridKeys) {
        try {
            // gridKey → lat/lon decode
            const parts = gridKey.split("_"); // ["weather","grid","144","800"]
            if (parts.length < 4) continue;
            const lat = parseInt(parts[2], 10) / 10;  // 144 → 14.4
            const lon = parseInt(parts[3], 10) / 10;  // 800 → 80.0
            if (isNaN(lat) || isNaN(lon)) continue;

            // Open-Meteo hourly forecast — 1 API call per grid cell (request 6 hours around current)
            const url = [
                `https://api.open-meteo.com/v1/forecast`,
                `?latitude=${lat}&longitude=${lon}`,
                `&hourly=precipitation,weather_code,wind_speed_10m,temperature_2m`,
                `&current_weather=true`,
                `&timezone=Asia%2FKolkata`,
                `&forecast_hours=6`
            ].join("");

            const res = await fetch(url);
            if (!res.ok) {
                console.warn(`[WEATHER_GRID] API ${res.status} for ${gridKey}`);
                continue;
            }
            const data: any = await res.json();

            const currentTemp: number  = data.current_weather?.temperature ?? 0;
            const hourlyTimes: string[] = data.hourly?.time     ?? [];
            const hourlyPrecip: number[] = data.hourly?.precipitation ?? [];
            const hourlyCodes: number[]  = data.hourly?.weather_code  ?? [];
            const hourlyWind: number[]   = data.hourly?.wind_speed_10m ?? [];
            const hourlyTemp: number[]   = data.hourly?.temperature_2m ?? [];

            // Find current IST hour index in hourlyTimes array to prevent using past data
            let currentHourIndex = hourlyTimes.findIndex(t => t >= currentIstHourStr);
            if (currentHourIndex < 0) currentHourIndex = 0;

            let alertSent = false;

            // రాబోయే 0 నుండి FORECAST_HOURS (2) గంటల్లో first severe event detect చేస్తాం
            for (let offset = 0; offset <= FORECAST_HOURS; offset++) {
                const idx = currentHourIndex + offset;
                if (idx >= hourlyTimes.length) break;

                const code   = hourlyCodes[idx]  ?? 0;
                const precip = hourlyPrecip[idx] ?? 0;
                const wind   = hourlyWind[idx]   ?? 0;
                const temp   = hourlyTemp[idx]   ?? currentTemp;

                const alert = buildWeatherAlert(code, temp, wind, offset, precip, isTeluguRegionGrid(lat, lon));
                if (!alert) continue;

                // Cooldown: check interval and type
                const cellState = alertState[gridKey] || {};
                const lastSentAt: number = cellState.lastSentAt ?? 0;
                const lastType: string   = cellState.lastType ?? cellState.severity ?? "";
                const now = Date.now();

                // 1. Check minimum interval between ANY weather alert for this grid (4 hours)
                if ((now - lastSentAt) < COOLDOWN_ANY_ALERT_MS) {
                    console.log(`[WEATHER_GRID] Cooldown (any alert): ${gridKey}`);
                    break;
                }

                // 2. Check cooldown for the SAME alert type (8 hours)
                if (lastType === alert.type && (now - lastSentAt) < COOLDOWN_SAME_TYPE_MS) {
                    console.log(`[WEATHER_GRID] Cooldown (same type ${alert.type}): ${gridKey}`);
                    break;
                }

                // ✅ 1 FCM topic send → all users in this 10km cell receive it (free)
                const fcmMsg: admin.messaging.TopicMessage = {
                    notification: { title: alert.title, body: alert.body },
                    data: {
                        type: "WEATHER_ALERT",
                        gridKey,
                        title: alert.title,
                        body: alert.body,
                        channelId: "weather_alerts",
                        severity: alert.severity,
                        alertType: alert.type,
                        forecastHour: String(offset),
                    },
                    android: {
                        notification: {
                            channelId: "weather_alerts",
                            priority: alert.severity === "SEVERE" ? "max" : "high",
                            defaultSound: true,
                        },
                        priority: "high"
                    },
                    topic: gridKey
                };

                try {
                    await admin.messaging().send(fcmMsg);
                    console.log(`[WEATHER_GRID] ✅ ${gridKey} — ${alert.title.substring(0, 40)} [h+${offset}]`);
                    updatedState[gridKey] = {
                        lastSentAt: Date.now(),
                        lastTitle: alert.title,
                        lastType: alert.type,
                        severity: alert.severity,
                        forecastHour: offset,
                    };
                    alertSent = true;
                } catch (e: any) {
                    console.error(`[WEATHER_GRID_ERR] ${gridKey}:`, e.message);
                }
                break; // ఒక grid కి ఒకే alert per run
            }

            // Current temp heat check (forecast-independent, >= 43°C)
            if (!alertSent && currentTemp >= 43) {
                const alert = buildWeatherAlert(0, currentTemp, 0, 0, 0, isTeluguRegionGrid(lat, lon));
                if (alert) {
                    const cellState = alertState[gridKey] || {};
                    const lastSentAt: number = cellState.lastSentAt ?? 0;
                    const lastType: string   = cellState.lastType ?? "";
                    const now = Date.now();

                    const canSendHeat = (now - lastSentAt) >= COOLDOWN_ANY_ALERT_MS &&
                                        (lastType !== 'HEATWAVE' || (now - lastSentAt) >= COOLDOWN_SAME_TYPE_MS);

                    if (canSendHeat) {
                        const fcmMsg: admin.messaging.TopicMessage = {
                            notification: { title: alert.title, body: alert.body },
                            data: {
                                type: "WEATHER_ALERT",
                                gridKey,
                                title: alert.title,
                                body: alert.body,
                                channelId: "weather_alerts",
                                severity: alert.severity,
                                alertType: alert.type,
                                forecastHour: "0"
                            },
                            android: {
                                notification: {
                                    channelId: "weather_alerts",
                                    priority: "max",
                                    defaultSound: true
                                },
                                priority: "high"
                            },
                            topic: gridKey
                        };
                        try {
                            await admin.messaging().send(fcmMsg);
                            console.log(`[WEATHER_GRID] 🔥 Heat ${gridKey} (${Math.round(currentTemp)}°C)`);
                            updatedState[gridKey] = {
                                lastSentAt: Date.now(),
                                lastTitle: alert.title,
                                lastType: alert.type,
                                severity: alert.severity,
                                forecastHour: 0
                            };
                        } catch (e: any) {
                            console.error(`[WEATHER_GRID_ERR] heat ${gridKey}:`, e.message);
                        }
                    }
                }
            }

        } catch (err: any) {
            console.error(`[WEATHER_GRID] Error for ${gridKey}:`, err.message);
        }
    }

    // ── Step 4: Batch write changed states ─────────────────────────────────
    if (Object.keys(updatedState).length > 0) {
        await alertStateRef.set(updatedState, { merge: true });
        console.log(`[WEATHER_GRID] State saved for ${Object.keys(updatedState).length} cells.`);
    }

    console.log(`[WEATHER_GRID] Done. ${activeGridKeys.length} grids checked.`);
});

export const CLEANUP_RETENTION_DAYS = 120;
export const CLEANUP_LOG_ID_CHUNK_SIZE = 500;

export function computeCleanupRetentionCutoff(now: Date = new Date(), retentionDays: number = CLEANUP_RETENTION_DAYS): Date {
    const cutoff = new Date(now.getTime());
    cutoff.setDate(cutoff.getDate() - retentionDays);
    return cutoff;
}

export function chunkDocumentIdsForLogging(docIds: string[], chunkSize: number = CLEANUP_LOG_ID_CHUNK_SIZE): string[][] {
    if (!Array.isArray(docIds) || docIds.length === 0) return [];
    const safeSize = Math.max(1, chunkSize);
    const chunks: string[][] = [];
    for (let i = 0; i < docIds.length; i += safeSize) {
        chunks.push(docIds.slice(i, i + safeSize));
    }
    return chunks;
}

/**
 * 6. Cleanup Old News (120 days old)
 * Runs every day at 3:00 AM IST to reduce Storage and Firestore costs.
 * Deletes expired documents directly (instead of updating them) so zero onDocumentCreated /
 * onDocumentUpdated triggers fire, and emits structured JSON logs with exact document IDs
 * and execution timing for performance diagnostics.
 */
export const cleanupOldNews = onSchedule({
    schedule: "0 3 * * *",
    timeZone: "Asia/Kolkata",
    memory: "1GiB",
    timeoutSeconds: 540
}, async (event) => {
    const runStartMs = Date.now();
    const bucket = admin.storage().bucket();
    const retentionDate = computeCleanupRetentionCutoff(new Date(), CLEANUP_RETENTION_DAYS);
    const cutoffIso = retentionDate.toISOString();
    const MAX_CLEANUP = 2000;
    const BATCH_SIZE = 500;

    logger.info("[CLEANUP] Started daily cleanup of old news", {
        event: "cleanupOldNews.start",
        retentionDays: CLEANUP_RETENTION_DAYS,
        cutoffIso,
        maxCleanup: MAX_CLEANUP,
        batchSize: BATCH_SIZE,
        scheduleTime: event?.scheduleTime || null,
    });

    const allDeletedDocIds: string[] = [];
    const allFailedDocIds: string[] = [];
    let totalDeletedFiles = 0;
    let staleDevicesDeleted = 0;
    let batchesExecuted = 0;

    try {
        let remainingBudget = MAX_CLEANUP;

        // Clean across ALL edition collections (news + news_hi, news_pa, news_gu, news_en)
        for (const collectionName of ALL_NEWS_COLLECTIONS) {
            if (remainingBudget <= 0) break;

            let lastVisibleDoc: admin.firestore.DocumentSnapshot | null = null;

            // Run in sub-batches to respect quotas and stay within memory limits
            while (remainingBudget > 0) {
                const batchLimit = Math.min(BATCH_SIZE, remainingBudget);
                const batchStartMs = Date.now();
                let query = db.collection(collectionName)
                    .where('approved', '==', true)
                    .where('timestamp', '<', admin.firestore.Timestamp.fromDate(retentionDate))
                    .orderBy('timestamp', 'asc') // Start from oldest to newest
                    .limit(batchLimit);

                if (lastVisibleDoc) {
                    query = query.startAfter(lastVisibleDoc);
                }

                const oldNewsQuery = await query.get();

                if (oldNewsQuery.empty) {
                    logger.info("[CLEANUP] No more expired news documents found", {
                        event: "cleanupOldNews.empty",
                        collection: collectionName,
                        batchesExecuted,
                        totalDeletedDocs: allDeletedDocIds.length,
                    });
                    break;
                }

                batchesExecuted++;
                lastVisibleDoc = oldNewsQuery.docs[oldNewsQuery.docs.length - 1];
                remainingBudget -= oldNewsQuery.docs.length;

                const batchDeletedIds: string[] = [];
                const batchFailedIds: string[] = [];
                let batchDeletedFiles = 0;

                const CHUNK_SIZE = 25;
                for (let c = 0; c < oldNewsQuery.docs.length; c += CHUNK_SIZE) {
                    const chunk = oldNewsQuery.docs.slice(c, c + CHUNK_SIZE);

                    // 1. Delete associated Firebase Storage media files first
                    await Promise.all(chunk.map(async (doc) => {
                        const data = doc.data();
                        if (data.mediaDeleted === true) return;

                        const mediaUrls: string[] = Array.isArray(data.mediaUrls) ? [...data.mediaUrls] : [];
                        if (data.mediaUrl) mediaUrls.push(data.mediaUrl);
                        if (data.thumbnailUrl) mediaUrls.push(data.thumbnailUrl);

                        const uniqueUrls = Array.from(new Set(mediaUrls.filter(u => typeof u === 'string' && u.includes('firebasestorage.googleapis.com'))));
                        for (const url of uniqueUrls) {
                            try {
                                const decodedUrl = decodeURIComponent(url);
                                const pathParts = decodedUrl.split('/o/');
                                if (pathParts.length < 2) continue;

                                const filePath = pathParts[1].split('?')[0];
                                await bucket.file(filePath).delete();
                                totalDeletedFiles++;
                                batchDeletedFiles++;
                            } catch (e: any) {
                                const is404 = e.code === 404 || String(e.code) === "404" ||
                                    e.message?.includes("404") ||
                                    e.message?.includes("No such object");

                                if (!is404) {
                                    logger.warn("[CLEANUP] Failed to delete storage object", {
                                        event: "cleanupOldNews.storageDeleteWarn",
                                        collection: collectionName,
                                        docId: doc.id,
                                        url,
                                        error: e?.message || String(e),
                                    });
                                }
                            }
                        }
                    }));

                    // 2. Delete Firestore documents atomically via WriteBatch (fires ZERO onDocumentCreated/onDocumentUpdated triggers)
                    try {
                        const deleteBatch = db.batch();
                        chunk.forEach(doc => deleteBatch.delete(doc.ref));
                        await deleteBatch.commit();
                        chunk.forEach(doc => {
                            batchDeletedIds.push(doc.id);
                            allDeletedDocIds.push(doc.id);
                        });
                    } catch (batchErr: any) {
                        chunk.forEach(doc => {
                            batchFailedIds.push(doc.id);
                            allFailedDocIds.push(doc.id);
                        });
                        logger.error("[CLEANUP] Failed to delete news document chunk", {
                            event: "cleanupOldNews.chunkDeleteError",
                            collection: collectionName,
                            batchNumber: batchesExecuted,
                            failedDocIds: chunk.map(d => d.id),
                            error: batchErr?.message || String(batchErr),
                        });
                    }
                }

                logger.info("[CLEANUP] Batch completed", {
                    event: "cleanupOldNews.batch",
                    collection: collectionName,
                    batchNumber: batchesExecuted,
                    batchDurationMs: Date.now() - batchStartMs,
                    deletedCount: batchDeletedIds.length,
                    failedCount: batchFailedIds.length,
                    deletedFilesCount: batchDeletedFiles,
                    deletedDocIds: batchDeletedIds,
                    failedDocIds: batchFailedIds,
                });

                if (oldNewsQuery.docs.length < batchLimit) {
                    break;
                }
            }
        }

        // 🛡️ Cleanup stale anonymous device documents older than 90 days (max 500 per daily run)
        try {
            const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
            const staleDevicesSnapshot = await db.collection('anonymous_devices')
                .where('lastActive', '<', admin.firestore.Timestamp.fromDate(ninetyDaysAgo))
                .limit(500)
                .get();

            if (!staleDevicesSnapshot.empty) {
                const batch = db.batch();
                staleDevicesSnapshot.docs.forEach(doc => batch.delete(doc.ref));
                await batch.commit();
                staleDevicesDeleted = staleDevicesSnapshot.docs.length;
                logger.info("[CLEANUP] Deleted stale anonymous devices", {
                    event: "cleanupOldNews.staleDevices",
                    staleDevicesDeleted,
                });
            }
        } catch (deviceCleanupErr: any) {
            logger.warn("[CLEANUP] Stale device cleanup skipped", {
                event: "cleanupOldNews.staleDevicesWarn",
                error: deviceCleanupErr?.message || String(deviceCleanupErr),
            });
        }

        const totalExecutionTimeMs = Date.now() - runStartMs;
        const idChunks = chunkDocumentIdsForLogging(allDeletedDocIds, CLEANUP_LOG_ID_CHUNK_SIZE);

        // Emit structured completion summary (keep single log payload safely under Cloud Logging 256KB limit)
        logger.info("[CLEANUP] Completed daily old news cleanup", {
            event: "cleanupOldNews.complete",
            retentionDays: CLEANUP_RETENTION_DAYS,
            cutoffIso,
            totalExecutionTimeMs,
            batchesExecuted,
            totalDeletedDocs: allDeletedDocIds.length,
            totalDeletedFiles,
            totalFailedDocs: allFailedDocIds.length,
            staleDevicesDeleted,
            deletedDocIdChunks: idChunks.length,
            deletedDocIds: idChunks.length <= 1 ? allDeletedDocIds : undefined,
            failedDocIds: allFailedDocIds.slice(0, CLEANUP_LOG_ID_CHUNK_SIZE),
        });

        // If > 500 documents were deleted, log exact IDs in structured chunks so every single ID is preserved
        if (idChunks.length > 1) {
            idChunks.forEach((chunkIds, idx) => {
                logger.info("[CLEANUP] Deleted document IDs manifest chunk", {
                    event: "cleanupOldNews.deletedManifest",
                    chunkIndex: idx + 1,
                    totalChunks: idChunks.length,
                    count: chunkIds.length,
                    deletedDocIds: chunkIds,
                });
            });
        }
    } catch (error: any) {
        logger.error("[CLEANUP] Fatal error during daily cleanup", {
            event: "cleanupOldNews.error",
            retentionDays: CLEANUP_RETENTION_DAYS,
            cutoffIso,
            totalExecutionTimeMs: Date.now() - runStartMs,
            totalDeletedDocs: allDeletedDocIds.length,
            totalDeletedFiles,
            deletedDocIds: allDeletedDocIds.slice(0, CLEANUP_LOG_ID_CHUNK_SIZE),
            error: error?.message || String(error),
        });
    }
});

/**
 * Automated reactivation job & report generator:
 * Scans Firestore directly to restore all demoted reporters and saves the exact list to a document in Firestore.
 */
export const runOneTimeReporterReactivation = onSchedule({
    schedule: "0 4 * * *",
    timeZone: "Asia/Kolkata",
    memory: "512MiB",
    timeoutSeconds: 540
}, async () => {
    try {
        const stateDoc = await db.collection('settings').doc('task_one_time_reporter_reactivation').get();
        if (stateDoc.exists && stateDoc.data()?.completed === true) {
            console.log("[REPORTER_RESTORE_TASK] Task already completed previously. Skipping full collection scan.");
            return;
        }

        console.log("[REPORTER_RESTORE_TASK] 🚀 Scanning Firestore for all demoted/affected reporters...");
        const usersSnap = await db.collection('users').limit(500).get();
        const appsSnap = await db.collection('reporter_applications').limit(500).get();

        const appsByUser: { [userId: string]: any[] } = {};
        const appsByPhone: { [phone: string]: any[] } = {};

        for (const doc of appsSnap.docs) {
            const data = { id: doc.id, ...doc.data() } as any;
            const uId = String(data.userId || data.uid || "").trim();
            if (uId) {
                if (!appsByUser[uId]) appsByUser[uId] = [];
                appsByUser[uId].push(data);
            }
            const rawPhone = String(data.phone || data.phoneNumber || data.mobile || "").trim();
            const clean10 = rawPhone.replace(/\D/g, '').slice(-10);
            if (clean10.length === 10) {
                if (!appsByPhone[clean10]) appsByPhone[clean10] = [];
                appsByPhone[clean10].push(data);
            }
        }

        const restoredReporters: any[] = [];
        let batch = db.batch();
        let batchCount = 0;

        for (const doc of usersSnap.docs) {
            const u = doc.data();
            const userId = doc.id;
            const currentRole = String(u.role || '').toUpperCase();
            const clean10 = String(u.phone || '').replace(/\D/g, '').slice(-10);
            const userApps = appsByUser[userId] || (clean10.length === 10 ? appsByPhone[clean10] : []) || [];

            const isSenior = ['ADMIN', 'EDITOR', 'REGIONAL_INCHARGE', 'STAFF_REPORTER', '5', '7', 5, 7].includes(currentRole);
            if (isSenior) continue;

            const isCurrentlyReporter = ['REPORTER', '2', '2.0'].includes(currentRole) || u.role === 2 || u.role === 2.0;
            
            // Identifying any user who was a reporter but now is SUBSCRIBER or GUEST
            const hadReporterHistory = Boolean(
                u.previouslyDowngraded === true ||
                u.downgradedReason != null ||
                u.downgradedAt != null ||
                u.assignedMandal ||
                u.mandal ||
                (u.district && u.district !== "State" && u.district !== "General") ||
                u.points > 0 ||
                u.promotedAt ||
                u.promotedBy ||
                userApps.length > 0
            );

            if (!isCurrentlyReporter && hadReporterHistory) {
                let district = String(u.district || userApps[0]?.district || "").trim();
                let mandal = String(u.assignedMandal || u.mandal || userApps[0]?.mandal || "").trim();

                const userRef = db.collection('users').doc(userId);
                batch.set(userRef, {
                    role: "REPORTER",
                    district: district || "నిర్మల్",
                    assignedMandal: mandal || "స్థానిక",
                    mandal: mandal || "స్థానిక",
                    warningLevel: 0,
                    inProbation: false,
                    previouslyDowngraded: false,
                    suspended: false,
                    promotedAt: admin.firestore.FieldValue.serverTimestamp(),
                    lastPostTimestamp: admin.firestore.FieldValue.serverTimestamp(),
                    rejoinedAt: admin.firestore.FieldValue.serverTimestamp(),
                    promotedBy: "SYSTEM_RESTORATION_TASK"
                }, { merge: true });

                for (const app of userApps) {
                    const appRef = db.collection('reporter_applications').doc(app.id);
                    batch.update(appRef, { status: "JOINED", userId: userId });
                    batchCount++;
                }

                restoredReporters.push({
                    name: u.name || userApps[0]?.fullName || "విలేకరి",
                    phone: u.phone || userApps[0]?.phone || "N/A",
                    district: district,
                    mandal: mandal,
                    userId: userId,
                    previousRole: currentRole || "SUBSCRIBER"
                });

                batchCount++;
                if (batchCount >= 400) {
                    await batch.commit();
                    batch = db.batch();
                    batchCount = 0;
                }
            }
        }

        if (batchCount > 0) {
            await batch.commit();
        }

        // Save report to Firestore collection for permanent review
        await db.collection('system_logs').doc('reporter_restoration_report').set({
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            totalRestored: restoredReporters.length,
            restoredList: restoredReporters
        });

        await db.collection('settings').doc('task_one_time_reporter_reactivation').set({
            completed: true,
            completedAt: admin.firestore.FieldValue.serverTimestamp(),
            restoredCount: restoredReporters.length
        }, { merge: true });

        console.log(`[REPORTER_RESTORE_TASK] Restored ${restoredReporters.length} reporters.`);
    } catch (e: any) {
        console.error("[REPORTER_RESTORE_TASK] Error:", e.message);
    }
});

