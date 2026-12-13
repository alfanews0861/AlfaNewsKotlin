import * as admin from "firebase-admin";
import { onRequest } from "firebase-functions/v2/https";
import {
    ALL_NEWS_COLLECTIONS,
    ALL_STATE_CODES,
    EDITIONS,
    LanguageCode,
    NewsCollectionName,
    resolveExpansionDistrict,
    resolveStateCode,
    StateCode,
    validateLanguageForState
} from "./editions";
import { extractDistrictAndMandal, TELUGU_DISTRICT_ALIASES } from "./location_data";
import { getCanonicalDistrict } from "./notification_engine";
import { REGION } from "./utils";

const YOUTUBE_PLAYLISTS_COLLECTION = "youtube_playlists";
const YOUTUBE_BACKFILL_STATE_DOC = "youtube_playlist_backfill";

export const LANGUAGE_DISPLAY_NAMES: Record<LanguageCode, string> = {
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
    en: "English"
};

/**
 * Bidirectional English <-> Native district labels for all AP & TS districts
 * plus native-script labels for expansion states so playlist names show:
 *   "{DistrictEn} - {StateCode} ({DistrictLocal})"
 * preventing cross-state collisions (e.g. Hamirpur - UP vs Hamirpur - HP)
 * while displaying the district name in the local language.
 */
export const TELUGU_DISTRICT_EN_MAP: Record<string, string> = {
    // Andhra Pradesh (29)
    "అల్లూరి సీతారామరాజు": "Alluri Sitharama Raju",
    "అనకాపల్లి": "Anakapalli",
    "అనంతపురం": "Anantapur",
    "అన్నమయ్య": "Annamayya",
    "బాపట్ల": "Bapatla",
    "చిత్తూరు": "Chittoor",
    "కోనసీమ": "Konaseema",
    "డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ": "Konaseema",
    "తూర్పు గోదావరి": "East Godavari",
    "ఏలూరు": "Eluru",
    "గుంటూరు": "Guntur",
    "కాకినాడ": "Kakinada",
    "కృష్ణా": "Krishna",
    "కర్నూలు": "Kurnool",
    "నంద్యాల": "Nandyal",
    "ఎన్టీఆర్": "NTR",
    "పల్నాడు": "Palnadu",
    "పార్వతీపురం మన్యం": "Parvathipuram Manyam",
    "ప్రకాశం": "Prakasam",
    "మార్కాపురం": "Markapuram",
    "పోలవరం": "Polavaram",
    "మదనపల్లె": "Madanapalle",
    "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు": "SPSR Nellore",
    "శ్రీ సత్యసాయి": "Sri Sathya Sai",
    "శ్రీకాకుళం": "Srikakulam",
    "తిరుపతి": "Tirupati",
    "విశాఖపట్నం": "Visakhapatnam",
    "విజయనగరం": "Vizianagaram",
    "పశ్చిమ గోదావరి": "West Godavari",
    "వైఎస్ఆర్ కడప": "YSR Kadapa",

    // Telangana (33)
    "ఆదిలాబాద్": "Adilabad",
    "భద్రాద్రి కొత్తగూడెం": "Bhadradri Kothagudem",
    "హన్మకొండ": "Hanumakonda",
    "హైదరాబాద్": "Hyderabad",
    "జగిత్యాల": "Jagtial",
    "జనగాం": "Jangaon",
    "జయశంకర్ భూపాలపల్లి": "Jayashankar Bhupalpally",
    "జోగులాంబ గద్వాల": "Jogulamba Gadwal",
    "కామారెడ్డి": "Kamareddy",
    "కరీంనగర్": "Karimnagar",
    "ఖమ్మం": "Khammam",
    "కుమ్రం భీమ్ ఆసిఫాబాద్": "Komaram Bheem Asifabad",
    "మహబూబాబాద్": "Mahabubabad",
    "మహబూబ్ నగర్": "Mahabubnagar",
    "మంచిర్యాల": "Mancherial",
    "మెదక్": "Medak",
    "మేడ్చల్ మల్కాజిగిరి": "Medchal Malkajgiri",
    "ములుగు": "Mulugu",
    "నాగర్ కర్నూల్": "Nagarkurnool",
    "నల్గొండ": "Nalgonda",
    "నారాయణపేట": "Narayanpet",
    "నిర్మల్": "Nirmal",
    "నిజామాబాద్": "Nizamabad",
    "పెద్దపల్లి": "Peddapalli",
    "రాజన్న సిరిసిల్ల": "Rajanna Sircilla",
    "రంగారెడ్డి": "Ranga Reddy",
    "సంగారెడ్డి": "Sangareddy",
    "సిద్దిపేట": "Siddipet",
    "సూర్యాపేట": "Suryapet",
    "వికారాబాద్": "Vikarabad",
    "వనపర్తి": "Wanaparthy",
    "వరంగల్": "Warangal",
    "యాదాద్రి భువనగిరి": "Yadadri Bhuvanagiri"
};

