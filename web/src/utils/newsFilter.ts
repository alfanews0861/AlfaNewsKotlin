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
  'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు': ['నెల్లూరు', 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు', 'nellore', 'spsr nellore'],
  'తిరుపతి': ['తిరుపతి', 'తిరుమల', 'tirupati', 'tirumala'],
  'కర్నూలు': ['కర్నూలు', 'kurnool'],
  'కడప': ['కడప', 'వైఎస్ఆర్ కడప', 'వైఎస్సార్ కడప', 'kadapa', 'ysr kadapa'],
  'వైఎస్ఆర్ కడప': ['కడప', 'వైఎస్ఆర్ కడప', 'వైఎస్సార్ కడప', 'kadapa', 'ysr kadapa'],
  'వరంగల్': ['వరంగల్', 'warangal'],
  'హన్మకొండ': ['హన్మకొండ', 'హనుమకొండ', 'hanamkonda', 'hanumakonda'],
  'ఖమ్మం': ['ఖమ్మం', 'khammam'],
  'కరీంనగర్': ['కరీంనగర్', 'karimnagar'],
  'నిజామాబాద్': ['నిజామాబాద్', 'nizamabad'],
  'నల్గొండ': ['నల్గొండ', 'నల్లగొండ', 'nalgonda'],
  'మంచిర్యాల': ['మంచిర్యాల', 'mancherial'],
  'సిద్దిపేట': ['సిద్దిపేట', 'siddipet'],
  'సూర్యాపేట': ['సూర్యాపేట', 'suryapet'],
  'మహబూబ్ నగర్': ['మహబూబ్ నగర్', 'మహబూబ్‌నగర్', 'mahbubnagar', 'mahboobnagar'],
  'రంగారెడ్డి': ['రంగారెడ్డి', 'rangareddy', 'ranga reddy'],
  'మేడ్చల్ మల్కాజిగిరి': ['మేడ్చల్', 'మల్కాజిగిరి', 'మేడ్చల్ మల్కాజిగిరి', 'medchal'],
  'సంగారెడ్డి': ['సంగారెడ్డి', 'sangareddy'],
  'విజయనగరం': ['విజయనగరం', 'vizianagaram'],
  'శ్రీకాకుళం': ['శ్రీకాకుళం', 'srikakulam'],
  'అనంతపురం': ['అనంతపురం', 'anantapur', 'ananthapur'],
  'అనకాపల్లి': ['అనకాపల్లి', 'anakapalli'],
  'కాకినాడ': ['కాకినాడ', 'kakinada'],
  'తూర్పు గోదావరి': ['తూర్పు గోదావరి', 'రాజమండ్రి', 'రాజమహేంద్రవరం', 'east godavari', 'rajahmundry'],
  'పశ్చిమ గోదావరి': ['పశ్చిమ గోదావరి', 'భీమవరం', 'west godavari', 'bhimavaram'],
  'కోనసీమ': ['కోనసీమ', 'అమలాపురం', 'konaseema', 'amalapuram'],
  'ఏలూరు': ['ఏలూరు', 'eluru'],
  'కృష్ణా': ['కృష్ణా', 'మచిలీపట్నం', 'krishna', 'machilipatnam'],
  'ప్రకాశం': ['ప్రకాశం', 'ఒంగోలు', 'prakasam', 'ongole'],
  'మార్కాపురం': ['మార్కాపురం', 'markapur', 'markapuram'],
  'పోలవరం': ['పోలవరం', 'polavaram'],
  'మదనపల్లె': ['మదనపల్లె', 'మదనపల్లి', 'madanapalle', 'madanapalli'],
  'బాపట్ల': ['బాపట్ల', 'చీరాల', 'bapatla'],
  'పల్నాడు': ['పల్నాడు', 'నరసరావుపేట', 'palnadu'],
  'శ్రీ సత్యసాయి': ['శ్రీ సత్యసాయి', 'పుట్టపర్తి', 'sri sathya sai', 'puttaparthi'],
  'అన్నమయ్య': ['అన్నమయ్య', 'రాయచోటి', 'మదనపల్లె', 'annamayya', 'rayachoti'],
  'చిత్తూరు': ['చిత్తూరు', 'chittoor'],
  'నంద్యాల': ['నంద్యాల', 'nandyal'],
  'ఆదిలాబాద్': ['ఆదిలాబాద్', 'adilabad'],
  'భద్రాద్రి కొత్తగూడెం': ['భద్రాద్రి', 'కొత్తగూడెం', 'భద్రాచలం', 'bhadradri', 'kothagudem'],
  'జగిత్యాల': ['జగిత్యాల', 'jagtial'],
  'జనగాం': ['జనగాం', 'jangaon'],
  'జయశంకర్ భూపాలపల్లి': ['జయశంకర్', 'భూపాలపల్లి', 'bhupalpally'],
  'జోగులాంబ గద్వాల': ['జోగులాంబ', 'గద్వాల', 'gadwal'],
  'కామారెడ్డి': ['కామారెడ్డి', 'kamareddy'],
  'కుమ్రం భీమ్ ఆసిఫాబాద్': ['కుమ్రం భీమ్', 'ఆసిఫాబాద్', 'asifabad'],
  'మహబూబాబాద్': ['మహబూబాబాద్', 'mahabubabad'],
  'మెదక్': ['మెదక్', 'medak'],
  'ములుగు': ['ములుగు', 'mulugu'],
  'నాగర్ కర్నూల్': ['నాగర్ కర్నూల్', 'nagarkurnool'],
  'నారాయణపేట': ['నారాయణపేట', 'narayanpet'],
  'నిర్మల్': ['నిర్మల్', 'nirmal'],
  'పెద్దపల్లి': ['పెద్దపల్లి', 'రామగుండం', 'peddapalli'],
  'రాజన్న సిరిసిల్ల': ['రాజన్న సిరిసిల్ల', 'సిరిసిల్ల', 'sircilla'],
  'వికారాబాద్': ['వికారాబాద్', 'vikarabad'],
  'వనపర్తి': ['వనపర్తి', 'wanaparthy'],
  'యాదాద్రి భువనగిరి': ['యాదాద్రి', 'భువనగిరి', 'yadadri', 'bhuvanagiri'],
  'అల్లూరి సీతారామరాజు': ['అల్లూరి సీతారామరాజు', 'పాడేరు', 'అరకు', 'alluri', 'paderu', 'araku'],
  'పార్వతీపురం మన్యం': ['పార్వతీపురం మన్యం', 'పార్వతీపురం', 'మన్యం', 'parvathipuram'],
  ...getExpansionDistrictAliases(),
};

