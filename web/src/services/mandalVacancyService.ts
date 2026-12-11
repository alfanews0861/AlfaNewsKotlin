import { db } from '../services/firebase';
import * as _firestore from 'firebase/firestore';
import type { User } from '../types';
import {
  EDITIONS,
  getMandalsForDistrict,
  getSiblingMandalsInConstituency,
  getStoredMandal,
  getStoredStateCode,
  resolveStateCode,
  type StateCode,
} from '../data/editions';
import { getDistrictAliases } from '../utils/newsFilter';
import {
  extractActiveOccupiedMandals,
  getAdjacentDistrictCandidates,
  normalizeMandalName,
  resolveVacantMandalInDistrict,
  type ActiveReporterAreaRecord,
} from '../utils/mandalVacancyResolver';

const { collection, query, where, limit, getDocs } = _firestore as any;

const OCCUPIED_CACHE_PREFIX = 'alfa_district_occ_v1::';
const GEO_CACHE_KEY = 'alfa_detected_geo_mandal_v1';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes session cache to avoid redundant Firestore reads

export interface RecruitmentVacancyResult {
  stateCode: StateCode;
  district: string;
  targetMandal: string | null;
  userMandal: string | null;
  isNeighborMandal: boolean;
  userMandalOccupied: boolean;
}

const inFlightDistrictQueries = new Map<string, Promise<string[]>>();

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

/**
 * Fetches occupied mandals for a district using strictly bounded Firestore queries (limit(100))
 * backed by the existing (role ASC, district ASC) composite index and 15-minute session caching.
 */
async function fetchOccupiedMandalsForDistrict(district: string): Promise<string[]> {
  const cleanDistrict = district.trim();
  if (!cleanDistrict) return [];

  const cacheKey = `${OCCUPIED_CACHE_PREFIX}${normalizeMandalName(cleanDistrict)}`;
  const cached = readSessionCache<string[]>(cacheKey);
  if (cached) return cached;

  const existingPromise = inFlightDistrictQueries.get(cacheKey);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    try {
      // Collect canonical district name + at most 1 Telugu short alias (e.g. 'నెల్లూరు' for 'శ్రీ పొట్టి శ్రీరాములు నెల్లూరు')
      const aliases = getDistrictAliases(cleanDistrict);
      const queryDistricts = [cleanDistrict];
      for (const alias of aliases) {
        const trimmed = alias.trim();
        if (
          trimmed &&
          trimmed !== cleanDistrict &&
          /[\u0C00-\u0C7F]/.test(trimmed) &&
          queryDistricts.length < 2
        ) {
          queryDistricts.push(trimmed);
        }
      }

      const records: ActiveReporterAreaRecord[] = [];
      const seenIds = new Set<string>();

      for (const distName of queryDistricts) {
        const q = query(
          collection(db, 'users'),
          where('role', 'in', ['REPORTER', 'STAFF_REPORTER', 2, '2']),
          where('district', '==', distName),
          limit(100)
        );
        const snap = await getDocs(q);
        for (const docSnap of snap.docs) {
          if (seenIds.has(docSnap.id)) continue;
          seenIds.add(docSnap.id);
          records.push({ id: docSnap.id, ...(docSnap.data() as Record<string, any>) });
        }
      }

      const occupied = extractActiveOccupiedMandals(records);
      writeSessionCache(cacheKey, occupied);
      return occupied;
    } catch (err) {
      console.warn('[MANDAL_VACANCY_QUERY_WARN]', err);
      return [];
    } finally {
      inFlightDistrictQueries.delete(cacheKey);
    }
  })();

  inFlightDistrictQueries.set(cacheKey, promise);
  return promise;
}

/**
 * Silently detects user's mandal ONLY if geolocation permission is already granted
 * (never triggers an unsolicited browser permission prompt during feed scrolling).
 */