export const EXTRA_ENGLISH_TO_TELUGU_DISTRICT: Record<string, string> = {
    "alluri sitharama raju": "అల్లూరి సీతారామరాజు",
    "anakapalli": "అనకాపల్లి",
    "anantapur": "అనంతపురం",
    "annamayya": "అన్నమయ్య",
    "bapatla": "బాపట్ల",
    "chittoor": "చిత్తూరు",
    "konaseema": "కోనసీమ",
    "east godavari": "తూర్పు గోదావరి",
    "eluru": "ఏలూరు",
    "guntur": "గుంటూరు",
    "kakinada": "కాకినాడ",
    "krishna": "కృష్ణా",
    "kurnool": "కర్నూలు",
    "nandyal": "నంద్యాల",
    "ntr": "ఎన్టీఆర్",
    "palnadu": "పల్నాడు",
    "parvathipuram manyam": "పార్వతీపురం మన్యం",
    "prakasam": "ప్రకాశం",
    "markapuram": "మార్కాపురం",
    "polavaram": "పోలవరం",
    "madanapalle": "మదనపల్లె",
    "spsr nellore": "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు",
    "nellore": "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు",
    "sri sathya sai": "శ్రీ సత్యసాయి",
    "srikakulam": "శ్రీకాకుళం",
    "tirupati": "తిరుపతి",
    "visakhapatnam": "విశాఖపట్నం",
    "vizianagaram": "విజయనగరం",
    "west godavari": "పశ్చిమ గోదావరి",
    "ysr kadapa": "వైఎస్ఆర్ కడప",
    "kadapa": "వైఎస్ఆర్ కడప",
    "adilabad": "ఆదిలాబాద్",
    "bhadradri kothagudem": "భద్రాద్రి కొత్తగూడెం",
    "hanumakonda": "హన్మకొండ",
    "hyderabad": "హైదరాబాద్",
    "jagtial": "జగిత్యాల",
    "jangaon": "జనగాం",
    "jayashankar bhupalpally": "జయశంకర్ భూపాలపల్లి",
    "jogulamba gadwal": "జోగులాంబ గద్వాల",
    "kamareddy": "కామారెడ్డి",
    "karimnagar": "కరీంనగర్",
    "khammam": "ఖమ్మం",
    "komaram bheem asifabad": "కుమ్రం భీమ్ ఆసిఫాబాద్",
    "mahabubabad": "మహబూబాబాద్",
    "mahabubnagar": "మహబూబ్ నగర్",
    "mancherial": "మంచిర్యాల",
    "medak": "మెదక్",
    "medchal malkajgiri": "మేడ్చల్ మల్కాజిగిరి",
    "mulugu": "ములుగు",
    "nagarkurnool": "నాగర్ కర్నూల్",
    "nalgonda": "నల్గొండ",
    "narayanpet": "నారాయణపేట",
    "nirmal": "నిర్మల్",
    "nizamabad": "నిజామాబాద్",
    "peddapalli": "పెద్దపల్లి",
    "rajanna sircilla": "రాజన్న సిరిసిల్ల",
    "ranga reddy": "రంగారెడ్డి",
    "rangareddy": "రంగారెడ్డి",
    "sangareddy": "సంగారెడ్డి",
    "siddipet": "సిద్దిపేట",
    "suryapet": "సూర్యాపేట",
    "vikarabad": "వికారాబాద్",
    "wanaparthy": "వనపర్తి",
    "warangal": "వరంగల్",
    "yadadri bhuvanagiri": "యాదాద్రి భువనగిరి"
};

export const EXPANSION_DISTRICT_NATIVE_NAMES: Record<string, Record<string, string>> = {
    UP: {
        Agra: "आगरा", Aligarh: "अलीगढ़", "Ambedkar Nagar": "अंबेडकर नगर", Amethi: "अमेठी",
        Amroha: "अमरोहा", Auraiya: "औरैया", Ayodhya: "अयोध्या", Azamgarh: "आजमगढ़",
        Baghpat: "बागपत", Bahraich: "बहराइच", Ballia: "बलिया", Balrampur: "बलरामपुर",
        Banda: "बांदा", Barabanki: "बाराबंकी", Bareilly: "बरेली", Basti: "बस्ती",
        Bhadohi: "भदोही", Bijnor: "बिजनौर", Budaun: "बदायूं", Bulandshahr: "बुलंदशहर",
        Chandauli: "चंदौली", Chitrakoot: "चित्रकूट", Deoria: "देवरिया", Etah: "एटा",
        Etawah: "इटावा", Farrukhabad: "फर्रुखाबाद", Fatehpur: "फतेहपुर", Firozabad: "फिरोजाबाद",
        "Gautam Buddha Nagar": "गौतम बुद्ध नगर", Ghaziabad: "गाजियाबाद", Ghazipur: "गाजीपुर",
        Gonda: "गोंडा", Gorakhpur: "गोरखपुर", Hamirpur: "हमीरपुर", Hapur: "हापुड़",
        Hardoi: "हरदोई", Hathras: "हाथरस", Jalaun: "जालौन", Jaunpur: "जौनपुर", Jhansi: "झांसी",
        Kannauj: "कन्नौज", "Kanpur Dehat": "कानपुर देहात", "Kanpur Nagar": "कानपुर नगर",
        Kasganj: "कासगंज", Kaushambi: "कौशाम्बी", Kushinagar: "कुशीनगर", "Lakhimpur Kheri": "लखीमपुर खीरी",
        Lalitpur: "ललितपुर", Lucknow: "लखनऊ", Maharajganj: "महाराजगंज", Mahoba: "महोबा",
        Mainpuri: "मैनपुरी", Mathura: "मथुरा", Mau: "मऊ", Meerut: "मेरठ", Mirzapur: "मिर्जापुर",
        Moradabad: "मुरादाबाद", Muzaffarnagar: "मुजफ्फरनगर", Pilibhit: "पीलीभीत", Pratapgarh: "प्रतापगढ़",
        Prayagraj: "प्रयागराज", Raebareli: "रायबरेली", Rampur: "रामपुर", Saharanpur: "सहारनपुर",
        Sambhal: "संभल", "Sant Kabir Nagar": "संत कबीर नगर", Shahjahanpur: "शाहजहांपुर",
        Shamli: "शामली", Shravasti: "श्रावस्ती", Siddharthnagar: "सिद्धार्थनगर", Sitapur: "सीतापुर",
        Sonbhadra: "सोनभद्र", Sultanpur: "सुल्तानपुर", Unnao: "उन्नाव", Varanasi: "वाराणसी"
    },
    UK: {
        Almora: "अल्मोड़ा", Bageshwar: "बागेश्वर", Chamoli: "चमोली", Champawat: "चंपावत",
        Dehradun: "देहरादून", Haridwar: "हरिद्वार", Nainital: "नैनीताल",
        "Pauri Garhwal": "पौड़ी गढ़वाल", Pithoragarh: "पिथौरागढ़", Rudraprayag: "रुद्रप्रयाग",
        "Tehri Garhwal": "टिहरी गढ़वाल", "Udham Singh Nagar": "उधम सिंह नगर", Uttarkashi: "उत्तरकाशी"
    },
    HP: {
        Bilaspur: "बिलासपुर", Chamba: "चम्बा", Hamirpur: "हमीरपुर", Kangra: "कांगड़ा",
        Kinnaur: "किन्नौर", Kullu: "कुल्लू", "Lahaul and Spiti": "लाहौल और स्पीति",
        Mandi: "मंडी", Shimla: "शिमला", Sirmaur: "सिरमौर", Solan: "सोलन", Una: "ऊना"
    },
    PB: {
        Amritsar: "ਅੰਮ੍ਰਿਤਸਰ", Barnala: "ਬਰਨਾਲਾ", Bathinda: "ਬਠਿੰਡਾ", Faridkot: "ਫ਼ਰੀਦਕੋਟ",
        "Fatehgarh Sahib": "ਫ਼ਤਹਿਗੜ੍ਹ ਸਾਹਿਬ", Fazilka: "ਫ਼ਾਜ਼ਿਲਕਾ", Ferozepur: "ਫ਼ਿਰੋਜ਼ਪੁਰ",
        Gurdaspur: "ਗੁਰਦਾਸਪੁਰ", Hoshiarpur: "ਹੁਸ਼ਿਆਰਪੁਰ", Jalandhar: "ਜਲੰਧਰ",
        Kapurthala: "ਕਪੂਰਥਲਾ", Ludhiana: "ਲੁਧਿਆਣਾ", Malerkotla: "ਮਾਲੇਰਕੋਟਲਾ",
        Mansa: "ਮਾਨਸਾ", Moga: "ਮੋਗਾ", Pathankot: "ਪਠਾਨਕੋਟ", Patiala: "ਪਟਿਆਲਾ",
        Rupnagar: "ਰੂਪਨਗਰ", "Sahibzada Ajit Singh Nagar": "ਐਸ.ਏ.ਐਸ. ਨਗਰ (ਮੋਹਾਲੀ)",
        Sangrur: "ਸੰਗਰੂਰ", "Shahid Bhagat Singh Nagar": "ਸ਼ਹੀਦ ਭਗਤ ਸਿੰਘ ਨਗਰ",
        "Sri Muktsar Sahib": "ਸ੍ਰੀ ਮੁਕਤਸਰ ਸਾਹਿਬ", "Tarn Taran": "ਤਰਨ ਤਾਰਨ"
    },
    GJ: {
        Ahmedabad: "અમદાવાદ", Amreli: "અમરેલી", Anand: "આણંદ", Aravalli: "અરવલ્લી",
        Banaskantha: "બનાસકાંઠા", Bharuch: "ભરૂચ", Bhavnagar: "ભાવનગર", Botad: "બોટાદ",
        "Chhota Udaipur": "છોટા ઉદેપુર", Dahod: "દાહોદ", Dang: "ડાંગ",
        "Devbhoomi Dwarka": "દેવભૂમિ દ્વારકા", Gandhinagar: "ગાંધીનગર",
        "Gir Somnath": "ગીર સોમનાથ", Jamnagar: "જામનગર", Junagadh: "જૂનાગઢ",
        Kheda: "ખેડા", Kutch: "કચ્છ", Mahisagar: "મહીસાગર", Mehsana: "મહેસાણા",
        Morbi: "મોરબી", Narmada: "નર્મદા", Navsari: "નવસારી", Panchmahal: "પંચમહાલ",
        Patan: "પાટણ", Porbandar: "પોરબંદર", Rajkot: "રાજકોટ", Sabarkantha: "સાબરકાંઠા",
        Surat: "સુરત", Surendranagar: "સુરેન્દ્રનગર", Tapi: "તાપી",
        Vadodara: "વડોદરા", Valsad: "વલસાડ"
    }
};

