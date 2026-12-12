import type { NewsPost } from '../types';

export interface CachedHomeFeedResponse {
  ok: boolean;
  type: 'home';
  col: string;
  state: string | null;
  district: string | null;
  cachedAt: number;
  main: NewsPost[];
  statePosts: NewsPost[];
  local: NewsPost[];
  greeting: NewsPost | null;
  cursors: {
    mainLastTs: number | null;
    stateLastTs: number | null;
    localLastTs: number | null;
  };
}

export interface CachedLocalFeedResponse {
  ok: boolean;
  type: 'local';
  col: string;
  state: string | null;
  district: string | null;
  cachedAt: number;
  posts: NewsPost[];
  cursors: {
    lastTs: number | null;
  };
}

export interface CachedPortalFeedResponse {
  ok: boolean;
  type: 'portal';
  col: string;
  state: string | null;
  cachedAt: number;
  posts: NewsPost[];
  cursors: {
    lastTs: number | null;
  };
}

export interface VerifiedReportersResponse {
  ok: boolean;
  type: 'verified_reporters';
  cachedAt: number;
  ids: string[];
  names: string[];
}

export interface OccupiedMandalsResponse {
  ok: boolean;
  type: 'occupied_mandals';
  district: string;
  cachedAt: number;
  occupiedMandals: string[];
}

export interface OccupiedMandalsMapResponse {
  ok: boolean;
  type: 'occupied_mandals_map';
  cachedAt: number;
  byDistrict: Record<string, string[]>;
}

export interface CachedFeedParams {
  type:
    | 'home'
    | 'local'
    | 'portal'
    | 'verified_reporters'
    | 'occupied_mandals'
    | 'occupied_mandals_map';
  col?: string;
  state?: string | null;
  district?: string | null;
  limit?: number;
  beforeMs?: number | null;
  mainBeforeMs?: number | null;
  localBeforeMs?: number | null;
  categories?: string[] | null;
  stateOnly?: boolean;
  lang?: string | null;
}

const PROD_FEED_ORIGIN = 'https://alfanews.app';
const DEFAULT_TIMEOUT_MS = 2800;

export function resolveFeedApiBaseUrl(hostname?: string): string {
  const host = (
    hostname ??
    (typeof window !== 'undefined' ? window.location.hostname : '')
  ).toLowerCase();

  if (
    host === 'alfanews.app' ||
    host === 'www.alfanews.app' ||
    host.endsWith('.web.app') ||
    host.endsWith('.firebaseapp.com')
  ) {
    return '/api/feed';
  }
  return `${PROD_FEED_ORIGIN}/api/feed`;
}

