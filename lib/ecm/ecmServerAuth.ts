import crypto from "crypto";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";

export const ECM_SESSION_COOKIE = "ecm_session";
const SESSION_TTL_REMEMBER_SEC = 60 * 60 * 24 * 30; // 30 days
const SESSION_TTL_SHORT_SEC = 60 * 60 * 24; // 24 hours

function getSigningSecret(): string {
  const configured = (
    process.env.ECM_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  )
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Missing server signing secret in production environment.");
    }
    return "saastaxcalc-local-dev-secret";
  }
  return configured;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(payloadB64)
    .digest("base64url");
}

export function createSessionToken(email: string, rememberMe = true): string {
  const cleanEmail = email.trim().toLowerCase();
  const ttl = rememberMe ? SESSION_TTL_REMEMBER_SEC : SESSION_TTL_SHORT_SEC;
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + ttl;
  const payloadB64 = Buffer.from(
    JSON.stringify({ email: cleanEmail, iat, exp, rem: Boolean(rememberMe) })
  ).toString("base64url");
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined | null
): { email: string; iat: number; rememberMe: boolean } | null {
  if (!token || !token.includes(".")) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;

  const expected = signPayload(payloadB64);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      email?: string;
      iat?: number;
      exp?: number;
      rem?: boolean;
    };
    if (!parsed.email || typeof parsed.exp !== "number") return null;
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    const iat = typeof parsed.iat === "number" ? parsed.iat : 0;
    const rememberMe =
      typeof parsed.rem === "boolean"
        ? parsed.rem
        : parsed.exp - iat > SESSION_TTL_SHORT_SEC + 60;
    return { email: parsed.email.trim().toLowerCase(), iat, rememberMe };
  } catch {
    return null;
  }
}

export function isSessionRevokedByPasswordChange(
  sessionIat: number | undefined,
  passwordChangedAt: unknown
): boolean {
  const changedAt = typeof passwordChangedAt === "number" ? passwordChangedAt : 0;
  if (!changedAt) return false;
  return (sessionIat || 0) < changedAt;
}

export function getSessionFromRequest(
  req: Request
): { email: string; iat: number; rememberMe: boolean } | null {
  // A state-changing request from another site is never treated as signed in (see lib/ecmOrigin.ts).
  // Enforced here so every route that relies on the session cookie is covered automatically.
  if (!isTrustedRequestOrigin(req)) return null;
  const cookieHeader = req.headers.get("cookie") || "";
  const parts = cookieHeader.split(";").map((c) => c.trim());
  for (const part of parts) {
    if (part.startsWith(`${ECM_SESSION_COOKIE}=`)) {
      try {
        const val = decodeURIComponent(part.slice(ECM_SESSION_COOKIE.length + 1));
        return verifySessionToken(val);
      } catch {
        return null;
      }
    }
  }
  return null;
}

export const ECM_AUTH_FLAG_COOKIE = "ecm_auth_flag";

function getSharedCookieDomainPart(): string {
  if (process.env.NODE_ENV === "production" && process.env.VERCEL_ENV === "production") {
    return "; Domain=.saastaxcalc.com";
  }
  return "";
}

export function buildSessionCookieHeader(email: string, rememberMe = true): string {
  const token = createSessionToken(email, rememberMe);
  const isProd = process.env.NODE_ENV === "production";
  const maxAgePart = rememberMe ? `; Max-Age=${SESSION_TTL_REMEMBER_SEC}` : "";
  const domainPart = getSharedCookieDomainPart();
  return `${ECM_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${maxAgePart}${domainPart}${isProd ? "; Secure" : ""}`;
}

export function buildAuthFlagCookieHeader(rememberMe = true): string {
  const isProd = process.env.NODE_ENV === "production";
  const maxAgePart = rememberMe ? `; Max-Age=${SESSION_TTL_REMEMBER_SEC}` : "";
  const domainPart = getSharedCookieDomainPart();
  return `${ECM_AUTH_FLAG_COOKIE}=1; Path=/; SameSite=Lax${maxAgePart}${domainPart}${isProd ? "; Secure" : ""}`;
}

export function buildClearSessionCookieHeader(includeDomain = false): string {
  const isProd = process.env.NODE_ENV === "production";
  const domainPart = includeDomain ? getSharedCookieDomainPart() : "";
  return `${ECM_SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${domainPart}${isProd ? "; Secure" : ""}`;
}

