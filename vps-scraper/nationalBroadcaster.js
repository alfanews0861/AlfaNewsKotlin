/**
 * Alfa News Pan-India Senior-Editor Single-Call Batch National/General Broadcaster
 *
 * Translates truly pan-India National & General news (National, International, Sports,
 * Cinema/Bollywood, Health, Business, Technology, Education, Lifestyle, Agriculture —
 * STRICTLY EXCLUDING state/local politics and district news) into all Admin-enabled
 * target languages in minimal batched Gemini calls (max 5 languages per call) with:
 *   - 15-minute RAM cache for `settings/multi_state_config` (~96 reads/day max)
 *   - Admin-configurable quality gate (`minBroadcastQualityScore`) & optional daily cap (`maxDailyNationalBroadcasts`, 0 = unlimited)
 *   - Per-call cooldown pacing to protect Gemini Free Tier RPM without hanging
 *   - Strict Unicode script verification via `isTargetLanguageScript()` (0% cross-script leak)
 *   - Direct `approved: true` + `pipelineHandled: true` batch writes (0 duplicate Cloud Function AI cost)
 */

const crypto = require('crypto');
const {
  ALL_LANGUAGE_CODES,
  getLanguageMeta,
  getCollectionForLang,
  isTargetLanguageScript,
  cleanGenericHeadline,
  sanitizeGenericText,
  buildLocalizedTextMap,
  getReporterForLanguage,
} = require('./editionsConfig');

const CONFIG_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_LANGS_PER_AI_CALL = 5;
const MAX_SEEN_BROADCAST_KEYS = 500;

const DEFAULT_MULTI_STATE_CONFIG = {
  enabledLanguages: [...ALL_LANGUAGE_CODES],
  nationalBroadcastEnabled: true,
  /** 0 = unlimited (paced by cooldown & quality gate), >0 = hard daily cap per IST day */
  maxDailyNationalBroadcasts: 0,
  minBroadcastQualityScore: 60,
  broadcastCooldownMs: 4000,
};

const ELIGIBLE_BROADCAST_CATEGORIES = new Set([
  'national', 'జాతీయం', 'राष्ट्रीय', 'ਰਾਸ਼ਟਰੀ', 'રાષ્ટ્રીય', 'தேசியம்', 'ರಾಷ್ಟ್ರೀಯ', 'ദേശീയം', 'জাতীয়', 'ଜାତୀୟ', 'ৰাষ্ট্ৰীয়', 'قومی',
  'international', 'అంతర్జాతీయం', 'world', 'अंतर्राष्ट्रीय', 'ਅੰਤਰਰਾਸ਼ਟਰੀ', 'આંતરરાષ્ટ્રીય', 'உலகம்',
  'sports', 'క్రీడలు', 'స్పోర్ట్స్', 'cricket', 'खेल', 'ਖੇਡਾਂ', 'રમતગમત', 'விளையாட்டு', 'ಕ್ರೀಡೆ', 'കായികം',
  'cinema', 'సినిమా', 'entertainment', 'వినోదం', 'bollywood', 'मनोरंजन', 'ਮਨੋਰੰਜਨ', 'મનોરંજન',
  'health', 'ఆరోగ్యం', 'स्वास्थ्य', 'ਸਿਹਤ', 'આરોગ્ય', 'ஆரோக்கியம்', 'ಆರೋಗ್ಯ', 'ആരോഗ്യം',
  'business', 'వ్యాపారం', 'బిజినెస్', 'economy', 'व्यापार', 'ਵਪਾਰ', 'વેપાર', 'வணிகம்',
  'technology', 'టెక్నాలజీ', 'tech', 'तकनीक', 'ਤਕਨਾਲੋਜੀ', 'ટેકનોલોજી',
  'education', 'విద్య', 'jobs', 'ఉద్యోగాలు', 'शिक्षा', 'ਸਿੱਖਿਆ', 'શિક્ષણ',
  'lifestyle', 'జీవనశైలి', 'लाइफस्टाइल', 'ਜੀਵਨਸ਼ੈਲੀ',
  'agriculture', 'వ్యవసాయం', 'कृषि', 'ਖੇਤੀਬਾੜੀ',
  'general', 'జనరల్', 'general news',
]);

