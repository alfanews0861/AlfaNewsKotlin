import * as admin from "firebase-admin";
import { Type } from "@google/genai";
import { runWithAIFallback, parseAIJson, formatIntoParagraphs } from "./utils";
import { normalizeCategory, normalizeCategories } from "./categories";
import {
    EDITIONS,
    LanguageCode,
    NewsCollectionName,
    StateCode,
    resolveStateCode,
    validateLanguageForState,
} from "./editions";

export type ExpansionLanguage = "hi" | "pa" | "gu" | "en";

export interface LocalizedEditorialCopy {
    reviewingStatus: string;
    rejectedStatus: string;
    processingVideoStatus: string;
    publishedStatus: string;
    duplicateRejection: string;
    youtubeSafetyRejection: string;
    unsafeImageRejection: string;
    serverBusyError: string;
    genericError: string;
    videoLabel: string;
    reporterLabel: string;
    locationLabel: string;
    peopleLabel: string;
    orgsLabel: string;
    areasLabel: string;
    downloadAppLine: string;
    blurredNote: string;
}

const LANGUAGE_EDITORIAL_COPY: Record<string, LocalizedEditorialCopy> = {
    te: {
        reviewingStatus: "సబ్ ఎడిటర్లు వార్తను సమీక్షిస్తున్నారు...",
        rejectedStatus: "వార్త ఆమోదించబడలేదు",
        processingVideoStatus: "వీడియో ప్రాసెస్ అవుతోంది...",
        publishedStatus: "వార్త ప్రచురించబడింది",
        duplicateRejection: "ఈ మండలంలో గత కొన్ని గంటల్లో ఈ వార్తాంశం ఇప్పటికే ప్రచురించబడింది.",
        youtubeSafetyRejection: "యూట్యూబ్ కమ్యూనిటీ నిబంధనల ప్రకారం తీవ్ర రక్తపాతం లేదా భయానక దృశ్యాలు అనుమతించబడవు.",
        unsafeImageRejection: "అసభ్యకరమైన లేదా చట్టవ్యతిరేక చిత్రం గుర్తించబడింది",
        serverBusyError: "సర్వర్ రద్దీ వల్ల మీ వార్త పబ్లిష్ కాలేదు. ఒక గంట తర్వాత చూడండి, మీ వార్త పబ్లిష్ అయ్యి ఉంటుంది.",
        genericError: "సాంకేతిక అంతరాయం వల్ల ప్రచురణ ప్రక్రియ తాత్కాలికంగా నిలిచింది. డెస్క్ దీనిని మళ్ళీ పరిశీలిస్తుంది.",
        videoLabel: "వీడియో వార్త",
        reporterLabel: "రిపోర్టర్",
        locationLabel: "స్థలం",
        peopleLabel: "వ్యక్తులు",
        orgsLabel: "సంస్థలు",
        areasLabel: "ప్రాంతాలు",
        downloadAppLine: "మరిన్ని తాజా వార్తల కోసం ఆల్ఫా న్యూస్ యాప్ ని ఇప్పుడే డౌన్లోడ్ చేసుకోండి",
        blurredNote: "[గమనిక: ఈ వీడియోలోని సున్నితమైన ప్రమాద దృశ్యాలు నిబంధనల ప్రకారం బ్లర్ చేయబడ్డాయి / Sensitive scenes blurred]",
    },
    hi: {
        reviewingStatus: "सब-एडिटर खबर की समीक्षा कर रहे हैं...",
        rejectedStatus: "खबर स्वीकृत नहीं की गई",
        processingVideoStatus: "वीडियो प्रोसेस हो रहा है...",
        publishedStatus: "खबर प्रकाशित हो गई",
        duplicateRejection: "आपके क्षेत्र में पिछले कुछ घंटों में यह खबर पहले ही प्रकाशित हो चुकी है।",
        youtubeSafetyRejection: "YouTube समुदाय दिशानिर्देशों के अनुसार अत्यधिक हिंसा या भयावह दृश्य अनुमत नहीं हैं।",
        unsafeImageRejection: "अनुचित या नियम विरुद्ध छवि पाई गई।",
        serverBusyError: "सर्वर व्यस्त होने के कारण खबर प्रकाशन में समय लग रहा है। कृपया कुछ देर बाद देखें, डेस्क इसे पुनः जांच रही है।",
        genericError: "तकनीकी कारण से प्रकाशन अस्थायी रूप से रुका है। संपादकीय डेस्क इसकी पुनः समीक्षा करेगी।",
        videoLabel: "वीडियो समाचार",
        reporterLabel: "रिपोर्टर",
        locationLabel: "स्थान",
        peopleLabel: "व्यक्ति",
        orgsLabel: "संस्थान",
        areasLabel: "क्षेत्र",
        downloadAppLine: "अपने क्षेत्र की ताज़ा खबरों के लिए अभी Alfa News ऐप डाउनलोड करें",
        blurredNote: "[नोट: दिशानिर्देशों के अनुसार इस वीडियो के संवेदनशील दृश्य धुंधले (Blur) किए गए हैं / Sensitive scenes blurred]",
    },
    pa: {
        reviewingStatus: "ਸਬ-ਐਡੀਟਰ ਖ਼ਬਰ ਦੀ ਸਮੀਖਿਆ ਕਰ ਰਹੇ ਹਨ...",
        rejectedStatus: "ਖ਼ਬਰ ਮਨਜ਼ੂਰ ਨਹੀਂ ਕੀਤੀ ਗਈ",
        processingVideoStatus: "ਵੀਡੀਓ ਪ੍ਰੋਸੈਸ ਹੋ ਰਿਹਾ ਹੈ...",
        publishedStatus: "ਖ਼ਬਰ ਪ੍ਰਕਾਸ਼ਿਤ ਹੋ ਗਈ",
        duplicateRejection: "ਤੁਹਾਡੇ ਖੇਤਰ ਵਿੱਚ ਪਿਛਲੇ ਕੁਝ ਘੰਟਿਆਂ ਦੌਰਾਨ ਇਹ ਖ਼ਬਰ ਪਹਿਲਾਂ ਹੀ ਪ੍ਰਕਾਸ਼ਿਤ ਹੋ ਚੁੱਕੀ ਹੈ।",
        youtubeSafetyRejection: "YouTube ਭਾਈਚਾਰਕ ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਅਨੁਸਾਰ ਬਹੁਤ ਜ਼ਿਆਦਾ ਹਿੰਸਾ ਜਾਂ ਭਿਆਨਕ ਦ੍ਰਿਸ਼ਾਂ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਹੈ।",
        unsafeImageRejection: "ਅਣਉਚਿਤ ਜਾਂ ਨਿਯਮਾਂ ਦੇ ਵਿਰੁੱਧ ਤਸਵੀਰ ਪਾਈ ਗਈ।",
        serverBusyError: "ਸਰਵਰ ਰੁੱਝੇ ਹੋਣ ਕਾਰਨ ਪ੍ਰਕਾਸ਼ਨ ਵਿੱਚ ਦੇਰੀ ਹੋ ਰਹੀ ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਕੁਝ ਸਮੇਂ ਬਾਅਦ ਦੇਖੋ।",
        genericError: "ਤਕਨੀਕੀ ਕਾਰਨ ਕਰਕੇ ਪ੍ਰਕਾਸ਼ਨ ਅਸਥਾਈ ਤੌਰ 'ਤੇ ਰੁਕਿਆ ਹੈ। ਸੰਪਾਦਕੀ ਡੈਸਕ ਮੁੜ ਸਮੀਖਿਆ ਕਰੇਗੀ।",
        videoLabel: "ਵੀਡੀਓ ਖ਼ਬਰ",
        reporterLabel: "ਰਿਪੋਰਟਰ",
        locationLabel: "ਸਥਾਨ",
        peopleLabel: "ਵਿਅਕਤੀ",
        orgsLabel: "ਸੰਸਥਾਵਾਂ",
        areasLabel: "ਖੇਤਰ",
        downloadAppLine: "ਤਾਜ਼ਾ ਖੇਤਰੀ ਖ਼ਬਰਾਂ ਲਈ ਹੁਣੇ Alfa News ਐਪ ਡਾਊਨਲੋਡ ਕਰੋ",
        blurredNote: "[ਨੋਟ: ਦਿਸ਼ਾ-ਨਿਰਦੇਸ਼ਾਂ ਅਨੁਸਾਰ ਇਸ ਵੀਡੀਓ ਦੇ ਸੰਵੇਦਨਸ਼ੀਲ ਦ੍ਰਿਸ਼ ਬਲਰ ਕੀਤੇ ਗਏ ਹਨ / Sensitive scenes blurred]",
    },
    gu: {
        reviewingStatus: "સબ-એડિટર સમાચારની સમીક્ષા કરી રહ્યા છે...",
        rejectedStatus: "સમાચાર મંજૂર થયા નથી",
        processingVideoStatus: "વીડિયો પ્રોસેસ થઈ રહ્યો છે...",
        publishedStatus: "સમાચાર પ્રકાશિત થયા",
        duplicateRejection: "તમારા વિસ્તારમાં છેલ્લા કેટલાક કલાકોમાં આ સમાચાર પહેલાથી જ પ્રકાશિત થઈ ચૂક્યા છે.",
        youtubeSafetyRejection: "YouTube સમુદાય માર્ગદર્શિકા અનુસાર અત્યંત હિંસક કે ભયાનક દ્રશ્યોની મંજૂરી નથી.",
        unsafeImageRejection: "અયોગ્ય અથવા નિયમ વિરુદ્ધ છબી મળી આવી.",
        serverBusyError: "સર્વર વ્યસ્ત હોવાને કારણે પ્રકાશનમાં વિલંબ થઈ રહ્યો છે. કૃપા કરીને થોડી વાર પછી જુઓ.",
        genericError: "ટેકનિકલ કારણસર પ્રકાશન અટક્યું છે. સંપાદકીય ડેસ્ક તેની ફરી સમીક્ષા કરશે.",
        videoLabel: "વીડિયો સમાચાર",
        reporterLabel: "રિપોર્ટર",
        locationLabel: "સ્થળ",
        peopleLabel: "વ્યક્તિઓ",
        orgsLabel: "સંસ્થાઓ",
        areasLabel: "વિસ્તારો",
        downloadAppLine: "તાજા પ્રાદેશિક સમાચાર માટે હમણાં જ Alfa News એપ ડાઉનલોડ કરો",
        blurredNote: "[નોંધ: માર્ગદર્શિકા અનુસાર આ વીડિયોના સંવેદનશીલ દ્રશ્યો બ્લર કરવામાં આવ્યા છે / Sensitive scenes blurred]",
    },
    en: {
        reviewingStatus: "Sub-editors are reviewing your report...",
        rejectedStatus: "Report not approved",
        processingVideoStatus: "Processing video...",
        publishedStatus: "Report published",
        duplicateRejection: "This story has already been published for your area within the last few hours.",
        youtubeSafetyRejection: "Graphic violence or disturbing visuals are not permitted under YouTube Community Guidelines.",
        unsafeImageRejection: "Inappropriate or policy-violating image detected.",
        serverBusyError: "Publishing is slightly delayed due to high editorial traffic. Please check back shortly.",
        genericError: "A temporary technical issue paused publication. The editorial desk will review this shortly.",
        videoLabel: "Video Report",
        reporterLabel: "Reporter",
        locationLabel: "Location",
        peopleLabel: "People",
        orgsLabel: "Organizations",
        areasLabel: "Areas",
        downloadAppLine: "Download the Alfa News app now for more hyper-local and national updates",
        blurredNote: "[Note: Sensitive visuals in this video have been blurred per editorial guidelines]",
    },
};

