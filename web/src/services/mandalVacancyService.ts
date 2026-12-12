import type { User } from '../types';
import {
  EDITIONS,
  getMandalsForDistrict,
  getSiblingMandalsInConstituency,
  getStoredMandal,
  getStoredStateCode,
  resolveStateCode,
  suggestStateFromCoords,
  type StateCode,
} from '../data/editions';
import { getDistrictAliases, isDistrictMatch } from '../utils/newsFilter';
import {
  getAdjacentDistrictCandidates,
  matchGeoAddressToMandal,
  matchGeoDistrict,
  normalizeMandalName,
  resolveVacantMandalInDistrict,
} from '../utils/mandalVacancyResolver';
import { fetchOccupiedMandalsMap } from './feedCacheService';

const OCCUPIED_MAP_LOCAL_KEY = 'alfa_occupied_mandals_map_v1';
const GEO_CACHE_KEY = 'alfa_detected_geo_mandal_v2';
const VACANCY_RESULT_CACHE_PREFIX = 'alfa_recruitment_vacancy_v2::';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes session cache for GPS & resolved card state
const MAP_FRESH_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours fresh device cache
const MAP_STALE_OFFLINE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days stale offline fallback

export interface RecruitmentVacancyResult {
  stateCode: StateCode;
  district: string;
  targetMandal: string | null;
  userMandal: string | null;
  isNeighborMandal: boolean;
  userMandalOccupied: boolean;
  isLiveGpsMandal?: boolean;
}

type LiveGeoResolution =
  | {
      status: 'resolved';
      stateCode: StateCode;
      district: string;
      mandal: string | null;
    }
  | {
      status: 'unavailable';
    };

let memoryOccupiedMap: { ts: number; data: Record<string, string[]> } | null = null;
let inFlightOccupiedMap: Promise<Record<string, string[]> | null> | null = null;
let memoryGeoResolution: { ts: number; data: LiveGeoResolution } | null = null;
let inFlightGeoLookup: Promise<LiveGeoResolution> | null = null;

function readSessionCache<T>(key: string): T | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts < CACHE_TTL_MS) {
      return parsed.data as T;
    }
  } catch {
    // Ignore sessionStorage errors
  }
  return null;
}

function writeSessionCache<T>(key: string, data: T): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(key, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Ignore sessionStorage errors
  }
}

function readCachedGeoResolution(): LiveGeoResolution | null {
  if (memoryGeoResolution && Date.now() - memoryGeoResolution.ts < CACHE_TTL_MS) {
    return memoryGeoResolution.data;
  }
  const sessionGeo = readSessionCache<LiveGeoResolution>(GEO_CACHE_KEY);
  if (sessionGeo && (sessionGeo.status === 'resolved' || sessionGeo.status === 'unavailable')) {
    memoryGeoResolution = { ts: Date.now(), data: sessionGeo };
    return sessionGeo;
  }
  return null;
}

function cacheGeoResolution(data: LiveGeoResolution): LiveGeoResolution {
  memoryGeoResolution = { ts: Date.now(), data };
  writeSessionCache(GEO_CACHE_KEY, data);
  return data;
}

function readStoredOccupiedMap(maxAgeMs: number): { ts: number; data: Record<string, string[]> } | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(OCCUPIED_MAP_LOCAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.ts === 'number' &&
      Date.now() - parsed.ts < maxAgeMs &&
      parsed.data &&
      typeof parsed.data === 'object' &&
      !Array.isArray(parsed.data)
    ) {
      return { ts: parsed.ts, data: parsed.data as Record<string, string[]> };
    }
  } catch {
    // Ignore localStorage errors
  }
  return null;
}

function writeStoredOccupiedMap(data: Record<string, string[]>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(OCCUPIED_MAP_LOCAL_KEY, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // Ignore localStorage quota/privacy errors
  }
}

/**
 * Loads the single nationwide occupied-mandals map across all Indian districts:
 * 1. 6-hour in-memory cache
 * 2. 6-hour localStorage cache (slow-changing reporter metadata)
 * 3. Single-flight global CDN fetch (/api/feed?type=occupied_mandals_map, ~4 KB gzipped)
 * 4. 7-day stale offline localStorage fallback on network error
 * 5. ZERO direct Firestore `users` reads from browsers
 */
