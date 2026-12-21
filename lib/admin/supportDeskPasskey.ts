import crypto from "crypto";
import { redisDel, redisGetJson, redisSetJson } from "@/lib/ecm/ecmRedisCache";
import { resolveFrom } from "@/lib/shared/resendFrom";

export interface StoredSupportPasskey {
  id: string; // base64url credential ID
  label: string; // e.g. "iPhone Face ID" or "MacBook Touch ID"
  publicKeySpkiB64: string; // base64url DER SPKI public key
  algorithm: number; // -7 (ES256 / P-256) or -257 (RS256)
  signCount: number;
  createdAt: string;
  lastUsedAt?: string;
}

interface StoredChallenge {
  challenge: string; // base64url
  kind: "register" | "login";
  rpId: string;
  createdAt: string;
}

interface StoredMagicToken {
  email: string;
  gate: string;
  createdAt: string;
}

const PASSKEYS_REDIS_KEY = "ecm:support:passkeys:v1";
const PASSKEYS_TTL_SEC = 60 * 60 * 24 * 365; // 1 year (refreshed on use)
const CHALLENGE_TTL_SEC = 300; // 5 minutes
const MAGIC_LINK_TTL_SEC = 300; // 5 minutes

// In-memory fallback so local testing works smoothly even if Redis is briefly unreachable
let memoryPasskeys: StoredSupportPasskey[] = [];
const memoryChallenges = new Map<string, { data: StoredChallenge; expMs: number }>();
const memoryMagicTokens = new Map<string, { data: StoredMagicToken; expMs: number }>();