export function getEditorialCopy(language?: string | null): LocalizedEditorialCopy {
    const clean = String(language || "te").trim().toLowerCase();
    return LANGUAGE_EDITORIAL_COPY[clean] || LANGUAGE_EDITORIAL_COPY.en;
}

export function resolvePipelineLanguage(
    collectionName: NewsCollectionName,
    postData?: Record<string, any>
): LanguageCode {
    if (collectionName === "news") return "te";
    const defaultByCol: Record<string, ExpansionLanguage> = {
        news_hi: "hi",
        news_pa: "pa",
        news_gu: "gu",
        news_en: "en",
    };
    const fallback = defaultByCol[collectionName] || "en";
    const stateCode = resolveStateCode(postData?.stateCode || postData?.state, postData?.district);
    if (stateCode) {
        return validateLanguageForState(stateCode, postData?.language || fallback);
    }
    const rawLang = String(postData?.language || "").trim().toLowerCase();
    if (rawLang === "hi" || rawLang === "pa" || rawLang === "gu" || rawLang === "en") {
        return rawLang;
    }
    return fallback;
}

const SCRIPT_META: Record<
    ExpansionLanguage,
    {
        nameEn: string;
        scriptDesc: string;
        regex: RegExp;
        minChars: number;
        localCategoryDistrict: string;
        headlineExamples: string;
        accidentTerms: string[];
        fatalTerms: string[];
        welfareSkipTerms: string[];
    }
