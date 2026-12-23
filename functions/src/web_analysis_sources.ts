import {
    ALL_STATE_CODES,
    EDITIONS,
    LanguageCode,
    NewsCollectionName,
    StateCode,
} from "./editions";
import {
    DeepAnalysisSlot,
    DeepAnalysisStance,
    EditorialAutomationConfig,
    StateEditorialConfig,
    StateNewsOutlet,
} from "./types";

export interface StateAnalysisSourceSpec {
    stateCode: StateCode;
    nameEn: string;
    nameNative: string;
    primaryLanguage: LanguageCode;
    primaryLanguageNameEn: string;
    firestoreCollection: NewsCollectionName;
    googleNewsHl: string;
    googleNewsGl: string;
    googleNewsCeid: string;
    stateQuery: string;
    deskBylineNative: string;
    deskBylineEn: string;
    outlets: [StateNewsOutlet, StateNewsOutlet, StateNewsOutlet];
}

const LANGUAGE_NAMES_EN: Record<LanguageCode, string> = {
    te: "Telugu",
    hi: "Hindi",
    pa: "Punjabi",
    gu: "Gujarati",
    ta: "Tamil",
    kn: "Kannada",
    ml: "Malayalam",
    mr: "Marathi",
    bn: "Bengali",
    or: "Odia",
    as: "Assamese",
    ur: "Urdu",
    en: "English",
};

const DESK_BYLINE_BY_LANG: Record<LanguageCode, string> = {
    te: "ఆల్ఫా న్యూస్ ఎడిటోరియల్ డెస్క్",
    hi: "अल्फा न्यूज़ संपादकीय डेस्क",
    pa: "ਅਲਫ਼ਾ ਨਿਊਜ਼ ਸੰਪਾਦਕੀ ਡੈਸਕ",
    gu: "આલ્ફા ન્યૂઝ સંપાદકીય ડેસ્ક",
    ta: "ஆல்ஃபா நியூஸ் ஆசிரியர் குழு",
    kn: "ಆಲ್ಫಾ ನ್ಯೂಸ್ ಸಂಪಾದಕೀಯ ವಿಭಾಗ",
    ml: "ആൽഫാ ന്യൂസ് എഡിറ്റോറിയൽ ഡെസ്ക്",
    mr: "अल्फा न्यूज संपादकीय विभाग",
    bn: "আলফা নিউজ সম্পাদকীয় ডেস্ক",
    or: "ଆଲଫା ନ୍ୟୁଜ୍ ସମ୍ପାଦକୀୟ ଡେସ୍କ",
    as: "আলফা নিউজ সম্পাদকীয় ডেস্ক",
    ur: "الفا نیوز ایڈیٹوریل ڈیسک",
    en: "Alfa News Editorial Desk",
};

const STANCE_LABELS_NATIVE: Record<LanguageCode, Record<DeepAnalysisStance, string>> = {
    te: { positive: "ప్రగతిశీల విశ్లేషణ", negative: "విమర్శనాత్మక విశ్లేషణ", critical_balanced: "లోతైన విశ్లేషణ" },
    hi: { positive: "सकारात्मक विश्लेषण", negative: "आलोचनात्मक विश्लेषण", critical_balanced: "गहन विश्लेषण" },
    pa: { positive: "ਸਕਾਰਾਤਮਕ ਵਿਸ਼ਲੇਸ਼ਣ", negative: "ਆਲੋਚਨਾਤਮਕ ਵਿਸ਼ਲੇਸ਼ਣ", critical_balanced: "ਡੂੰਘਾ ਵਿਸ਼ਲੇਸ਼ਣ" },
    gu: { positive: "સકારાત્મક વિશ્લેષણ", negative: "વિવેચનાત્મક વિશ્લેષણ", critical_balanced: "ઊંડું વિશ્લેષણ" },
    ta: { positive: "நேர்மறை பகுப்பாய்வு", negative: "விமர்சன பகுப்பாய்வு", critical_balanced: "ஆழமான பகுப்பாய்வு" },
    kn: { positive: "ಸಕಾರಾತ್ಮಕ ವಿಶ್ಲೇಷಣೆ", negative: "ವಿಮರ್ಶಾತ್ಮಕ ವಿಶ್ಲೇಷಣೆ", critical_balanced: "ಆಳವಾದ ವಿಶ್ಲೇಷಣೆ" },
    ml: { positive: "അനുകൂല വിശകലനം", negative: "വിമർശനാത്മക വിശകലനം", critical_balanced: "ആഴത്തിലുള്ള വിശകലനം" },
    mr: { positive: "सकारात्मक विश्लेषण", negative: "टीकात्मक विश्लेषण", critical_balanced: "सखोल विश्लेषण" },
    bn: { positive: "ইতিবাচক বিশ্লেষণ", negative: "সমালোচনামূলক বিশ্লেষণ", critical_balanced: "গভীর বিশ্লেষণ" },
    or: { positive: "ସକାରାତ୍ମକ ବିଶ୍ଳେଷଣ", negative: "ସମାଲୋଚନାମୂଳକ ବିଶ୍ଳେଷଣ", critical_balanced: "ଗଭୀର ବିଶ୍ଳେଷଣ" },
    as: { positive: "ইতিবাচক বিশ্লেষণ", negative: "সমালোচনামূলক বিশ্লেষণ", critical_balanced: "গভীৰ বিশ্লেষণ" },
    ur: { positive: "مثبت تجزیہ", negative: "تنقیدی تجزیہ", critical_balanced: "گہرا تجزیہ" },
    en: { positive: "Affirmative Analysis", negative: "Critical Analysis", critical_balanced: "In-Depth Analysis" },
};

