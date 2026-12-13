/**
 * Alfa News Pan-India VPS Scraper Edition Configuration (36 States & UTs × 13 Languages × 13 Collections)
 * Strict State-Bound Languages — zero cross-state mixing:
 *  - AP, TS                                      -> te, en       -> collection 'news' (100% untouched legacy)
 *  - UP, UK, HP, RJ, MP, CG, HR, BR, JH, DL, CH  -> hi, en       -> 'news_hi'
 *  - PB                                          -> pa, hi, en   -> 'news_pa'
 *  - GJ, DN                                      -> gu, hi, en   -> 'news_gu'
 *  - TN, PY                                      -> ta, en       -> 'news_ta'
 *  - KA                                          -> kn, en       -> 'news_kn'
 *  - KL, LD                                      -> ml, en       -> 'news_ml'
 *  - MH                                          -> mr, hi, en   -> 'news_mr'
 *  - WB, TR                                      -> bn, en       -> 'news_bn'
 *  - OD                                          -> or, en       -> 'news_or'
 *  - AS                                          -> as, bn, en   -> 'news_as'
 *  - JK                                          -> ur, hi, en   -> 'news_ur' (RTL)
 *  - GA, MN, AR, ML, MZ, NL, SK, LA, AN          -> en, hi       -> 'news_en'
 */