export interface PlaylistTarget {
    kind: "state" | "district";
    key: string;
    title: string;
    description: string;
    stateCode: StateCode;
    language: LanguageCode;
    districtEn?: string;
    districtNative?: string;
}

export interface AssignPlaylistResult {
    assigned: boolean;
    playlistIds: string[];
    playlistNames: string[];
    addedCount: number;
    skippedAlreadyPresent: number;
    quotaExceeded: boolean;
    insufficientPermissions: boolean;
    errors: string[];
    reason?: string;
}

export function extractYouTubeVideoId(url?: string | null): string | null {
    if (!url || typeof url !== "string") return null;
    const trimmed = url.trim();
    if (!trimmed) return null;
    if (/^[\w-]{11}$/.test(trimmed)) return trimmed;
    const match = trimmed.match(
        /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|shorts\/|live\/|watch\?v=|watch\?.+&v=))([\w-]{11})/i
    );
    return match?.[1] || null;
}

function slugifyAsciiKey(value: string): string {
    return value
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .substring(0, 60);
}

function isGeneralLocationValue(raw?: string | null): boolean {
    if (!raw || typeof raw !== "string") return true;
    const lower = raw.trim().toLowerCase();
    return (
        !lower ||
        lower === "general" ||
        lower === "state" ||
        lower === "national" ||
        lower === "international" ||
        lower === "ap" ||
        lower === "ts" ||
        lower === "telangana" ||
        lower === "andhra pradesh" ||
        lower === "జనరల్" ||
        lower === "తెలుగు"
    );
}

function inferStateFromDistrictTelugu(canonicalTe: string): StateCode | null {
    const clean = canonicalTe === "డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ" ? "కోనసీమ" : canonicalTe;
    if (EDITIONS.AP.districts.includes(clean)) return "AP";
    if (EDITIONS.TS.districts.includes(clean)) return "TS";
    return resolveStateCode(undefined, clean);
}

function resolveTeluguDistrictPair(
    rawCandidates: string[],
    preferredState?: StateCode | null
): { stateCode: StateCode; districtEn: string; districtNative: string } | null {
    for (const candidate of rawCandidates) {
        if (isGeneralLocationValue(candidate)) continue;
        const trimmed = candidate.trim();
        const lower = trimmed.toLowerCase();

        // 1. Check direct Telugu canonicalizer
        const canonical = getCanonicalDistrict(trimmed);
        if (canonical) {
            const st = inferStateFromDistrictTelugu(canonical);
            if (st === "AP" || st === "TS") {
                const displayNative = canonical === "డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ" ? "కోనసీమ" : canonical;
                const en = TELUGU_DISTRICT_EN_MAP[displayNative] || TELUGU_DISTRICT_EN_MAP[canonical];
                if (en) {
                    return { stateCode: st, districtEn: en, districtNative: displayNative };
                }
            }
        }

        // 2. Check English -> Telugu direct map or TELUGU_DISTRICT_ALIASES
        const directTe = EXTRA_ENGLISH_TO_TELUGU_DISTRICT[lower] || TELUGU_DISTRICT_ALIASES[lower];
        if (directTe) {
            const displayNative = directTe === "డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ" ? "కోనసీమ" : directTe;
            const st = inferStateFromDistrictTelugu(displayNative);
            const en = TELUGU_DISTRICT_EN_MAP[displayNative];
            if ((st === "AP" || st === "TS") && en) {
                return { stateCode: st, districtEn: en, districtNative: displayNative };
            }
        }
    }

    // 3. Fallback: try mandal/location extraction
    const combined = rawCandidates.filter((c) => !isGeneralLocationValue(c)).join(" ");
    if (combined) {
        const extracted = extractDistrictAndMandal(combined, "", "", "");
        if (extracted.district) {
            const displayNative = extracted.district === "డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ" ? "కోనసీమ" : extracted.district;
            const st = inferStateFromDistrictTelugu(displayNative);
            const en = TELUGU_DISTRICT_EN_MAP[displayNative];
            if ((st === "AP" || st === "TS") && en && (!preferredState || preferredState === st)) {
                return { stateCode: st, districtEn: en, districtNative: displayNative };
            }
        }
    }

    return null;
}