> = {
    hi: {
        nameEn: "Hindi",
        scriptDesc: "pure Devanagari Hindi script (Unicode U+0900–U+097F)",
        regex: /[\u0900-\u097F]/g,
        minChars: 6,
        localCategoryDistrict: "जिला समाचार",
        headlineExamples:
            '"टूटी सड़कों पर हादसों के बाद भी आखिर कब जागेंगे जिम्मेदार?", "किसानों के खाते में आज जारी होगी सम्मान निधि की नई किस्त"',
        accidentTerms: ["हादसा", "दुर्घटना", "खून", "रक्तपात", "घायल", "मौत", "मृत्यु", "शव"],
        fatalTerms: ["मौत", "मृत्यु", "निधन", "जान गंवाई", "भीषण", "दर्दनाक"],
        welfareSkipTerms: ["पेंशन", "राशन", "वार्ड", "गांव", "कॉलोनी", "शिविर", "कल्याण"],
    },
    pa: {
        nameEn: "Punjabi",
        scriptDesc: "pure Gurmukhi Punjabi script (Unicode U+0A00–U+0A7F)",
        regex: /[\u0A00-\u0A7F]/g,
        minChars: 6,
        localCategoryDistrict: "ਜ਼ਿਲ੍ਹਾ ਖ਼ਬਰ",
        headlineExamples:
            '"ਟੁੱਟੀਆਂ ਸੜਕਾਂ ਤੇ ਹਾਦਸਿਆਂ ਤੋਂ ਬਾਅਦ ਵੀ ਪ੍ਰਸ਼ਾਸਨ ਕਦੋਂ ਜਾਗੇਗਾ?", "ਕਿਸਾਨਾਂ ਦੇ ਖਾਤਿਆਂ ਵਿੱਚ ਅੱਜ ਜਾਰੀ ਹੋਵੇਗੀ ਨਵੀਂ ਸਹਾਇਤਾ ਰਾਸ਼ੀ"',
        accidentTerms: ["ਹਾਦਸਾ", "ਦੁਰਘਟਨਾ", "ਖ਼ੂਨ", "ਜ਼ਖ਼ਮੀ", "ਮੌਤ", "ਲਾਸ਼"],
        fatalTerms: ["ਮੌਤ", "ਦੇਹਾਂਤ", "ਭਿਆਨਕ", "ਜਾਨ ਗਵਾਈ", "ਦਰਦਨਾਕ"],
        welfareSkipTerms: ["ਪੈਨਸ਼ਨ", "ਰਾਸ਼ਨ", "ਵਾਰਡ", "ਪਿੰਡ", "ਕਾਲੋਨੀ", "ਕੈਂਪ"],
    },
    gu: {
        nameEn: "Gujarati",
        scriptDesc: "pure Gujarati script (Unicode U+0A80–U+0AFF)",
        regex: /[\u0A80-\u0AFF]/g,
        minChars: 6,
        localCategoryDistrict: "જિલ્લા સમાચાર",
        headlineExamples:
            '"તૂટેલા રસ્તાઓ પર અકસ્માતો છતાં તંત્ર ક્યારે જાગશે?", "ખેડૂતોના ખાતામાં આજે સહાયની નવી રકમ જમા થશે"',
        accidentTerms: ["અકસ્માત", "લોહી", "ઘાયલ", "ઈજાગ્રસ્ત", "મોત", "મૃત્યુ"],
        fatalTerms: ["મોત", "મૃત્યુ", "નિધન", "ગમખ્વાર", "ભયાનક"],
        welfareSkipTerms: ["પેન્શન", "રેશન", "વોર્ડ", "ગામ", "કોલોની", "કેમ્પ"],
    },
    en: {
        nameEn: "English",
        scriptDesc: "clean, crisp standard English",
        regex: /[A-Za-z]/g,
        minChars: 12,
        localCategoryDistrict: "District",
        headlineExamples:
            '"When Will Civic Authorities Fix Pothole-Ridden Highway?", "State Releases New Relief Package For Flood-Hit Farmers"',
        accidentTerms: ["accident", "crash", "blood", "injured", "killed", "death", "dead"],
        fatalTerms: ["killed", "death", "dead", "fatal", "tragic", "dies"],
        welfareSkipTerms: ["pension", "ration", "ward", "village", "colony", "camp", "welfare"],
    },
};

