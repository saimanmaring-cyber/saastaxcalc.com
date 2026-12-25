import crypto from "crypto";
import { NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { upsertErpConnection } from "@/lib/ecm/ecmErpStore";
import { exchangeQboAuthCode, fetchQboCompanyName, getIntuitConfig } from "@/lib/ecm/ecmQbo";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";

export const dynamic = "force-dynamic";

const DEFAULT_APP_ORIGIN = "https://saastaxcalc.com";
const TRUSTED_PROD_HOSTS = new Set(["saastaxcalc.com", "www.saastaxcalc.com", "app.saastaxcalc.com"]);

function resolveSafeAppOrigin(reqUrl: URL): string {
  const allowedHosts = new Set<string>(TRUSTED_PROD_HOSTS);
  for (const raw of [
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_URL,
  ]) {
    const cleaned = (raw || "").trim();
    if (!cleaned) continue;
    try {
      const parsed = new URL(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`);
      allowedHosts.add(parsed.host.toLowerCase());
    } catch {
      // Ignore malformed env values
    }
  }

  const reqHost = reqUrl.host.toLowerCase();
  const isLocalDev =
    process.env.NODE_ENV !== "production" &&
    (reqUrl.hostname === "localhost" ||
      reqUrl.hostname === "127.0.0.1" ||
      reqUrl.hostname === "::1" ||
      reqUrl.hostname.endsWith(".localhost"));

  if (
    (reqUrl.protocol === "https:" && allowedHosts.has(reqHost)) ||
    (isLocalDev && (reqUrl.protocol === "http:" || reqUrl.protocol === "https:"))
  ) {
    return reqUrl.origin;
  }

  const configured = (process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL || "").trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:") return parsed.origin;
    } catch {
      // Fall through to default
    }
  }
  return DEFAULT_APP_ORIGIN;
}

function getOAuthStateSecret(): string | null {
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
      return null;
    }
    return "saastaxcalc-local-dev-secret";
  }
  return configured;
}

function verifyOAuthState(state: string, cookieState: string | undefined): { orgId: string; email: string } | null {
  if (!state || !cookieState || state !== cookieState) return null;
  const parts = state.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const secret = getOAuthStateSecret();
  if (!secret) return null;
  const expected = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
      orgId?: string;
      email?: string;
      iat?: number;
    };
    if (!parsed.orgId || !parsed.email) return null;
    if (Date.now() - (parsed.iat || 0) > 15 * 60_000) return null;
    return { orgId: parsed.orgId, email: parsed.email };
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  const rl = await checkRateLimitDistributed(`qbo_callback:${getClientIp(req)}`, 20, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many callback requests. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }
  const code = reqUrl.searchParams.get("code") || "";
  const realmId = reqUrl.searchParams.get("realmId") || "";
  const state = reqUrl.searchParams.get("state") || "";
  const oauthErr = reqUrl.searchParams.get("error") || "";

  const safeOrigin = resolveSafeAppOrigin(reqUrl);
  const dashboardBase = `${safeOrigin}/integrations/`;

  if (oauthErr || !code || !realmId) {
    return NextResponse.redirect(`${dashboardBase}?qbo=error`);
  }

  const cookieHeader = req.headers.get("cookie") || "";
  const cookieMatch = cookieHeader.match(/(?:^|;\s*)qbo_oauth_state=([^;]+)/);
  const cookieState = cookieMatch ? decodeURIComponent(cookieMatch[1]) : undefined;
  const verified = verifyOAuthState(state, cookieState);
  if (!verified) {
    return NextResponse.redirect(`${dashboardBase}?qbo=invalid_state`);
  }

  const session = getSessionFromRequest(req);
  if (!session || session.email.trim().toLowerCase() !== verified.email.trim().toLowerCase()) {
    const mismatchRes = NextResponse.redirect(`${dashboardBase}?qbo=invalid_state`);
    mismatchRes.cookies.delete("qbo_oauth_state");
    return mismatchRes;
  }

  const intuit = getIntuitConfig(safeOrigin);
  if (!intuit.configured) {
    return NextResponse.redirect(`${dashboardBase}?qbo=unconfigured`);
  }

  try {
    const tokens = await exchangeQboAuthCode({
      code,
      redirectUri: intuit.redirectUri,
      clientId: intuit.clientId,
      clientSecret: intuit.clientSecret,
    });
    const companyName = await fetchQboCompanyName({
      apiBase: intuit.apiBase,
      realmId,
      accessToken: tokens.access_token,
    });
    const expiresAt = new Date(Date.now() + Math.max(60, tokens.expires_in) * 1000).toISOString();

    await upsertErpConnection(verified.orgId, "quickbooks", {
      status: "connected",
      realm_id: realmId,
      company_name: companyName,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      token_expires_at: expiresAt,
      metadata: { environment: intuit.isSandbox ? "sandbox" : "production" },
    });

    const cfg = getSupabaseServiceConfig();
    if (cfg) {
      await writeAuditEvent(cfg, {
        orgId: verified.orgId,
        actor: verified.email,
        action: "qbo_connected",
        details: `Connected QuickBooks Online company "${companyName}" (Realm ${realmId}).`,
        outcome: "success",
      });
    }

    const res = NextResponse.redirect(`${dashboardBase}?qbo=connected`);
    res.cookies.delete("qbo_oauth_state");
    return res;
  } catch (err) {
    console.error("[qbo/callback] error:", err);
    return NextResponse.redirect(`${dashboardBase}?qbo=error`);
  }
}
