import { NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import {
  checkRateLimitDistributed,
  getClientIp,
  getSessionFromRequest,
} from "@/lib/ecm/ecmServerAuth";
import {
  getSupabaseServiceConfig,
  requireUnlockedOrg,
  resolveRequestedOrgContext,
} from "@/lib/ecm/ecmServerOrg";
import {
  cancelScheduledCampaign,
  cancelScheduledEmailLog,
  cancelScheduledRemindersForCustomer,
  rescheduleScheduledCampaign,
  rescheduleScheduledEmailLog,
} from "@/lib/ecm/ecmServerReminders";

export const dynamic = "force-dynamic";

interface RemindersActionRequest {
  action?:
    | "cancel_email"
    | "reschedule_email"
    | "cancel_campaign"
    | "reschedule_campaign"
    | "cancel_customer_scheduled_reminders";
  org_id?: string;
  log_id?: string;
  campaign_id?: string;
  customer_id?: string;
  scheduled_at?: string;
  reason?: string;
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json(
      { ok: false, error: "Cross-site request blocked." },
      { status: 403 }
    );
  }

  try {
    let body: RemindersActionRequest;
    try {
      const raw = await req.json();
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return NextResponse.json(
          { ok: false, error: "Invalid request payload." },
          { status: 400 }
        );
      }
      body = raw as RemindersActionRequest;
    } catch {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const session = getSessionFromRequest(req);
    if (!session?.email) {
      return NextResponse.json(
        { ok: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    const clientIp = getClientIp(req);
    const rateLimit = await checkRateLimitDistributed(
      `ecm_reminders:${clientIp}`,
      60,
      60_000
    );
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many requests. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    const ctx = await resolveRequestedOrgContext(session.email, body.org_id, {
      sessionIat: session.iat,
    });
    if (!ctx) {
      return NextResponse.json(
        { ok: false, error: "Workspace not found or access denied." },
        { status: 401 }
      );
    }

    const locked = requireUnlockedOrg(ctx.org);
    if (locked) return locked;

    const cfg = getSupabaseServiceConfig();
    if (!cfg) {
      return NextResponse.json(
        { ok: false, error: "Database configuration missing." },
        { status: 500 }
      );
    }

    const actor = ctx.memberName
      ? `${ctx.memberName} (${ctx.memberEmail})`
      : ctx.memberEmail || session.email;
    const action = body.action;

    if (action === "cancel_email") {
      if (!ctx.perms.canSendEmails) {
        return NextResponse.json(
          { ok: false, error: `Your role (${ctx.perms.label}) cannot cancel scheduled reminders.` },
          { status: 403 }
        );
      }
      const logId = String(body.log_id || "").trim();
      if (!logId) {
        return NextResponse.json({ ok: false, error: "Missing log_id." }, { status: 400 });
      }
      const res = await cancelScheduledEmailLog({
        cfg,
        orgId: ctx.org.id,
        logId,
        actor,
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({ ok: true, canceled_log_id: res.canceledLogId });
    }

    if (action === "reschedule_email") {
      if (!ctx.perms.canSendEmails) {
        return NextResponse.json(
          { ok: false, error: `Your role (${ctx.perms.label}) cannot reschedule reminders.` },
          { status: 403 }
        );
      }
      const logId = String(body.log_id || "").trim();
      const scheduledAt = String(body.scheduled_at || "").trim();
      if (!logId || !scheduledAt) {
        return NextResponse.json(
          { ok: false, error: "Missing log_id or scheduled_at." },
          { status: 400 }
        );
      }
      const res = await rescheduleScheduledEmailLog({
        cfg,
        orgId: ctx.org.id,
        logId,
        scheduledAtIso: scheduledAt,
        actor,
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({ ok: true, scheduled_at: res.scheduledAt });
    }

    if (action === "cancel_campaign") {
      if (!ctx.perms.canSendEmails) {
        return NextResponse.json(
          { ok: false, error: `Your role (${ctx.perms.label}) cannot cancel scheduled batches.` },
          { status: 403 }
        );
      }
      const campaignId = String(body.campaign_id || "").trim();
      if (!campaignId) {
        return NextResponse.json({ ok: false, error: "Missing campaign_id." }, { status: 400 });
      }
      const res = await cancelScheduledCampaign({
        cfg,
        orgId: ctx.org.id,
        campaignId,
        actor,
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({ ok: true, canceled_count: res.canceledCount });
    }

    if (action === "reschedule_campaign") {
      if (!ctx.perms.canSendEmails) {
        return NextResponse.json(
          { ok: false, error: `Your role (${ctx.perms.label}) cannot reschedule batches.` },
          { status: 403 }
        );
      }
      const campaignId = String(body.campaign_id || "").trim();
      const scheduledAt = String(body.scheduled_at || "").trim();
      if (!campaignId || !scheduledAt) {
        return NextResponse.json(
          { ok: false, error: "Missing campaign_id or scheduled_at." },
          { status: 400 }
        );
      }
      const res = await rescheduleScheduledCampaign({
        cfg,
        orgId: ctx.org.id,
        campaignId,
        scheduledAtIso: scheduledAt,
        actor,
      });
      if (!res.ok) {
        return NextResponse.json({ ok: false, error: res.error }, { status: 400 });
      }
      return NextResponse.json({ ok: true, scheduled_at: res.scheduledAt });
    }

    if (action === "cancel_customer_scheduled_reminders") {
      if (
        !ctx.perms.canManageCustomers &&
        !ctx.perms.canReviewCerts &&
        !ctx.perms.canSendEmails
      ) {
        return NextResponse.json(
          { ok: false, error: "Permission denied." },
          { status: 403 }
        );
      }
      const customerId = String(body.customer_id || "").trim();
      if (!customerId) {
        return NextResponse.json({ ok: false, error: "Missing customer_id." }, { status: 400 });
      }
      const res = await cancelScheduledRemindersForCustomer({
        cfg,
        orgId: ctx.org.id,
        customerId,
        reason: body.reason || "certificate_uploaded",
        actor,
      });
      return NextResponse.json({
        ok: true,
        canceled_email_count: res.canceledEmailCount,
        canceled_rule_count: res.canceledRuleCount,
        canceled_log_ids: res.canceledLogIds,
      });
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported reminder action." },
      { status: 400 }
    );
  } catch (err) {
    console.error("[reminders] error:", err);
    return NextResponse.json(
      { ok: false, error: "Unexpected error updating scheduled reminders." },
      { status: 500 }
    );
  }
}
