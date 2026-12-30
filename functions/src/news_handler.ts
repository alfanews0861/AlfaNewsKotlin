import * as admin from "firebase-admin";
import { HttpsError, onCall, onRequest } from "firebase-functions/v2/https";
import { onDocumentCreated, onDocumentUpdated } from "firebase-functions/v2/firestore";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { Type } from "@google/genai";
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
ffmpeg.setFfmpegPath(ffmpegPath);
import {
    runWithAIFallback,
    parseAIJson,
    sanitizeTeluguText,
    formatIntoParagraphs,
    cleanTeluguHeadline,
    processAndOptimizeNewsImage,
    scanVideoSafetyWithGeminiAI,
    FLASH_MODEL,
    REGION,
    createAndSaveThumbnail,
    detectTopTeluguLeader,
    NEWS_PROCESSING_QUEUE_COLLECTION,
    enqueueNewsProcessing
} from "./utils";
import { normalizeCategory, normalizeCategories, getCategorySystemInstruction } from './categories';
import { refineHeadlineWithPaidAI, refineVocalScriptWithPaidAI, REPORTER_PUNCH_HEADLINE_RULE } from "./geminiService";
import { notifyReporter, awardPointsToReporter, getAssignedReporter, handleNewsViewCountUpdated } from "./reporter_handler";
import { recordApprovedNewsForReporter } from "./reporter_tracking";
import { areMandalsMatching } from "./location_data";
import { dispatchBreakingNotification } from "./notification_engine";
import { dispatchSocialAutoPost } from "./social_auto_post";
import { assignVideoToGeoPlaylists } from "./youtube_playlists";
import { resolveStateCode, validateLanguageForState, getLocalizedField, EDITIONS, ALL_NEWS_COLLECTIONS, COLLECTION_TO_DEFAULT_LANG, ExpansionNewsCollectionName, NewsCollectionName, loadMultiStateConfig } from "./editions";
import {
    buildLanguageSpeechPrompt,
    getEditorialCopy,
    performMultiLanguageAIProcessing,
    resolvePipelineLanguage
} from "./multilang_ai";
import { clearFeedInstanceCache } from "./feed_cache_api";

const db = admin.firestore();

/**
 * Helper: Extract storage path from Firebase Storage URL
 */
function getStoragePathFromUrl(url: string): string | null {
    if (!url || !url.includes('firebasestorage.googleapis.com')) return null;
    try {
        const decodedUrl = decodeURIComponent(url);
        const parts = decodedUrl.split('/o/');
        if (parts.length < 2) return null;
        const pathWithParams = parts[1];
        return pathWithParams.split('?')[0];
    } catch (e) {
        return null;
    }
}

/**
 * Identifies corrupt/unreadable media or permanent abort errors that will never succeed on retry.
 * Failing fast prevents wasting Gemini Vision, Gemini 3.8 TTS, FFmpeg CPU retries, and Storage space.
 */
export function isNonRetryableVideoError(message: string): boolean {
    const m = String(message || "").toLowerCase();
    return (
        m.includes("invalid video file") ||
        m.includes("moov atom not found") ||
        m.includes("invalid data found when processing input") ||
        m.includes("no valid video stream") ||
        m.includes("video file is empty") ||
        m.includes("pre-upload abort")
    );
}

/**
 * Fast ffprobe integrity check run right after downloading a raw video file.
 * Returns { valid: false, reason } for empty, truncated, or corrupt MP4 files.
 */
export function validateDownloadedVideo(filePath: string): { valid: boolean; reason?: string } {
    try {
        if (!filePath || !fs.existsSync(filePath)) {
            return { valid: false, reason: "video file is missing" };
        }
        const size = fs.statSync(filePath).size;
        if (size < 1024) {
            return { valid: false, reason: `video file is empty or too small (${size} bytes)` };
        }
        const { execFileSync } = require('child_process');
        const ffprobeStatic = require('ffprobe-static');
        const probeOut = execFileSync(
            ffprobeStatic.path,
            ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', filePath],
            { timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'] }
        ).toString().trim();
        if (!probeOut.includes('video')) {
            return { valid: false, reason: "no valid video stream found" };
        }
        return { valid: true };
    } catch (err: any) {
        const stderr = err?.stderr ? String(err.stderr) : '';
        const combined = `${err?.message || ''} ${stderr}`.trim();
        if (/moov atom not found/i.test(combined)) {
            return { valid: false, reason: "moov atom not found" };
        }
        if (/invalid data found when processing input/i.test(combined)) {
            return { valid: false, reason: "Invalid data found when processing input" };
        }
        // On unexpected probe timeout/tool failure, do not block valid videos
        console.warn(`[VIDEO_PROBE_WARN] Could not verify video integrity; proceeding:`, combined.slice(0, 200));
        return { valid: true };
    }
}

/**
 * Helper: Delete file from Storage
 */
async function deleteOriginalFile(url: string) {
    const filePath = getStoragePathFromUrl(url);
    if (!filePath) return;
    try {
        console.log(`[CLEANUP] Deleting original file: ${filePath}`);
        await admin.storage().bucket().file(filePath).delete();
    } catch (e: any) {
        console.warn(`[CLEANUP_ERR] Failed to delete ${filePath}:`, e.message);
    }
}

/**
 * Helper: Translate the entire survey (headline, content, questions, options)
 */
async function performSurveyAITranslation(surveyData: any): Promise<any> {
    const rawHeadline = surveyData.headline?.telugu || surveyData.headline?.english || surveyData.headline || "";
    const rawContent = surveyData.content?.telugu || surveyData.content?.english || surveyData.content || "";
    
    const inputQuestions = (surveyData.surveyQuestions || []).map((q: any) => {
        return {
            id: q.id,
            questionText: q.questionText || "",
            options: (q.options || []).map((o: any) => {
                return {
                    id: o.id,
                    text: o.text || "",
                    nextQuestionId: o.nextQuestionId || null
                };
            })
        };
    });

    const schema = {
        type: Type.OBJECT,
        properties: {
            headline: {
                type: Type.OBJECT,
                properties: {
                    telugu: { type: Type.STRING },
                    english: { type: Type.STRING }
                },
                required: ["telugu", "english"]
            },
            content: {
                type: Type.OBJECT,
                properties: {
                    telugu: { type: Type.STRING },
                    english: { type: Type.STRING }
                },
                required: ["telugu", "english"]
            },
            surveyQuestions: {
                type: Type.ARRAY,
                items: {
                    type: Type.OBJECT,
                    properties: {
                        id: { type: Type.STRING },
                        questionText: {
                            type: Type.OBJECT,
                            properties: {
                                telugu: { type: Type.STRING },
                                english: { type: Type.STRING }
                            },
                            required: ["telugu", "english"]
                        },
                        options: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.OBJECT,
                                properties: {
                                    id: { type: Type.STRING },
                                    text: {
                                        type: Type.OBJECT,
                                        properties: {
                                            telugu: { type: Type.STRING },
                                            english: { type: Type.STRING }
                                        },
                                        required: ["telugu", "english"]
                                    },
                                    nextQuestionId: { type: Type.STRING, nullable: true }
                                },
                                required: ["id", "text"]
                            }
                        }
                    },
                    required: ["id", "questionText", "options"]
                }
            }
        },
        required: ["headline", "content", "surveyQuestions"]
    };

    const prompt = `
Original Headline: ${rawHeadline}
Original Content: ${rawContent}

Original Questions & Options structure:
${JSON.stringify(inputQuestions, null, 2)}
`;

    return await runWithAIFallback(async (ai, modelName) => {
        const result = await ai.models.generateContent({
            model: modelName,
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            config: {
                systemInstruction: `You are an expert bilingual editor translating content between Telugu and English.
Your task:
1. Identify the input language (could be Telugu, English, or mixed).
2. Translate the Headline and Content (description) into both Telugu and English.
3. For each question in the list, translate the "questionText" into both Telugu and English.
4. For each option within a question, translate the "text" into both Telugu and English.
5. IMPORTANT: Keep the original "id" and "nextQuestionId" values for all questions and options exactly as given. Do not generate new IDs, do not change them, and do not drop them.
Output JSON only.`,
                temperature: 0.3,
                maxOutputTokens: 4096,
                responseMimeType: "application/json",
                responseSchema: schema
            }
        } as any);

        const rawText = result.text || result.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        console.log(`[SURVEY_AI_RES] Output:`, rawText.substring(0, 500));
        const aiRes = parseAIJson(rawText);

        if (!aiRes.headline || !aiRes.content || !aiRes.surveyQuestions) {
            throw new Error("AI response missing mandatory survey fields.");
        }

        // Map back to guarantee nextQuestionId and structure are preserved exactly
        const mappedQuestions = aiRes.surveyQuestions.map((q: any) => {
            const originalQ = inputQuestions.find((oQ: any) => oQ.id === q.id) || {};
            return {
                id: q.id,
                questionText: q.questionText,
                options: (q.options || []).map((o: any) => {
                    const originalO = (originalQ.options || []).find((oO: any) => oO.id === o.id) || {};
                    return {
                        id: o.id,
                        text: o.text,
                        nextQuestionId: originalO.nextQuestionId || o.nextQuestionId || null
                    };
                })
            };
        });

        return {
            headline: aiRes.headline,
            content: aiRes.content,
            surveyQuestions: mappedQuestions
        };
    });
}

/**
 * Helper: Perform AI enhancement on news content
 */
/**
 * Helper: Fast string similarity check (Jaccard similarity on Telugu word tokens)
 */
export function calculateTextSimilarity(text1: string, text2: string): number {
    if (!text1 || !text2) return 0;
    // Supports all 13 Pan-India scripts: Telugu, Devanagari (hi/mr), Bengali/Assamese, Gurmukhi (pa), Gujarati, Odia, Tamil, Kannada, Malayalam, Urdu/Arabic, and ASCII
    const tokenRegex = /[^\u0600-\u06FF\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F0-9a-zA-Z]/g;
    const tokens1 = new Set(text1.toLowerCase().replace(tokenRegex, ' ').split(/\s+/).filter(w => w.length > 2));
    const tokens2 = new Set(text2.toLowerCase().replace(tokenRegex, ' ').split(/\s+/).filter(w => w.length > 2));
    if (tokens1.size === 0 || tokens2.size === 0) return 0;

    let intersectionCount = 0;
    for (const t of tokens1) {
        if (tokens2.has(t)) intersectionCount++;
    }
    const unionSize = new Set([...tokens1, ...tokens2]).size;
    return unionSize > 0 ? (intersectionCount / unionSize) : 0;
}

/**
 * Helper: Fetch approved news in the same mandal/district from the last 6 hours (cost-effective query)
 */
export async function fetchRecentMandalNews(
    postData: any,
    currentPostId?: string,
    collectionName: NewsCollectionName = 'news'
): Promise<Array<{ id: string; headline: string; content: string; location: string }>> {
    const targetDistrict = (postData?.district || "").trim();
    const targetLocation = (postData?.location || postData?.mandal || "").trim();

    // Critical Safeguard: If no mandal/location is specified, do NOT fetch random district news as "same mandal"!
    if (!targetLocation || targetLocation.length < 2) {
        return [];
    }

    const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);

    try {
        let queryRef: admin.firestore.Query = db.collection(collectionName)
            .where('approved', '==', true)
            .where('timestamp', '>=', sixHoursAgo);

        if (targetDistrict && targetDistrict !== "State" && targetDistrict !== "General") {
            queryRef = queryRef.where('district', '==', targetDistrict);
        }

        const snapshot = await queryRef.orderBy('timestamp', 'desc').limit(25).get();
        if (snapshot.empty) return [];

        const recentList: Array<{ id: string; headline: string; content: string; location: string }> = [];
        const normTargetLoc = targetLocation.toLowerCase().replace(/\s+/g, '');
        const lang = resolvePipelineLanguage(collectionName, postData);

        for (const doc of snapshot.docs) {
            if (currentPostId && doc.id === currentPostId) continue;
            const d = doc.data();
            const docLoc = (d.location || d.mandal || "").trim().toLowerCase().replace(/\s+/g, '');
            
            // Strictly match same mandal
            const isMandalMatch = docLoc === normTargetLoc || 
                (normTargetLoc.length > 2 && docLoc.length > 2 && (docLoc.includes(normTargetLoc) || normTargetLoc.includes(docLoc)));

            if (isMandalMatch) {
                const hl = getLocalizedField(d.headline, lang) || d.title || "";
                const ct = getLocalizedField(d.content, lang) || d.summary || "";
                if (hl || ct) {
                    recentList.push({
                        id: doc.id,
                        headline: hl,
                        content: ct,
                        location: d.location || d.mandal || targetLocation
                    });
                }
            }
        }

        return recentList.slice(0, 5); // At most 5 most recent stories for concise AI context
    } catch (e: any) {
        console.warn(`[DUPLICATE_FETCH_WARN] Could not fetch recent mandal news:`, e.message);
        return [];
    }
}

/**
 * Helper: Checks if a rejectionReason string is actually an approval/acceptance remark produced by AI
 * (e.g. "ప్రచురణకు ఆమోదించబడింది", "ఆమోదం", "approved", "null", "none")
 */
export function isApprovalRemark(reason?: string | null): boolean {
    if (!reason) return false;
    const r = reason.trim().toLowerCase();
    if (!r) return false;

    // Explicit negative check first - real rejections MUST NOT be treated as approval!
    if (r.includes("ఆమోదించబడలేదు") || 
        r.includes("ఆమోదం కాదు") || 
        r.includes("తిరస్కరించ") || 
        r.includes("not approved") || 
        r.includes("disapproved") ||
        r.includes("unapproved")) {
        return false;
    }

    const approvalPatterns = [
        "ఆమోదించబడింది",
        "ఆమోదించబడినది",
        "ఆమోదం",
        "ఆమోదయోగ్యం",
        "ప్రచురణకు ఆమోద",
        "ప్రచురణకు సిద్ధం",
        "ప్రచురణకు యోగ్యం",
        "ప్రచురణార్హం",
        "ప్రచురణకు అర్హ",
        "స్వీకరించబడింది",
        "అర్హమైనది",
        "యోగ్యమైనది",
        "సరియైనది",
        "approved",
        "acceptable",
        "eligible",
        "passed",
        "published",
        "no rejection",
        "null",
        "none",
        "n/a",
        "false"
    ];

    return approvalPatterns.some(pattern => r.includes(pattern));
}

/**
 * Helper: Normalize a single AI-generated story object
 */