export const STANCE_LABELS_EN: Record<DeepAnalysisStance, string> = {
    positive: "Affirmative Analysis",
    negative: "Critical Analysis",
    critical_balanced: "In-Depth Analysis",
};

export function getStanceLabels(lang: string, stance: DeepAnalysisStance): { native: string; en: string } {
    const code = (String(lang || "en").toLowerCase() as LanguageCode);
    const nativeMap = STANCE_LABELS_NATIVE[code] || STANCE_LABELS_NATIVE.en;
    return {
        native: nativeMap[stance] || nativeMap.critical_balanced,
        en: STANCE_LABELS_EN[stance] || STANCE_LABELS_EN.critical_balanced,
    };
}

/**
 * Curated registry of all 28 major Indian states (strictly excluding Union Territories)
 * paired with 3 prominent regional/national news outlets per state.
 */
const STATE_OUTLETS_28: Record<string, [StateNewsOutlet, StateNewsOutlet, StateNewsOutlet]> = {
    AP: [
        { name: "Eenadu", domain: "eenadu.net" },
        { name: "Sakshi", domain: "sakshi.com" },
        { name: "Andhra Jyothy", domain: "andhrajyothy.com" },
    ],
    TS: [
        { name: "Namasthe Telangana", domain: "ntnews.com" },
        { name: "Eenadu", domain: "eenadu.net" },
        { name: "Sakshi", domain: "sakshi.com" },
    ],
    TN: [
        { name: "Dinamalar", domain: "dinamalar.com" },
        { name: "Dinamani", domain: "dinamani.com" },
        { name: "Hindu Tamil", domain: "hindutamil.in" },
    ],
    KA: [
        { name: "Prajavani", domain: "prajavani.net" },
        { name: "Vijay Karnataka", domain: "vijaykarnataka.com" },
        { name: "Kannada Prabha", domain: "kannadaprabha.com" },
    ],
    KL: [
        { name: "Malayala Manorama", domain: "manoramaonline.com" },
        { name: "Mathrubhumi", domain: "mathrubhumi.com" },
        { name: "Deshabhimani", domain: "deshabhimani.com" },
    ],
    MH: [
        { name: "Lokmat", domain: "lokmat.com" },
        { name: "Sakal", domain: "esakal.com" },
        { name: "Maharashtra Times", domain: "maharashtratimes.com" },
    ],
    GJ: [
        { name: "Divya Bhaskar", domain: "divyabhaskar.co.in" },
        { name: "Sandesh", domain: "sandesh.com" },
        { name: "Gujarat Samachar", domain: "gujaratsamachar.com" },
    ],
    GA: [
        { name: "O Heraldo", domain: "heraldgoa.in" },
        { name: "The Navhind Times", domain: "navhindtimes.in" },
        { name: "The Goan Everyday", domain: "thegoan.net" },
    ],
    RJ: [
        { name: "Rajasthan Patrika", domain: "patrika.com" },
        { name: "Dainik Bhaskar", domain: "bhaskar.com" },
        { name: "Navbharat Times", domain: "navbharattimes.indiatimes.com" },
    ],
    MP: [
        { name: "Dainik Bhaskar", domain: "bhaskar.com" },
        { name: "Nai Dunia", domain: "naidunia.com" },
        { name: "Patrika MP", domain: "patrika.com" },
    ],
    CG: [
        { name: "Nai Dunia", domain: "naidunia.com" },
        { name: "Dainik Bhaskar", domain: "bhaskar.com" },
        { name: "Haribhoomi", domain: "haribhoomi.com" },
    ],
    UP: [
        { name: "Amar Ujala", domain: "amarujala.com" },
        { name: "Dainik Jagran", domain: "jagran.com" },
        { name: "Hindustan", domain: "livehindustan.com" },
    ],
    UK: [
        { name: "Amar Ujala", domain: "amarujala.com" },
        { name: "Dainik Jagran", domain: "jagran.com" },
        { name: "Live Hindustan", domain: "livehindustan.com" },
    ],
    HP: [
        { name: "Amar Ujala", domain: "amarujala.com" },
        { name: "Divya Himachal", domain: "divyahimachal.com" },
        { name: "Punjab Kesari HP", domain: "punjabkesari.in" },
    ],
    PB: [
        { name: "Daily Ajit", domain: "ajitjalandhar.com" },
        { name: "Jagbani", domain: "jagbani.punjabkesari.in" },
        { name: "Punjabi Tribune", domain: "punjabitribuneonline.com" },
    ],
    HR: [
        { name: "Dainik Bhaskar", domain: "bhaskar.com" },
        { name: "Amar Ujala", domain: "amarujala.com" },
        { name: "Punjab Kesari", domain: "punjabkesari.in" },
    ],
    BR: [
        { name: "Prabhat Khabar", domain: "prabhatkhabar.com" },
        { name: "Hindustan", domain: "livehindustan.com" },
        { name: "Dainik Jagran", domain: "jagran.com" },
    ],
    JH: [
        { name: "Prabhat Khabar", domain: "prabhatkhabar.com" },
        { name: "Dainik Jagran", domain: "jagran.com" },
        { name: "Live Hindustan", domain: "livehindustan.com" },
    ],
    WB: [
        { name: "Anandabazar Patrika", domain: "anandabazar.com" },
        { name: "Bartaman", domain: "bartamanpatrika.com" },
        { name: "Sangbad Pratidin", domain: "sangbadpratidin.in" },
    ],
    OD: [
        { name: "Sambad", domain: "sambad.in" },
        { name: "Dharitri", domain: "dharitri.com" },
        { name: "Prameya", domain: "prameya.com" },
    ],
    AS: [
        { name: "Asomiya Pratidin", domain: "asomiyapratidin.in" },
        { name: "Dainik Janambhumi", domain: "dainikjanambhumi.co.in" },
        { name: "The Sentinel Assam", domain: "sentinelassam.com" },
    ],
    TR: [
        { name: "Syandan Patrika", domain: "syandanpatrika.in" },
        { name: "Dainik Sambad", domain: "dainiksambad.net" },
        { name: "Tripura Info", domain: "tripurainfo.com" },
    ],
    MN: [
        { name: "The Sangai Express", domain: "thesangaiexpress.com" },
        { name: "E-Pao", domain: "e-pao.net" },
        { name: "Imphal Free Press", domain: "ifp.co.in" },
    ],
    AR: [
        { name: "The Arunachal Times", domain: "arunachaltimes.in" },
        { name: "Arunachal Observer", domain: "arunachalobserver.org" },
        { name: "The Assam Tribune", domain: "assamtribune.com" },
    ],
    ML: [
        { name: "The Shillong Times", domain: "theshillongtimes.com" },
        { name: "Highland Post", domain: "highlandpost.com" },
        { name: "Meghalaya Monitor", domain: "meghalayamonitor.com" },
    ],
    MZ: [
        { name: "Vanglaini", domain: "vanglaini.org" },
        { name: "EastMojo", domain: "eastmojo.com" },
        { name: "The Northeast Today", domain: "thenortheasttoday.com" },
    ],
    NL: [
        { name: "Nagaland Post", domain: "nagalandpost.com" },
        { name: "The Morung Express", domain: "morungexpress.com" },
        { name: "Eastern Mirror", domain: "easternmirrornagaland.com" },
    ],
    SK: [
        { name: "Sikkim Express", domain: "sikkimexpress.com" },
        { name: "Summit Times", domain: "summittimes.com" },
        { name: "EastMojo", domain: "eastmojo.com" },
    ],
};