async function trySilentGeoMandalMatch(
  stateCode: StateCode,
  knownDistrict: string
): Promise<{ district: string; mandal: string } | null> {
  const cachedGeo = readSessionCache<{ district: string; mandal: string }>(GEO_CACHE_KEY);
  if (cachedGeo && cachedGeo.mandal) return cachedGeo;

  if (typeof navigator === 'undefined' || !navigator.geolocation) return null;

  try {
    if (!navigator.permissions || typeof navigator.permissions.query !== 'function') {
      return null;
    }
    const perm = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
    if (perm.state !== 'granted') return null;

    const coords = await new Promise<{ lat: number; lng: number } | null>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { timeout: 3000, maximumAge: 10 * 60 * 1000, enableHighAccuracy: false }
      );
    });
    if (!coords) return null;

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          coords.lat
        )}&lon=${encodeURIComponent(coords.lng)}&accept-language=te,en`,
        { signal: controller?.signal }
      );
      if (!res.ok) return null;
      const data = await res.json();
      const addr = data?.address || {};
      const geoCandidates = [
        addr.county,
        addr.suburb,
        addr.town,
        addr.city_district,
        addr.village,
        addr.city,
        addr.municipality,
      ]
        .filter(Boolean)
        .map((s: any) => String(s));

      const districtsToSearch = knownDistrict
        ? [knownDistrict]
        : EDITIONS[stateCode]?.districts || [];

      for (const dist of districtsToSearch) {
        const mandals = getMandalsForDistrict(dist);
        for (const geoVal of geoCandidates) {
          const geoNorm = normalizeMandalName(geoVal);
          if (!geoNorm) continue;
          const match = mandals.find((m) => {
            const mn = normalizeMandalName(m);
            return mn === geoNorm || (mn.length >= 4 && (geoNorm.includes(mn) || mn.includes(geoNorm)));
          });
          if (match) {
            const found = { district: dist, mandal: match };
            writeSessionCache(GEO_CACHE_KEY, found);
            return found;
          }
        }
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  } catch {
    // Ignore silent geolocation errors
  }

  return null;
}

const VACANCY_RESULT_CACHE_PREFIX = 'alfa_recruitment_vacancy_v1::';
const memoryVacancyCache = new Map<string, { ts: number; data: RecruitmentVacancyResult }>();
const inFlightVacancyLookups = new Map<string, Promise<RecruitmentVacancyResult>>();

interface VacancyLookupParams {
  currentUser?: User | null;
  selectedState?: StateCode | null;
  selectedDistrict?: string | null;
}

function buildVacancyCacheKey(params: VacancyLookupParams): string {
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
  return `${stateCode}|${normalizeMandalName(district)}|${normalizeMandalName(userMandal)}`;
}

/**
 * Synchronously reads a previously preloaded recruitment vacancy result from memory or sessionStorage
 * so card #10 renders immediately without a loading spinner.
 */
export function getCachedRecruitmentVacancy(
  params: VacancyLookupParams
): RecruitmentVacancyResult | null {
  const key = buildVacancyCacheKey(params);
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
 * Resolves the user's mandal, checks Firestore reporter occupancy,
 * and returns either the user's own vacant mandal or the nearest vacant neighboring mandal.
 */
export async function resolveDynamicRecruitmentVacancy(
  params: VacancyLookupParams
): Promise<RecruitmentVacancyResult> {
  const cached = getCachedRecruitmentVacancy(params);
  if (cached) return cached;

  const cacheKey = buildVacancyCacheKey(params);
  const existing = inFlightVacancyLookups.get(cacheKey);
  if (existing) return existing;

  const lookupPromise = (async (): Promise<RecruitmentVacancyResult> => {
    const { currentUser, selectedState, selectedDistrict } = params;

    const storedDistrict =
      typeof localStorage !== 'undefined' ? localStorage.getItem('user_local_district') || '' : '';
    let district = (selectedDistrict || currentUser?.district || storedDistrict || '').trim();

    const stateCode: StateCode =
      resolveStateCode(selectedState) ||
      resolveStateCode(district) ||
      resolveStateCode(currentUser?.stateCode) ||
      resolveStateCode(currentUser?.state) ||
      getStoredStateCode();

    const stateDistricts = EDITIONS[stateCode]?.districts || [];
    if (!district && stateDistricts.length > 0) {
      district = stateDistricts[0];
    }

    let userMandal = (
      getStoredMandal() ||
      currentUser?.assignedMandal ||
      currentUser?.mandal ||
      ''
    ).trim();

    // If mandal isn't saved yet, try silent match only if geolocation permission is already granted
    if (!userMandal) {
      const geoMatch = await trySilentGeoMandalMatch(stateCode, district);
      if (geoMatch) {
        if (!district) district = geoMatch.district;
        userMandal = geoMatch.mandal;
      }
    }

    // Ensure userMandal belongs to the active district; if user switched district in dropdown, don't mix mandals
    const districtMandals = getMandalsForDistrict(district);
    if (
      userMandal &&
      districtMandals.length > 0 &&
      !districtMandals.some((m) => normalizeMandalName(m) === normalizeMandalName(userMandal))
    ) {
      userMandal = '';
    }

    // Primary check: user's district
    const occupiedInDistrict = await fetchOccupiedMandalsForDistrict(district);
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
      };
    } else {
      // Edge case: Every mandal in the user's district already has a reporter -> check up to 2 adjacent districts
      const adjacentDistricts = getAdjacentDistrictCandidates(stateDistricts, district, 2);
      for (const adjDist of adjacentDistricts) {
        const adjMandals = getMandalsForDistrict(adjDist);
        if (adjMandals.length === 0) continue;
        const adjOccupied = await fetchOccupiedMandalsForDistrict(adjDist);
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