function normalizeSingleStory(aiRes: any, actualPostData: any): any {
    let finalContent = aiRes.content || aiRes.contentTe || aiRes.content_te ||
        aiRes.telugu?.content || aiRes.telugu?.contentTe || aiRes.telugu?.summary ||
        aiRes.telugu_version?.content || aiRes.telugu_version?.summary ||
        aiRes.summaryTe || aiRes.summarized_telugu_content || aiRes.summary ||
        aiRes.description || aiRes.summarizedTeluguContent || "";
    finalContent = sanitizeTeluguText(finalContent).replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();

    let finalHeadline = aiRes.headline || aiRes.headlineTe || aiRes.headline_te ||
        aiRes.telugu?.headline || aiRes.telugu?.headlineTe ||
        aiRes.telugu_version?.headline || aiRes.telugu_version?.title ||
        aiRes.title || aiRes.generated_telugu_headline || aiRes.generatedTeluguHeadline || "";
    finalHeadline = cleanTeluguHeadline(finalHeadline);

    const finalHeadlineEn = aiRes.headlineEn || aiRes.headline_en ||
        aiRes.english?.headline || aiRes.english?.headlineEn ||
        aiRes.english_version?.headline || aiRes.english_version?.title ||
        aiRes.titleEn || aiRes.englishHeadline || "";

    let finalNotificationTitle = aiRes.notificationTitle || aiRes.notification_title || aiRes.curiosityHeadline || "";
    if (finalNotificationTitle.toLowerCase() === "null" ||
        finalNotificationTitle.toLowerCase() === "none" ||
        finalNotificationTitle.toLowerCase() === "n/a" ||
        finalNotificationTitle.toLowerCase() === "false") {
        finalNotificationTitle = "";
    } else {
        finalNotificationTitle = cleanTeluguHeadline(finalNotificationTitle);
    }

    let isDuplicate = aiRes.isDuplicate === true;
    const dupPostId = (aiRes.duplicateOfPostId || "").trim();
    let rejectionReason = (aiRes.rejectionReason || "").trim();

    // Critical Safeguard 0: If AI provided an approval remark (e.g. "ప్రచురణకు ఆమోదించబడింది", "approved"), clear it!
    if (isApprovalRemark(rejectionReason)) {
        console.log(`[AI_RECONCILE] Detected approval remark or null/none in rejectionReason ("${rejectionReason}"). Clearing to empty string.`);
        rejectionReason = "";
    }

    // Critical Safeguard 1: If AI flagged isDuplicate=true but did not provide a valid duplicateOfPostId,
    // it is a hallucination. Override isDuplicate to false!
    if (isDuplicate && (!dupPostId || dupPostId.toLowerCase() === "null" || dupPostId.toLowerCase() === "none")) {
        console.warn(`[AI_DUP_FALSE_POSITIVE] AI flagged isDuplicate=true without valid duplicateOfPostId for "${finalHeadline}". Overriding isDuplicate to false.`);
        isDuplicate = false;
        if (rejectionReason.includes("డూప్లికేట్") || rejectionReason.toLowerCase().includes("duplicate")) {
            rejectionReason = "";
        }
    }

    // Safeguard 2: If AI marked isDuplicate = false, clear any contradictory duplicate rejectionReason
    if (!isDuplicate && (rejectionReason.includes("డూప్లికేట్") || rejectionReason.toLowerCase().includes("duplicate"))) {
        console.log(`[AI_RECONCILE] Clearing contradictory duplicate rejectionReason because isDuplicate is false.`);
        rejectionReason = "";
    }

    if (isDuplicate && (!rejectionReason || rejectionReason.toLowerCase() === "null" || rejectionReason.toLowerCase() === "none")) {
        rejectionReason = "ఈ మండలంలో గత 6 గంటల్లో ఇప్పటికే ప్రచురించబడిన వార్త (డూప్లికేట్).";
    }

    if (rejectionReason.toLowerCase() === "null" ||
        rejectionReason.toLowerCase() === "none" ||
        rejectionReason.toLowerCase() === "n/a" ||
        rejectionReason.toLowerCase() === "false") {
        rejectionReason = "";
    }

    const isRejected = (rejectionReason && rejectionReason.length > 0) || isDuplicate;

    if (!isRejected && (!finalContent || !finalHeadline)) {
         console.warn("[AI_FIELD_WARNING] AI story item missing Telugu fields:", JSON.stringify(aiRes).substring(0, 300));
    }

    const finalContentEn = aiRes.contentEn || aiRes.content_en ||
        aiRes.english?.content || aiRes.english?.contentEn || aiRes.english?.summary ||
        aiRes.english_version?.content || aiRes.english_version?.summary ||
        aiRes.summaryEn || aiRes.summarized_english_content || aiRes.englishContent || "";

    let finalFullStoryTe = aiRes.fullStoryTe || aiRes.full_story_te || aiRes.fullStory || aiRes.full_story ||
        aiRes.telugu?.fullStory || aiRes.telugu_version?.fullStory || "";
    if (finalFullStoryTe && typeof finalFullStoryTe === 'string' && finalFullStoryTe.trim().length > 0) {
        const rawStory = sanitizeTeluguText(finalFullStoryTe).trim();
        const storyWords = rawStory.split(/\s+/).filter(Boolean).length;
        if (storyWords >= 60 && rawStory !== finalContent && rawStory.length > finalContent.length + 30) {
            finalFullStoryTe = formatIntoParagraphs(rawStory);
        } else {
            finalFullStoryTe = "";
        }
    } else {
        finalFullStoryTe = "";
    }

    let finalFullStoryEn = aiRes.fullStoryEn || aiRes.full_story_en ||
        aiRes.english?.fullStory || aiRes.english_version?.fullStory || "";
    if (finalFullStoryEn && typeof finalFullStoryEn === 'string' && finalFullStoryEn.trim().length > 0) {
        const rawStoryEn = finalFullStoryEn.trim();
        const storyWordsEn = rawStoryEn.split(/\s+/).filter(Boolean).length;
        if (storyWordsEn >= 60 && rawStoryEn !== finalContentEn && rawStoryEn.length > finalContentEn.length + 30) {
            finalFullStoryEn = formatIntoParagraphs(rawStoryEn);
        } else {
            finalFullStoryEn = "";
        }
    } else {
        finalFullStoryEn = "";
    }

    const normalizedEntities = {
        people: Array.isArray(aiRes.entities?.people) ? aiRes.entities.people : [],
        organizations: Array.isArray(aiRes.entities?.organizations) ? aiRes.entities.organizations : [],
        locations: Array.isArray(aiRes.entities?.locations) ? aiRes.entities.locations : []
    };

    const aiCategoryDetected = aiRes.refinedCategory || actualPostData?.category || "OTHER";
    const canonicalCategory = normalizeCategory(aiCategoryDetected);
    const isReporterPost = actualPostData?.isReporter === true || actualPostData?.processingType === "REPORTER_SUBMISSION";
    const isGlobal = actualPostData?.isGlobal === true;

    let primaryCategory: string;
    let finalCategories: string[];

    if (isReporterPost && !isGlobal) {
        primaryCategory = "జిల్లా వార్త";
        finalCategories = ["జిల్లా వార్త"];
        if (actualPostData?.district) finalCategories.push(actualPostData.district);
    } else {
        primaryCategory = canonicalCategory;
        finalCategories = Array.from(new Set([
            primaryCategory,
            canonicalCategory,
            ...normalizeCategories(actualPostData?.categories || []),
            ...(actualPostData?.district ? [actualPostData.district] : [])
        ])).filter(c => !!c && c !== "OTHER");
    }

    const isPersonalPraise = aiRes.qualitySignals?.isPersonalPraise === true;

    // 🏛️ MANDATORY BREAKING NEWS: Top Telugu State Leaders (AP & TS CMs and Opposition Leaders)
    // Direct statements or quotes from: Chandrababu Naidu, Revanth Reddy, YS Jagan Mohan Reddy, KCR, Pawan Kalyan, Nara Lokesh, KTR
    const leaderCheckText = `${finalHeadline} ${finalContent} ${finalFullStoryTe}`;
    const authorName = actualPostData?.socialAuthorName || actualPostData?.reporter?.name || actualPostData?.sourceName || "";
    const leaderMatch = detectTopTeluguLeader(finalHeadline, leaderCheckText, authorName);
    const isTopLeaderNews = leaderMatch.isTopLeaderNews;

    if (isTopLeaderNews) {
        console.log(`[TOP_LEADER_BREAKING] Detected statement/quote for ${leaderMatch.leaderName} in "${finalHeadline}". Elevating to BREAKING!`);
    }

    let qualityScore = 5.0;
    if (typeof aiRes.qualityScore === "number" && !isNaN(aiRes.qualityScore)) {
        qualityScore = Math.max(0, Math.min(10, Math.round(aiRes.qualityScore * 10) / 10));
    } else if (aiRes.qualitySignals?.publicInterestScore !== undefined) {
        const pub = Number(aiRes.qualitySignals.publicInterestScore) || 0.5;
        const inv = Number(aiRes.qualitySignals.investigativeScore) || 0.0;
        qualityScore = Math.max(0, Math.min(10, Math.round((pub * 6 + inv * 2 + 2) * 10) / 10));
    }
    if (isTopLeaderNews) {
        qualityScore = Math.max(qualityScore, 9.0);
    }

    const finalTone = isTopLeaderNews ? "BREAKING" : (isPersonalPraise ? "SOFT" : (aiRes.tone || "NORMAL"));
    const finalIsBreaking = isTopLeaderNews || (!isPersonalPraise && aiRes.isBreaking === true);
    const finalNotificationWorthy = isTopLeaderNews || (!isPersonalPraise && (aiRes.notificationWorthy === true || qualityScore >= 7.5));
    const finalNotificationTitleValue = finalNotificationTitle || (isTopLeaderNews ? finalHeadline : "");

    return {
        headline: { telugu: finalHeadline || "", english: finalHeadlineEn || "" },
        content: { telugu: finalContent || "", english: finalContentEn || "" },
        fullStory: { telugu: finalFullStoryTe || "", english: finalFullStoryEn || "" },
        notificationTitle: finalNotificationTitleValue,
        location: aiRes.location || actualPostData?.location || "",
        category: primaryCategory,
        categories: finalCategories,
        tags: aiRes.tags || [],
        entities: normalizedEntities,
        matchedImageIndex: typeof aiRes.matchedImageIndex === 'number' ? aiRes.matchedImageIndex : 0,
        isSafeForYouTube: aiRes.isSafeForYouTube ?? true,
        rejectionReason: rejectionReason,
        isDuplicate: isDuplicate,
        duplicateOfPostId: aiRes.duplicateOfPostId || null,
        tone: finalTone,
        vocalContent: aiRes.vocalContent || finalContent || "",
        qualitySignals: aiRes.qualitySignals || { biasScore: 0.5, publicInterestScore: 0.5, investigativeScore: 0, isPersonalPraise: false },
        qualityScore: qualityScore,
        storyFingerprint: aiRes.storyFingerprint || `gen_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        isBreaking: finalIsBreaking,
        notificationWorthy: finalNotificationWorthy,
        isGlobal: isTopLeaderNews || isGlobal,
        isGraphicOrBloody: aiRes.isGraphicOrBloody === true,
        isSensitiveVictimOrMinor: aiRes.isSensitiveVictimOrMinor === true,
        aiProcessed: true,
        aiProcessedAt: admin.firestore.FieldValue.serverTimestamp(),
        lastUpdated: admin.firestore.FieldValue.serverTimestamp()
    };
}

/**
 * 🎙️ Helper: Extracts and comprehends Telugu speech from submitted news video using Gemini Multimodal Audio.
 * - Extracts up to 120s of audio via FFmpeg (16kHz mono, ~250KB - 400KB MP3).
 * - Leaves zero background tasks, terminates cleanly with 15s timeout.
 * - If video has no speech or audio extraction fails, returns empty string gracefully.
 */
export async function extractVideoAudioSpeechContext(videoUrl: string, postId: string, language: string = 'te'): Promise<string> {
    if (!videoUrl || typeof videoUrl !== 'string' || videoUrl.length < 5) return "";
    const lowerUrl = videoUrl.toLowerCase();
    const isVideoFile = lowerUrl.includes('.mp4') || lowerUrl.includes('.mov') || lowerUrl.includes('.webm') || lowerUrl.includes('.mkv') || lowerUrl.includes('/videos%2f') || lowerUrl.includes('/video');
    if (!isVideoFile) return "";

    const tempDir = os.tmpdir();
    const safeId = postId.replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 32);
    const runSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const audioPath = path.join(tempDir, `speech_${safeId}_${runSuffix}.mp3`);
    const videoLocalPath = path.join(tempDir, `input_${safeId}_${runSuffix}.mp4`);

    try {
        console.log(`[VIDEO_SPEECH] Extracting speech from video for post ${safeId}...`);

        // Step 1: Ensure video file is accessible locally
        // Check if /tmp/input_${safeId}.mp4 already exists
        if (!fs.existsSync(videoLocalPath) || fs.statSync(videoLocalPath).size === 0) {
            const filePath = getStoragePathFromUrl(videoUrl);
            if (filePath) {
                // Download directly from Firebase Storage bucket without public internet egress
                try {
                    await admin.storage().bucket().file(filePath).download({ destination: videoLocalPath });
                } catch (bErr: any) {
                    console.warn(`[VIDEO_SPEECH] Storage bucket direct download failed: ${bErr.message}, falling back to fetch...`);
                }
            }
            if (!fs.existsSync(videoLocalPath) || fs.statSync(videoLocalPath).size === 0) {
                const videoRes = await fetch(videoUrl, { signal: AbortSignal.timeout(15000) });
                if (!videoRes.ok || !videoRes.body) {
                    console.warn(`[VIDEO_SPEECH] Fetch video failed: ${videoRes.status}`);
                    return "";
                }
                const { pipeline } = require('stream/promises');
                const { Readable } = require('stream');
                if (typeof (videoRes.body as any)[Symbol.asyncIterator] === 'function') {
                    await pipeline(videoRes.body, fs.createWriteStream(videoLocalPath));
                } else {
                    await pipeline(Readable.fromWeb(videoRes.body as any), fs.createWriteStream(videoLocalPath));
                }
            }
        }

        if (!fs.existsSync(videoLocalPath) || fs.statSync(videoLocalPath).size === 0) {
            return "";
        }

        // Step 2: Use FFmpeg to extract first 120s of audio as low-bitrate MP3 (16kHz mono, ~32kbps)
        const { execSync } = require('child_process');
        try {
            execSync(`"${ffmpegPath}" -y -i "${videoLocalPath}" -t 120 -vn -ac 1 -ar 16000 -b:a 32k "${audioPath}"`, {
                timeout: 10000,
                stdio: ['ignore', 'ignore', 'ignore']
            });
        } catch (ffErr: any) {
            console.warn(`[VIDEO_SPEECH] FFmpeg audio extract failed (video might have no audio track):`, ffErr.message);
            return "";
        }

        if (!fs.existsSync(audioPath) || fs.statSync(audioPath).size < 1000) {
            console.log(`[VIDEO_SPEECH] No valid audio track extracted or audio file too small.`);
            return "";
        }

        const audioBuffer = fs.readFileSync(audioPath);
        const base64Audio = audioBuffer.toString("base64");
        console.log(`[VIDEO_SPEECH] Audio extracted successfully (${audioBuffer.length} bytes). Sending to Gemini for speech comprehension...`);

        // Step 3: Call Gemini Multimodal Audio to comprehend spoken words in target language
        const teluguSpeechPrompt = `మీరు తెలుగు వార్తా పరిశోధకులు మరియు చీఫ్ ఎడిటర్. ఈ ఆడియో ఒక తెలుగు వార్తా వీడియో నుండి సేకరించబడింది.
ఈ ఆడియోను శ్రద్ధగా విని, మాట్లాడిన మాటలను పరిశీలించండి:
1. మాట్లాడిన వ్యక్తి ఎవరు? (నాయకుడు, అధికారి, బాధితుడు, రైతు, మహిళ, లేదా విలేకరి?)
2. వారు మాట్లాడిన అసలు ముఖ్యమైన మాటలు, తీవ్ర ఆరోపణలు, సవాళ్లు లేదా వెల్లడించిన సమస్యలు ఏమిటి?
3. ఇందులో ఏవైనా నిర్దిష్ట లెక్కలు, తేదీలు, పథకాల పేర్లు, నష్టపరిహారం లేదా గణాంకాలు ప్రస్తావించబడ్డాయా?
4. మాట్లాడిన వ్యక్తి ఏమైనా డిమాండ్లు లేదా హెచ్చరికలు చేశారా?

పై అంశాలన్నింటినీ 3-5 ముఖ్యమైన బులెట్ పాయింట్లలో సమగ్రంగా తెలుగులో అందించండి.
ఒకవేళ ఆడియోలో ఎలాంటి మాటలు లేకపోతే (కేవలం నేపథ్య శబ్దం/ట్రాఫిక్/మ్యూజిక్ ఉంటే లేదా అర్థం కాని శబ్దాలుంటే) కేవలం "NO_SPEECH" అని మాత్రమే సమాధానం ఇవ్వండి.`;
        const speechPrompt = language && language !== 'te'
            ? (buildLanguageSpeechPrompt(language as any) || teluguSpeechPrompt)
            : teluguSpeechPrompt;

        const speechResult = await runWithAIFallback(async (ai, modelName) => {
            const timeoutPromise = new Promise<null>((_, reject) =>
                setTimeout(() => reject(new Error("Audio AI timeout")), 15000)
            );

            const genPromise = ai.models.generateContent({
                model: modelName,
                contents: [
                    {
                        role: "user",
                        parts: [
                            { text: speechPrompt },
                            {
                                inlineData: {
                                    mimeType: "audio/mp3",
                                    data: base64Audio
                                }
                            }
                        ]
                    }
                ],
                config: {
                    temperature: 0.2,
                    maxOutputTokens: 1024
                }
            } as any);

            const res: any = await Promise.race([genPromise, timeoutPromise]);
            const text = res?.text || res?.candidates?.[0]?.content?.parts?.[0]?.text;
            return text ? text.trim() : "";
        });

        if (speechResult && !speechResult.includes("NO_SPEECH") && speechResult.length > 20) {
            console.log(`[VIDEO_SPEECH_SUCCESS] Spoken content extracted (${speechResult.length} chars)`);
            return speechResult;
        }

        return "";
    } catch (e: any) {
        console.warn(`[VIDEO_SPEECH_NOTICE] Video speech processing skipped/failed: ${e?.message || e}`);
        return "";
    } finally {
        // ALWAYS clean up temporary speech audio and downloaded video files
        try {
            if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
        } catch (_) {}
        try {
            if (fs.existsSync(videoLocalPath)) fs.unlinkSync(videoLocalPath);
        } catch (_) {}
    }
}

/**
 * Helper: Perform AI enhancement on news content (returns Array of 1 to 3 stories)
 */
export async function performAIProcessing(
    headline: string,
    content: string,
    actualPostData: any,
    recentStories: Array<{ id: string; headline: string; content: string; location: string }> = [],
    postId?: string
): Promise<any[]> {
    // 1. FAST PRE-CHECK: Text similarity against recent stories in the same mandal (0 Gemini Token cost)
    // Only trigger for near-identical copy-paste (>88% similarity) and NOT for routine welfare/ward-level events or video coverage
    const mTypes = (actualPostData?.mediaTypes || []).map((t: string) => String(t).toUpperCase());
    const isVideoPost = actualPostData?.mediaType?.toUpperCase() === 'VIDEO' || mTypes.includes('VIDEO');
    const rawMediaUrl = actualPostData?.mediaUrl || "";
    const rawMediaUrls = Array.isArray(actualPostData?.mediaUrls) ? actualPostData.mediaUrls : [];
    const videoUrl = (isVideoPost && (rawMediaUrl || rawMediaUrls.find((u: string) => typeof u === 'string' && (u.includes('.mp4') || u.includes('video'))))) || "";

    // 🎙️ Extract speech context from video if present
    let videoSpeechContext = "";
    if (isVideoPost && videoUrl && !videoUrl.includes('youtube.com') && !videoUrl.includes('youtu.be')) {
        try {
            const targetId = postId || actualPostData?.id || actualPostData?.postId || 'temp';
            videoSpeechContext = await extractVideoAudioSpeechContext(videoUrl, targetId);
        } catch (e: any) {
            console.warn(`[AI_SPEECH_SKIP] Failed to extract video speech context: ${e?.message || e}`);
        }
    }

    if (recentStories.length > 0 && !isVideoPost) {
        const isRoutineWelfareOrWard = (headline + " " + content).includes("పింఛన్") ||
            (headline + " " + content).includes("వార్డు") ||
            (headline + " " + content).includes("గ్రామం") ||
            (headline + " " + content).includes("కాలనీ") ||
            (headline + " " + content).includes("రేషన్") ||
            (headline + " " + content).includes("సంక్షేమ");

        if (!isRoutineWelfareOrWard) {
            for (const recent of recentStories) {
                const headlineSim = calculateTextSimilarity(headline, recent.headline);
                const contentSim = calculateTextSimilarity(content, recent.content);
                if (headlineSim >= 0.88 && contentSim >= 0.82) {
                    console.log(`[FAST_DUPLICATE_HIT] Near-exact text similarity hit with post ${recent.id} (headlineSim: ${headlineSim.toFixed(2)}, contentSim: ${contentSim.toFixed(2)})`);
                    return [{
                        headline: { telugu: headline, english: "" },
                        content: { telugu: content, english: "" },
                        fullStory: { telugu: "", english: "" },
                        notificationTitle: "",
                        location: actualPostData?.location || recent.location || "",
                        category: "జిల్లా వార్త",
                        categories: ["జిల్లా వార్త"],
                        tags: [],
                        entities: { people: [], organizations: [], locations: [] },
                        matchedImageIndex: 0,
                        isSafeForYouTube: true,
                        rejectionReason: "ఈ మండలంలో గత కొన్ని గంటల్లో ఈ వార్తాంశం ఇప్పటికే ప్రచురించబడింది.",
                        isDuplicate: true,
                        duplicateOfPostId: recent.id,
                        tone: "NORMAL",
                        vocalContent: content,
                        qualitySignals: { biasScore: 0.5, publicInterestScore: 0.5, investigativeScore: 0, isPersonalPraise: false },
                        storyFingerprint: `dup_${recent.id}`,
                        qualityScore: 5.0,
                        isBreaking: false,
                        notificationWorthy: false,
                        isGraphicOrBloody: false,
                        isSensitiveVictimOrMinor: false,
                        aiProcessed: true,
                        aiProcessedAt: admin.firestore.FieldValue.serverTimestamp(),
                        lastUpdated: admin.firestore.FieldValue.serverTimestamp()
                    }];
                }
            }
        }
    }

    const singleStorySchema = {
        type: Type.OBJECT,
        properties: {
            headline: { type: Type.STRING, description: "Punchy, impactful Telugu journalistic headline (5-10 words) preserving exact meaning without blandness; sharp questioning punch (ending with '?' where natural) for civic issues/neglect and heartfelt poignant punch for grief/pain stories; single flowing sentence without colons or quotes." },
            content: { type: Type.STRING, description: "Pure Telugu news summary (50-65 words), single paragraph." },
            fullStoryTe: { type: Type.STRING, description: "3-4 paragraph Telugu full story separated by \\n\\n when substantial info is available, otherwise empty string \"\"." },
            headlineEn: { type: Type.STRING, description: "English headline translated from Telugu headline (6-10 words)." },
            contentEn: { type: Type.STRING, description: "English summary translated from Telugu content (50-65 words)." },
            fullStoryEn: { type: Type.STRING, description: "3-4 paragraph English full story separated by \\n\\n matching fullStoryTe, or empty string \"\"." },
            location: { type: Type.STRING },
            storyFingerprint: { type: Type.STRING },
            refinedCategory: { type: Type.STRING },
            matchedImageIndex: { type: Type.INTEGER },
            isSafeForYouTube: { type: Type.BOOLEAN },
            rejectionReason: {
                type: Type.STRING,
                description: "CRITICAL: Must be empty string \"\" if story is approved and should be published. ONLY provide a polite Telugu editorial reason if the story violates safety/editorial policies or is a duplicate."
            },
            isDuplicate: { type: Type.BOOLEAN },
            duplicateOfPostId: { type: Type.STRING, nullable: true },
            tone: { type: Type.STRING },
            vocalContent: { type: Type.STRING },
            notificationTitle: { type: Type.STRING },
            isGraphicOrBloody: { type: Type.BOOLEAN },
            isSensitiveVictimOrMinor: { type: Type.BOOLEAN },
            tags: { type: Type.ARRAY, items: { type: Type.STRING } },
            isBreaking: { type: Type.BOOLEAN },
            notificationWorthy: { type: Type.BOOLEAN },
            qualityScore: { type: Type.NUMBER, description: "Strict journalistic quality score from 0.0 to 10.0 based on public impact and substance." },
            qualitySignals: {
                type: Type.OBJECT,
                properties: {
                    biasScore: { type: Type.NUMBER },
                    publicInterestScore: { type: Type.NUMBER },
                    investigativeScore: { type: Type.NUMBER },
                    isPersonalPraise: { type: Type.BOOLEAN }
                }
            },
            entities: {
                type: Type.OBJECT,
                properties: {
                    people: { type: Type.ARRAY, items: { type: Type.STRING } },
                    organizations: { type: Type.ARRAY, items: { type: Type.STRING } },
                    locations: { type: Type.ARRAY, items: { type: Type.STRING } }
                }
            }
        },
        required: ["headline", "content", "fullStoryTe", "fullStoryEn", "headlineEn", "contentEn", "location", "storyFingerprint", "refinedCategory", "isSafeForYouTube", "rejectionReason", "isDuplicate", "tags", "entities", "tone", "vocalContent", "isBreaking", "notificationWorthy"]
    };

    const schema = {
        type: Type.OBJECT,
        properties: {
            stories: {
                type: Type.ARRAY,
                items: singleStorySchema
            }
        },
        required: ["stories"]
    };

    const rawInputText = `${headline || ''} ${content || ''} ${videoSpeechContext || ''}`.trim();
    const sourceWords = rawInputText.split(/\s+/).filter(Boolean).length;
    const hasSubstantialSource = actualPostData?.isReporter ? sourceWords >= 30 : sourceWords >= 45;

    console.log(`[AI_START] Processing: ${headline.substring(0, 30)}... (Type: ${actualPostData?.isReporter ? 'Reporter' : 'Citizen'}, Source words: ${sourceWords})`);

    const recentStoriesPrompt = recentStories.length > 0
        ? `\nRECENT APPROVED NEWS IN THIS SAME MANDAL (PAST 6 HOURS):\n` +
          recentStories.map((s, idx) => `[Prior ${idx + 1}] ID: ${s.id} | Location: ${s.location} | Headline: ${s.headline} | Content: ${s.content.substring(0, 150)}`).join('\n') +
          `\n\nDUPLICATE DETECTION RULES:\n` +
          `- Different topics or different events in the same mandal are NEVER duplicates (isDuplicate = false).\n` +
          `- Routine welfare/ward events (pensions, ration, medical camps, pattas) in DIFFERENT wards or villages are NOT duplicates.\n` +
          `- VIDEO COVERAGE EXEMPTION: If the incoming post is a VIDEO report, it is NEVER a duplicate of an earlier text/photo story (isDuplicate = false, duplicateOfPostId = null).\n` +
          `- Mark isDuplicate = true ONLY if it reports the EXACT SAME real-world incident already covered in [Prior] above with the same media format. In that case set duplicateOfPostId to the matching Prior ID and rejectionReason = "ఈ మండలంలో గత కొన్ని గంటల్లో ఈ వార్తాంశం ఇప్పటికే ప్రచురించబడింది.".\n` +
          `- Otherwise set isDuplicate = false, duplicateOfPostId = null, and leave rejectionReason = "".\n`
        : `\nDUPLICATE DETECTION: No recent stories in this mandal (past 6h). Set isDuplicate = false, duplicateOfPostId = null.\n`;

    const isReporterSubmission = actualPostData?.isReporter === true || actualPostData?.processingType === 'REPORTER_SUBMISSION';

    const metadataPrompt = `
SUBMISSION METADATA:
- type: ${isReporterSubmission ? 'REPORTER_SUBMISSION' : 'CITIZEN_SUBMISSION'}
- district: ${actualPostData?.district || 'Unknown'}
- location: ${actualPostData?.location || 'Unknown'}${actualPostData?.socialPlatform ? `
- socialPlatform: ${actualPostData.socialPlatform}` : ''}${actualPostData?.socialAuthorName ? `
- Post Author (mandatory attribution): ${actualPostData.socialAuthorName} — attribute all claims/opinions to this author; never state them as Alfa News verdicts.` : ''}${isReporterSubmission ? `

${REPORTER_PUNCH_HEADLINE_RULE}` : ''}${videoSpeechContext ? `

[వీడియోలో మాట్లాడిన అసలు మాటలు / Spoken Speech in Video]:
${videoSpeechContext}

వీడియో వార్త సూచన:
- వీడియోలో మాట్లాడిన వ్యక్తి పేరు, అసలు వ్యాఖ్యలు, అంకెలు, ప్రజా సమస్యలను కథనంలో చేర్చి వారికే ఆపాదించండి.
- కేవలం వార్తా విలువ లేని భజన/పీఆర్ రీల్ అయితే మాత్రమే తిరస్కరించండి.` : ''}

${recentStoriesPrompt}

REJECTION REASON RULE:
- If approved for publication: rejectionReason MUST be "" (empty string — never write approval remarks here).
- Only if rejected (policy/safety violation or confirmed duplicate): write a polite Telugu editorial reason as a human News Desk editor. Never mention AI, bots, or automation.
${hasSubstantialSource ? `
FULL STORY RULE:
- Write 'fullStoryTe' and matching 'fullStoryEn' across 2-4 crisp paragraphs separated by \\n\\n, proportionate to the real facts available (1. core news & citizen impact, 2. key details/numbers/quotes, 3-4. civic context/next steps).
- Never pad or repeat the same fact just to stretch length. Preserve every provided name, place, and number; never invent unverified facts, quotes, or fake opposition statements.
` : `
FULL STORY RULE:
- Source is very brief (${sourceWords} words). Do NOT invent details: set fullStoryTe = "" and fullStoryEn = "". Write only the 50-65 word Telugu 'content' and 'headline'.
`}

MULTI-STORY RULE:
- Split into 2-3 separate objects in 'stories' ONLY if the input genuinely covers multiple distinct events/topics (assigning each its matching 'matchedImageIndex'). Otherwise return 1 story.

NOTIFICATION & PRIORITY RULES:
- isBreaking = true (with tone: "BREAKING", notificationWorthy: true) STRICTLY ONLY for:
  1. Major disasters, multi-casualty accidents, severe weather red alerts, major public-safety emergencies.
  2. Major state/central government policy, budget, cabinet, High Court/Supreme Court, exam, or holiday announcements affecting lakhs of citizens.
  3. Direct major announcements or policy decisions from the 7 top AP/TS leaders (Chandrababu Naidu, Revanth Reddy, Y.S. Jagan Mohan Reddy, KCR, Pawan Kalyan, Nara Lokesh, KTR) where the leader is the main subject of the headline.
  (STRICTLY keep isBreaking = false for routine political speeches/accusations, casual leader mentions, minor single-vehicle accidents, petty local disputes, or routine meetings!)
- notificationWorthy = true for important public-interest, welfare, utility, exam, job, cinema, sports, or notable regional stories; false for routine photo-ops, felicitations, or trivial ward complaints.
- notificationTitle: Crisp 6-10 word Way2News-style Telugu headline (NO emojis, NO "Breaking:" prefix; optionally use ":" or ".." to separate topic from punchline) if isBreaking or notificationWorthy; else "".
- qualityScore (0.0-10.0): 9-10 for true breaking emergencies/major policy/major leader announcements; 6-8 for solid civic/regional/general news; 1-4 for low-substance routine filler.
- tone: BREAKING | URGENT | IMPORTANT | NORMAL | SOFT.
`;

    // 🆓 Metadata, categorization, safety scan & full news story: FREE TIER KEYS with active non-deprecated fallbacks
    const metadataModels = [
        "gemini-3.5-flash-lite",    // 1. Primary Free Tier - Maximum Quota (High RPD, 30 RPM)
        "gemini-3.1-flash-lite",    // 2. High-throughput stable lite fallback
        "gemini-flash-lite-latest", // 3. Direct latest flash-lite alias
        "gemini-3.8-flash",         // 4. Quality fallback
        "gemini-3.6-flash"          // 5. Secondary fallback
    ];

    return await runWithAIFallback(async (ai, modelName) => {
        const result = await ai.models.generateContent({
            model: modelName,
            contents: [{ role: "user", parts: [{ text: `${metadataPrompt}\n\nHeadline: ${headline}\nContent: ${content}` }] }],
            config: {
                systemInstruction: getCategorySystemInstruction(),
                temperature: 0.35,
                maxOutputTokens: 4096,
                responseMimeType: "application/json",
                responseSchema: schema
            }
        } as any);

        const rawText = result.text || result.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        console.log(`[AI_RES] ${actualPostData.id || 'new'}:`, rawText.substring(0, 500));
        const aiRes = parseAIJson(rawText);

        let rawStories: any[] = [];
        if (Array.isArray(aiRes.stories) && aiRes.stories.length > 0) {
            rawStories = aiRes.stories;
        } else if (aiRes.headline || aiRes.content) {
            rawStories = [aiRes];
        } else if (Array.isArray(aiRes) && aiRes.length > 0) {
            rawStories = aiRes;
        }

        if (rawStories.length === 0) {
            throw new Error("AI response did not contain any valid stories.");
        }

        const normalizedStories = rawStories.slice(0, 3).map((item, idx) => {
            const normalized = normalizeSingleStory(item, actualPostData);
            if (typeof item.matchedImageIndex === 'number') {
                normalized.matchedImageIndex = item.matchedImageIndex;
            } else {
                normalized.matchedImageIndex = idx;
            }
            return normalized;
        });

        // 🌟 Strict Token Optimization: Use PAID KEY (Gemini 3.8 Flash) ONLY for Heading & Voiceover Script
        for (const story of normalizedStories) {
            const isRejected = (story.rejectionReason && story.rejectionReason.length > 0) || story.isDuplicate;
            if (!isRejected && story.content?.telugu && story.headline?.telugu) {
                const authorName = story.reporter?.name || actualPostData?.socialAuthorName || actualPostData?.reporter?.name;
                const richContext = story.fullStory?.telugu || actualPostData?.content?.telugu || actualPostData?.content || content || "";

                // Run Heading Refinement and Voiceover Script Refinement in parallel to cut processing latency
                const [refined, paidVocal] = await Promise.all([
                    // 1. Heading Refinement: Uses PAID_GEMINI_API_KEY with Gemini 3.8 Flash (5-10 words punch-style headline)
                    refineHeadlineWithPaidAI(
                        story.content.telugu,
                        story.headline.telugu,
                        story.headline.english,
                        authorName,
                        richContext,
                        {
                            isReporter: isReporterSubmission,
                            originalHeadline: headline
                        }
                    ).catch((e: any) => {
                        console.warn(`[PAID_HEADLINE_WARN] Failed to refine headline for story: ${e?.message || e}`);
                        return null;
                    }),
                    // 2. Voiceover Script Refinement: Uses PAID_GEMINI_API_KEY with Gemini 3.8 Flash (ONLY the 60-90 words spoken anchor text)
                    refineVocalScriptWithPaidAI(
                        story.headline.telugu,
                        story.content.telugu,
                        story.vocalContent
                    ).catch((e: any) => {
                        console.warn(`[PAID_VOCAL_WARN] Failed to refine vocal script: ${e?.message || e}`);
                        return null;
                    })
                ]);

                if (refined && refined.headline) {
                    story.headline.telugu = refined.headline;
                    if (refined.headlineEn) {
                        story.headline.english = refined.headlineEn;
                    }
                }
                if (paidVocal) {
                    story.vocalContent = paidVocal;
                }
            }
        }

        return normalizedStories;
    }, metadataModels, false); // preferPaidKey: false (Strictly FREE keys for ~250-word description/article)
}

/**
 * 6. Main News Processing (OnCall)
 */
export const processNewsPost = onCall(async (request) => {
    const { postId, headline: rawHeadline, content: rawContent, postData } = request.data;
    try {
        let headline = rawHeadline || postData?.headline?.telugu || "";
        let content = rawContent || postData?.content?.telugu || "";

        if (postId && (!headline || !content)) {
            const doc = await db.collection('news').doc(postId).get();
            if (doc.exists) {
                const d = doc.data();
                headline = headline || d?.headline?.telugu || "";
                content = content || d?.content?.telugu || "";
            }
        }

        if (!content) throw new HttpsError('invalid-argument', 'వార్త వివరణ (Content) తప్పనిసరి.');
        if (!headline) headline = content.substring(0, 60).split('\n')[0] + "...";

        const mediaUrl = postData?.mediaUrl || "";
        const mediaUrls = postData?.mediaUrls || (mediaUrl ? [mediaUrl] : []);

        const isCitizen = postData?.isCitizen === true || (!postData?.isReporter && postData?.processingType !== "REPORTER_SUBMISSION");
        const reporterId = request.auth?.uid || (typeof postData?.reporter === 'string' ? postData.reporter : postData?.reporter?.id);
        const finalReporter = isCitizen
            ? { id: reporterId || "", name: "సిటిజెన్ పోస్ట్" }
            : (postData?.reporter || { id: reporterId || "", name: "" });

        const finalData = {
            ...postData,
            headline: { telugu: headline, english: postData?.headline?.english || "" },
            content: { telugu: content, english: postData?.content?.telugu || "" },
            mediaUrl: mediaUrl,
            mediaUrls: mediaUrls,
            reporter: finalReporter,
            isCitizen: isCitizen,
            isReporter: !isCitizen && (postData?.isReporter === true),
            aiProcessed: false,
            approved: false,
            status: "PENDING",
            timestamp: postData?.timestamp || admin.firestore.FieldValue.serverTimestamp(),
            lastUpdated: admin.firestore.FieldValue.serverTimestamp()
        };

        if (reporterId && !reporterId.startsWith('BOT_') && !reporterId.startsWith('SYSTEM_')) {
            await db.collection('users').doc(reporterId).set({
                lastPostTimestamp: admin.firestore.FieldValue.serverTimestamp(),
                warningLevel: 0,
                inProbation: false,
                lastWarningDate: admin.firestore.FieldValue.delete()
            }, { merge: true });
        }

        if (postId) {
            const postRef = db.collection('news').doc(postId);
            const existingSnap = await postRef.get();
            if (!existingSnap.exists) {
                throw new HttpsError('not-found', 'వార్త లభించలేదు.');
            }
            const existingData = existingSnap.data() || {};
            const wasApproved = existingData.approved === true || (existingData.status || '').toUpperCase() === 'PUBLISHED';

            if (wasApproved) {
                const updatePayload: any = {
                    ...postData,
                    headline: {
                        telugu: headline,
                        english: postData?.headline?.english || existingData.headline?.english || ""
                    },
                    content: {
                        telugu: content,
                        english: postData?.content?.english || existingData.content?.english || ""
                    },
                    fullStory: postData?.fullStory || existingData.fullStory || {
                        telugu: (postData?.fullStory?.telugu !== undefined ? postData.fullStory.telugu : existingData.fullStory?.telugu) || "",
                        english: (postData?.fullStory?.english !== undefined ? postData.fullStory.english : existingData.fullStory?.english) || ""
                    },
                    mediaUrl: mediaUrl || existingData.mediaUrl || "",
                    mediaUrls: mediaUrls.length > 0 ? mediaUrls : (existingData.mediaUrls || (existingData.mediaUrl ? [existingData.mediaUrl] : [])),
                    mediaType: postData?.mediaType || existingData.mediaType || "IMAGE",
                    mediaTypes: postData?.mediaTypes || existingData.mediaTypes || ["IMAGE"],
                    youtubeUrl: postData?.youtubeUrl !== undefined ? postData.youtubeUrl : (existingData.youtubeUrl || null),
                    location: postData?.location || existingData.location || "",
                    district: postData?.district || existingData.district || "State",
                    state: postData?.state || existingData.state || "TS",
                    category: postData?.category || existingData.category || "General News",
                    categories: postData?.categories || existingData.categories || [],
                    isGlobal: postData?.isGlobal !== undefined ? postData.isGlobal : (existingData.isGlobal || false),
                    approved: true,
                    status: "PUBLISHED",
                    aiProcessed: true,
                    videoProcessed: existingData.videoProcessed ?? true,
                    timestamp: existingData.timestamp || admin.firestore.FieldValue.serverTimestamp(),
                    lastUpdated: admin.firestore.FieldValue.serverTimestamp()
                };

                if (existingData.likes !== undefined) updatePayload.likes = existingData.likes;
                if (existingData.comments !== undefined) updatePayload.comments = existingData.comments;
                if (existingData.shares !== undefined) updatePayload.shares = existingData.shares;
                if (existingData.views !== undefined) updatePayload.views = existingData.views;
                if (existingData.longViews !== undefined) updatePayload.longViews = existingData.longViews;
                if (existingData.reporter) updatePayload.reporter = existingData.reporter;
                if (existingData.originalReporterId) updatePayload.originalReporterId = existingData.originalReporterId;
                if (existingData.type) updatePayload.type = existingData.type;

                await postRef.update(updatePayload);
                clearFeedInstanceCache();
                console.log(`[NEWS_POST_EDIT_PUBLISHED] Post ${postId} updated directly without unpublishing.`);
                return { success: true, postId: postId, message: "వార్త విజయవంతంగా నవీకరించబడింది." };
            } else {
                const updatePayload: any = {
                    ...finalData,
                    forceReprocess: true,
                    rejectionReason: admin.firestore.FieldValue.delete(),
                    error: admin.firestore.FieldValue.delete(),
                    timestamp: existingData.timestamp || admin.firestore.FieldValue.serverTimestamp()
                };
                await postRef.update(updatePayload);
                await enqueueNewsProcessing(postId, "REPROCESS", "NEWS_EDIT_PENDING", true);
                console.log(`[NEWS_POST_EDIT_PENDING] Post ${postId} updated and queued for re-processing.`);
                return { success: true, postId: postId, message: "వార్త అప్‌డేట్ అవుతోంది..." };
            }
        } else {
            const newDocRef = await db.collection('news').add(finalData);
            return { success: true, postId: newDocRef.id, message: "వార్త పంపబడింది. త్వరలో ప్రచురించబడుతుంది." };
        }
    } catch (e: any) { throw new HttpsError('internal', e.message); }
});

/**
 * 6.2 Background News Processing (Triggered on Create/Update)
 */
/**
 * Helper: Calculate points based on media type and AI quality signals
 */
function calculateIncentivePoints(hasVideo: boolean, qs?: any): number {
    let points = hasVideo ? 20 : 10;
    if (!qs) return points;

    // investigativeScore: High value investigative news (+30)
    if (qs.investigativeScore > 0.8) points += 30;
    // publicInterestScore: Public interest/Local problems (+15)
    else if (qs.publicInterestScore > 0.7) points += 15;

    // isPersonalPraise / biasScore: Reduced points for flattery or high bias
    if (qs.isPersonalPraise === true || qs.biasScore > 0.75) {
        points -= 8;
    }

    return Math.max(points, 2); // Minimum 2 points
}

/**
 * Helper: Execute post-approval side effects (reporter count, breaking push, district social auto-post)
 * used by both pre-approved creations (e.g., VPS scraper) and the consolidated onNewsPostUpdated trigger.
 */
export interface NewsPostUpdateDeps {
    handleViewMilestones?: (postId: string, before: any, after: any) => Promise<boolean>;
    recordApproved?: (postId: string, after: any) => Promise<{ counted: boolean; reporterId?: string }>;
    dispatchNotification?: (postId: string, after: any, before?: any) => Promise<any>;
    dispatchSocial?: (postId: string, after: any, before?: any) => Promise<any>;
}

export async function processNewsPostUpdateTransition(
    postId: string,
    before: any,
    after: any,
    deps: NewsPostUpdateDeps = {}
): Promise<{ skipped: boolean; reason?: string; milestoneAwarded: boolean; approvalDispatched: boolean }> {
    if (!after) {
        return { skipped: true, reason: "missing_after", milestoneAwarded: false, approvalDispatched: false };
    }

    // Defense-in-depth guard: ignore archived / cleanup-touched docs immediately
    const statusLower = String(after.status || "").toLowerCase();
    if (statusLower === "archived" || after.lastCleanupAt) {
        return { skipped: true, reason: "archived_or_cleanup", milestoneAwarded: false, approvalDispatched: false };
    }

    const handleViews = deps.handleViewMilestones || handleNewsViewCountUpdated;
    const recordApproved = deps.recordApproved || recordApprovedNewsForReporter;
    const dispatchNotif = deps.dispatchNotification || dispatchBreakingNotification;
    const dispatchSocial = deps.dispatchSocial || dispatchSocialAutoPost;

    let milestoneAwarded = false;
    let approvalDispatched = false;

    // 1. Reporter view milestone rewards (only when longViews actually changes)
    if (after.isReporter && (!before || before.longViews !== after.longViews)) {
        milestoneAwarded = await handleViews(postId, before, after);
    }

    // 2. Approval transition (false/undefined -> true): reporter count + breaking push + district social post
    const wasApproved = before?.approved === true;
    const isNowApproved = after.approved === true;
    if (!wasApproved && isNowApproved) {
        clearFeedInstanceCache();
        approvalDispatched = true;
        const tasks: Promise<any>[] = [];

        if (after.activityCounted !== true) {
            tasks.push(
                recordApproved(postId, after).then((res) => {
                    if (res?.counted) {
                        console.log(`[POST_APPROVED] Recorded real-time approved post ${postId} for reporter ${res.reporterId}`);
                    }
                }).catch((err: any) => {
                    console.warn(`[POST_APPROVED_WARN] ${postId}:`, err?.message || err);
                })
            );
        }

        if (after.pipelineHandled !== true && after.notificationHandled !== true) {
            tasks.push(
                dispatchNotif(postId, after, before).catch((err: any) => {
                    console.warn(`[POST_NOTIFY_WARN] ${postId}:`, err?.message || err);
                })
            );
        }

        if (after.pipelineHandled !== true && after.socialAutoPosted !== true) {
            tasks.push(
                dispatchSocial(postId, after, before).catch((err: any) => {
                    console.warn(`[POST_SOCIAL_WARN] ${postId}:`, err?.message || err);
                })
            );
        }

        if (tasks.length > 0) {
            await Promise.all(tasks);
        }
    }

    return { skipped: false, milestoneAwarded, approvalDispatched };
}

/**
 * 6.2a Unified Lightweight News Update Trigger (replaces 4 separate onDocumentWritten triggers).
 * Fires ONLY on document updates (NEVER on create and NEVER on cleanupOldNews delete()).
 */
export const onNewsPostUpdated = onDocumentUpdated({
    document: "news/{postId}",
    region: REGION,
    memory: "512MiB",
    concurrency: 40,
    timeoutSeconds: 60,
    maxInstances: 3
}, async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    await processNewsPostUpdateTransition(event.params.postId, before, after);
});

/**
 * 6.2b Core Background News Pipeline (AI Rewrite + Safety Scan + Video/YouTube Upload).
 * Invoked ONLY by `onNewsPostCreated` (new docs) and `onNewsReprocessRequested` (Phase 2 video & explicit retries).
 */
async function runNewsPostPipeline(
    postId: string,
    rawData: any,
    beforeData: any = {},
    options: { forceReprocess?: boolean; fromQueuePhase?: "VIDEO" | "REPROCESS"; collectionName?: NewsCollectionName } = {}
): Promise<void> {
    const targetCol: NewsCollectionName =
        options.collectionName && (ALL_NEWS_COLLECTIONS as string[]).includes(options.collectionName)
            ? options.collectionName
            : 'news';
    const isExpansionCol = targetCol !== 'news';
    const pipelineLang = resolvePipelineLanguage(targetCol, rawData);
    const edCopy = getEditorialCopy(pipelineLang);

    let data: any = { ...rawData };
    if (options.forceReprocess) {
        data.forceReprocess = true;
    }

    // 1. QUICK GUARD: Skip if document is already processed, approved, or published unless forceReprocess is set
    if (!data.forceReprocess) {
        const currentStatus = (data.status || "").toUpperCase();
        if (data.approved === true || currentStatus === "PUBLISHED" || currentStatus === "REJECTED" || currentStatus === "FAILED" || currentStatus === "ARCHIVED") {
            return;
        }
        const hasVideoMedia = String(data.mediaType || "").toUpperCase() === "VIDEO" ||
            (Array.isArray(data.mediaTypes) && data.mediaTypes.some((t: string) => String(t).toUpperCase() === "VIDEO"));
        if (data.aiProcessed === true && (!hasVideoMedia || data.videoProcessed === true)) {
            return;
        }
    }

    const status = (data.status || "").toUpperCase();

    // Fields that should NOT trigger re-processing (views, likes, maintenance, reports)
    const passiveFields = [
        "longViews", "views", "likes", "shares", "comments", 
        "lastUpdated", "lastCleanupAt", "rawVideoCleaned", 
        "thumbnailUrl", "reportCount", "lastReportedAt", "hiddenReason", "editorialStatus", "editorialStage"
    ];
    const isPassiveUpdate = Object.keys(beforeData).length > 0 && Object.keys(data).every(key =>
        passiveFields.includes(key) || JSON.stringify(data[key]) === JSON.stringify(beforeData[key])
    );

    const LOCKED_STATUSES = ["REVIEWING_CONTENT", "FAILED", "REJECTED", "PUBLISHED", "ARCHIVED", "FAILED_YOUTUBE_UPLOAD", "PENDING_YOUTUBE_RETRY"];

    if (LOCKED_STATUSES.includes(status) && !data.forceReprocess) {
        // If it's already locked and not a forced reprocess, skip immediately without reading DB again
        return;
    }

    if (isPassiveUpdate && !data.forceReprocess) {
        // Skip re-processing for passive field updates (views, comments, editorialStatus changes)
        return;
    }
    // 2. FETCH LATEST: Only now we fetch to handle race conditions for actual content changes
    const latestDoc = await db.collection(targetCol).doc(postId).get();
    const latestData = latestDoc.data();
    if (!latestData) return;

    const latestStatus = (latestData.status || "").toUpperCase();

    if (LOCKED_STATUSES.includes(latestStatus) && !data.forceReprocess) {
        console.log(`[TRIGGER_SKIPPED] ${postId} is already in state: ${latestStatus}`);
        return;
    }

    const originalReporterId = latestData.reporter?.id || (typeof latestData.reporter === 'string' ? latestData.reporter : null) || latestData.originalReporterId || latestData.userId || latestData.reporter?.name;
    const isCitizen = latestData.isCitizen === true || latestData.reporter?.name === "సిటిజెన్ పోస్ట్" || (!latestData.isReporter && latestData.processingType !== "REPORTER_SUBMISSION");
    const isReporter = !isCitizen && (latestData.isReporter === true || latestData.processingType === "REPORTER_SUBMISSION");

    // 2. SURVEY PROCESS — Translate survey using Gemini AI
    if (latestData.type === "survey") {
        if (latestData.aiProcessed) {
            // Already processed by AI, skip
            return;
        }

        console.log(`[SURVEY_AI_PROCESS] Starting translation for survey: ${targetCol}/${postId}`);
        try {
            await db.collection(targetCol).doc(postId).update({
                status: "REVIEWING_CONTENT",
            editorialStatus: edCopy.reviewingStatus, // Lock it
            });

            // Perform translation
            const translatedSurvey = await performSurveyAITranslation(latestData);

            const updatePayloadSurvey: any = {
                ...translatedSurvey,
                status: latestData.approved ? "PUBLISHED" : "PENDING",
                aiProcessed: true,
                publishedAt: admin.firestore.FieldValue.serverTimestamp(),
            };

            const mediaUrl = latestData.mediaUrl || (latestData.mediaUrls && latestData.mediaUrls[0]) || "";
            if (mediaUrl && !latestData.thumbnailUrl) {
                try {
                    const thumbUrl = await createAndSaveThumbnail(mediaUrl, postId);
                    if (thumbUrl) {
                        updatePayloadSurvey.thumbnailUrl = thumbUrl;
                    }
                } catch (e: any) {
                    console.error(`[THUMBNAIL_ERR] Error creating thumbnail:`, e.message);
                }
            }

            await db.collection(targetCol).doc(postId).update(updatePayloadSurvey);
            console.log(`[SURVEY_AI_DONE] Successfully processed survey: ${targetCol}/${postId}`);
            return;
        } catch (err: any) {
            console.error(`[SURVEY_AI_ERR] Failed to process survey ${targetCol}/${postId}:`, err.message);
            await db.collection(targetCol).doc(postId).update({
                status: "FAILED",
                error: err.message
            });
            return;
        }
    }

    // 3. AI PROCESSING PHASE
    // Trigger if not processed and status is PENDING or missing, or if forceReprocess is set (unless explicitly queued for VIDEO Phase 2 only)
    const isVideoOnlyPhase = options.fromQueuePhase === "VIDEO" && latestData.aiProcessed === true;
    if (!isVideoOnlyPhase && (!latestData.aiProcessed || data.forceReprocess) && (latestStatus === "PENDING" || latestStatus === "" || data.forceReprocess)) {
        console.log(`[ON_WRITE_PROCEED] AI Start (${targetCol}/${pipelineLang}): ${postId}`);

        // Loop prevention: If reprocess count exceeds 3, abort to avoid infinite loop
        if ((latestData.reprocessCount || 0) >= 3) {
            console.warn(`[REPROCESS_ABORT] Post ${postId} reached max reprocess limit (3). Aborting to prevent infinite loop.`);
            await db.collection(targetCol).doc(postId).update({
                status: "FAILED",
                error: "Max reprocess attempts exceeded (infinite loop safeguard)",
                forceReprocess: admin.firestore.FieldValue.delete()
            });
            return;
        }

        // LOCK immediately with a transaction-like update or at least a check-before-update
        // We use status: "REVIEWING_CONTENT" as the lock and immediately clear forceReprocess
        await db.collection(targetCol).doc(postId).update({
            status: "REVIEWING_CONTENT",
            editorialStatus: edCopy.reviewingStatus,
            forceReprocess: admin.firestore.FieldValue.delete(),
            lastProcessingStart: admin.firestore.FieldValue.serverTimestamp()
        });

        try {
            const headline = getLocalizedField(latestData.headline, pipelineLang)
                || (typeof latestData.title === 'string' ? latestData.title : "")
                || "";
            const content = getLocalizedField(latestData.content, pipelineLang)
                || getLocalizedField(latestData.summary, pipelineLang)
                || "";

            if (!headline || !content) {
                 await db.collection(targetCol).doc(postId).update({ status: "FAILED", error: "Missing headline or content" });
                 return;
            }

            // Fetch recent news in the same mandal/district from the last 6 hours (cost-effective)
            const recentMandalNews = await fetchRecentMandalNews(latestData, postId, targetCol);
            let processedStories: any[];
            if (!isExpansionCol) {
                processedStories = await performAIProcessing(headline, content, latestData, recentMandalNews, postId);
            } else {
                const mTypesExp = (latestData?.mediaTypes || []).map((t: string) => String(t).toUpperCase());
                const isVideoExp = latestData?.mediaType?.toUpperCase() === 'VIDEO' || mTypesExp.includes('VIDEO');
                const rawMediaExp = latestData?.mediaUrl || "";
                const rawUrlsExp = Array.isArray(latestData?.mediaUrls) ? latestData.mediaUrls : [];
                const videoUrlExp = (isVideoExp && (rawMediaExp || rawUrlsExp.find((u: string) => typeof u === 'string' && (u.includes('.mp4') || u.includes('video'))))) || "";
                let videoSpeechExp = "";
                if (isVideoExp && videoUrlExp && !videoUrlExp.includes('youtube.com') && !videoUrlExp.includes('youtu.be')) {
                    videoSpeechExp = await extractVideoAudioSpeechContext(videoUrlExp, postId, pipelineLang).catch(() => "");
                }
                processedStories = await performMultiLanguageAIProcessing({
                    collectionName: targetCol,
                    headline,
                    content,
                    actualPostData: latestData,
                    recentStories: recentMandalNews,
                    postId,
                    videoSpeechContext: videoSpeechExp,
                    calculateTextSimilarity,
                    isApprovalRemark,
                });
            }
            console.log(`[AI_SPLIT] Post ${targetCol}/${postId} processed into ${processedStories.length} distinct stories.`);

            const availableMediaUrls: string[] = latestData.mediaUrls && latestData.mediaUrls.length > 0
                ? latestData.mediaUrls
                : (latestData.mediaUrl ? [latestData.mediaUrl] : []);

            // Fetch submitting reporter assigned mandal to verify cross-mandal submissions
            let submittingReporterAssignedMandal = "";
            if (originalReporterId && !isCitizen) {
                try {
                    const repDoc = await db.collection('users').doc(originalReporterId).get();
                    if (repDoc.exists) {
                        const repData = repDoc.data();
                        submittingReporterAssignedMandal = (repData?.assignedMandal || repData?.mandal || repData?.mandalam || "").trim();
                    }
                } catch (e: any) {
                    console.warn(`[REPORTER_MANDAL_FETCH_WARN] Could not fetch user data for ${originalReporterId}:`, e.message);
                }
            }

            for (let i = 0; i < processedStories.length; i++) {
                const aiProcessedData = processedStories[i];
                const targetPostId = i === 0 ? postId : `${postId}_part${i + 1}`;
                const targetMandalam = (aiProcessedData.location || latestData.location || latestData.mandal || "").trim();

                // --- MANDALAM REPORTER ASSIGNMENT & ATTRIBUTION LOGIC ---
                // Only auto-assign for scraper/auto posts; NEVER overwrite citizen posts!
                if (isCitizen) {
                    aiProcessedData.reporter = { id: latestData.reporter?.id || originalReporterId || "", name: "సిటిజెన్ పోస్ట్" };
                    aiProcessedData.isCitizen = true;
                    aiProcessedData.isReporter = false;
                } else if (!isReporter && !originalReporterId) {
                    const targetDistrict = data.district || (aiProcessedData.categories && aiProcessedData.categories.find((c: string) => !c.includes("వార్త") && c !== aiProcessedData.category));

                    if (targetDistrict && targetMandalam) {
                        const assignedReporter = await getAssignedReporter(targetDistrict, targetMandalam);
                        if (assignedReporter) {
                            console.log(`[REPORTER_ASSIGN] Assigning auto post ${targetPostId} to ${assignedReporter.name} for mandalam ${targetMandalam}`);
                            aiProcessedData.reporter = assignedReporter;
                            aiProcessedData.isReporter = true;
                        } else {
                            aiProcessedData.reporter = { id: "ALFA_DESK", name: "Alfa News Desk" };
                            aiProcessedData.isReporter = true;
                        }
                    }
                } else if (originalReporterId) {
                    // Submitting reporter post: check if cross-mandal post (outside assigned mandal)
                    const targetDistrict = data.district || latestData.district || (aiProcessedData.categories && aiProcessedData.categories.find((c: string) => !c.includes("వార్త") && c !== aiProcessedData.category));

                    let isDifferentMandal = false;
                    if (submittingReporterAssignedMandal && targetMandalam) {
                        const isMatch = areMandalsMatching(targetMandalam, submittingReporterAssignedMandal, targetDistrict);
                        isDifferentMandal = !isMatch;
                    }

                    if (isDifferentMandal) {
                        console.log(`[CROSS_MANDAL_CREDIT] Reporter ${originalReporterId} (assigned: '${submittingReporterAssignedMandal}') posted for '${targetMandalam}'. Attribution set to 'Alfa News Desk'. Points will be credited to reporter.`);
                        aiProcessedData.reporter = {
                            id: originalReporterId,
                            name: "Alfa News Desk",
                            originalReporterName: latestData.reporter?.name || "Reporter"
                        };
                    } else {
                        aiProcessedData.reporter = latestData.reporter || { id: originalReporterId, name: "Reporter" };
                    }
                    aiProcessedData.isReporter = true;
                }

                const finalIsReporter = !isCitizen && (isReporter || aiProcessedData.isReporter);
                const finalIsCitizen = isCitizen;
                const isDuplicateStory = aiProcessedData.isDuplicate === true;

                const mTypes = (latestData.mediaTypes || []).map((t: string) => t.toUpperCase());
                const rawMediaUrl = latestData.mediaUrl || "";
                const rawMediaUrls = Array.isArray(latestData.mediaUrls) ? latestData.mediaUrls : [];
                const isDirectYoutube = (latestData.youtubeUrl && latestData.youtubeUrl.length > 5) ||
                    rawMediaUrl.includes('youtube.com') || rawMediaUrl.includes('youtu.be') ||
                    rawMediaUrls.some((u: string) => typeof u === 'string' && (u.includes('youtube.com') || u.includes('youtu.be')));

                const hasVideo = mTypes.includes('VIDEO') || latestData.mediaType?.toUpperCase() === 'VIDEO' || isDirectYoutube;
                const isAlreadyVideoReady = latestData.videoProcessed === true || isDirectYoutube;
                const shouldWaitForVideoUpload = hasVideo && !isAlreadyVideoReady;

                // CRITICAL APPROVAL SHIELD:
                // If AI populated rejectionReason with an approval note (e.g. "ప్రచురణకు ఆమోదించబడింది", "approved"), clear it immediately!
                if (isApprovalRemark(aiProcessedData.rejectionReason)) {
                    console.log(`[APPROVAL_SHIELD] Post ${targetPostId}: rejectionReason contained approval phrase ("${aiProcessedData.rejectionReason}"). Clearing to null.`);
                    aiProcessedData.rejectionReason = null;
                }

                // ACCIDENT & CRIME SHIELD:
                // Never reject accident/crime stories for text/photo articles; instead convert image to B&W/Grayscale and publish!
                // CRITICAL SAFETY: For video posts destined for YouTube, NEVER bypass YouTube Community Guidelines!
                const rawRejection = (aiProcessedData.rejectionReason || "").trim();
                const isAccidentOrInjury = rawRejection.includes("ప్రమాదం") ||
                    rawRejection.includes("రక్తపాతం") ||
                    rawRejection.includes("గాయాలు") ||
                    rawRejection.includes("దృశ్యం") ||
                    rawRejection.includes("మరణం") ||
                    rawRejection.includes("మృతి");

                const isYouTubeUnsafe = hasVideo && aiProcessedData.isSafeForYouTube === false;

                if (isAccidentOrInjury && !isDuplicateStory && !isYouTubeUnsafe) {
                    console.log(`[ACCIDENT_SHIELD] Post ${targetPostId}: Overriding rejection for accident/injury story. Enabling isGraphicOrBloody to apply B&W/blur.`);
                    aiProcessedData.rejectionReason = null;
                    aiProcessedData.isGraphicOrBloody = true;
                    // 🛡️ Do NOT blindly force isBreaking = true! Only elevate if fatal or major multi-casualty disaster
                    const storyText = `${headline} ${content}`;
                    const isFatalOrMajor = storyText.includes("మృతి") ||
                        storyText.includes("మరణం") ||
                        storyText.includes("దుర్మరణం") ||
                        storyText.includes("ఘోర") ||
                        storyText.includes("ప్రాణాలు కోల్పో");
                    aiProcessedData.isBreaking = (aiProcessedData.isBreaking === true) || isFatalOrMajor;
                } else if (isYouTubeUnsafe) {
                    console.warn(`[YOUTUBE_SAFETY_SHIELD] Post ${targetPostId}: Video flagged unsafe for YouTube (isSafeForYouTube=false). Blocking video and keeping rejection.`);
                    aiProcessedData.rejectionReason = aiProcessedData.rejectionReason || "యూట్యూబ్ కమ్యూనిటీ నిబంధనల ప్రకారం తీవ్ర రక్తపాతం లేదా భయానక దృశ్యాలు అనుమతించబడవు.";
                    aiProcessedData.isGraphicOrBloody = true;
                }

                const isRejected = (aiProcessedData.rejectionReason && aiProcessedData.rejectionReason.length > 0) || isDuplicateStory || isYouTubeUnsafe;

                const updatePayload: any = {
                    ...aiProcessedData,
                    isCitizen: finalIsCitizen,
                    isReporter: finalIsReporter,
                    reporter: finalIsCitizen ? { id: latestData.reporter?.id || originalReporterId || "", name: "సిటిజెన్ పోస్ట్" } : (aiProcessedData.reporter || latestData.reporter),
                    // ✅ FIX: originalReporterId ని ఎల్లప్పుడూ save చేయాలి —
                    // Cross-mandal posts లో reporter.name = "Alfa News Desk" మారినా
                    // originalReporterId వల్ల ManageNews query లో reporter కి వారి posts కనపడతాయి
                    originalReporterId: originalReporterId || latestData.originalReporterId || latestData.reporter?.id || "",
                    reporterId: originalReporterId || latestData.reporterId || latestData.originalReporterId || latestData.reporter?.id || "",
                    status: isRejected ? "REJECTED" : (shouldWaitForVideoUpload ? "PROCESSING_VIDEO" : "PUBLISHED"),
                    approved: isRejected ? false : (shouldWaitForVideoUpload ? false : true),
                    editorialStatus: isRejected ? edCopy.rejectedStatus : (shouldWaitForVideoUpload ? edCopy.processingVideoStatus : edCopy.publishedStatus),
                    lastProcessingError: admin.firestore.FieldValue.delete(),
                    error: admin.firestore.FieldValue.delete(),
                    ...(isAlreadyVideoReady ? { videoProcessed: true } : {})
                };

                // Smart Photo Matching:
                // Use matchedImageIndex if valid, else match by index i or fallback to first image
                const imgIdx = typeof aiProcessedData.matchedImageIndex === 'number' && aiProcessedData.matchedImageIndex >= 0 && aiProcessedData.matchedImageIndex < availableMediaUrls.length
                    ? aiProcessedData.matchedImageIndex
                    : (i < availableMediaUrls.length ? i : 0);
                const storyMediaUrl = availableMediaUrls[imgIdx] || availableMediaUrls[0] || "";
                let isPostRejected = isRejected;

                if (storyMediaUrl && !hasVideo) {
                    try {
                        const optResult = await processAndOptimizeNewsImage(
                            storyMediaUrl,
                            targetPostId,
                            aiProcessedData.isGraphicOrBloody === true,
                            aiProcessedData.isSensitiveVictimOrMinor === true
                        );
                        if (optResult) {
                            if (!optResult.isSafe) {
                                console.warn(`[SAFETY_BLOCKED_POST] Post ${targetPostId} rejected due to unsafe/obscene image: ${optResult.rejectionReason}`);
                                isPostRejected = true;
                                updatePayload.status = "REJECTED";
                                updatePayload.approved = false;
                                updatePayload.rejectionReason = optResult.rejectionReason || edCopy.unsafeImageRejection;
                                updatePayload.mediaUrl = "";
                                updatePayload.mediaUrls = [];
                                updatePayload.thumbnailUrl = "";
                            } else {
                                updatePayload.mediaUrl = optResult.optimizedUrl;
                                updatePayload.mediaUrls = [optResult.optimizedUrl];
                                updatePayload.thumbnailUrl = optResult.thumbnailUrl;
                                if (aiProcessedData.isGraphicOrBloody || optResult.isGrayscale) {
                                    updatePayload.isGrayscale = true;
                                }
                                if (aiProcessedData.isSensitiveVictimOrMinor) {
                                    updatePayload.isPrivacyBlurred = true;
                                }
                            }
                        }
                    } catch (e: any) {
                        console.error(`[IMG_OPT_ERR] Error optimizing news image for ${targetPostId}:`, e.message);
                    }
                }

                console.log(`[AI_DONE] ${targetCol}/${targetPostId} (Story ${i+1}/${processedStories.length}). Type: ${finalIsReporter ? 'REPORTER' : 'CITIZEN'}, Status: ${updatePayload.status}, Approved: ${updatePayload.approved}`);
                if (isPostRejected) console.log(`[AI_REJECTED] ${targetPostId} Reason: ${updatePayload.rejectionReason || aiProcessedData.rejectionReason}`);

                if ((updatePayload.status || "").toLowerCase() === "published" && !isPostRejected) {
                    updatePayload.pipelineHandled = true;
                    updatePayload.notificationHandled = true;
                }

                if (i === 0) {
                    await db.collection(targetCol).doc(postId).update(updatePayload);
                    // Video Phase 2 Handoff: enqueue deterministic job so onNewsReprocessRequested uploads to YouTube
                    // cleanly without keeping an expensive 2GiB onDocumentWritten trigger on news/{postId}.
                    if (!isPostRejected && updatePayload.status === "PROCESSING_VIDEO" && options.fromQueuePhase !== "VIDEO") {
                        await enqueueNewsProcessing(postId, "VIDEO", "PHASE_1_VIDEO_HANDOFF", false, targetCol);
                        console.log(`[VIDEO_QUEUE_ENQUEUED] Queued Phase 2 YouTube upload for ${targetCol}/${postId}.`);
                    }
                } else {
                    const splitDocData = {
                        ...latestData,
                        ...updatePayload,
                        id: targetPostId,
                        parentPostId: postId,
                        splitPart: i + 1,
                        totalSplitParts: processedStories.length,
                        timestamp: latestData.timestamp || admin.firestore.FieldValue.serverTimestamp(),
                        createdAt: latestData.createdAt || admin.firestore.FieldValue.serverTimestamp()
                    };
                    await db.collection(targetCol).doc(targetPostId).set(splitDocData);
                }

                // Notifications & Rewards (Send to both registered reporters and citizen journalists)
                const localizedStoryHeadline = getLocalizedField(updatePayload.headline, pipelineLang)
                    || getLocalizedField(aiProcessedData.headline, pipelineLang)
                    || getLocalizedField(latestData.headline, pipelineLang)
                    || "";
                if (isPostRejected && originalReporterId && i === 0) {
                    const notifyType = isDuplicateStory ? 'DUPLICATE' : (isYouTubeUnsafe ? 'YOUTUBE_POLICY_VIOLATION' : 'POLICY_VIOLATION');
                    const specificReason = updatePayload.rejectionReason || aiProcessedData.rejectionReason || "";
                    await notifyReporter(
                        originalReporterId,
                        targetPostId,
                        localizedStoryHeadline,
                        notifyType,
                        "",
                        specificReason
                    );
                }

                if ((updatePayload.status || "").toLowerCase() === "published" && !isPostRejected) {
                    if (originalReporterId) {
                        if (finalIsReporter && !latestData.pointsAwarded && !updatePayload.pointsAwarded) {
                            updatePayload.pointsAwarded = true;
                            const points = calculateIncentivePoints(false, updatePayload.qualitySignals);
                            await awardPointsToReporter(originalReporterId, points);
                            await db.collection(targetCol).doc(targetPostId).update({ pointsAwarded: true }).catch(() => {});
                        }
                        if (finalIsReporter) {
                            await recordApprovedNewsForReporter(targetPostId, {
                                ...latestData,
                                ...updatePayload,
                                approved: true,
                                isReporter: true,
                                originalReporterId
                            }, targetCol);
                        }
                        await notifyReporter(
                            originalReporterId,
                            targetPostId,
                            localizedStoryHeadline,
                            'SUCCESS',
                            updatePayload.mediaUrl || storyMediaUrl
                        );
                    }

                    // 🚀 Integrated Pipeline: Handle Breaking Notification & Social Auto-Post directly inside onNewsPostCreated
                    try {
                        updatePayload.pipelineHandled = true;
                        updatePayload.notificationHandled = true;
                        const mergedNotifPayload = {
                            ...latestData,
                            ...updatePayload,
                            id: targetPostId,
                            mediaUrl: updatePayload.mediaUrl || storyMediaUrl || latestData.mediaUrl || "",
                            thumbnailUrl: updatePayload.thumbnailUrl || latestData.thumbnailUrl || "",
                            timestamp: latestData.timestamp || Date.now(),
                        };
                        await dispatchBreakingNotification(targetPostId, mergedNotifPayload);
                    } catch (notifErr: any) {
                        console.warn(`[PIPELINE_NOTIF_WARN] Direct breaking notification skipped/failed for ${targetPostId}:`, notifErr?.message || notifErr);
                    }

                    try {
                        await dispatchSocialAutoPost(targetPostId, updatePayload);
                    } catch (socErr: any) {
                        console.warn(`[PIPELINE_SOCIAL_WARN] Direct social auto-post skipped/failed for ${targetPostId}:`, socErr?.message || socErr);
                    }
                }
            }
            return;
        } catch (err: any) {
            console.error(`[AI_FATAL_FAILED] ${postId}:`, err.message);

            const errStr = String(err?.message || "").toLowerCase();
            const isServerBusyOrQuota = errStr.includes("503") ||
                errStr.includes("demand") ||
                errStr.includes("quota") ||
                errStr.includes("429") ||
                errStr.includes("overloaded") ||
                errStr.includes("unavailable") ||
                errStr.includes("deadline") ||
                errStr.includes("timeout");

            const friendlyErrorMessage = isServerBusyOrQuota
                ? edCopy.serverBusyError
                : edCopy.genericError;

            // AI Failed: NEVER publish without AI processing! Keep approved: false and status: FAILED.
            await db.collection(targetCol).doc(postId).update({
                status: "FAILED",
                approved: false,
                aiProcessed: false,
                error: friendlyErrorMessage,
                rawError: err.message,
                lastProcessingError: err.message,
                serverBusy: isServerBusyOrQuota,
                failedAt: admin.firestore.FieldValue.serverTimestamp(),
                lastUpdated: admin.firestore.FieldValue.serverTimestamp()
            });
            if (originalReporterId) {
                await notifyReporter(
                    originalReporterId,
                    postId,
                    getLocalizedField(latestData.headline, pipelineLang) || edCopy.videoLabel,
                    'INTERNAL_ERROR',
                    "",
                    friendlyErrorMessage
                );
            }
            return;
        }
    }

    // 3. VIDEO PROCESSING PHASE
    // Trigger if AI is done, has video, but not yet processed by YouTube
    const mTypes = (data.mediaTypes || []).map((t: string) => t.toUpperCase());
    const videoIndex = mTypes.indexOf('VIDEO') !== -1 ? mTypes.indexOf('VIDEO') : (data.mediaType?.toUpperCase() === 'VIDEO' ? 0 : -1);
    const videoUrl = (videoIndex !== -1 && data.mediaUrls && data.mediaUrls[videoIndex]) || (videoIndex === 0 ? data.mediaUrl : null);

    if (data.aiProcessed && (status === "PROCESSING_VIDEO" || status === "PENDING_YOUTUBE_RETRY") && !data.videoProcessed) {
        // Direct YouTube link detection: If news has an existing YouTube link, publish directly without FFmpeg
        const rawYtUrl = (data.youtubeUrl || videoUrl || "").trim();
        const isYoutubeLink = rawYtUrl.includes('youtube.com') || rawYtUrl.includes('youtu.be');

        if (isYoutubeLink) {
            console.log(`[VIDEO_YOUTUBE_DIRECT] ${postId} is already a direct YouTube URL (${rawYtUrl}). Publishing directly without FFmpeg.`);
            let ytId = "";
            const ytMatch = rawYtUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
            if (ytMatch && ytMatch[1]) {
                ytId = ytMatch[1];
            }
            const cleanYtUrl = ytId ? `https://www.youtube.com/watch?v=${ytId}` : rawYtUrl;
            const ytThumb = ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : (data.thumbnailUrl || data.mediaUrl || "");

            await db.collection(targetCol).doc(postId).update({
                youtubeUrl: cleanYtUrl,
                mediaUrl: ytThumb,
                mediaUrls: [ytThumb],
                thumbnailUrl: ytThumb,
                videoProcessed: true,
                status: "published",
                approved: true,
                lastUpdated: admin.firestore.FieldValue.serverTimestamp()
            });

            if (isReporter && originalReporterId) {
                const points = calculateIncentivePoints(true, data.qualitySignals);
                await awardPointsToReporter(originalReporterId, points);
                await recordApprovedNewsForReporter(postId, {
                    ...data,
                    approved: true,
                    status: "published",
                    isReporter: true,
                    originalReporterId
                }, targetCol);
                await notifyReporter(originalReporterId, postId, getLocalizedField(data.headline, pipelineLang) || "", 'SUCCESS');
            }
            return;
        }

        if (!videoUrl) {
            console.error(`[VIDEO_ERR] ${targetCol}/${postId}: Missing video URL for PROCESSING_VIDEO post.`);
            await db.collection(targetCol).doc(postId).update({
                status: "FAILED",
                approved: false,
                videoProcessed: false,
                processingError: "Missing video URL",
                lastUpdated: admin.firestore.FieldValue.serverTimestamp()
            });
            return;
        }
        // Double check against DB to avoid race conditions from onDocumentWritten
        const latestDoc = await db.collection(targetCol).doc(postId).get();
        const latestData = latestDoc.data();
        if (!latestData) return;

        const latestStatus = (latestData.status || "").toUpperCase();
        const lastUpdatedMs = latestData.lastUpdated?.toMillis ? latestData.lastUpdated.toMillis() : (latestData.createdAt?.toMillis ? latestData.createdAt.toMillis() : Date.now());
        const isStuckProcessing = latestStatus === "PROCESSING_VIDEO_START" && (Date.now() - lastUpdatedMs > 4 * 60 * 1000);

        if ((latestStatus === "PROCESSING_VIDEO_START" && !data.forceReprocess && !isStuckProcessing) || latestData.videoProcessed || latestStatus === "FAILED") {
            console.log(`[VIDEO_SKIPPED] ${postId} already processing, done, or failed.`);
            return;
        }

        // 🛡️ GATEKEEPER 1: AI text-level YouTube Safety verification
        if (data.isSafeForYouTube === false || latestData.isSafeForYouTube === false) {
            console.warn(`[YOUTUBE_GATEKEEPER] ${postId} blocked from YouTube processing: isSafeForYouTube is false.`);
            if (videoUrl && videoUrl.includes('firebasestorage.googleapis.com')) {
                try {
                    const decodedUrl = decodeURIComponent(videoUrl);
                    const pathParts = decodedUrl.split('/o/');
                    if (pathParts.length >= 2) {
                        const rawStoragePath = pathParts[1].split('?')[0];
                        await admin.storage().bucket().file(rawStoragePath).delete();
                    }
                } catch (delErr: any) {}
            }
            const ytRejectionReason = data.rejectionReason || latestData.rejectionReason || edCopy.youtubeSafetyRejection;
            await db.collection(targetCol).doc(postId).update({
                status: "REJECTED",
                approved: false,
                videoProcessed: false,
                isSafeForYouTube: false,
                rejectionReason: ytRejectionReason,
                lastUpdated: admin.firestore.FieldValue.serverTimestamp()
            });
            if (originalReporterId) {
                await notifyReporter(
                    originalReporterId,
                    postId,
                    getLocalizedField(data.headline, pipelineLang) || edCopy.videoLabel,
                    'YOUTUBE_POLICY_VIOLATION' as any,
                    "",
                    ytRejectionReason
                );
            }
            return;
        }

        console.log(`[VIDEO_START] ${targetCol}/${postId}. URL: ${videoUrl.substring(0, 50)}...`);

        // LOCK immediately
        await db.collection(targetCol).doc(postId).update({ status: "PROCESSING_VIDEO_START" });

        let videoPath = "";
        let audioPath = "";
        let outputPath = "";

        try {
            const fullStoryText = getLocalizedField(data.fullStory, pipelineLang)
                || data.fullStoryTe
                || getLocalizedField(data.content, pipelineLang)
                || getLocalizedField(data.headline, pipelineLang)
                || "";
            const reporterName = data.reporter?.name || "";

            // Build enhanced description with hashtags and entities
            const tags: string[] = Array.isArray(data.tags) ? data.tags : [];
            const langTagMap: Record<string, string> = {
                te: 'TeluguNews', hi: 'HindiNews', pa: 'PunjabiNews', gu: 'GujaratiNews',
                ta: 'TamilNews', kn: 'KannadaNews', ml: 'MalayalamNews', mr: 'MarathiNews',
                bn: 'BengaliNews', or: 'OdiaNews', as: 'AssameseNews', ur: 'UrduNews', en: 'IndiaNews'
            };
            const langBaseTag = langTagMap[pipelineLang] || 'IndiaNews';
            const baseTags = ["AlfaNews", langBaseTag, "BreakingNews"];
            const allTags = Array.from(new Set([...tags, ...baseTags]));
            const hashTags = allTags.map(t => `#${t.replace(/\s+/g, '')}`).join(' ');

            let description = hashTags ? `${hashTags}\n\n` : "";
            if (reporterName) description += `${edCopy.reporterLabel}: ${reporterName}\n\n`;
            description += `${fullStoryText}\n\n`;

            const people = data.entities?.people || [];
            const organizations = data.entities?.organizations || [];
            const locations = data.entities?.locations || [];

            if (people.length > 0) description += `${edCopy.peopleLabel}: ${people.join(', ')}\n`;
            if (organizations.length > 0) description += `${edCopy.orgsLabel}: ${organizations.join(', ')}\n`;
            if (locations.length > 0) description += `${edCopy.areasLabel}: ${locations.join(', ')}\n`;
            if (data.location) description += `${edCopy.locationLabel}: ${data.location}\n`;

            description += `\n${hashTags}\n\n`;
            description += `${edCopy.downloadAppLine}\n`;
            description += `https://play.google.com/store/apps/details?id=com.alfanews.telugu\n\n`;

            const tempDir = os.tmpdir();
            videoPath = path.join(tempDir, `input_${postId}.mp4`);
            audioPath = path.join(tempDir, `audio_${postId}.wav`);
            outputPath = path.join(tempDir, `output_${postId}.mp4`);

            // STREAMING DOWNLOAD to save memory and handle large files (reuse local file if already downloaded)
            if (!fs.existsSync(videoPath) || fs.statSync(videoPath).size === 0) {
                console.log(`[VIDEO_DOWNLOAD] Downloading ${videoUrl.substring(0, 50)}...`);
                const videoRes = await fetch(videoUrl);
                if (!videoRes.ok) throw new Error(`Video download failed: ${videoRes.statusText}`);
                if (!videoRes.body) throw new Error(`Video response body is null`);

                const { pipeline } = require('stream/promises');
                const { Readable } = require('stream');

                if (typeof (videoRes.body as any)[Symbol.asyncIterator] === 'function') {
                    await pipeline(videoRes.body, fs.createWriteStream(videoPath));
                } else {
                    await pipeline(Readable.fromWeb(videoRes.body as any), fs.createWriteStream(videoPath));
                }
            } else {
                console.log(`[VIDEO_DOWNLOAD] Reusing existing local video ${videoPath} (${fs.statSync(videoPath).size} bytes).`);
            }

            // Fail fast on empty or corrupt/unreadable MP4 files (e.g. "moov atom not found")
            // BEFORE wasting Gemini Vision, Gemini 3.8 TTS, or FFmpeg CPU retries.
            const integrity = validateDownloadedVideo(videoPath);
            if (!integrity.valid) {
                throw new Error(`Invalid video file (${integrity.reason || 'unreadable media'})`);
            }

            // 🛡️ GATEKEEPER 2: Video AI Visual Safety Scan (Keyframe Analysis via Gemini Vision)
            console.log(`[VIDEO_SAFETY_CHECK] Scanning keyframes for ${postId} against YouTube Community Guidelines...`);
            const videoSafety = await scanVideoSafetyWithGeminiAI(videoPath);
            let appliedBlurRanges: Array<{ start: number; end: number }> = [];

            if (!videoSafety.isSafe) {
                if (videoSafety.isTemporaryError) {
                    console.warn(`[YOUTUBE_SCAN_TEMPORARY_HOLD] Post ${postId}: AI safety scan could not verify video due to quota/temporary error. Holding for automated retry.`);
                    throw new Error(`Video AI safety scan deferred due to quota or server response: ${videoSafety.safetyDetails}`);
                }

                // 🌟 OPTION A: Automatic Timeline Full-Screen Blur for Graphic / Accident Scenes
                if (videoSafety.canSanitizeWithBlur && videoSafety.blurRanges && videoSafety.blurRanges.length > 0) {
                    console.log(`[YOUTUBE_TIMELINE_BLUR_APPLIED] Post ${postId}: Graphic scenes detected in tiles ${JSON.stringify(videoSafety.violatingTileIndices)}. Sanitizing with timeline blur for ranges: ${JSON.stringify(videoSafety.blurRanges)}`);
                    appliedBlurRanges = videoSafety.blurRanges;
                } else {
                    console.warn(`[YOUTUBE_SAFETY_BLOCKED] Post ${postId}: Video visual content permanently blocked from YouTube: ${videoSafety.rejectionReason} (${videoSafety.safetyDetails})`);

                    // Clean up raw storage file immediately to save storage and avoid hosting illegal/dangerous content
                    if (videoUrl && videoUrl.includes('firebasestorage.googleapis.com')) {
                        try {
                            const decodedUrl = decodeURIComponent(videoUrl);
                            const pathParts = decodedUrl.split('/o/');
                            if (pathParts.length >= 2) {
                                const rawStoragePath = pathParts[1].split('?')[0];
                                await admin.storage().bucket().file(rawStoragePath).delete();
                            }
                        } catch (delErr: any) {}
                    }

                    const blockReason = videoSafety.rejectionReason || edCopy.youtubeSafetyRejection;
                    await db.collection(targetCol).doc(postId).update({
                        status: "REJECTED",
                        approved: false,
                        videoProcessed: false,
                        isSafeForYouTube: false,
                        rejectionReason: blockReason,
                        safetyDetails: videoSafety.safetyDetails,
                        lastUpdated: admin.firestore.FieldValue.serverTimestamp()
                    });

                    if (originalReporterId) {
                        await notifyReporter(
                            originalReporterId,
                            postId,
                            getLocalizedField(data.headline, pipelineLang) || edCopy.videoLabel,
                            'YOUTUBE_POLICY_VIOLATION' as any,
                            "",
                            blockReason
                        );
                    }

                    return;
                }
            }

            let teluguVocal = data.vocalContent || getLocalizedField(data.content, pipelineLang) || getLocalizedField(data.headline, pipelineLang) || "";

            // Filter out intro greetings like "నమస్కారం" so they don't get read in voiceover
            teluguVocal = teluguVocal.replace(/^(నమస్కారం|నమస్కారమండి|నమస్కారాలు|నమస్తే|नमस्कार|नमस्ते|सत श्री अकाल|નમસ્તે)[,\s!.]*/gi, '').trim();

            // 1. PROTECT STRESS TAGS and CLEAN OTHER BRACKETS
            // First, hide the STRESS tags so they don't get destroyed by bracket cleanup
            let vocal = teluguVocal.replace(/\[\[STRESS\]\]/g, '___STRESS_START___')
                                   .replace(/\[\[\/STRESS\]\]/g, '___STRESS_END___');

            // Now safely remove any other double brackets (AI emphasis like [[word]])
            vocal = vocal.replace(/\[\[/g, '').replace(/\]\]/g, '');

            // Restore protected tags to a safe internal format for processing
            vocal = vocal.replace(/___STRESS_START___/g, '[[STRESS]]')
                         .replace(/___STRESS_END___/g, '[[/STRESS]]');

            // 2. SAFE TRUNCATION: Truncate base text
            let baseText = vocal.substring(0, 3000).replace(/\s+/g, ' ').trim();

            // Prepare clean plain Telugu vocal text for Sarvam AI with expressive punctuation
            let plainVocalText = baseText.replace(/\[\[STRESS\]\](.*?)\[\[\/STRESS\]\]/g, '$1');
            plainVocalText = plainVocalText.replace(/,\s*,+/g, ',');
            plainVocalText = plainVocalText.replace(/,\s*\./g, '.');
            plainVocalText = plainVocalText.replace(/,\s*/g, ', ');
            plainVocalText = plainVocalText.replace(/\.\s*/g, '. ');
            plainVocalText = plainVocalText.replace(/!\s*/g, '! ');
            plainVocalText = plainVocalText.replace(/\?\s*/g, '? ');
            plainVocalText = plainVocalText.substring(0, 2500).trim();

            let audioBuffer: Buffer | null = null;
            const sarvamApiKey = process.env.SARVAM_API_KEY;

            // --- 🎙️ STATE-OF-THE-ART TTS ENGINE (Gemini 3.8 Flash TTS & Sarvam Bulbul V4) ---
            // 1. Primary: Gemini 3.8 Flash TTS ('Kore' / authoritative Telugu news broadcast anchor)
            // 2. Secondary: Sarvam AI Bulbul V4 Flash ('pooja_te_conversation' / 'kavitha_te_narration')
            // 3. Emergency: Google Cloud Chirp 3 HD ('te-IN-Chirp3-HD-Kore')

            const primaryProvider = (process.env.PRIMARY_TTS_PROVIDER || "gemini").toLowerCase();

            // 🇮🇳 2. Sarvam AI Bulbul V4 Flash (Indic-first Native Telugu Narration Engine - Secondary Fallback)
            // Sarvam AI strictly enforces a max character length of 500 characters per string in `inputs`.
            // Split long vocal scripts into sentence-bounded chunks of <= 450 characters.
            const splitTextForSarvam = (text: string, maxLen = 450): string[] => {
                const trimmed = text.trim();
                if (trimmed.length <= maxLen) return [trimmed];

                const sentences = trimmed.match(/[^.!?\n]+[.!?\n]+/g) || [trimmed];
                const chunks: string[] = [];
                let currentChunk = "";

                for (const sentence of sentences) {
                    if ((currentChunk + " " + sentence).trim().length <= maxLen) {
                        currentChunk = (currentChunk + " " + sentence).trim();
                    } else {
                        if (currentChunk.trim().length > 0) {
                            chunks.push(currentChunk.trim());
                        }
                        if (sentence.trim().length <= maxLen) {
                            currentChunk = sentence.trim();
                        } else {
                            const words = sentence.split(/\s+/);
                            currentChunk = "";
                            for (const word of words) {
                                if ((currentChunk + " " + word).trim().length <= maxLen) {
                                    currentChunk = (currentChunk + " " + word).trim();
                                } else {
                                    if (currentChunk.length > 0) chunks.push(currentChunk);
                                    currentChunk = word;
                                }
                            }
                        }
                    }
                }
                if (currentChunk.trim().length > 0) {
                    chunks.push(currentChunk.trim());
                }
                return chunks.length > 0 ? chunks : [trimmed.substring(0, maxLen)];
            };

            const ttsLocale = pipelineLang === 'hi'
                ? 'hi-IN'
                : pipelineLang === 'pa'
                    ? 'pa-IN'
                    : pipelineLang === 'gu'
                        ? 'gu-IN'
                        : pipelineLang === 'en'
                            ? 'en-IN'
                            : 'te-IN';
            const ttsAnchorLanguageName = pipelineLang === 'hi'
                ? 'Hindi'
                : pipelineLang === 'pa'
                    ? 'Punjabi'
                    : pipelineLang === 'gu'
                        ? 'Gujarati'
                        : pipelineLang === 'en'
                            ? 'Indian English'
                            : 'Telugu';

            const synthesizeWithSarvam = async (): Promise<Buffer | null> => {
                if (pipelineLang !== 'te') {
                    // Telugu speaker presets are for Telugu edition; non-Telugu editions use Gemini 3.8 TTS & Google Cloud TTS.
                    return null;
                }
                if (!sarvamApiKey) {
                    console.log(`[SARVAM_TTS_INFO] SARVAM_API_KEY not configured in environment.`);
                    return null;
                }

                const sarvamInputs = splitTextForSarvam(plainVocalText, 450);
                console.log(`[SARVAM_TTS_CHUNKS] postId: ${postId}, totalLength: ${plainVocalText.length}, chunksCount: ${sarvamInputs.length}`);

                // In bulbul:v4-flash: enhanced speed (1.25 pace) & expressive Telugu personas ('pooja_te_conversation' / 'kavitha_te_narration')
                const sarvamPace = Number(process.env.SARVAM_PACE) || 1.25;
                const defaultSarvamSpeaker = process.env.SARVAM_V4_SPEAKER || 'pooja_te_conversation';

                const configurations = [
                    { model: 'bulbul:v4-flash', speaker: defaultSarvamSpeaker, pace: sarvamPace, temp: 0.6, rate: 24000 },
                    { model: 'bulbul:v4-flash', speaker: 'kavitha_te_narration', pace: sarvamPace, temp: 0.6, rate: 24000 },
                    { model: 'bulbul:v4-flash', speaker: 'kavitha_te_conversation', pace: sarvamPace, temp: 0.6, rate: 24000 },
                    { model: 'bulbul:v4-flash', speaker: 'tarun_te_narration', pace: sarvamPace, temp: 0.6, rate: 24000 },
                    { model: 'bulbul:v3', speaker: process.env.SARVAM_V3_SPEAKER || 'priya', pace: sarvamPace, temp: 0.6, rate: 24000 }
                ];
                
                for (const cfg of configurations) {
                    try {
                        console.log(`[SARVAM_TTS_REQUEST] postId: ${postId}, model: ${cfg.model}, speaker: ${cfg.speaker}, pace: ${cfg.pace}, temp: ${cfg.temp}, rate: ${cfg.rate}`);
                        const sarvamRes = await fetch('https://api.sarvam.ai/text-to-speech', {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json',
                                'api-subscription-key': sarvamApiKey
                            },
                            body: JSON.stringify({
                                inputs: sarvamInputs,
                                target_language_code: 'te-IN',
                                speaker: cfg.speaker,
                                pace: cfg.pace,
                                temperature: cfg.temp,
                                model: cfg.model,
                                speech_sample_rate: cfg.rate
                            }),
                            signal: AbortSignal.timeout(25000)
                        });

                        if (sarvamRes.ok) {
                            const sarvamData: any = await sarvamRes.json();
                            if (sarvamData.audios && Array.isArray(sarvamData.audios) && sarvamData.audios.length > 0) {
                                let buf: Buffer;
                                if (sarvamData.audios.length === 1) {
                                    buf = Buffer.from(sarvamData.audios[0], 'base64');
                                } else {
                                    const buffers: Buffer[] = sarvamData.audios.map((a: string) => Buffer.from(a, 'base64'));
                                    if (buffers.every((b: Buffer) => b.length > 44 && b.subarray(0, 4).toString() === 'RIFF')) {
                                        const header = Buffer.from(buffers[0].subarray(0, 44));
                                        const dataChunks = buffers.map((b: Buffer) => b.subarray(44));
                                        const totalDataLen = dataChunks.reduce((acc: number, c: Buffer) => acc + c.length, 0);
                                        header.writeUInt32LE(totalDataLen + 36, 4);
                                        header.writeUInt32LE(totalDataLen, 40);
                                        buf = Buffer.concat([header, ...dataChunks]);
                                    } else {
                                        buf = Buffer.concat(buffers);
                                    }
                                }
                                console.log(`[SARVAM_TTS_SUCCESS] Generated voiceover using Sarvam AI (${cfg.model}, speaker: ${cfg.speaker}) for post ${postId} (Bytes: ${buf.length})`);
                                return buf;
                            } else {
                                console.warn(`[SARVAM_TTS_WARNING] Sarvam AI (${cfg.model}) returned OK but no audio content:`, JSON.stringify(sarvamData));
                            }
                        } else {
                            const errText = await sarvamRes.text().catch(() => '');
                            console.warn(`[SARVAM_TTS_WARNING] Sarvam AI (${cfg.model}) HTTP error ${sarvamRes.status}: ${errText}`);
                        }
                    } catch (sarvamErr: any) {
                        console.warn(`[SARVAM_TTS_ERROR] Sarvam AI (${cfg.model}) request failed: ${sarvamErr.message}`);
                    }
                }
                return null;
            };

            // 🌟 1. Native Gemini 3.8 Flash TTS (Primary Studio Audio Generation)
            const synthesizeWithGemini38TTS = async (): Promise<Buffer | null> => {
                console.log(`[TTS_GEMINI_38] Synthesizing studio voiceover with Gemini 3.8 Flash TTS for post ${postId}...`);
                const ttsModels = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];
                const voice = process.env.GEMINI_TTS_VOICE || "Kore"; // "Kore" = Authoritative news anchor, "Aoede" = Deep clear natural tone
                const geminiSpeed = Number(process.env.GEMINI_TTS_SPEED) || 1.15; // 15% speed boost for brisk news presenter pace
                const geminiVolume = Number(process.env.GEMINI_TTS_VOLUME) || 1.35; // 35% volume boost for clear commanding projection

                const speedUpAndBoostAudio = (inputBuf: Buffer): Buffer => {
                    try {
                        const tempRaw = path.join(os.tmpdir(), `gemini_raw_${postId}_${Date.now()}.wav`);
                        const tempOut = path.join(os.tmpdir(), `gemini_opt_${postId}_${Date.now()}.wav`);
                        fs.writeFileSync(tempRaw, inputBuf);
                        const { execSync } = require('child_process');
                        execSync(`"${ffmpegPath}" -y -i "${tempRaw}" -filter:a "atempo=${geminiSpeed},volume=${geminiVolume}" "${tempOut}"`, { stdio: 'pipe' });
                        if (fs.existsSync(tempOut) && fs.statSync(tempOut).size > 1000) {
                            const optBuf = fs.readFileSync(tempOut);
                            try { fs.unlinkSync(tempRaw); } catch (e) {}
                            try { fs.unlinkSync(tempOut); } catch (e) {}
                            return optBuf;
                        }
                        try { fs.unlinkSync(tempRaw); } catch (e) {}
                    } catch (optErr: any) {
                        console.warn(`[TTS_GEMINI_POST_WARN] Post-processing tempo/volume failed, using raw buffer: ${optErr.message}`);
                    }
                    return inputBuf;
                };

                const callGeminiTTS = async (textChunk: string): Promise<Buffer> => {
                    return await runWithAIFallback(async (ai, modelName) => {
                        const response = await ai.models.generateContent({
                            model: modelName,
                            contents: [
                                {
                                    role: "user",
                                    parts: [
                                        {
                                            text: textChunk,
                                            speechMetadata: {
                                                style: `authoritative, professional ${ttsAnchorLanguageName} news anchor, high emotional depth, serious and engaging broadcast journalism tone, brisk and fast-paced delivery, clear and loud projected voice`
                                            }
                                        }
                                    ]
                                }
                            ],
                            config: {
                                responseModalities: ["AUDIO"],
                                speechConfig: {
                                    languageCode: ttsLocale,
                                    voiceConfig: {
                                        prebuiltVoiceConfig: {
                                            voiceName: voice
                                        }
                                    }
                                }
                            }
                        });

                        // Check output_audio helper
                        if ((response as any).output_audio?.data) {
                            return Buffer.from((response as any).output_audio.data, 'base64');
                        }

                        // Check candidate parts inlineData
                        const candidate = response.candidates?.[0];
                        if (candidate?.content?.parts) {
                            for (const part of candidate.content.parts) {
                                if (part.inlineData?.data) {
                                    return Buffer.from(part.inlineData.data, 'base64');
                                }
                            }
                        }

                        throw new Error(`Model ${modelName} returned no audio data`);
                    }, ttsModels, true); // preferPaidKey: true for maximum audio generation fidelity
                };

                try {
                    // For typical news stories (<= 1500 chars), synthesize directly in one call for seamless intonation
                    if (plainVocalText.length <= 1500) {
                        const audioBufferResult = await callGeminiTTS(plainVocalText);
                        if (audioBufferResult && audioBufferResult.length > 1000) {
                            const optimizedBuffer = speedUpAndBoostAudio(audioBufferResult);
                            console.log(`[TTS_GEMINI_38_SUCCESS] Generated voiceover using Gemini 3.8 Flash TTS (${voice}, speed: ${geminiSpeed}x, vol: ${geminiVolume}x) for post ${postId} (Bytes: ${optimizedBuffer.length})`);
                            return optimizedBuffer;
                        }
                    }

                    // For long scripts (> 1500 chars), split into sentence chunks and stitch WAV buffers
                    const chunks = splitTextForSarvam(plainVocalText, 1000);
                    console.log(`[TTS_GEMINI_38_CHUNKS] postId: ${postId}, totalLength: ${plainVocalText.length}, chunksCount: ${chunks.length}`);
                    const chunkBuffers: Buffer[] = [];
                    for (const chunk of chunks) {
                        const cBuf = await callGeminiTTS(chunk);
                        if (!cBuf || cBuf.length < 100) throw new Error("Chunk audio generation returned empty buffer");
                        chunkBuffers.push(cBuf);
                    }

                    let finalBuffer: Buffer;
                    if (chunkBuffers.length === 1) {
                        finalBuffer = chunkBuffers[0];
                    } else if (chunkBuffers.every((b: Buffer) => b.length > 44 && b.subarray(0, 4).toString() === 'RIFF')) {
                        const header = Buffer.from(chunkBuffers[0].subarray(0, 44));
                        const dataChunks = chunkBuffers.map((b: Buffer) => b.subarray(44));
                        const totalDataLen = dataChunks.reduce((acc: number, c: Buffer) => acc + c.length, 0);
                        header.writeUInt32LE(totalDataLen + 36, 4);
                        header.writeUInt32LE(totalDataLen, 40);
                        finalBuffer = Buffer.concat([header, ...dataChunks]);
                    } else {
                        finalBuffer = Buffer.concat(chunkBuffers);
                    }

                    const optimizedBuffer = speedUpAndBoostAudio(finalBuffer);
                    console.log(`[TTS_GEMINI_38_SUCCESS] Generated stitched voiceover using Gemini 3.8 Flash TTS (${voice}, speed: ${geminiSpeed}x, vol: ${geminiVolume}x) for post ${postId} (Bytes: ${optimizedBuffer.length})`);
                    return optimizedBuffer;
                } catch (geminiErr: any) {
                    console.warn(`[TTS_GEMINI_38_WARNING] Gemini 3.8 Flash TTS failed: ${geminiErr.message}`);
                }
                return null;
            };

            // 🛡️ 3. Google Cloud Text-to-Speech (Chirp 3 HD Studio Safety Net)
            const synthesizeWithGoogleCloudTTS = async (): Promise<Buffer | null> => {
                console.log(`[TTS_CHIRP3] Synthesizing safety fallback with Google Cloud Chirp 3 HD for post ${postId}...`);
                const { GoogleAuth } = require('google-auth-library');
                const ttsAuth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
                const authClient = await ttsAuth.getClient();
                const accessToken = (await authClient.getAccessToken()).token;

                // Sanitize XML characters
                let xmlText = baseText.replace(/&/g, '&amp;')
                                      .replace(/</g, '&lt;')
                                      .replace(/>/g, '&gt;')
                                      .replace(/"/g, '&quot;')
                                      .replace(/'/g, '&apos;');

                let processedText = xmlText.replace(/,\s*,+/g, ',')
                                           .replace(/,\s*\./g, '.')
                                           .replace(/,\s*/g, ', ')
                                           .replace(/\.\s*/g, '. ')
                                           .replace(/\[\[STRESS\]\](.*?)\[\[\/STRESS\]\]/g, '$1');

                // Pitch shift (-1.8st), rate 1.30, volume +6dB for authoritative news tone
                const voiceCandidatesByLocale: Record<string, [string, string, string]> = {
                    'te-IN': ['te-IN-Chirp3-HD-Kore', 'te-IN-Neural2-A', 'te-IN-Standard-A'],
                    'hi-IN': ['hi-IN-Chirp3-HD-Kore', 'hi-IN-Neural2-A', 'hi-IN-Standard-A'],
                    'pa-IN': ['pa-IN-Chirp3-HD-Kore', 'pa-IN-Standard-A', 'pa-IN-Standard-C'],
                    'gu-IN': ['gu-IN-Chirp3-HD-Kore', 'gu-IN-Standard-A', 'gu-IN-Standard-C'],
                    'en-IN': ['en-IN-Chirp3-HD-Kore', 'en-IN-Neural2-A', 'en-IN-Standard-A'],
                };
                const [primaryCloudVoice, secondaryCloudVoice, standardCloudVoice] =
                    voiceCandidatesByLocale[ttsLocale] || voiceCandidatesByLocale['te-IN'];
                let selectedVoice = data.voiceModel || primaryCloudVoice;
                const ssml = `<speak><prosody rate="1.30" pitch="-1.8st" volume="+6dB">${processedText}</prosody></speak>`;

                console.log(`[TTS_CHIRP_REQUEST] postId: ${postId}, locale: ${ttsLocale}, voice: ${selectedVoice}`);

                let ttsRes = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
                    body: JSON.stringify({
                        input: { ssml: ssml },
                        voice: { languageCode: ttsLocale, name: selectedVoice },
                        audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 48000 }
                    })
                });

                let ttsData: any = await ttsRes.json();

                // Fallback to secondary voice
                if (!ttsData.audioContent) {
                    console.warn(`[TTS_WARNING] Voice ${selectedVoice} failed. Trying secondary voice (${secondaryCloudVoice})...`);
                    selectedVoice = secondaryCloudVoice;
                    ttsRes = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
                        body: JSON.stringify({
                            input: { ssml: ssml },
                            voice: { languageCode: ttsLocale, name: selectedVoice },
                            audioConfig: { audioEncoding: 'MP3', sampleRateHertz: 48000 }
                        })
                    });
                    ttsData = await ttsRes.json();
                }

                if (!ttsData.audioContent) {
                    console.warn(`[TTS_WARNING] ${secondaryCloudVoice} failed. Trying Standard voice (${standardCloudVoice})...`);
                    selectedVoice = standardCloudVoice;
                    ttsRes = await fetch(`https://texttospeech.googleapis.com/v1/text:synthesize`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${accessToken}` },
                        body: JSON.stringify({
                            input: { ssml: ssml },
                            voice: { languageCode: ttsLocale, name: selectedVoice },
                            audioConfig: { audioEncoding: 'MP3' }
                        })
                    });
                    ttsData = await ttsRes.json();
                }

                if (ttsData.audioContent) {
                    console.log(`[TTS_CHIRP_SUCCESS] Generated voiceover using Google Chirp/Neural2 (${selectedVoice}) for post ${postId}`);
                    return Buffer.from(ttsData.audioContent, 'base64');
                }
                return null;
            };

            // Order of Execution:
            if (primaryProvider === "sarvam") {
                audioBuffer = await synthesizeWithSarvam();
                if (!audioBuffer) {
                    console.log(`[TTS_CASCADE] Sarvam AI failed. Cascading to Gemini 3.8 Flash TTS...`);
                    audioBuffer = await synthesizeWithGemini38TTS();
                }
                if (!audioBuffer) {
                    console.log(`[TTS_CASCADE] Gemini 3.8 Flash TTS failed. Cascading to Google Cloud Chirp 3 HD...`);
                    audioBuffer = await synthesizeWithGoogleCloudTTS();
                }
            } else {
                // Default: Gemini 3.8 Flash TTS as Primary
                audioBuffer = await synthesizeWithGemini38TTS();
                if (!audioBuffer) {
                    console.log(`[TTS_CASCADE] Gemini 3.8 Flash TTS failed. Cascading to Sarvam AI Bulbul V4...`);
                    audioBuffer = await synthesizeWithSarvam();
                }
                if (!audioBuffer) {
                    console.log(`[TTS_CASCADE] Sarvam AI failed. Cascading to Google Cloud Chirp 3 HD...`);
                    audioBuffer = await synthesizeWithGoogleCloudTTS();
                }
            }

            if (!audioBuffer) throw new Error(`TTS failed across all engines (Gemini 3.8 TTS, Sarvam Bulbul V4, Chirp 3 HD) for post ${postId}`);

            fs.writeFileSync(audioPath, audioBuffer);

            const logoPath = path.join(process.cwd(), 'assets', 'logo.png');
            const hasLogo = fs.existsSync(logoPath);

            const ensureVideoTemplate = async (fileName: string): Promise<string | null> => {
                const localPath = path.join(process.cwd(), 'assets', fileName);
                if (fs.existsSync(localPath) && fs.statSync(localPath).size > 0) {
                    return localPath;
                }
                const tmpDir = path.join(os.tmpdir(), 'assets');
                if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
                const tmpPath = path.join(tmpDir, fileName);
                if (fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 0) {
                    return tmpPath;
                }
                try {
                    console.log(`[VIDEO_TEMPLATE] Downloading ${fileName} from Storage assets/templates/...`);
                    const bucket = admin.storage().bucket();
                    await bucket.file(`assets/templates/${fileName}`).download({ destination: tmpPath });
                    if (fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 0) {
                        console.log(`[VIDEO_TEMPLATE] Successfully downloaded & cached ${fileName} (${(fs.statSync(tmpPath).size / 1024 / 1024).toFixed(2)} MB)`);
                        return tmpPath;
                    }
                } catch (err: any) {
                    console.warn(`[VIDEO_TEMPLATE_WARN] Could not fetch ${fileName} from Storage:`, err.message);
                }
                return null;
            };

            const renderVideoWithFFmpeg = async () => {
                const runPass = (isSimpleFallback: boolean) => new Promise(async (resolve, reject) => {
                    let logoWidth = 99;
                    let hasAudioStream = false;
                    let audioChannels = 2;
                    let videoWidth = 720;
                    let videoHeight = 1280;

                    try {
                        const { execSync } = require('child_process');
                        const ffprobeStatic = require('ffprobe-static');
                        const probeOutput = execSync(`"${ffprobeStatic.path}" -v error -select_streams v:0 -show_entries stream=width,height -of csv=s=x:p=0 "${videoPath}"`).toString().trim();
                        const parts = probeOutput.split('x');
                        videoWidth = parseInt(parts[0]) || 720;
                        videoHeight = parseInt(parts[1]) || 1280;

                        if (videoWidth <= 450) logoWidth = 54;
                        else if (videoWidth <= 950) logoWidth = 99;
                        else logoWidth = 144;

                        const audioProbe = execSync(`"${ffprobeStatic.path}" -v error -select_streams a:0 -show_entries stream=channels -of csv=s=x:p=0 "${videoPath}"`).toString().trim();
                        hasAudioStream = audioProbe.length > 0;
                        if (hasAudioStream) {
                            audioChannels = parseInt(audioProbe) || 2;
                        }
                    } catch (e) {}

                    let cmd = ffmpeg(videoPath).input(audioPath);

                    if (isSimpleFallback) {
                        console.log(`[VIDEO_PROC_FALLBACK] Executing resilient simple muxing for ${postId}...`);
                        if (hasLogo) {
                            cmd.input(logoPath);
                            const simpleFilter: any[] = [
                                { filter: 'scale', options: `${logoWidth}:-2`, inputs: '2:v', outputs: 'logo' },
                                { filter: 'overlay', options: 'W-w-25:25', inputs: ['0:v', 'logo'], outputs: 'vf_logo' }
                            ];
                            if (appliedBlurRanges && appliedBlurRanges.length > 0) {
                                const enableExpr = appliedBlurRanges.map(r => `between(t,${r.start.toFixed(1)},${r.end.toFixed(1)})`).join('+');
                                simpleFilter.push({ filter: 'boxblur', options: `30:enable='${enableExpr}'`, inputs: 'vf_logo', outputs: 'vf' });
                            } else {
                                simpleFilter.push({ filter: 'null', inputs: 'vf_logo', outputs: 'vf' });
                            }
                            cmd.complexFilter(simpleFilter)
                                .outputOptions(['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-map', '[vf]', '-map', '1:a:0', '-ar', '44100', '-ac', '2', '-shortest'])
                                .save(outputPath)
                                .on('end', () => resolve(true))
                                .on('error', (err: any) => reject(err));
                        } else {
                            if (appliedBlurRanges && appliedBlurRanges.length > 0) {
                                const enableExpr = appliedBlurRanges.map(r => `between(t,${r.start.toFixed(1)},${r.end.toFixed(1)})`).join('+');
                                cmd.complexFilter([{ filter: 'boxblur', options: `30:enable='${enableExpr}'`, inputs: '0:v:0', outputs: 'vf' }])
                                    .outputOptions(['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-map', '[vf]', '-map', '1:a:0', '-shortest'])
                                    .save(outputPath)
                                    .on('end', () => resolve(true))
                                    .on('error', (err: any) => reject(err));
                            } else {
                                cmd.outputOptions(['-c:v', 'copy', '-c:a', 'aac', '-map', '0:v:0', '-map', '1:a:0', '-shortest'])
                                    .save(outputPath)
                                    .on('end', () => resolve(true))
                                    .on('error', (err: any) => reject(err));
                            }
                        }
                        return;
                    }

                    const isVertical = videoHeight > videoWidth;
                    const introFileName = isVertical ? 'YouTube_intro_BBC_style_9_16.mp4' : 'YouTube_channel_intro_16_9.mp4';
                    const outroFileName = isVertical ? 'alfanews_outro_like_share_9_16.mp4' : 'alfanews_outro_like_share_16_9.mp4';

                    const [introPath, outroPath] = await Promise.all([
                        ensureVideoTemplate(introFileName),
                        ensureVideoTemplate(outroFileName)
                    ]);
                    const hasIntro = !!introPath && fs.existsSync(introPath);
                    const hasOutro = !!outroPath && fs.existsSync(outroPath);

                    console.log(`[VIDEO_PROC] Res: ${videoWidth}x${videoHeight}, Vertical: ${isVertical}, HasIntro: ${hasIntro}, HasOutro: ${hasOutro}`);

                    let logoInputIdx = -1;
                    let introInputIdx = -1;
                    let outroInputIdx = -1;
                    let currentIdx = 2;

                    if (hasLogo) {
                        cmd.input(logoPath);
                        logoInputIdx = currentIdx++;
                    }
                    if (hasIntro && introPath) {
                        cmd.input(introPath);
                        introInputIdx = currentIdx++;
                    }
                    if (hasOutro && outroPath) {
                        cmd.input(outroPath);
                        outroInputIdx = currentIdx++;
                    }

                    const filterGraph: any[] = [];

                    // 1. Logo Watermark Overlay
                    if (hasLogo && logoInputIdx !== -1) {
                        filterGraph.push({ filter: 'scale', options: `${logoWidth}:-2`, inputs: `${logoInputIdx}:v`, outputs: 'logo' });
                        filterGraph.push({ filter: 'overlay', options: 'W-w-25:25', inputs: ['0:v', 'logo'], outputs: 'vlogo_raw' });
                    } else {
                        filterGraph.push({ filter: 'null', inputs: '0:v', outputs: 'vlogo_raw' });
                    }

                    // 1.1 Apply Timeline Full-Screen Blur for graphic/sensitive scenes if flagged (Option A)
                    let mainVideoLabel = 'vlogo_raw';
                    if (appliedBlurRanges && appliedBlurRanges.length > 0) {
                        const enableExpr = appliedBlurRanges.map(r => `between(t,${r.start.toFixed(1)},${r.end.toFixed(1)})`).join('+');
                        console.log(`[FFMPEG_TIMELINE_BLUR] Injecting boxblur=30 with timeline enable: ${enableExpr}`);
                        filterGraph.push({
                            filter: 'boxblur',
                            options: `30:enable='${enableExpr}'`,
                            inputs: 'vlogo_raw',
                            outputs: 'vblurred'
                        });
                        mainVideoLabel = 'vblurred';
                    }

                    // 2. Audio Processing (Voiceover TTS + Muted/Ducked Original Video Audio)
                    let mainAudioLabel = 'outa';
                    if (hasAudioStream) {
                        let ttsDuration = 0;
                        try {
                            const { execSync } = require('child_process');
                            const ffprobeStatic = require('ffprobe-static');
                            const ttsProbe = execSync(`"${ffprobeStatic.path}" -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${audioPath}"`).toString().trim();
                            ttsDuration = parseFloat(ttsProbe) || 0;
                        } catch (e) {}

                        filterGraph.push({
                            filter: 'volume',
                            options: { volume: `if(gte(t,${ttsDuration}),1,0)`, eval: 'frame' },
                            inputs: '0:a',
                            outputs: 'ducked_raw'
                        });

                        if (audioChannels === 1) {
                            filterGraph.push({ filter: 'pan', options: 'stereo|c0=c0|c1=c0', inputs: 'ducked_raw', outputs: 'ducked_stereo' });
                            filterGraph.push({ filter: 'aformat', options: { sample_fmts: 'fltp', sample_rates: 44100, channel_layouts: 'stereo' }, inputs: 'ducked_stereo', outputs: 'ducked' });
                        } else {
                            filterGraph.push({ filter: 'aformat', options: { sample_fmts: 'fltp', sample_rates: 44100, channel_layouts: 'stereo' }, inputs: 'ducked_raw', outputs: 'ducked' });
                        }

                        filterGraph.push({ filter: 'volume', options: 2.0, inputs: '1:a', outputs: 'tts_vol' });
                        filterGraph.push({ filter: 'aformat', options: { sample_fmts: 'fltp', sample_rates: 44100, channel_layouts: 'stereo' }, inputs: 'tts_vol', outputs: 'enhanced_tts' });
                        filterGraph.push({ filter: 'amix', options: { inputs: 2, duration: 'longest', dropout_transition: 0, normalize: 0 }, inputs: ['ducked', 'enhanced_tts'], outputs: 'outa' });
                    } else {
                        filterGraph.push({ filter: 'volume', options: 2.0, inputs: '1:a', outputs: 'tts_vol' });
                        filterGraph.push({ filter: 'aformat', options: { sample_fmts: 'fltp', sample_rates: 44100, channel_layouts: 'stereo' }, inputs: 'tts_vol', outputs: 'enhanced_tts' });
                        mainAudioLabel = 'enhanced_tts';
                    }

                    // 3. Intro + Main Video + Outro Concatenation (Single Pass)
                    if (hasIntro && hasOutro && introInputIdx !== -1 && outroInputIdx !== -1) {
                        const targetW = isVertical ? 1080 : 1920;
                        const targetH = isVertical ? 1920 : 1080;
                        const scalePadOpt = `${targetW}:${targetH}:force_original_aspect_ratio=decrease,pad=${targetW}:${targetH}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p`;

                        filterGraph.push({ filter: 'scale', options: scalePadOpt, inputs: `${introInputIdx}:v`, outputs: 'vintro' });
                        filterGraph.push({ filter: 'scale', options: scalePadOpt, inputs: mainVideoLabel, outputs: 'vmain' });
                        filterGraph.push({ filter: 'scale', options: scalePadOpt, inputs: `${outroInputIdx}:v`, outputs: 'voutro' });

                        filterGraph.push({ filter: 'aformat', options: { sample_fmts: 'fltp', sample_rates: 44100, channel_layouts: 'stereo' }, inputs: `${introInputIdx}:a`, outputs: 'aintro' });
                        filterGraph.push({ filter: 'aformat', options: { sample_fmts: 'fltp', sample_rates: 44100, channel_layouts: 'stereo' }, inputs: mainAudioLabel, outputs: 'amain' });
                        filterGraph.push({ filter: 'aformat', options: { sample_fmts: 'fltp', sample_rates: 44100, channel_layouts: 'stereo' }, inputs: `${outroInputIdx}:a`, outputs: 'aoutro' });

                        filterGraph.push({
                            filter: 'concat',
                            options: { n: 3, v: 1, a: 1 },
                            inputs: ['vintro', 'aintro', 'vmain', 'amain', 'voutro', 'aoutro'],
                            outputs: ['vf', 'outa_final']
                        });

                        cmd.complexFilter(filterGraph)
                            .outputOptions(['-c:v', 'libx264', '-preset', 'ultrafast', '-map', '[vf]', '-map', '[outa_final]', '-ar', '44100', '-ac', '2'])
                            .save(outputPath)
                            .on('end', () => resolve(true))
                            .on('error', (err: any) => reject(err));
                    } else {
                        filterGraph.push({ filter: 'format', options: 'yuv420p', inputs: mainVideoLabel, outputs: 'vf' });
                        cmd.complexFilter(filterGraph)
                            .outputOptions(['-c:v', 'libx264', '-preset', 'ultrafast', '-map', '[vf]', '-map', `[${mainAudioLabel}]`, '-ar', '44100', '-ac', '2'])
                            .save(outputPath)
                            .on('end', () => resolve(true))
                            .on('error', (err: any) => reject(err));
                    }
                });

                try {
                    await runPass(false);
                } catch (complexErr: any) {
                    console.warn(`[FFMPEG_WARN] Complex filtergraph failed for ${postId} (${complexErr.message}). Retrying with resilient simple muxing.`);
                    if (fs.existsSync(outputPath)) {
                        try { fs.unlinkSync(outputPath); } catch (e) {}
                    }
                    await runPass(true);
                }
            };

            await renderVideoWithFFmpeg();

            // Final pre-upload safety check
            if (data.isSafeForYouTube === false && appliedBlurRanges.length === 0) {
                throw new Error("Pre-upload abort: Video is marked isSafeForYouTube === false");
            }

            if (appliedBlurRanges.length > 0) {
                description += `${edCopy.blurredNote}\n\n`;
            }

            const ytSettings = await db.collection('settings').doc('youtube').get();
            const refreshToken = ytSettings.exists ? ytSettings.data()?.refreshToken : process.env.YOUTUBE_REFRESH_TOKEN;
            if (!refreshToken) throw new Error("YouTube Refresh Token missing");

            const { google } = require('googleapis');
            const ytAuth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
            ytAuth.setCredentials({ refresh_token: refreshToken });
            const youtube = google.youtube({ version: 'v3', auth: ytAuth });
            const ytRes = await youtube.videos.insert({
                part: ['snippet', 'status'],
                notifySubscribers: false,
                requestBody: { snippet: { title: (getLocalizedField(data.headline, pipelineLang) || "Alfa News").substring(0, 100), description, categoryId: '25' }, status: { privacyStatus: 'public' } },
                media: { body: fs.createReadStream(outputPath) },
            });

            const ytVideoId = ytRes.data.id;
            const ytThumbnail = `https://img.youtube.com/vi/${ytVideoId}/hqdefault.jpg`;

            // 📂 Organize uploaded video into State+Language and District playlists (non-blocking)
            let playlistAssignRes: Awaited<ReturnType<typeof assignVideoToGeoPlaylists>> | null = null;
            if (ytVideoId) {
                try {
                    const mergedPostData = { ...data, ...latestData };
                    let reporterProfileForPlaylist: any = null;
                    if (((!mergedPostData.state && !mergedPostData.stateCode) || !mergedPostData.district) &&
                        originalReporterId && originalReporterId !== 'ALFA_DESK' && !String(originalReporterId).startsWith('BOT_')) {
                        const repSnap = await db.collection('users').doc(String(originalReporterId)).get().catch(() => null);
                        if (repSnap?.exists) reporterProfileForPlaylist = repSnap.data();
                    }
                    playlistAssignRes = await assignVideoToGeoPlaylists({
                        youtube,
                        videoId: ytVideoId,
                        postData: mergedPostData,
                        fallbackLang: pipelineLang,
                        collectionName: targetCol,
                        reporterProfile: reporterProfileForPlaylist,
                        existingPlaylistIds: mergedPostData.youtubePlaylistIds,
                        db
                    });
                    if (playlistAssignRes.insufficientPermissions) {
                        console.warn(`[YOUTUBE_PLAYLIST_SCOPE_WARN] ${targetCol}/${postId}: OAuth token missing playlist scope. Re-authorize via youtubeAuthStart.`);
                    } else if (playlistAssignRes.errors.length > 0) {
                        console.warn(`[YOUTUBE_PLAYLIST_WARN] ${targetCol}/${postId}:`, playlistAssignRes.errors.join('; '));
                    } else if (playlistAssignRes.playlistNames.length > 0) {
                        console.log(`[YOUTUBE_PLAYLIST_OK] ${targetCol}/${postId} (${ytVideoId}) -> [${playlistAssignRes.playlistNames.join(', ')}]`);
                    }
                } catch (plErr: any) {
                    console.warn(`[YOUTUBE_PLAYLIST_ERR] ${targetCol}/${postId}: ${plErr?.message || plErr}`);
                }
            }

            // ✅ CRITICAL COST OPTIMIZATION: Delete raw heavy MP4 from Firebase Storage
            if (videoUrl && videoUrl.includes('firebasestorage.googleapis.com')) {
                try {
                    const decodedUrl = decodeURIComponent(videoUrl);
                    const pathParts = decodedUrl.split('/o/');
                    if (pathParts.length >= 2) {
                        const rawStoragePath = pathParts[1].split('?')[0];
                        console.log(`[STORAGE_CLEANUP] Deleting uploaded raw video from storage: ${rawStoragePath}`);
                        await admin.storage().bucket().file(rawStoragePath).delete();
                    }
                } catch (delErr: any) {
                    console.warn(`[STORAGE_CLEANUP_WARN] Could not delete raw video: ${delErr.message}`);
                }
            }

            const updateDocPayload: any = {
                youtubeUrl: `https://www.youtube.com/watch?v=${ytVideoId}`,
                mediaUrl: ytThumbnail,
                mediaUrls: [ytThumbnail],
                thumbnailUrl: ytThumbnail,
                videoProcessed: true,
                status: "published",
                approved: true,
                ...(playlistAssignRes && playlistAssignRes.playlistIds.length > 0 ? {
                    youtubePlaylistsAssigned: playlistAssignRes.assigned,
                    youtubePlaylistIds: playlistAssignRes.playlistIds,
                    youtubePlaylistNames: playlistAssignRes.playlistNames
                } : {})
            };
            if (appliedBlurRanges.length > 0) {
                updateDocPayload.videoBlurred = true;
                updateDocPayload.blurRanges = appliedBlurRanges;
            }
            await db.collection(targetCol).doc(postId).update(updateDocPayload);

            // Award points to ORIGINAL reporter for video publication
            if (isReporter && originalReporterId) {
                const freshDoc = await db.collection(targetCol).doc(postId).get();
                const freshData = freshDoc.data();
                const points = calculateIncentivePoints(true, freshData?.qualitySignals);

                await awardPointsToReporter(originalReporterId, points);
                await recordApprovedNewsForReporter(postId, {
                    ...freshData,
                    approved: true,
                    status: "published",
                    isReporter: true,
                    originalReporterId
                }, targetCol);
                await notifyReporter(originalReporterId, postId, getLocalizedField(data.headline, pipelineLang) || "", 'SUCCESS');
            }
        } catch (err: any) {
            const currentVideoRetries = (latestData?.videoRetryCount || 0) + 1;
            const errMsg = String(err?.message || "");
            const nonRetryable = isNonRetryableVideoError(errMsg);
            const canRetry = !nonRetryable && currentVideoRetries < 2;

            console.error(`[VIDEO_ERR] ${targetCol}/${postId}: ${errMsg}. ${nonRetryable ? 'Non-retryable media error; aborting retries.' : `Video retry attempt: ${currentVideoRetries}/2.`}`);
            
            // Clean up raw storage file on permanent failure to prevent storage accumulation
            if (!canRetry && videoUrl && videoUrl.includes('firebasestorage.googleapis.com')) {
                try {
                    const decodedUrl = decodeURIComponent(videoUrl);
                    const pathParts = decodedUrl.split('/o/');
                    if (pathParts.length >= 2) {
                        const rawStoragePath = pathParts[1].split('?')[0];
                        await admin.storage().bucket().file(rawStoragePath).delete();
                    }
                } catch (delErr: any) {}
            }

            await db.collection(targetCol).doc(postId).update({
                status: canRetry ? "PENDING_YOUTUBE_RETRY" : "FAILED_YOUTUBE_UPLOAD",
                approved: false,
                videoProcessed: false,
                videoRetryCount: currentVideoRetries,
                processingError: err.message,
                failedAt: admin.firestore.FieldValue.serverTimestamp()
            });

            if (!canRetry && originalReporterId) {
                await notifyReporter(
                    originalReporterId,
                    postId,
                    getLocalizedField(data.headline, pipelineLang) || edCopy.videoLabel,
                    'INTERNAL_ERROR',
                    "",
                    `${edCopy.genericError} (${err.message})`
                );
            }
        } finally {
            [videoPath, audioPath, outputPath].forEach(p => { 
                if (p && fs.existsSync(p)) {
                    try { fs.unlinkSync(p); } catch (e) {}
                } 
            });
        }
    }
}

