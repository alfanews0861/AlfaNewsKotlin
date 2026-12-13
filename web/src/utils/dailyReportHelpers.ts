import { type User, UserRole, type NewsPost, ALL_DISTRICTS } from '../types.ts';
import {
  ALL_EDITIONS_LIST,
  EDITIONS,
  type NewsCollectionName,
  resolveStateCode,
} from '../data/editions.ts';
import {
  DAY_MS,
  getIstDateKey,
  parseEpochMs,
  type DisplayReporterStage,
} from './reporterTracking.ts';

export interface NewsPostWithCollection extends NewsPost {
  collectionName?: NewsCollectionName | string;
}

export const REPORTER_QUERY_ROLES: (string | number)[] = [
  UserRole.REPORTER,
  'reporter',
  UserRole.STAFF_REPORTER,
  'staff_reporter',
  UserRole.REGIONAL_INCHARGE,
  'regional_incharge',
  2,
  '2',
  3,
  '3',
];

export const MACHINE_SCRAPER_EXACT_IDS = new Set([
  'bot_affiliate',
  'bot_cartoonist',
  'system',
  'scraper',
  'unknown',
  'bot',
  'auto_bot',
  'rss_scraper',
  'gnews_bot',
  'facebook_scraper',
  'alfa_desk',
  'alfa news desk',
  'citizen',
  'admin_auto',
]);

const UNPUBLISHED_STATUSES = new Set([
  'REJECTED',
  'FAILED',
  'FAILED_YOUTUBE_UPLOAD',
  'REPORTED_HIDDEN',
  'PENDING',
  'DRAFT',
  'PROCESSING_VIDEO_START',
  'PENDING_YOUTUBE_RETRY',
]);

const GENERIC_CATEGORY_TAGS = new Set([
  'local',
  'social',
  'state',
  'ముఖ్యాంశాలు',
  'తాజా వార్తలు',
  'బ్రేకింగ్',
  'breaking',
  'viral',
  'వైరల్',
  'general',
  'other',
  'ఇతరాలు',
  'news',
]);

const KNOWN_LOCATION_LOWER = new Set<string>([
  ...ALL_DISTRICTS.map((d) => d.trim().toLowerCase()),
  ...ALL_EDITIONS_LIST.flatMap((ed) => [
    ed.code.toLowerCase(),
    ed.name.toLowerCase(),
    ed.nativeName.toLowerCase(),
    ...ed.districts.map((d) => d.trim().toLowerCase()),
    ...ed.stateAliases.map((a) => a.trim().toLowerCase()),
  ]),
]);

interface CanonicalCategoryEntry {
  label: string;
  exactTerms: string[];
  containsTerms?: string[];
}