async function loadNationwideOccupiedMap(): Promise<Record<string, string[]> | null> {
  if (memoryOccupiedMap && Date.now() - memoryOccupiedMap.ts < MAP_FRESH_TTL_MS) {
    return memoryOccupiedMap.data;
  }

  const freshStored = readStoredOccupiedMap(MAP_FRESH_TTL_MS);
  if (freshStored) {
    memoryOccupiedMap = freshStored;
    return freshStored.data;
  }

  if (inFlightOccupiedMap) return inFlightOccupiedMap;

  inFlightOccupiedMap = (async (): Promise<Record<string, string[]> | null> => {
    try {
      const edgeMap = await fetchOccupiedMandalsMap();
      if (edgeMap) {
        memoryOccupiedMap = { ts: Date.now(), data: edgeMap };
        writeStoredOccupiedMap(edgeMap);
        return edgeMap;
      }

      // Network/CDN unreachable -> safely serve up to 7-day stale cache (NEVER hit Firestore!)
      const stale = readStoredOccupiedMap(MAP_STALE_OFFLINE_TTL_MS);
      if (stale) {
        memoryOccupiedMap = stale;
        return stale.data;
      }
      return null;
    } catch (err) {
      console.warn('[MANDAL_VACANCY_MAP_WARN]', err);
      const stale = readStoredOccupiedMap(MAP_STALE_OFFLINE_TTL_MS);
      if (stale) {
        memoryOccupiedMap = stale;
        return stale.data;
      }
      return null;
    } finally {
      inFlightOccupiedMap = null;
    }
  })();

  return inFlightOccupiedMap;
}

function extractOccupiedForDistrict(
  occupiedMap: Record<string, string[]>,
  district: string
): string[] {
  const clean = district.trim();
  if (!clean) return [];

  const candidates = new Set<string>([clean, ...getDistrictAliases(clean)]);
  const lowerTargets = new Set<string>();
  const normTargets = new Set<string>();
  for (const c of candidates) {
    const trimmed = c.trim();
    if (!trimmed) continue;
    lowerTargets.add(trimmed.toLowerCase());
    const norm = normalizeMandalName(trimmed);
    if (norm) normTargets.add(norm);
  }

  const merged = new Set<string>();
  for (const [distKey, mandals] of Object.entries(occupiedMap)) {
    if (!Array.isArray(mandals) || mandals.length === 0) continue;
    const keyLower = distKey.trim().toLowerCase();
    const keyNorm = normalizeMandalName(distKey);
    if (lowerTargets.has(keyLower) || (keyNorm && normTargets.has(keyNorm))) {
      for (const m of mandals) {
        if (typeof m === 'string' && m.trim()) merged.add(m.trim());
      }
    }
  }
  return Array.from(merged);
}

/**
 * Priority #1: Detects the user's live GPS state, district, and mandal/tehsil/taluka.
 * Deduplicated and cached per session so browser geolocation is never queried more than once,
 * and gracefully marks unavailable if permission is denied or user is outside supported states.
 */
