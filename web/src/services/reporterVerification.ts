import { fetchVerifiedReporters } from './feedCacheService';

const CACHE_KEY = 'alfa_verified_reporters_v1';
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes session cache on top of CDN edge cache

let verifiedReporterIds = new Set<string>();
let verifiedReporterNames = new Set<string>();
let isInitialized = false;

const isExcludedAuthorName = (name: string): boolean => {
  const lower = name.toLowerCase().trim();
  return (
    lower.includes('alfa news desk') ||
    lower.includes('admin') ||
    lower.includes('సిటిజెన్') ||
    lower.includes('citizen') ||
    lower.includes('అజ్ఞాత') ||
    lower.length === 0
  );
};

export const initReporterVerification = () => {
  if (isInitialized) return;
  isInitialized = true;

  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts < CACHE_TTL_MS) {
          if (Array.isArray(parsed.ids)) verifiedReporterIds = new Set(parsed.ids);
          if (Array.isArray(parsed.names)) verifiedReporterNames = new Set(parsed.names);
          return;
        }
      }
    }
  } catch {
    // Ignore storage read errors
  }

  fetchVerifiedReporters()
    .then((data) => {
      if (!data) return;
      const validIds = new Set<string>(
        (data.ids || []).map((id) => String(id || '').trim()).filter(Boolean)
      );
      const validNames = new Set<string>(
        (data.names || [])
          .map((n) => String(n || '').trim().toLowerCase())
          .filter((n) => n && !isExcludedAuthorName(n))
      );

      verifiedReporterIds = validIds;
      verifiedReporterNames = validNames;

      try {
        if (typeof sessionStorage !== 'undefined') {
          sessionStorage.setItem(
            CACHE_KEY,
            JSON.stringify({
              ts: Date.now(),
              ids: Array.from(validIds),
              names: Array.from(validNames),
            })
          );
        }
      } catch {
        // Ignore storage write errors
      }
    })
    .catch((err: any) => {
      console.warn('[REPORTER_VERIFY_SYNC_WARN]', err?.message || err);
    });
};

export const isReporterVerified = (reporterId?: string, reporterName?: string): boolean => {
  if (!isInitialized) {
    initReporterVerification();
  }

  const name = (reporterName || '').trim();
  if (name && isExcludedAuthorName(name)) {
    return false;
  }

  const id = (reporterId || '').trim();
  if (id && verifiedReporterIds.has(id)) {
    return true;
  }

  if (name && verifiedReporterNames.has(name.toLowerCase())) {
    return true;
  }

  return false;
};

export const isUserVerifiedReporter = (user: any): boolean => {
  if (!user) return false;
  if (user.role === 'SUBSCRIBER' || user.role === 'GUEST' || user.role === 1) return false;

  const mandal = String(
    user.assignedMandal || user.mandal || user.mandalam || user.selectedMandal || ''
  ).trim();

  if (mandal) {
    return true;
  }

  return isReporterVerified(user.id, user.name);
};