export function isValidTargetScript(text: string, lang: ExpansionLanguage): boolean {
    if (!text || typeof text !== "string") return false;
    const trimmed = text.trim();
    if (trimmed.length < 6) return false;
    // Block Telugu leakage in non-Telugu editions
    if (/[\u0C00-\u0C7F]{3,}/.test(trimmed)) return false;
    const meta = SCRIPT_META[lang];
    const matches = trimmed.match(meta.regex) || [];
    return matches.length >= meta.minChars;
}

export function cleanHeadlineForLanguage(raw: string): string {
    if (!raw || typeof raw !== "string") return "";
    return raw
        .replace(/^(?:Breaking|Flash|Urgent|Latest|ब्रेकिंग|ताज़ा|ਤਾਜ਼ਾ|તાજા)\s*[:\-–—]+\s*/i, "")
        .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
        .replace(/\s+/g, " ")
        .replace(/[|]+$/g, "")
        .trim();
}

export function buildLanguageSpeechPrompt(lang: LanguageCode): string {
    const meta = lang === "te" ? null : SCRIPT_META[lang as ExpansionLanguage];
    if (!meta) {
        return "";
    }
    return `You are a senior ${meta.nameEn} news researcher and chief editor. Listen carefully to this news video audio clip:
1. Who is speaking (political leader, official, victim, farmer, resident, or field reporter)?
2. What are their key statements, allegations, challenges, or civic issues raised?
3. Are any specific figures, dates, schemes, compensation amounts, or locations mentioned?
4. Did the speaker make any demands or warnings?

Summarize all spoken points clearly in 3-5 bullet points in ${meta.scriptDesc}.
If there is no intelligible speech (only background traffic/noise/music), reply ONLY with "NO_SPEECH".`;
}