/**
 * 6.2c New News Document Trigger (onDocumentCreated ONLY — ZERO fires on updates or cleanupOldNews deletes!).
 */
export const onNewsPostCreated = onDocumentCreated({
    document: "news/{postId}",
    region: REGION,
    secrets: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"],
    memory: "1GiB",
    cpu: 1,
    timeoutSeconds: 540,
    maxInstances: 5
}, async (event) => {
    const snapshot = event.data;
    if (!snapshot || !snapshot.exists) return;
    const postId = event.params.postId;
    const data: any = snapshot.data();

    // Pre-approved creations (e.g., VPS scraper or direct publish): dispatch approval side-effects once and exit.
    if (data?.approved === true && !data?.forceReprocess) {
        await processNewsPostUpdateTransition(postId, undefined, data);
        return;
    }

    await runNewsPostPipeline(postId, data, {});
});

/**
 * 6.2d Dedicated Queue Trigger for Phase 2 YouTube Video Uploads & Explicit Reprocessing.
 * Fires ONLY on newly created docs in `news_processing_queue/{jobId}` and deletes the job doc in `finally`,
 * preventing any loop or trigger storm on the main `news` collection.
 */
export const onNewsReprocessRequested = onDocumentCreated({
    document: `${NEWS_PROCESSING_QUEUE_COLLECTION}/{jobId}`,
    region: REGION,
    secrets: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"],
    memory: "2GiB",
    timeoutSeconds: 540,
    maxInstances: 3
}, async (event) => {
    const jobSnap = event.data;
    if (!jobSnap || !jobSnap.exists) return;

    const jobData: any = jobSnap.data() || {};
    const postId = String(jobData.postId || "").trim();
    const rawCol = String(jobData.collectionName || "news").trim();
    const targetCol: NewsCollectionName = (ALL_NEWS_COLLECTIONS as readonly string[]).includes(rawCol)
        ? (rawCol as NewsCollectionName)
        : "news";
    const phase = (jobData.phase === "VIDEO" ? "VIDEO" : "REPROCESS") as "VIDEO" | "REPROCESS";
    const forceReprocess = jobData.forceReprocess === true;

    try {
        if (!postId) return;
        const newsSnap = await db.collection(targetCol).doc(postId).get();
        if (!newsSnap.exists) {
            console.log(`[QUEUE_SKIP] News post ${targetCol}/${postId} no longer exists.`);
            return;
        }
        await runNewsPostPipeline(postId, newsSnap.data(), {}, {
            forceReprocess,
            fromQueuePhase: phase,
            collectionName: targetCol
        });
    } finally {
        // Always clean up queue doc so collection stays empty and retries can enqueue cleanly later
        await jobSnap.ref.delete().catch((delErr: any) => {
            console.warn(`[QUEUE_CLEANUP_WARN] Could not delete queue job ${event.params.jobId}:`, delErr?.message);
        });
    }
});

