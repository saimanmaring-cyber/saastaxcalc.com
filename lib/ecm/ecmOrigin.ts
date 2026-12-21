/**
 * Cross-site request check (CSRF defence in depth).
 *
 * Session cookies are `SameSite=Lax`, which already stops browsers from attaching them to
 * cross-site POST requests. This adds a second, independent check: a state-changing request whose
 * `Origin` is not one of our own hosts is treated as unauthenticated. The cookie is shared across
 * `*.saastaxcalc.com`, so this also covers a request coming from any other sub-domain.
 *
 * Requests without an `Origin` header are allowed: browsers always send it on cross-origin
 * writes, so its absence means a non-browser caller (cron, webhooks, mail providers, curl), and
 * those carry no ambient cookie to abuse.
 */

const PRODUCTION_HOSTS = ["saastaxcalc.com", "www.saastaxcalc.com", "app.saastaxcalc.com"];
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function hostOf(value: string | null | undefined): string {
  const raw = (value || "").trim();
  if (!raw) return "";
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`).host.toLowerCase();
  } catch {
    return "";
  }
}

function trustedHosts(req: Request): Set<string> {
  const hosts = new Set<string>(PRODUCTION_HOSTS);
  for (const candidate of [
    // The host this request was addressed to (same-origin requests always match)
    req.headers.get("x-forwarded-host"),
    req.headers.get("host"),
    req.url,
    // Deployment URLs (preview deployments, custom production domain)
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
  ]) {
    const host = hostOf(candidate);
    if (host) hosts.add(host);
  }
  return hosts;
}

function isLocalDevOriginHost(host: string): boolean {
  const hostname = host.startsWith("[")
    ? host.slice(0, host.indexOf("]") + 1)
    : host.split(":")[0];
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1" ||
    hostname.endsWith(".localhost")
  );
}

/** True when the request is a read, comes from one of our own pages, or from a non-browser client. */
export function isTrustedRequestOrigin(req: Request): boolean {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return true;

  const origin = (req.headers.get("origin") || "").trim();
  if (!origin) {
    // No Origin: rely on the browser's own classification when it is present
    return (req.headers.get("sec-fetch-site") || "").toLowerCase() !== "cross-site";
  }
  if (origin === "null") return false; // sandboxed frame / opaque origin
  const originHost = hostOf(origin);
  if (!originHost) return false;
  if (trustedHosts(req).has(originHost)) return true;
  // In local development, allow localhost / loopback origins while still blocking external websites
  if (process.env.NODE_ENV !== "production" && isLocalDevOriginHost(originHost)) {
    return true;
  }
  return false;
}