export function buildMultiLangSystemInstruction(lang: ExpansionLanguage, stateCode?: StateCode | null): string {
    const meta = SCRIPT_META[lang];
    const stateLabel = stateCode && EDITIONS[stateCode] ? `${EDITIONS[stateCode].nameEn} (${stateCode})` : "India";
    return `You are Chief Editorial Desk for Alfa News (${stateLabel} ${meta.nameEn} Edition).
Your job is to polish reporter/citizen news submissions into sharp, factual, front-page ${meta.nameEn} journalism while preserving 100% of the real facts.

CRITICAL LANGUAGE & SCRIPT RULES:
1. Write 'headline', 'content', 'fullStoryLocal', 'notificationTitle', and 'vocalContent' STRICTLY in ${meta.scriptDesc}.
2. NEVER output Telugu characters (Unicode U+0C00–U+0C7F) or any other state's script.
3. Translate any input (even if mixed English/Hinglish/regional text) cleanly into natural ${meta.nameEn}.
4. Also provide accurate English translations in 'headlineEn', 'contentEn', and 'fullStoryEn' (if 'fullStoryLocal' is non-empty).

HEADLINE STYLE (5–10 words):
- Write a punchy, authoritative ${meta.nameEn} newspaper front-page headline (examples: ${meta.headlineExamples}).
- For civic neglect/public grievances: use a sharp accountability question ending with '?' where natural.
- For tragedies/accidents: empathetic, impactful headline without sensational clickbait.
- No colons (:), no quotes ("..."), no cheap clickbait ("Shocking!", "Viral!").

SUMMARY & FULL STORY:
- 'content': 50–65 words single-paragraph crisp summary in ${meta.nameEn}.
- 'vocalContent': 60–90 words natural spoken news anchor script in ${meta.nameEn} (no "Hello/Namaste" greeting).
- Preserve all names, places, numbers, and attribute opinions/statements strictly to the speaker/author. Never invent facts.

CATEGORY & SAFETY:
- 'refinedCategory': one of Politics, Crime, Entertainment, Sports, Business, Technology, Health, Education, Spiritual, Agriculture, National, International, Lifestyle, District.
- 'isSafeForYouTube': false ONLY if extreme gore, graphic bloodshed, explicit nudity, self-harm, hate incitement, or illegal acts appear; otherwise true.
- 'isGraphicOrBloody': true if accident/injury/blood scene (text/photo can publish with B&W/blur).
- 'isSensitiveVictimOrMinor': true if victim privacy/minor identity must be protected.
- 'rejectionReason': MUST be "" (empty string) when approved! Only fill a polite ${meta.nameEn} human editorial reason (never mentioning AI/bots/automation) if rejected for policy violation or verified duplicate.
Output valid JSON only.`;
}

export interface MultiLangAIOptions {
    collectionName: NewsCollectionName;
    headline: string;
    content: string;
    actualPostData: any;
    recentStories: Array<{ id: string; headline: string; content: string; location: string }>;
    postId?: string;
    videoSpeechContext?: string;
    calculateTextSimilarity: (a: string, b: string) => number;
    isApprovalRemark: (reason?: string | null) => boolean;
}

