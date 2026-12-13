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

const TELUGU_VOWELS: Record<string, string> = {
  'అ': 'a', 'ఆ': 'a', 'ఇ': 'i', 'ఈ': 'i', 'ఉ': 'u', 'ఊ': 'u', 'ఋ': 'ru',
  'ఎ': 'e', 'ఏ': 'e', 'ఐ': 'ai', 'ఒ': 'o', 'ఓ': 'o', 'ఔ': 'au',
};

const TELUGU_CONSONANTS: Record<string, string> = {
  'క': 'k', 'ఖ': 'kh', 'గ': 'g', 'ఘ': 'gh', 'ఙ': 'n',
  'చ': 'ch', 'ఛ': 'ch', 'జ': 'j', 'ఝ': 'jh', 'ఞ': 'n',
  'ట': 't', 'ఠ': 'th', 'డ': 'd', 'ఢ': 'dh', 'ణ': 'n',
  'త': 't', 'థ': 'th', 'ద': 'd', 'ధ': 'dh', 'న': 'n',
  'ప': 'p', 'ఫ': 'ph', 'బ': 'b', 'భ': 'bh', 'మ': 'm',
  'య': 'y', 'ర': 'r', 'ఱ': 'r', 'ల': 'l', 'ళ': 'l', 'వ': 'v',
  'శ': 'sh', 'ష': 'sh', 'స': 's', 'హ': 'h',
};

const TELUGU_MATRAS: Record<string, string> = {
  'ా': 'a', 'ి': 'i', 'ీ': 'i', 'ు': 'u', 'ూ': 'u', 'ృ': 'ru',
  'ె': 'e', 'ే': 'e', 'ై': 'ai', 'ొ': 'o', 'ో': 'o', 'ౌ': 'au',
};

const DEVANAGARI_MAP: Record<string, string> = {
  'अ': 'a', 'आ': 'a', 'इ': 'i', 'ई': 'i', 'उ': 'u', 'ऊ': 'u', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'च': 'ch', 'छ': 'ch', 'ज': 'j', 'झ': 'jh',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
  'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
  'ा': 'a', 'ि': 'i', 'ी': 'i', 'ु': 'u', 'ू': 'u', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au',
  'ं': 'n', 'ँ': 'n', '्': '',
};

const GURMUKHI_MAP: Record<string, string> = {
  'ਅ': 'a', 'ਆ': 'a', 'ਇ': 'i', 'ਈ': 'i', 'ਉ': 'u', 'ਊ': 'u', 'ਏ': 'e', 'ਐ': 'ai', 'ਓ': 'o', 'ਔ': 'au',
  'ਕ': 'k', 'ਖ': 'kh', 'ਗ': 'g', 'ਘ': 'gh', 'ਚ': 'ch', 'ਛ': 'ch', 'ਜ': 'j', 'ਝ': 'jh',
  'ਟ': 't', 'ਠ': 'th', 'ਡ': 'd', 'ਢ': 'dh', 'ਣ': 'n', 'ਤ': 't', 'ਥ': 'th', 'ਦ': 'd', 'ਧ': 'dh', 'ਨ': 'n',
  'ਪ': 'p', 'ਫ': 'ph', 'ਬ': 'b', 'ਭ': 'bh', 'ਮ': 'm', 'ਯ': 'y', 'ਰ': 'r', 'ਲ': 'l', 'ਵ': 'v', 'ਸ': 's', 'ਹ': 'h',
  'ਾ': 'a', 'ਿ': 'i', 'ੀ': 'i', 'ੁ': 'u', 'ੂ': 'u', 'ੇ': 'e', 'ੈ': 'ai', 'ੋ': 'o', 'ੌ': 'au',
  'ਂ': 'n', 'ੰ': 'n', '੍': '',
};

