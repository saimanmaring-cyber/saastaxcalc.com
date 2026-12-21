import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { resolveRequestedOrgContext } from "@/lib/ecm/ecmServerOrg";
import { buildQboAuthorizeUrl, getIntuitConfig } from "@/lib/ecm/ecmQbo";

export const dynamic = "force-dynamic";

function signOAuthState(payload: string): string {
  const secret = (
    process.env.ECM_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "saastaxcalc-local-dev-secret"
  ).trim();
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function GET(req: Request) {
  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  const reqUrl = new URL(req.url);
  const requestedOrgId = reqUrl.searchParams.get("org_id");
  const memberCtx = await resolveRequestedOrgContext(session.email, requestedOrgId, {
    sessionIat: session.iat,
  });
  if (!memberCtx) {
    return NextResponse.json({ ok: false, error: "Workspace session not found." }, { status: 401 });
  }
  if (!memberCtx.perms.canManageTeam) {
    return NextResponse.json(
      { ok: false, error: "Only workspace owners/admins can connect QuickBooks Online." },
      { status: 403 }
    );
  }

  const intuit = getIntuitConfig(reqUrl.origin);
  if (!intuit.configured) {
    return NextResponse.json({
      ok: false,
      configured: false,
      error:
        "Intuit QuickBooks OAuth credentials (INTUIT_CLIENT_ID and INTUIT_CLIENT_SECRET) are not configured on the server yet.",
    });
  }

  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = Buffer.from(
    JSON.stringify({ orgId: memberCtx.org.id, email: session.email, nonce, iat: Date.now() })
  ).toString("base64url");
  const state = `${payload}.${signOAuthState(payload)}`;
  const authUrl = buildQboAuthorizeUrl({
    clientId: intuit.clientId,
    redirectUri: intuit.redirectUri,
    state,
  });

  const res = NextResponse.json({ ok: true, configured: true, authUrl });
  res.cookies.set("qbo_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
