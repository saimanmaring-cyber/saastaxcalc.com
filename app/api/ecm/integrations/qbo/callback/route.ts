import crypto from "crypto";
import { NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { upsertErpConnection } from "@/lib/ecm/ecmErpStore";
import { exchangeQboAuthCode, fetchQboCompanyName, getIntuitConfig } from "@/lib/ecm/ecmQbo";
import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";

export const dynamic = "force-dynamic";

function verifyOAuthState(state: string, cookieState: string | undefined): { orgId: string; email: string } | null {
  if (!state || !cookieState || state !== cookieState) return null;
  const parts = state.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;
  const secret = (
    process.env.ECM_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "saastaxcalc-local-dev-secret"
  ).trim();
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
  const code = reqUrl.searchParams.get("code") || "";
  const realmId = reqUrl.searchParams.get("realmId") || "";
  const state = reqUrl.searchParams.get("state") || "";
  const oauthErr = reqUrl.searchParams.get("error") || "";

  const dashboardBase = `${reqUrl.origin}/integrations/`;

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

  const intuit = getIntuitConfig(reqUrl.origin);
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