function resolveExpansionDistrictPair(
    rawCandidates: string[],
    preferredState?: StateCode | null
): { stateCode: StateCode; districtEn: string; districtNative?: string } | null {
    for (const candidate of rawCandidates) {
        if (isGeneralLocationValue(candidate)) continue;
        const match = resolveExpansionDistrict(candidate, preferredState);
        if (match) {
            const nativeName = EXPANSION_DISTRICT_NATIVE_NAMES[match.stateCode]?.[match.district];
            return {
                stateCode: match.stateCode,
                districtEn: match.district,
                districtNative: nativeName
            };
        }
    }

    // Mandal/Tehsil/Taluka fallback via extractDistrictAndMandal
    const combined = rawCandidates.filter((c) => !isGeneralLocationValue(c)).join(" ");
    if (combined) {
        const extracted = extractDistrictAndMandal(combined, "", "", "");
        if (extracted.district) {
            const match = resolveExpansionDistrict(extracted.district, preferredState);
            if (match) {
                const nativeName = EXPANSION_DISTRICT_NATIVE_NAMES[match.stateCode]?.[match.district];
                return {
                    stateCode: match.stateCode,
                    districtEn: match.district,
                    districtNative: nativeName
                };
            }
        }
    }

    return null;
}

/**
 * Resolve State+Language and optional District playlists for a news post.
 * Example (Guntur, AP, Telugu):
 *   1. "Andhra Pradesh - Telugu"
 *   2. "Guntur - AP (గుంటూరు)"
 * Example (Hamirpur, UP, Hindi vs Hamirpur, HP, Hindi):
 *   - "Uttar Pradesh - Hindi" & "Hamirpur - UP (हमीरपुर)"
 *   - "Himachal Pradesh - Hindi" & "Hamirpur - HP (हमीरपुर)"
 */
export function resolvePlaylistTargets(
    postData: any,
    options: { fallbackLang?: LanguageCode | string; collectionName?: NewsCollectionName | string; reporterProfile?: any } = {}
): PlaylistTarget[] {
    if (!postData || typeof postData !== "object") return [];

    const reporterProfile = options.reporterProfile || {};
    const rawStateCandidates = [
        postData.stateCode,
        postData.state,
        reporterProfile.stateCode,
        reporterProfile.assignedState,
        reporterProfile.state
    ].filter((v) => typeof v === "string" && v.trim().length > 0);

    const rawDistrictCandidates: string[] = [
        postData.district,
        postData.location,
        postData.mandal,
        ...(Array.isArray(postData.entities?.locations) ? postData.entities.locations : []),
        ...(Array.isArray(postData.categories) ? postData.categories : []),
        reporterProfile.district,
        reporterProfile.assignedMandal,
        reporterProfile.mandal
    ].filter((v): v is string => typeof v === "string" && v.trim().length > 0);

    // 1. Resolve initial StateCode from explicit state fields
    let stateCode: StateCode | null = null;
    for (const st of rawStateCandidates) {
        const resolved = resolveStateCode(st);
        if (resolved) {
            stateCode = resolved;
            break;
        }
    }

    // 2. Resolve District (respecting stateCode when known)
    let resolvedDistrict: { stateCode: StateCode; districtEn: string; districtNative?: string } | null = null;

    if (!stateCode || stateCode === "AP" || stateCode === "TS") {
        resolvedDistrict = resolveTeluguDistrictPair(rawDistrictCandidates, stateCode);
        if (!resolvedDistrict && !stateCode) {
            resolvedDistrict = resolveExpansionDistrictPair(rawDistrictCandidates, null);
        }
    } else {
        resolvedDistrict = resolveExpansionDistrictPair(rawDistrictCandidates, stateCode);
    }

    if (!stateCode && resolvedDistrict) {
        stateCode = resolvedDistrict.stateCode;
    }

    // 3. Collection-based fallback for state-bound single-state expansion collections
    if (!stateCode && options.collectionName) {
        if (options.collectionName === "news_pa") stateCode = "PB";
        if (options.collectionName === "news_gu") stateCode = "GJ";
    }

    // If state still unknown (e.g., general/national post without AP vs TS tag), skip rather than misclassifying
    if (!stateCode || !EDITIONS[stateCode]) {
        return [];
    }

    const edition = EDITIONS[stateCode];
    const requestedLang = postData.language || options.fallbackLang || reporterProfile.language || edition.primaryLanguage;
    const lang = validateLanguageForState(stateCode, requestedLang);
    const langName = LANGUAGE_DISPLAY_NAMES[lang] || "Telugu";

    const targets: PlaylistTarget[] = [];

    // Primary State + Language playlist
    const stateTitle = `${edition.nameEn} - ${langName}`.substring(0, 150);
    targets.push({
        kind: "state",
        key: `state_${stateCode}_${lang}`,
        title: stateTitle,
        description: `Alfa News - ${edition.nameEn} (${edition.nameNative}) ${langName} News Updates`,
        stateCode,
        language: lang
    });

    // District playlist (only when district resolves cleanly and matches stateCode)
    if (resolvedDistrict && resolvedDistrict.stateCode === stateCode) {
        const nativeSuffix =
            resolvedDistrict.districtNative &&
            resolvedDistrict.districtNative.toLowerCase() !== resolvedDistrict.districtEn.toLowerCase()
                ? ` (${resolvedDistrict.districtNative})`
                : "";
        const districtTitle = `${resolvedDistrict.districtEn} - ${stateCode}${nativeSuffix}`.substring(0, 150);
        targets.push({
            kind: "district",
            key: `district_${stateCode}_${slugifyAsciiKey(resolvedDistrict.districtEn)}`,
            title: districtTitle,
            description: `Alfa News - ${resolvedDistrict.districtEn}${nativeSuffix}, ${edition.nameEn} District News`,
            stateCode,
            language: lang,
            districtEn: resolvedDistrict.districtEn,
            districtNative: resolvedDistrict.districtNative
        });
    }

    return targets;
}