const BLOCKED_BROADCAST_CATEGORIES = new Set([
  'politics', 'రాజకీయం', 'రాజకీయాలు', 'राजनीति', 'ਰਾਜਨੀਤੀ', 'રાજકારણ', 'அரசியல்', 'ರಾಜಕೀಯ', 'രാഷ്ട്രീയം', 'राजकारण', 'রাজনীতি', 'ରାଜନୀତି', 'ৰাজনীতি', 'سیاست',
  'local', 'స్థానిక', 'district', 'జిల్లా వార్త', 'జిల్లా వార్తలు', 'जिला समाचार', 'ज़िला ख़बर', 'ਜ਼ਿਲ੍ਹਾ ਖ਼ਬਰ', 'જિલ્લા સમાચાર', 'மாவட்ட செய்தி', 'ಜಿಲ್ಲಾ ಸುದ್ದಿ', 'ജില്ലാ വാർത്ത', 'जिल्हा बातमी', 'জেলার খবর', 'ଜିଲ୍ଲା ଖବର', 'জিলাৰ বাতৰি', 'ضلعی خبریں',
  'crime', 'క్రైమ్', 'నేరాలు', 'अपराध', 'ਅਪਰਾਧ', 'ક્રાઇમ',
]);

// State-local political/regional keywords that must NEVER be broadcast to other states
const STATE_POLITICAL_EXCLUSION_PATTERNS = [
  /\b(mla|mlc|sarpanch|corporator|municipal|panchayat|gram sabha|mandal|tehsil|taluka|vidhan sabha|assembly constituency)\b/i,
  /\b(tdp|ysrcp|janasena|brs|trs|dmk|aiadmk|tvk|bjd|tmc|trinamool|shiv sena|ncp|jds|jd\(s\)|rjd|jdu|samajwadi party|bsp|akali dal|sad|shiromani akali|agp|ajsu|jmm|ldf|udf|iuml)\b/i,
  /\b(chandrababu|revanth reddy|jagan|kcr|ktr|pawan kalyan|stalin|bhagwant mann|yogi adityanath|mamata banerjee|nitish kumar|devendra fadnavis|eknath shinde|siddaramaiah|pinarayi vijayan|bhupendra patel|mohan yadav|bhajan lal|nayab singh saini|himanta biswa|pushkar singh dhami|sukhvinder singh sukhu)\b/i,
  /(చంద్రబాబు|రేవంత్ రెడ్డి|జగన్|కేసీఆర్|పవన్ కళ్యాణ్|వైసీపీ|టీడీపీ|బీఆర్ఎస్|ఎమ్మెల్యే|ఎమ్మెల్సీ|పంచాయతీ|మున్సిపల్)/,
  /(विधायक|पार्षद|सरपंच|नगर निगम|पंचायत|विधानसभा|योगी आदित्यनाथ|अखिलेश यादव|नीतीश कुमार|तेजस्वी यादव|भजनलाल शर्मा|मोहन यादव|देवेंद्र फडणवीस|एकनाथ शिंदे|शिवसेना|सपा|बसपा|जदयू|राजद)/,
  /(முதல்வர் ஸ்டாலின்|ஸ்டாலின்|திமுக|அதிமுக|சட்டமன்ற|கவுன்சிலர்|பஞ்சாயத்து|நகராட்சி)/,
  /(ಸಿದ್ದರಾಮಯ್ಯ|ಡಿಕೆ ಶಿವಕುಮಾರ್|ವಿಧಾನಸಭೆ|ಶಾಸಕ|ಪಂಚಾಯತ್|ನಗರಸಭೆ)/,
  /(মমতা বন্দ্যোপাধ্যায়|তৃণমূল|বিধানসভা|বিধায়ক|পঞ্চায়েত|পুরসভা)/,
  /(പിണറായി വിജയൻ|നിയമസഭ|എംഎൽഎ|പഞ്ചായത്ത്|മുനിസിപ്പാലിറ്റി)/,
  /(ભૂપેન્દ્ર પટેલ|વિધાનસભા|ધારાસભ્ય|પંચાયત|નગરપાલિકા)/,
  /(ભગਵੰਤ ਮਾਨ|ਵਿਧਾਨ ਸਭਾ|ਵਿਧਾਇਕ|ਅਕਾਲੀ ਦਲ|ਪੰਚਾਇਤ)/,
  // AP & Telangana regional places, districts, temples, brands, and leaders must NEVER broadcast to other states
  /\b(andhra pradesh|telangana|amaravati|visakhapatnam|vizag|vijayawada|guntur|kurnool|tirupati|tirumala|vizianagaram|rajahmundry|rajamahendravaram|kakinada|nellore|ongole|kadapa|anantapur|chittoor|srikakulam|eluru|machilipatnam|bhimavaram|nandyal|proddatur|hindupur|warangal|karimnagar|nizamabad|khammam|nalgonda|mahabubnagar|adilabad|siddipet|suryapet|yadagirigutta|yadadri|bhadrachalam|srisailam|ttd|eenadu|sakshi|andhra jyothy|nara lokesh|lokesh|harish rao|bhatti vikramarka|ys jagan)\b/i,
  /(ఆంధ్రప్రదేశ్|తెలంగాణ|అమరావతి|విశాఖపట్నం|విశాఖ|విజయవాడ|గుంటూరు|కర్నూలు|తిరుపతి|తిరుమల|విజయనగరం|రాజమండ్రి|రాజమహేంద్రవరం|కాకినాడ|నెల్లూరు|ఒంగోలు|కడప|అనంతపురం|చిత్తూరు|శ్రీకాకుళం|ఏలూరు|వరంగల్|కరీంనగర్|నిజామాబాద్|ఖమ్మం|నల్గొండ|మహబూబ్.?నగర్|యాదాద్రి|యాదగిరిగుట్ట|భద్రాచలం|శ్రీశైలం|నారా లోకేష్|లోకేష్|ఈనాడు|టీటీడీ)/,
];