function buildGoogleNewsLocale(lang: LanguageCode): { hl: string; gl: string; ceid: string } {
    const supportedHl = new Set<string>(["te", "hi", "ta", "kn", "ml", "mr", "gu", "bn", "pa", "or", "en"]);
    const hlBase = supportedHl.has(lang) ? lang : "en";
    return {
        hl: `${hlBase}-IN`,
        gl: "IN",
        ceid: `IN:${hlBase}`,
    };
}

export const INDIAN_STATE_CODES_28: StateCode[] = ALL_STATE_CODES.filter(
    (code) => !EDITIONS[code].isUnionTerritory && Boolean(STATE_OUTLETS_28[code])
);

export const STATE_ANALYSIS_REGISTRY: Record<string, StateAnalysisSourceSpec> = INDIAN_STATE_CODES_28.reduce(
    (acc, code) => {
        const ed = EDITIONS[code];
        const locale = buildGoogleNewsLocale(ed.primaryLanguage);
        acc[code] = {
            stateCode: code,
            nameEn: ed.nameEn,
            nameNative: ed.nameNative,
            primaryLanguage: ed.primaryLanguage,
            primaryLanguageNameEn: LANGUAGE_NAMES_EN[ed.primaryLanguage] || "English",
            firestoreCollection: ed.firestoreCollection,
            googleNewsHl: locale.hl,
            googleNewsGl: locale.gl,
            googleNewsCeid: locale.ceid,
            stateQuery: `${ed.nameEn} news policy government economy infrastructure`,
            deskBylineNative: DESK_BYLINE_BY_LANG[ed.primaryLanguage] || DESK_BYLINE_BY_LANG.en,
            deskBylineEn: DESK_BYLINE_BY_LANG.en,
            outlets: STATE_OUTLETS_28[code],
        };
        return acc;
    },
    {} as Record<string, StateAnalysisSourceSpec>
);