export function buildCachedFeedUrl(params: CachedFeedParams, hostname?: string): string {
  const base = resolveFeedApiBaseUrl(hostname);
  const qs = new URLSearchParams();
  qs.set('type', params.type);
  if (params.type === 'verified_reporters' || params.type === 'occupied_mandals_map') {
    return `${base}?${qs.toString()}`;
  }
  if (params.type === 'occupied_mandals') {
    if (params.district && params.district.trim()) {
      qs.set('district', params.district.trim());
    }
    return `${base}?${qs.toString()}`;
  }
  qs.set('col', params.col || 'news');
  if (params.state && params.state.trim()) {
    qs.set('state', params.state.trim());
  }
  if (params.district && params.district.trim()) {
    qs.set('district', params.district.trim());
  }
  if (params.limit && Number.isFinite(params.limit) && params.limit > 0) {
    qs.set('limit', String(Math.floor(params.limit)));
  }
  if (params.lang && params.lang.trim()) {
    qs.set('lang', params.lang.trim().toLowerCase());
  }
  if (params.beforeMs && Number.isFinite(params.beforeMs) && params.beforeMs > 0) {
    qs.set('beforeMs', String(Math.floor(params.beforeMs)));
  }
  if (params.mainBeforeMs && Number.isFinite(params.mainBeforeMs) && params.mainBeforeMs > 0) {
    qs.set('mainBeforeMs', String(Math.floor(params.mainBeforeMs)));
  }
  if (params.localBeforeMs && Number.isFinite(params.localBeforeMs) && params.localBeforeMs > 0) {
    qs.set('localBeforeMs', String(Math.floor(params.localBeforeMs)));
  }
  if (params.categories && params.categories.length > 0) {
    const cleanCats = params.categories.map((c) => c.trim()).filter(Boolean).slice(0, 10);
    if (cleanCats.length > 0) qs.set('cat', cleanCats.join(','));
  }
  if (params.stateOnly) {
    qs.set('stateOnly', '1');
  }
  return `${base}?${qs.toString()}`;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T | null> {
  if (typeof fetch !== 'function') return null;

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!res.ok) return null;

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;

    const data = await res.json();
    if (!data || data.ok !== true) return null;
    return data as T;
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function fetchCachedHomeFeed(params: {
  col: string;
  state?: string | null;
  district?: string | null;
  limit?: number;
  mainBeforeMs?: number | null;
  localBeforeMs?: number | null;
}): Promise<CachedHomeFeedResponse | null> {
  const url = buildCachedFeedUrl({
    type: 'home',
    col: params.col,
    state: params.state,
    district: params.district,
    limit: params.limit ?? 25,
    mainBeforeMs: params.mainBeforeMs ?? null,
    localBeforeMs: params.localBeforeMs ?? null,
  });
  const data = await fetchJsonWithTimeout<CachedHomeFeedResponse>(url);
  if (!data) return null;
  if (
    (!Array.isArray(data.main) || data.main.length === 0) &&
    (!Array.isArray(data.statePosts) || data.statePosts.length === 0) &&
    (!Array.isArray(data.local) || data.local.length === 0)
  ) {
    return null;
  }
  return data;
}

export async function fetchVerifiedReporters(): Promise<VerifiedReportersResponse | null> {
  const url = buildCachedFeedUrl({ type: 'verified_reporters' });
  const data = await fetchJsonWithTimeout<VerifiedReportersResponse>(url, 3500);
  if (!data || !Array.isArray(data.ids)) return null;
  return data;
}

export async function fetchOccupiedMandals(district: string): Promise<string[] | null> {
  const clean = district.trim();
  if (!clean) return null;
  const url = buildCachedFeedUrl({ type: 'occupied_mandals', district: clean });
  const data = await fetchJsonWithTimeout<OccupiedMandalsResponse>(url, 3500);
  if (!data || !Array.isArray(data.occupiedMandals)) return null;
  return data.occupiedMandals;
}

/**
 * Fetches the single nationwide occupied mandals map across all Indian districts
 * (~3-5 KB gzipped, cached 2 hours on global CDN). Zero direct Firestore reads/egress.
 */
export async function fetchOccupiedMandalsMap(): Promise<Record<string, string[]> | null> {
  const url = buildCachedFeedUrl({ type: 'occupied_mandals_map' });
  const data = await fetchJsonWithTimeout<OccupiedMandalsMapResponse>(url, 4000);
  if (!data || !data.byDistrict || typeof data.byDistrict !== 'object' || Array.isArray(data.byDistrict)) {
    return null;
  }
  return data.byDistrict;
}

export async function fetchCachedLocalFeed(params: {
  col: string;
  state?: string | null;
  district?: string | null;
  limit?: number;
  beforeMs?: number | null;
}): Promise<CachedLocalFeedResponse | null> {
  const url = buildCachedFeedUrl({
    type: 'local',
    col: params.col,
    state: params.state,
    district: params.district,
    limit: params.limit ?? 20,
    beforeMs: params.beforeMs ?? null,
  });
  const data = await fetchJsonWithTimeout<CachedLocalFeedResponse>(url);
  if (!data || !Array.isArray(data.posts) || data.posts.length === 0) {
    return null;
  }
  return data;
}

export async function fetchCachedPortalFeed(params: {
  col: string;
  state?: string | null;
  district?: string | null;
  limit?: number;
  beforeMs?: number | null;
  categories?: string[] | null;
  stateOnly?: boolean;
}): Promise<CachedPortalFeedResponse | null> {
  const url = buildCachedFeedUrl({
    type: 'portal',
    col: params.col,
    state: params.state,
    district: params.district,
    limit: params.limit ?? 30,
    beforeMs: params.beforeMs ?? null,
    categories: params.categories ?? null,
    stateOnly: params.stateOnly,
  });
  const data = await fetchJsonWithTimeout<CachedPortalFeedResponse>(url);
  if (!data || !Array.isArray(data.posts) || data.posts.length === 0) {
    return null;
  }
  return data;
}
