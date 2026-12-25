import { NextResponse } from "next/server";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { resolveRequestedOrgContext } from "@/lib/ecm/ecmServerOrg";
import { listErpConnections, listErpSyncLogs } from "@/lib/ecm/ecmErpStore";
import { getIntuitConfig } from "@/lib/ecm/ecmQbo";
import { TAX_RULESET_EFFECTIVE_DATE, TAX_RULESET_VERSION } from "@/lib/tax/taxRuleset";

export const dynamic = "force-dynamic";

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

  const rl = await checkRateLimitDistributed(`erp_status:${getClientIp(req)}:${memberCtx.org.id}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const [connections, syncLogs] = await Promise.all([
    listErpConnections(memberCtx.org.id),
    listErpSyncLogs(memberCtx.org.id, 12),
  ]);

  const intuit = getIntuitConfig(reqUrl.origin);
  const qbo = connections.find((c) => c.provider === "quickbooks");
  const apiWebhook = connections.find((c) => c.provider === "api_webhook");

  const betaStatuses: Record<string, string> = {};
  for (const c of connections) {
    if (c.provider === "netsuite" || c.provider === "sap" || c.provider === "tally") {
      betaStatuses[c.provider] = c.status;
    }
  }

  return NextResponse.json({
    ok: true,
    ruleset: {
      version: TAX_RULESET_VERSION,
      effectiveDate: TAX_RULESET_EFFECTIVE_DATE,
    },
    qbo: {
      oauthConfigured: intuit.configured,
      environment: intuit.isSandbox ? "sandbox" : "production",
      status: qbo?.status || "disconnected",
      realmId: qbo?.realm_id || null,
      companyName: qbo?.company_name || null,
      lastSyncedAt: qbo?.last_synced_at || null,
      lastSyncSummary: qbo?.last_sync_summary || null,
    },
    apiWebhook: {
      hasApiKey: Boolean(apiWebhook?.api_key_prefix),
      apiKeyPrefix: apiWebhook?.api_key_prefix || null,
      webhookUrl: apiWebhook?.webhook_url || "",
      hasWebhookSecret: Boolean(apiWebhook?.webhook_secret),
    },
    betaStatuses,
    syncLogs: syncLogs.map((l) => ({
      id: l.id,
      provider: l.provider,
      direction: l.direction,
      status: l.status,
      customersPulled: l.customers_pulled,
      customersPushed: l.customers_pushed,
      flaggedCount: l.flagged_count,
      summary: l.summary,
      createdAt: l.created_at,
    })),
  });
}