export const DEFAULT_EDITORIAL_AUTOMATION_CONFIG: EditorialAutomationConfig = {
    globalEnabled: true,
    afternoonEnabled: true,
    eveningEnabled: true,
    waveBatchSize: 5,
    minWordsPerLang: 1000,
    maxWordsPerLang: 1500,
    states: INDIAN_STATE_CODES_28.reduce((acc, code) => {
        const spec = STATE_ANALYSIS_REGISTRY[code];
        acc[code] = {
            stateCode: code,
            enabled: true,
            outlets: spec.outlets.map((o) => ({ ...o })),
            customTopics: [],
        };
        return acc;
    }, {} as Record<string, StateEditorialConfig>),
};

export function getIstDateParts(nowMs: number = Date.now()): {
    dateKey: string;
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
} {
    const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    });
    const parts = formatter.formatToParts(new Date(nowMs));
    const map: Record<string, string> = {};
    for (const p of parts) {
        if (p.type !== "literal") map[p.type] = p.value;
    }
    const year = Number(map.year || "2026");
    const month = Number(map.month || "1");
    const day = Number(map.day || "1");
    const rawHour = Number(map.hour || "0");
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(map.minute || "0");
    const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    return { dateKey, year, month, day, hour, minute };
}

export function getTargetPublishAtMsIst(dateKey: string, slot: DeepAnalysisSlot): number {
    const timeStr = slot === "afternoon_1pm" ? "13:00:00+05:30" : "20:00:00+05:30";
    const parsed = Date.parse(`${dateKey}T${timeStr}`);
    return Number.isFinite(parsed) ? parsed : Date.now();
}

export function buildIdempotencyKey(stateCode: string, dateKeyIst: string, slot: DeepAnalysisSlot): string {
    return `${stateCode.trim().toUpperCase()}_${dateKeyIst.trim()}_${slot}`;
}

