import { NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { FOUNDER_ADMIN_EMAIL } from "@/lib/admin/founderLocalGuard";
import {
  buildClearSupportDeskCookieHeader,
  buildSupportDeskCookieHeader,
  getSupportDeskSessionFromRequest,
  revokeSupportDeskSessionFromRequest,
} from "@/lib/admin/supportDeskAuth";
import { isValidSupportDeskGate } from "@/lib/admin/supportDeskGate";
import {
  consumeMagicLinkToken,
  consumeWebAuthnChallenge,
  createMagicLinkToken,
  issueWebAuthnChallenge,
  listSupportPasskeys,
  resolveRequestOriginAndRpId,
  saveSupportPasskeys,
  sendSupportDeskMagicLinkEmail,
  StoredSupportPasskey,
  validateNewPasskeySpki,
  verifyClientDataJson,
  verifyPasskeyAssertion,
} from "@/lib/admin/supportDeskPasskey";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const action = (url.searchParams.get("action") || "").trim();
  const gate = (url.searchParams.get("gate") || "").trim();

  // 1. Verify a 1-time 5-minute Magic Link click and redirect straight into the hidden desk
  if (action === "verify_magic") {
    if (!isValidSupportDeskGate(gate)) {
      return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    }
    const token = (url.searchParams.get("token") || "").trim();
    const { origin } = resolveRequestOriginAndRpId(req);
    const consumed = await consumeMagicLinkToken(token, gate);
    if (!consumed || consumed.email !== FOUNDER_ADMIN_EMAIL) {
      return NextResponse.redirect(`${origin}/desk/${encodeURIComponent(gate)}/?link=expired`);
    }
    const res = NextResponse.redirect(`${origin}/desk/${encodeURIComponent(gate)}/`);
    res.headers.set("Set-Cookie", buildSupportDeskCookieHeader(FOUNDER_ADMIN_EMAIL));
    res.headers.set("Cache-Control", "no-store, max-age=0");
    return res;
  }

  // 2. Session & passkey availability check
  const session = await getSupportDeskSessionFromRequest(req);
  if (!session && !isValidSupportDeskGate(gate)) {
    return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
  }

  const passkeys = await listSupportPasskeys();
  return NextResponse.json(
    {
      ok: true,
      authenticated: Boolean(session),
      email: session?.email || null,
      hasPasskey: passkeys.length > 0,
      passkeys: session
        ? passkeys.map((p) => ({
            id: p.id,
            label: p.label,
            createdAt: p.createdAt,
            lastUsedAt: p.lastUsedAt || null,
          }))
        : [],
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  const action = String(body.action || "").trim();
  const gate = String(body.gate || "").trim();

  if (action === "logout") {
    await revokeSupportDeskSessionFromRequest(req);
    const res = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
    res.headers.set("Set-Cookie", buildClearSupportDeskCookieHeader());
    return res;
  }

  if (!FOUNDER_ADMIN_EMAIL) {
    return NextResponse.json(
      { ok: false, error: "Founder email is not configured on this server." },
      { status: 500 }
    );
  }

  const ip = getClientIp(req);
  const { origin, rpId } = resolveRequestOriginAndRpId(req);

  // ---- Request a 5-minute single-use sign-in link ----
  if (action === "request_magic_link") {
    if (!isValidSupportDeskGate(gate)) {
      return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    }
    const rl = await checkRateLimitDistributed(`support_magic:${ip}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: `Please wait ${rl.retryAfterSec} seconds before requesting another link.` },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const token = await createMagicLinkToken(FOUNDER_ADMIN_EMAIL, gate);
    const magicUrl = `${origin}/api/support-desk/auth/?action=verify_magic&gate=${encodeURIComponent(
      gate
    )}&token=${encodeURIComponent(token)}`;
    const sent = await sendSupportDeskMagicLinkEmail({
      toEmail: FOUNDER_ADMIN_EMAIL,
      magicUrl,
    });
    if (!sent.ok) {
      return NextResponse.json(
        { ok: false, error: sent.error || "Could not send sign-in email." },
        { status: 500 }
      );
    }
    return NextResponse.json({
      ok: true,
      message: "A 5-minute sign-in link has been sent to your private founder inbox.",
    });
  }

  // ---- Passkey (Face ID / Touch ID) Sign-In Step 1: Issue Challenge ----
  if (action === "passkey_login_options") {
    if (!isValidSupportDeskGate(gate)) {
      return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    }
    const rl = await checkRateLimitDistributed(`support_pk_opt:${ip}`, 20, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: `Too many attempts. Try again in ${rl.retryAfterSec}s.` },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }
    const passkeys = await listSupportPasskeys();
    if (passkeys.length === 0) {
      return NextResponse.json(
        { ok: false, error: "No Face ID or Touch ID device is registered yet. Use the 5-minute email link first." },
        { status: 400 }
      );
    }
    const { challengeId, challenge } = await issueWebAuthnChallenge("login", rpId);
    return NextResponse.json(
      {
        ok: true,
        challengeId,
        challenge,
        rpId,
        allowCredentials: passkeys.map((p) => ({ id: p.id, type: "public-key" })),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  // ---- Passkey (Face ID / Touch ID) Sign-In Step 2: Verify Signature ----
  if (action === "passkey_login_verify") {
    if (!isValidSupportDeskGate(gate)) {
      return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });
    }
    const rl = await checkRateLimitDistributed(`support_pk_ver:${ip}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: `Too many sign-in attempts. Try again in ${rl.retryAfterSec}s.` },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const challengeId = String(body.challengeId || "").trim();
    const credentialId = String(body.credentialId || "").trim();
    const authenticatorData = String(body.authenticatorData || "").trim();
    const clientDataJSON = String(body.clientDataJSON || "").trim();
    const signature = String(body.signature || "").trim();

    const storedChal = await consumeWebAuthnChallenge(challengeId, "login");
    if (!storedChal) {
      return NextResponse.json(
        { ok: false, error: "Sign-in prompt expired. Please try Face ID / Touch ID again." },
        { status: 401 }
      );
    }

    const passkeys = await listSupportPasskeys();
    const matched = passkeys.find((p) => p.id === credentialId);
    if (!matched) {
      return NextResponse.json(
        { ok: false, error: "This device is not recognized. Use the 5-minute email link to sign in." },
        { status: 401 }
      );
    }

    const verified = verifyPasskeyAssertion({
      passkey: matched,
      authenticatorDataB64: authenticatorData,
      clientDataJsonB64: clientDataJSON,
      signatureB64: signature,
      expectedChallenge: storedChal.challenge,
      expectedOrigin: origin,
      expectedRpId: storedChal.rpId,
    });
    if (!verified.ok) {
      return NextResponse.json(
        { ok: false, error: verified.error || "Could not verify device." },
        { status: 401 }
      );
    }

    const updatedPasskeys = passkeys.map((p) =>
      p.id === matched.id
        ? {
            ...p,
            signCount:
              typeof verified.nextSignCount === "number" ? verified.nextSignCount : p.signCount,
            lastUsedAt: new Date().toISOString(),
          }
        : p
    );
    await saveSupportPasskeys(updatedPasskeys);

    const res = NextResponse.json(
      { ok: true, email: FOUNDER_ADMIN_EMAIL },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
    res.headers.set("Set-Cookie", buildSupportDeskCookieHeader(FOUNDER_ADMIN_EMAIL));
    return res;
  }

  // ---- Authenticated Device Management: Register / Remove Face ID / Touch ID ----
  const session = await getSupportDeskSessionFromRequest(req);
  if (!session || session.email !== FOUNDER_ADMIN_EMAIL) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }

  if (action === "passkey_register_options") {
    const passkeys = await listSupportPasskeys();
    const { challengeId, challenge } = await issueWebAuthnChallenge("register", rpId);
    return NextResponse.json(
      {
        ok: true,
        challengeId,
        challenge,
        rpId,
        rpName: "SaaSTaxCalc Support Desk",
        user: {
          id: Buffer.from(`founder:${FOUNDER_ADMIN_EMAIL}`).toString("base64url"),
          name: FOUNDER_ADMIN_EMAIL,
          displayName: "SaaSTaxCalc Founder",
        },
        excludeCredentials: passkeys.map((p) => ({ id: p.id, type: "public-key" })),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  if (action === "passkey_register_verify") {
    const challengeId = String(body.challengeId || "").trim();
    const credentialId = String(body.credentialId || "").trim();
    const clientDataJSON = String(body.clientDataJSON || "").trim();
    const publicKeySpki = String(body.publicKeySpki || "").trim();
    const algorithm = Number(body.algorithm || -7);
    const label = String(body.label || "My Device").trim().slice(0, 50) || "My Device";

    const storedChal = await consumeWebAuthnChallenge(challengeId, "register");
    if (!storedChal) {
      return NextResponse.json(
        { ok: false, error: "Device setup expired. Please try again." },
        { status: 400 }
      );
    }

    const clientCheck = verifyClientDataJson({
      clientDataJsonB64: clientDataJSON,
      expectedType: "webauthn.create",
      expectedChallenge: storedChal.challenge,
      expectedOrigin: origin,
    });
    if (!clientCheck.ok) {
      return NextResponse.json(
        { ok: false, error: clientCheck.error || "Could not verify new device." },
        { status: 400 }
      );
    }

    if (!credentialId || !publicKeySpki || !validateNewPasskeySpki(publicKeySpki)) {
      return NextResponse.json(
        { ok: false, error: "Your browser did not return a valid passkey. Please try Safari or Chrome." },
        { status: 400 }
      );
    }

    const passkeys = await listSupportPasskeys();
    const nextItem: StoredSupportPasskey = {
      id: credentialId,
      label,
      publicKeySpkiB64: publicKeySpki,
      algorithm: Number.isFinite(algorithm) ? algorithm : -7,
      signCount: 0,
      createdAt: new Date().toISOString(),
    };
    const filtered = passkeys.filter((p) => p.id !== credentialId);
    const nextList = [nextItem, ...filtered];
    await saveSupportPasskeys(nextList);

    return NextResponse.json({
      ok: true,
      passkeys: nextList.map((p) => ({
        id: p.id,
        label: p.label,
        createdAt: p.createdAt,
        lastUsedAt: p.lastUsedAt || null,
      })),
    });
  }

  if (action === "passkey_remove") {
    const id = String(body.id || "").trim();
    if (!id) {
      return NextResponse.json({ ok: false, error: "Device ID required." }, { status: 400 });
    }
    const passkeys = await listSupportPasskeys();
    const nextList = passkeys.filter((p) => p.id !== id);
    await saveSupportPasskeys(nextList);
    return NextResponse.json({
      ok: true,
      passkeys: nextList.map((p) => ({
        id: p.id,
        label: p.label,
        createdAt: p.createdAt,
        lastUsedAt: p.lastUsedAt || null,
      })),
    });
  }

  return NextResponse.json({ ok: false, error: "Unsupported request." }, { status: 400 });
}