export function isYouTubeQuotaError(err: any): boolean {
    const code = err?.code || err?.status || err?.response?.status;
    const reason = String(err?.errors?.[0]?.reason || err?.response?.data?.error?.errors?.[0]?.reason || "").toLowerCase();
    const msg = String(err?.message || "").toLowerCase();
    return (
        code === 403 &&
        (reason.includes("quotaexceeded") ||
            reason.includes("dailylimitexceeded") ||
            msg.includes("quota") ||
            msg.includes("exceeded"))
    ) || reason.includes("quotaexceeded");
}

export function isYouTubePermissionError(err: any): boolean {
    const code = err?.code || err?.status || err?.response?.status;
    const reason = String(err?.errors?.[0]?.reason || err?.response?.data?.error?.errors?.[0]?.reason || "").toLowerCase();
    const msg = String(err?.message || "").toLowerCase();
    return (
        code === 401 ||
        reason.includes("insufficientpermissions") ||
        reason.includes("forbidden") ||
        msg.includes("insufficient authentication scopes") ||
        msg.includes("insufficient permission")
    );
}

export function isYouTubePlaylistNotFoundError(err: any): boolean {
    const code = err?.code || err?.status || err?.response?.status;
    const reason = String(err?.errors?.[0]?.reason || err?.response?.data?.error?.errors?.[0]?.reason || "").toLowerCase();
    return code === 404 && reason.includes("playlistnotfound");
}

export interface PlaylistSessionCache {
    byKey: Map<string, string>;
    byTitleLower: Map<string, string> | null;
}

export function createPlaylistSessionCache(): PlaylistSessionCache {
    return {
        byKey: new Map<string, string>(),
        byTitleLower: null
    };
}

async function loadChannelPlaylistsByTitle(youtube: any, cache: PlaylistSessionCache): Promise<Map<string, string>> {
    if (cache.byTitleLower) return cache.byTitleLower;

    const map = new Map<string, string>();
    let pageToken: string | undefined = undefined;
    let pageCount = 0;

    do {
        const res: any = await youtube.playlists.list({
            part: ["snippet"],
            mine: true,
            maxResults: 50,
            ...(pageToken ? { pageToken } : {})
        });
        const items = res?.data?.items || [];
        for (const item of items) {
            const id = item?.id;
            const title = String(item?.snippet?.title || "").trim().toLowerCase();
            if (id && title && !map.has(title)) {
                map.set(title, id);
            }
        }
        pageToken = res?.data?.nextPageToken || undefined;
        pageCount++;
    } while (pageToken && pageCount < 20);

    cache.byTitleLower = map;
    return map;
}

export async function ensurePlaylistId(
    youtube: any,
    target: PlaylistTarget,
    options: {
        db?: FirebaseFirestore.Firestore;
        cache?: PlaylistSessionCache;
        forceRefresh?: boolean;
    } = {}
): Promise<string> {
    const firestore = options.db || admin.firestore();
    const cache = options.cache || createPlaylistSessionCache();

    if (!options.forceRefresh) {
        const memId = cache.byKey.get(target.key);
        if (memId) return memId;

        const docSnap = await firestore.collection(YOUTUBE_PLAYLISTS_COLLECTION).doc(target.key).get();
        const cachedId = docSnap.exists ? docSnap.data()?.playlistId : null;
        if (typeof cachedId === "string" && cachedId.trim().length > 0) {
            cache.byKey.set(target.key, cachedId);
            return cachedId;
        }
    }

    // Before creating a new playlist, check existing channel playlists once to prevent duplicates
    const existingByTitle = await loadChannelPlaylistsByTitle(youtube, cache);
    const existingId = existingByTitle.get(target.title.trim().toLowerCase());
    if (existingId) {
        cache.byKey.set(target.key, existingId);
        await firestore.collection(YOUTUBE_PLAYLISTS_COLLECTION).doc(target.key).set(
            {
                playlistKey: target.key,
                playlistId: existingId,
                title: target.title,
                kind: target.kind,
                stateCode: target.stateCode,
                language: target.language,
                ...(target.districtEn ? { districtEn: target.districtEn } : {}),
                ...(target.districtNative ? { districtNative: target.districtNative } : {}),
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            },
            { merge: true }
        );
        return existingId;
    }

    // Create new public playlist on the channel
    const createRes = await youtube.playlists.insert({
        part: ["snippet", "status"],
        requestBody: {
            snippet: {
                title: target.title,
                description: target.description,
                defaultLanguage: target.language
            },
            status: {
                privacyStatus: "public"
            }
        }
    });

    const newPlaylistId = createRes?.data?.id;
    if (!newPlaylistId) {
        throw new Error(`YouTube playlists.insert returned empty ID for "${target.title}"`);
    }

    cache.byKey.set(target.key, newPlaylistId);
    existingByTitle.set(target.title.trim().toLowerCase(), newPlaylistId);

    await firestore.collection(YOUTUBE_PLAYLISTS_COLLECTION).doc(target.key).set(
        {
            playlistKey: target.key,
            playlistId: newPlaylistId,
            title: target.title,
            kind: target.kind,
            stateCode: target.stateCode,
            language: target.language,
            ...(target.districtEn ? { districtEn: target.districtEn } : {}),
            ...(target.districtNative ? { districtNative: target.districtNative } : {}),
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        },
        { merge: true }
    );

    console.log(`[YOUTUBE_PLAYLIST_CREATED] "${target.title}" -> ${newPlaylistId}`);
    // Gentle spacing after playlist creation to avoid YouTube burst rate-limits
    await new Promise((r) => setTimeout(r, 250));
    return newPlaylistId;
}