const GUJARATI_MAP: Record<string, string> = {
  'અ': 'a', 'આ': 'a', 'ઇ': 'i', 'ઈ': 'i', 'ઉ': 'u', 'ઊ': 'u', 'એ': 'e', 'ઐ': 'ai', 'ઓ': 'o', 'ઔ': 'au',
  'ક': 'k', 'ખ': 'kh', 'ગ': 'g', 'ઘ': 'gh', 'ચ': 'ch', 'છ': 'ch', 'જ': 'j', 'ઝ': 'jh',
  'ટ': 't', 'ઠ': 'th', 'ડ': 'd', 'ઢ': 'dh', 'ણ': 'n', 'ત': 't', 'થ': 'th', 'દ': 'd', 'ધ': 'dh', 'ન': 'n',
  'પ': 'p', 'ફ': 'ph', 'બ': 'b', 'ભ': 'bh', 'મ': 'm', 'ય': 'y', 'ર': 'r', 'લ': 'l', 'ળ': 'l', 'વ': 'v',
  'શ': 'sh', 'ષ': 'sh', 'સ': 's', 'હ': 'h',
  'ા': 'a', 'િ': 'i', 'ી': 'i', 'ુ': 'u', 'ૂ': 'u', 'ે': 'e', 'ૈ': 'ai', 'ો': 'o', 'ૌ': 'au',
  'ં': 'n', '્': '',
};

/**
 * Deterministically transliterates Telugu / Devanagari / Gurmukhi / Gujarati script into lowercase Latin
 * so English reverse-geocoded place names (e.g. "Nellore", "Chejerla", "Kovur") match canonical Telugu/native mandals.
 */
export function transliterateIndicToLatin(input: string): string {
  if (!input) return '';
  const chars = Array.from(input.replace(/[\u200B-\u200D\uFEFF]/g, ''));
  let out = '';

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (TELUGU_CONSONANTS[ch]) {
      out += TELUGU_CONSONANTS[ch];
      if (next === '్') {
        i++; // skip virama
      } else if (next && TELUGU_MATRAS[next]) {
        out += TELUGU_MATRAS[next];
        i++;
      } else {
        out += 'a';
      }
      continue;
    }
    if (TELUGU_VOWELS[ch]) {
      out += TELUGU_VOWELS[ch];
      continue;
    }
    if (TELUGU_MATRAS[ch]) {
      out += TELUGU_MATRAS[ch];
      continue;
    }
    if (ch === 'ం' || ch === 'ఁ') {
      out += 'n';
      continue;
    }
    if (ch === 'ః') {
      out += 'h';
      continue;
    }
    if (ch === '్') continue;

    if (DEVANAGARI_MAP[ch] !== undefined) {
      out += DEVANAGARI_MAP[ch];
      continue;
    }
    if (GURMUKHI_MAP[ch] !== undefined) {
      out += GURMUKHI_MAP[ch];
      continue;
    }
    if (GUJARATI_MAP[ch] !== undefined) {
      out += GUJARATI_MAP[ch];
      continue;
    }

    out += ch.toLowerCase();
  }

  return out;
}

type AreaQualifier = 'urban' | 'rural' | 'east' | 'west' | 'north' | 'south' | 'central';

const GEO_ADMIN_NOISE =
  /\b(municipal corporation|municipality|corporation|mandalam|mandal|tehsil|taluka|taluk|sub-division|subdivision|district|division|block|tahsil|urban local body|gram panchayat)\b|(మండలం|మండల|జిల్లా|మున్సిపాలిటీ|నగరపాలక సంస్థ|తహసీల్|తాలూకా|तहसील|जिला|ਤਹਿਸੀਲ|ਜ਼ਿਲ੍ਹਾ|તાલુકો|જિલ્લો)/gi;

const QUALIFIER_PATTERNS: Array<{ qualifier: AreaQualifier; pattern: RegExp }> = [
  { qualifier: 'rural', pattern: /(\brural\b|రూరల్|గ్రామీణ|ग्रामीण|ਗ੍ਰਾਮੀਣ|ગ્રામીણ)/gi },
  { qualifier: 'urban', pattern: /(\burban\b|\bsadar\b|అర్బన్|నగర|शहरी|सदर|ਸ਼ਹਿਰੀ|શહેરી)/gi },
  { qualifier: 'central', pattern: /(\bcentral\b|సెంట్రల్|మధ్య|मध्य)/gi },
  { qualifier: 'east', pattern: /(\beast\b|తూర్పు|पूर्व|ਪੂਰਬ|પૂર્વ)/gi },
  { qualifier: 'west', pattern: /(\bwest\b|పశ్చిమ|पश्चिम|ਪੱਛਮ|પશ્ચિમ)/gi },
  { qualifier: 'north', pattern: /(\bnorth\b|ఉత్తర|उत्तर|ਉੱਤਰ|ઉત્તર)/gi },
  { qualifier: 'south', pattern: /(\bsouth\b|దక్షిణ|दक्षिण|ਦੱਖਣ|દક્ષિણ)/gi },
];