export function getDistrictAliases(district: string): string[] {
  const clean = district.trim().toLowerCase();
  const matchedKey = Object.keys(DISTRICT_ALIASES).find((k) =>
    k.toLowerCase() === clean ||
    DISTRICT_ALIASES[k].some((a) => a.toLowerCase() === clean) ||
    clean.includes(k.toLowerCase()) ||
    k.toLowerCase().includes(clean)
  );
  if (matchedKey && DISTRICT_ALIASES[matchedKey]) {
    return DISTRICT_ALIASES[matchedKey];
  }
  return [clean];
}

export function isDistrictMatch(postText: string | undefined | null, targetDistrict: string): boolean {
  if (!postText || !targetDistrict) return false;
  const pLower = postText.toLowerCase().trim();
  const tLower = targetDistrict.toLowerCase().trim();

  if (pLower === tLower || pLower.includes(tLower) || tLower.includes(pLower)) {
    return true;
  }

  const aliases = getDistrictAliases(targetDistrict);
  return aliases.some((a) => {
    const aLow = a.toLowerCase();
    return aLow.length >= 3 && (pLower === aLow || pLower.includes(aLow));
  });
}

export function isPostFromDistrict(post: NewsPost, targetDistrict: string): boolean {
  if (!post || !targetDistrict) return false;

  if (isDistrictMatch(post.district, targetDistrict)) return true;
  if (post.categories?.some((c) => isDistrictMatch(c, targetDistrict))) return true;
  if (isDistrictMatch(post.category, targetDistrict)) return true;
  if (isDistrictMatch(post.location, targetDistrict)) return true;

  const anyPost = post as any;
  if (isDistrictMatch(anyPost.reporterDistrict, targetDistrict)) return true;

  const headline = `${post.headline?.telugu || ''} ${post.headline?.english || ''} ${post.headline?.local || ''} ${post.headline?.hi || ''} ${post.headline?.pa || ''} ${post.headline?.gu || ''}`.toLowerCase();
  const aliases = getDistrictAliases(targetDistrict);
  return aliases.some((a) => a.length >= 3 && headline.includes(a.toLowerCase()));
}