export async function assignVideoToGeoPlaylists(params: {
    youtube: any;
    videoId: string;
    postData: any;
    fallbackLang?: LanguageCode | string;
    collectionName?: NewsCollectionName | string;
    reporterProfile?: any;
    existingPlaylistIds?: string[];
    db?: FirebaseFirestore.Firestore;
    cache?: PlaylistSessionCache;
}): Promise<AssignPlaylistResult> {
    const { youtube, videoId, postData } = params;
    const cache = params.cache || createPlaylistSessionCache();
    const firestore = params.db || admin.firestore();
    const existingSet = new Set<string>(
        Array.isArray(params.existingPlaylistIds)
            ? params.existingPlaylistIds.filter((id) => typeof id === "string" && id.trim().length > 0)
            : []
    );

    const targets = resolvePlaylistTargets(postData, {
        fallbackLang: params.fallbackLang,
        collectionName: params.collectionName,
        reporterProfile: params.reporterProfile
    });

    if (targets.length === 0) {
        return {
            assigned: false,
            playlistIds: Array.from(existingSet),
            playlistNames: [],
            addedCount: 0,
            skippedAlreadyPresent: 0,
            quotaExceeded: false,
            insufficientPermissions: false,
            errors: [],
            reason: "no_state_resolved"
        };
    }

    const playlistIds = new Set<string>(existingSet);
    const playlistNames: string[] = [];
    const errors: string[] = [];
    let addedCount = 0;
    let skippedAlreadyPresent = 0;
    let quotaExceeded = false;
    let insufficientPermissions = false;

    for (const target of targets) {
        try {
            let playlistId = await ensurePlaylistId(youtube, target, { db: firestore, cache });
            if (existingSet.has(playlistId)) {
                skippedAlreadyPresent++;
                playlistNames.push(target.title);
                continue;
            }

            try {
                await youtube.playlistItems.insert({
                    part: ["snippet"],
                    requestBody: {
                        snippet: {
                            playlistId,
                            resourceId: {
                                kind: "youtube#video",
                                videoId
                            }
                        }
                    }
                });
            } catch (insertErr: any) {
                // Self-heal if cached playlist was manually deleted on YouTube
                if (isYouTubePlaylistNotFoundError(insertErr)) {
                    console.warn(`[YOUTUBE_PLAYLIST_HEAL] Cached playlist ${playlistId} (${target.title}) missing on YouTube. Recreating...`);
                    if (cache.byTitleLower) {
                        cache.byTitleLower.delete(target.title.trim().toLowerCase());
                    }
                    cache.byKey.delete(target.key);
                    playlistId = await ensurePlaylistId(youtube, target, {
                        db: firestore,
                        cache,
                        forceRefresh: true
                    });
                    await youtube.playlistItems.insert({
                        part: ["snippet"],
                        requestBody: {
                            snippet: {
                                playlistId,
                                resourceId: {
                                    kind: "youtube#video",
                                    videoId
                                }
                            }
                        }
                    });
                } else {
                    throw insertErr;
                }
            }

            playlistIds.add(playlistId);
            playlistNames.push(target.title);
            addedCount++;
        } catch (err: any) {
            if (isYouTubeQuotaError(err)) {
                quotaExceeded = true;
                errors.push(`quotaExceeded:${target.title}`);
                break;
            }
            if (isYouTubePermissionError(err)) {
                insufficientPermissions = true;
                errors.push(`insufficientPermissions:${target.title}`);
                break;
            }
            const msg = String(err?.message || err || "Unknown playlist error");
            errors.push(`${target.title}:${msg}`);
        }
    }

    const allSucceeded = errors.length === 0 && !quotaExceeded && !insufficientPermissions && targets.length > 0;
    return {
        assigned: allSucceeded,
        playlistIds: Array.from(playlistIds),
        playlistNames,
        addedCount,
        skippedAlreadyPresent,
        quotaExceeded,
        insufficientPermissions,
        errors
    };
}

export interface BackfillOptions {
    collectionName?: NewsCollectionName;
    limit?: number;
    maxScanDocs?: number;
    dryRun?: boolean;
    onlyOwnChannel?: boolean;
    resetCursor?: boolean;
}

/**
 * Safe, zero-egress, zero-loop, quota-bounded backfill for existing YouTube videos.
 * - Never downloads videos or touches Firebase Storage (0 bytes egress).
 * - Uses single-field query `where('youtubeUrl', '>', '').orderBy('youtubeUrl', 'asc')` (no composite index needed).
 * - Batches `youtube.videos.list` (1 unit per 50 videos) to verify videos belong to our channel before adding.
 * - Updates ONLY playlist metadata (`youtubePlaylistsAssigned`, `youtubePlaylistIds`, `youtubePlaylistNames`),
 *   so `onNewsPostUpdated` / `onNewsReprocessRequested` never re-trigger video/AI/notification pipelines.
 * - Aborts immediately on `quotaExceeded` or `insufficientPermissions`.
 */
