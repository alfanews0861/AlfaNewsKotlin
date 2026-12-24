import type { NewsPost } from '../types.ts';
import {
  ALL_STATE_CODES,
  EDITIONS,
  getExpansionDistrictAliases,
  resolveStateCode,
  type StateCode,
} from '../data/editions.ts';

export const AP_DISTRICTS: string[] = [
  'అల్లూరి సీతారామరాజు', 'అనకాపల్లి', 'అనంతపురం', 'అన్నమయ్య', 'బాపట్ల', 'చిత్తూరు', 'కోనసీమ',
  'తూర్పు గోదావరి', 'ఏలూరు', 'గుంటూరు', 'కాకినాడ', 'కృష్ణా', 'కర్నూలు', 'నంద్యాల', 'ఎన్టీఆర్',
  'పల్నాడు', 'పార్వతీపురం మన్యం', 'ప్రకాశం', 'మార్కాపురం', 'పోలవరం', 'మదనపల్లె',
  'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు', 'శ్రీ సత్యసాయి',
  'శ్రీకాకుళం', 'తిరుపతి', 'విశాఖపట్నం', 'విజయనగరం', 'పశ్చిమ గోదావరి', 'వైఎస్ఆర్ కడప'
];

export const TS_DISTRICTS: string[] = [
  'ఆదిలాబాద్', 'భద్రాద్రి కొత్తగూడెం', 'హన్మకొండ', 'హైదరాబాద్', 'జగిత్యాల', 'జనగాం', 'జయశంకర్ భూపాలపల్లి',
  'జోగులాంబ గద్వాల', 'కామారెడ్డి', 'కరీంనగర్', 'ఖమ్మం', 'కుమ్రం భీమ్ ఆసిఫాబాద్', 'మహబూబాబాద్', 'మహబూబ్ నగర్',
  'మంచిర్యాల', 'మెదక్', 'మేడ్చల్ మల్కాజిగిరి', 'ములుగు', 'నాగర్ కర్నూల్', 'నల్గొండ', 'నారాయణపేట', 'నిర్మల్',
  'నిజామాబాద్', 'పెద్దపల్లి', 'రాజన్న సిరిసిల్ల', 'రంగారెడ్డి', 'సంగారెడ్డి', 'సిద్దిపేట', 'సూర్యాపేట',
  'వికారాబాద్', 'వనపర్తి', 'వరంగల్', 'యాదాద్రి భువనగిరి'
];

export const ALL_DISTRICTS: string[] = [
  ...AP_DISTRICTS,
  ...TS_DISTRICTS,
  ...ALL_STATE_CODES.filter((c) => c !== 'AP' && c !== 'TS').flatMap((c) => EDITIONS[c].districts),
];