const UNIVERSAL_COMMON_CATEGORY_KEYWORDS = [
  'national', 'జాతీయం', 'దేశ', 'ਦੇਸ਼', 'રાષ્ટ્રીય',
  'international', 'అంతర్జాతీయం', 'world', 'విదేశ', 'विदेश', 'ਵਿਦੇਸ਼', 'આંતરરાષ્ટ્રીય',
  'cinema', 'సినిమా', 'వినోదం', 'movie', 'entertainment', 'मनोरंजन', 'ਮਨੋਰੰਜਨ', 'મનોરંજન',
  'sports', 'క్రీడలు', 'స్పోర్ట్స్', 'cricket', 'खेल', 'ਖੇਡਾਂ', 'રમતગમત',
  'business', 'వ్యాపారం', 'బిజినెస్', 'व्यापार', 'ਕਾਰੋਬਾਰ', 'વ્યાપાર',
  'technology', 'టెక్నాలజీ', 'tech', 'तकनीक', 'ਤਕਨਾਲੋਜੀ', 'ટેકનોલોજી',
  'health', 'ఆరోగ్యం', 'स्वास्थ्य', 'ਸਿਹਤ', 'આરોગ્ય',
  'education', 'విద్య', 'ఉద్యోగాలు', 'jobs', 'शिक्षा', 'ਸਿੱਖਿਆ', 'શિક્ષણ',
  'devotional', 'భక్తి', 'ఆధ్యాత్మికం', 'धर्म', 'ਧਰਮ', 'ભક્તિ',
  'lifestyle', 'జీవనశైలి', 'లైఫ్ స్టైల్', 'लाइफस्टाइल', 'ਜੀਵਨਸ਼ੈਲੀ', 'લાઇફસ્ટાઇલ',
  'agriculture', 'వ్యవసాయం', 'कृषि', 'ਖੇਤੀਬਾੜੀ', 'ખેતી',
];

function isExplicitCommonCategoryPost(post: NewsPost): boolean {
  const catText = `${post.category || ''} ${(post.categories || []).join(' ')}`.toLowerCase();
  if (!catText.trim()) return false;
  return UNIVERSAL_COMMON_CATEGORY_KEYWORDS.some((kw) => catText.includes(kw.toLowerCase()));
}

/**
 * Resolves the state a post belongs to across all 9 states (returns null for truly national/universal posts).
 */