/**
 * 6.3 Scheduled Auto-Retry for Failed / Unprocessed Reporter News
 * Scans for reporter submissions that failed, remained pending, or were published raw via fallback,
 * and triggers automated AI reprocessing.
 */
export async function runReprocessFailedAndUnprocessedNews(hoursLookback: number = 24): Promise<{ totalScanned: number, reprocessedCount: number, items: any[] }> {
    console.log(`[AUTO_RETRY] Starting scan for failed/unprocessed reporter news (lookback: ${hoursLookback} hours)...`);
    const lookbackTime = new Date(Date.now() - hoursLookback * 60 * 60 * 1000);

    try {
        let totalScanned = 0;
        let totalReprocessed = 0;
        const items: any[] = [];

        // Cost safeguard: scan only legacy 'news' + currently enabled expansion collections
        let collectionsToScan: NewsCollectionName[] = ['news'];
        try {
            const msCfg = await loadMultiStateConfig(db);
            const enabledSet = new Set<NewsCollectionName>(['news']);
            for (const lang of (msCfg.enabledLanguages || [])) {
                const col = lang === 'te' ? 'news' : (`news_${lang}` as NewsCollectionName);
                if ((ALL_NEWS_COLLECTIONS as string[]).includes(col)) {
                    enabledSet.add(col);
                }
            }
            collectionsToScan = Array.from(enabledSet);
        } catch {
            collectionsToScan = ALL_NEWS_COLLECTIONS;
        }

        for (const colName of collectionsToScan) {
            const lookbackTs = admin.firestore.Timestamp.fromDate(lookbackTime);
            let snapshot: admin.firestore.QuerySnapshot;
            try {
                snapshot = await db.collection(colName)
                    .where('isReporter', '==', true)
                    .where('timestamp', '>=', lookbackTs)
                    .orderBy('timestamp', 'desc')
                    .limit(60)
                    .get();
            } catch (indexErr: any) {
                // Fallback for collections whose composite index is (isReporter, approved, timestamp)
                snapshot = await db.collection(colName)
                    .where('isReporter', '==', true)
                    .where('approved', '==', false)
                    .where('timestamp', '>=', lookbackTs)
                    .orderBy('timestamp', 'desc')
                    .limit(60)
                    .get();
            }
            totalScanned += snapshot.size;

            // 0. Auto-recover posts falsely marked REJECTED due to approval remarks
            for (const doc of snapshot.docs) {
                const d = doc.data();
                const status = (d.status || "").toUpperCase();
                if (status === "REJECTED" && isApprovalRemark(d.rejectionReason)) {
                    const hlPreview = d.headline?.telugu || d.headline?.local || d.headline?.hi || d.headline?.pa || d.headline?.gu || d.headline?.english || 'Untitled';
                    console.log(`[AUTO_RETRY] Recovering falsely rejected post: ${colName}/${doc.id} ("${hlPreview}"). Old reason: ${d.rejectionReason}`);
                    const mTypes = (d.mediaTypes || []).map((t: string) => t.toUpperCase());
                    const hasVideo = mTypes.includes('VIDEO') || d.mediaType?.toUpperCase() === 'VIDEO';
                    const targetStatus = hasVideo && !d.videoProcessed ? "PROCESSING_VIDEO" : "PUBLISHED";
                    const targetApproved = targetStatus === "PUBLISHED";

                    await db.collection(colName).doc(doc.id).update({
                        status: targetStatus,
                        approved: targetApproved,
                        rejectionReason: admin.firestore.FieldValue.delete(),
                        recoveredAt: admin.firestore.FieldValue.serverTimestamp()
                    });
                    if (targetStatus === "PROCESSING_VIDEO") {
                        await enqueueNewsProcessing(doc.id, "VIDEO", "RECOVERED_VIDEO", false, colName);
                    }

                    if (targetApproved && d.reporter?.id && !d.pointsAwarded && !d.isCitizen && d.reporter?.name !== "సిటిజెన్ పోస్ట్") {
                        try {
                            await db.collection('users').doc(d.reporter.id).update({
                                points: admin.firestore.FieldValue.increment(10)
                            });
                            await db.collection(colName).doc(doc.id).update({ pointsAwarded: true });
                            console.log(`[RECOVER_POINTS] Credited 10 points to reporter ${d.reporter.id} for post ${colName}/${doc.id}`);
                        } catch (pe: any) {
                            console.warn(`[RECOVER_POINTS_ERR] Could not credit points: ${pe.message}`);
                        }
                    }
                }
            }

            const retryCandidates = snapshot.docs.filter(doc => {
                const d = doc.data();
                const status = (d.status || "").toUpperCase();
                const isReporter = d.isReporter === true || (d.reporter?.id && !d.isCitizen && d.reporter?.name !== "సిటిజెన్ పోస్ట్");
                if (!isReporter) return false;

                // If already processed by AI successfully and approved, do NOT retry!
                if (d.approved === true && d.aiProcessed === true) return false;

                // 1. Loop prevention: Strictly retry at most ONCE (reprocessCount >= 1 prevents any endless loop)
                if ((d.reprocessCount || 0) >= 1) return false;

                // 2. Filter real policy rejections and verified duplicates
                const isRealPolicyRejection = status === "REJECTED" && !d.isDuplicate && !isApprovalRemark(d.rejectionReason);
                const isRealDuplicate = d.isDuplicate === true && !!d.duplicateOfPostId;
                if (isRealPolicyRejection || isRealDuplicate) return false;

                // 3. 30-Minute Grace Period: Wait at least 30 minutes after failure/creation before auto-retrying
                const failedTime = d.failedAt?.toMillis ? d.failedAt.toMillis() : (d.lastUpdated?.toMillis ? d.lastUpdated.toMillis() : (d.timestamp?.toMillis ? d.timestamp.toMillis() : 0));
                const ageMinutes = failedTime > 0 ? (Date.now() - failedTime) / (60 * 1000) : 999;
                if (status === "FAILED" && ageMinutes < 30) {
                    // Must wait at least 30 minutes before automatic retry
                    return false;
                }

                // 4. Check for AI failure, stuck pending, false duplicate, or published raw without AI (fallback)
                const isFallbackPublished = (status === "PUBLISHED" || d.approved === true) && d.aiProcessed !== true;
                const isFalseDuplicate = (status === "REJECTED" || d.isDuplicate === true) && !d.duplicateOfPostId;
                const isFailedOrPendingAI = (status === "FAILED" || (status === "PENDING" && d.aiProcessed !== true) || status === "REVIEWING_CONTENT" || isFalseDuplicate || isFallbackPublished);

                // 5. Check for stuck video posts (PENDING_YOUTUBE_RETRY or interrupted video processing)
                const mTypes = (d.mediaTypes || []).map((t: string) => t.toUpperCase());
                const hasVideo = mTypes.includes('VIDEO') || d.mediaType?.toUpperCase() === 'VIDEO';
                const isStuckVideo = hasVideo && (status === "PENDING_YOUTUBE_RETRY" || status === "PROCESSING_VIDEO" || status === "PROCESSING_VIDEO_START") && d.videoProcessed !== true;

                return isFailedOrPendingAI || isStuckVideo;
            });

            console.log(`[AUTO_RETRY] Collection ${colName}: found ${retryCandidates.length} failed/unprocessed reporter posts to retry.`);
            totalReprocessed += retryCandidates.length;

            for (const doc of retryCandidates) {
                const postId = doc.id;
                const data = doc.data();
                const mTypes = (data.mediaTypes || []).map((t: string) => t.toUpperCase());
                const hasVideo = mTypes.includes('VIDEO') || data.mediaType?.toUpperCase() === 'VIDEO';
                const targetStatus = (data.aiProcessed && hasVideo) ? "PROCESSING_VIDEO" : "PENDING";
                const hlText = data.headline?.telugu || data.headline?.local || data.headline?.hi || data.headline?.pa || data.headline?.gu || data.headline?.english || (typeof data.headline === 'string' ? data.headline : 'Untitled');

                console.log(`[AUTO_RETRY] Retrying post: ${colName}/${postId} (${hlText}) -> Target: ${targetStatus}, Attempts: ${(data.reprocessCount || 0) + 1}/3`);

                await db.collection(colName).doc(postId).update({
                    status: targetStatus,
                    forceReprocess: true,
                    reprocessCount: admin.firestore.FieldValue.increment(1),
                    lastReprocessAttempt: admin.firestore.FieldValue.serverTimestamp()
                });
                const queuePhase = (data.aiProcessed && targetStatus === "PROCESSING_VIDEO") ? "VIDEO" : "REPROCESS";
                await enqueueNewsProcessing(postId, queuePhase, "AUTO_RETRY", true, colName);

                items.push({
                    id: postId,
                    collectionName: colName,
                    headline: hlText,
                    previousStatus: data.status,
                    aiProcessed: data.aiProcessed,
                    targetStatus,
                    attempts: (data.reprocessCount || 0) + 1
                });
            }
        }

        return {
            totalScanned,
            reprocessedCount: totalReprocessed,
            items
        };
    } catch (err: any) {
        console.error("[AUTO_RETRY_ERR] Error during reprocess scan:", err.message);
        throw err;
    }
}