export async function performMultiLanguageAIProcessing(opts: MultiLangAIOptions): Promise<any[]> {
    const {
        collectionName,
        headline,
        content,
        actualPostData,
        recentStories,
        videoSpeechContext = "",
        calculateTextSimilarity,
        isApprovalRemark,
    } = opts;

    const targetLang = resolvePipelineLanguage(collectionName, actualPostData) as ExpansionLanguage;
    const langMeta = SCRIPT_META[targetLang] || SCRIPT_META.en;
    const copy = getEditorialCopy(targetLang);
    const resolvedState = resolveStateCode(
        actualPostData?.stateCode || actualPostData?.state,
        actualPostData?.district
    );

    const mTypes = (actualPostData?.mediaTypes || []).map((t: string) => String(t).toUpperCase());
    const isVideoPost = actualPostData?.mediaType?.toUpperCase() === "VIDEO" || mTypes.includes("VIDEO");

    // 1. Fast text-similarity duplicate guard (0 Gemini tokens)
    if (recentStories.length > 0 && !isVideoPost) {
        const combinedLower = `${headline} ${content}`.toLowerCase();
        const isRoutineWelfare = langMeta.welfareSkipTerms.some((term) => combinedLower.includes(term.toLowerCase()));
        if (!isRoutineWelfare) {
            for (const recent of recentStories) {
                const hSim = calculateTextSimilarity(headline, recent.headline);
                const cSim = calculateTextSimilarity(content, recent.content);
                if (hSim >= 0.88 && cSim >= 0.82) {
                    return [
                        buildNormalizedMultiLangResult(
                            {
                                headline,
                                content,
                                fullStoryLocal: "",
                                headlineEn: targetLang === "en" ? headline : "",
                                contentEn: targetLang === "en" ? content : "",
                                fullStoryEn: "",
                                location: actualPostData?.location || recent.location || "",
                                refinedCategory: "District",
                                isSafeForYouTube: true,
                                rejectionReason: copy.duplicateRejection,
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
                            },
                            targetLang,
                            resolvedState,
                            actualPostData,
                            headline,
                            content,
                            isApprovalRemark
                        ),
                    ];
                }
            }
        }
    }

    const singleStorySchema = {
        type: Type.OBJECT,
        properties: {
            headline: { type: Type.STRING },
            content: { type: Type.STRING },
            fullStoryLocal: { type: Type.STRING },
            headlineEn: { type: Type.STRING },
            contentEn: { type: Type.STRING },
            fullStoryEn: { type: Type.STRING },
            location: { type: Type.STRING },
            storyFingerprint: { type: Type.STRING },
            refinedCategory: { type: Type.STRING },
            matchedImageIndex: { type: Type.INTEGER },
            isSafeForYouTube: { type: Type.BOOLEAN },
            rejectionReason: { type: Type.STRING },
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
            qualityScore: { type: Type.NUMBER },
            qualitySignals: {
                type: Type.OBJECT,
                properties: {
                    biasScore: { type: Type.NUMBER },
                    publicInterestScore: { type: Type.NUMBER },
                    investigativeScore: { type: Type.NUMBER },
                    isPersonalPraise: { type: Type.BOOLEAN },
                },
            },
            entities: {
                type: Type.OBJECT,
                properties: {
                    people: { type: Type.ARRAY, items: { type: Type.STRING } },
                    organizations: { type: Type.ARRAY, items: { type: Type.STRING } },
                    locations: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
            },
        },
        required: [
            "headline",
            "content",
            "fullStoryLocal",
            "headlineEn",
            "contentEn",
            "fullStoryEn",
            "location",
            "storyFingerprint",
            "refinedCategory",
            "isSafeForYouTube",
            "rejectionReason",
            "isDuplicate",
            "tags",
            "entities",
            "tone",
            "vocalContent",
            "isBreaking",
            "notificationWorthy",
        ],
    };

    const schema = {
        type: Type.OBJECT,
        properties: {
            stories: { type: Type.ARRAY, items: singleStorySchema },
        },
        required: ["stories"],
    };

    const rawInputText = `${headline || ""} ${content || ""} ${videoSpeechContext || ""}`.trim();
    const sourceWords = rawInputText.split(/\s+/).filter(Boolean).length;
    const hasSubstantialSource = actualPostData?.isReporter ? sourceWords >= 30 : sourceWords >= 45;
    const isReporterSubmission = actualPostData?.isReporter === true || actualPostData?.processingType === "REPORTER_SUBMISSION";

    const recentStoriesPrompt =
        recentStories.length > 0
            ? `\nRECENT APPROVED NEWS IN THIS SAME SUB-DISTRICT (PAST 6 HOURS):\n` +
              recentStories
                  .map((s, idx) => `[Prior ${idx + 1}] ID: ${s.id} | Location: ${s.location} | Headline: ${s.headline} | Content: ${s.content.substring(0, 150)}`)
                  .join("\n") +
              `\nDUPLICATE RULES:\n- VIDEO COVERAGE EXEMPTION: Never mark a video report as duplicate of text/photo.\n- Mark isDuplicate=true ONLY if it reports the EXACT SAME real-world incident in [Prior] above; set duplicateOfPostId and polite ${langMeta.nameEn} rejectionReason.\n- Otherwise set isDuplicate=false, duplicateOfPostId=null, rejectionReason="".\n`
            : `\nDUPLICATE DETECTION: No recent stories in this sub-district (past 6h). Set isDuplicate=false, duplicateOfPostId=null.\n`;

    const metadataPrompt = `SUBMISSION METADATA:
- type: ${isReporterSubmission ? "REPORTER_SUBMISSION" : "CITIZEN_SUBMISSION"}
- state: ${resolvedState || actualPostData?.state || "India"}
- district: ${actualPostData?.district || "Unknown"}
- location: ${actualPostData?.location || actualPostData?.mandal || "Unknown"}
- targetLanguage: ${langMeta.nameEn} (${targetLang})${
        videoSpeechContext ? `\n\n[Spoken Speech in Video]:\n${videoSpeechContext}\nIncorporate factual spoken statements accurately and attribute them to the speaker.` : ""
    }
${recentStoriesPrompt}
${
    hasSubstantialSource
        ? `FULL STORY RULE: Write 'fullStoryLocal' (2-4 crisp paragraphs separated by \\n\\n in ${langMeta.nameEn}) and matching 'fullStoryEn' only from real facts provided; never pad or invent facts.`
        : `FULL STORY RULE: Source is brief (${sourceWords} words). Set fullStoryLocal="" and fullStoryEn="". Write only the 50-65 word ${langMeta.nameEn} 'content' and 'headline'.`
}
NOTIFICATION RULE: Set isBreaking=true/notificationWorthy=true for major disasters, multi-casualty accidents, severe weather red alerts, major state policy/CM announcements, or critical public-safety alerts; false for routine ward meetings or personal praise.`;

    const metadataModels = [
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
        "gemini-flash-lite-latest",
        "gemini-3.8-flash",
        "gemini-3.6-flash",
    ];

    return await runWithAIFallback(
        async (ai, modelName) => {
            const result = await ai.models.generateContent({
                model: modelName,
                contents: [{ role: "user", parts: [{ text: `${metadataPrompt}\n\nHeadline: ${headline}\nContent: ${content}` }] }],
                config: {
                    systemInstruction: buildMultiLangSystemInstruction(targetLang, resolvedState),
                    temperature: 0.35,
                    maxOutputTokens: 4096,
                    responseMimeType: "application/json",
                    responseSchema: schema,
                },
            } as any);

            const rawText = result.text || result.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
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
                throw new Error("Multi-language AI response returned no stories.");
            }

            return rawStories.slice(0, 3).map((item, idx) => {
                const normalized = buildNormalizedMultiLangResult(
                    item,
                    targetLang,
                    resolvedState,
                    actualPostData,
                    headline,
                    content,
                    isApprovalRemark
                );
                normalized.matchedImageIndex =
                    typeof item.matchedImageIndex === "number" ? item.matchedImageIndex : idx;
                return normalized;
            });
        },
        metadataModels,
        false
    );
}

