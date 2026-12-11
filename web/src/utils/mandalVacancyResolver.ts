export interface ActiveReporterAreaRecord {
  id?: string;
  role?: string | number | null;
  district?: string | null;
  state_district?: string | null;
  assignedMandal?: string | null;
  mandal?: string | null;
  mandalam?: string | null;
  selectedMandal?: string | null;
  suspended?: boolean | null;
  previouslyDowngraded?: boolean | null;
}

export interface VacantMandalResolution {
  targetMandal: string;
  userMandal: string | null;
  isNeighborMandal: boolean;
  userMandalOccupied: boolean;
}

const SUFFIX_PATTERN = /(మండలం|మండల|mandalam|mandal|tehsil|taluka|taluk|sub-division|subdivision)$/i;

/**
 * Normalizes a mandal / sub-district name for resilient Telugu & English comparison.
 * Strips zero-width joiners, punctuation, whitespace, and trailing "మండలం"/"mandal" suffixes.
 */
export function normalizeMandalName(raw?: string | null): string {
  if (!raw) return '';
  let cleaned = String(raw)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .toLowerCase();

  cleaned = cleaned.replace(SUFFIX_PATTERN, '').trim();
  cleaned = cleaned.replace(/[\s.\-_,()/]+/g, '');
  return cleaned;
}

export function areMandalNamesEquivalent(a?: string | null, b?: string | null): boolean {
  const na = normalizeMandalName(a);
  const nb = normalizeMandalName(b);
  if (!na || !nb) return false;
  return na === nb;
}

export function isActiveReporterRole(role: unknown): boolean {
  if (role === null || role === undefined) return false;
  if (typeof role === 'number') {
    return role === 2 || role === 3;
  }
  const normalized = String(role).trim().toUpperCase();
  return (
    normalized === 'REPORTER' ||
    normalized === 'STAFF_REPORTER' ||
    normalized === 'REGIONAL_INCHARGE' ||
    normalized === '2' ||
    normalized === '3'
  );
}

/**
 * Extracts normalized occupied mandal names from reporter records,
 * excluding suspended and previously downgraded reporters.
 */
export function extractActiveOccupiedMandals(
  reporters: ActiveReporterAreaRecord[]
): string[] {
  const occupied: string[] = [];
  const seen = new Set<string>();

  for (const rep of reporters) {
    if (!rep) continue;
    if (rep.suspended === true || rep.previouslyDowngraded === true) continue;
    if (rep.role !== undefined && rep.role !== null && !isActiveReporterRole(rep.role)) {
      continue;
    }

    const rawMandal = String(
      rep.assignedMandal || rep.mandal || rep.mandalam || rep.selectedMandal || ''
    ).trim();
    if (!rawMandal || rawMandal === 'N/A' || rawMandal === 'మండలం/పట్టణం') continue;

    const norm = normalizeMandalName(rawMandal);
    if (norm && !seen.has(norm)) {
      seen.add(norm);
      occupied.push(rawMandal);
    }
  }

  return occupied;
}

export function isMandalOccupied(
  mandal: string,
  occupiedMandals: string[]
): boolean {
  const targetNorm = normalizeMandalName(mandal);
  if (!targetNorm) return false;
  return occupiedMandals.some((occ) => normalizeMandalName(occ) === targetNorm);
}

/**
 * Resolves the best vacant mandal for the recruitment announcement:
 * 1. If the user's own mandal is known and has NO active reporter -> return that mandal.
 * 2. If the user's mandal already has a reporter -> search neighboring mandals
 *    (same constituency siblings first, then geographically adjacent mandals in the district list).
 * 3. If user's mandal is unknown -> return the first vacant mandal in the district.
 * 4. Returns null if every mandal in the district already has an active reporter.
 */