export function detectPostStateCode(post: NewsPost): StateCode | null {
  if (!post) return null;

  // 1. Explicit stateCode or state field
  const explicit = resolveStateCode(post.stateCode) || resolveStateCode(post.state);
  if (explicit) return explicit;

  // 2. Specific district field
  if (post.district) {
    const fromDistrict = resolveStateCode(post.district);
    if (fromDistrict) return fromDistrict;
  }

  // 3. Categories / category / location / mandal / tags
  const tagCandidates = [
    ...(post.categories || []),
    ...(Array.isArray((post as any).tags) ? (post as any).tags : []),
    ...(Array.isArray((post as any).keywords) ? (post as any).keywords : []),
    ...(Array.isArray((post as any).entities?.locations) ? (post as any).entities.locations : []),
    ...(Array.isArray((post as any).entities?.people) ? (post as any).entities.people : []),
    post.category || '',
    post.location || '',
    post.mandal || '',
  ];
  for (const tag of tagCandidates) {
    const resolved = resolveStateCode(tag);
    if (resolved) return resolved;
  }

  // 4. Headline & tags state-identifier check (before body text)
  const headlineAndTags = [
    post.headline?.telugu || '',
    post.headline?.english || '',
    post.headline?.local || '',
    post.headline?.hi || '',
    post.headline?.pa || '',
    post.headline?.gu || '',
    post.location || '',
    post.mandal || '',
    ...(Array.isArray((post as any).tags) ? (post as any).tags : []),
    ...(Array.isArray((post as any).entities?.locations) ? (post as any).entities.locations : []),
    ...(Array.isArray((post as any).entities?.people) ? (post as any).entities.people : []),
  ]
    .join(' ')
    .toLowerCase();

  // If this is explicitly a common universal category (National, Cinema, Sports, Business, etc.)
  // with NO explicit state/district field, allow it for everyone unless the headline explicitly belongs to a single state's politics/governance.
  const isCommonCategory = isExplicitCommonCategoryPost(post);

  const matchedHeadlineStates = new Set<StateCode>();
  for (const code of ALL_STATE_CODES) {
    const identifiers = EDITIONS[code].stateIdentifiers;
    if (identifiers.some((id) => headlineAndTags.includes(id.toLowerCase()))) {
      matchedHeadlineStates.add(code);
    }
  }
  if (matchedHeadlineStates.size === 1) {
    const soleState = Array.from(matchedHeadlineStates)[0];
    // For Cinema / Sports / National, don't block solely because a city name (like Hyderabad) appeared in headline unless it's state/politics/local
    if (!isCommonCategory) {
      return soleState;
    }
  }

  // 5. Content snippet check for state/political/general posts lacking explicit state/district
  if (!isCommonCategory) {
    const bodyText = `${post.content?.telugu || ''} ${post.content?.english || ''} ${post.content?.local || ''} ${post.content?.hi || ''} ${post.content?.pa || ''} ${post.content?.gu || ''}`
      .slice(0, 600)
      .toLowerCase();
    if (bodyText.trim()) {
      const matchedBodyStates = new Set<StateCode>();
      for (const code of ALL_STATE_CODES) {
        const identifiers = EDITIONS[code].stateIdentifiers;
        if (identifiers.some((id) => bodyText.includes(id.toLowerCase()))) {
          matchedBodyStates.add(code);
        }
      }
      if (matchedBodyStates.size === 1) {
        return Array.from(matchedBodyStates)[0];
      }
    }
  }

  return null;
}

export function isPostAllowedForState(post: NewsPost, targetState: StateCode): boolean {
  const postState = detectPostStateCode(post);
  return !postState || postState === targetState;
}

export function isPostFromState(post: NewsPost, targetState: StateCode): boolean {
  const detected = detectPostStateCode(post);
  if (detected === targetState) return true;
  // Also allow posts mentioning both states if explicitly checking a state tab
  const text = `${post.state || ''} ${post.stateCode || ''} ${post.district || ''} ${post.location || ''} ${post.headline?.telugu || ''} ${post.headline?.english || ''} ${post.headline?.local || ''}`.toLowerCase();
  return EDITIONS[targetState].stateIdentifiers.some((id) => text.includes(id.toLowerCase()));
}

export function isPostFromAp(post: NewsPost): boolean {
  return isPostFromState(post, 'AP');
}

export function isPostFromTs(post: NewsPost): boolean {
  return isPostFromState(post, 'TS');
}

/**
 * Filter posts by Selected Category or District with multi-keyword matching
 */
