import crypto from "crypto";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import {
  FOUNDER_ADMIN_EMAIL,
  getAdminSessionFromRequest,
  isFounderSessionRevoked,
  isLocalAdminRequest,
  revokeFounderSession,
} from "@/lib/admin/founderLocalGuard";

export const SUPPORT_DESK_COOKIE = "ecm_support_desk_session";
const SUPPORT_DESK_SESSION_TTL_SEC = 60 * 60 * 12;
let warnedCronSecretFallback = false;

function getSupportDeskSigningSecret(): string {
  const dedicated = (
    process.env.ECM_SUPPORT_DESK_SECRET ||
    process.env.ECM_ADMIN_SECRET ||
    process.env.ECM_SESSION_SECRET ||
    ""
  )
    .replace(/^["']|["']$/g, "")
    .trim();
  if (dedicated) {
    return crypto
      .createHash("sha256")
      .update(`stc-support-desk-hmac:${dedicated}`)
      .digest("hex");
  }
  const legacyCronSecret = (process.env.CRON_SECRET || "")
    .replace(/^["']|["']$/g, "")
    .trim();
  if (legacyCronSecret) {
    if (!warnedCronSecretFallback) {
      warnedCronSecretFallback = true;
      console.warn(
        "[supportDeskAuth] Set a dedicated ECM_SUPPORT_DESK_SECRET environment variable instead of falling back to CRON_SECRET."
      );
    }
    return crypto
      .createHash("sha256")
      .update(`stc-support-desk-hmac:${legacyCronSecret}`)
      .digest("hex");
  }
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Missing ECM_SUPPORT_DESK_SECRET in non-development environment.");
  }
  return "saastaxcalc-local-support-desk-secret";
}

function signSupportDeskPayload(payloadB64: string): string {
  return crypto
    .createHmac("sha256", getSupportDeskSigningSecret())
    .update(`support-desk:${payloadB64}`)
    .digest("base64url");
}

export function createSupportDeskSessionToken(email: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const exp = Math.floor(Date.now() / 1000) + SUPPORT_DESK_SESSION_TTL_SEC;
  const jti = crypto.randomBytes(16).toString("base64url");
  const payloadB64 = Buffer.from(
    JSON.stringify({ email: cleanEmail, exp, jti, scope: "support_desk" })
  ).toString("base64url");
  const sig = signSupportDeskPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySupportDeskSessionToken(
  token: string | undefined | null
): { email: string; jti?: string; exp: number } | null {
  if (!FOUNDER_ADMIN_EMAIL || !token || !token.includes(".")) return null;
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return null;

  let expected: string;
  try {
    expected = signSupportDeskPayload(payloadB64);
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
      parsed.scope !== "support_desk" ||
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

function extractSupportDeskTokenFromRequest(req: Request): string | null {
  const cookieHeader = req.headers.get("cookie") || "";
  const parts = cookieHeader.split(";").map((c) => c.trim());
  for (const part of parts) {
    if (part.startsWith(`${SUPPORT_DESK_COOKIE}=`)) {
      try {
        return decodeURIComponent(part.slice(SUPPORT_DESK_COOKIE.length + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function getSupportDeskSessionFromRequest(
  req: Request
): Promise<{ email: string } | null> {
  if (!isTrustedRequestOrigin(req)) return null;

  const rawToken = extractSupportDeskTokenFromRequest(req);
  if (rawToken) {
    const verified = verifySupportDeskSessionToken(rawToken);
    if (verified && !(verified.jti && (await isFounderSessionRevoked(verified.jti)))) {
      return { email: verified.email };
    }
  }

  // On local development, also honor an active local Founder Admin session
  if (isLocalAdminRequest(req)) {
    const localSession = await getAdminSessionFromRequest(req);
    if (localSession && localSession.email === FOUNDER_ADMIN_EMAIL) {
      return localSession;
    }
  }

  return null;
}

export async function revokeSupportDeskSessionFromRequest(req: Request): Promise<void> {
  const rawToken = extractSupportDeskTokenFromRequest(req);
  if (!rawToken) return;
  const verified = verifySupportDeskSessionToken(rawToken);
  if (!verified?.jti) return;
  const remainingSec = Math.max(60, verified.exp - Math.floor(Date.now() / 1000));
  await revokeFounderSession(verified.jti, remainingSec);
}

export function buildSupportDeskCookieHeader(email: string): string {
  const token = createSupportDeskSessionToken(email);
  const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SUPPORT_DESK_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=${SUPPORT_DESK_SESSION_TTL_SEC}`;
}

export function buildClearSupportDeskCookieHeader(): string {
  const secureFlag = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SUPPORT_DESK_COOKIE}=; Path=/; HttpOnly; SameSite=Lax${secureFlag}; Max-Age=0`;
}

export async function requireSupportDeskFounder(
  req: Request
): Promise<{ ok: true; email: string } | { ok: false; status: 401 | 500; error: string }> {
  if (!FOUNDER_ADMIN_EMAIL) {
    return {
      ok: false,
      status: 500,
      error: "Founder account email is not configured on the server.",
    };
  }
  const session = await getSupportDeskSessionFromRequest(req);
  if (!session || session.email !== FOUNDER_ADMIN_EMAIL) {
    return { ok: false, status: 401, error: "Please sign in to the Support Desk." };
  }
  return { ok: true, email: session.email };
}
