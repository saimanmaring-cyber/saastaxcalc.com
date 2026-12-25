import { describeNewPasswordProblem } from "@/lib/ecm/ecmPasswordPolicy";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { NextResponse } from "next/server";
import {
  buildAdminCookieHeader,
  buildClearAdminCookieHeader,
  FOUNDER_ADMIN_EMAIL,
  getAdminSessionFromRequest,
  isLocalAdminRequest,
  revokeAdminSessionFromRequest,
} from "@/lib/admin/founderLocalGuard";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";

export const dynamic = "force-dynamic";

async function findFounderAuthUser(cfg: NonNullable<ReturnType<typeof getSupabaseServiceConfig>>) {
  if (!FOUNDER_ADMIN_EMAIL) return null;
  try {
    const perPage = 1000;
    for (let page = 1; page <= 20; page++) {
      const res = await fetch(
        `${cfg.supabaseUrl}/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
        { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(10000) }
      );
      if (!res.ok) return null;
      const data = (await res.json()) as { users?: Array<{ id: string; email?: string }> };
      const users = data.users || [];
      const match = users.find(
        (u) => (u.email || "").trim().toLowerCase() === FOUNDER_ADMIN_EMAIL
      );
      if (match) return match;
      if (users.length < perPage) break;
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  if (!isLocalAdminRequest(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!FOUNDER_ADMIN_EMAIL) {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        email: null,
        allowedEmail: null,
        needsSetup: false,
        error: "Founder account email is not configured on this server.",
      },
      { status: 500, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const session = await getAdminSessionFromRequest(req);
  const cfg = getSupabaseServiceConfig();
  let needsSetup = false;
  if (cfg && !session) {
    const existing = await findFounderAuthUser(cfg);
    needsSetup = !existing;
  }

  return NextResponse.json(
    {
      ok: true,
      authenticated: Boolean(session),
      email: session?.email || null,
      allowedEmail: session ? FOUNDER_ADMIN_EMAIL : null,
      needsSetup,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: Request) {
  if (!isLocalAdminRequest(req)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  }

  let body: { action?: string; email?: string; password?: string } = {};
  try {
    body = (await req.json()) as { action?: string; email?: string; password?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  if (body.action === "logout") {
    await revokeAdminSessionFromRequest(req);
    const res = NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
    res.headers.set("Set-Cookie", buildClearAdminCookieHeader());
    return res;
  }

  if (!FOUNDER_ADMIN_EMAIL) {
    return NextResponse.json(
      { ok: false, error: "Founder account email is not configured on this server." },
      { status: 500 }
    );
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    console.error("[admin/auth] Missing Supabase service configuration.");
    return NextResponse.json(
      { ok: false, error: "Authentication service is not configured on this server." },
      { status: 500 }
    );
  }

  const ip = getClientIp(req);
  const rl = await checkRateLimitDistributed(`admin_auth:${ip}`, 10, 15 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Too many sign-in attempts. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const cleanEmail = (body.email || "").trim().toLowerCase();
  const password = body.password || "";

  if (!cleanEmail || cleanEmail !== FOUNDER_ADMIN_EMAIL) {
    return NextResponse.json(
      { ok: false, error: "Access denied. Only the authorized founder account can sign in here." },
      { status: 403 }
    );
  }

  if (password.length < 6) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid password (at least 6 characters)." },
      { status: 400 }
    );
  }

  if (body.action === "setup") {
    // Creating the founder login is a NEW password: the full new-password rules apply.
    const setupPasswordProblem = describeNewPasswordProblem(password, cleanEmail);
    if (setupPasswordProblem) {
      return NextResponse.json({ ok: false, error: setupPasswordProblem }, { status: 400 });
    }
    const existing = await findFounderAuthUser(cfg);
    if (existing) {
      return NextResponse.json(
        { ok: false, error: "Founder account already exists. Please sign in with your password." },
        { status: 409 }
      );
    }

    let createRes: Response;
    try {
      createRes = await fetch(`${cfg.supabaseUrl}/auth/v1/admin/users`, {
        method: "POST",
        signal: AbortSignal.timeout(10000),
        headers: cfg.headers,
        body: JSON.stringify({
          email: FOUNDER_ADMIN_EMAIL,
          password,
          email_confirm: true,
          user_metadata: { role: "founder_admin", full_name: "Founder Admin" },
        }),
      });
    } catch {
      return NextResponse.json(
        { ok: false, error: "Sign-in service timed out. Please try again." },
        { status: 504 }
      );
    }

    if (!createRes.ok) {
      const errTxt = await createRes.text().catch(() => "");
      console.error("[admin/auth] Failed to create founder login:", createRes.status, errTxt);
      return NextResponse.json(
        { ok: false, error: "Could not create founder login. Please check the server logs." },
        { status: 500 }
      );
    }

    const res = NextResponse.json(
      { ok: true, email: FOUNDER_ADMIN_EMAIL },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
    res.headers.set("Set-Cookie", buildAdminCookieHeader(FOUNDER_ADMIN_EMAIL));
    return res;
  }

  // Standard password sign-in via Supabase Auth
  if (!cfg.anonKey) {
    console.error("[admin/auth] Missing Supabase anon key configuration.");
    return NextResponse.json(
      { ok: false, error: "Authentication service is not configured on this server." },
      { status: 500 }
    );
  }
  let loginRes: Response;
  try {
    loginRes = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        apikey: cfg.anonKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: FOUNDER_ADMIN_EMAIL, password }),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Sign-in service timed out. Please try again." },
      { status: 504 }
    );
  }

  if (!loginRes.ok) {
    return NextResponse.json(
      { ok: false, error: "Incorrect password for founder account." },
      { status: 401 }
    );
  }

  const res = NextResponse.json(
    { ok: true, email: FOUNDER_ADMIN_EMAIL },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
  res.headers.set("Set-Cookie", buildAdminCookieHeader(FOUNDER_ADMIN_EMAIL));
  return res;
}