const CANONICAL_CATEGORY_DEFS: CanonicalCategoryEntry[] = [
  {
    label: 'రాజకీయం (Politics)',
    exactTerms: ['రాజకీయం', 'రాజకీయ', 'రాజకీయ సమాచారం', 'politics', 'political', 'elections', 'ఎన్నికలు', 'राजनीति'],
  },
  {
    label: 'క్రైమ్ (Crime)',
    exactTerms: ['క్రైమ్', 'crime', 'నేరాలు', 'అపరాధం', 'న్యాయ సమాచారం', 'కోర్టు', 'court', 'పోలీస్', 'police'],
  },
  {
    label: 'వినోదం (Entertainment)',
    exactTerms: ['వినోదం', 'entertainment', 'సినిమా', 'cinema', 'movie', 'films', 'ott', 'ఓటిటి'],
  },
  {
    label: 'క్రీడలు (Sports)',
    exactTerms: ['క్రీడలు', 'క్రీడ వార్త', 'sports', 'స్పోర్ట్స్', 'cricket', 'క్రికెట్', 'ipl', 'ఐపిఎల్'],
  },
  {
    label: 'వ్యాపారం (Business)',
    exactTerms: ['వ్యాపారం', 'business', 'ఆర్థికత', 'వ్యాపార సమాచారం', 'economy', 'బంగారం', 'gold', 'ధరలు'],
  },
  {
    label: 'టెక్నాలజీ (Technology)',
    exactTerms: ['టెక్నాలజీ', 'technology', 'tech', 'సాఫ్ట్‌వేర్', 'ai', 'గ్యాడ్జెట్స్'],
  },
  {
    label: 'ఆరోగ్యం (Health)',
    exactTerms: ['ఆరోగ్యం', 'health', 'వైద్య సమాచారం', 'medical', 'hospital'],
  },
  {
    label: 'విద్య/ఉద్యోగాలు (Education)',
    exactTerms: ['విద్య/ఉద్యోగాలు', 'విద్య', 'ఉద్యోగాలు', 'education', 'jobs', 'exam', 'నోటిఫికేషన్'],
  },
  {
    label: 'భక్తి (Spiritual)',
    exactTerms: ['భక్తి', 'spiritual', 'ఆధ్యాత్మిక', 'ధర్ములు', 'temple', 'దేవాలయం', 'రాశి ఫలాలు', 'astrology'],
  },
  {
    label: 'వ్యవసాయం (Agriculture)',
    exactTerms: ['వ్యవసాయం', 'agriculture', 'రైతు', 'రైతు సమాచారం', 'farm', 'farmer', 'పంట'],
  },
  {
    label: 'జాతీయం (National)',
    exactTerms: ['జాతీయం', 'జాతీయ', 'జాతీయ సమాచారం', 'national', 'india', 'దేశీయ'],
  },
  {
    label: 'ప్రపంచం (International)',
    exactTerms: ['ప్రపంచం', 'ప్రపంచ సమాచారం', 'అంతర్జాతీయ', 'international', 'world', 'global'],
  },
  {
    label: 'జీవనశైలి (Lifestyle)',
    exactTerms: ['జీవనశైలి', 'lifestyle', 'ఫ్యాషన్', 'fashion', 'ఆహారం', 'food', 'fitness'],
  },
  {
    label: 'కార్టూన్ (Cartoon)',
    exactTerms: ['కార్టూన్', 'cartoon'],
  },
  {
    label: 'పండుగలు & ప్రేరణ (Greetings)',
    exactTerms: ['పండుగలు', 'ప్రేరణ', 'greeting', 'quote', 'శుభాకాంక్షలు'],
  },
  {
    label: 'చరిత్ర (History)',
    exactTerms: ['చరిత్ర', 'history'],
  },
  {
    label: 'సర్వేలు (Surveys)',
    exactTerms: ['సర్వే', 'సర్వేలు', 'survey', 'poll'],
  },
  {
    label: 'జిల్లా వార్త (Local)',
    exactTerms: ['జిల్లా వార్త', 'స్థానిక', 'స్థానిక వార్తలు', 'district', 'local'],
  },
  {
    label: 'రాష్ట్ర వార్తలు (State)',
    exactTerms: ['రాష్ట్ర వార్తలు', 'రాష్ట్ర', 'state'],
  },
];

export const CATEGORY_LOCAL_LABEL = 'జిల్లా వార్త (Local)';
export const CATEGORY_STATE_LABEL = 'రాష్ట్ర వార్తలు (State)';
export const CATEGORY_OTHER_LABEL = 'ఇతరాలు (Others)';

/**
 * Returns today's IST date string in YYYY-MM-DD format.
 */
export function getTodayIstDateKey(nowMs: number = Date.now()): string {
  return getIstDateKey(nowMs);
}

/**
 * Shifts a YYYY-MM-DD calendar date by `days` cleanly using UTC calendar arithmetic (timezone-safe).
 */
export function shiftIstDateKey(dateStr: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!match) return getTodayIstDateKey();
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const ny = utc.getUTCFullYear();
  const nm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(utc.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

/**
 * Returns exact IST start/end epoch milliseconds for a YYYY-MM-DD calendar date.
 */
export function getIstDayRangeMs(dateStr: string): { startMs: number; endMs: number } {
  const start = new Date(`${dateStr}T00:00:00.000+05:30`);
  const end = new Date(`${dateStr}T23:59:59.999+05:30`);
  if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
    return { startMs: start.getTime(), endMs: end.getTime() };
  }
  const today = getTodayIstDateKey();
  const fallbackStart = new Date(`${today}T00:00:00.000+05:30`).getTime();
  return { startMs: fallbackStart, endMs: fallbackStart + DAY_MS - 1 };
}