const NON_SPECIFIC_DISTRICTS = new Set([
  '', 'general', 'state', 'national', 'india', 'all', 'none', 'international', 'world',
]);

let cachedConfig = null;
let cachedConfigExpiresAt = 0;
let dailyState = { istDate: '', count: 0 };
const seenBroadcastKeys = new Set();

function getISTDateKey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
}

function sanitizeLangList(raw, fallback) {
  if (!Array.isArray(raw)) return [...fallback];
  const valid = raw
    .map((v) => String(v || '').trim().toLowerCase())
    .filter((v) => ALL_LANGUAGE_CODES.includes(v));
  return valid.length > 0 ? Array.from(new Set(valid)) : [...fallback];
}

async function loadMultiStateConfig(db, forceRefresh = false) {
  if (!forceRefresh && cachedConfig && Date.now() < cachedConfigExpiresAt) {
    return cachedConfig;
  }
  try {
    const snap = await db.collection('settings').doc('multi_state_config').get();
    const raw = snap && snap.exists ? (snap.data() || {}) : {};
    const cfg = {
      enabledLanguages: sanitizeLangList(raw.enabledLanguages, DEFAULT_MULTI_STATE_CONFIG.enabledLanguages),
      nationalBroadcastEnabled: raw.nationalBroadcastEnabled !== false,
      maxDailyNationalBroadcasts:
        typeof raw.maxDailyNationalBroadcasts === 'number' && raw.maxDailyNationalBroadcasts >= 0
          ? Math.floor(raw.maxDailyNationalBroadcasts)
          : DEFAULT_MULTI_STATE_CONFIG.maxDailyNationalBroadcasts,
      minBroadcastQualityScore:
        typeof raw.minBroadcastQualityScore === 'number' && raw.minBroadcastQualityScore >= 0 && raw.minBroadcastQualityScore <= 100
          ? raw.minBroadcastQualityScore
          : DEFAULT_MULTI_STATE_CONFIG.minBroadcastQualityScore,
      broadcastCooldownMs:
        typeof raw.broadcastCooldownMs === 'number' && raw.broadcastCooldownMs >= 1000
          ? Math.min(raw.broadcastCooldownMs, 30000)
          : DEFAULT_MULTI_STATE_CONFIG.broadcastCooldownMs,
    };
    cachedConfig = cfg;
    cachedConfigExpiresAt = Date.now() + CONFIG_CACHE_TTL_MS;
    return cfg;
  } catch (err) {
    console.warn('[NAT_BROADCAST] Config read warning (using defaults):', err?.message || err);
    return { ...DEFAULT_MULTI_STATE_CONFIG };
  }
}

const ELIGIBLE_CATEGORY_SUBSTRINGS = [
  'national', 'international', 'world', 'sports', 'cricket', 'cinema', 'entertainment',
  'bollywood', 'health', 'business', 'economy', 'tech', 'education', 'lifestyle',
  'life style', 'relations', 'agriculture', 'general',
];

function isEligibleBroadcastCategory(catLower) {
  if (!catLower) return false;
  if (ELIGIBLE_BROADCAST_CATEGORIES.has(catLower)) return true;
  return ELIGIBLE_CATEGORY_SUBSTRINGS.some((kw) => catLower.includes(kw));
}

