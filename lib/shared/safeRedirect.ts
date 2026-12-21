/**
 * Post-login redirect safety (isomorphic: used by the login page, the dashboard and the server).
 *
 * `?next=` is attacker-controllable (anyone can craft a login link), so it is only honoured when
 * it is an allowlisted in-app path. A prefix test such as `startsWith("/") && !startsWith("//")`
 * is NOT enough: browsers treat `\` as `/`, so `/\evil.example` resolves to `https://evil.example/`.
 * The value is therefore parsed the way a browser would parse it and must stay on our own origin.
 */

/** Request header set by `proxy.ts` so server layouts can see the path + query being requested. */
export const ECM_RETURN_PATH_HEADER = "x-ecm-return-path";

/**
 * Only these in-app destinations may be used as a post-login target:
 *  - the dashboard / profile, with or without the `/exemptions` prefix used on the marketing host
 *  - the dashboard section paths served on the app host (see `rewrites()` in next.config.ts)
 */
const POST_LOGIN_PATH_RE =
  /^\/(?:(?:exemptions\/)?(?:dashboard|profile)|customers|certificates|forms-library|compliance|reports|alerts|audit-trail|integrations|settings)(?:\/|$)/;

/** Placeholder origin used purely to detect whether a value escapes to another origin. */
const PARSE_BASE = "https://internal.invalid";

const MAX_RETURN_PATH_LENGTH = 1024;

/**
 * Returns a safe same-origin path (`/path?query#hash`) for a post-login redirect, or null when
 * the value is missing, malformed, points at another origin, or is not an allowlisted app path.
 */
export function sanitizePostLoginPath(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || value.length > MAX_RETURN_PATH_LENGTH) return null;
  // Must be a single-slash absolute path. Backslashes and control characters are never legitimate
  // here and are the classic ways to smuggle a scheme-relative URL past a prefix check.
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;

  let parsed: URL;
  try {
    parsed = new URL(value, PARSE_BASE);
  } catch {
    return null;
  }
  if (parsed.origin !== PARSE_BASE || parsed.username || parsed.password) return null;
  if (!POST_LOGIN_PATH_RE.test(parsed.pathname)) return null;
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

/**
 * Builds the `next=<path>` query fragment for a login redirect from the current location, or an
 * empty string when the current location is not a valid return target.
 */
export function buildLoginNextParam(currentPathWithQuery: string | null | undefined): string {
  const safe = sanitizePostLoginPath(currentPathWithQuery);
  return safe ? `next=${encodeURIComponent(safe)}` : "";
}

/**
 * Resolves where to send a user after a successful login.
 * Order: a valid `next` path, then a valid `view` deep link, then the dashboard itself.
 */
export function resolvePostLoginTarget(params: {
  dashboardPath: string;
  next?: string | null;
  view?: string | null;
}): string {
  const safeNext = sanitizePostLoginPath(params.next);
  if (safeNext) return safeNext;
  const view = (params.view || "").trim();
  if (view && /^[a-z0-9_-]{1,40}$/i.test(view)) {
    return `${params.dashboardPath}?view=${encodeURIComponent(view)}`;
  }
  return params.dashboardPath;
}