function extractBaseAndQualifier(raw: string): {
  baseRaw: string;
  qualifier: AreaQualifier | null;
} {
  let working = String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[(),._/\-]+/g, ' ')
    .replace(GEO_ADMIN_NOISE, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let qualifier: AreaQualifier | null = null;
  for (const { qualifier: q, pattern } of QUALIFIER_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(working)) {
      qualifier = q;
      pattern.lastIndex = 0;
      working = working.replace(pattern, ' ').replace(/\s+/g, ' ').trim();
      break;
    }
  }

  return { baseRaw: working, qualifier };
}

/**
 * Produces a script-agnostic consonant skeleton so English spellings ("Nellore", "Kovur", "Chejerla", "Buchireddypalem")
 * match Telugu spellings ("నెల్లూరు", "కోవూరు", "చేజర్ల", "బుచ్చిరెడ్డిపాలెం") accurately.
 */
export function toPhoneticSkeleton(raw?: string | null): string {
  if (!raw) return '';
  let latin = transliterateIndicToLatin(String(raw)).toLowerCase();
  latin = latin.replace(/[^a-z]/g, '');
  if (!latin) return '';

  // Normalize common Indian English / Telugu phonetic variants
  latin = latin
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c(?!h)/g, 'k')
    .replace(/ch/g, 'c')
    .replace(/ph/g, 'p')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/jh/g, 'j')
    .replace(/sh/g, 's')
    .replace(/zh/g, 'l')
    .replace(/x/g, 'ks')
    .replace(/q/g, 'k')
    .replace(/w/g, 'v')
    .replace(/z/g, 'j')
    .replace(/y/g, 'i')
    .replace(/m$/g, 'n');

  // Collapse repeated letters (e.g. "ll" -> "l", "dd" -> "d", "oo" -> "o")
  latin = latin.replace(/(.)\1+/g, '$1');

  // Keep leading vowel (if any) and strip internal/trailing vowels
  const first = latin[0];
  const rest = latin.slice(1).replace(/[aeiou]/g, '');
  const skeleton = (first + rest).replace(/(.)\1+/g, '$1');
  return skeleton;
}

/**
 * Matches reverse-geocoded Nominatim address fields (in Telugu, English, Hindi, Punjabi, or Gujarati)
 * to the canonical mandal/tehsil/taluka name within a district's mandal list.
 *
 * Example:
 * - "Nellore" / "Nellore Urban" -> "నెల్లూరు అర్బన్"
 * - "Nellore Rural" -> "నెల్లూరు రూరల్"
 * - "Chejerla" -> "చేజర్ల"
 * - "Kovur" -> "కోవూరు"
 */