/**
 * Pure classifier: decides whether an article is a genuinely pan-India National/General story
 * eligible for multi-language home feed broadcast (strictly excluding state/local politics & district news).
 */
function isNationalBroadcastCandidate(article = {}) {
  if (!article) return false;

  const districtRaw = String(article.district || '').trim().toLowerCase();
  if (!NON_SPECIFIC_DISTRICTS.has(districtRaw)) {
    return false;
  }

  // If the scraper detected a specific district or the source is district-scoped, never broadcast nationwide
  if (String(article.detectedDistrict || '').trim() || String(article.sourceDistrict || '').trim()) {
    return false;
  }

  const catRaw = String(article.category || '').trim().toLowerCase();
  const catsRaw = Array.isArray(article.categories)
    ? article.categories.map((c) => String(c || '').trim().toLowerCase())
    : [];

  if (BLOCKED_BROADCAST_CATEGORIES.has(catRaw)) return false;
  if (catsRaw.some((c) => BLOCKED_BROADCAST_CATEGORIES.has(c))) return false;

  // Source-level classification: when Admin marks a source as NATIONAL (General/Bollywood/Health/Sports/Relations),
  // all non-politics/non-crime stories from that source are broadcast nationwide without keyword guesswork.
  if (article.isExplicitNationalSource === true) {
    const sourceHeadline = String(article.headlineEn || article.headlineLocal || '').trim();
    const sourceBody = String(article.contentEn || article.contentLocal || '').trim();
    return sourceHeadline.length >= 12 && sourceBody.length >= 40;
  }

  const hasEligibleCategory =
    isEligibleBroadcastCategory(catRaw) ||
    catsRaw.some((c) => isEligibleBroadcastCategory(c));
  if (!hasEligibleCategory) return false;

  // Reject any state/local political figure, regional party, or state assembly item
  const combinedText = [
    article.headlineEn || '',
    article.contentEn || '',
    article.headlineLocal || '',
    article.contentLocal || '',
    article.location || '',
  ].join(' ');

  for (const pattern of STATE_POLITICAL_EXCLUSION_PATTERNS) {
    if (pattern.test(combinedText)) return false;
  }

  // Must have clear English or local source text to translate accurately
  const sourceHeadline = String(article.headlineEn || article.headlineLocal || '').trim();
  const sourceBody = String(article.contentEn || article.contentLocal || '').trim();
  if (sourceHeadline.length < 12 || sourceBody.length < 40) return false;

  return true;
}

function buildBroadcastGroupId(article = {}) {
  const fp = String(article.storyFingerprint || '').trim();
  if (fp && fp.length >= 6 && !fp.startsWith('gen_')) {
    return `nat_${fp.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)}`;
  }
  const basis = String(article.sourceUrl || article.headlineEn || article.headlineLocal || '').trim().toLowerCase();
  const hash = crypto.createHash('sha1').update(basis).digest('hex').slice(0, 16);
  return `nat_${hash}`;
}

function chunkArray(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

function buildSeniorEditorBatchPrompt({ headline, content, category, targetLanguages }) {
  const langLines = targetLanguages
    .map((code) => {
      const meta = getLanguageMeta(code);
      return `  - "${code}" (${meta.nameEn}): Write strictly in pure ${meta.scriptName} ONLY as a seasoned Senior Editor in ${meta.nameEn}.`;
    })
    .join('\n');

  return `You are a Senior Pan-India Multi-Language News Editor for Alfa News.
Translate and adapt the following verified National/General news story into natural, crisp, front-page journalism for EACH target language listed below.

SOURCE STORY:
Category: ${category || 'National'}
Headline: ${headline}
Body: ${content}

TARGET LANGUAGES:
${langLines}

STRICT EDITORIAL RULES:
1. Preserve 100% of real facts, names, dates, numbers, and quotes. Never invent facts.
2. Each headline must be 6-10 words, punchy, newspaper front-page style (no clickbait, no "Breaking:" prefix, no quotes).
3. Each content body must be 50-65 words, single crisp paragraph, natural native journalistic idiom (never literal/robotic translation).
4. Zero cross-script contamination: use ONLY the target language's native script (standard abbreviations like RBI, ISRO, IPL, BCCI, ₹, % are allowed).
5. Also translate the category name naturally into each target language.
6. Return ONLY valid JSON matching this exact structure (no markdown fences, no commentary):
{
  "translations": {
    "<lang_code>": {
      "headline": "...",
      "content": "...",
      "category": "..."
    }
  }
}`;
}

function parseBatchTranslationResponse(rawText, targetLanguages) {
  if (!rawText || typeof rawText !== 'string') return {};
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed = null;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        return {};
      }
    }
  }

  const root = (parsed && typeof parsed === 'object' && parsed.translations && typeof parsed.translations === 'object')
    ? parsed.translations
    : (parsed && typeof parsed === 'object' ? parsed : {});

  const validated = {};
  for (const lang of targetLanguages) {
    const entry = root[lang];
    if (!entry || typeof entry !== 'object') continue;
    const h = cleanGenericHeadline(entry.headline || '');
    const c = sanitizeGenericText(entry.content || '');
    const cat = sanitizeGenericText(entry.category || '');
    if (!h || !c) continue;
    if (!isTargetLanguageScript(h, lang) || !isTargetLanguageScript(c, lang)) continue;
    validated[lang] = { headline: h, content: c, category: cat };
  }
  return validated;
}

