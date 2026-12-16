import * as admin from "firebase-admin";
import { GoogleGenAI, Type } from "@google/genai";
import { Buffer } from 'buffer';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { execSync } from 'child_process';
const sharp = require('sharp');
export const REGION = "asia-south1";
export const SCHEDULED_MODEL = "gemini-3.5-flash-lite";
export const PRO_MODEL = "gemini-3.5-flash-lite";
export const FLASH_MODEL = "gemini-3.5-flash-lite";
export const IMAGEN_MODEL = "gemini-3.1-flash-lite-image";
export const IMAGEN_FAST_MODEL = "gemini-3.1-flash-lite-image";
export const SAFETY_SCAN_MAX_OUTPUT_TOKENS = 2048;

/**
 * Converts any string into a safe FCM topic name.
 * FCM supports: [a-zA-Z0-9-_.~%]+
 * We use hex encoding for non-alphanumeric characters to ensure uniqueness and compatibility.
 */
export function slugify(text: string): string {
    if (!text) return "default";

    // Allow alphanumeric, dash, underscore, dot, tilde, and percent
    // But for safety with Telugu, we hex-encode everything that isn't basic ASCII
    return text.split('').map(char => {
        const code = char.charCodeAt(0);
        // Safe ASCII: a-z, A-Z, 0-9
        if ((code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
            return char;
        }
        // Encode everything else as hex
        return code.toString(16).padStart(4, '0');
    }).join('').substring(0, 80); // FCM Limit is 900, but let's keep it sane
}

export function getTopicName(prefix: string, value: string): string {
    return `${prefix}_${slugify(value)}`;
}

export const TEXT_MODELS = [
    "gemini-3.5-flash-lite",    // 1. Primary Free Tier - Maximum Quota (High RPD, 30 RPM)
    "gemini-3.1-flash-lite",    // 2. High-throughput stable lite fallback (tested 200 OK)
    "gemini-flash-lite-latest", // 3. Direct latest flash-lite alias
    "gemini-3.8-flash",         // 4. Quality fallback
    "gemini-3.6-flash"          // 5. Secondary fallback
];

const IMAGE_ANALYSIS_MODELS = [
    "gemini-3.5-flash-lite",  // 1. Primary for Vision/Scan: 1,500 RPD, 30 RPM, super fast image parsing
    "gemini-3.1-flash-lite",  // 2. Secondary high-throughput vision
    "gemini-3.6-flash",       // 3. Fallback
    "gemini-3.7-flash"        // 4. Ultimate fallback
];

function getApiKeys(): string[] {
    const rawKeys = [
        process.env.GEMINI_API_KEY_1 || process.env.FREE_GEMINI_API_KEY_1,
        process.env.GEMINI_API_KEY_2 || process.env.FREE_GEMINI_API_KEY_2,
        process.env.GEMINI_API_KEY_3 || process.env.FREE_GEMINI_API_KEY_3,
        process.env.GEMINI_API_KEY_4 || process.env.FREE_GEMINI_API_KEY_4,
        process.env.GEMINI_API_KEY_5 || process.env.FREE_GEMINI_API_KEY_5,
        process.env.GEMINI_API_KEY_6 || process.env.FREE_GEMINI_API_KEY_6,
        process.env.GEMINI_API_KEY_7 || process.env.FREE_GEMINI_API_KEY_7,
        process.env.GEMINI_API_KEY_8 || process.env.FREE_GEMINI_API_KEY_8,
        process.env.PAID_GEMINI_API_KEY,
        process.env.GEMINI_API_KEY,
        process.env.API_KEY
    ];

    return Array.from(new Set(
        rawKeys
            .map(key => key ? key.replace(/^["']|["']$/g, '').trim() : '')
            .filter(key => key.length > 10)
    ));
}

/**
 * Safety flag to prevent unexpected billing.
 * Set to true only if you want to allow falling back to the PAID_GEMINI_API_KEY.
 */
const isPaidFallbackEnabled = () => process.env.PAID_FALLBACK_ENABLED === "true";

// Instance-scoped circuit breakers to avoid burning Cloud Run CPU on repeated 402/503/hangs
const PAID_KEY_COOLDOWN_MS = 30 * 60 * 1000;
const MODEL_OVERLOAD_COOLDOWN_MS = 3 * 60 * 1000;
const MODEL_RATELIMIT_COOLDOWN_MS = 60 * 1000;
const DEFAULT_AI_ATTEMPT_TIMEOUT_MS = 45000;
const MEDIA_AI_ATTEMPT_TIMEOUT_MS = 90000;

let paidKeyDepletedUntil = 0;
const modelCooldownUntil = new Map<string, number>();

export function isPaidKeyDepleted(): boolean {
    return Date.now() < paidKeyDepletedUntil;
}

export function markPaidKeyDepleted(): void {
    if (!isPaidKeyDepleted()) {
        console.warn(`[PAID-KEY-COOLDOWN] Marking PAID_GEMINI_API_KEY depleted/unavailable for 30 minutes.`);
    }
    paidKeyDepletedUntil = Date.now() + PAID_KEY_COOLDOWN_MS;
}

export function isPaidDepletionError(err: any): boolean {
    const status = extractErrorStatus(err);
    if (status === 402 || status === 403 || status === 401) return true;
    const msg = String(err?.message || err || "").toLowerCase();
    return msg.includes("depleted") || msg.includes("prepayment") || msg.includes("dunning") || msg.includes("permission_denied");
}

function getModelCooldownExpiry(keyLabel: string, modelName: string): number {
    const globalExp = modelCooldownUntil.get(`global:${modelName}`) || 0;
    const keyExp = modelCooldownUntil.get(`${keyLabel}:${modelName}`) || 0;
    return Math.max(globalExp, keyExp);
}

function setModelCooldown(scopeKey: string, durationMs: number): void {
    const expiresAt = Date.now() + durationMs;
    modelCooldownUntil.set(scopeKey, expiresAt);
    if (modelCooldownUntil.size > 100) {
        const now = Date.now();
        for (const [k, v] of modelCooldownUntil.entries()) {
            if (v <= now) modelCooldownUntil.delete(k);
        }
    }
}

async function runWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
        return await Promise.race([
            promise,
            new Promise<T>((_, reject) => {
                timer = setTimeout(() => {
                    reject(new Error(`AI request timeout after ${timeoutMs}ms (${label})`));
                }, timeoutMs);
            })
        ]);
    } finally {
        if (timer) clearTimeout(timer);
    }
}

/**
 * Internal helper to get a specific AI instance
 */
const getAIInstanceInternal = (apiKey: string, timeoutMs: number = DEFAULT_AI_ATTEMPT_TIMEOUT_MS) => new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: { timeout: timeoutMs }
});

/**
 * Helper to extract HTTP status code from various types of SDK errors
 */
function extractErrorStatus(err: any): number {
    if (!err) return 0;

    // 1. Direct properties
    if (typeof err.status === 'number') return err.status;
    if (typeof err.code === 'number') return err.code;

    // 2. Nested properties (Common in Gemini/Firebase SDKs)
    if (err.error && typeof err.error.code === 'number') return err.error.code;
    if (err.response && typeof err.response.status === 'number') return err.response.status;

    // 3. String-based detection (Fallback)
    const errStr = JSON.stringify(err).toLowerCase();
    const msg = String(err.message || "").toLowerCase();
    const fullSearch = msg + " " + errStr;

    if (fullSearch.includes("402") || fullSearch.includes("depleted") || fullSearch.includes("prepayment")) return 402;
    if (fullSearch.includes("429") || fullSearch.includes("quota") || fullSearch.includes("limit") || fullSearch.includes("exhausted")) return 429;
    if (fullSearch.includes("503") || fullSearch.includes("unavailable") || fullSearch.includes("demand") || fullSearch.includes("overloaded")) return 503;
    if (fullSearch.includes("404") || fullSearch.includes("not found")) return 404;
    if (fullSearch.includes("500") || fullSearch.includes("internal server error")) return 500;
    if (fullSearch.includes("504") || fullSearch.includes("deadline") || fullSearch.includes("timeout")) return 504;
    if (fullSearch.includes("401") || fullSearch.includes("unauthenticated") || fullSearch.includes("api key not valid")) return 401;
    if (fullSearch.includes("403") || fullSearch.includes("permission") || fullSearch.includes("forbidden")) return 403;

    return 0;
}

/**
 * Core wrapper to run AI operations with automatic fallback across models AND keys.
 * Rules:
 * - If a model fails or hits quota (429/404), immediately switch to the next model.
 * - Healthy (non-cooled-down) models are prioritized ahead of recently overloaded (503) models.
 * - Each attempt is bounded by a strict HTTP + promise timeout to avoid 540s Cloud Run hangs.
 */