export function matchGeoAddressToMandal(params: {
  districtMandals: string[];
  geoCandidates: Array<string | null | undefined>;
}): string | null {
  const cleanMandals = params.districtMandals
    .map((m) => String(m || '').trim())
    .filter((m) => m.length > 0 && m !== 'మండలం/పట్టణం');

  if (cleanMandals.length === 0) return null;

  const indexedMandals = cleanMandals.map((name) => {
    const norm = normalizeMandalName(name);
    const { baseRaw, qualifier } = extractBaseAndQualifier(name);
    const baseNorm = normalizeMandalName(baseRaw);
    const baseSkeleton = toPhoneticSkeleton(baseRaw);
    const fullSkeleton = toPhoneticSkeleton(name);
    return { name, norm, baseNorm, baseSkeleton, fullSkeleton, qualifier };
  });

  const cleanCandidates = params.geoCandidates
    .map((c) => String(c || '').trim())
    .filter((c) => c.length >= 2);

  for (const candidate of cleanCandidates) {
    const candNorm = normalizeMandalName(candidate);
    const { baseRaw, qualifier } = extractBaseAndQualifier(candidate);
    const candBaseNorm = normalizeMandalName(baseRaw);
    const candBaseSkel = toPhoneticSkeleton(baseRaw);
    const candFullSkel = toPhoneticSkeleton(candidate);

    // 1. Exact normalized match (same script, e.g. "చేజర్ల" === "చేజర్ల" or "Mohanlalganj" === "Mohanlalganj")
    if (candNorm) {
      const exact = indexedMandals.find((m) => m.norm === candNorm);
      if (exact) return exact.name;
    }

    // 2. Exact full phonetic skeleton match when qualifier matches (e.g. "Nellore Rural" -> "నెల్లూరు రూరల్")
    if (candBaseSkel.length >= 3) {
      const baseMatches = indexedMandals.filter(
        (m) =>
          (candBaseNorm && m.baseNorm === candBaseNorm) ||
          (m.baseSkeleton.length >= 3 && m.baseSkeleton === candBaseSkel)
      );

      if (baseMatches.length > 0) {
        if (qualifier) {
          const exactQual = baseMatches.find((m) => m.qualifier === qualifier);
          if (exactQual) return exactQual.name;
        } else {
          // Bare city/mandal name (e.g. "Nellore"): prefer exact bare mandal, then Urban/Central, then first non-rural
          const bare = baseMatches.find((m) => m.qualifier === null);
          if (bare) return bare.name;
          const urban = baseMatches.find((m) => m.qualifier === 'urban');
          if (urban) return urban.name;
          const central = baseMatches.find((m) => m.qualifier === 'central');
          if (central) return central.name;
          const nonRural = baseMatches.find((m) => m.qualifier !== 'rural');
          if (nonRural) return nonRural.name;
        }
        return baseMatches[0].name;
      }
    }

    // 3. Exact full skeleton fallback (e.g. multi-word names without recognized qualifiers)
    if (candFullSkel.length >= 4) {
      const fullMatch = indexedMandals.find((m) => m.fullSkeleton === candFullSkel);
      if (fullMatch) return fullMatch.name;
    }

    // 4. Conservative containment fallback for longer names (min 5 chars to avoid false positives)
    if (candBaseSkel.length >= 5) {
      const contained = indexedMandals.filter(
        (m) =>
          m.baseSkeleton.length >= 5 &&
          (candBaseSkel.includes(m.baseSkeleton) || m.baseSkeleton.includes(candBaseSkel))
      );
      if (contained.length === 1) {
        return contained[0].name;
      }
      if (contained.length > 1 && qualifier) {
        const qualMatch = contained.find((m) => m.qualifier === qualifier);
        if (qualMatch) return qualMatch.name;
      }
    }
  }

  return null;
}

/**
 * Matches reverse-geocoded district candidates (e.g. "Sri Potti Sriramulu Nellore", "Nellore", "Guntur")
 * against a state's canonical district list using alias check + phonetic skeleton fallback.
 */