const EDITIONS_CONFIG = {
  // South
  AP: { stateCode: 'AP', region: 'SOUTH', nameEn: 'Andhra Pradesh', nativeName: 'ఆంధ్రప్రదేశ్', primaryLanguage: 'te', supportedLanguages: ['te', 'en'], collection: 'news' },
  TS: { stateCode: 'TS', region: 'SOUTH', nameEn: 'Telangana', nativeName: 'తెలంగాణ', primaryLanguage: 'te', supportedLanguages: ['te', 'en'], collection: 'news' },
  TN: { stateCode: 'TN', region: 'SOUTH', nameEn: 'Tamil Nadu', nativeName: 'தமிழ்நாடு', primaryLanguage: 'ta', supportedLanguages: ['ta', 'en'], collection: 'news_ta' },
  KA: { stateCode: 'KA', region: 'SOUTH', nameEn: 'Karnataka', nativeName: 'ಕರ್ನಾಟಕ', primaryLanguage: 'kn', supportedLanguages: ['kn', 'en'], collection: 'news_kn' },
  KL: { stateCode: 'KL', region: 'SOUTH', nameEn: 'Kerala', nativeName: 'കേരളം', primaryLanguage: 'ml', supportedLanguages: ['ml', 'en'], collection: 'news_ml' },
  // West & Central
  MH: { stateCode: 'MH', region: 'WEST', nameEn: 'Maharashtra', nativeName: 'महाराष्ट्र', primaryLanguage: 'mr', supportedLanguages: ['mr', 'hi', 'en'], collection: 'news_mr' },
  GJ: { stateCode: 'GJ', region: 'WEST', nameEn: 'Gujarat', nativeName: 'ગુજરાત', primaryLanguage: 'gu', supportedLanguages: ['gu', 'en'], collection: 'news_gu' },
  GA: { stateCode: 'GA', region: 'WEST', nameEn: 'Goa', nativeName: 'Goa', primaryLanguage: 'en', supportedLanguages: ['en', 'mr', 'hi'], collection: 'news_en' },
  RJ: { stateCode: 'RJ', region: 'NORTH', nameEn: 'Rajasthan', nativeName: 'राजस्थान', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en'], collection: 'news_hi' },
  MP: { stateCode: 'MP', region: 'WEST', nameEn: 'Madhya Pradesh', nativeName: 'मध्य प्रदेश', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en'], collection: 'news_hi' },
  CG: { stateCode: 'CG', region: 'WEST', nameEn: 'Chhattisgarh', nativeName: 'छत्तीसगढ़', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en'], collection: 'news_hi' },
  // North
  UP: { stateCode: 'UP', region: 'NORTH', nameEn: 'Uttar Pradesh', nativeName: 'उत्तर प्रदेश', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en'], collection: 'news_hi' },
  UK: { stateCode: 'UK', region: 'NORTH', nameEn: 'Uttarakhand', nativeName: 'उत्तराखंड', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en'], collection: 'news_hi' },
  HP: { stateCode: 'HP', region: 'NORTH', nameEn: 'Himachal Pradesh', nativeName: 'हिमाचल प्रदेश', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en'], collection: 'news_hi' },
  PB: { stateCode: 'PB', region: 'NORTH', nameEn: 'Punjab', nativeName: 'ਪੰਜਾਬ', primaryLanguage: 'pa', supportedLanguages: ['pa', 'hi', 'en'], collection: 'news_pa' },
  HR: { stateCode: 'HR', region: 'NORTH', nameEn: 'Haryana', nativeName: 'हरियाणा', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en'], collection: 'news_hi' },
  // East
  BR: { stateCode: 'BR', region: 'EAST', nameEn: 'Bihar', nativeName: 'बिहार', primaryLanguage: 'hi', supportedLanguages: ['hi', 'ur', 'en'], collection: 'news_hi' },
  JH: { stateCode: 'JH', region: 'EAST', nameEn: 'Jharkhand', nativeName: 'झारखंड', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en'], collection: 'news_hi' },
  WB: { stateCode: 'WB', region: 'EAST', nameEn: 'West Bengal', nativeName: 'পশ্চিমবঙ্গ', primaryLanguage: 'bn', supportedLanguages: ['bn', 'hi', 'en'], collection: 'news_bn' },
  OD: { stateCode: 'OD', region: 'EAST', nameEn: 'Odisha', nativeName: 'ଓଡ଼ିଶା', primaryLanguage: 'or', supportedLanguages: ['or', 'en'], collection: 'news_or' },
  // North-East
  AS: { stateCode: 'AS', region: 'NORTHEAST', nameEn: 'Assam', nativeName: 'অসম', primaryLanguage: 'as', supportedLanguages: ['as', 'bn', 'en'], collection: 'news_as' },
  TR: { stateCode: 'TR', region: 'NORTHEAST', nameEn: 'Tripura', nativeName: 'ত্রিপুরা', primaryLanguage: 'bn', supportedLanguages: ['bn', 'en'], collection: 'news_bn' },
  MN: { stateCode: 'MN', region: 'NORTHEAST', nameEn: 'Manipur', nativeName: 'Manipur', primaryLanguage: 'en', supportedLanguages: ['en', 'hi'], collection: 'news_en' },
  AR: { stateCode: 'AR', region: 'NORTHEAST', nameEn: 'Arunachal Pradesh', nativeName: 'Arunachal Pradesh', primaryLanguage: 'en', supportedLanguages: ['en', 'hi'], collection: 'news_en' },
  ML: { stateCode: 'ML', region: 'NORTHEAST', nameEn: 'Meghalaya', nativeName: 'Meghalaya', primaryLanguage: 'en', supportedLanguages: ['en', 'hi'], collection: 'news_en' },
  MZ: { stateCode: 'MZ', region: 'NORTHEAST', nameEn: 'Mizoram', nativeName: 'Mizoram', primaryLanguage: 'en', supportedLanguages: ['en', 'hi'], collection: 'news_en' },
  NL: { stateCode: 'NL', region: 'NORTHEAST', nameEn: 'Nagaland', nativeName: 'Nagaland', primaryLanguage: 'en', supportedLanguages: ['en', 'hi'], collection: 'news_en' },
  SK: { stateCode: 'SK', region: 'NORTHEAST', nameEn: 'Sikkim', nativeName: 'Sikkim', primaryLanguage: 'en', supportedLanguages: ['en', 'hi'], collection: 'news_en' },
  // Union Territories (8)
  DL: { stateCode: 'DL', region: 'UT', nameEn: 'Delhi', nativeName: 'दिल्ली', primaryLanguage: 'hi', supportedLanguages: ['hi', 'en', 'ur', 'pa'], collection: 'news_hi' },
  JK: { stateCode: 'JK', region: 'UT', nameEn: 'Jammu and Kashmir', nativeName: 'جموں و کشمیر', primaryLanguage: 'ur', supportedLanguages: ['ur', 'hi', 'en'], collection: 'news_ur' },
  LA: { stateCode: 'LA', region: 'UT', nameEn: 'Ladakh', nativeName: 'Ladakh', primaryLanguage: 'en', supportedLanguages: ['en', 'hi', 'ur'], collection: 'news_en' },
  CH: { stateCode: 'CH', region: 'UT', nameEn: 'Chandigarh', nativeName: 'चंडीगढ़', primaryLanguage: 'hi', supportedLanguages: ['hi', 'pa', 'en'], collection: 'news_hi' },
  PY: { stateCode: 'PY', region: 'UT', nameEn: 'Puducherry', nativeName: 'புதுச்சேரி', primaryLanguage: 'ta', supportedLanguages: ['ta', 'en'], collection: 'news_ta' },
  DN: { stateCode: 'DN', region: 'UT', nameEn: 'Dadra & Nagar Haveli and Daman & Diu', nativeName: 'દાદરા અને નગર હવેલી', primaryLanguage: 'gu', supportedLanguages: ['gu', 'hi', 'en'], collection: 'news_gu' },
  AN: { stateCode: 'AN', region: 'UT', nameEn: 'Andaman and Nicobar Islands', nativeName: 'Andaman & Nicobar', primaryLanguage: 'en', supportedLanguages: ['en', 'hi', 'bn', 'ta'], collection: 'news_en' },
  LD: { stateCode: 'LD', region: 'UT', nameEn: 'Lakshadweep', nativeName: 'ലക്ഷദ്വീപ്', primaryLanguage: 'ml', supportedLanguages: ['ml', 'en'], collection: 'news_ml' },
};

const ALL_LANGUAGE_CODES = ['te', 'hi', 'pa', 'gu', 'en', 'ta', 'kn', 'ml', 'mr', 'bn', 'or', 'as', 'ur'];

const ALL_NEWS_COLLECTIONS = [
  'news', 'news_hi', 'news_pa', 'news_gu', 'news_en',
  'news_ta', 'news_kn', 'news_ml', 'news_mr', 'news_bn', 'news_or', 'news_as', 'news_ur',
];

const AMBIGUOUS_DISTRICTS = new Set([
  'hamirpur', 'bilaspur', 'balrampur', 'pratapgarh', 'bijapur', 'aurangabad', 'lakhimpur', 'raigarh',
]);

const REGION_GROUPS = {
  SOUTH: ['AP', 'TS', 'TN', 'KA', 'KL'],
  NORTH: ['UP', 'UK', 'HP', 'PB', 'HR', 'RJ'],
  WEST: ['MH', 'GJ', 'GA', 'MP', 'CG'],
  EAST: ['BR', 'JH', 'WB', 'OD'],
  NORTHEAST: ['AS', 'TR', 'MN', 'AR', 'ML', 'MZ', 'NL', 'SK'],
  UT: ['DL', 'JK', 'LA', 'CH', 'PY', 'DN', 'AN', 'LD'],
};

const STATE_ALIAS_TO_CODE = {
  ap: 'AP', 'andhra pradesh': 'AP', andhra: 'AP', 'ఆంధ్రప్రదేశ్': 'AP', 'ఆంధ్ర ప్రదేశ్': 'AP',
  ts: 'TS', tg: 'TS', telangana: 'TS', 'తెలంగాణ': 'TS',
  tn: 'TN', 'tamil nadu': 'TN', tamilnadu: 'TN', 'தமிழ்நாடு': 'TN',
  ka: 'KA', karnataka: 'KA', 'ಕರ್ನಾಟಕ': 'KA',
  kl: 'KL', kerala: 'KL', 'കേരളം': 'KL',
  mh: 'MH', maharashtra: 'MH', 'महाराष्ट्र': 'MH',
  gj: 'GJ', gujarat: 'GJ', 'ગુજરાત': 'GJ', 'गुजरात': 'GJ',
  ga: 'GA', goa: 'GA', 'गोवा': 'GA',
  rj: 'RJ', rajasthan: 'RJ', 'राजस्थान': 'RJ',
  mp: 'MP', 'madhya pradesh': 'MP', 'मध्य प्रदेश': 'MP',
  cg: 'CG', ct: 'CG', chhattisgarh: 'CG', 'छत्तीसगढ़': 'CG',
  up: 'UP', 'uttar pradesh': 'UP', 'उत्तर प्रदेश': 'UP',
  uk: 'UK', ut: 'UK', ua: 'UK', uttarakhand: 'UK', 'उत्तराखंड': 'UK', 'उत्तराखण्ड': 'UK',
  hp: 'HP', 'himachal pradesh': 'HP', himachal: 'HP', 'हिमाचल प्रदेश': 'HP',
  pb: 'PB', punjab: 'PB', 'ਪੰਜਾਬ': 'PB', 'पंजाब': 'PB',
  hr: 'HR', haryana: 'HR', 'हरियाणा': 'HR',
  br: 'BR', bihar: 'BR', 'बिहार': 'BR',
  jh: 'JH', jharkhand: 'JH', 'झारखंड': 'JH',
  wb: 'WB', 'west bengal': 'WB', bengal: 'WB', 'পশ্চিমবঙ্গ': 'WB',
  od: 'OD', or: 'OD', odisha: 'OD', orissa: 'OD', 'ଓଡ଼ିଶା': 'OD',
  as: 'AS', assam: 'AS', 'অসম': 'AS',
  tr: 'TR', tripura: 'TR', 'ত্রিপুরা': 'TR',
  mn: 'MN', manipur: 'MN', 'मणिपुर': 'MN',
  ar: 'AR', 'arunachal pradesh': 'AR', arunachal: 'AR',
  ml: 'ML', meghalaya: 'ML',
  mz: 'MZ', mizoram: 'MZ',
  nl: 'NL', nagaland: 'NL',
  sk: 'SK', sikkim: 'SK',
  dl: 'DL', delhi: 'DL', 'new delhi': 'DL', 'nct of delhi': 'DL', 'दिल्ली': 'DL',
  jk: 'JK', 'jammu and kashmir': 'JK', 'jammu & kashmir': 'JK', 'j&k': 'JK', 'جموں و کشمیر': 'JK',
  la: 'LA', ladakh: 'LA', 'लद्दाख': 'LA',
  ch: 'CH', chandigarh: 'CH', 'चंडीगढ़': 'CH',
  py: 'PY', puducherry: 'PY', pondicherry: 'PY', 'புதுச்சேரி': 'PY',
  dn: 'DN', dd: 'DN', dnhdd: 'DN', 'daman and diu': 'DN', 'dadra and nagar haveli': 'DN',
  an: 'AN', 'andaman and nicobar': 'AN', 'andaman & nicobar': 'AN',
  ld: 'LD', lakshadweep: 'LD', 'ലക്ഷദ്വീപ്': 'LD',
};

const LANGUAGE_META = {
  te: { code: 'te', nameEn: 'Telugu', scriptName: 'Telugu script (U+0C00-U+0C7F)', scriptRegex: /[\u0C00-\u0C7F]/g, minScriptChars: 6, exampleHeadlines: '"విజయవాడ హైవేపై లారీ ఢీకొని ముగ్గురు మృతి"' },
  hi: { code: 'hi', nameEn: 'Hindi', scriptName: 'Devanagari script (U+0900-U+097F)', scriptRegex: /[\u0900-\u097F]/g, minScriptChars: 6, exampleHeadlines: '"लखनऊ एक्सप्रेसवे पर सड़क हादसे में तीन लोगों की मौत"' },
  pa: { code: 'pa', nameEn: 'Punjabi', scriptName: 'Gurmukhi script (U+0A00-U+0A7F)', scriptRegex: /[\u0A00-\u0A7F]/g, minScriptChars: 6, exampleHeadlines: '"ਲੁਧਿਆਣਾ ਹਾਈਵੇ ਤੇ ਭਿਆਨਕ ਹਾਦਸੇ ਵਿੱਚ ਤਿੰਨ ਮੌਤਾਂ"' },
  gu: { code: 'gu', nameEn: 'Gujarati', scriptName: 'Gujarati script (U+0A80-U+0AFF)', scriptRegex: /[\u0A80-\u0AFF]/g, minScriptChars: 6, exampleHeadlines: '"અમદાવાદ હાઇવે પર અકસ્માતમાં ત્રણના મોત"' },
  en: { code: 'en', nameEn: 'English', scriptName: 'standard clear English', scriptRegex: /[A-Za-z]/g, minScriptChars: 12, exampleHeadlines: '"Three killed in highway collision near Panaji"' },
  ta: { code: 'ta', nameEn: 'Tamil', scriptName: 'Tamil script (U+0B80-U+0BFF)', scriptRegex: /[\u0B80-\u0BFF]/g, minScriptChars: 6, exampleHeadlines: '"சென்னை மெட்ரோ புதிய வழித்தடப் பணிகள் தீவிரம்"' },
  kn: { code: 'kn', nameEn: 'Kannada', scriptName: 'Kannada script (U+0C80-U+0CFF)', scriptRegex: /[\u0C80-\u0CFF]/g, minScriptChars: 6, exampleHeadlines: '"ಬೆಂಗಳೂರು ಮೆಟ್ರೋ ಹೊಸ ಮಾರ್ಗಕ್ಕೆ ಚಾಲನೆ"' },
  ml: { code: 'ml', nameEn: 'Malayalam', scriptName: 'Malayalam script (U+0D00-U+0D7F)', scriptRegex: /[\u0D00-\u0D7F]/g, minScriptChars: 6, exampleHeadlines: '"കൊച്ചി മെട്രോ രണ്ടാം ഘട്ട നിർമ്മാണം വേഗത്തിൽ"' },
  mr: { code: 'mr', nameEn: 'Marathi', scriptName: 'Devanagari script (U+0900-U+097F)', scriptRegex: /[\u0900-\u097F]/g, minScriptChars: 6, exampleHeadlines: '"मुंबई-पुणे द्रुतगती मार्गावर वाहतूक कोंडी"' },
  bn: { code: 'bn', nameEn: 'Bengali', scriptName: 'Bengali script (U+0980-U+09FF)', scriptRegex: /[\u0980-\u09FF]/g, minScriptChars: 6, exampleHeadlines: '"কলকাতা মেট্রোর নতুন রুটে পরিষেবা শুরু"' },
  or: { code: 'or', nameEn: 'Odia', scriptName: 'Odia script (U+0B00-U+0B7F)', scriptRegex: /[\u0B00-\u0B7F]/g, minScriptChars: 6, exampleHeadlines: '"ଭୁବନେଶ୍ୱରରେ ନୂତନ ପାନୀୟ ଜଳ ପ୍ରକଳ୍ପ ଉଦଘାଟିତ"' },
  as: { code: 'as', nameEn: 'Assamese', scriptName: 'Assamese-Bengali script (U+0980-U+09FF)', scriptRegex: /[\u0980-\u09FF]/g, minScriptChars: 6, exampleHeadlines: '"গুৱাহাটীত নতুন উৰণীয়া সেতুৰ নিৰ্মাণ আৰম্ভ"' },
  ur: { code: 'ur', nameEn: 'Urdu', scriptName: 'Urdu/Arabic script (U+0600-U+06FF)', scriptRegex: /[\u0600-\u06FF]/g, minScriptChars: 6, exampleHeadlines: '"سری نگر میں نئے ترقیاتی منصوبے کا افتتاح"' },
};

const CONTAMINATION_RANGES = {
  te: /[\u0C00-\u0C7F]{3,}/,
  ta: /[\u0B80-\u0BFF]{3,}/,
  kn: /[\u0C80-\u0CFF]{3,}/,
  ml: /[\u0D00-\u0D7F]{3,}/,
  gu: /[\u0A80-\u0AFF]{3,}/,
  pa: /[\u0A00-\u0A7F]{3,}/,
  or: /[\u0B00-\u0B7F]{3,}/,
  ur: /[\u0600-\u06FF]{3,}/,
};

function resolveStateCode(rawState) {
  if (!rawState || typeof rawState !== 'string') return null;
  const clean = rawState.trim();
  if (EDITIONS_CONFIG[clean.toUpperCase()]) return clean.toUpperCase();
  return STATE_ALIAS_TO_CODE[clean.toLowerCase()] || null;
}

function validateLanguageForState(stateCode, requestedLang) {
  const ed = EDITIONS_CONFIG[stateCode] || EDITIONS_CONFIG.AP;
  const candidate = String(requestedLang || '').toLowerCase().trim();
  if (ed.supportedLanguages.includes(candidate)) return candidate;
  return ed.primaryLanguage;
}

function getLanguageMeta(language) {
  const code = String(language || 'te').toLowerCase().trim();
  return LANGUAGE_META[code] || LANGUAGE_META.te;
}

/**
 * Validates that text is genuinely written in the target language script with zero cross-script contamination.
 */
function isTargetLanguageScript(text, language = 'te') {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length < 6) return false;
  const meta = getLanguageMeta(language);
  const matches = trimmed.match(meta.scriptRegex) || [];
  if (matches.length < meta.minScriptChars) return false;
  for (const [otherLang, regex] of Object.entries(CONTAMINATION_RANGES)) {
    if (otherLang !== meta.code && regex.test(trimmed)) return false;
  }
  return true;
}

function cleanGenericHeadline(headline) {
  if (!headline || typeof headline !== 'string') return '';
  let clean = headline.trim();
  clean = clean.replace(/^["'“”‘’«»`]+|["'“”‘’«»`]+$/g, '');
  clean = clean.replace(/["'“”‘’]/g, '');
  clean = clean.replace(/^(BREAKING|FLASH|UPDATE|WATCH|EXCLUSIVE|ब्रेकिंग|बड़ी खबर|ताजा खबर|ਤਾਜ਼ਾ ਖ਼ਬਰ|બ્રેકિંગ|பிரேக்கிங்|ಬ್ರೇಕಿಂಗ್|ബ്രേക്കിംഗ്)\s*[:\-–—|]*\s*/i, '');
  clean = clean.replace(/\s*[:;–—|]\s*/g, ' ');
  clean = clean.replace(/\.{2,}/g, ' ');
  clean = clean.replace(/\s+/g, ' ').trim();
  clean = clean.replace(/[।|.,:;!?-]+$/, '').trim();
  return clean;
}

function sanitizeGenericText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getCollectionForLang(lang) {
  const code = String(lang || 'te').toLowerCase().trim();
  if (code === 'te') return 'news';
  if (ALL_LANGUAGE_CODES.includes(code)) return `news_${code}`;
  return 'news';
}

function resolveScraperTarget(source = {}, fallbackState = '') {
  const rawState = source.stateCode || source.state || fallbackState || '';
  const stateCode = resolveStateCode(rawState);

  if (!stateCode) {
    const reqLang = String(source.language || '').toLowerCase().trim();
    if (reqLang && ALL_LANGUAGE_CODES.includes(reqLang) && reqLang !== 'te') {
      return { stateCode: '', language: reqLang, collectionName: source.targetCollection || getCollectionForLang(reqLang) };
    }
    return {
      stateCode: fallbackState === 'TS' ? 'TS' : fallbackState === 'AP' ? 'AP' : '',
      language: 'te',
      collectionName: source.targetCollection || 'news',
    };
  }

  if (stateCode === 'AP' || stateCode === 'TS') {
    return {
      stateCode,
      language: source.language === 'en' ? 'en' : 'te',
      collectionName: source.targetCollection || 'news',
    };
  }

  const language = validateLanguageForState(stateCode, source.language);
  const collectionName = source.targetCollection || getCollectionForLang(language);
  return { stateCode, language, collectionName };
}

/**
 * Parses SCRAPER_STATES env var supporting individual state codes AND region shorthands:
 * e.g., "SOUTH", "NORTH", "WEST", "EAST", "NORTHEAST", "UT", "AP,TS", "TN,KA,KL", "NATIONAL".
 */
function parseScraperStatesFilter(envValue = process.env.SCRAPER_STATES) {
  if (!envValue || !String(envValue).trim()) return null;
  const result = new Set();
  const tokens = String(envValue).split(/[\s,]+/).filter(Boolean);
  for (const raw of tokens) {
    const upper = raw.trim().toUpperCase();
    if (upper === 'NATIONAL') {
      result.add('NATIONAL');
      continue;
    }
    if (REGION_GROUPS[upper]) {
      REGION_GROUPS[upper].forEach((code) => result.add(code));
      continue;
    }
    const resolved = resolveStateCode(raw);
    if (resolved) result.add(resolved);
  }
  return result.size > 0 ? result : null;
}

function isCollectionActiveForStates(col, allowedStatesSet = null) {
  if (!allowedStatesSet) return true;
  if (allowedStatesSet.has('NATIONAL')) return true;
  if (col === 'news') return allowedStatesSet.has('AP') || allowedStatesSet.has('TS');
  const lang = col.replace(/^news_/, '');
  for (const st of allowedStatesSet) {
    const ed = EDITIONS_CONFIG[st];
    if (ed && (ed.collection === col || ed.supportedLanguages.includes(lang))) {
      return true;
    }
  }
  return false;
}

function doesSourceMatchStateFilter(source = {}, allowedStatesSet = null) {
  if (!allowedStatesSet) return true;
  const target = resolveScraperTarget(source);
  if (target.stateCode) {
    return allowedStatesSet.has(target.stateCode);
  }
  if (allowedStatesSet.has('NATIONAL')) return true;
  return isCollectionActiveForStates(target.collectionName, allowedStatesSet);
}

/**
 * Builds backward-compatible localized text maps for all 13 Pan-India scripts.
 */
function buildLocalizedTextMap(primaryText, englishText, language) {
  const map = {
    telugu: language === 'te' ? (primaryText || '') : '',
    english: language === 'en' ? (primaryText || englishText || '') : (englishText || ''),
    local: primaryText || englishText || '',
  };
  if (language && language !== 'te' && language !== 'en' && ALL_LANGUAGE_CODES.includes(language)) {
    map[language] = primaryText || '';
  }
  return map;
}

const { EXPANSION_DISTRICT_MAPPING } = require('./expansionDistricts');

const EXPANSION_REPORTERS_BY_LANG = {
  hi: [
    { id: 'rep_hi_1', name: 'राजेश शर्मा' }, { id: 'rep_hi_2', name: 'अमित वर्मा' },
    { id: 'rep_hi_3', name: 'संदीप तिवारी' }, { id: 'rep_hi_4', name: 'विकास सिंह' },
    { id: 'rep_hi_5', name: 'प्रदीप मिश्रा' }, { id: 'rep_hi_6', name: 'नीरज पांडे' },
    { id: 'rep_hi_7', name: 'दीपक यादव' }, { id: 'rep_hi_8', name: 'मनीष शुक्ला' },
    { id: 'rep_hi_9', name: 'राहुल गुप्ता' }, { id: 'rep_hi_10', name: 'सुरेश चौहान' },
  ],
  pa: [
    { id: 'rep_pa_1', name: 'ਹਰਪ੍ਰੀਤ ਸਿੰਘ' }, { id: 'rep_pa_2', name: 'ਗੁਰਪ੍ਰੀਤ ਕੌਰ' },
    { id: 'rep_pa_3', name: 'ਮਨਦੀਪ ਸਿੰਘ' }, { id: 'rep_pa_4', name: 'ਜਸਵਿੰਦਰ ਸਿੰਘ' },
    { id: 'rep_pa_5', name: 'ਸੁਖਵਿੰਦਰ ਸਿੰਘ' }, { id: 'rep_pa_6', name: 'ਅਮਨਦੀਪ ਸਿੰਘ' },
  ],
  gu: [
    { id: 'rep_gu_1', name: 'રાજેશ પટેલ' }, { id: 'rep_gu_2', name: 'અમિત શાહ' },
    { id: 'rep_gu_3', name: 'જયેશ મહેતા' }, { id: 'rep_gu_4', name: 'કિરણ દેસાઈ' },
    { id: 'rep_gu_5', name: 'નિલેશ જોશી' }, { id: 'rep_gu_6', name: 'મનીષ પરમાર' },
  ],
  en: [
    { id: 'rep_en_1', name: 'Rohan Naik' }, { id: 'rep_en_2', name: 'Vikram Deshmukh' },
    { id: 'rep_en_3', name: 'Ananya Sharma' }, { id: 'rep_en_4', name: 'Karan Singh' },
    { id: 'rep_en_5', name: 'Neha Kapoor' }, { id: 'rep_en_6', name: 'Arjun Meitei' },
  ],
  ta: [
    { id: 'rep_ta_1', name: 'கார்த்திக் சுப்பிரமணியன்' }, { id: 'rep_ta_2', name: 'அருண் குமார்' },
    { id: 'rep_ta_3', name: 'பிரியா நடராஜன்' }, { id: 'rep_ta_4', name: 'செந்தில் வேல்' },
    { id: 'rep_ta_5', name: 'விக்னேஷ் முருகன்' }, { id: 'rep_ta_6', name: 'மகேஷ் பாலன்' },
  ],
  kn: [
    { id: 'rep_kn_1', name: 'ಕಿರಣ್ ಗೌಡ' }, { id: 'rep_kn_2', name: 'ಮಂಜುನಾಥ್ ಕುಲಕರ್ಣಿ' },
    { id: 'rep_kn_3', name: 'ರವಿ ಕುಮಾರ್' }, { id: 'rep_kn_4', name: 'ಸಂದೀಪ್ ಹೆಗ್ಡೆ' },
    { id: 'rep_kn_5', name: 'ದೀಪಕ್ ನಾಯಕ್' }, { id: 'rep_kn_6', name: 'ಪ್ರವೀಣ್ ಶೆಟ್ಟಿ' },
  ],
  ml: [
    { id: 'rep_ml_1', name: 'അരുൺ നായർ' }, { id: 'rep_ml_2', name: 'രാഹുൽ മേനോൻ' },
    { id: 'rep_ml_3', name: 'വിഷ്ണു വർമ്മ' }, { id: 'rep_ml_4', name: 'നിഖിൽ ജോസഫ്' },
    { id: 'rep_ml_5', name: 'സന്ദീപ് കുമാർ' }, { id: 'rep_ml_6', name: 'അനൂപ് കൃഷ്ണൻ' },
  ],
  mr: [
    { id: 'rep_mr_1', name: 'अमित देशमुख' }, { id: 'rep_mr_2', name: 'रोहित पाटील' },
    { id: 'rep_mr_3', name: 'संदीप कुलकर्णी' }, { id: 'rep_mr_4', name: 'प्रवीण जाधव' },
    { id: 'rep_mr_5', name: 'निखिल जोशी' }, { id: 'rep_mr_6', name: 'महेश पवार' },
  ],
  bn: [
    { id: 'rep_bn_1', name: 'অরিন্দম চ্যাটার্জি' }, { id: 'rep_bn_2', name: 'সৌরভ মুখার্জি' },
    { id: 'rep_bn_3', name: 'অনন্যা সেন' }, { id: 'rep_bn_4', name: 'সুমন দাস' },
    { id: 'rep_bn_5', name: 'দেবাশিস বোস' }, { id: 'rep_bn_6', name: 'অভিজিৎ রায়' },
  ],
  or: [
    { id: 'rep_or_1', name: 'ସୁବ୍ରତ ମହାନ୍ତି' }, { id: 'rep_or_2', name: 'ରାଜେଶ ପଟ୍ଟନାୟକ' },
    { id: 'rep_or_3', name: 'ଅମିତ ଦାସ' }, { id: 'rep_or_4', name: 'ବିଜୟ ମିଶ୍ର' },
    { id: 'rep_or_5', name: 'ସନ୍ଦୀପ ସାହୁ' }, { id: 'rep_or_6', name: 'ପ୍ରଦୀପ ନାୟକ' },
  ],
  as: [
    { id: 'rep_as_1', name: 'অংকুৰ বৰুৱা' }, { id: 'rep_as_2', name: 'প্ৰণৱ কলিতা' },
    { id: 'rep_as_3', name: 'দীপক শৰ্মা' }, { id: 'rep_as_4', name: 'মানস গগৈ' },
    { id: 'rep_as_5', name: 'ৰূপম দাস' }, { id: 'rep_as_6', name: 'সঞ্জীৱ ডেকা' },
  ],
  ur: [
    { id: 'rep_ur_1', name: 'عمران خان' }, { id: 'rep_ur_2', name: 'طارق احمد' },
    { id: 'rep_ur_3', name: 'سلمان میر' }, { id: 'rep_ur_4', name: 'زاہد حسین' },
    { id: 'rep_ur_5', name: 'فرحان ملک' }, { id: 'rep_ur_6', name: 'عامر بٹ' },
  ],
};

function getReporterForLanguage(language = 'te') {
  const code = String(language || 'te').toLowerCase().trim();
  const pool = EXPANSION_REPORTERS_BY_LANG[code];
  if (!pool || pool.length === 0) return null;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Detects Pan-India expansion-state districts from location or body text.
 * Ambiguous districts (Hamirpur, Bilaspur, Pratapgarh, etc.) are NEVER returned unless stateCodeHint matches.
 */
function detectExpansionDistrict(location, text, stateCodeHint = '') {
  const hint = resolveStateCode(stateCodeHint) || '';
  const prioritized = hint
    ? EXPANSION_DISTRICT_MAPPING.filter((item) => item.state === hint)
    : EXPANSION_DISTRICT_MAPPING;
  const fallbackPool = hint
    ? EXPANSION_DISTRICT_MAPPING.filter((item) => item.state !== hint)
    : [];

  const searchPools = fallbackPool.length > 0 ? [prioritized, fallbackPool] : [prioritized];

  const isAllowedMatch = (item, isFromHintPool) => {
    if (isFromHintPool) return true;
    return !AMBIGUOUS_DISTRICTS.has(String(item.canonical || '').toLowerCase());
  };

  const loc = String(location || '').toLowerCase().trim();
  if (!hint && AMBIGUOUS_DISTRICTS.has(loc)) {
    return null;
  }
  if (loc && loc !== 'general' && loc !== 'none') {
    for (let pIdx = 0; pIdx < searchPools.length; pIdx++) {
      const isHintPool = Boolean(hint) && pIdx === 0;
      for (const item of searchPools[pIdx]) {
        if (!isAllowedMatch(item, isHintPool)) continue;
        if (
          item.keywords.some((k) => {
            const kl = String(k).toLowerCase();
            if (kl.length < 3) return false;
            return loc === kl || loc.includes(kl) || (loc.length >= 4 && kl.includes(loc));
          })
        ) {
          return item;
        }
      }
    }
  }

  const body = String(text || '').toLowerCase();
  if (body.length > 5) {
    for (let pIdx = 0; pIdx < searchPools.length; pIdx++) {
      const isHintPool = Boolean(hint) && pIdx === 0;
      for (const item of searchPools[pIdx]) {
        if (!isAllowedMatch(item, isHintPool)) continue;
        if (
          item.keywords.some((k) => {
            const kl = String(k).toLowerCase();
            if (kl.length < 4) return false;
            return body.includes(kl);
          })
        ) {
          return item;
        }
      }
    }
  }

  return null;
}

/**
 * Pan-India starter RSS source registry across all 13 language editions.
 */
const EXPANSION_STARTER_SOURCES = [
  { siteName: 'Amar Ujala UP', stateCode: 'UP', language: 'hi', targetCollection: 'news_hi', category: 'Politics' },
  { siteName: 'Dainik Bhaskar UP', stateCode: 'UP', language: 'hi', targetCollection: 'news_hi', category: 'General' },
  { siteName: 'Dainik Bhaskar Rajasthan', stateCode: 'RJ', language: 'hi', targetCollection: 'news_hi', category: 'General' },
  { siteName: 'Dainik Bhaskar MP', stateCode: 'MP', language: 'hi', targetCollection: 'news_hi', category: 'General' },
  { siteName: 'Prabhat Khabar Bihar', stateCode: 'BR', language: 'hi', targetCollection: 'news_hi', category: 'General' },
  { siteName: 'Navbharat Times Delhi', stateCode: 'DL', language: 'hi', targetCollection: 'news_hi', category: 'General' },
  { siteName: 'Jagbani Punjab', stateCode: 'PB', language: 'pa', targetCollection: 'news_pa', category: 'General' },
  { siteName: 'Amar Ujala Uttarakhand', stateCode: 'UK', language: 'hi', targetCollection: 'news_hi', category: 'General' },
  { siteName: 'Divya Himachal', stateCode: 'HP', language: 'hi', targetCollection: 'news_hi', category: 'General' },
  { siteName: 'Divya Bhaskar Gujarat', stateCode: 'GJ', language: 'gu', targetCollection: 'news_gu', category: 'General' },
  { siteName: 'Dinamalar Tamil Nadu', stateCode: 'TN', language: 'ta', targetCollection: 'news_ta', category: 'General' },
  { siteName: 'Prajavani Karnataka', stateCode: 'KA', language: 'kn', targetCollection: 'news_kn', category: 'General' },
  { siteName: 'Malayala Manorama Kerala', stateCode: 'KL', language: 'ml', targetCollection: 'news_ml', category: 'General' },
  { siteName: 'Lokmat Maharashtra', stateCode: 'MH', language: 'mr', targetCollection: 'news_mr', category: 'General' },
  { siteName: 'Anandabazar West Bengal', stateCode: 'WB', language: 'bn', targetCollection: 'news_bn', category: 'General' },
  { siteName: 'Sambad Odisha', stateCode: 'OD', language: 'or', targetCollection: 'news_or', category: 'General' },
  { siteName: 'Asomiya Pratidin Assam', stateCode: 'AS', language: 'as', targetCollection: 'news_as', category: 'General' },
  { siteName: 'Greater Kashmir Urdu', stateCode: 'JK', language: 'ur', targetCollection: 'news_ur', category: 'General' },
  { siteName: 'O Heraldo Goa', stateCode: 'GA', language: 'en', targetCollection: 'news_en', category: 'General' },
  { siteName: 'Sangai Express Manipur', stateCode: 'MN', language: 'en', targetCollection: 'news_en', category: 'General' },
];

module.exports = {
  EDITIONS_CONFIG,
  ALL_LANGUAGE_CODES,
  ALL_NEWS_COLLECTIONS,
  AMBIGUOUS_DISTRICTS,
  REGION_GROUPS,
  EXPANSION_STARTER_SOURCES,
  EXPANSION_DISTRICT_MAPPING,
  EXPANSION_REPORTERS_BY_LANG,
  resolveStateCode,
  validateLanguageForState,
  getLanguageMeta,
  getCollectionForLang,
  isTargetLanguageScript,
  cleanGenericHeadline,
  sanitizeGenericText,
  resolveScraperTarget,
  parseScraperStatesFilter,
  isCollectionActiveForStates,
  doesSourceMatchStateFilter,
  buildLocalizedTextMap,
  getReporterForLanguage,
  detectExpansionDistrict,
};