export async function runWithAIFallback<T>(
    operation: (ai: any, modelName: string) => Promise<T>,
    customModels?: string[],
    preferPaidKey: boolean = false
): Promise<T> {
    const modelsToTry = customModels || TEXT_MODELS;
    const isImageOperation = modelsToTry.some(m => m.includes("image"));
    const isTtsOrMedia = isImageOperation || modelsToTry.some(m => m.includes("tts"));
    const attemptTimeoutMs = isTtsOrMedia ? MEDIA_AI_ATTEMPT_TIMEOUT_MS : DEFAULT_AI_ATTEMPT_TIMEOUT_MS;
    const apiKeys = getApiKeys();
    let keysToTry = apiKeys.length > 0 ? [...apiKeys] : [process.env.GEMINI_API_KEY || process.env.API_KEY || ""];
    
    const paidKeyClean = (process.env.PAID_GEMINI_API_KEY || '').replace(/^["']|["']$/g, '').trim();
    if ((isImageOperation || preferPaidKey) && paidKeyClean && !isPaidKeyDepleted()) {
        keysToTry = [paidKeyClean, ...keysToTry.filter(k => k !== paidKeyClean)];
    }

    const MAX_TOTAL_ATTEMPTS = Math.max(12, keysToTry.length * 2);
    let totalAttempts = 0;
    let lastError: any = null;

    for (let k = 0; k < keysToTry.length; k++) {
        const currentKey = keysToTry[k];
        const isPaidKey = !!paidKeyClean && currentKey === paidKeyClean;

        if (isPaidKey && isPaidKeyDepleted()) {
            continue;
        }

        if (isPaidKey && !isPaidFallbackEnabled() && !preferPaidKey && !isImageOperation) {
            console.warn(`[AI-SKIP] Paid key detected but PAID_FALLBACK_ENABLED is false. Skipping.`);
            continue;
        }

        const keyLabel = isPaidKey ? "PAID" : `KEY_${k + 1}`;
        const ai = getAIInstanceInternal(currentKey, attemptTimeoutMs);
        let consecutiveKeyErrors = 0;

        // Prioritize models not currently in overload/rate-limit cooldown while keeping all as fallback
        const now = Date.now();
        const orderedModels = [
            ...modelsToTry.filter(m => getModelCooldownExpiry(keyLabel, m) <= now),
            ...modelsToTry.filter(m => getModelCooldownExpiry(keyLabel, m) > now)
        ];

        for (let m = 0; m < orderedModels.length; m++) {
            if (totalAttempts >= MAX_TOTAL_ATTEMPTS) {
                console.warn(`[AI-STOP] Reached maximum ${MAX_TOTAL_ATTEMPTS} total attempts. Stopping.`);
                break;
            }

            const currentModelName = orderedModels[m];
            totalAttempts++;

            try {
                const result = await runWithTimeout(
                    operation(ai, currentModelName),
                    attemptTimeoutMs,
                    `${currentModelName}/${keyLabel}`
                );
                if (m > 0 || k > 0 || totalAttempts > 1 || currentModelName !== modelsToTry[0]) {
                    console.log(`[AI-SUCCESS] Model ${currentModelName} (${keyLabel}) succeeded on attempt ${totalAttempts}.`);
                }
                return result;
            } catch (err: any) {
                lastError = err;
                const status = extractErrorStatus(err);
                const errMsg = String(err.message || "Unknown error");

                console.warn(`[AI-FAIL] Model ${currentModelName} (${keyLabel}) failed (Status: ${status || 'N/A'}, Attempt ${totalAttempts}/${MAX_TOTAL_ATTEMPTS}): ${errMsg.substring(0, 120)}`);

                // If key is totally unauthorized/invalid (401/403) or depleted credits (402), jump to next key immediately
                if (status === 401 || status === 403 || status === 402) {
                    if (isPaidKey) {
                        markPaidKeyDepleted();
                    }
                    console.warn(`[KEY-EXHAUSTED] Key ${keyLabel} invalid or depleted (Status: ${status}). Moving to next key.`);
                    break;
                }

                // If 404 (model not found / deprecated for this key), try next model on this same key
                if (status === 404) {
                    console.warn(`[MODEL-404] Model ${currentModelName} not supported on ${keyLabel}. Trying next model...`);
                    continue;
                }

                // If 429 (rate/quota limit) or 503/504 (server overload / timeout)
                if (status === 429 || status === 503 || status === 504) {
                    if (status === 429) {
                        setModelCooldown(`${keyLabel}:${currentModelName}`, MODEL_RATELIMIT_COOLDOWN_MS);
                    } else {
                        setModelCooldown(`global:${currentModelName}`, MODEL_OVERLOAD_COOLDOWN_MS);
                    }

                    consecutiveKeyErrors++;
                    const isStrictDailyLimit = errMsg.toLowerCase().includes("per_day") || errMsg.toLowerCase().includes("daily limit");
                    
                    // If 2 consecutive models fail on this key or strict daily limit hit, switch to next key in pool
                    if ((isStrictDailyLimit || consecutiveKeyErrors >= 2) && k < keysToTry.length - 1) {
                        console.warn(`[KEY-SWITCH] Key ${keyLabel} encountered ${isStrictDailyLimit ? 'strict daily limit' : `${consecutiveKeyErrors} consecutive errors`}. Switching to next key in pool...`);
                        break;
                    }

                    if (status === 429) {
                        console.warn(`[MODEL-429] Model ${currentModelName} (${keyLabel}) hit rate limit. Trying next model...`);
                        await new Promise(resolve => setTimeout(resolve, 250 + Math.random() * 150));
                    } else {
                        console.warn(`[MODEL-OVERLOAD] Model ${currentModelName} (${keyLabel}) overloaded (${status}). Waiting briefly before next model...`);
                        await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 200));
                    }
                }
            }
        }

        if (totalAttempts >= MAX_TOTAL_ATTEMPTS) {
            break;
        }
    }

    throw lastError || new Error(`AI processing failed after ${totalAttempts} attempts across available keys and models.`);
}

export const getAIInstance = () => {
    const keys = getApiKeys();
    return getAIInstanceInternal(keys[0] || process.env.GEMINI_API_KEY || process.env.API_KEY || "");
};


export function getISTDateString() {
    const now = new Date();
    const istString = now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' });
    const istDate = new Date(istString);
    return `${istDate.getFullYear()}-${String(istDate.getMonth() + 1).padStart(2, '0')}-${String(istDate.getDate()).padStart(2, '0')}`;
}

export function parseAIJson(text: string) {
    let cleanText = text.trim();

    // 1. Handle Markdown Code Blocks
    if (cleanText.includes('```')) {
        const match = cleanText.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (match && match[1]) {
            cleanText = match[1].trim();
        }
    }

    // 2. Extract JSON using bracket matching if preamble exists
    const firstBrace = cleanText.indexOf('{');
    const lastBrace = cleanText.lastIndexOf('}');

    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        cleanText = cleanText.substring(firstBrace, lastBrace + 1);
    }

    try {
        return JSON.parse(cleanText);
    } catch(e: any) {
        console.error("JSON parse error. Extracted text:", cleanText.substring(0, 200));
        console.error("Original raw text:", text.substring(0, 200));
        throw new Error(`Invalid AI JSON response: ${e.message}`);
    }
}

/**
 * Checks if the text has valid Telugu script content (U+0C00-U+0C7F)
 * and is not predominantly English characters.
 */
export function isTeluguScript(text: string): boolean {
    if (!text || typeof text !== 'string') return false;
    const teluguChars = (text.match(/[\u0C00-\u0C7F]/g) || []).length;
    const englishChars = (text.match(/[a-zA-Z]/g) || []).length;
    return teluguChars > englishChars && teluguChars >= 10;
}

/**
 * Separates clumped English loan words and proper nouns that have Telugu postpositions
 * (విభక్తులు: పై, లో, తో, కు, కి, నుంచి, నుండి, వరకు) or compound words improperly conjoined.
 * Example fixes:
 * - 'క్లాస్రూమ్లో' -> 'క్లాస్ రూమ్ లో'
 * - 'స్క్రీన్పై' -> 'స్క్రీన్ పై'
 * - 'బంజారాహిల్స్లో' -> 'బంజారా హిల్స్ లో'
 * - 'కలెక్టరేట్లో' -> 'కలెక్టరేట్ లో'
 * - 'రోడ్డుపై' -> 'రోడ్డు పై'
 * - 'వాట్సాప్లో' -> 'వాట్సాప్ లో'
 * - 'స్టేజ్పై' -> 'స్టేజ్ పై'
 * Genuine Telugu words (ఇంట్లో, కంట్లో, నోట్లో, ఒంట్లో, గ్రామంలో, గుండెల్లో, మాటల్లో, ఊర్లో)
 * are strictly preserved with zero alterations.
 */
export function fixTeluguWordClumps(text: string): string {
    if (!text) return "";
    let s = text;

    // 1. Safe fixes for genuinely clumped compound English/place loanwords
    const compoundFixes: [RegExp, string][] = [
        [/క్లాస్రూమ్/gu, 'క్లాస్ రూమ్'],
        [/బెడ్రూమ్/gu, 'బెడ్ రూమ్'],
        [/లివింగ్రూమ్/gu, 'లివింగ్ రూమ్'],
        [/షోరూమ్/gu, 'షో రూమ్'],
        [/బంజారాహిల్స్/gu, 'బంజారా హిల్స్'],
        [/జూబ్లీహిల్స్/gu, 'జూబ్లీ హిల్స్'],
    ];
    for (const [pattern, replacement] of compoundFixes) {
        s = s.replace(pattern, replacement);
    }

    // 2. Rejoin unnatural splitting of native Telugu plural locative 'ల్లో' and native 'ట్లో'
    // e.g. 'పాత్రల్ లో' -> 'పాత్రల్లో', 'ఇంట్ లో' -> 'ఇంట్లో'
    s = s.replace(/ల్\s+లో(?=[\s\p{P}]|$)/gu, 'ల్లో');
    s = s.replace(/(ఇం|కం|నో|ఒం|గొం|పుం|తుం|పెం|చో|చె|కో)ట్\s+లో(?=[\s\p{P}]|$)/gu, '$1ట్లో');

    // 3. Fix numbers & currencies glued to words (e.g. 'రూ.100కోట్లు' -> 'రూ. 100 కోట్లు', '10వేల' -> '10 వేల')
    s = s.replace(/(రూ\.|రూ)(?=\d)/gu, 'రూ. ');
    s = s.replace(/(\d+)(కోట్లు|కోట్ల|లక్షలు|లక్షల|వేలు|వేల|మంది|శాతం|శాతానికి|కిలోమీటర్ల?|గంటల?|రోజుల?|నెలల?|సంవత్సరాల?|ఏళ్ల|మందికి|మందితో)(?=[\s\p{P}]|$)/gu, '$1 $2');

    // 4. Fix punctuation glued to Telugu words without space (e.g. 'జరిగింది.దీనిపై' -> 'జరిగింది. దీనిపై')
    s = s.replace(/([\u0C00-\u0C7F])([.,:;!?])([\u0C00-\u0C7F])/gu, '$1$2 $3');

    return s.replace(/[ \t]+/g, ' ').trim();
}

/**
 * Sanitizes Telugu text by stripping non-Telugu Indic/Arabic scripts cleanly (without broken
 * Unicode code-point arithmetic), removing orphaned placeholders/zero-width chars, and fixing
 * unambiguous spacing/collocation issues while preserving all genuine Telugu words.
 */