function cleanEnv(val?: string | null): string {
  return (val || "").replace(/^["']|["']$/g, "").trim();
}

export function resolveRequestOriginAndRpId(req: Request): { origin: string; rpId: string } {
  const originHeader = (req.headers.get("origin") || "").trim();
  if (originHeader) {
    try {
      const u = new URL(originHeader);
      return { origin: u.origin, rpId: u.hostname };
    } catch {
      // fall through
    }
  }
  const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost").trim();
  const proto =
    (req.headers.get("x-forwarded-proto") || "").trim() ||
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  const hostname = host.split(":")[0].toLowerCase();
  return { origin: `${proto}://${host}`, rpId: hostname };
}

export async function listSupportPasskeys(): Promise<StoredSupportPasskey[]> {
  const fromRedis = await redisGetJson<StoredSupportPasskey[]>(PASSKEYS_REDIS_KEY);
  if (Array.isArray(fromRedis)) {
    memoryPasskeys = fromRedis;
    return fromRedis;
  }
  return memoryPasskeys;
}

export async function saveSupportPasskeys(list: StoredSupportPasskey[]): Promise<void> {
  const clean = list.slice(0, 10);
  memoryPasskeys = clean;
  await redisSetJson(PASSKEYS_REDIS_KEY, clean, PASSKEYS_TTL_SEC);
}

export async function issueWebAuthnChallenge(
  kind: "register" | "login",
  rpId: string
): Promise<{ challengeId: string; challenge: string }> {
  const challengeId = crypto.randomBytes(16).toString("hex");
  const challenge = crypto.randomBytes(32).toString("base64url");
  const record: StoredChallenge = {
    challenge,
    kind,
    rpId,
    createdAt: new Date().toISOString(),
  };
  memoryChallenges.set(challengeId, {
    data: record,
    expMs: Date.now() + CHALLENGE_TTL_SEC * 1000,
  });
  await redisSetJson(`ecm:support:chal:${challengeId}`, record, CHALLENGE_TTL_SEC);
  return { challengeId, challenge };
}

export async function consumeWebAuthnChallenge(
  challengeId: string,
  expectedKind: "register" | "login"
): Promise<StoredChallenge | null> {
  if (!challengeId) return null;
  const redisKey = `ecm:support:chal:${challengeId}`;
  const fromRedis = await redisGetJson<StoredChallenge>(redisKey);
  await redisDel(redisKey);

  const fromMem = memoryChallenges.get(challengeId);
  memoryChallenges.delete(challengeId);

  const found =
    fromRedis || (fromMem && fromMem.expMs > Date.now() ? fromMem.data : null);
  if (!found || found.kind !== expectedKind) return null;
  return found;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function verifyClientDataJson(params: {
  clientDataJsonB64: string;
  expectedType: "webauthn.create" | "webauthn.get";
  expectedChallenge: string;
  expectedOrigin: string;
}): { ok: boolean; error?: string } {
  try {
    const raw = Buffer.from(params.clientDataJsonB64, "base64url").toString("utf8");
    const parsed = JSON.parse(raw) as {
      type?: string;
      challenge?: string;
      origin?: string;
    };
    if (parsed.type !== params.expectedType) {
      return { ok: false, error: "Invalid passkey response type." };
    }
    if (!parsed.challenge || !timingSafeEqualStr(parsed.challenge, params.expectedChallenge)) {
      return { ok: false, error: "Sign-in challenge expired. Please try again." };
    }
    if (!parsed.origin || parsed.origin !== params.expectedOrigin) {
      return { ok: false, error: "Passkey origin mismatch." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not read passkey verification data." };
  }
}

export function verifyPasskeyAssertion(params: {
  passkey: StoredSupportPasskey;
  authenticatorDataB64: string;
  clientDataJsonB64: string;
  signatureB64: string;
  expectedChallenge: string;
  expectedOrigin: string;
  expectedRpId: string;
}): { ok: boolean; nextSignCount?: number; error?: string } {
  const clientCheck = verifyClientDataJson({
    clientDataJsonB64: params.clientDataJsonB64,
    expectedType: "webauthn.get",
    expectedChallenge: params.expectedChallenge,
    expectedOrigin: params.expectedOrigin,
  });
  if (!clientCheck.ok) return { ok: false, error: clientCheck.error };

  try {
    const authData = Buffer.from(params.authenticatorDataB64, "base64url");
    if (authData.length < 37) {
      return { ok: false, error: "Invalid authenticator data." };
    }

    // 1. Check rpIdHash (bytes 0..31)
    const rpIdHash = authData.subarray(0, 32);
    const expectedRpIdHash = crypto.createHash("sha256").update(params.expectedRpId).digest();
    if (!crypto.timingSafeEqual(rpIdHash, expectedRpIdHash)) {
      return { ok: false, error: "Device passkey does not match this domain." };
    }

    // 2. Check flags (byte 32): User Present (0x01) AND User Verified (0x04 — Face ID / Touch ID / PIN)
    const flags = authData[32];
    const userPresent = Boolean(flags & 0x01);
    const userVerified = Boolean(flags & 0x04);
    if (!userPresent || !userVerified) {
      return { ok: false, error: "Biometric or device verification is required." };
    }

    // 3. Check signCount rollback protection (bytes 33..36)
    const signCount = authData.readUInt32BE(33);
    if (params.passkey.signCount > 0 && signCount > 0 && signCount <= params.passkey.signCount) {
      return { ok: false, error: "Security check failed for this device key." };
    }

    // 4. Verify cryptographic signature over authenticatorData || SHA-256(clientDataJSON)
    const clientDataBytes = Buffer.from(params.clientDataJsonB64, "base64url");
    const clientDataHash = crypto.createHash("sha256").update(clientDataBytes).digest();
    const signedData = Buffer.concat([authData, clientDataHash]);
    const signature = Buffer.from(params.signatureB64, "base64url");

    const spkiDer = Buffer.from(params.passkey.publicKeySpkiB64, "base64url");
    const publicKey = crypto.createPublicKey({ key: spkiDer, format: "der", type: "spki" });

    const valid = crypto.verify("sha256", signedData, publicKey, signature);
    if (!valid) {
      return { ok: false, error: "Device signature could not be verified." };
    }

    return { ok: true, nextSignCount: signCount };
  } catch {
    return { ok: false, error: "Could not verify device passkey." };
  }
}

export function validateNewPasskeySpki(publicKeySpkiB64: string): boolean {
  try {
    const der = Buffer.from(publicKeySpkiB64, "base64url");
    if (der.length < 32 || der.length > 2048) return false;
    const keyObj = crypto.createPublicKey({ key: der, format: "der", type: "spki" });
    return keyObj.type === "public";
  } catch {
    return false;
  }
}

// ============================================================================
// One-Time 5-Minute Magic Link Tokens
// ============================================================================

export async function createMagicLinkToken(email: string, gate: string): Promise<string> {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const record: StoredMagicToken = {
    email: email.trim().toLowerCase(),
    gate,
    createdAt: new Date().toISOString(),
  };

  memoryMagicTokens.set(tokenHash, {
    data: record,
    expMs: Date.now() + MAGIC_LINK_TTL_SEC * 1000,
  });
  await redisSetJson(`ecm:support:magic:${tokenHash}`, record, MAGIC_LINK_TTL_SEC);
  return rawToken;
}

export async function consumeMagicLinkToken(
  rawToken: string,
  expectedGate: string
): Promise<{ email: string } | null> {
  if (!rawToken || rawToken.length < 20) return null;
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const redisKey = `ecm:support:magic:${tokenHash}`;

  const fromRedis = await redisGetJson<StoredMagicToken>(redisKey);
  await redisDel(redisKey);

  const fromMem = memoryMagicTokens.get(tokenHash);
  memoryMagicTokens.delete(tokenHash);

  const found =
    fromRedis || (fromMem && fromMem.expMs > Date.now() ? fromMem.data : null);
  if (!found || !timingSafeEqualStr(found.gate, expectedGate)) return null;
  return { email: found.email };
}

export async function sendSupportDeskMagicLinkEmail(params: {
  toEmail: string;
  magicUrl: string;
}): Promise<{ ok: boolean; error?: string }> {
  const apiKey = cleanEnv(process.env.RESEND_API_KEY);
  if (!apiKey) {
    return { ok: false, error: "Email sending is not configured on this server." };
  }

  const fromEmail = resolveFrom(
    cleanEnv(process.env.RESEND_FROM_EMAIL) || cleanEnv(process.env.ECM_FROM_EMAIL),
    "SaaSTaxCalc Support <support@saastaxcalc.com>"
  );
  const fromHeader = fromEmail.includes("<")
    ? fromEmail
    : `SaaSTaxCalc Support <${fromEmail}>`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:540px;margin:0 auto;background:#fafbf7;border:1px solid #d5dbc9;border-radius:14px;overflow:hidden;">
      <div style="background:#17231d;color:#fafbf7;padding:18px 22px;">
        <div style="font-size:12px;opacity:0.85;">SaaSTaxCalc · Private Sign-In Link</div>
        <h2 style="margin:6px 0 0;font-size:18px;font-weight:700;">Open your Support Desk</h2>
      </div>
      <div style="padding:22px;color:#111a16;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 14px;">Tap the button below to sign in to your private Support Desk. This link works <strong>once</strong> and expires in <strong>5 minutes</strong>.</p>
        <p style="margin:0 0 18px;">
          <a href="${params.magicUrl}" style="display:inline-block;background:#17231d;color:#fafbf7;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:10px;">Sign in to Support Desk</a>
        </p>
        <p style="margin:0;font-size:12.5px;color:#5b685c;">If you didn&apos;t request this link, you can safely ignore this email.</p>
      </div>
    </div>
  `;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromHeader,
        to: [params.toEmail],
        subject: "Your 5-minute Support Desk sign-in link",
        text: `Open your private Support Desk (works once, expires in 5 minutes):\n\n${params.magicUrl}\n\nIf you didn't request this link, you can safely ignore this email.`,
        html,
      }),
    });
    if (!res.ok) {
      return { ok: false, error: "Could not send the sign-in email right now." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not reach the email service right now." };
  }
}
