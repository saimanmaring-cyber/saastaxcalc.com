import crypto from "crypto";
import { NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { dispatchErpWebhook, ErpProvider, upsertErpConnection, validateSafeWebhookUrl } from "@/lib/ecm/ecmErpStore";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { generateOrgApiKey } from "@/lib/ecm/ecmQbo";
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

  const body = (await req.json().catch(() => ({}))) as {
    orgId?: string;
    action?: "generate_key" | "save_webhook" | "test_webhook" | "request_beta";
    webhookUrl?: string;
    provider?: "netsuite" | "sap" | "tally";
  };

  const memberCtx = await resolveRequestedOrgContext(session.email, body.orgId, {
    sessionIat: session.iat,
  });
  if (!memberCtx || !memberCtx.perms.canManageTeam) {
    return NextResponse.json({ ok: false, error: "Admin permission required." }, { status: 403 });
  }

  const rl = await checkRateLimitDistributed(`erp_api_keys:${getClientIp(req)}:${memberCtx.org.id}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const cfg = getSupabaseServiceConfig();

  if (body.action === "generate_key") {
    const { rawKey, keyHash, keyPrefix } = generateOrgApiKey();
    const ok = await upsertErpConnection(memberCtx.org.id, "api_webhook", {
      status: "connected",
      api_key_hash: keyHash,
      api_key_prefix: keyPrefix,
    });
    if (!ok) {
      return NextResponse.json({ ok: false, error: "Failed to save API key." }, { status: 500 });
    }
    if (cfg) {
      await writeAuditEvent(cfg, {
        orgId: memberCtx.org.id,
        actor: session.email,
        action: "erp_api_key_generated",
        details: `Generated ERP Verification API key (${keyPrefix}...).`,
        outcome: "success",
      });
    }
    return NextResponse.json({ ok: true, apiKey: rawKey, apiKeyPrefix: keyPrefix });
  }

  if (body.action === "save_webhook") {
    const url = (body.webhookUrl || "").trim();
    if (url) {
      const checked = await validateSafeWebhookUrl(url);
      if (!checked.ok) {
        return NextResponse.json({ ok: false, error: checked.error }, { status: 400 });
      }
    }
    const webhookSecret = url ? `whsec_${crypto.randomBytes(18).toString("hex")}` : null;
    const ok = await upsertErpConnection(memberCtx.org.id, "api_webhook", {
      webhook_url: url || null,
      ...(webhookSecret ? { webhook_secret: webhookSecret } : {}),
    });
    if (!ok) {
      return NextResponse.json({ ok: false, error: "Failed to save webhook URL." }, { status: 500 });
    }
    return NextResponse.json({ ok: true, webhookUrl: url, webhookSecret });
  }

  if (body.action === "test_webhook") {
    const result = await dispatchErpWebhook({
      orgId: memberCtx.org.id,
      eventType: "webhook.test",
      data: {
        message: "Test webhook from SaaSTaxCalc ECM",
        triggeredBy: session.email,
      },
    });
    if (!result.delivered) {
      return NextResponse.json(
        {
          ok: false,
          error: result.error || `Webhook endpoint returned HTTP ${result.status || "error"}.`,
        },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true, status: result.status });
  }

  if (body.action === "request_beta" && (body.provider === "netsuite" || body.provider === "sap" || body.provider === "tally")) {
    const provider: ErpProvider = body.provider;
    await upsertErpConnection(memberCtx.org.id, provider, {
      status: "beta_requested",
      metadata: { requestedBy: session.email, requestedAt: new Date().toISOString() },
    });
    if (cfg) {
      await writeAuditEvent(cfg, {
        orgId: memberCtx.org.id,
        actor: session.email,
        action: "erp_beta_requested",
        details: `Requested native ${provider.toUpperCase()} connector beta access.`,
        outcome: "success",
      });
    }
    return NextResponse.json({ ok: true, provider, status: "beta_requested" });
  }

  return NextResponse.json({ ok: false, error: "Unsupported action." }, { status: 400 });
}