export function filterPostsByCategory(posts: NewsPost[], selectedKey: string): NewsPost[] {
  if (!selectedKey || selectedKey === 'all') return posts;

  const keyLower = selectedKey.toLowerCase().trim();

  // 1. Special Stories
  if (keyLower === 'స్పెషల్ స్టోరీస్' || keyLower === 'special-stories') {
    return posts.filter(
      (p) =>
        p.isSpecialStory === true ||
        p.webOnly === true ||
        p.category === 'స్పెషల్ స్టోరీస్' ||
        p.categories?.includes('స్పెషల్ స్టోరీస్')
    );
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

  // 5. All District News (జిల్లా వార్తలు)
  if (keyLower === 'జిల్లా వార్తలు' || keyLower === 'districts_menu' || keyLower === 'district-news') {
    return posts.filter(
      (p) =>
        Boolean(p.district) ||
        Boolean(p.location) ||
        Boolean(p.mandal) ||
        isPostFromAp(p) ||
        isPostFromTs(p) ||
        (p.category && (p.category.includes('జిల్లా') || p.category.includes('local') || p.category.includes('స్థానిక')))
    );
  }

  // 5. Standard Category Multi-Keyword Matching (All 5 Languages)
  const categoryKeywords: Record<string, string[]> = {
    'రాజకీయం': ['రాజకీయం', 'రాజకీయాలు', 'రాజకీయ', 'politics', 'political', 'రాకీయం', 'election', 'ఎన్నికలు', 'ప్రభుత్వం', 'మంత్రి', 'పాలన', 'కాంగ్రెస్', 'టిడిపి', 'వైసీపీ', 'బిజెపి', 'బిఆర్ఎస్', 'राजनीति', 'चुनाव', 'सरकार', 'ਰਾਜਨੀਤੀ', 'ચૂંટણી', 'રાજકારણ'],
    'రాజకీయాలు': ['రాజకీయం', 'రాజకీయాలు', 'రాజకీయ', 'politics', 'political', 'రాకీయం', 'election', 'ఎన్నికలు', 'ప్రభుత్వం', 'మంత్రి', 'పాలన', 'కాంగ్రెస్', 'టిడిపి', 'వైసీపీ', 'బిజెపి', 'బిఆర్ఎస్', 'राजनीति', 'चुनाव', 'सरकार', 'ਰਾਜਨੀਤੀ', 'ચૂંટણી', 'રાજકારણ'],
    'సినిమా': ['సినిమా', 'వినోదం', 'cinema', 'movie', 'entertainment', 'films', 'hero', 'trailer', 'ott', 'film', 'నటుడు', 'తారలు', 'मनोरंजन', 'सिनेमा', 'फ़िल्म', 'ਮਨੋਰੰਜਨ', 'ਮੂਵੀ', 'મનોરંજન', 'સિનેમા'],
    'వినోదం': ['సినిమా', 'వినోదం', 'cinema', 'movie', 'entertainment', 'films', 'hero', 'trailer', 'ott', 'film', 'నటుడు', 'తారలు', 'मनोरंजन', 'सिनेमा', 'फ़िल्म', 'ਮਨੋਰੰਜਨ', 'ਮੂਵੀ', 'મનોરંજન', 'સિનેમા'],
    'క్రీడలు': ['క్రీడలు', 'స్పోర్ట్స్', 'sports', 'cricket', 'ipl', 'football', 'మ్యాచ్', 'ట్రోఫీ', 'खेल', 'क्रिकेट', 'ਖੇਡਾਂ', 'ਰਮਤਗਮਤ', 'રમતગમત'],
    'స్పోర్ట్స్': ['క్రీడలు', 'స్పోర్ట్స్', 'sports', 'cricket', 'ipl', 'football', 'మ్యాచ్', 'ట్రోఫీ', 'खेल', 'क्रिकेट', 'ਖੇਡਾਂ', 'ਰਮਤਗਮਤ', 'રમતગમત'],
    'క్రైమ్': ['క్రైమ్', 'crime', 'accident', 'పోలీస్', 'police', 'కేసు', 'అరెస్ట్', 'अपराध', 'पुलिस', 'हादसा', 'ਅਪਰਾਧ', 'ਪੁਲਿਸ', 'ક્રાઇમ', 'પોલીસ'],
    'వ్యాపారం': ['వ్యాపారం', 'బిజినెస్', 'business', 'economy', 'stock', 'బంగారం', 'gold', 'మార్కెట్', 'ధరలు', 'व्यापार', 'बाज़ार', 'कारोबार', 'ਵਪਾਰ', 'વેપાર'],
    'బిజినెస్': ['వ్యాపారం', 'బిజినెస్', 'business', 'economy', 'stock', 'బంగారం', 'gold', 'మార్కెట్', 'ధరలు', 'व्यापार', 'बाज़ार', 'कारोबार', 'ਵਪਾਰ', 'વેપાર'],
    'టెక్నాలజీ': ['టెక్నాలజీ', 'technology', 'tech', 'ai', 'గ్యాడ్జెట్', 'స్మార్ట్‌ఫోన్', 'टेक्नोलॉजी', 'तकनीक', 'ਟੈਕਨਾਲੋਜੀ', 'ટેકનોલોજી'],
    'విద్య/ఉద్యోగాలు': ['విద్య', 'ఉద్యోగాలు', 'education', 'jobs', 'నోటిఫికేషన్', 'పరీక్ష', 'exam', 'शिक्षा', 'भर्ती', 'परीक्षा', 'ਸਿੱਖਿਆ', 'શિક્ષણ'],
    'విద్య': ['విద్య', 'ఉద్యోగాలు', 'education', 'jobs', 'నోటిఫికేషన్', 'పరీక్ష', 'exam', 'शिक्षा', 'भर्ती', 'परीक्षा', 'ਸਿੱਖਿਆ', 'શિક્ષણ'],
    'భక్తి': ['భక్తి', 'spiritual', 'devotion', 'ఆలయం', 'గుడి', 'పూజ', 'దేవుడు', 'ఆధ్యాత్మికం', 'भक्ति', 'धर्म', 'मंदिर', 'ਧਰਮ', 'ભક્તિ'],
    'వ్యవసాయం': ['వ్యవసాయం', 'agriculture', 'రైతు', 'పంట', 'వరి', 'సేద్యం', 'कृषि', 'किसान', 'खेती', 'ਖੇਤੀਬਾੜੀ', 'કૃષિ'],
    'ఆరోగ్యం': ['ఆరోగ్యం', 'health', 'వైద్యం', 'హాస్పిటల్', 'డాక్టర్', 'ఆస్పత్రి', 'स्वास्थ्य', 'सेहत', 'अस्पताल', 'ਸਿਹਤ', 'આરોગ્ય'],
    'జాతీయం': ['జాతీయం', 'national', 'భారత్', 'ఢిల్లీ', 'మోదీ', 'కేంద్రం', 'राष्ट्रीय', 'भारत', 'देश', 'नई दिल्ली', 'ਰਾਸ਼ਟਰੀ', 'ਭਾਰਤ', 'રાષ્ટ્રીય', 'ભારત'],
    'అంతర్జాతీయం': ['అంతర్జాతీయం', 'international', 'world', 'అమెరికా', 'గ్లోబల్', 'nri', 'अंतर्राष्ट्रीय', 'विश्व', 'दुनिया', 'ਅੰਤਰਰਾਸ਼ਟਰੀ', 'આંતરરાષ્ટ્રીય'],
    'జిల్లా వార్తలు': ['జిల్లా వార్త', 'జిల్లా', 'local', 'స్థానిక', 'जिला', 'स्थानीय', 'ज़िला', 'જિલ્લા'],
    'జిల్లా వార్త': ['జిల్లా వార్త', 'జిల్లా', 'local', 'స్థానిక', 'जिला', 'स्थानीय', 'ज़िला', 'જિલ્લા'],
  };

  const matchedKeywords = categoryKeywords[selectedKey] || [keyLower];

  return posts.filter((p) => {
    const pCat = (p.category || '').toLowerCase();
    const pCats = (p.categories || []).map((c) => c.toLowerCase());
    const hLine = `${p.headline?.telugu || ''} ${p.headline?.hi || ''} ${p.headline?.pa || ''} ${p.headline?.gu || ''} ${p.headline?.local || ''} ${p.headline?.english || ''}`.toLowerCase();
    const cLine = `${p.content?.telugu || ''} ${p.content?.hi || ''} ${p.content?.pa || ''} ${p.content?.gu || ''} ${p.content?.local || ''} ${p.content?.english || ''} ${p.fullStory?.telugu || ''} ${p.fullStory?.hi || ''} ${p.fullStory?.pa || ''} ${p.fullStory?.gu || ''} ${p.fullStory?.local || ''}`.toLowerCase();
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