async function resolveLiveGeoLocation(): Promise<LiveGeoResolution> {
  const cached = readCachedGeoResolution();
  if (cached) return cached;

  if (inFlightGeoLookup) return inFlightGeoLookup;

  inFlightGeoLookup = (async (): Promise<LiveGeoResolution> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return cacheGeoResolution({ status: 'unavailable' });
    }

    try {
      // Skip immediately if permission is already explicitly denied
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        try {
          const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
          if (perm.state === 'denied') {
            return cacheGeoResolution({ status: 'unavailable' });
          }
        } catch {
          // Some browsers (e.g. older Safari) don't support permissions.query for geolocation
        }
      }

      const coords = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          () => resolve(null),
          { timeout: 6000, maximumAge: 10 * 60 * 1000, enableHighAccuracy: false }
        );
      });

      if (!coords) {
        return cacheGeoResolution({ status: 'unavailable' });
      }

      const coordHintState = suggestStateFromCoords(coords.lat, coords.lng);
      const acceptLang =
        !coordHintState || coordHintState === 'AP' || coordHintState === 'TS' ? 'te,en' : 'en';

      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 4500) : null;

      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
            coords.lat
          )}&lon=${encodeURIComponent(coords.lng)}&accept-language=${acceptLang}`,
          { signal: controller?.signal }
        );
        if (!res.ok) {
          return cacheGeoResolution({ status: 'unavailable' });
        }

        const data = await res.json();
        const addr = data?.address || {};

        // Step A: Identify state from reverse-geocoded address (do not override unsupported states with bounding box)
        const rawGeoState = String(addr.state || '').trim();
        const geoState: StateCode | null = rawGeoState
          ? resolveStateCode(rawGeoState)
          : coordHintState;

        if (!geoState) {
          return cacheGeoResolution({ status: 'unavailable' });
        }

        const stateDistricts = EDITIONS[geoState]?.districts || [];

        // Step B: Match district using aliases + cross-script phonetic matching
        const geoDistrictCandidates = [
          addr.state_district,
          addr.district,
          addr.county,
          addr.city,
          addr.region,
        ]
          .filter(Boolean)
          .map((s: any) => String(s));

        let geoDistrict = matchGeoDistrict({
          stateDistricts,
          geoDistrictCandidates,
          isDistrictAliasMatch: isDistrictMatch,
        });

        // Step C: Match mandal/tehsil/taluka ordered from most-specific sub-area to broader municipality/city
        const geoMandalCandidates = [
          addr.suburb,
          addr.city_district,
          addr.county,
          addr.town,
          addr.village,
          addr.municipality,
          addr.city,
        ]
          .filter(Boolean)
          .map((s: any) => String(s));

        let geoMandal: string | null = null;

        if (geoDistrict) {
          const districtMandals = getMandalsForDistrict(geoDistrict);
          geoMandal = matchGeoAddressToMandal({
            districtMandals,
            geoCandidates: geoMandalCandidates,
          });
        } else if (geoMandalCandidates.length > 0) {
          // If district name wasn't directly matched, locate the district owning the detected mandal
          for (const dist of stateDistricts) {
            const matchedMandal = matchGeoAddressToMandal({
              districtMandals: getMandalsForDistrict(dist),
              geoCandidates: geoMandalCandidates,
            });
            if (matchedMandal) {
              geoDistrict = dist;
              geoMandal = matchedMandal;
              break;
            }
          }
        }

        if (geoDistrict) {
          return cacheGeoResolution({
            status: 'resolved',
            stateCode: geoState,
            district: geoDistrict,
            mandal: geoMandal,
          });
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch {
      // Ignore geolocation / reverse-geocode errors and fall back cleanly
    }

    return cacheGeoResolution({ status: 'unavailable' });
  })().finally(() => {
    inFlightGeoLookup = null;
  });

  return inFlightGeoLookup;
}

const memoryVacancyCache = new Map<string, { ts: number; data: RecruitmentVacancyResult }>();
const inFlightVacancyLookups = new Map<string, Promise<RecruitmentVacancyResult>>();

interface VacancyLookupParams {
  currentUser?: User | null;
  selectedState?: StateCode | null;
  selectedDistrict?: string | null;
}

function getAppFallbackArea(params: VacancyLookupParams): {
  stateCode: StateCode;
  district: string;
  userMandal: string;
} {
  const { currentUser, selectedState, selectedDistrict } = params;
  const storedDistrict =
    typeof localStorage !== 'undefined' ? localStorage.getItem('user_local_district') || '' : '';
  const district = (selectedDistrict || currentUser?.district || storedDistrict || '').trim();
  const stateCode: StateCode =
    resolveStateCode(selectedState) ||
    resolveStateCode(district) ||
    resolveStateCode(currentUser?.stateCode) ||
    resolveStateCode(currentUser?.state) ||
    getStoredStateCode();
  const userMandal = (
    getStoredMandal() ||
    currentUser?.assignedMandal ||
    currentUser?.mandal ||
    ''
  ).trim();
  return { stateCode, district, userMandal };
}

function buildVacancyCacheKey(params: VacancyLookupParams, liveGeo: LiveGeoResolution): string {
  if (liveGeo.status === 'resolved') {
    if (liveGeo.mandal) {
      return `geo|${liveGeo.stateCode}|${normalizeMandalName(liveGeo.district)}|${normalizeMandalName(
        liveGeo.mandal
      )}`;
    }
    const fallback = getAppFallbackArea(params);
    return `geodist|${liveGeo.stateCode}|${normalizeMandalName(
      liveGeo.district
    )}|${normalizeMandalName(fallback.userMandal)}`;
  }

  const fallback = getAppFallbackArea(params);
  return `app|${fallback.stateCode}|${normalizeMandalName(
    fallback.district
  )}|${normalizeMandalName(fallback.userMandal)}`;
}

/**
 * Synchronously reads a previously preloaded recruitment vacancy result from memory or sessionStorage
 * ONLY after live GPS detection has already settled (resolved or unavailable),
 * ensuring live GPS always takes priority #1 without serving stale app-selected results.
 */
export function getCachedRecruitmentVacancy(
  params: VacancyLookupParams
): RecruitmentVacancyResult | null {
  const cachedGeo = readCachedGeoResolution();
  if (!cachedGeo) return null;

  const key = buildVacancyCacheKey(params, cachedGeo);
  const mem = memoryVacancyCache.get(key);
  if (mem && Date.now() - mem.ts < CACHE_TTL_MS) {
    return mem.data;
  }
  const sessionVal = readSessionCache<RecruitmentVacancyResult>(
    `${VACANCY_RESULT_CACHE_PREFIX}${key}`
  );
  if (sessionVal) {
    memoryVacancyCache.set(key, { ts: Date.now(), data: sessionVal });
    return sessionVal;
  }
  return null;
}

/**
 * Resolves the user's mandal with strict Priority #1 = Live GPS location,
 * Priority #2 = App-selected mandal/district fallback (only when GPS is unavailable/denied).
 * Checks Firestore reporter occupancy and returns either that mandal (if vacant)
 * or the nearest vacant neighboring mandal.
 */
export async function resolveDynamicRecruitmentVacancy(
  params: VacancyLookupParams
): Promise<RecruitmentVacancyResult> {
  const cached = getCachedRecruitmentVacancy(params);
  if (cached) return cached;

  // Step 1: Always attempt live GPS detection FIRST
  const liveGeo = await resolveLiveGeoLocation();
  const cacheKey = buildVacancyCacheKey(params, liveGeo);

  const mem = memoryVacancyCache.get(cacheKey);
  if (mem && Date.now() - mem.ts < CACHE_TTL_MS) {
    return mem.data;
  }
  const sessionVal = readSessionCache<RecruitmentVacancyResult>(
    `${VACANCY_RESULT_CACHE_PREFIX}${cacheKey}`
  );
  if (sessionVal) {
    memoryVacancyCache.set(cacheKey, { ts: Date.now(), data: sessionVal });
    return sessionVal;
  }

  const existing = inFlightVacancyLookups.get(cacheKey);
  if (existing) return existing;

  const lookupPromise = (async (): Promise<RecruitmentVacancyResult> => {
    const appFallback = getAppFallbackArea(params);

    let stateCode: StateCode;
    let district: string;
    let userMandal: string;
    let isLiveGpsMandal = false;

    if (liveGeo.status === 'resolved') {
      // Priority #1: Live GPS detected location overrides app-selected mandal/district
      stateCode = liveGeo.stateCode;
      district = liveGeo.district;
      isLiveGpsMandal = Boolean(liveGeo.mandal);

      if (liveGeo.mandal) {
        userMandal = liveGeo.mandal;
      } else {
        // GPS matched district but not specific mandal -> use app mandal only if inside this same GPS district
        const gpsDistrictMandals = getMandalsForDistrict(district);
        const appMandalInGpsDistrict =
          appFallback.userMandal &&
          gpsDistrictMandals.some(
            (m) => normalizeMandalName(m) === normalizeMandalName(appFallback.userMandal)
          );
        userMandal = appMandalInGpsDistrict ? appFallback.userMandal : '';
      }
    } else {
      // Priority #2: Fallback to user's app-selected district & mandal when GPS is unavailable/denied
      stateCode = appFallback.stateCode;
      district = appFallback.district;
      userMandal = appFallback.userMandal;
    }

    const stateDistricts = EDITIONS[stateCode]?.districts || [];
    if (!district && stateDistricts.length > 0) {
      district = stateDistricts[0];
    }

    // Ensure userMandal belongs to the active district; don't mix mandals across districts
    const districtMandals = getMandalsForDistrict(district);
    if (
      userMandal &&
      districtMandals.length > 0 &&
      !districtMandals.some((m) => normalizeMandalName(m) === normalizeMandalName(userMandal))
    ) {
      userMandal = '';
    }

    // Load single nationwide occupied map (0 Firestore reads/egress; 1 cached 4KB CDN call per 6h)
    const occupiedMap = await loadNationwideOccupiedMap();
    if (!occupiedMap) {
      // Offline with no cached map -> show district-level card safely without falsely marking occupied mandals vacant
      return {
        stateCode,
        district,
        targetMandal: null,
        userMandal: userMandal || null,
        isNeighborMandal: false,
        userMandalOccupied: false,
        isLiveGpsMandal,
      };
    }

    // Primary check: active district (live GPS district first, else app-selected district)
    const occupiedInDistrict = extractOccupiedForDistrict(occupiedMap, district);
    const siblingMandals = userMandal ? getSiblingMandalsInConstituency(district, userMandal) : [];

    const resolved = resolveVacantMandalInDistrict({
      districtMandals,
      occupiedMandals: occupiedInDistrict,
      userMandal,
      siblingMandals,
    });

    let finalResult: RecruitmentVacancyResult | null = null;

    if (resolved) {
      finalResult = {
        stateCode,
        district,
        targetMandal: resolved.targetMandal,
        userMandal: resolved.userMandal,
        isNeighborMandal: resolved.isNeighborMandal,
        userMandalOccupied: resolved.userMandalOccupied,
        isLiveGpsMandal,
      };
    } else {
      // Edge case: Every mandal in the district already has a reporter -> check up to 2 adjacent districts
      // Reuses the already-loaded nationwide occupiedMap in RAM (0 extra network calls!)
      const adjacentDistricts = getAdjacentDistrictCandidates(stateDistricts, district, 2);
      for (const adjDist of adjacentDistricts) {
        const adjMandals = getMandalsForDistrict(adjDist);
        if (adjMandals.length === 0) continue;
        const adjOccupied = extractOccupiedForDistrict(occupiedMap, adjDist);
        const adjResolved = resolveVacantMandalInDistrict({
          districtMandals: adjMandals,
          occupiedMandals: adjOccupied,
          userMandal: null,
        });
        if (adjResolved) {
          finalResult = {
            stateCode,
            district: adjDist,
            targetMandal: adjResolved.targetMandal,
            userMandal: userMandal || null,
            isNeighborMandal: true,
            userMandalOccupied: true,
            isLiveGpsMandal,
          };
          break;
        }
      }
    }

    if (!finalResult) {
      finalResult = {
        stateCode,
        district,
        targetMandal: null,
        userMandal: userMandal || null,
        isNeighborMandal: false,
        userMandalOccupied: false,
        isLiveGpsMandal,
      };
    }

    memoryVacancyCache.set(cacheKey, { ts: Date.now(), data: finalResult });
    writeSessionCache(`${VACANCY_RESULT_CACHE_PREFIX}${cacheKey}`, finalResult);
    return finalResult;
  })().finally(() => {
    inFlightVacancyLookups.delete(cacheKey);
  });

  inFlightVacancyLookups.set(cacheKey, lookupPromise);
  return lookupPromise;
}

/**
 * Non-blocking background preload for the 10th-card dynamic recruitment ad.
 */
export function preloadDynamicRecruitmentVacancy(params: VacancyLookupParams): void {
  if (getCachedRecruitmentVacancy(params)) return;
  resolveDynamicRecruitmentVacancy(params).catch(() => {
    // Ignore background preload errors
  });
}