export function matchGeoDistrict(params: {
  stateDistricts: string[];
  geoDistrictCandidates: Array<string | null | undefined>;
  isDistrictAliasMatch?: (candidate: string, canonicalDistrict: string) => boolean;
}): string | null {
  const cleanCandidates = params.geoDistrictCandidates
    .map((c) => String(c || '').trim())
    .filter((c) => c.length >= 2);

  if (cleanCandidates.length === 0 || params.stateDistricts.length === 0) return null;

  // Pass 1: Alias / direct substring match via DISTRICT_ALIASES
  if (params.isDistrictAliasMatch) {
    for (const cand of cleanCandidates) {
      const matched = params.stateDistricts.find((dist) =>
        params.isDistrictAliasMatch!(cand, dist)
      );
      if (matched) return matched;
    }
  }

  // Pass 2: Phonetic skeleton match (handles English/Telugu spelling differences and multi-word district names)
  for (const cand of cleanCandidates) {
    const { baseRaw } = extractBaseAndQualifier(cand);
    const candSkel = toPhoneticSkeleton(baseRaw);
    if (candSkel.length < 3) continue;

    const exact = params.stateDistricts.find((dist) => {
      const distBase = extractBaseAndQualifier(dist).baseRaw;
      const distSkel = toPhoneticSkeleton(distBase);
      if (distSkel === candSkel) return true;

      // Check individual word tokens (e.g. "Nellore" -> "nlr" matches "నెల్లూరు" inside "శ్రీ పొట్టి శ్రీరాములు నెల్లూరు")
      const distTokenSkels = distBase
        .split(/\s+/)
        .map((t) => toPhoneticSkeleton(t))
        .filter((s) => s.length >= 3);
      if (distTokenSkels.includes(candSkel)) return true;

      return (
        distSkel.length >= 4 &&
        candSkel.length >= 4 &&
        (candSkel.includes(distSkel) || distSkel.includes(candSkel))
      );
    });
    if (exact) return exact;
  }

  return null;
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

export type RecruitmentLangCode =
  | 'te' | 'hi' | 'pa' | 'gu' | 'en'
  | 'ta' | 'kn' | 'ml' | 'mr' | 'bn' | 'or' | 'as' | 'ur';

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
 * across all 13 Pan-India languages (36 states & UTs).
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

    case 'ta': {
      const subTa = sub || 'வட்டம்';
      const kicker =
        isNeighbor && dist
          ? `உங்கள் அருகிலுள்ள ${subTa} · ${dist} மாவட்டம்`
          : dist
            ? `${dist} மாவட்டம் · உள்ளூர் செய்தியாளர் வாய்ப்பு`
            : 'ஆல்பா நியூஸ் · உள்ளூர் செய்தியாளர் வாய்ப்பு';
      const subHeadline = `${subTa} செய்தியாளர் தேவை`;
      const fallbackHeadline = `உங்கள் ${subTa} பகுதிக்கு செய்தியாளர் தேவை`;
      const bodyText = mandal
        ? `${dist ? `${dist} மாவட்ட ` : ''}${mandal} ${subTa} பகுதியின் உடனுக்குடன் உள்ளூர் செய்திகள், மக்கள் பிரச்சனைகள் மற்றும் வளர்ச்சித் தகவல்களை வழங்க ஆர்வமுள்ள உள்ளூர் செய்தியாளர் தேவை.`
        : 'உங்கள் பகுதியின் உள்ளூர் செய்திகள் மற்றும் மக்கள் பிரச்சனைகளை வழங்க ஆர்வமுள்ள உள்ளூர் செய்தியாளர்கள் தேவை.';
      return {
        lang: 'ta',
        topTag: 'அறிவிப்பு · ஆசிரியர் குழு',
        loadingText: 'உங்கள் பகுதி விவரங்களை சரிபார்க்கிறது...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['பிரஸ் ஐடி கார்டு', 'விரைவான செய்தி வெளியீடு', 'ஆசிரியர் குழு ஆதரவு'],
        ctaLabel: 'இப்போதே விண்ணப்பிக்கவும்',
        swipeHint: '↑ அடுத்த செய்திக்கு மேல்நோக்கி ஸ்வைப் செய்க',
        ariaLabel: mandal ? `${mandal} செய்தியாளர் தேவை` : 'உள்ளூர் செய்தியாளர் தேவை',
      };
    }

    case 'kn': {
      const subKn = sub || 'ತಾಲೂಕು';
      const kicker =
        isNeighbor && dist
          ? `ನಿಮ್ಮ ಸಮೀಪದ ${subKn} · ${dist} ಜಿಲ್ಲೆ`
          : dist
            ? `${dist} ಜಿಲ್ಲೆ · ಸ್ಥಳೀಯ ವರದಿಗಾರ ಅವಕಾಶ`
            : 'ಆಲ್ಫಾ ನ್ಯೂಸ್ · ಸ್ಥಳೀಯ ವರದಿಗಾರ ಅವಕಾಶ';
      const subHeadline = `${subKn} ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ`;
      const fallbackHeadline = `ನಿಮ್ಮ ${subKn} ಪ್ರದೇಶಕ್ಕೆ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ`;
      const bodyText = mandal
        ? `${dist ? `${dist} ಜಿಲ್ಲೆಯ ` : ''}${mandal} ${subKn} ವ್ಯಾಪ್ತಿಯ ತಾಜಾ ಸ್ಥಳೀಯ ಸುದ್ದಿಗಳು, ಜನಸಮಸ್ಯೆಗಳು ಮತ್ತು ಅಭಿವೃದ್ಧಿ ಮಾಹಿತಿಯನ್ನು ತಲುಪಿಸಲು ಆಸಕ್ತ ಸ್ಥಳೀಯ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ.`
        : 'ನಿಮ್ಮ ಪ್ರದೇಶದ ತಾಜಾ ಸ್ಥಳೀಯ ಸುದ್ದಿಗಳು ಮತ್ತು ಜನಸಮಸ್ಯೆಗಳನ್ನು ತಲುಪಿಸಲು ಆಸಕ್ತ ಸ್ಥಳೀಯ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ.';
      return {
        lang: 'kn',
        topTag: 'ಪ್ರಕಟಣೆ · ಸಂಪಾದಕೀಯ ತಂಡ',
        loadingText: 'ನಿಮ್ಮ ಪ್ರದೇಶದ ವಿವರಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['ಪ್ರೆಸ್ ಐಡಿ ಕಾರ್ಡ್', 'ವೇಗದ ಸುದ್ದಿ ಪ್ರಕಟಣೆ', 'ಸಂಪಾದಕೀಯ ಬೆಂಬಲ'],
        ctaLabel: 'ಈಗಲೇ ಅರ್ಜಿ ಸಲ್ಲಿಸಿ',
        swipeHint: '↑ ಮುಂದಿನ ಸುದ್ದಿಗಾಗಿ ಮೇಲೆ ಸ್ವೈಪ್ ಮಾಡಿ',
        ariaLabel: mandal ? `${mandal} ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ` : 'ಸ್ಥಳೀಯ ವರದಿಗಾರರು ಬೇಕಾಗಿದ್ದಾರೆ',
      };
    }

    case 'ml': {
      const subMl = sub || 'താലൂക്ക്';
      const kicker =
        isNeighbor && dist
          ? `നിങ്ങളുടെ സമീപ ${subMl} · ${dist} ജില്ല`
          : dist
            ? `${dist} ജില്ല · പ്രാദേശിക റിപ്പോർട്ടർ അവസരം`
            : 'ആൽഫ ന്യൂസ് · പ്രാദേശിക റിപ്പോർട്ടർ അവസരം';
      const subHeadline = `${subMl} റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്`;
      const fallbackHeadline = `നിങ്ങളുടെ ${subMl} മേഖലയിൽ റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്`;
      const bodyText = mandal
        ? `${dist ? `${dist} ജില്ലയിലെ ` : ''}${mandal} ${subMl} പ്രദേശത്തെ ഏറ്റവും പുതിയ പ്രാദേശിക വാർത്തകളും പൊതുജന പ്രശ്നങ്ങളും റിപ്പോർട്ട് ചെയ്യാൻ താൽപ്പര്യമുള്ള പ്രാദേശിക റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്.`
        : 'നിങ്ങളുടെ പ്രദേശത്തെ പ്രാദേശിക വാർത്തകളും പൊതുജന പ്രശ്നങ്ങളും റിപ്പോർട്ട് ചെയ്യാൻ താൽപ്പര്യമുള്ള പ്രാദേശിക റിപ്പോർട്ടർമാരെ ആവശ്യമുണ്ട്.';
      return {
        lang: 'ml',
        topTag: 'അറിയിപ്പ് · എഡിറ്റോറിയൽ ഡെസ്ക്',
        loadingText: 'നിങ്ങളുടെ പ്രദേശത്തെ വിവരങ്ങൾ പരിശോധിക്കുന്നു...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['പ്രസ് ഐഡി കാർഡ്', 'വേഗത്തിലുള്ള വാർത്താ പ്രസിദ്ധീകരണം', 'എഡിറ്റോറിയൽ പിന്തുണ'],
        ctaLabel: 'ഇപ്പോൾ അപേക്ഷിക്കുക',
        swipeHint: '↑ അടുത്ത വാർത്തയ്ക്കായി മുകളിലേക്ക് സ്വൈപ്പ് ചെയ്യുക',
        ariaLabel: mandal ? `${mandal} റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്` : 'പ്രാദേശിക റിപ്പോർട്ടറെ ആവശ്യമുണ്ട്',
      };
    }

    case 'mr': {
      const subMr = sub || 'तालुका';
      const kicker =
        isNeighbor && dist
          ? `तुमच्या जवळील ${subMr} · ${dist} जिल्हा`
          : dist
            ? `${dist} जिल्हा · स्थानिक प्रतिनिधी संधी`
            : 'अल्फा न्यूज · स्थानिक प्रतिनिधी संधी';
      const subHeadline = `${subMr} प्रतिनिधी हवे आहेत`;
      const fallbackHeadline = `तुमच्या ${subMr} साठी प्रतिनिधी हवे आहेत`;
      const bodyText = mandal
        ? `${dist ? `${dist} जिल्ह्यातील ` : ''}${mandal} ${subMr} परिसरातील ताज्या स्थानिक बातम्या, जनसमस्या आणि विकासकामे लोकांपर्यंत पोहोचवण्यासाठी इच्छुक स्थानिक प्रतिनिधी हवे आहेत.`
        : 'तुमच्या परिसरातील ताज्या स्थानिक बातम्या आणि जनसमस्या लोकांपर्यंत पोहोचवण्यासाठी स्थानिक प्रतिनिधी हवे आहेत.';
      return {
        lang: 'mr',
        topTag: 'जाहिरात · संपादकीय डेस्क',
        loadingText: 'तुमच्या परिसराची माहिती तपासली जात आहे...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['प्रेस आयडी कार्ड', 'जलद बातमी प्रकाशन', 'संपादकीय सहकार्य'],
        ctaLabel: 'आत्ताच अर्ज करा',
        swipeHint: '↑ पुढील बातमीसाठी वर स्वाइप करा',
        ariaLabel: mandal ? `${mandal} प्रतिनिधी हवे आहेत` : 'स्थानिक प्रतिनिधी हवे आहेत',
      };
    }

    case 'bn': {
      const subBn = sub || 'মহকুমা';
      const kicker =
        isNeighbor && dist
          ? `আপনার কাছের ${subBn} · ${dist} জেলা`
          : dist
            ? `${dist} জেলা · স্থানীয় প্রতিবেদক সুযোগ`
            : 'আলফা নিউজ · স্থানীয় প্রতিবেদক সুযোগ';
      const subHeadline = `${subBn} এলাকায় প্রতিবেদক প্রয়োজন`;
      const fallbackHeadline = `আপনার ${subBn} এলাকায় প্রতিবেদক প্রয়োজন`;
      const bodyText = mandal
        ? `${dist ? `${dist} জেলার ` : ''}${mandal} ${subBn} এলাকার স্থানীয় সংবাদ, জনসমস্যা ও উন্নয়নের খবর মানুষের কাছে পৌঁছে দিতে আগ্রহী স্থানীয় প্রতিবেদক প্রয়োজন।`
        : 'আপনার এলাকার স্থানীয় সংবাদ ও জনসমস্যা মানুষের কাছে পৌঁছে দিতে আগ্রহী স্থানীয় প্রতিবেদক প্রয়োজন।';
      return {
        lang: 'bn',
        topTag: 'বিজ্ঞপ্তি · সম্পাদকীয় ডেস্ক',
        loadingText: 'আপনার এলাকার তথ্য যাচাই করা হচ্ছে...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['প্রেস আইডি কার্ড', 'দ্রুত সংবাদ প্রকাশ', 'সম্পাদকীয় সহায়তা'],
        ctaLabel: 'এখনই আবেদন করুন',
        swipeHint: '↑ পরবর্তী খবরের জন্য উপরে সোয়াইপ করুন',
        ariaLabel: mandal ? `${mandal} প্রতিবেদক প্রয়োজন` : 'স্থানীয় প্রতিবেদক প্রয়োজন',
      };
    }

    case 'or': {
      const subOr = sub || 'ତହସିଲ';
      const kicker =
        isNeighbor && dist
          ? `ଆପଣଙ୍କ ନିକଟସ୍ଥ ${subOr} · ${dist} ଜିଲ୍ଲା`
          : dist
            ? `${dist} ଜିଲ୍ଲା · ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ସୁଯୋଗ`
            : 'ଆଲଫା ନ୍ୟୁଜ୍ · ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ସୁଯୋଗ';
      const subHeadline = `${subOr} ପାଇଁ ପ୍ରତିନିଧି ଆବଶ୍ୟକ`;
      const fallbackHeadline = `ଆପଣଙ୍କ ${subOr} ପାଇଁ ପ୍ରତିନିଧି ଆବଶ୍ୟକ`;
      const bodyText = mandal
        ? `${dist ? `${dist} ଜିଲ୍ଲାର ` : ''}${mandal} ${subOr} ଅଞ୍ଚଳର ସ୍ଥାନୀୟ ଖବର ଓ ଜନସମସ୍ୟା ଲୋକଙ୍କ ନିକଟରେ ପହଞ୍ଚାଇବାକୁ ଆଗ୍ରହୀ ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ଆବଶ୍ୟକ।`
        : 'ଆପଣଙ୍କ ଅଞ୍ଚଳର ସ୍ଥାନୀୟ ଖବର ଓ ଜନସମସ୍ୟା ଲୋକଙ୍କ ନିକଟରେ ପହଞ୍ଚାଇବାକୁ ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ଆବଶ୍ୟକ।';
      return {
        lang: 'or',
        topTag: 'ବିଜ୍ଞପ୍ତି · ସମ୍ପାଦକୀୟ ଡେସ୍କ',
        loadingText: 'ଆପଣଙ୍କ ଅଞ୍ଚଳର ସୂଚନା ଯାଞ୍ଚ ହେଉଛି...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['ପ୍ରେସ୍ ଆଇଡି କାର୍ଡ', 'ଦ୍ରୁତ ଖବର ପ୍ରକାଶନ', 'ସମ୍ପାଦକୀୟ ସହଯୋଗ'],
        ctaLabel: 'ଏବେ ଆବେଦନ କରନ୍ତୁ',
        swipeHint: '↑ ପରବର୍ତ୍ତୀ ଖବର ପାଇଁ ଉପରକୁ ସ୍ୱାଇପ୍ କରନ୍ତୁ',
        ariaLabel: mandal ? `${mandal} ପ୍ରତିନିଧି ଆବଶ୍ୟକ` : 'ସ୍ଥାନୀୟ ପ୍ରତିନିଧି ଆବଶ୍ୟକ',
      };
    }

    case 'as': {
      const subAs = sub || 'মহকুমা';
      const kicker =
        isNeighbor && dist
          ? `আপোনাৰ ওচৰৰ ${subAs} · ${dist} জিলা`
          : dist
            ? `${dist} জিলা · স্থানীয় সাংবাদিকৰ সুযোগ`
            : 'আলফা নিউজ · স্থানীয় সাংবাদিকৰ সুযোগ';
      const subHeadline = `${subAs} অঞ্চলত সাংবাদিকৰ প্ৰয়োজন`;
      const fallbackHeadline = `আপোনাৰ ${subAs} অঞ্চলত সাংবাদিকৰ প্ৰয়োজন`;
      const bodyText = mandal
        ? `${dist ? `${dist} জিলাৰ ` : ''}${mandal} ${subAs} অঞ্চলৰ স্থানীয় বাতৰি আৰু ৰাইজৰ সমস্যা প্ৰচাৰ কৰিবলৈ আগ্ৰহী স্থানীয় সাংবাদিকৰ প্ৰয়োজন।`
        : 'আপোনাৰ অঞ্চলৰ স্থানীয় বাতৰি আৰু ৰাইজৰ সমস্যা প্ৰচাৰ কৰিবলৈ আগ্ৰহী স্থানীয় সাংবাদিকৰ প্ৰয়োজন।';
      return {
        lang: 'as',
        topTag: 'জাননী · সম্পাদকীয় ডেস্ক',
        loadingText: 'আপোনাৰ অঞ্চলৰ তথ্য পৰীক্ষা কৰা হৈছে...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['প্ৰেছ আইডি কাৰ্ড', 'দ্ৰুত বাতৰি প্ৰকাশ', 'সম্পাদকীয় সহায়'],
        ctaLabel: 'এতিয়াই আবেদন কৰক',
        swipeHint: '↑ পৰৱৰ্তী বাতৰিৰ বাবে ওপৰলৈ চুৱাইপ কৰক',
        ariaLabel: mandal ? `${mandal} সাংবাদিকৰ প্ৰয়োজন` : 'স্থানীয় সাংবাদিকৰ প্ৰয়োজন',
      };
    }

    case 'ur': {
      const subUr = sub || 'تحصیل';
      const kicker =
        isNeighbor && dist
          ? `آپ کی قریبی ${subUr} · ضلع ${dist}`
          : dist
            ? `ضلع ${dist} · مقامی رپورٹر کا موقع`
            : 'الفا نیوز · مقامی رپورٹر کا موقع';
      const subHeadline = `${subUr} کے لیے رپورٹر درکار ہے`;
      const fallbackHeadline = `آپ کی ${subUr} کے لیے رپورٹر درکار ہے`;
      const bodyText = mandal
        ? `${dist ? `ضلع ${dist} کی ` : ''}${mandal} ${subUr} کی تازہ مقامی خبریں، عوامی مسائل اور ترقیاتی اپ ڈیٹس عوام تک پہنچانے کے لیے مقامی رپورٹر درکار ہے۔`
        : 'آپ کے علاقے کی تازہ مقامی خبریں اور عوامی مسائل عوام تک پہنچانے کے لیے مقامی رپورٹرز درکار ہیں۔';
      return {
        lang: 'ur',
        topTag: 'اعلان · ایڈیٹوریل ڈیسک',
        loadingText: 'آپ کے علاقے کی تفصیلات دیکھی جا رہی ہیں...',
        kicker,
        subHeadline,
        fallbackHeadline,
        bodyText,
        highlights: ['پریس آئی ڈی کارڈ', 'تیز خبر اشاعت', 'ایڈیٹوریل تعاون'],
        ctaLabel: 'ابھی درخواست دیں',
        swipeHint: '↑ اگلی خبر کے لیے اوپر سوائپ کریں',
        ariaLabel: mandal ? `${mandal} کے لیے رپورٹر درکار ہے` : 'مقامی رپورٹر درکار ہے',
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