function buildNormalizedMultiLangResult(
    aiRes: any,
    lang: ExpansionLanguage,
    resolvedState: StateCode | null,
    actualPostData: any,
    origHeadline: string,
    origContent: string,
    isApprovalRemark: (reason?: string | null) => boolean
): any {
    const copy = getEditorialCopy(lang);
    const meta = SCRIPT_META[lang];

    let finalHeadline = cleanHeadlineForLanguage(aiRes.headline || "");
    if (!isValidTargetScript(finalHeadline, lang)) {
        finalHeadline = cleanHeadlineForLanguage(origHeadline);
    }

    let finalContent = String(aiRes.content || "").replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
    if (!isValidTargetScript(finalContent, lang)) {
        finalContent = String(origContent || "").replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
    }

    let finalFullStoryLocal = String(aiRes.fullStoryLocal || "").trim();
    if (finalFullStoryLocal && isValidTargetScript(finalFullStoryLocal, lang)) {
        const storyWords = finalFullStoryLocal.split(/\s+/).filter(Boolean).length;
        if (storyWords >= 55 && finalFullStoryLocal !== finalContent && finalFullStoryLocal.length > finalContent.length + 30) {
            finalFullStoryLocal = formatIntoParagraphs(finalFullStoryLocal);
        } else {
            finalFullStoryLocal = "";
        }
    } else {
        finalFullStoryLocal = "";
    }

    const finalHeadlineEn = lang === "en" ? finalHeadline : cleanHeadlineForLanguage(aiRes.headlineEn || "");
    const finalContentEn = lang === "en" ? finalContent : String(aiRes.contentEn || "").replace(/\r?\n+/g, " ").replace(/\s+/g, " ").trim();
    let finalFullStoryEn = lang === "en" ? finalFullStoryLocal : String(aiRes.fullStoryEn || "").trim();
    if (finalFullStoryEn) {
        const enWords = finalFullStoryEn.split(/\s+/).filter(Boolean).length;
        finalFullStoryEn = enWords >= 55 && finalFullStoryEn !== finalContentEn ? formatIntoParagraphs(finalFullStoryEn) : "";
    }

    let finalNotificationTitle = cleanHeadlineForLanguage(aiRes.notificationTitle || "");
    if (["null", "none", "n/a", "false"].includes(finalNotificationTitle.toLowerCase())) {
        finalNotificationTitle = "";
    }

    let isDuplicate = aiRes.isDuplicate === true;
    const dupPostId = String(aiRes.duplicateOfPostId || "").trim();
    let rejectionReason = String(aiRes.rejectionReason || "").trim();

    if (isApprovalRemark(rejectionReason)) {
        rejectionReason = "";
    }
    if (isDuplicate && (!dupPostId || ["null", "none"].includes(dupPostId.toLowerCase()))) {
        isDuplicate = false;
        if (rejectionReason.toLowerCase().includes("duplicate")) rejectionReason = "";
    }
    if (isDuplicate && (!rejectionReason || ["null", "none"].includes(rejectionReason.toLowerCase()))) {
        rejectionReason = copy.duplicateRejection;
    }
    if (["null", "none", "n/a", "false"].includes(rejectionReason.toLowerCase())) {
        rejectionReason = "";
    }

    // Accident / injury shield (publish photo stories safely with B&W; keep YouTube safety gate for video)
    const combinedLower = `${finalHeadline} ${finalContent} ${rejectionReason}`.toLowerCase();
    const isAccident = meta.accidentTerms.some((t) => combinedLower.includes(t.toLowerCase()));
    const mTypes = (actualPostData?.mediaTypes || []).map((t: string) => String(t).toUpperCase());
    const hasVideo = mTypes.includes("VIDEO") || actualPostData?.mediaType?.toUpperCase() === "VIDEO";
    const isYouTubeUnsafe = hasVideo && aiRes.isSafeForYouTube === false;
    let isGraphicOrBloody = aiRes.isGraphicOrBloody === true;

    if (rejectionReason && isAccident && !isDuplicate && !isYouTubeUnsafe) {
        rejectionReason = "";
        isGraphicOrBloody = true;
    }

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
        primaryCategory = canonicalCategory === "OTHER" ? "జాతీయం" : canonicalCategory;
        finalCategories = Array.from(
            new Set([
                primaryCategory,
                ...normalizeCategories(actualPostData?.categories || []),
                ...(actualPostData?.district ? [actualPostData.district] : []),
            ])
        ).filter((c) => !!c && c !== "OTHER");
    }

    const isPersonalPraise = aiRes.qualitySignals?.isPersonalPraise === true;
    let qualityScore = 5.0;
    if (typeof aiRes.qualityScore === "number" && !isNaN(aiRes.qualityScore)) {
        qualityScore = Math.max(0, Math.min(10, Math.round(aiRes.qualityScore * 10) / 10));
    }
    const finalTone = isPersonalPraise ? "SOFT" : aiRes.tone || "NORMAL";
    const finalIsBreaking = !isPersonalPraise && aiRes.isBreaking === true;
    const finalNotificationWorthy = !isPersonalPraise && (aiRes.notificationWorthy === true || qualityScore >= 7.5);

    const buildLangMap = (localVal: string, enVal: string): Record<string, string> => {
        const map: Record<string, string> = {
            local: localVal,
            telugu: "",
            english: enVal || "",
        };
        if (lang !== "en") {
            map[lang] = localVal;
        }
        return map;
    };

    const out: Record<string, any> = {
        headline: buildLangMap(finalHeadline, finalHeadlineEn),
        content: buildLangMap(finalContent, finalContentEn),
        fullStory: buildLangMap(finalFullStoryLocal, finalFullStoryEn),
        notificationTitle: finalNotificationTitle,
        location: aiRes.location || actualPostData?.location || "",
        language: lang,
        category: primaryCategory,
        categories: finalCategories,
        tags: Array.isArray(aiRes.tags) ? aiRes.tags : [],
        entities: {
            people: Array.isArray(aiRes.entities?.people) ? aiRes.entities.people : [],
            organizations: Array.isArray(aiRes.entities?.organizations) ? aiRes.entities.organizations : [],
            locations: Array.isArray(aiRes.entities?.locations) ? aiRes.entities.locations : [],
        },
        matchedImageIndex: typeof aiRes.matchedImageIndex === "number" ? aiRes.matchedImageIndex : 0,
        isSafeForYouTube: aiRes.isSafeForYouTube ?? true,
        rejectionReason,
        isDuplicate,
        duplicateOfPostId: aiRes.duplicateOfPostId || null,
        tone: finalTone,
        vocalContent: isValidTargetScript(aiRes.vocalContent || "", lang) ? String(aiRes.vocalContent).trim() : finalContent,
        qualitySignals: aiRes.qualitySignals || { biasScore: 0.5, publicInterestScore: 0.5, investigativeScore: 0, isPersonalPraise: false },
        qualityScore,
        storyFingerprint: aiRes.storyFingerprint || `gen_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        isBreaking: finalIsBreaking,
        notificationWorthy: finalNotificationWorthy,
        isGlobal,
        isGraphicOrBloody,
        isSensitiveVictimOrMinor: aiRes.isSensitiveVictimOrMinor === true,
        aiProcessed: true,
        aiProcessedAt: admin.firestore.FieldValue.serverTimestamp(),
        lastUpdated: admin.firestore.FieldValue.serverTimestamp(),
    };

    if (resolvedState) {
        out.stateCode = resolvedState;
        out.state = EDITIONS[resolvedState].nameEn;
    }
    return out;
}