export function resolveVacantMandalInDistrict(params: {
  districtMandals: string[];
  occupiedMandals: string[];
  userMandal?: string | null;
  siblingMandals?: string[];
}): VacantMandalResolution | null {
  const cleanMandals = params.districtMandals
    .map((m) => String(m || '').trim())
    .filter((m) => m.length > 0 && m !== 'మండలం/పట్టణం');

  const trimmedUserMandal = (params.userMandal || '').trim();
  const userNorm = normalizeMandalName(trimmedUserMandal);

  // Match canonical spelling from districtMandals if available
  const matchedIndex = userNorm
    ? cleanMandals.findIndex((m) => normalizeMandalName(m) === userNorm)
    : -1;
  const canonicalUserMandal =
    matchedIndex >= 0 ? cleanMandals[matchedIndex] : trimmedUserMandal || null;

  // Step 1: Check user's own mandal first
  if (canonicalUserMandal) {
    const occupied = isMandalOccupied(canonicalUserMandal, params.occupiedMandals);
    if (!occupied) {
      return {
        targetMandal: canonicalUserMandal,
        userMandal: canonicalUserMandal,
        isNeighborMandal: false,
        userMandalOccupied: false,
      };
    }
  }

  // Step 2: User's mandal is occupied (or unknown) -> pick closest vacant neighboring mandal
  // 2a. Prefer vacant sibling mandals in the same constituency (if available)
  if (params.siblingMandals && params.siblingMandals.length > 0) {
    for (const sib of params.siblingMandals) {
      const sibTrim = String(sib || '').trim();
      if (!sibTrim) continue;
      if (userNorm && normalizeMandalName(sibTrim) === userNorm) continue;
      if (!isMandalOccupied(sibTrim, params.occupiedMandals)) {
        return {
          targetMandal: sibTrim,
          userMandal: canonicalUserMandal,
          isNeighborMandal: Boolean(canonicalUserMandal),
          userMandalOccupied: Boolean(canonicalUserMandal),
        };
      }
    }
  }

  if (cleanMandals.length === 0) {
    return null;
  }

  // 2b. Search outward from user's mandal index (adjacent entries in MANDAL_DATA are grouped by division/constituency)
  if (matchedIndex >= 0) {
    const maxOffset = Math.max(matchedIndex, cleanMandals.length - 1 - matchedIndex);
    for (let offset = 1; offset <= maxOffset; offset++) {
      const candidates = [matchedIndex + offset, matchedIndex - offset];
      for (const idx of candidates) {
        if (idx < 0 || idx >= cleanMandals.length) continue;
        const candidate = cleanMandals[idx];
        if (!isMandalOccupied(candidate, params.occupiedMandals)) {
          return {
            targetMandal: candidate,
            userMandal: canonicalUserMandal,
            isNeighborMandal: true,
            userMandalOccupied: true,
          };
        }
      }
    }
    return null;
  }

  // 2c. User mandal was not in this district's list or was empty -> pick first vacant mandal
  for (const candidate of cleanMandals) {
    if (userNorm && normalizeMandalName(candidate) === userNorm) continue;
    if (!isMandalOccupied(candidate, params.occupiedMandals)) {
      return {
        targetMandal: candidate,
        userMandal: canonicalUserMandal,
        isNeighborMandal: Boolean(canonicalUserMandal),
        userMandalOccupied: Boolean(canonicalUserMandal),
      };
    }
  }

  return null;
}

/**
 * Returns up to `maxCount` neighboring districts in the same state list
 * when every mandal in the user's district is already occupied.
 */
export function getAdjacentDistrictCandidates(
  stateDistricts: string[],
  currentDistrict: string,
  maxCount = 2
): string[] {
  if (!stateDistricts.length) return [];
  const normCurr = normalizeMandalName(currentDistrict);
  const idx = stateDistricts.findIndex((d) => normalizeMandalName(d) === normCurr);
  const result: string[] = [];

  if (idx >= 0) {
    const maxOffset = Math.max(idx, stateDistricts.length - 1 - idx);
    for (let offset = 1; offset <= maxOffset && result.length < maxCount; offset++) {
      if (idx + offset < stateDistricts.length) {
        result.push(stateDistricts[idx + offset]);
      }
      if (result.length < maxCount && idx - offset >= 0) {
        result.push(stateDistricts[idx - offset]);
      }
    }
  } else {
    for (const d of stateDistricts) {
      if (result.length >= maxCount) break;
      result.push(d);
    }
  }

  return result;
}

export type RecruitmentLangCode = 'te' | 'hi' | 'pa' | 'gu' | 'en';

export interface RecruitmentAdLocalizedCopy {
  lang: RecruitmentLangCode;
  topTag: string;
  loadingText: string;
  kicker: string;
  subHeadline: string;
  fallbackHeadline: string;
  bodyText: string;
  highlights: [string, string, string];
  ctaLabel: string;
  swipeHint: string;
  ariaLabel: string;
}

/**
 * Generates native-language editorial copy for the dynamic reporter recruitment card
 * based on the state's local language (AP/TS -> Telugu, UP/UK/HP -> Hindi, PB -> Punjabi, GJ -> Gujarati, GA/MN -> English).
 */