export const scheduleReprocessFailedReporterNews = onSchedule({
    schedule: "0 7,9,11,13,15,17,19,21,23 * * *",
    timeZone: "Asia/Kolkata",
    memory: "512MiB",
    timeoutSeconds: 180,
    region: REGION
}, async (event) => {
    try {
        await runReprocessFailedAndUnprocessedNews(3);
    } catch (e: any) {
        console.error("[SCHEDULE_REPROCESS_FAILED_ERR]", e.message);
    }
});

async function verifyAdminHttpAuth(req: any, res: any): Promise<boolean> {
    const authHeader = String(req.headers?.authorization || '');
    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match) {
        res.status(401).json({ success: false, error: "Unauthorized: Admin Bearer token required." });
        return false;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(match[1].trim());
        const email = String(decoded.email || '').toLowerCase();
        if (email === 'alfanews0861@gmail.com') return true;
        const userSnap = await db.collection('users').doc(decoded.uid).get();
        const role = String(userSnap.data()?.role || '').toUpperCase();
        if (['ADMIN', 'EDITOR', 'NEWS_DESK', 'SUPER_ADMIN', '4', '4.0', '5', '5.0', '6', '6.0', '7', '7.0'].includes(role)) {
            return true;
        }
        res.status(403).json({ success: false, error: "Forbidden: Admin or Editor role required." });
        return false;
    } catch {
        res.status(401).json({ success: false, error: "Unauthorized: Invalid or expired token." });
        return false;
    }
}