export function buildAnalysisDocId(stateCode: string, dateKeyIst: string, slot: DeepAnalysisSlot): string {
    const compactDate = dateKeyIst.replace(/[^0-9]/g, "");
    const slotTag = slot === "afternoon_1pm" ? "1pm" : "8pm";
    return `analysis_${stateCode.trim().toLowerCase()}_${compactDate}_${slotTag}`;
}

/**
 * Blocks loopback, private RFC1918, link-local, metadata, and non-HTTP(S) URLs
 * before any server-side outbound HTTP fetch or rendered href.
 */
export function isSafeExternalHttpUrl(rawUrl?: string | null): boolean {
    if (!rawUrl || typeof rawUrl !== "string") return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || trimmed.length > 2048) return false;
    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        return false;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        return false;
    }
    const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
        return false;
    }
    if (host === "0.0.0.0" || host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) {
        return false;
    }
    const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (ipv4) {
        const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
        if (a === 10 || a === 127 || a === 0) return false;
        if (a === 169 && b === 254) return false;
        if (a === 172 && b >= 16 && b <= 31) return false;
        if (a === 192 && b === 168) return false;
        if (a === 100 && b >= 64 && b <= 127) return false;
    }
    return true;
}

/**
 * Zero-Egress Edge Cache Proxy: routes image URLs through Cloudflare-backed wsrv.nl
 * so Firebase Storage egress stays strictly ₹0 and images arrive as crisp WebP.
 */
export function proxyEdgeImageUrl(rawUrl?: string | null, width: number = 800): string {
    if (!rawUrl || typeof rawUrl !== "string") return "";
    const trimmed = rawUrl.trim();
    if (!trimmed) return "";
    if (trimmed.includes("wsrv.nl")) return trimmed;
    if (!isSafeExternalHttpUrl(trimmed)) return "";
    const w = Math.max(320, Math.min(1200, Math.floor(width)));
    return `https://wsrv.nl/?url=${encodeURIComponent(trimmed)}&w=${w}&output=webp&q=75`;
}

/**
 * Zero-AI editorial sanitizer: ensures reader-facing headlines, body sections,
 * takeaways, verdicts, and bylines read 100% as human editorial desk journalism.
 */
