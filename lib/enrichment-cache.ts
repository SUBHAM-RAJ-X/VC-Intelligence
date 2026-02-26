type CacheEntry<T> = {
  data: T;
  cachedAt: number;
};

const enrichmentCache = new Map<string, CacheEntry<unknown>>();
const lastEnrichmentAttempt = new Map<string, number>();

const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 30 * 1000;

function getCacheTtlMs() {
  const raw = process.env.ENRICH_CACHE_TTL_MS;
  if (!raw) return DEFAULT_CACHE_TTL_MS;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 0) return DEFAULT_CACHE_TTL_MS;
  return parsed;
}

export function getCachedEnrichment<T>(companyId: string): T | null {
  const hit = enrichmentCache.get(companyId);
  if (!hit) return null;

  const age = Date.now() - hit.cachedAt;
  if (age > getCacheTtlMs()) {
    enrichmentCache.delete(companyId);
    return null;
  }

  return hit.data as T;
}

export function setCachedEnrichment<T>(companyId: string, data: T) {
  enrichmentCache.set(companyId, { data, cachedAt: Date.now() });
}

export function checkRateLimit(companyId: string) {
  const now = Date.now();
  const lastAttemptAt = lastEnrichmentAttempt.get(companyId);
  if (!lastAttemptAt) return { allowed: true, retryAfterMs: 0 };

  const elapsed = now - lastAttemptAt;
  if (elapsed >= RATE_LIMIT_WINDOW_MS) return { allowed: true, retryAfterMs: 0 };

  return {
    allowed: false,
    retryAfterMs: RATE_LIMIT_WINDOW_MS - elapsed
  };
}

export function markEnrichmentAttempt(companyId: string) {
  lastEnrichmentAttempt.set(companyId, Date.now());
}