export function formatIstTimeOnly(timestampMs: number | null | undefined): string {
  if (!timestampMs) return 'సమయం లేదు';
  try {
    return new Date(timestampMs).toLocaleTimeString('te-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return 'సమయం లేదు';
  }
}

export function formatIstReadableDate(timestampMs: number | null | undefined): string {
  if (!timestampMs) return 'తేదీ లేదు';
  try {
    return new Date(timestampMs).toLocaleDateString('te-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return 'తేదీ లేదు';
  }
}

export function formatIstTimeAgo(timestampMs: number, nowMs: number = Date.now()): string {
  const diffMs = nowMs - timestampMs;
  if (diffMs < 0) return 'ఇప్పుడే';
  const diffMins = Math.floor(diffMs / (1000 * 60));
  if (diffMins < 1) return 'ఇప్పుడే';
  if (diffMins < 60) return `${diffMins} నిమిషాల క్రితం`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours} గంటల క్రితం`;
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays} రోజుల క్రితం`;
}

/**
 * Returns true if the post is genuinely published and visible (approved=true and not hidden/failed/pending).
 */
export function isPublishedPost(post: any): boolean {
  if (!post || typeof post !== 'object') return false;
  if (post.approved !== true) return false;
  const statusUpper = String(post.status || '').trim().toUpperCase();
  if (statusUpper && UNPUBLISHED_STATUSES.has(statusUpper)) return false;
  return true;
}

/**
 * Deduplicates posts across collections using `collectionName::id`.
 */
export function deduplicatePosts<T extends { id: string; collectionName?: string }>(posts: T[]): T[] {
  const map = new Map<string, T>();
  for (const post of posts) {
    if (!post?.id) continue;
    const key = `${post.collectionName || 'news'}::${post.id}`;
    if (!map.has(key)) {
      map.set(key, post);
    }
  }
  return Array.from(map.values());
}

/**
 * Checks whether an ID belongs to an automated scraper persona, bot, system, or Alfa Desk mask.
 */
export function isMachineOrScraperId(rawId?: string | null): boolean {
  const clean = String(rawId || '').trim().toLowerCase();
  if (!clean) return false;
  if (MACHINE_SCRAPER_EXACT_IDS.has(clean)) return true;
  if (
    clean.startsWith('bot_') ||
    clean.startsWith('system_') ||
    clean.startsWith('auto_') ||
    clean.startsWith('scraper_')
  ) {
    return true;
  }
  // Telugu scraper personas: rep1..rep20; Expansion scraper personas: rep_hi_1..rep_en_10
  if (/^rep\d+$/i.test(clean) || /^rep_[a-z]{2}_\d+$/i.test(clean)) {
    return true;
  }
  return false;
}

export type PostAuthorKind = 'REPORTER' | 'AUTOMATION' | 'CITIZEN' | 'DESK';

export interface PostAttribution {
  kind: PostAuthorKind;
  reporterId: string | null;
  displayName: string;
  isCrossMandal: boolean;
}

export function isStaffReporterRole(role: any): boolean {
  const r = String(role ?? '').trim().toUpperCase();
  return (
    r === 'REPORTER' ||
    r === 'STAFF_REPORTER' ||
    r === 'REGIONAL_INCHARGE' ||
    r === '2' ||
    r === '3'
  );
}

export function isEditorialDeskOrAdminRole(role: any): boolean {
  const r = String(role ?? '').trim().toUpperCase();
  return (
    r === 'ADMIN' ||
    r === 'SUPER_ADMIN' ||
    r === 'EDITOR' ||
    r === 'NEWS_DESK' ||
    r === '4' ||
    r === '5' ||
    r === '6' ||
    r === '7'
  );
}

/**
 * Deterministically attributes every published post to one mutually exclusive author kind:
 * - REPORTER: verified human district/staff/incharge reporter (resolving originalReporterId for cross-mandal posts)
 * - AUTOMATION: scrapers (rep1..20, rep_hi_*, etc.), bots, system auto-content (cartoon/quote/greeting/history/affiliate)
 * - CITIZEN: citizen submissions (`isCitizen === true`)
 * - DESK: editorial desk / admin manual posts with no district reporter
 */
export function resolvePostAuthorAttribution(
  post: any,
  reportersMap: Map<string, User>,
  extraUsersMap?: Map<string, User>
): PostAttribution {
  if (!post || typeof post !== 'object') {
    return { kind: 'AUTOMATION', reporterId: null, displayName: 'ఆటోమేషన్', isCrossMandal: false };
  }

  const rawRepObjId =
    typeof post.reporter === 'object' && post.reporter
      ? String(post.reporter.id || '').trim()
      : typeof post.reporter === 'string'
      ? post.reporter.trim()
      : '';
  const rawRepName =
    typeof post.reporter === 'object' && post.reporter
      ? String(post.reporter.name || '').trim()
      : '';
  const origId = String(post.originalReporterId || '').trim();
  const origName = String(post.reporter?.originalReporterName || '').trim();
  const isCrossMandal =
    Boolean(origId) && (rawRepObjId.toUpperCase() === 'ALFA_DESK' || rawRepName.toLowerCase() === 'alfa news desk' || post.crossMandalMasked === true);

  // 1. Citizen posts
  if (
    post.isCitizen === true ||
    rawRepObjId.toUpperCase() === 'CITIZEN' ||
    rawRepName === 'సిటిజెన్ పోస్ట్' ||
    rawRepName === 'అజ్ఞాత పౌరుడు'
  ) {
    return {
      kind: 'CITIZEN',
      reporterId: null,
      displayName: rawRepName || 'సిటిజెన్ పోస్ట్',
      isCrossMandal: false,
    };
  }

  // 2. Auto-generated system content types
  const postType = String(post.type || '').trim().toLowerCase();
  if (postType === 'greeting' || postType === 'history' || postType === 'cartoon' || postType === 'affiliate') {
    return {
      kind: 'AUTOMATION',
      reporterId: null,
      displayName: rawRepName || 'ఆటోమేషన్',
      isCrossMandal: false,
    };
  }

  // 3. Find canonical non-machine reporter ID (prioritizing originalReporterId)
  const candidates = [origId, rawRepObjId, String(post.reporterId || '').trim(), String(post.userId || '').trim()];
  let canonicalId: string | null = null;
  for (const cand of candidates) {
    if (cand && !isMachineOrScraperId(cand)) {
      canonicalId = cand;
      break;
    }
  }

  // 4. If no human UID exists (e.g. rep1..20, rep_hi_*, BOT_*, system, or ALFA_DESK without originalReporterId)
  if (!canonicalId) {
    if (rawRepObjId.toUpperCase() === 'ALFA_DESK' && !post.sourceUrl && !post.originalUrl) {
      return {
        kind: 'DESK',
        reporterId: null,
        displayName: 'Alfa News Desk',
        isCrossMandal: false,
      };
    }
    return {
      kind: 'AUTOMATION',
      reporterId: null,
      displayName: post.sourceName || rawRepName || 'ఆటోమేషన్',
      isCrossMandal: false,
    };
  }

  // 5. Look up human user in registered reporters map or extra users map
  const regUser = reportersMap.get(canonicalId);
  if (regUser) {
    const cleanName = regUser.name || origName || (rawRepName.toLowerCase() !== 'alfa news desk' ? rawRepName : '') || 'జిల్లా రిపోర్టర్';
    return {
      kind: 'REPORTER',
      reporterId: regUser.id || canonicalId,
      displayName: cleanName,
      isCrossMandal,
    };
  }

  const extraUser = extraUsersMap?.get(canonicalId);
  if (extraUser) {
    if (isEditorialDeskOrAdminRole(extraUser.role)) {
      return {
        kind: 'DESK',
        reporterId: canonicalId,
        displayName: extraUser.name || 'ఎడిటోరియల్ డెస్క్',
        isCrossMandal: false,
      };
    }
    if (isStaffReporterRole(extraUser.role)) {
      return {
        kind: 'REPORTER',
        reporterId: canonicalId,
        displayName: extraUser.name || origName || 'జిల్లా రిపోర్టర్',
        isCrossMandal,
      };
    }
    // Subscriber/guest who posted something without isCitizen flag
    return {
      kind: 'CITIZEN',
      reporterId: null,
      displayName: extraUser.name || 'సిటిజెన్ పోస్ట్',
      isCrossMandal: false,
    };
  }

  // Fallback by name match in reportersMap ONLY if post is marked as reporter and not a scraper URL
  if (!post.sourceUrl && !post.originalUrl && post.isReporter === true) {
    const nameKey = (origName || (rawRepName.toLowerCase() !== 'alfa news desk' ? rawRepName : '')).trim().toLowerCase();
    const byName = nameKey ? reportersMap.get(`name:${nameKey}`) : undefined;
    if (byName) {
      return {
        kind: 'REPORTER',
        reporterId: byName.id,
        displayName: byName.name || origName || rawRepName,
        isCrossMandal,
      };
    }
    // Even if user doc wasn't returned in active reporters query (e.g. former reporter who posted earlier),
    // keep the post credited to canonicalId rather than "Alfa News Desk".
    return {
      kind: 'REPORTER',
      reporterId: canonicalId,
      displayName: origName || (rawRepName.toLowerCase() !== 'alfa news desk' ? rawRepName : '') || `రిపోర్టర్ (${canonicalId.slice(0, 6)})`,
      isCrossMandal,
    };
  }

  if (post.sourceUrl || post.originalUrl) {
    return {
      kind: 'AUTOMATION',
      reporterId: null,
      displayName: post.sourceName || rawRepName || 'ఆటోమేషన్',
      isCrossMandal: false,
    };
  }

  return {
    kind: 'DESK',
    reporterId: canonicalId,
    displayName: rawRepName || 'ఎడిటోరియల్ డెస్క్',
    isCrossMandal: false,
  };
}

/**
 * Matches a raw category tag to a canonical category label if it is a known news category.
 * Returns null for noise tags (Twitter handles, source names, district names, generic "Local"/"Social").
 */
function matchCanonicalSubjectCategory(raw: string, sourceNameLower?: string): string | null {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  const low = clean.toLowerCase();

  if (GENERIC_CATEGORY_TAGS.has(low)) return null;
  if (low.startsWith('x (@') || low.startsWith('@') || low.startsWith('http')) return null;
  if (sourceNameLower && low === sourceNameLower) return null;
  if (KNOWN_LOCATION_LOWER.has(low)) return null;

  for (const def of CANONICAL_CATEGORY_DEFS) {
    if (def.label === CATEGORY_LOCAL_LABEL || def.label === CATEGORY_STATE_LABEL) continue;
    if (def.exactTerms.some((term) => term.toLowerCase() === low)) {
      return def.label;
    }
  }
  return null;
}

/**
 * Assigns exactly ONE clean canonical category to each post so that category counts
 * never inflate with 164 Twitter handles/districts/duplicates and ALWAYS sum to `totalCount`.
 */
export function resolvePrimaryCategory(post: any): string {
  if (!post || typeof post !== 'object') return CATEGORY_OTHER_LABEL;

  const postType = String(post.type || '').trim().toLowerCase();
  if (postType === 'survey') return 'సర్వేలు (Surveys)';
  if (postType === 'cartoon') return 'కార్టూన్ (Cartoon)';
  if (postType === 'greeting') return 'పండుగలు & ప్రేరణ (Greetings)';
  if (postType === 'history') return 'చరిత్ర (History)';

  const sourceNameLower = String(post.sourceName || '').trim().toLowerCase();

  if (typeof post.category === 'string' && post.category.trim()) {
    const matched = matchCanonicalSubjectCategory(post.category, sourceNameLower);
    if (matched) return matched;
  }

  if (Array.isArray(post.categories)) {
    for (const tag of post.categories) {
      if (typeof tag !== 'string') continue;
      const matched = matchCanonicalSubjectCategory(tag, sourceNameLower);
      if (matched) return matched;
    }
  }

  // Fallback to Local vs State vs Others
  const rawTagsLower = [
    String(post.category || '').trim().toLowerCase(),
    ...(Array.isArray(post.categories) ? post.categories.map((c: any) => String(c || '').trim().toLowerCase()) : []),
  ];
  const distLower = String(post.district || '').trim().toLowerCase();

  if (
    rawTagsLower.includes('local') ||
    rawTagsLower.includes('జిల్లా వార్త') ||
    rawTagsLower.includes('స్థానిక') ||
    (distLower && distLower !== 'general' && distLower !== 'state')
  ) {
    return CATEGORY_LOCAL_LABEL;
  }

  if (rawTagsLower.includes('state') || rawTagsLower.includes('రాష్ట్ర వార్తలు') || rawTagsLower.includes('రాష్ట్ర')) {
    return CATEGORY_STATE_LABEL;
  }

  return CATEGORY_OTHER_LABEL;
}

/**
 * Resolves a human-readable state/edition bucket for a post.
 */
export function resolvePostEditionBucket(post: any): string {
  if (!post) return 'జాతీయం / జనరల్';
  const code = resolveStateCode(post.stateCode || post.state, post.district);
  if (code && EDITIONS[code]) {
    return `${EDITIONS[code].nativeName} (${code})`;
  }
  const col = String(post.collectionName || '').trim();
  if (col === 'news_hi') return 'హిందీ ఎడిషన్ (HI)';
  if (col === 'news_pa') return 'పంజాబీ ఎడిషన్ (PA)';
  if (col === 'news_gu') return 'గుజరాతీ ఎడిషన్ (GU)';
  if (col === 'news_en') return 'ఇంగ్లీష్ ఎడిషన్ (EN)';
  if (col === 'news_ta') return 'తమిళ ఎడిషన్ (TA)';
  if (col === 'news_kn') return 'కన్నడ ఎడిషన్ (KN)';
  if (col === 'news_ml') return 'మలయాళ ఎడిషన్ (ML)';
  if (col === 'news_mr') return 'మరాఠీ ఎడిషన్ (MR)';
  if (col === 'news_bn') return 'బెంగాలీ ఎడిషన్ (BN)';
  if (col === 'news_or') return 'ఒడియా ఎడిషన్ (OR)';
  if (col === 'news_as') return 'అస్సామీ ఎడిషన్ (AS)';
  if (col === 'news_ur') return 'ఉర్దూ ఎడిషన్ (UR)';
  return 'జాతీయం / జనరల్';
}

export interface DailyCategoryStat {
  name: string;
  count: number;
  reporterCount: number;
  automationCount: number;
}

export interface DailyEditionStat {
  name: string;
  count: number;
  reporterCount: number;
  automationCount: number;
}

export interface DailyDistrictReporterStat {
  id: string;
  name: string;
  phone: string;
  district: string;
  mandal?: string;
  role?: string;
  count: number;
  isNew?: boolean;
}

export interface DailyBreakdownResult {
  totalCount: number;
  districtReporterPostsCount: number;
  automationPostsCount: number;
  citizenDeskPostsCount: number;
  categoryStats: DailyCategoryStat[];
  editionStats: DailyEditionStat[];
  districtReporterStats: DailyDistrictReporterStat[];
  attributionsByKey: Map<string, PostAttribution>;
}

export function getPostKey(post: { id: string; collectionName?: string }): string {
  return `${post.collectionName || 'news'}::${post.id}`;
}

/**
 * Computes all Daily Report metrics with exact mathematical reconciliation:
 * - `districtReporterPostsCount + automationPostsCount + citizenDeskPostsCount === totalCount`
 * - `sum(categoryStats.count) === totalCount`
 * - `sum(editionStats.count) === totalCount`
 * - `sum(districtReporterStats.count) === districtReporterPostsCount`
 */
export function computeDailyBreakdown(
  posts: NewsPostWithCollection[],
  reportersMap: Map<string, User>,
  extraUsersMap?: Map<string, User>,
  newlyJoinedIds?: Set<string>
): DailyBreakdownResult {
  const attributionsByKey = new Map<string, PostAttribution>();
  const catMap = new Map<string, DailyCategoryStat>();
  const edMap = new Map<string, DailyEditionStat>();
  const repMap = new Map<string, DailyDistrictReporterStat>();

  let districtReporterPostsCount = 0;
  let automationPostsCount = 0;
  let citizenDeskPostsCount = 0;

  for (const post of posts) {
    const key = getPostKey(post);
    const attr = resolvePostAuthorAttribution(post, reportersMap, extraUsersMap);
    attributionsByKey.set(key, attr);

    if (attr.kind === 'REPORTER') {
      districtReporterPostsCount++;
    } else if (attr.kind === 'AUTOMATION') {
      automationPostsCount++;
    } else {
      citizenDeskPostsCount++;
    }

    // Primary canonical category (1 per post)
    const catName = resolvePrimaryCategory(post);
    let catBucket = catMap.get(catName);
    if (!catBucket) {
      catBucket = { name: catName, count: 0, reporterCount: 0, automationCount: 0 };
      catMap.set(catName, catBucket);
    }
    catBucket.count += 1;
    if (attr.kind === 'REPORTER') catBucket.reporterCount += 1;
    else if (attr.kind === 'AUTOMATION') catBucket.automationCount += 1;

    // Edition / State bucket (1 per post)
    const edName = resolvePostEditionBucket(post);
    let edBucket = edMap.get(edName);
    if (!edBucket) {
      edBucket = { name: edName, count: 0, reporterCount: 0, automationCount: 0 };
      edMap.set(edName, edBucket);
    }
    edBucket.count += 1;
    if (attr.kind === 'REPORTER') edBucket.reporterCount += 1;
    else if (attr.kind === 'AUTOMATION') edBucket.automationCount += 1;

    // District Reporter tally (human reporters only)
    if (attr.kind === 'REPORTER' && attr.reporterId) {
      const repUser = reportersMap.get(attr.reporterId) || extraUsersMap?.get(attr.reporterId);
      const repId = attr.reporterId;
      let repBucket = repMap.get(repId);
      if (!repBucket) {
        repBucket = {
          id: repId,
          name: attr.displayName,
          phone: repUser?.phone || (repUser as any)?.phoneNumber || '',
          district: repUser?.district || post.district || post.location || 'జిల్లా',
          mandal: (repUser as any)?.assignedMandal || (repUser as any)?.mandal || post.mandal || '',
          role: String(repUser?.role || UserRole.REPORTER),
          count: 0,
          isNew: newlyJoinedIds ? newlyJoinedIds.has(repId) : false,
        };
        repMap.set(repId, repBucket);
      }
      repBucket.count += 1;
    }
  }

  return {
    totalCount: posts.length,
    districtReporterPostsCount,
    automationPostsCount,
    citizenDeskPostsCount,
    categoryStats: Array.from(catMap.values()).sort((a, b) => b.count - a.count),
    editionStats: Array.from(edMap.values()).sort((a, b) => b.count - a.count),
    districtReporterStats: Array.from(repMap.values()).sort((a, b) => b.count - a.count),
    attributionsByKey,
  };
}

export interface DistrictReporterStats {
  id: string;
  name: string;
  phone: string;
  role: UserRole | string;
  district: string;
  mandal?: string;
  photoUrl?: string;
  joinedAt: number;
  isNewlyJoined: boolean;
  daysSinceJoined: number;
  lastPostTimestamp: number | null;
  lastActiveTimestamp: number | null;
  firstOpenTimestamp?: number | null;
  todayOpenCount?: number;
  todayDate?: string | null;
  daysInactive: number;
  todayNewsCount: number;
  lastWeekNewsCount: number;
  last30DaysNewsCount: number;
  totalNewsCount: number;
  warningLevel: number;
  inProbation: boolean;
  exemptFromInactivity: boolean;
  inactivityStage: DisplayReporterStage;
  deadlineStatus:
    | 'ACTIVE'
    | 'NORMAL'
    | 'ATTENTION'
    | 'APPROACHING_DEADLINE'
    | 'CRITICAL_DEADLINE'
    | 'NEW_NO_POSTS'
    | 'INACTIVE_ZERO';
}

export interface OpenedReporterItem extends DistrictReporterStats {
  openTimeFormatted: string;
  firstOpenFormatted: string;
  timeAgoFormatted: string;
  effectiveActiveTime: number;
  openCountOnDate: number;
  dateNewsCount: number;
}

export interface ReporterAppOpenAnalytics {
  totalReporters: number;
  openedCount: number;
  notOpenedCount: number;
  openedPercent: number;
  openedReporters: OpenedReporterItem[];
  notOpenedReporters: (DistrictReporterStats & { dateNewsCount: number })[];
  allReporters: (DistrictReporterStats & { dateNewsCount: number })[];
}

/**
 * Computes reporter app-open & news activity strictly for `selectedDate` (no leakage of today's
 * live count onto historical dates!).
 */
export function computeReporterAppOpenStats(
  allReportersStats: DistrictReporterStats[],
  posts: NewsPostWithCollection[],
  attributionsByKey: Map<string, PostAttribution>,
  selectedDate: string,
  nowMs: number = Date.now()
): ReporterAppOpenAnalytics {
  const { startMs, endMs } = getIstDayRangeMs(selectedDate);
  const validReporters = allReportersStats.filter((r) => !isMachineOrScraperId(r.id));

  const repPostsMap = new Map<string, { count: number; latestTimestamp: number }>();
  for (const post of posts) {
    const attr = attributionsByKey.get(getPostKey(post));
    if (!attr || attr.kind !== 'REPORTER' || !attr.reporterId) continue;
    const postTime = parseEpochMs(post.timestamp) ?? 0;
    const cur = repPostsMap.get(attr.reporterId) || { count: 0, latestTimestamp: 0 };
    cur.count += 1;
    if (postTime > cur.latestTimestamp) cur.latestTimestamp = postTime;
    repPostsMap.set(attr.reporterId, cur);
  }

  const openedReporters: OpenedReporterItem[] = [];
  const notOpenedReporters: (DistrictReporterStats & { dateNewsCount: number })[] = [];

  for (const rep of validReporters) {
    const newsData = repPostsMap.get(rep.id);
    const dateNewsCount = newsData?.count || 0;
    const latestNewsPostMs = newsData && newsData.latestTimestamp > 0 ? newsData.latestTimestamp : null;

    const lastPostOnDate =
      rep.lastPostTimestamp && rep.lastPostTimestamp >= startMs && rep.lastPostTimestamp <= endMs
        ? rep.lastPostTimestamp
        : null;

    const lastActiveOnDate =
      rep.lastActiveTimestamp && rep.lastActiveTimestamp >= startMs && rep.lastActiveTimestamp <= endMs
        ? rep.lastActiveTimestamp
        : null;

    const isTodayDateMatch = rep.todayDate === selectedDate;
    const firstOpenOnDate =
      isTodayDateMatch && rep.firstOpenTimestamp && rep.firstOpenTimestamp >= startMs && rep.firstOpenTimestamp <= endMs
        ? rep.firstOpenTimestamp
        : null;

    const candidates = [firstOpenOnDate, latestNewsPostMs, lastPostOnDate, lastActiveOnDate].filter(
      (t): t is number => typeof t === 'number' && t >= startMs && t <= endMs
    );

    if (candidates.length > 0 || dateNewsCount > 0 || isTodayDateMatch) {
      const bestTs = candidates.length > 0 ? Math.max(...candidates) : startMs;
      const earliestTs = firstOpenOnDate || (candidates.length > 0 ? Math.min(...candidates) : bestTs);
      const openCountOnDate = isTodayDateMatch ? Math.max(1, rep.todayOpenCount || 1) : 1;

      openedReporters.push({
        ...rep,
        dateNewsCount,
        todayNewsCount: dateNewsCount,
        effectiveActiveTime: bestTs,
        openTimeFormatted: candidates.length > 0 ? formatIstTimeOnly(bestTs) : 'ఈ రోజు యాక్టివ్',
        firstOpenFormatted: candidates.length > 0 ? formatIstTimeOnly(earliestTs) : 'ఈ రోజు యాక్టివ్',
        openCountOnDate,
        timeAgoFormatted: candidates.length > 0 ? formatIstTimeAgo(bestTs, nowMs) : 'ఈ రోజు',
      });
    } else {
      notOpenedReporters.push({
        ...rep,
        dateNewsCount: 0,
        todayNewsCount: 0,
      });
    }
  }

  openedReporters.sort((a, b) => (b.effectiveActiveTime || 0) - (a.effectiveActiveTime || 0));
  notOpenedReporters.sort((a, b) => b.daysInactive - a.daysInactive);

  const openedMap = new Map(openedReporters.map((r) => [r.id, r]));
  const allReporters = validReporters.map((r) => {
    const opened = openedMap.get(r.id);
    if (opened) return opened;
    return { ...r, dateNewsCount: 0, todayNewsCount: 0 };
  });

  const totalReporters = validReporters.length;
  const openedCount = openedReporters.length;
  const notOpenedCount = notOpenedReporters.length;
  const openedPercent = totalReporters > 0 ? Math.round((openedCount / totalReporters) * 100) : 0;

  return {
    totalReporters,
    openedCount,
    notOpenedCount,
    openedPercent,
    openedReporters,
    notOpenedReporters,
    allReporters,
  };
}

/**
 * Total daily active users without double-counting new users (who are already included in
 * logged-in active subscribers).
 */
export function computeTotalDailyAppOpens(params: {
  reporterOpenedCount: number;
  activeSubscribersCount: number;
  guestCount: number;
}): number {
  return (
    Math.max(0, Math.floor(params.reporterOpenedCount || 0)) +
    Math.max(0, Math.floor(params.activeSubscribersCount || 0)) +
    Math.max(0, Math.floor(params.guestCount || 0))
  );
}