export function sanitizePublicEditorialText(input?: string | null, lang: string = "en"): string {
    if (!input || typeof input !== "string") return "";
    const isTelugu = String(lang || "").toLowerCase() === "te";
    const deskLabel = isTelugu ? "ఎడిటోరియల్ డెస్క్" : "editorial desk";
    let out = input;

    // Strip common LLM disclaimers / self-references cleanly
    out = out.replace(/\b(as an ai(?: language model)?|generated by (?:ai|gemini|chatgpt|llm)|artificial intelligence (?:assistant|writer|bot)|powered by gemini|auto-?generated(?: by bot)?|ai\s+bot)\b/gi, deskLabel);
    out = out.replace(/\b(gemini|chatgpt|openai|claude|llm|language model|chatbot)\b/gi, deskLabel);
    out = out.replace(/\b(AI[- ]?generated|AI[- ]?written|automated article|bot[- ]?written|news\s+bot)\b/gi, isTelugu ? "ప్రత్యేక విశ్లేషణ" : "editorial analysis");
    out = out.replace(/ఆటోమేటిక్|ఏఐ\s*(ద్వారా|రాసిన|విశ్లేషణ)|జెమిని|బాట్/g, deskLabel);
    out = out.replace(/\bAI\b(?=\s+(analysis|report|desk|writer|summary|tool|generated|powered|model|editorial|bot))/gi, isTelugu ? "ఎడిటోరియల్" : "Editorial");
    out = out.replace(/\bbot\b/gi, deskLabel);
    // Collapse any accidental repeated desk replacements
    const escapedDesk = deskLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(?:${escapedDesk})(?:\\s+${escapedDesk})+`, "gi"), deskLabel);
    out = out.replace(/\s{2,}/g, " ").trim();
    return out;
}

/**
 * Strips leading section labels and numbering prefixes (e.g. "Section 1:", "విభాగం 2 -", "1.")
 * while keeping meaningful leading quantities such as "100 రోజుల్లో..." or "2026 బడ్జెట్...".
 */
export function cleanSectionHeading(input?: string | null, lang: string = "en"): string {
    let out = sanitizePublicEditorialText(input, lang);
    if (!out) return "";

    // Strip explicit English or Indic section/chapter/part labels with optional numerals
    const labeledPrefixRe = /^(?:section|part|chapter|point|విభాగం|అధ్యాయం|భాగం|అంశం|విషయం|खंड|भाग|अध्याय|बिंदु|ਅਧਿਆਇ|ਭਾਗ|ਵਿਭਾਗ|વિભાગ|અધ્યાય|ભાગ|பகுதி|அத்தியாயம்|ವಿಭಾಗ|ಅಧ್ಯಾಯ|വിഭാഗം|അധ്യായം|অধ্যায়|বিভাগ|ଅଧ୍ୟାୟ|ବିଭାଗ|অধ্যায়)\s*[0-9౦-౯०-९০-৯੦-੯૦-૯௦-௯೦-೯൦-൯୦-୯ivxlcdm]*\s*[:\-–—./|]+\s*/i;
    out = out.replace(labeledPrefixRe, "");

    // Strip bare numeric prefixes only when immediately followed by punctuation separator (so "100 రోజుల్లో..." stays intact)
    const bareNumberPrefixRe = /^\s*(?:\(?[0-9౦-౯०-९০-৯੦-੯૦-૯௦-௯೦-೯൦-൯୦-୯]{1,2}\s*[.):\-–—/|]+)\s*/;
    out = out.replace(bareNumberPrefixRe, "");

    // Clean any leftover leading separator punctuation or surrounding quotes
    out = out.replace(/^[:\-–—.|/]+\s*/, "").replace(/\s{2,}/g, " ").trim();

    return out;
}

export interface DiscoveryRssSpec {
    url: string;
    sourceName: string;
    domain: string;
    maxItems: number;
}

export function buildGoogleNewsRssUrl(
    query: string,
    spec: StateAnalysisSourceSpec,
    useEnglishLocale: boolean = false
): string {
    const encoded = encodeURIComponent(query);
    const hl = useEnglishLocale ? "en-IN" : spec.googleNewsHl;
    const gl = useEnglishLocale ? "IN" : spec.googleNewsGl;
    const ceid = useEnglishLocale ? "IN:en" : spec.googleNewsCeid;
    return `https://news.google.com/rss/search?q=${encoded}+when:1d&hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}&ceid=${encodeURIComponent(ceid)}`;
}

/**
 * Builds today-focused RSS discovery queries without AND-stacking unrelated topic keywords.
 * Combines native-language state headlines, English state headlines, and per-outlet queries
 * matching both native and English state names so regional outlets (e.g. Eenadu/Sakshi) never return empty.
 */
export function buildStateDiscoveryRssSpecs(
    spec: StateAnalysisSourceSpec,
    outlets: StateNewsOutlet[],
    customTopics: string[] = []
): DiscoveryRssSpec[] {
    const cleanTopics = customTopics.map((t) => String(t || "").trim()).filter(Boolean).slice(0, 3);
    const topicClause = cleanTopics.length > 0 ? ` (${cleanTopics.map((t) => `"${t}"`).join(" OR ")})` : "";
    const isNonEnglish = spec.primaryLanguage !== "en" && Boolean(spec.nameNative?.trim()) && spec.nameNative.trim() !== spec.nameEn.trim();

    const specs: DiscoveryRssSpec[] = [
        {
            url: buildGoogleNewsRssUrl(`"${spec.nameEn}"${topicClause}`, spec, true),
            sourceName: "Google News India",
            domain: "news.google.com",
            maxItems: 14,
        },
    ];

    if (isNonEnglish) {
        specs.push({
            url: buildGoogleNewsRssUrl(`"${spec.nameNative}"${topicClause}`, spec, false),
            sourceName: `Google News ${spec.primaryLanguageNameEn}`,
            domain: "news.google.com",
            maxItems: 14,
        });
    }

    for (const outlet of outlets.slice(0, 3)) {
        if (outlet.rssUrl && isSafeExternalHttpUrl(outlet.rssUrl)) {
            specs.push({
                url: outlet.rssUrl,
                sourceName: outlet.name,
                domain: outlet.domain,
                maxItems: 10,
            });
            continue;
        }
        const siteQuery = isNonEnglish
            ? `site:${outlet.domain} ("${spec.nameNative}" OR "${spec.nameEn}")`
            : `site:${outlet.domain} "${spec.nameEn}"`;
        specs.push({
            url: buildGoogleNewsRssUrl(siteQuery, spec, !isNonEnglish),
            sourceName: outlet.name,
            domain: outlet.domain,
            maxItems: 10,
        });
    }

    return specs;
}