export const DISTRICT_ALIASES: Record<string, string[]> = {
  'హైదరాబాద్': ['హైదరాబాద్', 'hyderabad', 'hyd', 'సికింద్రాబాద్', 'secunderabad', 'సైబరాబాద్', 'cyberabad'],
  'విశాఖపట్నం': ['విశాఖపట్నం', 'విశాఖ', 'వైజాగ్', 'visakhapatnam', 'vizag'],
  'ఎన్టీఆర్': ['ఎన్టీఆర్', 'విజయవాడ', 'vijayawada', 'ntr'],
  'గుంటూరు': ['గుంటూరు', 'guntur'],
  'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు': ['నెల్లూరు', 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు', 'nellore', 'spsr nellore', 'sri potti sriramulu nellore'],
  'తిరుపతి': ['తిరుపతి', 'తిరుమల', 'tirupati', 'tirumala'],
  'కర్నూలు': ['కర్నూలు', 'kurnool'],
  'కడప': ['కడప', 'వైఎస్ఆర్ కడప', 'వైఎస్సార్ కడప', 'kadapa', 'ysr kadapa'],
  'వైఎస్ఆర్ కడప': ['కడప', 'వైఎస్ఆర్ కడప', 'వైఎస్సార్ కడప', 'kadapa', 'ysr kadapa'],
  'వరంగల్': ['వరంగల్', 'వరంగల్ రూరల్', 'warangal'],
  'హన్మకొండ': ['హన్మకొండ', 'హనుమకొండ', 'వరంగల్ అర్బన్', 'hanamkonda', 'hanumakonda', 'hanmakonda'],
  'ఖమ్మం': ['ఖమ్మం', 'khammam'],
  'కరీంనగర్': ['కరీంనగర్', 'karimnagar'],
  'నిజామాబాద్': ['నిజామాబాద్', 'nizamabad'],
  'నల్గొండ': ['నల్గొండ', 'నల్లగొండ', 'nalgonda'],
  'మంచిర్యాల': ['మంచిర్యాల', 'mancherial'],
  'సిద్దిపేట': ['సిద్దిపేట', 'siddipet'],
  'సూర్యాపేట': ['సూర్యాపేట', 'suryapet'],
  'మహబూబ్ నగర్': ['మహబూబ్ నగర్', 'మహబూబ్‌నగర్', 'మహబూబ్నగర్', 'mahbubnagar', 'mahboobnagar', 'mahabubnagar'],
  'రంగారెడ్డి': ['రంగారెడ్డి', 'రంగా రెడ్డి', 'rangareddy', 'ranga reddy'],
  'మేడ్చల్ మల్కాజిగిరి': ['మేడ్చల్', 'మల్కాజిగిరి', 'మేడ్చల్ మల్కాజిగిరి', 'medchal', 'medchal malkajgiri', 'malkajgiri'],
  'సంగారెడ్డి': ['సంగారెడ్డి', 'sangareddy'],
  'విజయనగరం': ['విజయనగరం', 'vizianagaram'],
  'శ్రీకాకుళం': ['శ్రీకాకుళం', 'srikakulam'],
  'అనంతపురం': ['అనంతపురం', 'anantapur', 'ananthapur', 'anantapuramu'],
  'అనకాపల్లి': ['అనకాపల్లి', 'anakapalli', 'anakapalle'],
  'కాకినాడ': ['కాకినాడ', 'kakinada'],
  'తూర్పు గోదావరి': ['తూర్పు గోదావరి', 'తూర్పుగోదావరి', 'రాజమండ్రి', 'రాజమహేంద్రవరం', 'east godavari', 'rajahmundry', 'rajamahendravaram'],
  'పశ్చిమ గోదావరి': ['పశ్చిమ గోదావరి', 'పశ్చిమగోదావరి', 'భీమవరం', 'west godavari', 'bhimavaram'],
  'కోనసీమ': ['కోనసీమ', 'డాక్టర్ బి.ఆర్. అంబేద్కర్ కోనసీమ', 'అమలాపురం', 'konaseema', 'amalapuram', 'dr br ambedkar konaseema'],
  'ఏలూరు': ['ఏలూరు', 'eluru'],
  'కృష్ణా': ['కృష్ణా', 'మచిలీపట్నం', 'krishna', 'machilipatnam'],
  'ప్రకాశం': ['ప్రకాశం', 'ఒంగోలు', 'prakasam', 'ongole'],
  'మార్కాపురం': ['మార్కాపురం', 'మార్కాపూర్', 'markapur', 'markapuram'],
  'పోలవరం': ['పోలవరం', 'polavaram'],
  'మదనపల్లె': ['మదనపల్లె', 'మదనపల్లి', 'madanapalle', 'madanapalli'],
  'బాపట్ల': ['బాపట్ల', 'చీరాల', 'bapatla', 'chirala'],
  'పల్నాడు': ['పల్నాడు', 'నరసరావుపేట', 'palnadu', 'narasaraopet'],
  'శ్రీ సత్యసాయి': ['శ్రీ సత్యసాయి', 'సత్యసాయి', 'పుట్టపర్తి', 'హిందూపురం', 'sri sathya sai', 'sathya sai', 'puttaparthi', 'hindupur'],
  'అన్నమయ్య': ['అన్నమయ్య', 'రాయచోటి', 'annamayya', 'rayachoti'],
  'చిత్తూరు': ['చిత్తూరు', 'chittoor'],
  'నంద్యాల': ['నంద్యాల', 'nandyal', 'nandyala'],
  'ఆదిలాబాద్': ['ఆదిలాబాద్', 'adilabad'],
  'భద్రాద్రి కొత్తగూడెం': ['భద్రాద్రి కొత్తగూడెం', 'భద్రాద్రి', 'కొత్తగూడెం', 'భద్రాచలం', 'bhadradri', 'bhadradri kothagudem', 'kothagudem'],
  'జగిత్యాల': ['జగిత్యాల', 'jagtial'],
  'జనగాం': ['జనగాం', 'జనగామ', 'jangaon', 'jangam'],
  'జయశంకర్ భూపాలపల్లి': ['జయశంకర్ భూపాలపల్లి', 'జయశంకర్', 'భూపాలపల్లి', 'bhupalpally', 'jayashankar bhupalpally'],
  'జోగులాంబ గద్వాల': ['జోగులాంబ గద్వాల', 'జోగులాంబ', 'గద్వాల', 'gadwal', 'jogulamba gadwal'],
  'కామారెడ్డి': ['కామారెడ్డి', 'kamareddy'],
  'కుమ్రం భీమ్ ఆసిఫాబాద్': ['కుమ్రం భీమ్ ఆసిఫాబాద్', 'కుమ్రం భీమ్', 'కొమురం భీమ్', 'ఆసిఫాబాద్', 'asifabad', 'kumram bheem asifabad', 'komaram bheem'],
  'మహబూబాబాద్': ['మహబూబాబాద్', 'mahabubabad', 'mahabubad'],
  'మెదక్': ['మెదక్', 'medak'],
  'ములుగు': ['ములుగు', 'mulugu'],
  'నాగర్ కర్నూల్': ['నాగర్ కర్నూల్', 'నాగర్‌కర్నూల్', 'నాగర్కర్నూల్', 'nagarkurnool', 'nagar kurnool'],
  'నారాయణపేట': ['నారాయణపేట', 'narayanpet', 'narayanapeta'],
  'నిర్మల్': ['నిర్మల్', 'nirmal'],
  'పెద్దపల్లి': ['పెద్దపల్లి', 'రామగుండం', 'గోదావరిఖని', 'peddapalli', 'ramagundam'],
  'రాజన్న సిరిసిల్ల': ['రాజన్న సిరిసిల్ల', 'సిరిసిల్ల', 'వేములవాడ', 'sircilla', 'rajanna sircilla'],
  'వికారాబాద్': ['వికారాబాద్', 'vikarabad'],
  'వనపర్తి': ['వనపర్తి', 'wanaparthy'],
  'యాదాద్రి భువనగిరి': ['యాదాద్రి భువనగిరి', 'యాదాద్రి', 'భువనగిరి', 'yadadri', 'bhuvanagiri', 'yadadri bhuvanagiri'],
  'అల్లూరి సీతారామరాజు': ['అల్లూరి సీతారామరాజు', 'పాడేరు', 'అరకు', 'alluri', 'alluri sitharama raju', 'alluri sitarama raju', 'paderu', 'araku'],
  'పార్వతీపురం మన్యం': ['పార్వతీపురం మన్యం', 'పార్వతీపురం', 'మన్యం', 'parvathipuram', 'parvathipuram manyam', 'manyam'],
  ...getExpansionDistrictAliases(),
};

function normalizeDistrictToken(val: string): string {
  return val
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DISTRICT_ALIAS_EXACT_MAP = new Map<string, string[]>();
const DISTRICT_ALIAS_KEYS_LOWER: Array<[string, string[]]> = [];
const DISTRICT_ALIAS_LOWER_BY_LIST = new WeakMap<string[], string[]>();

for (const [key, aliases] of Object.entries(DISTRICT_ALIASES)) {
  const keyLow = key.trim().toLowerCase();
  const keyNorm = normalizeDistrictToken(key);
  const aliasesLow = aliases.map((a) => normalizeDistrictToken(a)).filter((a) => a.length >= 3);
  DISTRICT_ALIAS_LOWER_BY_LIST.set(aliases, aliasesLow);
  if (!DISTRICT_ALIAS_EXACT_MAP.has(keyLow)) {
    DISTRICT_ALIAS_EXACT_MAP.set(keyLow, aliases);
  }
  if (keyNorm && !DISTRICT_ALIAS_EXACT_MAP.has(keyNorm)) {
    DISTRICT_ALIAS_EXACT_MAP.set(keyNorm, aliases);
  }
  for (const a of aliases) {
    const aLow = a.trim().toLowerCase();
    const aNorm = normalizeDistrictToken(a);
    if (aLow && !DISTRICT_ALIAS_EXACT_MAP.has(aLow)) {
      DISTRICT_ALIAS_EXACT_MAP.set(aLow, aliases);
    }
    if (aNorm && !DISTRICT_ALIAS_EXACT_MAP.has(aNorm)) {
      DISTRICT_ALIAS_EXACT_MAP.set(aNorm, aliases);
    }
  }
  DISTRICT_ALIAS_KEYS_LOWER.push([keyNorm || keyLow, aliases]);
}

const DISTRICT_ALIAS_LOOKUP_CACHE = new Map<string, string[]>();

export function getDistrictAliases(district: string): string[] {
  const clean = district.trim().toLowerCase();
  if (!clean) return [''];

  const exact = DISTRICT_ALIAS_EXACT_MAP.get(clean);
  if (exact) return exact;

  const hyphenNorm = normalizeDistrictToken(clean);
  if (hyphenNorm !== clean) {
    const exactNorm = DISTRICT_ALIAS_EXACT_MAP.get(hyphenNorm);
    if (exactNorm) return exactNorm;
  }

  const cached = DISTRICT_ALIAS_LOOKUP_CACHE.get(clean);
  if (cached) return cached;

  let resolved: string[] | null = null;
  for (let i = 0; i < DISTRICT_ALIAS_KEYS_LOWER.length; i++) {
    const [keyLow, aliases] = DISTRICT_ALIAS_KEYS_LOWER[i];
    if (
      clean.includes(keyLow) ||
      keyLow.includes(clean) ||
      (hyphenNorm !== clean && (hyphenNorm.includes(keyLow) || keyLow.includes(hyphenNorm)))
    ) {
      resolved = aliases;
      break;
    }
  }

  const finalAliases = resolved || [hyphenNorm || clean];
  if (DISTRICT_ALIAS_LOOKUP_CACHE.size < 2000) {
    DISTRICT_ALIAS_LOOKUP_CACHE.set(clean, finalAliases);
  }
  return finalAliases;
}

/**
 * Returns up to 10 deduplicated Firestore query values for a district,
 * including canonical name, Telugu aliases, lowercase English, and Title-Case English
 * (because Firestore `where('district', 'in', ...)` is strictly case-sensitive).
 */
export function getDistrictFirestoreValues(district: string): string[] {
  const trimmed = district.trim();
  if (!trimmed) return [];

  const aliases = getDistrictAliases(trimmed);
  const out = new Set<string>([trimmed]);

  for (const a of aliases) {
    const clean = a.trim();
    if (!clean) continue;
    out.add(clean);
    if (/^[a-z0-9\s.-]+$/i.test(clean)) {
      const titled = clean.replace(/\b([a-z])/g, (ch) => ch.toUpperCase());
      out.add(titled);
      if (clean.length <= 4) {
        out.add(clean.toUpperCase());
      }
    }
    if (out.size >= 10) break;
  }

  return Array.from(out).slice(0, 10);
}

function getDistrictAliasesLower(targetDistrict: string): string[] {
  const aliases = getDistrictAliases(targetDistrict);
  let lower = DISTRICT_ALIAS_LOWER_BY_LIST.get(aliases);
  if (!lower) {
    lower = aliases.map((a) => normalizeDistrictToken(a)).filter((a) => a.length >= 3);
    DISTRICT_ALIAS_LOWER_BY_LIST.set(aliases, lower);
  }
  return lower;
}

export function isDistrictMatch(postText: string | undefined | null, targetDistrict: string): boolean {
  if (!postText || !targetDistrict) return false;
  const pLower = postText.toLowerCase().trim();
  const tLower = targetDistrict.toLowerCase().trim();
  const pNorm = normalizeDistrictToken(pLower);
  const tNorm = normalizeDistrictToken(tLower);

  if (
    pLower === tLower ||
    pLower.includes(tLower) ||
    tLower.includes(pLower) ||
    (pNorm.length > 0 && tNorm.length > 0 && (pNorm === tNorm || pNorm.includes(tNorm) || tNorm.includes(pNorm)))
  ) {
    return true;
  }

  const aliasesLower = getDistrictAliasesLower(targetDistrict);
  for (let i = 0; i < aliasesLower.length; i++) {
    const aLow = aliasesLower[i];
    if (pLower === aLow || pLower.includes(aLow) || pNorm === aLow || pNorm.includes(aLow)) return true;
  }
  return false;
}

function joinLocalizedField(field: any): string {
  if (!field) return '';
  if (typeof field === 'string') return field;
  return [
    field.telugu, field.english, field.local,
    field.hi, field.pa, field.gu,
    field.ta, field.kn, field.ml, field.mr, field.bn, field.or, field.as, field.ur,
  ].filter(Boolean).join(' ');
}

const GENERIC_POST_DISTRICT_LABELS = new Set([
  '', 'general', 'state', 'national', 'local', 'ap', 'ts', 'andhra pradesh', 'telangana',
  'ఆంధ్రప్రదేశ్', 'తెలంగాణ', 'జనరల్', 'రాష్ట్రం',
]);

export function isPostFromDistrict(post: NewsPost, targetDistrict: string): boolean {
  if (!post || !targetDistrict) return false;

  if (isDistrictMatch(post.district, targetDistrict)) return true;
  if (post.categories?.some((c) => isDistrictMatch(c, targetDistrict))) return true;
  if (isDistrictMatch(post.category, targetDistrict)) return true;
  if (isDistrictMatch(post.location, targetDistrict)) return true;

  const anyPost = post as any;
  if (isDistrictMatch(anyPost.reporterDistrict, targetDistrict)) return true;

  const postDistClean = String(post.district || '').trim().toLowerCase();
  const hasExplicitDifferentDistrict =
    postDistClean.length > 0 &&
    !GENERIC_POST_DISTRICT_LABELS.has(postDistClean) &&
    !isDistrictMatch(post.district, targetDistrict);

  if (!hasExplicitDifferentDistrict) {
    if (isDistrictMatch(post.mandal, targetDistrict)) return true;
    if (isDistrictMatch(anyPost.assignedMandal, targetDistrict)) return true;
    if (isDistrictMatch(anyPost.constituency, targetDistrict)) return true;
    if (Array.isArray(post.tags) && post.tags.some((t) => isDistrictMatch(String(t), targetDistrict))) return true;

    const headline = normalizeDistrictToken(joinLocalizedField(post.headline));
    const aliasesLower = getDistrictAliasesLower(targetDistrict);
    for (let i = 0; i < aliasesLower.length; i++) {
      if (headline.includes(aliasesLower[i])) return true;
    }
  }
  return false;
}

const UNIVERSAL_COMMON_CATEGORY_KEYWORDS = [
  'national', 'జాతీయం', 'దేశ', 'राष्ट्रीय', 'ਦੇਸ਼', 'રાષ્ટ્રીય', 'தேசியம்', 'ರಾಷ್ಟ್ರೀಯ', 'ദേശീയം', 'জাতীয়', 'ଜାତୀୟ', 'ৰাষ্ট্ৰীয়', 'قومی',
  'international', 'అంతర్జాతీయం', 'world', 'విదేశ', 'विदेश', 'ਵਿਦੇਸ਼', 'આંતરરાષ્ટ્રીય', 'உலகம்', 'ಅಂತಾರಾಷ್ಟ್ರೀಯ', 'അന്തർദേശീയം', 'आंतरराष्ट्रीय', 'আন্তর্জাতিক', 'ଆନ୍ତର୍ଜାତୀୟ', 'আন্তৰ্জাতিক', 'بین الاقوامی',
  'cinema', 'సినిమా', 'వినోదం', 'movie', 'entertainment', 'मनोरंजन', 'ਮਨੋਰੰਜਨ', 'મનોરંજન', 'சினிமா', 'ಸಿನಿಮಾ', 'സിനിമ', 'বিনোদন', 'ମନୋରଞ୍ଜନ', 'মনোৰঞ্জন', 'تفریح',
  'sports', 'క్రీడలు', 'స్పోర్ట్స్', 'cricket', 'खेल', 'ਖੇਡਾਂ', 'રમતગમત', 'விளையாட்டு', 'ಕ್ರೀಡೆ', 'കായികം', 'क्रीडा', 'খেলা', 'କ୍ରୀଡ଼ା', 'খেল', 'کھیل',
  'technology', 'టెక్నాలజీ', 'tech', 'तकनीक', 'ਤਕਨਾਲੋਜੀ', 'ટેકનોલોજી', 'தொழில்நுட்பம்', 'ತಂತ್ರಜ್ಞಾನ', 'ടെക്നോളജി', 'तंत्रज्ञान', 'প্রযুক্তি', 'ଟେକ୍ନୋଲୋଜି', 'প্ৰযুক্তি', 'ٹیکنالوجی',
  'devotional', 'భక్తి', 'ఆధ్యాత్మికం', 'धर्म', 'ਧਰਮ', 'ભક્તિ', 'ஆன்மீகம்', 'ಭಕ್ತಿ', 'ഭക്തി', 'भक्ती', 'ধর্ম', 'ଭକ୍ତି', 'مذہب',
  'lifestyle', 'జీవనశైలి', 'లైఫ్ స్టైల్', 'लाइफस्टाइल', 'ਜੀਵਨਸ਼ੈਲੀ', 'લાઇફસ્ટાઇલ', 'வாழ்க்கைமுறை', 'ಜೀವನಶೈಲಿ', 'ലൈഫ്സ്റ്റൈൽ', 'जीवनशैली', 'লাইফস্টাইল', 'ଜୀବନଶୈଳୀ', 'জীৱনশৈলী', 'طرز زندگی',
];

const UNIVERSAL_COMMON_CATEGORY_KEYWORDS_LOWER = UNIVERSAL_COMMON_CATEGORY_KEYWORDS.map((kw) => kw.toLowerCase());

const STATE_IDENTIFIERS_LOWER_ENTRIES: Array<[StateCode, string[]]> = ALL_STATE_CODES.map((code) => [
  code,
  EDITIONS[code].stateIdentifiers.map((id) => id.toLowerCase()),
]);

const STATE_IDENTIFIERS_LOWER_MAP: Record<StateCode, string[]> = STATE_IDENTIFIERS_LOWER_ENTRIES.reduce(
  (acc, [code, ids]) => {
    acc[code] = ids;
    return acc;
  },
  {} as Record<StateCode, string[]>
);

const POST_STATE_CACHE = new WeakMap<NewsPost, StateCode | null>();

function isExplicitCommonCategoryPost(post: NewsPost): boolean {
  const catText = `${post.category || ''} ${(post.categories || []).join(' ')}`.toLowerCase();
  if (!catText.trim()) return false;
  for (let i = 0; i < UNIVERSAL_COMMON_CATEGORY_KEYWORDS_LOWER.length; i++) {
    if (catText.includes(UNIVERSAL_COMMON_CATEGORY_KEYWORDS_LOWER[i])) return true;
  }
  return false;
}

function findSoleMatchingState(textLower: string): StateCode | null {
  let matched: StateCode | null = null;
  for (let i = 0; i < STATE_IDENTIFIERS_LOWER_ENTRIES.length; i++) {
    const [code, ids] = STATE_IDENTIFIERS_LOWER_ENTRIES[i];
    for (let j = 0; j < ids.length; j++) {
      if (textLower.includes(ids[j])) {
        if (matched && matched !== code) return null;
        matched = code;
        break;
      }
    }
  }
  return matched;
}

function computePostStateCode(post: NewsPost): StateCode | null {
  const anyPost = post as any;
  if (
    anyPost.isNationalBroadcast === true ||
    String(post.stateCode || '').trim().toUpperCase() === 'NATIONAL'
  ) {
    return null;
  }

  // 1. Explicit stateCode or state field
  const explicit = resolveStateCode(post.stateCode) || resolveStateCode(post.state);
  if (explicit) return explicit;

  // 1b. Special story document ID prefix fallback (e.g., analysis_ts_20261224_1pm)
  if (typeof post.id === 'string') {
    const idMatch = /^analysis_([a-z]{2})_/i.exec(post.id.trim());
    if (idMatch) {
      const fromId = resolveStateCode(idMatch[1].toUpperCase());
      if (fromId) return fromId;
    }
  }

  // 2. Specific district field
  if (post.district) {
    const fromDistrict = resolveStateCode(post.district);
    if (fromDistrict) return fromDistrict;
  }

  // 3. Categories / category / location / mandal / tags
  const tagCandidates: string[] = [];
  if (post.categories?.length) tagCandidates.push(...post.categories);
  if (Array.isArray(anyPost.tags) && anyPost.tags.length) tagCandidates.push(...anyPost.tags);
  if (Array.isArray(anyPost.keywords) && anyPost.keywords.length) tagCandidates.push(...anyPost.keywords);
  if (Array.isArray(anyPost.entities?.locations) && anyPost.entities.locations.length) tagCandidates.push(...anyPost.entities.locations);
  if (Array.isArray(anyPost.entities?.people) && anyPost.entities.people.length) tagCandidates.push(...anyPost.entities.people);
  if (post.category) tagCandidates.push(post.category);
  if (post.location) tagCandidates.push(post.location);
  if (post.mandal) tagCandidates.push(post.mandal);

  for (let i = 0; i < tagCandidates.length; i++) {
    const resolved = resolveStateCode(tagCandidates[i]);
    if (resolved) return resolved;
  }

  // 4. Headline & tags state-identifier check (before body text)
  const isCommonCategory = isExplicitCommonCategoryPost(post);
  if (!isCommonCategory) {
    const headlineParts: string[] = [joinLocalizedField(post.headline)];
    if (post.location) headlineParts.push(post.location);
    if (post.mandal) headlineParts.push(post.mandal);
    if (Array.isArray(anyPost.tags) && anyPost.tags.length) headlineParts.push(...anyPost.tags);
    if (Array.isArray(anyPost.entities?.locations) && anyPost.entities.locations.length) headlineParts.push(...anyPost.entities.locations);
    if (Array.isArray(anyPost.entities?.people) && anyPost.entities.people.length) headlineParts.push(...anyPost.entities.people);

    const headlineAndTags = headlineParts.join(' ').toLowerCase();
    const soleHeadlineState = findSoleMatchingState(headlineAndTags);
    if (soleHeadlineState) return soleHeadlineState;

    // 5. Content snippet check for state/political/general posts lacking explicit state/district
    const bodyText = joinLocalizedField(post.content).slice(0, 600).toLowerCase();
    if (bodyText.trim()) {
      const soleBodyState = findSoleMatchingState(bodyText);
      if (soleBodyState) return soleBodyState;
    }
  }

  return null;
}

/**
 * Resolves the state a post belongs to across all 36 Indian states & UTs (returns null for truly national/universal posts).
 */
export function detectPostStateCode(post: NewsPost): StateCode | null {
  if (!post) return null;
  if (POST_STATE_CACHE.has(post)) {
    return POST_STATE_CACHE.get(post) ?? null;
  }
  const result = computePostStateCode(post);
  POST_STATE_CACHE.set(post, result);
  return result;
}

export function isPostAllowedForState(post: NewsPost, targetState: StateCode): boolean {
  const postState = detectPostStateCode(post);
  return !postState || postState === targetState;
}

export function isPostFromState(post: NewsPost, targetState: StateCode): boolean {
  const detected = detectPostStateCode(post);
  if (detected === targetState) return true;
  if (detected && detected !== targetState) return false;
  const text = `${post.state || ''} ${post.stateCode || ''} ${post.district || ''} ${post.location || ''} ${joinLocalizedField(post.headline)}`.toLowerCase();
  const ids = STATE_IDENTIFIERS_LOWER_MAP[targetState] || [];
  for (let i = 0; i < ids.length; i++) {
    if (text.includes(ids[i])) return true;
  }
  return false;
}

export function isPostFromAp(post: NewsPost): boolean {
  return isPostFromState(post, 'AP');
}

export function isPostFromTs(post: NewsPost): boolean {
  return isPostFromState(post, 'TS');
}

/**
 * Single unified predicate for identifying Special Stories / Deep Analysis posts across all states.
 */
export function isSpecialStoryPost(post: NewsPost | null | undefined): boolean {
  if (!post) return false;
  return (
    post.isSpecialStory === true ||
    post.webOnly === true ||
    post.articleFormat === 'deep_analysis' ||
    (typeof post.id === 'string' && post.id.startsWith('analysis_')) ||
    post.category === 'స్పెషల్ స్టోరీస్' ||
    post.category === 'Deep Analysis' ||
    Boolean(post.categories?.includes('స్పెషల్ స్టోరీస్')) ||
    Boolean(post.categories?.includes('Deep Analysis'))
  );
}

/**
 * Check whether a category key/slug refers to the Special Stories section.
 */
export function isSpecialStoriesCategoryKey(selectedKey: string | null | undefined): boolean {
  if (!selectedKey) return false;
  const keyLower = selectedKey.toLowerCase().trim();
  return (
    keyLower === 'స్పెషల్ స్టోరీస్' ||
    keyLower === 'special' ||
    keyLower === 'special-stories' ||
    keyLower === 'special_stories' ||
    keyLower === 'deep-analysis' ||
    keyLower === 'deep_analysis'
  );
}

/**
 * Filter posts by Selected Category or District with multi-keyword matching
 */
export function filterPostsByCategory(posts: NewsPost[], selectedKey: string): NewsPost[] {
  if (!selectedKey || selectedKey === 'all') return posts;

  const keyLower = selectedKey.toLowerCase().trim();

  // 1. Special Stories (unified across all states & route aliases)
  if (isSpecialStoriesCategoryKey(keyLower)) {
    return posts.filter(isSpecialStoryPost);
  }

  // 2. Any of the 9 States (AP, TS, UP, PB, UK, GA, MN, HP, GJ)
  const resolvedState = resolveStateCode(selectedKey);
  if (
    resolvedState &&
    (EDITIONS[resolvedState].code.toLowerCase() === keyLower ||
      EDITIONS[resolvedState].name.toLowerCase() === keyLower ||
      EDITIONS[resolvedState].nativeName.toLowerCase() === keyLower ||
      EDITIONS[resolvedState].stateAliases.includes(keyLower))
  ) {
    return posts.filter((p) => isPostFromState(p, resolvedState));
  }

  // 3. Specific District (all 9 states)
  const isDistrict = ALL_DISTRICTS.find((d) => isDistrictMatch(d, selectedKey));
  if (isDistrict) {
    return posts.filter((p) => isPostFromDistrict(p, isDistrict));
  }

  // 5. All District News (All 36 States / 13 Languages)
  if (keyLower === 'జిల్లా వార్తలు' || keyLower === 'districts_menu' || keyLower === 'district-news') {
    const localCatHints = [
      'జిల్లా', 'local', 'స్థానిక', 'जिला', 'ज़िला', 'स्थानीय',
      'ਜ਼ਿਲ੍ਹਾ', 'જિલ્લા', 'மாவட்ட', 'ಜಿಲ್ಲಾ', 'ജില്ലാ',
      'जिल्हा', 'জেলার', 'ଜିଲ୍ଲା', 'জিলা', 'ضلعی',
    ];
    return posts.filter(
      (p) =>
        (Boolean(p.district) && p.district !== 'General' && p.district !== 'State') ||
        Boolean(p.mandal) ||
        Boolean(detectPostStateCode(p)) ||
        (p.category && localCatHints.some((kw) => p.category!.toLowerCase().includes(kw)))
    );
  }

  // 5. Standard Category Multi-Keyword Matching (All 13 Pan-India Languages)
  const categoryKeywords: Record<string, string[]> = {
    'రాజకీయం': ['రాజకీయం', 'రాజకీయాలు', 'రాజకీయ', 'politics', 'political', 'election', 'ఎన్నికలు', 'ప్రభుత్వం', 'మంత్రి', 'राजनीति', 'चुनाव', 'सरकार', 'ਰਾਜਨੀਤੀ', 'ચૂંટણી', 'રાજકારણ', 'அரசியல்', 'ರಾಜಕೀಯ', 'രാഷ്ട്രീയം', 'राजकारण', 'রাজনীতি', 'ରାଜନୀତି', 'ৰাজনীতি', 'سیاست'],
    'రాజకీయాలు': ['రాజకీయం', 'రాజకీయాలు', 'రాజకీయ', 'politics', 'political', 'election', 'ఎన్నికలు', 'ప్రభుత్వం', 'మంత్రి', 'राजनीति', 'चुनाव', 'सरकार', 'ਰਾਜਨੀਤੀ', 'ચૂંટણી', 'રાજકારણ', 'அரசியல்', 'ರಾಜಕೀಯ', 'രാഷ്ട്രീയം', 'राजकारण', 'রাজনীতি', 'ରାଜନୀତି', 'ৰাজনীতি', 'سیاست'],
    'సినిమా': ['సినిమా', 'వినోదం', 'cinema', 'movie', 'entertainment', 'films', 'hero', 'trailer', 'ott', 'मनोरंजन', 'सिनेमा', 'ਮਨੋਰੰਜਨ', 'મનોરંજન', 'சினிமா', 'ಸಿನಿಮಾ', 'സിനിമ', 'বিনোদন', 'ମନୋରଞ୍ଜନ', 'মনোৰঞ্জন', 'تفریح'],
    'వినోదం': ['సినిమా', 'వినోదం', 'cinema', 'movie', 'entertainment', 'films', 'hero', 'trailer', 'ott', 'मनोरंजन', 'सिनेमा', 'ਮਨੋਰੰਜਨ', 'મનોરંજન', 'சினிமா', 'ಸಿನಿಮಾ', 'സിനിമ', 'বিনোদন', 'ମନୋରଞ୍ଜନ', 'মনোৰঞ্জন', 'تفریح'],
    'క్రీడలు': ['క్రీడలు', 'స్పోర్ట్స్', 'sports', 'cricket', 'ipl', 'football', 'खेल', 'क्रिकेट', 'ਖੇਡਾਂ', 'રમતગમત', 'விளையாட்டு', 'ಕ್ರೀಡೆ', 'കായികം', 'क्रीडा', 'খেলা', 'କ୍ରୀଡ଼ା', 'খেল', 'کھیل'],
    'స్పోర్ట్స్': ['క్రీడలు', 'స్పోర్ట్స్', 'sports', 'cricket', 'ipl', 'football', 'खेल', 'क्रिकेट', 'ਖੇਡਾਂ', 'રમતગમત', 'விளையாட்டு', 'ಕ್ರೀಡೆ', 'കായികം', 'क्रीडा', 'খেলা', 'କ୍ରୀଡ଼ା', 'খেল', 'کھیل'],
    'క్రైమ్': ['క్రైమ్', 'crime', 'accident', 'పోలీస్', 'police', 'अपराध', 'पुलिस', 'हादसा', 'ਅਪਰਾਧ', 'ક્રાઇમ', 'குற்றம்', 'ಅಪರಾಧ', 'ക്രൈം', 'गुन्हेगारी', 'অপরাধ', 'ଅପରାଧ', 'অপৰাধ', 'جرم'],
    'వ్యాపారం': ['వ్యాపారం', 'బిజినెస్', 'business', 'economy', 'stock', 'gold', 'व्यापार', 'कारोबार', 'ਵਪਾਰ', 'વેપાર', 'வணிகம்', 'ವ್ಯಾಪಾರ', 'ബിസിനസ്', 'ব্যবসা', 'ବ୍ୟବସାୟ', 'ব্যৱসায়', 'کاروبار'],
    'బిజినెస్': ['వ్యాపారం', 'బిజినెస్', 'business', 'economy', 'stock', 'gold', 'व्यापार', 'कारोबार', 'ਵਪਾਰ', 'વેપાર', 'வணிகம்', 'ವ್ಯಾಪಾರ', 'ബിസിനസ്', 'ব্যবসা', 'ବ୍ୟବସାୟ', 'ব্যৱসায়', 'کاروبار'],
    'టెక్నాలజీ': ['టెక్నాలజీ', 'technology', 'tech', 'टेक्नोलॉजी', 'तकनीक', 'ਟੈਕਨਾਲੋਜੀ', 'ટેકનોલોજી', 'தொழில்நுட்பம்', 'ತಂತ್ರಜ್ಞಾನ', 'ടെക്നോളജി', 'तंत्रज्ञान', 'প্রযুক্তি', 'ଟେକ୍ନୋଲୋଜି', 'প্ৰযুক্তি', 'ٹیکنالوجی'],
    'విద్య/ఉద్యోగాలు': ['విద్య', 'ఉద్యోగాలు', 'education', 'jobs', 'exam', 'शिक्षा', 'भर्ती', 'परीक्षा', 'ਸਿੱਖਿਆ', 'શિક્ષણ', 'கல்வி', 'ಶಿಕ್ಷಣ', 'വിദ്യാഭ്യാസം', 'शिक्षण', 'শিক্ষা', 'ଶିକ୍ଷା', 'تعلیم'],
    'విద్య': ['విద్య', 'ఉద్యోగాలు', 'education', 'jobs', 'exam', 'शिक्षा', 'भर्ती', 'परीक्षा', 'ਸਿੱਖਿਆ', 'શિક્ષણ', 'கல்வி', 'ಶಿಕ್ಷಣ', 'വിദ്യാഭ്യാസം', 'शिक्षण', 'শিক্ষা', 'ଶିକ୍ଷା', 'تعلیم'],
    'భక్తి': ['భక్తి', 'spiritual', 'devotion', 'ఆధ్యాత్మికం', 'भक्ति', 'धर्म', 'मंदिर', 'ਧਰਮ', 'ભક્તિ', 'ஆன்மீகம்', 'ಭಕ್ತಿ', 'ഭക്തി', 'भक्ती', 'ধর্ম', 'ଭକ୍ତି', 'مذہب'],
    'వ్యవసాయం': ['వ్యవసాయం', 'agriculture', 'రైతు', 'कृषि', 'किसान', 'ਖੇਤੀਬਾੜੀ', 'કૃષિ', 'விவசாயம்', 'ಕೃಷಿ', 'കൃഷി', 'शेती', 'কৃষি', 'କୃଷି', 'زراعت'],
    'ఆరోగ్యం': ['ఆరోగ్యం', 'health', 'వైద్యం', 'स्वास्थ्य', 'सेहत', 'ਸਿਹਤ', 'આરોગ્ય', 'ஆரோக்கியம்', 'ಆರೋಗ್ಯ', 'ആരോഗ്യം', 'आरोग्य', 'স্বাস্থ্য', 'ସ୍ୱାସ୍ଥ୍ୟ', 'صحت'],
    'జాతీయం': ['జాతీయం', 'national', 'భారత్', 'राष्ट्रीय', 'भारत', 'देश', 'ਰਾਸ਼ਟਰੀ', 'રાષ્ટ્રીય', 'தேசியம்', 'ರಾಷ್ಟ್ರೀಯ', 'ദേശീയം', 'জাতীয়', 'ଜାତୀୟ', 'ৰাষ্ট্ৰীয়', 'قومی'],
    'అంతర్జాతీయం': ['అంతర్జాతీయం', 'international', 'world', 'अंतर्राष्ट्रीय', 'विश्व', 'ਅੰਤਰਰਾਸ਼ਟਰੀ', 'આંતરરાષ્ટ્રીય', 'உலகம்', 'ಅಂತಾರಾಷ್ಟ್ರೀಯ', 'അന്തർദേശീയം', 'आंतरराष्ट्रीय', 'আন্তর্জাতিক', 'ଆନ୍ତର୍ଜାତୀୟ', 'আন্তৰ্জাতিক', 'بین الاقوامی'],
    'జిల్లా వార్తలు': ['జిల్లా వార్త', 'జిల్లా', 'local', 'స్థానిక', 'जिला', 'स्थानीय', 'ज़िला', 'જિલ્લા', 'மாவட்டம்', 'ಜಿಲ್ಲೆ', 'ജില്ല', 'जिल्हा', 'জেলা', 'ଜିଲ୍ଲା', 'জিলা', 'ضلع'],
    'జిల్లా వార్త': ['జిల్లా వార్త', 'జిల్లా', 'local', 'స్థానిక', 'जिला', 'स्थानीय', 'ज़िला', 'જિલ્લા', 'மாவட்டம்', 'ಜಿಲ್ಲೆ', 'ജില്ല', 'जिल्हा', 'জেলা', 'ଜିଲ୍ଲା', 'জিলা', 'ضلع'],
  };

  const matchedKeywords = categoryKeywords[selectedKey] || [keyLower];

  return posts.filter((p) => {
    const pCat = (p.category || '').toLowerCase();
    const pCats = (p.categories || []).map((c) => c.toLowerCase());
    const hLine = joinLocalizedField(p.headline).toLowerCase();
    const cLine = `${joinLocalizedField(p.content)} ${joinLocalizedField(p.fullStory)}`.toLowerCase();
    const pTags = (Array.isArray(p.tags) ? p.tags : []).map((t) => String(t).replace(/^#/, '').toLowerCase());
    const pKeywords = (Array.isArray(p.keywords) ? p.keywords : []).map((k) => String(k).replace(/^#/, '').toLowerCase());
    const pPeople = (Array.isArray(p.entities?.people) ? p.entities.people : []).map((peep) => String(peep).toLowerCase());
    const pLocs = (Array.isArray(p.entities?.locations) ? p.entities.locations : []).map((loc) => String(loc).toLowerCase());
    const pOrgs = (Array.isArray(p.entities?.organizations) ? p.entities.organizations : []).map((org) => String(org).toLowerCase());
    const dist = (p.district || '').toLowerCase();
    const loc = (p.location || '').toLowerCase();
    const mandal = (p.mandal || '').toLowerCase();

    return matchedKeywords.some((kw) => {
      const lower = kw.toLowerCase().trim();
      return (
        pCat.includes(lower) ||
        pCats.some((c) => c.includes(lower)) ||
        hLine.includes(lower) ||
        cLine.includes(lower) ||
        pTags.some((t) => t.includes(lower) || lower.includes(t)) ||
        pKeywords.some((k) => k.includes(lower) || lower.includes(k)) ||
        pPeople.some((peep) => peep.includes(lower) || lower.includes(peep)) ||
        pLocs.some((l) => l.includes(lower) || lower.includes(l)) ||
        pOrgs.some((o) => o.includes(lower) || lower.includes(o)) ||
        dist.includes(lower) ||
        loc.includes(lower) ||
        mandal.includes(lower)
      );
    });
  });
}
