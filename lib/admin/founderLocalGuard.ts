import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { redisGetJson, redisSetJson } from "@/lib/ecm/ecmRedisCache";
import crypto from "crypto";

export const FOUNDER_ADMIN_EMAIL = (
  process.env.FOUNDER_ADMIN_EMAIL ||
  process.env.FOUNDER_ALERT_EMAIL ||
  process.env.FOUNDER_EMAIL ||
  ""
)
  .replace(/^["']|["']$/g, "")
  .trim()
  .toLowerCase();
export const ECM_ADMIN_COOKIE = "ecm_admin_session";
const ADMIN_SESSION_TTL_SEC = 60 * 60 * 12;

// In-memory revocation cache (instant on single node / local Mac) paired with Redis (shared across serverless instances)
const revokedSessionsMem = new Map<string, number>();

function pruneRevokedSessionsMem(nowMs: number) {
  if (revokedSessionsMem.size <= 500) return;
  for (const [jti, expMs] of revokedSessionsMem.entries()) {
    if (expMs <= nowMs) revokedSessionsMem.delete(jti);
  }
}

export async function revokeFounderSession(
  jti: string | undefined | null,
  ttlSec?: number
): Promise<void> {
  const cleanJti = (jti || "").trim();
  if (!cleanJti) return;
  const safeTtl = Math.max(
    60,
    Math.min(ADMIN_SESSION_TTL_SEC + 300, Math.floor(ttlSec || ADMIN_SESSION_TTL_SEC))
  );
  const nowMs = Date.now();
  pruneRevokedSessionsMem(nowMs);
  revokedSessionsMem.set(cleanJti, nowMs + safeTtl * 1000);
  await redisSetJson(`ecm:revoked_founder_session:v1:${cleanJti}`, { revokedAt: nowMs }, safeTtl);
}

export async function isFounderSessionRevoked(jti: string | undefined | null): Promise<boolean> {
  const cleanJti = (jti || "").trim();
  if (!cleanJti) return false;
  const nowMs = Date.now();
  const memExp = revokedSessionsMem.get(cleanJti);
  if (typeof memExp === "number") {
    if (memExp > nowMs) return true;
    revokedSessionsMem.delete(cleanJti);
  }
  const fromRedis = await redisGetJson<{ revokedAt?: number }>(
    `ecm:revoked_founder_session:v1:${cleanJti}`
  );
  if (fromRedis && typeof fromRedis.revokedAt === "number") {
    revokedSessionsMem.set(cleanJti, nowMs + 60 * 1000);
    return true;
  }
  return false;
}

function getAdminSigningSecret(): string {
  const configured = (
    process.env.ECM_ADMIN_SECRET ||
    process.env.ECM_SESSION_SECRET ||
    ""
  )
    .replace(/^["']|["']$/g, "")
    .trim();
  if (configured) {
    return crypto
      .createHash("sha256")
      .update(`stc-founder-admin-hmac:${configured}`)
      .digest("hex");
  }
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Missing ECM_ADMIN_SECRET in non-development environment.");
  }
  return "saastaxcalc-local-admin-secret";
}

function signAdminPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getAdminSigningSecret())
    .update(`founder-admin:${payloadB64}`)
    .digest("base64url");
}

export function isLocalAdminHost(hostHeader: string | null | undefined): boolean {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.VERCEL_ENV)
  ) {
    return false;
  }
  const raw = (hostHeader || "").trim().toLowerCase();
  if (!raw) return false;
  const hostname = raw.startsWith("[")
    ? raw.slice(0, raw.indexOf("]") + 1)
    : raw.split(":")[0];

  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1" ||
    hostname === "app.localhost"
  );
}

export function isLocalAdminRequest(req: Request): boolean {
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  return isLocalAdminHost(host);
}

export function createAdminSessionToken(email: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const exp = Math.floor(Date.now() / 1000) + ADMIN_SESSION_TTL_SEC;
  const jti = crypto.randomBytes(16).toString("base64url");
  const payloadB64 = Buffer.from(
    JSON.stringify({ email: cleanEmail, exp, jti, scope: "founder_admin" })
  ).toString("base64url");
  const sig = signAdminPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyAdminSessionToken(
  token: string | undefined | null
): { email: string; jti?: string; exp: number } | null {
  if (!FOUNDER_ADMIN_EMAIL || !token || !token.includes(".")) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;

  let expected: string;
  try {
    expected = signAdminPayload(payloadB64);
  } catch {
    return null;
  }

  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { email?: string; exp?: number; jti?: string; scope?: string };
    if (
      parsed.scope !== "founder_admin" ||
      !parsed.email ||
      parsed.email.trim().toLowerCase() !== FOUNDER_ADMIN_EMAIL ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return {
      email: FOUNDER_ADMIN_EMAIL,
      jti: typeof parsed.jti === "string" ? parsed.jti : undefined,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

function extractAdminTokenFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie") || "";
  const parts = cookieHeader.split(";").map((c) => c.trim());
  for (const part of parts) {
    if (part.startsWith(`${ECM_ADMIN_COOKIE}=`)) {
      try {
        return decodeURIComponent(part.slice(ECM_ADMIN_COOKIE.length + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function getAdminSessionFromRequest(req: Request): Promise<{ email: string } | null> {
  // A state-changing request from another site is never treated as signed in (see lib/ecmOrigin.ts)
  if (!isTrustedRequestOrigin(req)) return null;
  const rawToken = extractAdminTokenFromRequest(req);
  if (!rawToken) return null;
  const verified = verifyAdminSessionToken(rawToken);
  if (!verified) return null;
  if (verified.jti && (await isFounderSessionRevoked(verified.jti))) {
    return null;
  }
  return { email: verified.email };
}

export async function revokeAdminSessionFromRequest(req: Request): Promise<void> {
  const rawToken = extractAdminTokenFromRequest(req);
  if (!rawToken) return;
  const verified = verifyAdminSessionToken(rawToken);
  if (!verified?.jti) return;
  const remainingSec = Math.max(60, verified.exp - Math.floor(Date.now() / 1000));
  await revokeFounderSession(verified.jti, remainingSec);
}

export function buildAdminCookieHeader(email: string): string {
  const token = createAdminSessionToken(email);
  const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${ECM_ADMIN_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=${ADMIN_SESSION_TTL_SEC}`;
}

export function buildClearAdminCookieHeader(): string {
  const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${ECM_ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=0`;
}

export async function requireLocalFounder(
  req: Request
): Promise<{ ok: true; email: string } | { ok: false; status: 404 | 401 | 500; error: string }> {
  if (!isLocalAdminRequest(req)) {
    return { ok: false, status: 404, error: "Not found" };
  }
  if (!FOUNDER_ADMIN_EMAIL) {
    return {
      ok: false,
      status: 500,
      error: "Founder account email is not configured on the server.",
    };
  }
  const session = await getAdminSessionFromRequest(req);
  if (!session || session.email !== FOUNDER_ADMIN_EMAIL) {
    return { ok: false, status: 401, error: "Founder sign-in required." };
  }
  return { ok: true, email: session.email };
}