export const backfillYouTubePlaylistsHttp = onRequest(
    {
        region: REGION,
        secrets: ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET"],
        memory: "512MiB",
        timeoutSeconds: 300
    },
    async (req, res) => {
        const firestore = admin.firestore();
        try {
            const rawLimit = parseInt(String(req.query.limit || "30"), 10);
            const processLimit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 30, 1), 100);
            const rawMaxScan = parseInt(String(req.query.maxScan || "250"), 10);
            const maxScanDocs = Math.min(Math.max(Number.isFinite(rawMaxScan) ? rawMaxScan : 250, processLimit), 500);
            const dryRun = String(req.query.dryRun || "false").toLowerCase() === "true";
            const onlyOwnChannel = String(req.query.onlyOwnChannel || "true").toLowerCase() !== "false";
            const resetCursor = String(req.query.reset || "false").toLowerCase() === "true";
            const onlyIncomplete = String(req.query.onlyIncomplete || "false").toLowerCase() === "true";

            const requestedCol = String(req.query.collection || "").trim() as NewsCollectionName;
            const collectionsToScan: NewsCollectionName[] =
                requestedCol && (ALL_NEWS_COLLECTIONS as readonly string[]).includes(requestedCol)
                    ? [requestedCol]
                    : [...ALL_NEWS_COLLECTIONS];

            const ytSettings = await firestore.collection("settings").doc("youtube").get();
            const refreshToken = ytSettings.exists ? ytSettings.data()?.refreshToken : process.env.YOUTUBE_REFRESH_TOKEN;
            if (!refreshToken) {
                res.status(400).json({
                    success: false,
                    error: "YouTube Refresh Token missing. Please authorize via youtubeAuthStart first."
                });
                return;
            }

            const { google } = require("googleapis");
            const ytAuth = new google.auth.OAuth2(process.env.YOUTUBE_CLIENT_ID, process.env.YOUTUBE_CLIENT_SECRET);
            ytAuth.setCredentials({ refresh_token: refreshToken });
            const youtube = google.youtube({ version: "v3", auth: ytAuth });

            // Fetch own channel ID (1 unit) so we don't pollute playlists with pasted 3rd-party YouTube URLs
            let ownChannelId = "";
            try {
                const chRes: any = await youtube.channels.list({ part: ["id"], mine: true });
                ownChannelId = chRes?.data?.items?.[0]?.id || "";
            } catch (chErr: any) {
                if (isYouTubePermissionError(chErr)) {
                    res.status(403).json({
                        success: false,
                        insufficientPermissions: true,
                        error: "YouTube token lacks playlist permission. Open youtubeAuthStart and re-authorize once."
                    });
                    return;
                }
                if (isYouTubeQuotaError(chErr)) {
                    res.status(429).json({
                        success: false,
                        stoppedDueToQuota: true,
                        error: "YouTube daily API quota exceeded. Retry tomorrow."
                    });
                    return;
                }
                throw chErr;
            }

            const stateRef = firestore.collection("settings").doc(YOUTUBE_BACKFILL_STATE_DOC);
            const stateSnap = (resetCursor || onlyIncomplete) ? null : await stateRef.get();
            const savedState: any = stateSnap?.exists ? stateSnap.data() : {};

            let startColIdx = 0;
            let resumeLastUrl = "";
            if (!resetCursor && !onlyIncomplete && savedState?.currentCollection && collectionsToScan.includes(savedState.currentCollection)) {
                startColIdx = collectionsToScan.indexOf(savedState.currentCollection);
                resumeLastUrl = String(savedState.lastYoutubeUrl || "");
            }

            const playlistCache = createPlaylistSessionCache();
            const reporterCache = new Map<string, any>();

            let scannedDocs = 0;
            let processedVideos = 0;
            let assignedDocs = 0;
            let skippedAlreadyAssigned = 0;
            let skippedExternalOrMissingVideo = 0;
            let skippedNoState = 0;
            let stoppedDueToQuota = false;
            let insufficientPermissions = false;
            let lastColProcessed: NewsCollectionName = collectionsToScan[startColIdx];
            let lastUrlProcessed = resumeLastUrl;
            let backfillCompleted = false;
            const sampleUpdates: any[] = [];
            const playlistErrors: string[] = [];

            for (let colIdx = startColIdx; colIdx < collectionsToScan.length; colIdx++) {
                const colName = collectionsToScan[colIdx];
                lastColProcessed = colName;
                let pageLastUrl = colIdx === startColIdx ? resumeLastUrl : "";
                let hasMoreInCollection = true;
                let lastIncompleteSnapDoc: FirebaseFirestore.QueryDocumentSnapshot | null = null;

                while (hasMoreInCollection && processedVideos < processLimit && scannedDocs < maxScanDocs && !stoppedDueToQuota && !insufficientPermissions) {
                    const pageSize = Math.min(50, maxScanDocs - scannedDocs);
                    let query: FirebaseFirestore.Query = onlyIncomplete
                        ? firestore.collection(colName).where("youtubePlaylistsAssigned", "==", false)
                        : firestore.collection(colName).where("youtubeUrl", ">", "").orderBy("youtubeUrl", "asc");
                    if (onlyIncomplete && lastIncompleteSnapDoc) {
                        query = query.startAfter(lastIncompleteSnapDoc);
                    } else if (!onlyIncomplete && pageLastUrl) {
                        query = query.startAfter(pageLastUrl);
                    }
                    const snap = await query.limit(pageSize).get();
                    if (snap.empty) {
                        hasMoreInCollection = false;
                        lastUrlProcessed = "";
                        break;
                    }
                    lastIncompleteSnapDoc = snap.docs[snap.docs.length - 1];

                    scannedDocs += snap.size;
                    const candidates: Array<{ doc: FirebaseFirestore.QueryDocumentSnapshot; data: any; videoId: string }> = [];

                    for (const doc of snap.docs) {
                        const d = doc.data();
                        pageLastUrl = String(d.youtubeUrl || pageLastUrl);

                        if (d.youtubePlaylistsAssigned === true) {
                            skippedAlreadyAssigned++;
                            continue;
                        }
                        const vid = extractYouTubeVideoId(d.youtubeUrl);
                        if (!vid) continue;
                        candidates.push({ doc, data: d, videoId: vid });
                    }

                    if (candidates.length === 0) {
                        lastUrlProcessed = pageLastUrl;
                        if (snap.size < pageSize) {
                            hasMoreInCollection = false;
                            if (colIdx + 1 < collectionsToScan.length) {
                                lastColProcessed = collectionsToScan[colIdx + 1];
                                lastUrlProcessed = "";
                            } else {
                                backfillCompleted = true;
                                lastUrlProcessed = "";
                            }
                        }
                        continue;
                    }

                    // Batch verify up to 50 video IDs in 1 single API unit
                    const validVideoChannels = new Map<string, string>();
                    try {
                        const uniqueIds = Array.from(new Set(candidates.map((c) => c.videoId))).slice(0, 50);
                        const vRes: any = await youtube.videos.list({
                            part: ["snippet"],
                            id: uniqueIds
                        });
                        for (const item of vRes?.data?.items || []) {
                            if (item?.id) {
                                validVideoChannels.set(item.id, String(item?.snippet?.channelId || ""));
                            }
                        }
                    } catch (vErr: any) {
                        if (isYouTubeQuotaError(vErr)) {
                            stoppedDueToQuota = true;
                            break;
                        }
                        if (isYouTubePermissionError(vErr)) {
                            insufficientPermissions = true;
                            break;
                        }
                        throw vErr;
                    }

                    for (const item of candidates) {
                        if (processedVideos >= processLimit || stoppedDueToQuota || insufficientPermissions) break;

                        const videoChannelId = validVideoChannels.get(item.videoId);
                        if (!videoChannelId) {
                            skippedExternalOrMissingVideo++;
                            if (!dryRun) {
                                await item.doc.ref.update({
                                    youtubePlaylistsAssigned: true,
                                    youtubePlaylistSkipReason: "video_not_found_on_youtube",
                                    youtubePlaylistsUpdatedAt: admin.firestore.FieldValue.serverTimestamp()
                                });
                            }
                            lastUrlProcessed = String(item.data.youtubeUrl || lastUrlProcessed);
                            continue;
                        }

                        if (onlyOwnChannel && ownChannelId && videoChannelId !== ownChannelId) {
                            skippedExternalOrMissingVideo++;
                            if (!dryRun) {
                                await item.doc.ref.update({
                                    youtubePlaylistsAssigned: true,
                                    youtubePlaylistSkipReason: "external_channel_video",
                                    youtubePlaylistsUpdatedAt: admin.firestore.FieldValue.serverTimestamp()
                                });
                            }
                            lastUrlProcessed = String(item.data.youtubeUrl || lastUrlProcessed);
                            continue;
                        }

                        // Optional cached reporter lookup when state/district missing on post
                        let reporterProfile: any = null;
                        const repId = String(item.data.originalReporterId || item.data.reporter?.id || item.data.userId || "").trim();
                        if ((!item.data.state && !item.data.stateCode) || !item.data.district) {
                            if (repId && repId !== "ALFA_DESK" && !repId.startsWith("BOT_")) {
                                if (!reporterCache.has(repId)) {
                                    const repSnap = await firestore.collection("users").doc(repId).get().catch(() => null);
                                    reporterCache.set(repId, repSnap?.exists ? repSnap.data() : null);
                                }
                                reporterProfile = reporterCache.get(repId);
                            }
                        }

                        const targets = resolvePlaylistTargets(item.data, {
                            collectionName: colName,
                            reporterProfile
                        });
                        if (targets.length === 0) {
                            skippedNoState++;
                            if (!dryRun) {
                                await item.doc.ref.update({
                                    youtubePlaylistsAssigned: true,
                                    youtubePlaylistSkipReason: "no_state_resolved",
                                    youtubePlaylistsUpdatedAt: admin.firestore.FieldValue.serverTimestamp()
                                });
                            }
                            lastUrlProcessed = String(item.data.youtubeUrl || lastUrlProcessed);
                            continue;
                        }

                        if (dryRun) {
                            processedVideos++;
                            assignedDocs++;
                            if (sampleUpdates.length < 25) {
                                sampleUpdates.push({
                                    id: item.doc.id,
                                    collection: colName,
                                    videoId: item.videoId,
                                    targets: targets.map((t) => t.title)
                                });
                            }
                            lastUrlProcessed = String(item.data.youtubeUrl || lastUrlProcessed);
                            continue;
                        }

                        const assignRes = await assignVideoToGeoPlaylists({
                            youtube,
                            videoId: item.videoId,
                            postData: item.data,
                            collectionName: colName,
                            reporterProfile,
                            existingPlaylistIds: item.data.youtubePlaylistIds,
                            db: firestore,
                            cache: playlistCache
                        });

                        if (assignRes.quotaExceeded) {
                            stoppedDueToQuota = true;
                            if (assignRes.playlistIds.length > 0) {
                                await item.doc.ref.update({
                                    youtubePlaylistIds: assignRes.playlistIds,
                                    youtubePlaylistNames: assignRes.playlistNames,
                                    youtubePlaylistsUpdatedAt: admin.firestore.FieldValue.serverTimestamp()
                                });
                            }
                            break;
                        }

                        if (assignRes.insufficientPermissions) {
                            insufficientPermissions = true;
                            break;
                        }

                        processedVideos++;
                        if (assignRes.assigned) assignedDocs++;

                        await item.doc.ref.update({
                            youtubePlaylistsAssigned: assignRes.assigned,
                            youtubePlaylistIds: assignRes.playlistIds,
                            youtubePlaylistNames: assignRes.playlistNames,
                            youtubePlaylistsUpdatedAt: admin.firestore.FieldValue.serverTimestamp()
                        });

                        if (assignRes.errors.length > 0) {
                            console.warn(`[YOUTUBE_BACKFILL_ITEM_WARN] ${colName}/${item.doc.id}:`, assignRes.errors.join("; "));
                            for (const e of assignRes.errors) {
                                if (playlistErrors.length < 25 && !playlistErrors.includes(e)) {
                                    playlistErrors.push(e);
                                }
                            }
                        }

                        if (sampleUpdates.length < 25) {
                            sampleUpdates.push({
                                id: item.doc.id,
                                collection: colName,
                                videoId: item.videoId,
                                playlists: assignRes.playlistNames,
                                assigned: assignRes.assigned,
                                ...(assignRes.errors.length > 0 ? { errors: assignRes.errors } : {})
                            });
                        }
                        lastUrlProcessed = String(item.data.youtubeUrl || lastUrlProcessed);
                    }

                    if (!stoppedDueToQuota && !insufficientPermissions && processedVideos < processLimit) {
                        lastUrlProcessed = pageLastUrl;
                        if (snap.size < pageSize) {
                            hasMoreInCollection = false;
                            if (colIdx + 1 < collectionsToScan.length) {
                                lastColProcessed = collectionsToScan[colIdx + 1];
                                lastUrlProcessed = "";
                            } else {
                                backfillCompleted = true;
                                lastUrlProcessed = "";
                            }
                        }
                    }
                }

                if (processedVideos >= processLimit || scannedDocs >= maxScanDocs || stoppedDueToQuota || insufficientPermissions) {
                    break;
                }
            }

            if (!dryRun && !onlyIncomplete) {
                await stateRef.set(
                    {
                        currentCollection: lastColProcessed,
                        lastYoutubeUrl: lastUrlProcessed,
                        completed: backfillCompleted,
                        updatedAt: admin.firestore.FieldValue.serverTimestamp()
                    },
                    { merge: true }
                );
            }

            res.status(stoppedDueToQuota ? 429 : insufficientPermissions ? 403 : 200).json({
                success: !stoppedDueToQuota && !insufficientPermissions,
                dryRun,
                onlyIncomplete,
                completed: backfillCompleted,
                ownChannelId,
                scannedDocs,
                processedVideos,
                assignedDocs,
                skippedAlreadyAssigned,
                skippedExternalOrMissingVideo,
                skippedNoState,
                stoppedDueToQuota,
                insufficientPermissions,
                playlistErrors,
                cursor: {
                    currentCollection: lastColProcessed,
                    lastYoutubeUrl: lastUrlProcessed
                },
                sampleUpdates
            });
        } catch (err: any) {
            console.error("[YOUTUBE_BACKFILL_ERR]", err);
            res.status(500).json({ success: false, error: err?.message || String(err) });
        }
    }
);