/**
 * Ensures the pipeline never invents generic evergreen editorials when today's real news is missing.
 */
export function hasUsableFreshCandidates(
    candidates: Array<{ title?: string; url?: string; publishedAtMs?: number }>,
    nowMs: number = Date.now(),
    maxAgeHours: number = 48
): boolean {
    if (!Array.isArray(candidates) || candidates.length === 0) return false;
    const cutoffMs = nowMs - maxAgeHours * 60 * 60 * 1000;
    return candidates.some((c) => {
        const title = String(c?.title || "").trim();
        const url = String(c?.url || "").trim();
        const ts = Number(c?.publishedAtMs || 0);
        return title.length >= 12 && isSafeExternalHttpUrl(url) && ts >= cutoffMs;
    });
}

export interface CrossCheckRssSpec {
    url: string;
    sourceName: string;
    domain: string;
    bucket: "independent" | "factcheck" | "all_outlets_regional";
    maxItems: number;
}

/**
 * Builds targeted cross-verification RSS queries for the winning event across:
 * 1) Independent & national English outlets (outside partisan regional silos)
 * 2) Independent fact-checkers (AltNews, BoomLive, Factly, NewsChecker, VishvasNews)
 * 3) All regional outlets (native + English) without restricting to only 3 configured papers
 */
export function buildCrossCheckRssSpecs(
    spec: StateAnalysisSourceSpec,
    eventKeywords: string[],
    primaryEventTitle: string
): CrossCheckRssSpec[] {
    const cleanKw = eventKeywords.map((k) => String(k || "").trim()).filter((k) => k.length >= 3).slice(0, 4);
    const fallbackTitle = String(primaryEventTitle || "").replace(/[^\p{L}\p{N}\s]+/gu, " ").trim().split(/\s+/).slice(0, 5).join(" ");
    const kwClause = cleanKw.length >= 2 ? cleanKw.join(" ") : fallbackTitle;
    if (!kwClause) return [];

    const specs: CrossCheckRssSpec[] = [
        {
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(${kwClause}) "${spec.nameEn}" (site:thehindu.com OR site:indianexpress.com OR site:timesofindia.indiatimes.com OR site:deccanchronicle.com OR site:thenewsminute.com OR site:ndtv.com OR site:scroll.in)`)}+when:7d&hl=en-IN&gl=IN&ceid=IN:en`,
            sourceName: "National / Independent Media",
            domain: "news.google.com",
            bucket: "independent",
            maxItems: 6,
        },
        {
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(${kwClause}) "${spec.nameEn}" (site:altnews.in OR site:boomlive.in OR site:factly.in OR site:newschecker.in OR site:vishvasnews.com)`)}+when:30d&hl=en-IN&gl=IN&ceid=IN:en`,
            sourceName: "Fact-Check Desk",
            domain: "news.google.com",
            bucket: "factcheck",
            maxItems: 4,
        },
    ];

    if (spec.primaryLanguage !== "en" && spec.nameNative && spec.nameNative !== spec.nameEn) {
        specs.push({
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(`${kwClause} "${spec.nameNative}"`)}+when:3d&hl=${encodeURIComponent(spec.googleNewsHl)}&gl=${encodeURIComponent(spec.googleNewsGl)}&ceid=${encodeURIComponent(spec.googleNewsCeid)}`,
            sourceName: `All ${spec.primaryLanguageNameEn} Sources`,
            domain: "news.google.com",
            bucket: "all_outlets_regional",
            maxItems: 8,
        });
    } else {
        specs.push({
            url: `https://news.google.com/rss/search?q=${encodeURIComponent(`(${kwClause}) "${spec.nameEn}"`)}+when:3d&hl=en-IN&gl=IN&ceid=IN:en`,
            sourceName: "All Regional Sources",
            domain: "news.google.com",
            bucket: "all_outlets_regional",
            maxItems: 8,
        });
    }

    return specs;
}



