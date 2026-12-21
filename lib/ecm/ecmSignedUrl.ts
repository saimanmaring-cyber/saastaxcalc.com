/**
 * Signed storage URL lifetime helpers (isomorphic: safe on the server and in the browser).
 *
 * Certificate files and state proofs live in a private Supabase bucket and are only ever
 * handed out as short-lived signed URLs. Every cache that holds one of those URLs
 * (Redis, the in-memory browser cache, React state, localStorage) must expire it BEFORE the
 * signature does, otherwise previews, downloads and audit ZIP exports silently break.
 *
 * Rather than keeping several hand-tuned TTLs in sync, the helpers below read the real
 * expiry from the signed URL itself (Supabase signs with a JWT that carries `exp`).
 */

/** How long the server signs certificate / state-proof URLs for. */
export const CERT_SIGNED_URL_TTL_SEC = 15 * 60;

/** How long the server may cache a signed URL. Must stay well below the signing TTL. */
export const CERT_SIGNED_URL_SERVER_CACHE_SEC = 5 * 60;

/** Upper bound for the browser cache when a URL carries no readable expiry. */
export const CERT_SIGNED_URL_CLIENT_CACHE_MS = 4 * 60 * 1000;

/** A URL is treated as expired this long before its signature really lapses. */
export const SIGNED_URL_SAFETY_MARGIN_MS = 60 * 1000;

function decodeBase64Url(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    return atob(padded);
  } catch {
    return null;
  }
}

/**
 * Returns the expiry (epoch ms) encoded in a signed storage URL, or null when the URL is
 * not a signed URL / carries no readable expiry (data:, blob:, plain https, malformed).
 */
export function getSignedUrlExpiryMs(url: string | null | undefined): number | null {
  const raw = (url || "").trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  const queryStart = raw.indexOf("?");
  if (queryStart < 0) return null;
  let token = "";
  try {
    token = new URLSearchParams(raw.slice(queryStart + 1)).get("token") || "";
  } catch {
    return null;
  }
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const payloadJson = decodeBase64Url(parts[1]);
  if (!payloadJson) return null;
  try {
    const payload = JSON.parse(payloadJson) as { exp?: unknown };
    const exp = typeof payload.exp === "number" ? payload.exp : Number(payload.exp);
    if (!Number.isFinite(exp) || exp <= 0) return null;
    return exp * 1000;
  } catch {
    return null;
  }
}

/**
 * True when a file URL can still be fetched / opened. Inline (data:, blob:) and unsigned
 * URLs never expire; signed URLs are usable until shortly before their signature lapses.
 */
export function isFileUrlUsable(url: string | null | undefined, nowMs: number = Date.now()): boolean {
  const raw = (url || "").trim();
  if (!raw) return false;
  const expiresAt = getSignedUrlExpiryMs(raw);
  if (expiresAt === null) return true;
  return expiresAt - SIGNED_URL_SAFETY_MARGIN_MS > nowMs;
}

/** Returns the trimmed URL when it is still usable, otherwise an empty string. */
export function usableFileUrl(url: string | null | undefined, nowMs: number = Date.now()): string {
  const raw = (url || "").trim();
  return isFileUrlUsable(raw, nowMs) ? raw : "";
}

/**
 * When a cache entry holding `url` must be dropped: the earlier of `maxTtlMs` from now and
 * the URL's own expiry minus the safety margin.
 */
export function signedUrlCacheExpiryMs(
  url: string,
  maxTtlMs: number = CERT_SIGNED_URL_CLIENT_CACHE_MS,
  nowMs: number = Date.now()
): number {
  const ceiling = nowMs + Math.max(0, maxTtlMs);
  const expiresAt = getSignedUrlExpiryMs(url);
  if (expiresAt === null) return ceiling;
  return Math.min(ceiling, expiresAt - SIGNED_URL_SAFETY_MARGIN_MS);
}

/**
 * Milliseconds until a signed URL should be refreshed, or null when it never needs a
 * refresh (inline / unsigned URLs).
 */
export function msUntilSignedUrlRefresh(url: string | null | undefined, nowMs: number = Date.now()): number | null {
  const expiresAt = getSignedUrlExpiryMs(url);
  if (expiresAt === null) return null;
  return Math.max(0, expiresAt - SIGNED_URL_SAFETY_MARGIN_MS - nowMs);
}