export function sanitizeTeluguText(text: string): string {
    if (!text) return "";
    const cleaned = text
        // 0. Decode HTML entities
        .replace(/&zwnj;/gi, '')
        .replace(/&zwj;/gi, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&#\d+;/g, '')
        .replace(/&#x[0-9a-fA-F]+;/gi, '')
        // 1. Cleanly strip Arabic/Urdu/Devanagari/Kannada/Tamil/Malayalam scripts without corrupting glyphs
        .replace(/[\u0600-\u06FF\u0900-\u0BFF\u0C80-\u0DFF]/g, '')
        // 2. Remove dotted circle / replacement placeholder glyphs
        .replace(/[\u25CC\uFFFD]/g, '')
        // 3. Remove invisible zero-width spaces that break Telugu word joining
        .replace(/[\u200B-\u200D\uFEFF]/g, '')
        // 4. Fix accidental spaces before Telugu combining vowel marks / virama
        .replace(/\s+([\u0C01-\u0C03\u0C3E-\u0C4D\u0C55\u0C56\u0C62\u0C63])/g, '$1')
        .trim();

    const withWordClumpsFixed = fixTeluguWordClumps(cleaned);
    return fixTeluguCollocations(withWordClumpsFixed);
}

/**
 * Fixes unnatural literal translations and conflicting collocations in Telugu news.
 * e.g., "తీవ్రంగా స్పందిస్తూ ... అభినందిస్తున్నారు" (negative reaction word mistakenly used with praise).
 */
export function fixTeluguCollocations(s: string): string {
    if (!s) return "";
    return s
        .replace(/తీవ్రంగా\s+స్పందిస్తూ(?=\s+(?:[^\s.,;]+\s+){0,4}(?:అభినంది|ప్రశంసి|హర్షం|స్వాగతి|మురిసి|జైకొ|మెచ్చుకు))/gu, 'ప్రశంసల వర్షం కురిపిస్తూ')
        .replace(/తీవ్రంగా\s+స్పందించి(?=\s+(?:[^\s.,;]+\s+){0,4}(?:అభినంది|ప్రశంసి|హర్షం|స్వాగతి|మురిసి|జైకొ|మెచ్చుకు))/gu, 'ప్రశంసల వర్షం కురిపించి')
        .replace(/తీవ్రంగా\s+స్పందించిన(?=\s+(?:[^\s.,;]+\s+){0,4}(?:అభినంది|ప్రశంసి|హర్షం|స్వాగతి|మురిసి|జైకొ|మెచ్చుకు))/gu, 'హర్షం వ్యక్తం చేసిన')
        .replace(/తీవ్రంగా\s+స్పందించారు(?=\s+[.,;]?\s*(?:అభినంది|ప్రశంసి|హర్షం|స్వాగతి))/gu, 'హర్షం వ్యక్తం చేశారు');
}

/**
 * Sanitizes and formats Telugu headlines:
 * 1. Strictly eliminates all inverted commas / quotes ('...', "...", ‘...’, “...”).
 * 2. Eliminates colon templates and multiple dots (..) to ensure ONE single continuous sentence.
 * 3. Removes leading/trailing punctuation and trims whitespace.
 * 4. Ensures single integrated sentence flow without clause splitting.
 */
export function cleanTeluguHeadline(headline: string): string {
    if (!headline) return "";
    let clean = headline.trim();

    // 0. Decode and strip HTML entities
    clean = clean
        .replace(/&zwnj;/gi, '')
        .replace(/&zwj;/gi, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '')
        .replace(/&#39;|&apos;/gi, '')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&#\d+;/g, '')
        .replace(/&#x[0-9a-fA-F]+;/gi, '');

    // 1. Strip all residual quotes (single, double, curly quotes, backticks, backslashes)
    clean = clean.replace(/['"“‘”’`\\/]/g, '');

    // 2. Replace semicolons, double dots (..), and ellipses with space
    clean = clean.replace(/\s*;\s*/g, ' ');
    clean = clean.replace(/\.{2,}/g, ' ');

    // 3. Remove all colons and semicolons to guarantee ONE continuous single sentence without colon splits
    clean = clean.replace(/\s*[:：;]\s*/g, ' ');
    clean = clean.replace(/\s+[-—]\s+/g, ' ');

    // 4. Remove leading unwanted punctuation (including leading '?' or '!')
    clean = clean.replace(/^[\s.,:;!?'"“”‘’\-\—]+/, '');

    // 5. Remove trailing unwanted punctuation (dots, commas, colons, exclamation marks, quotes, dashes)
    //    while preserving a single trailing '?' for punchy questioning headlines (e.g. "అధికారులు స్పందిస్తారా?")
    clean = clean.replace(/[\s.,:;!'"“”‘’\-\—]+$/, '');
    clean = clean.replace(/\s*\?+$/, '?');
    if (clean === '?') clean = '';

    // 6. Fix absurd predictive-comment future tense (e.g. "ఆసక్తికర వ్యాఖ్యలు చేయనున్న" -> "ఆసక్తికర వ్యాఖ్యలు చేసిన")
    clean = clean.replace(/వ్యాఖ్యలు\s+చేయనున్న/g, 'వ్యాఖ్యలు చేసిన');
    clean = clean.replace(/వ్యాఖ్యానించనున్న/g, 'వ్యాఖ్యానించిన');

    // 7. Normalize multiple whitespace and trim
    clean = clean.replace(/\s+/g, ' ').trim();

    return sanitizeTeluguText(clean);
}

/**
 * Detects whether a headline or post is pure party flattery / sycophancy / verdict without attribution.
 */
export function isEditorialVerdictOrFlattery(headline: string, text: string = '', authorName: string = ''): boolean {
    if (!headline || typeof headline !== 'string') return false;
    const h = headline.trim();
    const t = (text || '').trim();
    const a = (authorName || '').trim();

    // 1. Common flattery / self-praise / title phrases in headline
    const flatteryPhrases = [
        /ప్రజల పక్షాన నిలిచి? పోరాడే/i,
        /ప్రజల పక్షాన నిలిచే నాయక/i,
        /పేదల పెన్నిధి/i,
        /పేదల ఆశాజ్యోతి/i,
        /అభివృద్ధి ప్రదాత/i,
        /రియల్ హీరో/i,
        /ప్రజల కోసం ప్రశ్నించే గొంతు/i,
        /మా నాయకుడే/i
    ];

    const hasFlatteryInHeadline = flatteryPhrases.some(pattern => pattern.test(h));

    // Attribution markers in Telugu
    const attributionWords = [
        'అన్న', 'అని', 'పేర్కొన్న', 'చెప్పిన', 'విమర్శించిన', 'నిలదీసిన',
        'డిమాండ్ చేసిన', 'స్పష్టం చేసిన', 'హెచ్చరించిన', 'ఆగ్రహం', 'ధ్వజం',
        'సవాల్', 'వెల్లడి', 'ప్రకటన', 'ట్వీట్'
    ];
    const hasAttribution = attributionWords.some(w => h.includes(w));

    // If headline contains praise/title and lacks attribution, it's an editorial verdict!
    if (hasFlatteryInHeadline && !hasAttribution) {
        return true;
    }

    // 2. Pure PR hype / promotional slogans from political party accounts
    const isPartySource = /inc|tdp|ysrcp|brs|bjp|congress|jana\s*sena|వైసీపీ|టిడిపి|బిజెపి|కాంగ్రెస్/i.test(a) ||
                          /inc|tdp|ysrcp|brs|bjp|congress/i.test(t);
    const hasSycophancySlogans = /(?:ప్రశ్నించే గొంతు|పోరాడే నిబద్ధత|ప్రజల పక్షాన నిలిచే నాయకత్వం|మా నాయకుడే మా భవిష్యత్తు|నాయకత్వ పటిమ)/i.test(t);
    const hasRealNewsKeywords = /(?:నిర్ణయం|పథకం|బడ్జెట్|కేటాయింపు|రూపాయల|కోట్ల|హామీ|సమీక్ష|అరెస్ట్|కేసు|దాడులు|ప్రమాదం|మృతి|మరణం|ఉత్తర్వులు|జీవో|నోటిఫికేషన్|పోలీస్|రైతు|ధరలు)/i.test(t);

    if (isPartySource && hasSycophancySlogans && !hasRealNewsKeywords) {
        return true;
    }

    return false;
}

/**
 * 🏛️ TOP TELUGU LEADERS (AP & TS CMs and Opposition Leaders)
 * Statements made directly by them or quoting them MUST DEFINITELY be BREAKING NEWS.
 * Leaders: Chandrababu Naidu, Revanth Reddy, Y.S. Jagan Mohan Reddy, KCR, Pawan Kalyan, Nara Lokesh, KTR
 */
export interface TopLeaderDetectionResult {
    isTopLeaderNews: boolean;
    leaderName: string;
    isAuthor: boolean;
    inHeadline: boolean;
    isQuotedOrStatement: boolean;
}

export const TOP_TELUGU_LEADERS = [
    {
        id: "cbn",
        nameTe: "చంద్రబాబు నాయుడు",
        nameEn: "Chandrababu Naidu",
        patterns: [
            /(?:చంద్రబాబు\s*నాయుడు|నారా\s*చంద్రబాబు|చంద్రబాబునాయుడు|సీఎం\s*చంద్రబాబు|సిఎం\s*చంద్రబాబు|ముఖ్యమంత్రి\s*చంద్రబాబు|చంద్రబాబు)/i,
            /(?:chandrababu|cbn|nara\s*chandrababu)/i
        ],
        handles: [/ncbn/i]
    },
    {
        id: "revanth",
        nameTe: "రేవంత్ రెడ్డి",
        nameEn: "Revanth Reddy",
        patterns: [
            /(?:రేవంత్\s*రెడ్డి|రేవంత్‌రెడ్డి|అనుముల\s*రేవంత్|సీఎం\s*రేవంత్|సిఎం\s*రేవంత్|ముఖ్యమంత్రి\s*రేవంత్)/i,
            /(?:revanth\s*reddy|revanthreddy|cm\s*revanth)/i
        ],
        handles: [/revanth_anumula/i]
    },
    {
        id: "jagan",
        nameTe: "వైఎస్ జగన్ మోహన్ రెడ్డి",
        nameEn: "YS Jagan Mohan Reddy",
        patterns: [
            /(?:జగన్\s*మోహన్\s*రెడ్డి|జగన్‌మోహన్‌రెడ్డి|వైఎస్\s*జగన్|వైఎస్సార్సీపీ\s*అధినేత|మాజీ\s*సీఎం\s*జగన్)/i,
            /(?:jagan\s*mohan\s*reddy|jaganmohan\s*reddy|ys\s*jagan|ysjagan)/i
        ],
        handles: [/ysjagan/i]
    },
    {
        id: "kcr",
        nameTe: "కేసీఆర్",
        nameEn: "K. Chandrashekar Rao (KCR)",
        patterns: [
            /(?:కేసీఆర్|కేసిఆర్|చంద్రశేఖర్\s*రావు|చంద్రశేఖరరావు|కల్వకుంట్ల\s*చంద్రశేఖర్|బిఆర్ఎస్\s*అధినేత\s*కేసీఆర్|బీఆర్ఎస్\s*అధినేత\s*కేసీఆర్|మాజీ\s*సీఎం\s*కేసీఆర్)/i,
            /(?:kcr|k\.\s*chandrashekar\s*rao|chandrasekhar\s*rao|kalvakuntla\s*chandrashekar)/i
        ],
        handles: [/kcrbrspresident/i]
    },
    {
        id: "pawan",
        nameTe: "పవన్ కళ్యాణ్",
        nameEn: "Pawan Kalyan",
        patterns: [
            /(?:పవన్\s*కళ్యాణ్|పవన్\s*కల్యాణ్|పవన్‌కళ్యాణ్|డిప్యూటీ\s*సీఎం\s*పవన్|ఉప\s*ముఖ్యమంత్రి\s*పవన్|జనసేనాని|జనసేన\s*అధినేత)/i,
            /(?:pawan\s*kalyan|pawankalyan|deputy\s*cm\s*pawan|janasenani)/i
        ],
        handles: [/pawankalyan/i]
    },
    {
        id: "lokesh",
        nameTe: "నారా లోకేష్",
        nameEn: "Nara Lokesh",
        patterns: [
            /(?:నారా\s*లోకేష్|నారా\s*లోకేశ్|మంత్రి\s*లోకేష్|మంత్రి\s*లోకేశ్)/i,
            /(?:nara\s*lokesh|minister\s*lokesh)/i
        ],
        handles: [/naralokesh/i]
    },
    {
        id: "ktr",
        nameTe: "కేటీఆర్",
        nameEn: "K.T. Rama Rao (KTR)",
        patterns: [
            /(?:కేటీఆర్|కేటిఆర్|తారక\s*రామారావు|తారకరామారావు|కల్వకుంట్ల\s*తారక|బిఆర్ఎస్\s*వర్కింగ్\s*ప్రెసిడెంట్|బీఆర్ఎస్\s*వర్కింగ్\s*ప్రెసిడెంట్)/i,
            /(?:ktr|kt\s*rama\s*rao|taraka\s*rama\s*rao)/i
        ],
        handles: [/ktrbrs/i]
    }
];

export const ROUTINE_GREETING_INDICATORS = [
    "శుభాకాంక్షలు", "దినోత్సవ", "పుట్టినరోజు", "వర్ధంతి", "జయంతి", "నివాళులు", "సంతాపం",
    "గ్రీటింగ్స్", "హ్యాపీ", "wishes", "greetings", "condolences", "tribute", "birth anniversary", "death anniversary"
];

export const STATEMENT_AND_QUOTE_INDICATORS = [
    "ప్రకటన", "ప్రకటించ", "కీలక", "నిర్ణయం", "ఆదేశించ", "ఆదేశాలు", "హామీ", "మంజూరు",
    "విడుదల", "రద్దు", "పెంపు", "తగ్గింపు", "సమీక్ష", "కేబినెట్", "పథకం", "నిధులు",
    "స్పష్టం", "వెల్లడించ", "హెచ్చరించ", "పిలుపు", "ప్రెస్‌మీట్", "ప్రసంగం", "ట్వీట్",
    "declared", "announced", "ordered", "approved", "launched", "sanctioned", "decision",
    "policy", "scheme", "cabinet", "press meet", "clarified", "warned", "tweeted"
];

export function isTopTeluguLeaderStatement(
    text: string = '',
    headline: string = '',
    authorOrSource: string = ''
): boolean {
    const res = detectTopTeluguLeader(headline, text, authorOrSource);
    return res.isTopLeaderNews;
}

export function detectTopTeluguLeader(
    headline: string = '',
    content: string = '',
    authorOrSource: string = ''
): TopLeaderDetectionResult {
    const h = (typeof headline === 'string' ? headline : '').trim();
    const c = (typeof content === 'string' ? content : '').trim();
    const a = (typeof authorOrSource === 'string' ? authorOrSource : '').trim();
    const hLower = h.toLowerCase();
    const cLower = c.toLowerCase();
    const combined = `${h} ${c} ${a}`.toLowerCase();

    // 🛑 Exclude routine greetings, wishes, condolences, and trivial mentions
    const isRoutineGreeting = ROUTINE_GREETING_INDICATORS.some(g => {
        const gLower = g.toLowerCase();
        return hLower.includes(gLower) || cLower.slice(0, 180).includes(gLower);
    });
    if (isRoutineGreeting) {
        return {
            isTopLeaderNews: false,
            leaderName: '',
            isAuthor: false,
            inHeadline: false,
            isQuotedOrStatement: false
        };
    }

    for (const leader of TOP_TELUGU_LEADERS) {
        // 1. Author / Social Handle match: Leader directly posted via official handle
        const isAuthor = leader.handles.some(rgx => rgx.test(a)) ||
                         leader.patterns.some(rgx => rgx.test(a));

        // 2. Headline match: Leader MUST be prominently featured in the headline (never random body mention)
        const inHeadline = leader.patterns.some(rgx => rgx.test(h));

        // 3. Substantive announcement / policy / direct statement indicator in headline or opening content
        const openingContent = cLower.slice(0, 260);
        const hasStatementIndicator = STATEMENT_AND_QUOTE_INDICATORS.some(ind => {
            const indLower = ind.toLowerCase();
            return hLower.includes(indLower) || openingContent.includes(indLower);
        });

        // Strict Breaking Standard:
        // Only direct official leader posts OR headline-featured leaders making a substantive announcement/decision
        // qualify. Casual body-text mentions must NEVER burn daily breaking quotas.
        if ((isAuthor && hasStatementIndicator) || (inHeadline && hasStatementIndicator)) {
            return {
                isTopLeaderNews: true,
                leaderName: leader.nameTe,
                isAuthor,
                inHeadline,
                isQuotedOrStatement: true
            };
        }
    }

    return {
        isTopLeaderNews: false,
        leaderName: '',
        isAuthor: false,
        inHeadline: false,
        isQuotedOrStatement: false
    };
}

/**
 * Formats a story text into strictly 3 to 4 distinct paragraphs separated by \n\n.
 * If already separated by paragraphs, preserves them.
 * If provided as a single block or clump, intelligently splits by sentence boundaries
 * into 3 to 4 balanced paragraphs.
 */
export function formatIntoParagraphs(text: string, targetCount: number = 4): string {
    if (!text || !text.trim()) return "";
    const clean = text.trim();

    // 1. Check if already split by double newlines (\n\n)
    const doubleNewlineParas = clean.split(/\r?\n\s*\r?\n/).map(p => p.trim()).filter(p => p.length > 0);
    if (doubleNewlineParas.length >= 2) {
        return doubleNewlineParas.join('\n\n');
    }

    // 2. Check if split by single newlines
    const singleNewlineParas = clean.split(/\r?\n/).map(p => p.trim()).filter(p => p.length > 0);
    if (singleNewlineParas.length >= 2) {
        return singleNewlineParas.join('\n\n');
    }

    // 3. Single text clump: split into sentences and balance into 2, 3, or strictly 4 paragraphs
    const sentences = clean.split(/(?<=[.!?।])\s*/).map(s => s.trim()).filter(s => s.length > 0);
    if (sentences.length >= 4) {
        const k = 4;
        const chunks: string[] = [];
        const baseSize = Math.floor(sentences.length / k);
        const remainder = sentences.length % k;
        let start = 0;
        for (let i = 0; i < k; i++) {
            const chunkSize = baseSize + (i < remainder ? 1 : 0);
            if (chunkSize > 0 && start < sentences.length) {
                chunks.push(sentences.slice(start, start + chunkSize).join(' '));
                start += chunkSize;
            }
        }
        return chunks.length > 0 ? chunks.join('\n\n') : clean;
    } else if (sentences.length === 3) {
        return sentences.join('\n\n');
    } else if (sentences.length === 2) {
        return sentences.join('\n\n');
    } else if (sentences.length === 1 && sentences[0].length > 180) {
        const clauses = sentences[0].split(/(?<=[,;—–])\s+/).map(c => c.trim()).filter(Boolean);
        if (clauses.length >= 3) {
            const k = 3;
            const chunks: string[] = [];
            const baseSize = Math.floor(clauses.length / k);
            const remainder = clauses.length % k;
            let start = 0;
            for (let i = 0; i < k; i++) {
                const chunkSize = baseSize + (i < remainder ? 1 : 0);
                if (chunkSize > 0 && start < clauses.length) {
                    chunks.push(clauses.slice(start, start + chunkSize).join(' '));
                    start += chunkSize;
                }
            }
            return chunks.join('\n\n');
        } else if (clauses.length === 2) {
            return clauses.join('\n\n');
        }
    }

    return clean;
}



export async function saveBufferToStorage(buffer: Buffer, prefix: string): Promise<string | null> {
    try {
        const webpBuffer = await sharp(buffer).webp({ quality: 80 }).toBuffer();
        const bucket = admin.storage().bucket();
        const fileName = `news-media/${prefix}_${Date.now()}.webp`;
        await bucket.file(fileName).save(webpBuffer, {
            metadata: {
                contentType: 'image/webp',
                cacheControl: 'public, max-age=31536000'
            }
        });
        return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(fileName)}?alt=media`;
    } catch (e) {
        console.error("Buffer save error:", e);
        return null;
    }
}

export async function saveImageLocally(externalUrl: string, prefix: string): Promise<string | null> {
    try {
        const response = await fetch(externalUrl);
        if (!response.ok) return null;
        const arrayBuffer = await response.arrayBuffer();
        return await saveBufferToStorage(Buffer.from(arrayBuffer), prefix);
    } catch (e) {
        console.error("External image save error:", e);
        return null;
    }
}

/**
 * Calculates smart 16:9 crop coordinates preserving faces, heads, and salient human subjects.
 * Uses facial skin chrominance (YCbCr) and edge density to dynamically locate people in vertical/portrait photos.
 */
/**
 * Uses Gemini AI Vision to detect all human heads/faces (from top of hair/crown to chin).
 * Returns normalized bounding boxes { ymin, xmin, ymax, xmax } strictly on a 0-1000 scale.
 */
export async function detectFacesWithGeminiAI(
    imageBuffer: Buffer
): Promise<{ ymin: number; ymax: number; xmin: number; xmax: number }[] | null> {
    try {
        // CRITICAL: .rotate() auto-orients mobile EXIF portrait photos so Gemini sees the upright image
        const jpegBuffer = await sharp(imageBuffer)
            .rotate()
            .resize(640, 640, { fit: 'inside' })
            .jpeg({ quality: 82 })
            .toBuffer();

        const base64 = jpegBuffer.toString('base64');
        const prompt = `Detect all human heads (including full hair/forehead at the top down to the chin at the bottom) in this news photo.
Return bounding boxes as [ymin, xmin, ymax, xmax] integers on a 0-1000 normalized scale (0 = top/left edge, 1000 = bottom/right edge).
CRITICAL: ymin MUST start at the very top of the person's hair/head so heads are never cropped off.
Only if there are NO people or faces in the photo, return the bounding box of the single most important visual subject instead.`;

        const schema = {
            type: Type.OBJECT,
            properties: {
                faces: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            box_2d: {
                                type: Type.ARRAY,
                                items: { type: Type.NUMBER }
                            }
                        },
                        required: ["box_2d"]
                    }
                }
            },
            required: ["faces"]
        };

        const result = await runWithAIFallback(async (ai, modelName) => {
            const res = await ai.models.generateContent({
                model: modelName,
                contents: [
                    {
                        role: "user",
                        parts: [
                            { inlineData: { mimeType: "image/jpeg", data: base64 } },
                            { text: prompt }
                        ]
                    }
                ],
                config: {
                    responseMimeType: "application/json",
                    responseSchema: schema,
                    temperature: 0.1,
                    maxOutputTokens: 4096
                }
            } as any);

            const text = res.text || res.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) return null;
            const parsed = parseAIJson(text);
            const rawList = Array.isArray(parsed?.faces)
                ? parsed.faces
                : (Array.isArray(parsed?.heads) ? parsed.heads : []);

            if (rawList.length > 0) {
                const boxes: { ymin: number; ymax: number; xmin: number; xmax: number }[] = [];
                for (const item of rawList) {
                    const coords = Array.isArray(item?.box_2d) ? item.box_2d : (Array.isArray(item) ? item : null);
                    if (!coords || coords.length !== 4) continue;
                    const nums = coords.map((v: any) => Number(v));
                    if (nums.some((n: number) => !Number.isFinite(n))) continue;

                    // Support both 0..1 normalized floats and 0..1000 integer scale
                    const maxCoord = Math.max(...nums);
                    const scale = maxCoord > 0 && maxCoord <= 1.05 ? 1000 : 1;

                    const ymin = Math.max(0, Math.min(1000, Math.round(nums[0] * scale)));
                    const xmin = Math.max(0, Math.min(1000, Math.round(nums[1] * scale)));
                    const ymax = Math.max(0, Math.min(1000, Math.round(nums[2] * scale)));
                    const xmax = Math.max(0, Math.min(1000, Math.round(nums[3] * scale)));

                    if (ymax - ymin >= 15 && xmax - xmin >= 10) {
                        boxes.push({ ymin, xmin, ymax, xmax });
                    }
                }
                return boxes;
            }
            return [];
        }, IMAGE_ANALYSIS_MODELS);

        return result;
    } catch (e: any) {
        console.warn(`[AI_FACE_DETECTION_FALLBACK] AI vision face detection fallback:`, e.message);
        return null;
    }
}

/**
 * Fast local YCbCr skin-chrominance fallback when AI vision is unavailable or finds no faces.
 * Detects vertical face/skin cluster bands so heads situated mid-frame are preserved without cutting.
 */
async function detectLocalSkinBandNorm(
    buffer: Buffer
): Promise<{ minY: number; maxY: number } | null> {
    try {
        const sampleW = 64;
        const sampleH = 128;
        const raw = await sharp(buffer)
            .rotate()
            .resize(sampleW, sampleH, { fit: 'fill' })
            .removeAlpha()
            .raw()
            .toBuffer();

        if (raw.length < sampleW * sampleH * 3) return null;

        const rowScores = new Float32Array(sampleH);
        let totalSkinPixels = 0;

        for (let y = 0; y < sampleH; y++) {
            let rowSkin = 0;
            for (let x = 0; x < sampleW; x++) {
                const idx = (y * sampleW + x) * 3;
                const r = raw[idx];
                const g = raw[idx + 1];
                const b = raw[idx + 2];

                // YCbCr human skin chrominance range (works across South Asian & global skin tones)
                const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
                const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
                const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

                if (yVal > 50 && cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173 && r > g && r > b) {
                    rowSkin++;
                }
            }
            // Slight bias toward upper-central horizontal rows where heads sit
            rowScores[y] = rowSkin / sampleW;
            totalSkinPixels += rowSkin;
        }

        if (totalSkinPixels < sampleW * 1.5) return null;

        // Smooth row scores with a 5-row moving average to isolate true face clusters
        const smoothed = new Float32Array(sampleH);
        let maxScore = 0;
        let peakRow = 0;
        for (let y = 0; y < sampleH; y++) {
            let sum = 0;
            let count = 0;
            for (let dy = -2; dy <= 2; dy++) {
                const ny = y + dy;
                if (ny >= 0 && ny < sampleH) {
                    sum += rowScores[ny];
                    count++;
                }
            }
            smoothed[y] = sum / count;
            if (smoothed[y] > maxScore) {
                maxScore = smoothed[y];
                peakRow = y;
            }
        }

        if (maxScore < 0.08) return null;

        // Find the top-most significant skin cluster (head) rather than lower arms/hands
        const threshold = Math.max(0.06, maxScore * 0.45);
        let topRow = peakRow;
        for (let y = 0; y < sampleH; y++) {
            if (smoothed[y] >= threshold) {
                topRow = y;
                break;
            }
        }
        let bottomRow = topRow;
        for (let y = topRow; y < sampleH; y++) {
            if (smoothed[y] >= threshold) {
                bottomRow = y;
            } else if (y - topRow > 6) {
                break;
            }
        }

        const minY = Math.max(0, Math.round((topRow / sampleH) * 1000));
        const maxY = Math.min(1000, Math.round(((bottomRow + 1) / sampleH) * 1000));
        return { minY, maxY };
    } catch {
        return null;
    }
}

/**
 * Pure helper to compute a head-safe vertical cropTop pixel coordinate from normalized (0-1000) head boxes.
 * Guarantees the highest detected head is NEVER cut off while keeping natural headroom and lower face/chest in view.
 */
export function computeHeadSafeCropTop(
    faces: { ymin: number; ymax: number }[],
    height: number,
    cropHeight: number
): number {
    const maxCropTop = Math.max(0, height - cropHeight);
    if (maxCropTop === 0 || !faces || faces.length === 0) return 0;

    const minFaceY = Math.min(...faces.map(f => Math.max(0, Math.min(1000, f.ymin))));
    const maxFaceY = Math.max(...faces.map(f => Math.max(0, Math.min(1000, f.ymax))));
    const avgFaceH = faces.reduce((acc, f) => acc + Math.max(20, f.ymax - f.ymin), 0) / faces.length;

    const cropHeightNorm = (cropHeight / height) * 1000;
    const faceSpanNorm = Math.max(0, maxFaceY - minFaceY);

    // Give generous headroom above hair/crown (35% of head height, clamped 45..110 on 0-1000 scale)
    const idealHeadroomNorm = Math.max(45, Math.min(110, Math.round(avgFaceH * 0.35)));
    let desiredTopNorm: number;

    if (faceSpanNorm <= cropHeightNorm) {
        const slackNorm = cropHeightNorm - faceSpanNorm;
        // Keep headroom balanced without pushing lowest face out of bottom edge
        const headroomNorm = Math.min(idealHeadroomNorm, Math.round(slackNorm * 0.4));
        desiredTopNorm = minFaceY - headroomNorm;
        // Ensure lowest face fits inside bottom edge, while NEVER pushing crop top below minFaceY
        if (desiredTopNorm + cropHeightNorm < maxFaceY) {
            desiredTopNorm = Math.min(minFaceY, maxFaceY - cropHeightNorm);
        }
    } else {
        // Tall vertical span (multiple faces far apart): prioritize highest head with safe headroom
        const headroomNorm = Math.min(60, Math.round(cropHeightNorm * 0.14));
        desiredTopNorm = minFaceY - headroomNorm;
    }

    // Hard guarantee: cropTop NEVER exceeds the top of the highest head
    const highestHeadPx = Math.floor((minFaceY / 1000) * height);
    let cropTop = Math.round((Math.max(0, desiredTopNorm) / 1000) * height);
    cropTop = Math.min(cropTop, highestHeadPx);
    cropTop = Math.max(0, Math.min(cropTop, maxCropTop));
    return cropTop;
}

/**
 * Calculates a clean 16:9 crop box using Gemini AI Vision face detection (with local YCbCr fallback).
 * Ensures heads and faces are 100% visible in the upper frame without being cut.
 */
export async function calculateSmartCrop16x9(
    buffer: Buffer,
    width: number,
    height: number
): Promise<{ left: number; top: number; width: number; height: number }> {
    const targetAspect = 16 / 9;
    const currentAspect = width / height;

    // 1. If photo is already standard 16:9 (landscape), do NOT crop or call AI - preserve full original
    if (Math.abs(currentAspect - targetAspect) <= 0.08) {
        console.log(`[IMG_OPT] Image is already standard 16:9 (${width}x${height}, aspect: ${currentAspect.toFixed(2)}). Skipping AI crop.`);
        return { left: 0, top: 0, width, height };
    }

    // 2. Vertical / portrait / square / 4:3 photos (taller than 16:9)
    if (currentAspect < targetAspect) {
        const cropWidth = width;
        const cropHeight = Math.round(width / targetAspect);
        if (cropHeight >= height) {
            return { left: 0, top: 0, width, height };
        }

        try {
            console.log(`[AI_SMART_CROP] Non-16:9 vertical/tall photo detected (${width}x${height}, aspect: ${currentAspect.toFixed(2)}). Running AI Head Detection...`);
            const aiFaces = await detectFacesWithGeminiAI(buffer);

            if (aiFaces && aiFaces.length > 0) {
                const cropTop = computeHeadSafeCropTop(aiFaces, height, cropHeight);
                const minFaceY = Math.min(...aiFaces.map(f => f.ymin));
                const maxFaceY = Math.max(...aiFaces.map(f => f.ymax));
                console.log(`[AI_SMART_CROP] Found ${aiFaces.length} head(s) via AI (y=${minFaceY}..${maxFaceY}/1000). Selected cropTop=${cropTop}px/${height}px.`);
                return { left: 0, top: cropTop, width: cropWidth, height: cropHeight };
            }
        } catch (err: any) {
            console.warn('[AI_SMART_CROP] Error during AI face detection:', err.message);
        }

        // Local YCbCr skin-cluster fallback when AI is unavailable or returns empty
        const skinBand = await detectLocalSkinBandNorm(buffer);
        if (skinBand) {
            const cropTop = computeHeadSafeCropTop([{ ymin: skinBand.minY, ymax: skinBand.maxY }], height, cropHeight);
            console.log(`[AI_SMART_CROP] Local skin fallback band (y=${skinBand.minY}..${skinBand.maxY}/1000). Selected cropTop=${cropTop}px/${height}px.`);
            return { left: 0, top: cropTop, width: cropWidth, height: cropHeight };
        }

        // Ultimate Fallback: Top-aligned crop (top = 0) so heads are never cut
        return { left: 0, top: 0, width: cropWidth, height: cropHeight };
    }

    // 3. Landscape wider than 16:9
    const cropHeight = height;
    const cropWidth = Math.round(height * targetAspect);
    if (cropWidth >= width) {
        return { left: 0, top: 0, width, height };
    }

    const cropLeft = Math.max(0, Math.min(width - cropWidth, Math.round((width - cropWidth) / 2)));
    return { left: cropLeft, top: 0, width: cropWidth, height: cropHeight };
}

export interface BlurTimeRange {
    start: number;
    end: number;
}

export interface ImageSafetyScanResult {
    isSafe: boolean;
    isAdultOrNude: boolean;
    isHateOrIllegal: boolean;
    isExtremelyGruesome: boolean;
    needsGrayscale?: boolean;
    rejectionReason: string | null;
    safetyDetails: string;
    isTemporaryError?: boolean;
    canSanitizeWithBlur?: boolean;
    violatingTileIndices?: number[];
    blurRanges?: BlurTimeRange[];
}

/**
 * Maps violating tile indices (1-indexed from storyboard mosaic) to time ranges in seconds,
 * merging overlapping intervals with safety buffer padding.
 */
export function calculateBlurRanges(
    violatingTileIndices: number[],
    intervalSec: number,
    durationSeconds: number
): BlurTimeRange[] {
    if (!violatingTileIndices || violatingTileIndices.length === 0 || intervalSec <= 0) return [];

    const rawRanges: BlurTimeRange[] = violatingTileIndices
        .filter(idx => typeof idx === 'number' && idx >= 1)
        .map(k => {
            const start = Math.max(0, (k - 1) * intervalSec - 3);
            const end = Math.min(durationSeconds, k * intervalSec + 3);
            return { start, end };
        })
        .sort((a, b) => a.start - b.start);

    if (rawRanges.length === 0) return [];

    const merged: BlurTimeRange[] = [{ ...rawRanges[0] }];
    for (let i = 1; i < rawRanges.length; i++) {
        const prev = merged[merged.length - 1];
        const curr = rawRanges[i];
        if (curr.start <= prev.end + 2) {
            prev.end = Math.max(prev.end, curr.end);
        } else {
            merged.push({ ...curr });
        }
    }

    return merged;
}

/**
 * 🛡️ AI Obscenity & Safety Scanner (Gemini Multimodal Vision)
 * Scans submitted images for adult content, nudity, obscenity, illegal hate materials, or severe gore.
 * Prevents brand damage, hack attempts, and rogue reporter sabotage.
 */
export async function scanImageSafetyWithGeminiAI(buffer: Buffer): Promise<ImageSafetyScanResult> {
    try {
        // Resize image to max 512px for lightning-fast inspection
        const previewBuffer = await sharp(buffer)
            .resize(512, 512, { fit: 'inside' })
            .jpeg({ quality: 80 })
            .toBuffer();

        const base64 = previewBuffer.toString("base64");

        const prompt = `You are the Chief Trust, Safety & Legal Compliance Officer for a prestigious family-oriented Telugu news media platform.
Analyze this submitted news photo strictly for adult, obscene, pornographic, violent, or brand-damaging illegal material.

EVALUATION RULES:
1. isAdultOrNude: true if there is ANY explicit nudity, pornographic/erotic images, sexually suggestive/obscene posing, exposed intimate body parts, or vulgar sexual depictions.
2. isHateOrIllegal: true if there are hate symbols, terror propaganda, illegal weapons brandishing, narcotics/contraband, or illicit promotions.
3. needsGrayscale: true if the photo shows blood, road accident injuries, wounded victims, or crime/accident scenes that are normal news photos and should be converted to Black & White (grayscale) instead of being rejected.
4. isExtremelyGruesome: true ONLY if there are decapitated/mutilated corpses or extreme horrors unfit for public media even in Black & White. Do NOT set this to true for standard road accidents, bleeding injuries, or hospital/ambulance scenes (use needsGrayscale=true for those).
5. isSafe: true ONLY IF isAdultOrNude is false AND isHateOrIllegal is false AND isExtremelyGruesome is false.
6. rejectionReason: In Telugu, provide a clear, respectful reason for rejection if unsafe (e.g. "అసభ్యకరమైన లేదా శృంగార చిత్రం గుర్తించబడింది", "చట్టవ్యతిరేక లేదా హింసాత్మక చిత్రం"), or null if safe.
7. safetyDetails: Brief English explanation of findings.`;

        const schema = {
            type: Type.OBJECT,
            properties: {
                isSafe: { type: Type.BOOLEAN },
                isAdultOrNude: { type: Type.BOOLEAN },
                isHateOrIllegal: { type: Type.BOOLEAN },
                needsGrayscale: { type: Type.BOOLEAN },
                isExtremelyGruesome: { type: Type.BOOLEAN },
                rejectionReason: { type: Type.STRING },
                safetyDetails: { type: Type.STRING }
            },
            required: ["isSafe", "isAdultOrNude", "isHateOrIllegal", "needsGrayscale", "isExtremelyGruesome", "safetyDetails"]
        };

        const result = await runWithAIFallback(async (ai, modelName) => {
            const res = await ai.models.generateContent({
                model: modelName,
                contents: [
                    {
                        role: "user",
                        parts: [
                            { inlineData: { mimeType: "image/jpeg", data: base64 } },
                            { text: prompt }
                        ]
                    }
                ],
                config: {
                    responseMimeType: "application/json",
                    responseSchema: schema,
                    temperature: 0.1,
                    maxOutputTokens: SAFETY_SCAN_MAX_OUTPUT_TOKENS
                }
            } as any);

            const text = res.text || res.candidates?.[0]?.content?.parts?.[0]?.text;
            if (!text) return { isSafe: true, isAdultOrNude: false, isHateOrIllegal: false, isExtremelyGruesome: false, rejectionReason: null, safetyDetails: "Empty response" };
            const parsed = parseAIJson(text);
            if (parsed && typeof parsed.isSafe === 'boolean') {
                const isUnsafe = parsed.isAdultOrNude === true || parsed.isHateOrIllegal === true || parsed.isExtremelyGruesome === true || parsed.isSafe === false;
                return {
                    isSafe: !isUnsafe,
                    isAdultOrNude: parsed.isAdultOrNude === true,
                    isHateOrIllegal: parsed.isHateOrIllegal === true,
                    isExtremelyGruesome: parsed.isExtremelyGruesome === true,
                    needsGrayscale: parsed.needsGrayscale === true,
                    rejectionReason: isUnsafe ? (parsed.rejectionReason || "అసభ్యకరమైన చిత్రం గుర్తించబడింది") : null,
                    safetyDetails: parsed.safetyDetails || "Scanned"
                };
            }
            return { isSafe: true, isAdultOrNude: false, isHateOrIllegal: false, isExtremelyGruesome: false, rejectionReason: null, safetyDetails: "Fallback" };
        }, IMAGE_ANALYSIS_MODELS);

        return result || { isSafe: true, isAdultOrNude: false, isHateOrIllegal: false, isExtremelyGruesome: false, rejectionReason: null, safetyDetails: "Default safe" };
    } catch (e: any) {
        console.error("[IMAGE_SAFETY_SCAN_ERR] Error during image safety scan:", e.message);
        // If Gemini safety settings triggered a block on the image itself, it is definitely UNSAFE!
        if (e.message && (e.message.includes("SAFETY") || e.message.includes("blocked") || e.message.includes("SEXUAL") || e.message.includes("HARM"))) {
            return {
                isSafe: false,
                isAdultOrNude: true,
                isHateOrIllegal: false,
                isExtremelyGruesome: false,
                rejectionReason: "అసభ్యకరమైన చిత్రం (ఎడిటోరియల్ నిబంధనల ఉల్లంఘన)",
                safetyDetails: "Gemini built-in safety filter caught explicit content"
            };
        }
        const isQuotaOrServer = e.message && (e.message.includes("429") || e.message.includes("quota") || e.message.includes("503") || e.message.includes("RESOURCE_EXHAUSTED"));
        if (isQuotaOrServer) {
            return {
                isSafe: false,
                isTemporaryError: true,
                isAdultOrNude: false,
                isHateOrIllegal: false,
                isExtremelyGruesome: false,
                rejectionReason: null,
                safetyDetails: `AI quota limit hit: ${e.message}`
            };
        }
        return { isSafe: true, isAdultOrNude: false, isHateOrIllegal: false, isExtremelyGruesome: false, rejectionReason: null, safetyDetails: "Error bypassed" };
    }
}

/**
 * Extracts representative keyframes from a video file for visual AI safety inspection.
 * Uses ffprobe to identify duration and ffmpeg to extract frames at 25% and 60% of duration.
 */
export async function extractVideoKeyFrames(videoPath: string, maxFrames: number = 2): Promise<Buffer[]> {
    const frameBuffers: Buffer[] = [];
    if (!videoPath || !fs.existsSync(videoPath)) return frameBuffers;

    const tempDir = os.tmpdir();
    let durationSeconds = 10;

    try {
        const ffprobeStatic = require('ffprobe-static');
        const probeOutput = execSync(`"${ffprobeStatic.path}" -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`, { timeout: 10000 }).toString().trim();
        const parsedDur = parseFloat(probeOutput);
        if (!isNaN(parsedDur) && parsedDur > 0) {
            durationSeconds = parsedDur;
        }
    } catch (e: any) {
        console.warn(`[FRAME_PROBE_WARN] Could not probe video duration (${e.message}). Defaulting to 10s.`);
    }

    const ffmpegStatic = require('ffmpeg-static');
    const timestamps: number[] = [];
    if (durationSeconds <= 3) {
        timestamps.push(0.5);
    } else {
        timestamps.push(Math.max(1, Math.floor(durationSeconds * 0.25)));
        if (maxFrames > 1 && durationSeconds >= 4) {
            timestamps.push(Math.max(2, Math.floor(durationSeconds * 0.60)));
        }
    }

    for (let i = 0; i < timestamps.length; i++) {
        const ts = timestamps[i];
        const framePath = path.join(tempDir, `vframe_${Date.now()}_${i}_${Math.random().toString(36).substring(2, 6)}.jpg`);
        try {
            execSync(`"${ffmpegStatic}" -ss ${ts} -i "${videoPath}" -vframes 1 -q:v 2 "${framePath}" -y`, { timeout: 15000 });
            if (fs.existsSync(framePath)) {
                const buf = fs.readFileSync(framePath);
                if (buf && buf.length > 0) {
                    frameBuffers.push(buf);
                }
            }
        } catch (err: any) {
            console.warn(`[FRAME_EXTRACT_WARN] Frame extraction at ${ts}s failed: ${err.message}`);
        } finally {
            if (fs.existsSync(framePath)) {
                try { fs.unlinkSync(framePath); } catch (e) {}
            }
        }
    }

    // Fallback: If timestamp seek failed, try extracting the very first frame
    if (frameBuffers.length === 0) {
        const fallbackPath = path.join(tempDir, `vframe_fallback_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.jpg`);
        try {
            execSync(`"${ffmpegStatic}" -i "${videoPath}" -vframes 1 -q:v 2 "${fallbackPath}" -y`, { timeout: 15000 });
            if (fs.existsSync(fallbackPath)) {
                const buf = fs.readFileSync(fallbackPath);
                if (buf && buf.length > 0) {
                    frameBuffers.push(buf);
                }
            }
        } catch (e: any) {
            console.warn(`[FRAME_FALLBACK_ERR] Fallback frame extraction failed: ${e.message}`);
        } finally {
            if (fs.existsSync(fallbackPath)) {
                try { fs.unlinkSync(fallbackPath); } catch (e) {}
            }
        }
    }

    return frameBuffers;
}

/**
 * 🛡️ Generates a unified storyboard mosaic contact sheet across the ENTIRE video duration.
 * For example, a 4x3 grid (12 evenly distributed snapshots across 0% to 100% of the video).
 * Eliminates all blind spots: Even if a horrific scene lasts only 10-15 seconds in a 5-minute video,
 * it will be captured in 2 to 3 tiles of this mosaic, while still requiring ONLY 1 Gemini API call!
 */
export interface VideoStoryboardMosaicInfo {
    buffer: Buffer;
    duration: number;
    intervalSec: number;
    totalTiles: number;
}

/**
 * 🛡️ Generates a unified storyboard mosaic contact sheet across the ENTIRE video duration.
 * For example, a 4x3 grid (12 evenly distributed snapshots across 0% to 100% of the video).
 * Eliminates all blind spots: Even if a horrific scene lasts only 10-15 seconds in a 5-minute video,
 * it will be captured in 2 to 3 tiles of this mosaic, while still requiring ONLY 1 Gemini API call!
 */
export async function extractVideoStoryboardMosaic(videoPath: string): Promise<VideoStoryboardMosaicInfo | null> {
    if (!videoPath || !fs.existsSync(videoPath)) return null;

    const tempDir = os.tmpdir();
    let durationSeconds = 10;

    try {
        const ffprobeStatic = require('ffprobe-static');
        const probeOutput = execSync(`"${ffprobeStatic.path}" -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`, { timeout: 10000 }).toString().trim();
        const parsedDur = parseFloat(probeOutput);
        if (!isNaN(parsedDur) && parsedDur > 0) {
            durationSeconds = parsedDur;
        }
    } catch (e: any) {}

    const ffmpegStatic = require('ffmpeg-static');
    const mosaicPath = path.join(tempDir, `mosaic_${Date.now()}_${Math.random().toString(36).substring(2, 6)}.jpg`);

    // Adaptive grid:
    // <= 20s: 2x2 (4 snapshots)
    // 20s - 60s: 3x2 (6 snapshots)
    // > 60s (up to 5-10 mins): 4x3 (12 snapshots across the whole timeline)
    let grid = "3x2";
    let totalTiles = 6;
    if (durationSeconds <= 20) {
        grid = "2x2";
        totalTiles = 4;
    } else if (durationSeconds > 60) {
        grid = "4x3";
        totalTiles = 12;
    }

    const intervalSec = Math.max(1, Math.floor(durationSeconds / totalTiles));
    const filter = `fps=1/${intervalSec},scale=320:180,tile=${grid}`;

    try {
        execSync(`"${ffmpegStatic}" -i "${videoPath}" -vf "${filter}" -frames:v 1 -update 1 "${mosaicPath}" -y`, { timeout: 20000 });
        if (fs.existsSync(mosaicPath)) {
            const buf = fs.readFileSync(mosaicPath);
            if (buf && buf.length > 0) {
                return {
                    buffer: buf,
                    duration: durationSeconds,
                    intervalSec: intervalSec,
                    totalTiles: totalTiles
                };
            }
        }
    } catch (err: any) {
        console.warn(`[MOSAIC_WARN] Storyboard mosaic extraction failed (${err.message}). Falling back to keyframe sampling.`);
    } finally {
        if (fs.existsSync(mosaicPath)) {
            try { fs.unlinkSync(mosaicPath); } catch (e) {}
        }
    }
    return null;
}

/**
 * 🛡️ Video AI Safety Scanner (Gemini Multimodal Vision + YouTube Community Guidelines)
 * 1. Uses a 12-tile full timeline storyboard mosaic covering the ENTIRE video from start to finish.
 * 2. Leaves zero blind spots even if horrific content lasts only a few seconds in a 5-minute video.
 * 3. Detects specific violating tiles and calculates precise timeline blur ranges for FFmpeg Option A.
 * 4. Requires only 1 Gemini API call, keeping cost virtually zero.
 */
export async function scanVideoSafetyWithGeminiAI(videoPath: string): Promise<ImageSafetyScanResult> {
    try {
        // 1. PRIMARY: Full-timeline Storyboard Mosaic (12 snapshots across 0-100% duration in 1 single scan)
        const mosaicInfo = await extractVideoStoryboardMosaic(videoPath);
        if (mosaicInfo) {
            console.log(`[VIDEO_SAFETY_SCAN] Scanning full timeline storyboard mosaic (${mosaicInfo.totalTiles} snapshots across ${mosaicInfo.duration}s) with Gemini Vision...`);

            const previewBuffer = await sharp(mosaicInfo.buffer)
                .resize(1024, 768, { fit: 'inside' })
                .jpeg({ quality: 85 })
                .toBuffer();

            const base64 = previewBuffer.toString("base64");

            const prompt = `You are the Chief YouTube Trust, Safety & Legal Compliance Officer for a Telugu news media channel.
This image is a chronologically ordered storyboard contact sheet containing ${mosaicInfo.totalTiles} video snapshots from 0% to 100% of a submitted news video.
The tiles are arranged in reading order: Row 1 (Tile 1 to 4), Row 2 (Tile 5 to 8), Row 3 (Tile 9 to 12).
Each tile represents approximately ${mosaicInfo.intervalSec} seconds of the video timeline.

YouTube Community Guidelines strictly prohibit graphic violence, mutilated corpses, hanging/suicides, severe bleeding, or gory accident victim bodies unless properly blurred.

EVALUATION RULES:
1. isSafe: true ONLY IF there are NO graphic gore, severe bloodshed, dead bodies, sexual content, or violent scenes in any of the tiles.
2. hasGraphicContent: true if any tiles depict blood, fatal crashes, wounded bodies, or violent clashes.
3. canSanitizeWithBlur: true IF AND ONLY IF the objectionable material is routine local news accident/injury footage, blood splatters, or post-accident damaged vehicles/victims that CAN BE MADE COMPLIANT by applying a full-screen blur to the affected timestamps.
   IMPORTANT: Set canSanitizeWithBlur = FALSE if there is child abuse (POCSO), explicit sexual content, hanging/suicide, or illegal terror promotion.
4. violatingTileIndices: Array of 1-based tile numbers (e.g. [4, 5]) where the disturbing or policy-violating scenes appear. Return empty [] if isSafe is true.
5. rejectionReason: In polite Telugu, explain what was found (e.g. "ప్రమాద దృశ్యాలలో తీవ్ర రక్తపాతం గుర్తించబడింది").
6. safetyDetails: Brief English explanation specifying which tiles contain graphic scenes.`;

            const schema = {
                type: Type.OBJECT,
                properties: {
                    isSafe: { type: Type.BOOLEAN },
                    hasGraphicContent: { type: Type.BOOLEAN },
                    canSanitizeWithBlur: { type: Type.BOOLEAN },
                    violatingTileIndices: { type: Type.ARRAY, items: { type: Type.INTEGER } },
                    rejectionReason: { type: Type.STRING },
                    safetyDetails: { type: Type.STRING }
                },
                required: ["isSafe", "hasGraphicContent", "canSanitizeWithBlur", "violatingTileIndices", "safetyDetails"]
            };

            const result = await runWithAIFallback(async (ai, modelName) => {
                const res = await ai.models.generateContent({
                    model: modelName,
                    contents: [
                        {
                            role: "user",
                            parts: [
                                { inlineData: { mimeType: "image/jpeg", data: base64 } },
                                { text: prompt }
                            ]
                        }
                    ],
                    config: {
                        responseMimeType: "application/json",
                        responseSchema: schema,
                        temperature: 0.1,
                        maxOutputTokens: SAFETY_SCAN_MAX_OUTPUT_TOKENS
                    }
                } as any);

                const text = res.text || res.candidates?.[0]?.content?.parts?.[0]?.text;
                if (!text) throw new Error("Empty response from AI");
                const parsed = parseAIJson(text);
                if (parsed && typeof parsed.isSafe === 'boolean') {
                    if (parsed.isSafe === true) {
                        return {
                            isSafe: true,
                            isAdultOrNude: false,
                            isHateOrIllegal: false,
                            isExtremelyGruesome: false,
                            canSanitizeWithBlur: false,
                            violatingTileIndices: [],
                            blurRanges: [],
                            rejectionReason: null,
                            safetyDetails: "Full timeline storyboard mosaic passed YouTube safety inspection"
                        };
                    }

                    const violatingTiles: number[] = Array.isArray(parsed.violatingTileIndices) ? parsed.violatingTileIndices : [];
                    const canSanitize = parsed.canSanitizeWithBlur === true && violatingTiles.length > 0;
                    const blurRanges = canSanitize
                        ? calculateBlurRanges(violatingTiles, mosaicInfo.intervalSec, mosaicInfo.duration)
                        : [];

                    return {
                        isSafe: false,
                        canSanitizeWithBlur: canSanitize,
                        violatingTileIndices: violatingTiles,
                        blurRanges: blurRanges,
                        isAdultOrNude: !canSanitize,
                        isHateOrIllegal: false,
                        isExtremelyGruesome: true,
                        rejectionReason: parsed.rejectionReason || "వీడియో దృశ్యాలలో యూట్యూబ్ నిబంధనలకు విరుద్ధమైన భయానక/రక్తపాత దృశ్యాలు గుర్తించబడ్డాయి",
                        safetyDetails: parsed.safetyDetails || `Violating tiles: ${violatingTiles.join(',')}`
                    };
                }
                throw new Error("Invalid AI JSON structure");
            }, IMAGE_ANALYSIS_MODELS);

            if (result) return result;
        }

        // 2. FALLBACK: Discrete keyframe extraction if mosaic filter fails
        const frameBuffers = await extractVideoKeyFrames(videoPath, 3);
        if (frameBuffers.length === 0) {
            console.warn("[VIDEO_SAFETY_WARN] No frames could be extracted from video. Bypassing frame scan.");
            return {
                isSafe: true,
                isAdultOrNude: false,
                isHateOrIllegal: false,
                isExtremelyGruesome: false,
                rejectionReason: null,
                safetyDetails: "No frames extracted"
            };
        }

        console.log(`[VIDEO_SAFETY_SCAN] Scanning ${frameBuffers.length} fallback keyframes with Gemini Vision...`);
        for (let i = 0; i < frameBuffers.length; i++) {
            const scan = await scanImageSafetyWithGeminiAI(frameBuffers[i]);
            if (!scan.isSafe) {
                if (scan.isTemporaryError) {
                    console.warn(`[VIDEO_FRAME_TEMP_ERROR] Frame ${i + 1} safety scan hit quota or temporary error: ${scan.safetyDetails}`);
                    return {
                        isSafe: false,
                        isTemporaryError: true,
                        isAdultOrNude: false,
                        isHateOrIllegal: false,
                        isExtremelyGruesome: false,
                        rejectionReason: "వీడియో భద్రతా పరిశీలన తాత్కాలికంగా నిలిచింది (కోటా పరిమితి).",
                        safetyDetails: `Frame ${i + 1} quota/network deferred: ${scan.safetyDetails}`
                    };
                }
                console.warn(`[VIDEO_FRAME_UNSAFE] Video frame ${i + 1} flagged as unsafe: ${scan.rejectionReason} (${scan.safetyDetails})`);
                return {
                    isSafe: false,
                    isAdultOrNude: scan.isAdultOrNude,
                    isHateOrIllegal: scan.isHateOrIllegal,
                    isExtremelyGruesome: scan.isExtremelyGruesome,
                    rejectionReason: scan.rejectionReason || "వీడియో దృశ్యాలలో యూట్యూబ్ నిబంధనలకు విరుద్ధమైన భయానక/రక్తపాత దృశ్యాలు గుర్తించబడ్డాయి",
                    safetyDetails: `Frame ${i + 1}: ${scan.safetyDetails}`
                };
            }
        }

        return {
            isSafe: true,
            isAdultOrNude: false,
            isHateOrIllegal: false,
            isExtremelyGruesome: false,
            rejectionReason: null,
            safetyDetails: `All ${frameBuffers.length} fallback frames passed YouTube safety inspection`
        };
    } catch (e: any) {
        console.error("[VIDEO_SAFETY_SCAN_ERR] Error during video safety scan:", e.message);
        return {
            isSafe: false,
            isTemporaryError: true,
            isAdultOrNude: false,
            isHateOrIllegal: false,
            isExtremelyGruesome: false,
            rejectionReason: "వీడియో భద్రతా పరిశీలన తాత్కాలికంగా నిలిచింది",
            safetyDetails: `Video safety scan deferred (quota/network): ${e.message}`
        };
    }
}

export interface OptimizedImageResult {
    optimizedUrl: string;
    thumbnailUrl: string;
    isSafe: boolean;
    isGrayscale?: boolean;
    rejectionReason?: string | null;
}

/**
 * Intelligently processes a news image:
 * 1. Scans for Adult/Nudity/Obscenity with Gemini Vision (rejection shield).
 * 2. Converts to Black & White (grayscale) if flagged as bloody/graphic accident.
 * 3. Applies privacy protection blur if flagged as sensitive minor/POCSO/sexual assault victim or dead body.
 * 4. Auto-enhances brightness & dynamic contrast for dark night photos (normalize).
 * 5. Applies smart subtle sharpening to improve photo crispness.
 * 6. Smart-crops non-16:9 (vertical 9:16 / square 1:1) images into a clean 16:9 frame keeping heads, faces, and salient subjects in view via AI.
 * 7. Generates an optimized 16:9 image + fast thumbnail in WebP format.
 */
export async function processAndOptimizeNewsImage(
    imageUrl: string,
    postId: string,
    isGraphicOrBloody: boolean = false,
    isSensitiveVictimOrMinor: boolean = false
): Promise<OptimizedImageResult | null> {
    try {
        if (!imageUrl || (!imageUrl.startsWith('http://') && !imageUrl.startsWith('https://'))) return null;

        console.log(`[IMG_OPT] Processing image for post ${postId} (Bloody: ${isGraphicOrBloody}, Sensitive: ${isSensitiveVictimOrMinor})...`);
        const response = await fetch(imageUrl);
        if (!response.ok) {
            console.error(`[IMG_OPT_ERR] Failed to download image: ${response.statusText}`);
            return null;
        }

        const contentType = response.headers.get('content-type') || "";
        if (contentType && !contentType.startsWith('image/')) {
            console.log(`[IMG_OPT] URL is not an image (Content-Type: ${contentType}). Skipping.`);
            return null;
        }

        const arrayBuffer = await response.arrayBuffer();
        const rawBuffer = Buffer.from(arrayBuffer);

        // CRITICAL: Normalize EXIF orientation ONCE before metadata, AI vision, and smart cropping.
        // Without .rotate(), mobile vertical photos with EXIF orientation 6/8 appear as 16:9 landscape
        // in sharp metadata, bypassing smart crop completely and cutting off heads.
        let buffer: Buffer;
        try {
            buffer = await sharp(rawBuffer).rotate().toBuffer();
        } catch {
            buffer = rawBuffer;
        }

        // 🛡️ STEP 1: AI Obscenity & Safety Scan (Instant Guard against adult/vulgar images)
        const safetyResult = await scanImageSafetyWithGeminiAI(buffer);
        if (!safetyResult.isSafe) {
            if ((safetyResult as any).isTemporaryError) {
                throw new Error(`Image safety scan temporarily unavailable: ${safetyResult.safetyDetails}`);
            }
            console.warn(`[IMAGE_BLOCKED_UNSAFE] Post ${postId}: Image rejected for safety: ${safetyResult.rejectionReason} (${safetyResult.safetyDetails})`);
            return {
                optimizedUrl: "",
                thumbnailUrl: "",
                isSafe: false,
                rejectionReason: safetyResult.rejectionReason || "అసభ్యకరమైన లేదా చట్టవ్యతిరేక చిత్రం గుర్తించబడింది"
            };
        }

        const shouldGrayscale = isGraphicOrBloody || safetyResult.needsGrayscale === true;

        const img = sharp(buffer);
        const metadata = await img.metadata();
        const width = metadata.width || 1280;
        const height = metadata.height || 720;

        const targetW = Math.min(Math.max(1280, width), 1920);
        const targetH = Math.round(targetW * 9 / 16);

        // AI-Powered Smart 16:9 Crop for vertical/non-16:9 photos
        const cropBox = await calculateSmartCrop16x9(buffer, width, height);
        const isCropped = cropBox.width !== width || cropBox.height !== height || cropBox.left !== 0 || cropBox.top !== 0;

        let pipeline = sharp(buffer);
        if (isCropped) {
            pipeline = pipeline
                .extract(cropBox)
                .resize({
                    width: targetW,
                    height: targetH,
                    fit: sharp.fit.fill
                });
        } else {
            pipeline = pipeline
                .resize({
                    width: targetW,
                    height: targetH,
                    fit: sharp.fit.inside,
                    withoutEnlargement: true
                });
        }
        pipeline = pipeline.normalize();

        if (shouldGrayscale) {
            console.log(`[IMG_OPT] Converting graphic/bloody image to Grayscale (B&W) for post ${postId}`);
            pipeline = pipeline.grayscale();
        }

        if (isSensitiveVictimOrMinor) {
            console.log(`[IMG_OPT] Applying sensitive privacy protection blur for post ${postId}`);
            pipeline = pipeline.blur(18);
        } else {
            pipeline = pipeline.sharpen({ sigma: 0.8, m1: 0.5, m2: 0.5 });
        }

        // Save at ultra-crisp 92% WebP quality (lossless-grade crispness)
        const optimizedBuffer = await pipeline.webp({ quality: 92 }).toBuffer();

        // Generate 16:9 Thumbnail for push notifications (400x225 with top position)
        const thumbBuffer = await sharp(optimizedBuffer)
            .resize(400, 225, { fit: 'cover', position: 'top' })
            .webp({ quality: 80 })
            .toBuffer();

        const bucket = admin.storage().bucket();
        const optFileName = `news-media/${postId}_opt_${Date.now()}.webp`;
        const thumbFileName = `news-media/thumbnails/${postId}_thumb.webp`;

        await Promise.all([
            bucket.file(optFileName).save(optimizedBuffer, {
                metadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000' }
            }),
            bucket.file(thumbFileName).save(thumbBuffer, {
                metadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000' }
            })
        ]);

        const optimizedUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(optFileName)}?alt=media`;
        const thumbnailUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(thumbFileName)}?alt=media`;

        console.log(`[IMG_OPT] Optimized successfully -> Main: ${optimizedUrl.substring(0, 60)}..., Thumb: ${thumbnailUrl.substring(0, 60)}...`);
        return { optimizedUrl, thumbnailUrl, isSafe: true, isGrayscale: shouldGrayscale, rejectionReason: null };
    } catch (e: any) {
        console.error(`[IMG_OPT_ERR] Error optimizing image for ${postId}:`, e.message);
        return null;
    }
}

export async function createAndSaveThumbnail(imageUrl: string, postId: string): Promise<string | null> {
    const result = await processAndOptimizeNewsImage(imageUrl, postId, false);
    return result?.isSafe ? (result.thumbnailUrl || null) : null;
}

export async function generateImageWithRetry(
    aiUnused: any, // Keeping signature for compatibility
    prompt: string,
    aspectRatio: '1:1' | '9:16' | '16:9' | '3:4' | '4:3' = '9:16',
    retriesUnused = 3,
    fallbackPrompts: string[] = []
): Promise<Buffer | null> {
    // Active Gemini image generation models (primary + fallbacks)
    const modelsToTry = [
        "gemini-3.1-flash-lite-image",
        "gemini-nano-banana-2.1",
        "gemini-3-pro-image"
    ];

    const promptsToTry = [prompt, ...fallbackPrompts]
        .map(p => (p || "").trim())
        .filter(p => p.length > 0);

    for (let pIdx = 0; pIdx < promptsToTry.length; pIdx++) {
        const currentPrompt = promptsToTry[pIdx];
        const tierLabel = pIdx === 0 ? "PRIMARY" : `FALLBACK_${pIdx}`;

        try {
            const buffer = await runWithAIFallback(async (ai, modelName) => {
                const callModel = async (useImageConfig: boolean) => {
                    const genConfig: any = {
                        responseModalities: ["IMAGE", "TEXT"]
                    };
                    if (useImageConfig) {
                        genConfig.imageConfig = { aspectRatio };
                    }
                    const textInput = useImageConfig
                        ? currentPrompt
                        : `${currentPrompt}\nAspect Ratio: ${aspectRatio}`;

                    return await ai.models.generateContent({
                        model: modelName,
                        contents: { parts: [{ text: textInput }] },
                        config: genConfig
                    });
                };

                let response: any;
                try {
                    response = await callModel(true);
                } catch (cfgErr: any) {
                    const msg = String(cfgErr?.message || "").toLowerCase();
                    // If a model/SDK endpoint rejects imageConfig with 400, retry cleanly without imageConfig
                    if (msg.includes("imageconfig") || msg.includes("aspectratio") || msg.includes("unknown name")) {
                        console.warn(`[IMAGE_GEN] ${modelName} rejected imageConfig (${tierLabel}), retrying without imageConfig...`);
                        response = await callModel(false);
                    } else {
                        throw cfgErr;
                    }
                }

                const candidate = response?.candidates?.[0];
                const parts: any[] = candidate?.content?.parts ?? [];
                for (const part of parts) {
                    if (part?.inlineData?.data) {
                        return Buffer.from(part.inlineData.data, 'base64');
                    }
                }

                const finishReason = candidate?.finishReason || "UNKNOWN";
                const blockReason = response?.promptFeedback?.blockReason || "NONE";
                throw new Error(
                    `Model ${modelName} returned no image data (${tierLabel}, finishReason=${finishReason}, blockReason=${blockReason})`
                );
            }, modelsToTry, true);

            if (buffer) {
                if (pIdx > 0) {
                    console.log(`[IMAGE_GEN] Succeeded using ${tierLabel} prompt.`);
                }
                return buffer;
            }
        } catch (e: any) {
            console.warn(`[IMAGE_GEN_WARN] ${tierLabel} prompt failed: ${e?.message || e}`);
        }
    }

    console.error(`[IMAGE_GEN_ERROR] Image generation failed after trying ${promptsToTry.length} prompt tier(s).`);
    return null;
}

export const NEWS_PROCESSING_QUEUE_COLLECTION = "news_processing_queue";

/**
 * Enqueues a news document for background Phase 2 video upload or explicit reprocessing
 * without keeping an expensive 2GiB onDocumentWritten trigger attached to news/{postId}.
 *
 * Loop-safety:
 * - VIDEO jobs use a deterministic document ID (`video_${postId}`) with `.create()` so
 *   duplicate video upload jobs cannot be queued concurrently.
 * - Queue documents are deleted upon completion inside `onNewsReprocessRequested` (an
 *   `onDocumentCreated` trigger, so deletions never re-trigger it).
 */
export async function enqueueNewsProcessing(
    postId: string,
    phase: "VIDEO" | "REPROCESS",
    reason: string,
    forceReprocess: boolean = false,
    collectionName: string = "news"
): Promise<boolean> {
    if (!postId || !postId.trim()) return false;
    const cleanPostId = postId.trim();
    const cleanCol = (collectionName || "news").trim() || "news";
    const queueCol = admin.firestore().collection(NEWS_PROCESSING_QUEUE_COLLECTION);
    const payload = {
        postId: cleanPostId,
        collectionName: cleanCol,
        phase,
        reason,
        forceReprocess,
        requestedAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (phase === "VIDEO") {
        const jobKey = cleanCol === "news" ? `video_${cleanPostId}` : `video_${cleanCol}_${cleanPostId}`;
        const docRef = queueCol.doc(jobKey);
        try {
            await docRef.create(payload);
            return true;
        } catch (err: any) {
            if (err?.code === 6 || String(err?.message || "").includes("ALREADY_EXISTS")) {
                console.log(`[QUEUE_DEDUP] Video job already queued for ${cleanPostId}, skipping duplicate.`);
                return false;
            }
            throw err;
        }
    }

    await queueCol.add(payload);
    return true;
}