export function countWords(text?: string | null): number {
    if (!text || typeof text !== "string") return 0;
    return text
        .replace(/[#*_`~>\[\]()]/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
}

export function estimateReadingTimeMinutes(wordCount: number): number {
    if (!Number.isFinite(wordCount) || wordCount <= 0) return 1;
    return Math.max(1, Math.round(wordCount / 190));
}

export function normalizeHeadlineForDedup(text?: string | null): string[] {
    if (!text || typeof text !== "string") return [];
    const stopwords = new Set([
        "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
        "has", "have", "had", "will", "over", "into", "about", "after", "news", "latest",
        "india", "state", "govt", "government", "says", "said", "amid", "today", "report",
    ]);
    return Array.from(
        new Set(
            text
                .toLowerCase()
                .replace(/[^\p{L}\p{N}\s]+/gu, " ")
                .split(/\s+/)
                .filter((tok) => tok.length >= 3 && !stopwords.has(tok))
        )
    );
}

export function isSimilarHeadline(a?: string | null, b?: string | null, threshold = 0.45): boolean {
    const tokensA = normalizeHeadlineForDedup(a);
    const tokensB = normalizeHeadlineForDedup(b);
    if (tokensA.length === 0 || tokensB.length === 0) return false;
    const setB = new Set(tokensB);
    let overlap = 0;
    for (const tok of tokensA) {
        if (setB.has(tok)) overlap++;
    }
    const union = new Set([...tokensA, ...tokensB]).size;
    return union > 0 && overlap / union >= threshold;
}

export function sanitizeOutletDomain(raw: string): string {
    const cleaned = String(raw || "")
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/^www\./, "")
        .split("/")[0]
        .replace(/[^a-z0-9.-]/g, "");
    return cleaned.slice(0, 120);
}

export function mergeEditorialConfig(raw: Record<string, any> | null | undefined): EditorialAutomationConfig {
    const src = raw || {};
    const states: Record<string, StateEditorialConfig> = {};
    for (const code of INDIAN_STATE_CODES_28) {
        const spec = STATE_ANALYSIS_REGISTRY[code];
        const rawState = src.states && typeof src.states === "object" ? src.states[code] : undefined;
        const rawOutlets: StateNewsOutlet[] = Array.isArray(rawState?.outlets) ? rawState.outlets : [];
        const cleanOutlets = rawOutlets
            .map((o) => ({
                name: String(o?.name || "").trim().slice(0, 60),
                domain: sanitizeOutletDomain(String(o?.domain || "")),
                ...(o?.rssUrl && isSafeExternalHttpUrl(String(o.rssUrl)) ? { rssUrl: String(o.rssUrl).trim() } : {}),
            }))
            .filter((o) => o.name.length > 0 && o.domain.includes("."))
            .slice(0, 3);

        states[code] = {
            stateCode: code,
            enabled: typeof rawState?.enabled === "boolean" ? rawState.enabled : true,
            outlets: cleanOutlets.length > 0 ? cleanOutlets : spec.outlets.map((o) => ({ ...o })),
            customTopics: Array.isArray(rawState?.customTopics)
                ? rawState.customTopics.map((t: any) => String(t || "").trim()).filter(Boolean).slice(0, 8)
                : [],
        };
    }

    const waveBatchSize = Number(src.waveBatchSize);
    const minWords = Number(src.minWordsPerLang);
    const maxWords = Number(src.maxWordsPerLang);

    return {
        globalEnabled: typeof src.globalEnabled === "boolean" ? src.globalEnabled : true,
        afternoonEnabled: typeof src.afternoonEnabled === "boolean" ? src.afternoonEnabled : true,
        eveningEnabled: typeof src.eveningEnabled === "boolean" ? src.eveningEnabled : true,
        waveBatchSize: Number.isFinite(waveBatchSize) ? Math.max(1, Math.min(8, Math.floor(waveBatchSize))) : 5,
        minWordsPerLang: Number.isFinite(minWords) ? Math.max(700, Math.min(1400, Math.floor(minWords))) : 1000,
        maxWordsPerLang: Number.isFinite(maxWords) ? Math.max(1100, Math.min(2000, Math.floor(maxWords))) : 1500,
        states,
        updatedAt: src.updatedAt || null,
        updatedBy: typeof src.updatedBy === "string" ? src.updatedBy : undefined,
    };
}