export function getRecruitmentAdCopy(params: {
  lang: RecruitmentLangCode;
  subDistrictLabel: string;
  districtDisplay?: string;
  targetMandal?: string;
  userMandal?: string;
  isNeighbor?: boolean;
}): RecruitmentAdLocalizedCopy {
  const {
    lang,
    subDistrictLabel,
    districtDisplay = '',
    targetMandal = '',
    userMandal = '',
    isNeighbor = false,
  } = params;

  const dist = districtDisplay.trim();
  const mandal = targetMandal.trim();
  const ownMandal = userMandal.trim();
  const sub = subDistrictLabel.trim();

  switch (lang) {
    case 'hi': {
      const subHi = sub || 'तहसील';
      const kicker =
        isNeighbor && dist
          ? `आपकी नजदीकी ${subHi} · ${dist} जिला`
          : dist
            ? `${dist} जिला · स्थानीय रिपोर्टर अवसर`
            : 'अल्फा न्यूज़ · स्थानीय रिपोर्टर अवसर';
      const subHeadline = `${subHi} के लिए रिपोर्टर चाहिए`;
      const fallbackHeadline = `आपकी ${subHi} के लिए रिपोर्टर चाहिए`;
      const bodyText = mandal
        ? isNeighbor && ownMandal
          ? `${ownMandal} के पास स्थित ${mandal} ${subHi} की ताज़ा स्थानीय खबरें, जनसमस्याएं और विकास की खबरें लोगों तक पहुँचाने के लिए इच्छुक रिपोर्टर चाहिए।`
          : `${dist ? `${dist} जिले की ` : ''}${mandal} ${subHi} की ताज़ा स्थानीय खबरें, जनसमस्याएं और विकास की खबरें लोगों तक पहुँचाने के लिए इच्छुक स्थानीय रिपोर्टर चाहिए।`
        : 'आपके क्षेत्र की ताज़ा स्थानीय खबरें, जनसमस्याएं और विकास की जानकारी लोगों तक पहुँचाने के लिए इच्छुक स्थानीय रिपोर्टर चाहिए।';
      return {
        lang: 'hi',
        topTag: 'विज्ञापन · संपादकीय डेस्क',
        loadingText: 'आपके क्षेत्र की जानकारी देखी जा रही है...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['प्रेस आईडी कार्ड', 'त्वरित समाचार प्रकाशन', 'संपादकीय सहयोग'],
        ctaLabel: 'अभी आवेदन करें',
        swipeHint: '↑ अगली खबर के लिए ऊपर स्वाइप करें',
        ariaLabel: mandal
          ? `${mandal} ${subHi} के लिए रिपोर्टर चाहिए - अभी आवेदन करें`
          : 'स्थानीय रिपोर्टर चाहिए - अभी आवेदन करें',
      };
    }

    case 'pa': {
      const subPa = sub || 'ਤਹਿਸੀਲ';
      const kicker =
        isNeighbor && dist
          ? `ਤੁਹਾਡੀ ਨੇੜਲੀ ${subPa} · ${dist} ਜ਼ਿਲ੍ਹਾ`
          : dist
            ? `${dist} ਜ਼ਿਲ੍ਹਾ · ਸਥਾਨਕ ਰਿਪੋਰਟਰ ਮੌਕਾ`
            : 'ਅਲਫ਼ਾ ਨਿਊਜ਼ · ਸਥਾਨਕ ਰਿਪੋਰਟਰ ਮੌਕਾ';
      const subHeadline = `${subPa} ਲਈ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ`;
      const fallbackHeadline = `ਤੁਹਾਡੀ ${subPa} ਲਈ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ`;
      const bodyText = mandal
        ? isNeighbor && ownMandal
          ? `${ownMandal} ਦੇ ਨੇੜੇ ${mandal} ${subPa} ਦੀਆਂ ਤਾਜ਼ਾ ਸਥਾਨਕ ਖ਼ਬਰਾਂ, ਲੋਕ ਸਮੱਸਿਆਵਾਂ ਅਤੇ ਵਿਕਾਸ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲੋਕਾਂ ਤੱਕ ਪਹੁੰਚਾਉਣ ਲਈ ਦਿਲਚਸਪੀ ਰੱਖਣ ਵਾਲੇ ਰਿਪੋਰਟਰ ਦੀ ਲੋੜ ਹੈ।`
          : `${dist ? `${dist} ਜ਼ਿਲ੍ਹੇ ਦੀ ` : ''}${mandal} ${subPa} ਦੀਆਂ ਤਾਜ਼ਾ ਸਥਾਨਕ ਖ਼ਬਰਾਂ, ਲੋਕ ਸਮੱਸਿਆਵਾਂ ਅਤੇ ਵਿਕਾਸ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲੋਕਾਂ ਤੱਕ ਪਹੁੰਚਾਉਣ ਲਈ ਦਿਲਚਸਪੀ ਰੱਖਣ ਵਾਲੇ ਸਥਾਨਕ ਰਿਪੋਰਟਰ ਦੀ ਲੋੜ ਹੈ।`
        : 'ਤੁਹਾਡੇ ਇਲਾਕੇ ਦੀਆਂ ਤਾਜ਼ਾ ਸਥਾਨਕ ਖ਼ਬਰਾਂ, ਲੋਕ ਸਮੱਸਿਆਵਾਂ ਅਤੇ ਵਿਕਾਸ ਦੀਆਂ ਖ਼ਬਰਾਂ ਲੋਕਾਂ ਤੱਕ ਪਹੁੰਚਾਉਣ ਲਈ ਸਥਾਨਕ ਰਿਪੋਰਟਰਾਂ ਦੀ ਲੋੜ ਹੈ।';
      return {
        lang: 'pa',
        topTag: 'ਇਸ਼ਤਿਹਾਰ · ਸੰਪਾਦਕੀ ਡੈਸਕ',
        loadingText: 'ਤੁਹਾਡੇ ਇਲਾਕੇ ਦੀ ਜਾਣਕਾਰੀ ਜਾਂਚੀ ਜਾ ਰਹੀ ਹੈ...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['ਪ੍ਰੈੱਸ ਆਈਡੀ ਕਾਰਡ', 'ਤੇਜ਼ ਖ਼ਬਰ ਪ੍ਰਕਾਸ਼ਨ', 'ਸੰਪਾਦਕੀ ਸਹਿਯੋਗ'],
        ctaLabel: 'ਹੁਣੇ ਅਪਲਾਈ ਕਰੋ',
        swipeHint: '↑ ਅਗਲੀ ਖ਼ਬਰ ਲਈ ਉੱਪਰ ਸਵਾਈਪ ਕਰੋ',
        ariaLabel: mandal
          ? `${mandal} ${subPa} ਲਈ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ - ਹੁਣੇ ਅਪਲਾਈ ਕਰੋ`
          : 'ਸਥਾਨਕ ਰਿਪੋਰਟਰ ਚਾਹੀਦਾ ਹੈ - ਹੁਣੇ ਅਪਲਾਈ ਕਰੋ',
      };
    }

    case 'gu': {
      const subGu = sub || 'તાલુકો';
      const kicker =
        isNeighbor && dist
          ? `તમારા નજીકનો ${subGu} · ${dist} જિલ્લો`
          : dist
            ? `${dist} જિલ્લો · સ્થાનિક રિપોર્ટર તક`
            : 'આલ્ફા ન્યૂઝ · સ્થાનિક રિપોર્ટર તક';
      const subHeadline = `${subGu} માટે રિપોર્ટર જોઈએ છે`;
      const fallbackHeadline = `તમારા ${subGu} માટે રિપોર્ટર જોઈએ છે`;
      const bodyText = mandal
        ? isNeighbor && ownMandal
          ? `${ownMandal} નજીકના ${mandal} ${subGu}ના તાજા સ્થાનિક સમાચાર, લોકપ્રશ્નો અને વિકાસના સમાચારો લોકો સુધી પહોંચાડવા માટે ઉત્સુક રિપોર્ટર જોઈએ છે.`
          : `${dist ? `${dist} જિલ્લાના ` : ''}${mandal} ${subGu}ના તાજા સ્થાનિક સમાચાર, લોકપ્રશ્નો અને વિકાસના સમાચારો લોકો સુધી પહોંચાડવા માટે ઉત્સુક સ્થાનિક રિપોર્ટર જોઈએ છે.`
        : 'તમારા વિસ્તારના તાજા સ્થાનિક સમાચાર, લોકપ્રશ્નો અને વિકાસના સમાચારો લોકો સુધી પહોંચાડવા માટે સ્થાનિક રિપોર્ટર જોઈએ છે.';
      return {
        lang: 'gu',
        topTag: 'જાહેરાત · સંપાદકીય ડેસ્ક',
        loadingText: 'તમારા વિસ્તારની વિગતો તપાસવામાં આવી રહી છે...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['પ્રેસ આઈડી કાર્ડ', 'ઝડપી સમાચાર પ્રકાશન', 'સંપાદકીય સહકાર'],
        ctaLabel: 'હમણાં અરજી કરો',
        swipeHint: '↑ આગળના સમાચાર માટે ઉપર સ્વાઇપ કરો',
        ariaLabel: mandal
          ? `${mandal} ${subGu} માટે રિપોર્ટર જોઈએ છે - હમણાં અરજી કરો`
          : 'સ્થાનિક રિપોર્ટર જોઈએ છે - હમણાં અરજી કરો',
      };
    }

    case 'en': {
      const subEn = sub || 'Area';
      const kicker =
        isNeighbor && dist
          ? `Nearby ${subEn} · ${dist} District`
          : dist
            ? `${dist} District · Local Reporter Opening`
            : 'Alfa News · Local Reporter Opening';
      const subHeadline = `Reporter Wanted for ${subEn}`;
      const fallbackHeadline = 'Local Reporters Wanted in Your Area';
      const bodyText = mandal
        ? isNeighbor && ownMandal
          ? `We are looking for a dedicated reporter to cover breaking local news, civic issues, and community updates across nearby ${mandal} ${subEn} (near ${ownMandal}).`
          : `We are looking for a dedicated local reporter to cover breaking local news, civic issues, and community updates across ${mandal} ${subEn}${dist ? `, ${dist} district` : ''}.`
        : 'We are looking for dedicated local reporters to cover breaking local news, civic issues, and community updates in your area.';
      return {
        lang: 'en',
        topTag: 'Announcement · Editorial Desk',
        loadingText: 'Checking local openings in your area...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['Press ID Card', 'Fast News Publishing', 'Editorial Support'],
        ctaLabel: 'Apply Now',
        swipeHint: '↑ Swipe up for next story',
        ariaLabel: mandal
          ? `Reporter wanted for ${mandal} ${subEn} - Apply Now`
          : 'Local reporters wanted - Apply Now',
      };
    }

    case 'te':
    default: {
      const subTe = sub || 'మండలం';
      const kicker =
        isNeighbor && dist
          ? `మీ సమీప ${subTe} · ${dist} జిల్లా`
          : dist
            ? `${dist} జిల్లా · స్థానిక విలేకరి అవకాశం`
            : 'ఆల్ఫా న్యూస్ · స్థానిక విలేకరి అవకాశం';
      const subHeadline = 'మండలానికి విలేకరి కావలెను';
      const fallbackHeadline = 'మీ మండలానికి విలేకరి కావలెను';
      const bodyText = mandal
        ? isNeighbor && ownMandal
          ? `${ownMandal} సమీపంలోని ${mandal} మండల పరిధిలో తాజా స్థానిక వార్తలు, ప్రజా సమస్యలు, అభివృద్ధి విశేషాలను ప్రజలకు చేరవేసేందుకు ఆసక్తి గల విలేకరి కావలెను.`
          : `${dist ? `${dist} జిల్లా ` : ''}${mandal} మండల పరిధిలోని తాజా స్థానిక వార్తలు, ప్రజా సమస్యలు, అభివృద్ధి విశేషాలను ప్రజలకు చేరవేసేందుకు ఆసక్తి గల స్థానిక విలేకరి కావలెను.`
        : 'మీ ప్రాంతంలోని తాజా స్థానిక వార్తలు, ప్రజా సమస్యలు, అభివృద్ధి విశేషాలను ప్రజలకు చేరవేసేందుకు ఆసక్తి గల స్థానిక విలేకరులు కావలెను.';
      return {
        lang: 'te',
        topTag: 'ప్రకటన · ఎడిటోరియల్ డెస్క్',
        loadingText: 'మీ ప్రాంత వివరాలను పరిశీలిస్తోంది...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['ప్రెస్ ఐడీ కార్డ్', 'వేగవంతమైన వార్తా ప్రచురణ', 'ఎడిటోరియల్ సహకారం'],
        ctaLabel: 'ఇప్పుడే అప్లై చేయండి',
        swipeHint: '↑ తదుపరి వార్త కోసం పైకి స్వైప్ చేయండి',
        ariaLabel: mandal
          ? `${mandal} మండలానికి విలేకరి కావలెను - ఇప్పుడే అప్లై చేయండి`
          : 'మండలాల వారీగా విలేకరులు కావలెను - ఇప్పుడే అప్లై చేయండి',
      };
    }
  }
}
