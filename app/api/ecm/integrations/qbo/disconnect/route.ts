import { NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { upsertErpConnection } from "@/lib/ecm/ecmErpStore";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { getSupabaseServiceConfig, resolveRequestedOrgContext } from "@/lib/ecm/ecmServerOrg";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { orgId?: string };
  const memberCtx = await resolveRequestedOrgContext(session.email, body.orgId, {
    sessionIat: session.iat,
  });
  if (!memberCtx || !memberCtx.perms.canManageTeam) {
    return NextResponse.json({ ok: false, error: "Admin permission required." }, { status: 403 });
  }

  const rl = await checkRateLimitDistributed(`qbo_disconnect:${getClientIp(req)}:${memberCtx.org.id}`, 10, 10 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  await upsertErpConnection(memberCtx.org.id, "quickbooks", {
    status: "disconnected",
    access_token: null,
    refresh_token: null,
    token_expires_at: null,
  });

  const cfg = getSupabaseServiceConfig();
  if (cfg) {
    await writeAuditEvent(cfg, {
      orgId: memberCtx.org.id,
      actor: session.email,
      action: "qbo_disconnected",
      details: "Disconnected QuickBooks Online integration.",
      outcome: "warning",
    });
  }

  return NextResponse.json({ ok: true });
}