export function buildClearAuthFlagCookieHeader(includeDomain = false): string {
  const isProd = process.env.NODE_ENV === "production";
  const domainPart = includeDomain ? getSharedCookieDomainPart() : "";
  return `${ECM_AUTH_FLAG_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0${domainPart}${isProd ? "; Secure" : ""}`;
}

export function applySessionCookies(headers: Headers, email: string, rememberMe = true): void {
  headers.append("Set-Cookie", buildSessionCookieHeader(email, rememberMe));
  headers.append("Set-Cookie", buildAuthFlagCookieHeader(rememberMe));
}

export function applyClearSessionCookies(headers: Headers): void {
  // Clear both host-only and shared .saastaxcalc.com cookies so old host-only cookies never linger
  headers.append("Set-Cookie", buildClearSessionCookieHeader(false));
  headers.append("Set-Cookie", buildClearAuthFlagCookieHeader(false));
  if (getSharedCookieDomainPart()) {
    headers.append("Set-Cookie", buildClearSessionCookieHeader(true));
    headers.append("Set-Cookie", buildClearAuthFlagCookieHeader(true));
  }
}

/** Salted scrypt password hash: "scrypt:<saltHex>:<derivedHex>" */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

/** Constant-time verification of a password against a stored scrypt hash. */
export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith("scrypt:")) return false;
  const parts = storedHash.split(":");
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, "hex");
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** HMAC-SHA256 hash for short-lived 6-digit password reset codes. */
export function hashResetCode(email: string, code: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const cleanCode = code.replace(/\s+/g, "").trim();
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(`reset:${cleanEmail}:${cleanCode}`)
    .digest("hex");
}

export function verifyResetCode(email: string, code: string, storedHash: string): boolean {
  if (!storedHash) return false;
  const candidate = hashResetCode(email, code);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Keyed hash prevents offline guessing of six-digit signup codes from a database leak. */
export function hashSignupCode(email: string, code: string): string {
  return crypto.createHmac("sha256", getSigningSecret())
    .update(`signup_otp:${email.trim().toLowerCase()}:${code.trim()}`)
    .digest("hex");
}

export function isValidCronRequest(req: Request): boolean {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret) return false;
  const auth = req.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(auth);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Lightweight sliding-window rate limiter (in-memory per server instance). */
const rateBuckets = new Map<string, number[]>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const cutoff = now - windowMs;
  const prev = (rateBuckets.get(key) || []).filter((ts) => ts > cutoff);
  if (prev.length >= maxRequests) {
    const oldest = prev[0] || now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    rateBuckets.set(key, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  rateBuckets.set(key, prev);
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.every((ts) => ts <= cutoff)) rateBuckets.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

/**
 * Distributed rate limiter backed by Upstash Redis when configured (persists across
 * Vercel serverless instances), with automatic fallback to local in-memory rate limiting.
 */
export async function checkRateLimitDistributed(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number }> {
  const { redisRateLimit } = await import("@/lib/ecm/ecmRedisCache");
  const distributed = await redisRateLimit(key, maxRequests, windowMs);
  if (distributed !== null) {
    return distributed;
  }
  return checkRateLimit(key, maxRequests, windowMs);
}

export function getClientIp(req: Request): string {
  // Prefer platform-set trusted headers that cannot be spoofed by clients.
  // `x-real-ip` is only trusted after the platform/CDN headers because a bare
  // deployment may pass a client-supplied value straight through.
  const vercelFwd = req.headers.get("x-vercel-forwarded-for");
  if (vercelFwd) return vercelFwd.split(",")[0].trim();
  const cfIp = req.headers.get("cf-connecting-ip");
  if (cfIp && req.headers.get("cf-ray")) return cfIp.trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length > 0) return parts[parts.length - 1];
  }
  return "unknown";
}

/**
 * Escapes PostgreSQL `ILIKE` wildcards (`%`, `_`, `\`) so a user-supplied value can be
 * used as a case-insensitive EXACT match. Without this, an email such as
 * `john_doe@x.com` acts as a pattern that also matches `john-doe@x.com`, letting team
 * management writes hit the wrong rows. Mirrors the escaping already used for
 * `contact_email` lookups in lib/ecmServerOrg.ts.
 */
export function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}