async function syncDailyCounter(db) {
  const today = getISTDateKey();
  if (dailyState.istDate === today) return dailyState.count;
  try {
    const snap = await db.collection('scraper_state').doc('national_broadcast_daily').get();
    const data = snap && snap.exists ? (snap.data() || {}) : {};
    if (data.date === today && typeof data.count === 'number') {
      dailyState = { istDate: today, count: data.count };
    } else {
      dailyState = { istDate: today, count: 0 };
    }
  } catch {
    dailyState = { istDate: today, count: 0 };
  }
  return dailyState.count;
}

async function incrementDailyCounter(db, admin) {
  const today = getISTDateKey();
  if (dailyState.istDate !== today) {
    dailyState = { istDate: today, count: 1 };
  } else {
    dailyState.count += 1;
  }
  try {
    await db.collection('scraper_state').doc('national_broadcast_daily').set({
      date: today,
      count: dailyState.count,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    }, { merge: true });
  } catch (err) {
    console.warn('[NAT_BROADCAST] Daily counter write warning:', err?.message || err);
  }
}

/**
 * Broadcasts an already-processed National/General article to all other enabled language
 * collections in minimal single-call AI batches, respecting Free Tier pacing and Admin config.
 */
async function broadcastNationalArticleIfEligible({
  db,
  admin,
  callGeminiAPI,
  article,
  sourceLanguage,
  sourceCollection,
  basePayload,
  signal,
}) {
  if (!db || !callGeminiAPI || !article || signal?.aborted) {
    return { broadcasted: false, reason: 'missing_args_or_aborted', count: 0 };
  }

  const cfg = await loadMultiStateConfig(db);
  if (!cfg.nationalBroadcastEnabled) {
    return { broadcasted: false, reason: 'disabled_in_config', count: 0 };
  }

  const rawScore = typeof article.qualityScore === 'number' && !Number.isNaN(article.qualityScore)
    ? article.qualityScore
    : 70;
  const qualityScore = rawScore <= 10 ? rawScore * 10 : rawScore;
  if (qualityScore < cfg.minBroadcastQualityScore) {
    return { broadcasted: false, reason: 'below_quality_gate', count: 0 };
  }

  if (!isNationalBroadcastCandidate(article)) {
    return { broadcasted: false, reason: 'not_national_general', count: 0 };
  }

  const broadcastGroupId = buildBroadcastGroupId(article);
  if (seenBroadcastKeys.has(broadcastGroupId)) {
    return { broadcasted: false, reason: 'duplicate_in_memory', count: 0 };
  }

  if (cfg.maxDailyNationalBroadcasts > 0) {
    const usedToday = await syncDailyCounter(db);
    if (usedToday >= cfg.maxDailyNationalBroadcasts) {
      return { broadcasted: false, reason: 'daily_cap_reached', count: 0 };
    }
  }

  // Deduplicate target collections (skip the source language already published)
  const targetLangs = cfg.enabledLanguages.filter((lang) => {
    if (lang === sourceLanguage) return false;
    const col = getCollectionForLang(lang);
    return col !== sourceCollection;
  });
  if (targetLangs.length === 0) {
    return { broadcasted: false, reason: 'no_other_enabled_languages', count: 0 };
  }

  const sourceHeadline = String(article.headlineEn || article.headlineLocal || '').trim();
  const sourceContent = String(article.contentEn || article.contentLocal || '').trim();
  const category = String(article.category || 'National').trim();

  // Handle 'en' directly if we already have verified English headline & content (0 extra AI tokens!)
  const allTranslations = {};
  const langsNeedingAI = [];
  for (const lang of targetLangs) {
    if (
      lang === 'en' &&
      isTargetLanguageScript(article.headlineEn || '', 'en') &&
      isTargetLanguageScript(article.contentEn || '', 'en')
    ) {
      allTranslations.en = {
        headline: cleanGenericHeadline(article.headlineEn),
        content: sanitizeGenericText(article.contentEn),
        category,
      };
    } else {
      langsNeedingAI.push(lang);
    }
  }

  const chunks = chunkArray(langsNeedingAI, MAX_LANGS_PER_AI_CALL);
  for (let i = 0; i < chunks.length; i++) {
    if (signal?.aborted) break;
    const chunk = chunks[i];
    const prompt = buildSeniorEditorBatchPrompt({
      headline: sourceHeadline,
      content: sourceContent,
      category,
      targetLanguages: chunk,
    });
    try {
      const rawReply = await callGeminiAPI(prompt, null, signal, { responseMimeType: 'application/json' });
      const parsedChunk = parseBatchTranslationResponse(rawReply, chunk);
      Object.assign(allTranslations, parsedChunk);
    } catch (err) {
      console.warn(`[NAT_BROADCAST] Chunk [${chunk.join(',')}] translation error:`, err?.message || err);
    }
    if (i < chunks.length - 1 && !signal?.aborted) {
      await new Promise((r) => setTimeout(r, cfg.broadcastCooldownMs));
    }
  }

  const translatedLangs = Object.keys(allTranslations);
  if (translatedLangs.length === 0) {
    return { broadcasted: false, reason: 'no_valid_translations', count: 0 };
  }

  const batch = db.batch();
  let writeCount = 0;
  for (const lang of translatedLangs) {
    const colName = getCollectionForLang(lang);
    const t = allTranslations[lang];
    const rep = getReporterForLanguage(lang) || basePayload.reporter || { id: 'ALFA_DESK', name: 'Alfa News Desk' };
    const docRef = db.collection(colName).doc(`nat_${lang}_${broadcastGroupId}`);

    const payload = {
      ...basePayload,
      headline: buildLocalizedTextMap(t.headline, article.headlineEn || sourceHeadline, lang),
      content: buildLocalizedTextMap(t.content, article.contentEn || sourceContent, lang),
      fullStory: buildLocalizedTextMap(t.content, article.contentEn || sourceContent, lang),
      category: t.category || category,
      categories: Array.from(new Set([t.category || category, category, 'National'])).filter(Boolean),
      district: 'General',
      state: 'National',
      stateCode: 'NATIONAL',
      mandal: null,
      location: 'National',
      language: lang,
      isGlobal: true,
      isNationalBroadcast: true,
      broadcastGroupId,
      pipelineHandled: true,
      approved: true,
      status: 'published',
      aiProcessed: true,
      reporter: { id: rep.id, name: rep.name },
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      publishedAt: admin.firestore.FieldValue.serverTimestamp(),
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    batch.set(docRef, payload);
    writeCount++;
  }

  if (writeCount > 0) {
    await batch.commit();
    seenBroadcastKeys.add(broadcastGroupId);
    if (seenBroadcastKeys.size > MAX_SEEN_BROADCAST_KEYS) {
      const oldest = seenBroadcastKeys.values().next().value;
      if (oldest) seenBroadcastKeys.delete(oldest);
    }
    await incrementDailyCounter(db, admin);
    console.log(`[NAT_BROADCAST] Broadcasted "${sourceHeadline.slice(0, 60)}" to ${writeCount} languages [${translatedLangs.join(',')}]`);
  }

  return { broadcasted: writeCount > 0, count: writeCount, languages: translatedLangs, broadcastGroupId };
}

function resetBroadcasterStateForTests() {
  cachedConfig = null;
  cachedConfigExpiresAt = 0;
  dailyState = { istDate: '', count: 0 };
  seenBroadcastKeys.clear();
}

module.exports = {
  DEFAULT_MULTI_STATE_CONFIG,
  loadMultiStateConfig,
  isNationalBroadcastCandidate,
  buildBroadcastGroupId,
  buildSeniorEditorBatchPrompt,
  parseBatchTranslationResponse,
  broadcastNationalArticleIfEligible,
  resetBroadcasterStateForTests,
};