/**
 * 6.3b HTTP Endpoint to immediately scan and reprocess failed/unprocessed reporter news.
 * Requires Firebase Admin Bearer token.
 */
export const reprocessUnprocessedNewsHttp = onRequest({ 
    region: REGION,
    memory: "1GiB",
    timeoutSeconds: 300 
}, async (req, res) => {
    if (!(await verifyAdminHttpAuth(req, res))) return;
    try {
        const rawHours = parseInt(req.query.hours as string, 10) || 24;
        const hours = Math.min(Math.max(rawHours, 1), 72);
        const result = await runReprocessFailedAndUnprocessedNews(hours);
        res.status(200).json({ success: true, hours, ...result });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

/**
 * 6.4 HTTP Endpoint to scan and recover any falsely rejected posts in the last 48 hours.
 * Requires Firebase Admin Bearer token and bounded query (.limit(100)).
 */
export const recoverFalselyRejectedNewsHttp = onRequest({ region: REGION }, async (req, res) => {
    if (!(await verifyAdminHttpAuth(req, res))) return;
    try {
        const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
        const snapshot = await db.collection('news')
            .where('timestamp', '>=', admin.firestore.Timestamp.fromDate(twoDaysAgo))
            .orderBy('timestamp', 'desc')
            .limit(100)
            .get();

        const recovered: any[] = [];
        for (const doc of snapshot.docs) {
            const d = doc.data();
            const status = (d.status || "").toUpperCase();
            if (status === "REJECTED" && isApprovalRemark(d.rejectionReason)) {
                const mTypes = (d.mediaTypes || []).map((t: string) => t.toUpperCase());
                const hasVideo = mTypes.includes('VIDEO') || d.mediaType?.toUpperCase() === 'VIDEO';
                const targetStatus = hasVideo && !d.videoProcessed ? "PROCESSING_VIDEO" : "PUBLISHED";
                const targetApproved = targetStatus === "PUBLISHED";

                await db.collection('news').doc(doc.id).update({
                    status: targetStatus,
                    approved: targetApproved,
                    rejectionReason: admin.firestore.FieldValue.delete(),
                    recoveredAt: admin.firestore.FieldValue.serverTimestamp()
                });
                if (targetStatus === "PROCESSING_VIDEO") {
                    await enqueueNewsProcessing(doc.id, "VIDEO", "RECOVERED_VIDEO_HTTP", false);
                }

                if (targetApproved && d.reporter?.id && !d.pointsAwarded && !d.isCitizen && d.reporter?.name !== "సిటిజెన్ పోస్ట్") {
                    try {
                        await db.collection('users').doc(d.reporter.id).update({
                            points: admin.firestore.FieldValue.increment(10)
                        });
                        await db.collection('news').doc(doc.id).update({ pointsAwarded: true });
                    } catch (pe: any) {}
                }

                recovered.push({ id: doc.id, headline: d.headline?.telugu, oldReason: d.rejectionReason, status: targetStatus });
            }
        }

        res.status(200).json({ success: true, count: recovered.length, recovered });
    } catch (err: any) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// ============================================================================
// MULTI-STATE EDITION TRIGGERS (news_hi, news_pa, news_gu, news_en)
// Strict before/after loop guards, cross-mandal "Alfa News Desk" attribution,
// immediate raw Firebase Storage video purge, and zero trigger storm.
// ============================================================================
export interface EditionDraftDecision {
    shouldUpdate: boolean;
    updates: Record<string, any>;
}

/**
 * Pure helper for expansion-state (news_hi, news_pa, news_gu, news_en) unapproved draft normalization,
 * cross-mandal "Alfa News Desk" public attribution masking (preserving originalReporterId for incentives),
 * and safe auto-approval of valid drafts without creating Firestore update loops.
 */
export function evaluateEditionDraftOnCreate(
    collectionName: string,
    after: any,
    reporterProfile?: { assignedMandal?: string; mandal?: string; district?: string; stateCode?: string; role?: string } | null
): EditionDraftDecision {
    if (!after || after.approved === true || after.status === 'rejected' || after.isPostRejected === true) {
        return { shouldUpdate: false, updates: {} };
    }

    const fallbackLang = COLLECTION_TO_DEFAULT_LANG[collectionName as NewsCollectionName] || 'en';
    const resolvedState = resolveStateCode(after.stateCode || after.state || reporterProfile?.stateCode, after.district || reporterProfile?.district);
    const resolvedLang = resolvedState
        ? validateLanguageForState(resolvedState, after.language || fallbackLang)
        : (after.language || fallbackLang);

    const headlineText = getLocalizedField(after.headline, resolvedLang) || (typeof after.title === 'string' ? after.title.trim() : '');
    const contentText = getLocalizedField(after.content, resolvedLang) || getLocalizedField(after.summary, resolvedLang) || '';

    if (headlineText.length < 6 || contentText.length < 12) {
        return { shouldUpdate: false, updates: {} };
    }

    const updates: Record<string, any> = {
        language: resolvedLang,
        approved: true,
        status: 'published',
        editorialReviewed: true
    };
    if (resolvedState) {
        updates.stateCode = resolvedState;
        updates.state = EDITIONS[resolvedState].nameEn;
    }

    // Normalize localized headline & content maps so all readers (Web + Android) render natively
    const existingHeadline = typeof after.headline === 'object' && after.headline ? { ...after.headline } : {};
    existingHeadline.local = existingHeadline.local || headlineText;
    if (resolvedLang === 'en') {
        existingHeadline.english = existingHeadline.english || headlineText;
    } else {
        existingHeadline[resolvedLang] = existingHeadline[resolvedLang] || headlineText;
    }
    updates.headline = existingHeadline;

    const existingContent = typeof after.content === 'object' && after.content ? { ...after.content } : {};
    existingContent.local = existingContent.local || contentText;
    if (resolvedLang === 'en') {
        existingContent.english = existingContent.english || contentText;
    } else {
        existingContent[resolvedLang] = existingContent[resolvedLang] || contentText;
    }
    updates.content = existingContent;

    // Cross-mandal / cross-tehsil reporter attribution masking:
    // If a reporter posts for a sub-district outside their assigned area, display "Alfa News Desk"
    // publicly while preserving `originalReporterId` so incentive points credit the submitting reporter.
    const submittingReporterId = after.originalReporterId || after.reporter?.id || after.userId || '';
    const assignedMandal = (reporterProfile?.assignedMandal || reporterProfile?.mandal || '').trim();
    const postMandal = String(after.mandal || after.location || '').trim();
    const postDistrict = String(after.district || reporterProfile?.district || '').trim();

    if (submittingReporterId && !after.isCitizen) {
        updates.originalReporterId = submittingReporterId;
        if (assignedMandal && postMandal && postMandal.toLowerCase() !== 'general') {
            const isSameArea = areMandalsMatching(postMandal, assignedMandal, postDistrict) ||
                postMandal.toLowerCase() === assignedMandal.toLowerCase();
            if (!isSameArea) {
                updates.reporter = {
                    ...(typeof after.reporter === 'object' && after.reporter ? after.reporter : {}),
                    id: 'ALFA_DESK',
                    name: 'Alfa News Desk'
                };
                updates.crossMandalMasked = true;
            }
        }
    }

    return { shouldUpdate: true, updates };
}

async function handleEditionApprovalTransition(
    collectionName: string,
    postId: string,
    before: any | undefined,
    after: any | undefined
): Promise<void> {
    if (!after) return;

    const wasApproved = before?.approved === true;
    const isNowApproved = after.approved === true;

    // Strict before/after guard: only act on fresh approval transition or fresh creation
    if (before && wasApproved === isNowApproved) {
        return;
    }

    // Handle freshly created unapproved drafts in expansion collections (reporter & citizen submissions)
    if (!before && !isNowApproved) {
        const submittingReporterId = after.originalReporterId || after.reporter?.id || after.userId || '';
        let reporterProfile: any = null;
        if (submittingReporterId && !after.isCitizen && !String(submittingReporterId).startsWith('BOT_') && submittingReporterId !== 'ALFA_DESK') {
            const userSnap = await db.collection('users').doc(String(submittingReporterId)).get().catch(() => null);
            if (userSnap?.exists) {
                reporterProfile = userSnap.data();
            }
        }

        const decision = evaluateEditionDraftOnCreate(collectionName, after, reporterProfile);
        if (decision.shouldUpdate) {
            await db.collection(collectionName).doc(postId).update(decision.updates).catch((err: any) => {
                console.warn(`[EDITION_DRAFT_UPDATE_WARN] ${collectionName}/${postId}:`, err?.message);
            });
        }
        return;
    }

    if (!isNowApproved) return;

    // 1. Immediate raw Storage video purge once published (Zero Egress & Storage Bloat Policy)
    const rawMediaUrl = String(after.mediaUrl || '');
    const isVideo = String(after.mediaType || '').toUpperCase() === 'VIDEO';
    if (isVideo && rawMediaUrl.includes('firebasestorage.googleapis.com') && after.youtubeUrl) {
        await deleteOriginalFile(rawMediaUrl);
    }

    // 2. Credit reporter reward points (always credited to originalReporterId even on cross-mandal "Alfa News Desk" posts)
    const creditReporterId = after.originalReporterId || after.reporter?.id;
    const isRealReporter = Boolean(
        creditReporterId &&
        !after.isCitizen &&
        !after.pointsAwarded &&
        !String(creditReporterId).startsWith('BOT_') &&
        !String(creditReporterId).startsWith('SYSTEM_') &&
        creditReporterId !== 'ALFA_DESK'
    );

    if (isRealReporter && after.activityCounted !== true) {
        try {
            await awardPointsToReporter(creditReporterId, 10);
            await recordApprovedNewsForReporter(postId, after, collectionName);
            await db.collection(collectionName).doc(postId).update({ pointsAwarded: true }).catch(() => {});
        } catch (err: any) {
            console.warn(`[EDITION_REWARD_WARN] ${collectionName}/${postId}:`, err?.message);
        }
    }

    // 3. Dispatch breaking notification & social auto-post unless runNewsPostPipeline already handled them
    if (after.pipelineHandled !== true && after.notificationHandled !== true) {
        if (after.isBreaking === true || after.tone === 'BREAKING' || after.tone === 'URGENT') {
            await dispatchBreakingNotification(postId, { ...after, collectionName }, before).catch((err: any) => {
                console.warn(`[EDITION_BREAKING_WARN] ${collectionName}/${postId}:`, err?.message);
            });
        }
        await dispatchSocialAutoPost(postId, after, before).catch((err: any) => {
            console.warn(`[EDITION_SOCIAL_WARN] ${collectionName}/${postId}:`, err?.message);
        });
    }
}

function createEditionCreatedTrigger(collectionName: ExpansionNewsCollectionName) {
    return onDocumentCreated({
        document: `${collectionName}/{postId}`,
        region: REGION,
        secrets: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"],
        memory: "1GiB",
        cpu: 1,
        timeoutSeconds: 540,
        maxInstances: 2
    }, async (event) => {
        const snapshot = event.data;
        if (!snapshot || !snapshot.exists) return;
        const postId = event.params.postId;
        const data: any = snapshot.data();

        // Pre-approved creations (e.g., direct scraper publish): dispatch approval side-effects once and exit.
        if (data?.approved === true && !data?.forceReprocess) {
            await handleEditionApprovalTransition(collectionName, postId, undefined, data);
            return;
        }

        // Full multi-language AI, safety, and video/YouTube pipeline for reporter & citizen posts
        await runNewsPostPipeline(postId, data, {}, { collectionName });
    });
}

function createEditionUpdatedTrigger(collectionName: ExpansionNewsCollectionName) {
    return onDocumentUpdated({
        document: `${collectionName}/{postId}`,
        region: REGION,
        memory: "512MiB",
        concurrency: 40,
        timeoutSeconds: 60,
        maxInstances: 2
    }, async (event) => {
        const before = event.data?.before?.data();
        const after = event.data?.after?.data();
        await handleEditionApprovalTransition(collectionName, event.params.postId, before, after);
    });
}

export const onNewsHiPostCreated = createEditionCreatedTrigger('news_hi');
export const onNewsHiPostUpdated = createEditionUpdatedTrigger('news_hi');
export const onNewsPaPostCreated = createEditionCreatedTrigger('news_pa');
export const onNewsPaPostUpdated = createEditionUpdatedTrigger('news_pa');
export const onNewsGuPostCreated = createEditionCreatedTrigger('news_gu');
export const onNewsGuPostUpdated = createEditionUpdatedTrigger('news_gu');
export const onNewsEnPostCreated = createEditionCreatedTrigger('news_en');
export const onNewsEnPostUpdated = createEditionUpdatedTrigger('news_en');
export const onNewsTaPostCreated = createEditionCreatedTrigger('news_ta');
export const onNewsTaPostUpdated = createEditionUpdatedTrigger('news_ta');
export const onNewsKnPostCreated = createEditionCreatedTrigger('news_kn');
export const onNewsKnPostUpdated = createEditionUpdatedTrigger('news_kn');
export const onNewsMlPostCreated = createEditionCreatedTrigger('news_ml');
export const onNewsMlPostUpdated = createEditionUpdatedTrigger('news_ml');
export const onNewsMrPostCreated = createEditionCreatedTrigger('news_mr');
export const onNewsMrPostUpdated = createEditionUpdatedTrigger('news_mr');
export const onNewsBnPostCreated = createEditionCreatedTrigger('news_bn');
export const onNewsBnPostUpdated = createEditionUpdatedTrigger('news_bn');
export const onNewsOrPostCreated = createEditionCreatedTrigger('news_or');
export const onNewsOrPostUpdated = createEditionUpdatedTrigger('news_or');
export const onNewsAsPostCreated = createEditionCreatedTrigger('news_as');
export const onNewsAsPostUpdated = createEditionUpdatedTrigger('news_as');
export const onNewsUrPostCreated = createEditionCreatedTrigger('news_ur');
export const onNewsUrPostUpdated = createEditionUpdatedTrigger('news_ur');


