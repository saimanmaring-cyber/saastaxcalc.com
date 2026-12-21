import type DodoPayments from "dodopayments";
import { NextResponse } from "next/server";
import { logBillingSafe } from "@/lib/shared/safeLog";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { getSupabaseServiceConfig, invalidateOrgContextByOrgId, resolveMemberOrgContext } from "@/lib/ecm/ecmServerOrg";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { resolveDodoProductId, resolvePlanFromDodoProductId } from "@/lib/ecm/ecmDodoPlans";
import { extractDodoError, getDodoClient } from "@/lib/billing/dodoClient";
import { readOrgBillingState, stripTypedBillingColumns } from "@/lib/ecm/ecmBillingState";

export const runtime = "nodejs";

type PlanTier = "starter" | "growth" | "firm";
type BillingInterval = "monthly" | "annual";

function resolveProductId(planTier: PlanTier, billingInterval: BillingInterval): string | null {
  return resolveDodoProductId(planTier, billingInterval);
}

function resolveOwnerEmail(
  org: { reply_to_email?: string | null; branding?: Record<string, unknown> | null },
  fallbackEmail?: string
): string {
  const fromBranding =
    org.branding && typeof org.branding._ownerEmail === "string"
      ? org.branding._ownerEmail.trim().toLowerCase()
      : "";
  if (fromBranding) return fromBranding;
  const fromReplyTo = typeof org.reply_to_email === "string" ? org.reply_to_email.trim().toLowerCase() : "";
  if (fromReplyTo) return fromReplyTo;
  return typeof fallbackEmail === "string" ? fallbackEmail.trim().toLowerCase() : "";
}

/**
 * After the payment provider accepts a plan-change request, finds out whether the change has
 * actually taken effect. "Accepted" only means the request was valid: the saved payment method
 * is charged afterwards, and with `on_payment_failure: prevent_change` the subscription stays on
 * its current plan until that charge succeeds.
 *
 *  - "applied": the subscription is now billed for the requested product.
 *  - "failed":  the plan-change payment was declined or cancelled.
 *  - "pending": neither is known yet (the webhook or "check status" will settle it).
 */
async function confirmPlanChangeWithDodo(params: {
  client: DodoPayments;
  subscriptionId: string;
  expectedProductId: string;
  paymentId: string;
}): Promise<{ outcome: "applied" | "failed" | "pending"; nextBillingDate?: string }> {
  // Bounded: the person is waiting on this request, so give up after a few seconds and report
  // "pending" rather than holding the request open.
  const deadline = Date.now() + 6500;
  const remainingMs = () => Math.max(500, Math.min(3500, deadline - Date.now()));
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) {
      if (Date.now() + 1200 >= deadline) break;
      await new Promise((resolve) => setTimeout(resolve, 1200));
    }

    const sub = await params.client.subscriptions
      .retrieve(params.subscriptionId, undefined, { timeout: remainingMs(), maxRetries: 0 })
      .catch(() => null);
    if (sub) {
      const productId = typeof sub.product_id === "string" ? sub.product_id.trim() : "";
      const status = String(sub.status || "").toLowerCase();
      if (productId === params.expectedProductId && (status === "active" || status === "trialing")) {
        return {
          outcome: "applied",
          nextBillingDate: typeof sub.next_billing_date === "string" ? sub.next_billing_date : undefined,
        };
      }
    }

    if (params.paymentId) {
      const pay = await params.client.payments
        .retrieve(params.paymentId, { timeout: remainingMs(), maxRetries: 0 })
        .catch(() => null);
      if (pay) {
        const payStatus = String(pay.status || "").toLowerCase();
        if (payStatus === "failed" || payStatus === "cancelled" || payStatus === "requires_payment_method") {
          return { outcome: "failed" };
        }
      }
    }
  }
  return { outcome: "pending" };
}

function buildSafeReturnUrl(req: Request, planTier: PlanTier, customReturnUrl?: string): string {
  const reqOrigin = (() => {
    try {
      const origin = req.headers.get("origin");
      if (origin && /^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|([a-z0-9-]+\.)?saastaxcalc\.com)$/i.test(origin)) {
        return origin.replace(/\/$/, "");
      }
      const host = req.headers.get("host");
      if (host && /^(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|([a-z0-9-]+\.)?saastaxcalc\.com)$/i.test(host)) {
        const proto = host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
        return `${proto}://${host}`;
      }
    } catch {
      // fall back to production app domain
    }
    return "https://app.saastaxcalc.com";
  })();

  if (customReturnUrl) {
    try {
      const parsed = new URL(customReturnUrl);
      if (
        /^https?:$/.test(parsed.protocol) &&
        /^(localhost|127\.0\.0\.1|([a-z0-9-]+\.)?saastaxcalc\.com)$/i.test(parsed.hostname)
      ) {
        return parsed.toString();
      }
    } catch {
      // ignore invalid customReturnUrl
    }
  }

  const basePath = reqOrigin.includes("://app.") ? "/dashboard/" : "/exemptions/dashboard/";
  return `${reqOrigin}${basePath}?view=settings&tab=billing&checkout=success&plan=${encodeURIComponent(planTier)}`;
}

async function patchOrgWithTypedBillingFallback(params: {
  db: NonNullable<ReturnType<typeof getSupabaseServiceConfig>>;
  orgId: string;
  mutate: (cur: Record<string, unknown>) => Record<string, unknown>;
  extraColumns: Record<string, unknown>;
}) {
  let res = await atomicPatchOrgBranding({
    supabaseUrl: params.db.supabaseUrl,
    serviceKey: params.db.serviceKey,
    orgId: params.orgId,
    mutate: params.mutate,
    extraColumns: params.extraColumns,
  });
  if (!res.ok && res.status === 400) {
    res = await atomicPatchOrgBranding({
      supabaseUrl: params.db.supabaseUrl,
      serviceKey: params.db.serviceKey,
      orgId: params.orgId,
      mutate: params.mutate,
      extraColumns: stripTypedBillingColumns(params.extraColumns),
    });
  }
  return res;
}

async function fetchOrgDodoIds(orgId: string): Promise<{
  dodoCustomerId: string | null;
  dodoSubscriptionId: string | null;
  subscriptionStatus: string;
  planTier: string;
  billingInterval: string;
  cancelAtPeriodEnd: boolean;
  cancelledAt: string | null;
  requiresCardSetup: boolean;
  trialUsed: boolean;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  branding: Record<string, unknown>;
} | null> {
  const db = getSupabaseServiceConfig();
  if (!db) return null;
  const res = await fetch(
    `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=*&limit=1`,
    { headers: db.headers, cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => [])) as Array<Record<string, unknown>>;
  const row = rows[0];
  if (!row) return null;
  const billing = readOrgBillingState(row);
  return {
    dodoCustomerId: billing.dodoCustomerId || null,
    dodoSubscriptionId: billing.dodoSubscriptionId || null,
    subscriptionStatus: billing.subscriptionStatus,
    planTier: billing.planTier,
    billingInterval: billing.billingInterval,
    cancelAtPeriodEnd: billing.cancelAtPeriodEnd,
    cancelledAt: billing.cancelledAt || null,
    requiresCardSetup: billing.requiresCardSetup,
    trialUsed: billing.trialUsed,
    trialStartedAt: billing.trialStartedAt || null,
    trialEndsAt: billing.trialEndsAt || null,
    branding:
      row.branding && typeof row.branding === "object"
        ? { ...(row.branding as Record<string, unknown>) }
        : {},
  };
}

async function logBillingAuditEvent(
  db: NonNullable<ReturnType<typeof getSupabaseServiceConfig>>,
  orgId: string,
  actor: string,
  action: string,
  details: string
): Promise<void> {
  await writeAuditEvent(db, { orgId, actor, action, details });
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimitDistributed(`dodo-checkout:${ip}`, 25, 60_000);
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false, error: `Too many billing requests. Please wait ${rate.retryAfterSec}s and try again.` },
        { status: 429 }
      );
    }

    const session = getSessionFromRequest(req);
    if (!session?.email) {
      return NextResponse.json(
        { ok: false, error: "Please sign in to manage your subscription." },
        { status: 401 }
      );
    }

    const memberCtx = await resolveMemberOrgContext(session.email, { sessionIat: session.iat });
    if (!memberCtx?.org?.id) {
      return NextResponse.json(
        { ok: false, error: "Workspace account not found. Please sign in again." },
        { status: 404 }
      );
    }

    const dodo = getDodoClient();
    if (!dodo.ok) {
      return NextResponse.json({ ok: false, error: dodo.error }, { status: 500 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: "checkout" | "change_plan" | "portal" | "sync" | "cancel" | "reactivate";
      plan_tier?: string;
      billing_interval?: string;
      trial_period_days?: number;
      return_url?: string;
      session_id?: string;
      force_refresh?: boolean;
      cancel_mode?: "end_of_period" | "immediate";
      reason?: string;
    };

    const action = body.action || "checkout";
    const orgId = memberCtx.org.id;

    // 0a. In-Place Subscription Plan / Interval Change (Prevents Duplicate Subscriptions & Double-Billing)
    if (action === "change_plan") {
      if (!memberCtx.isOrgOwner) {
        return NextResponse.json(
          { ok: false, error: "Only the primary workspace owner can change the subscription plan." },
          { status: 403 }
        );
      }

      const db = getSupabaseServiceConfig();
      const orgBilling = await fetchOrgDodoIds(orgId);
      if (!db || !orgBilling) {
        return NextResponse.json({ ok: false, error: "Database unavailable." }, { status: 500 });
      }
      if (
        !orgBilling.dodoSubscriptionId ||
        (orgBilling.subscriptionStatus !== "active" && orgBilling.subscriptionStatus !== "trialing")
      ) {
        return NextResponse.json(
          {
            ok: false,
            code: "no_active_subscription",
            error: "No active subscription found to update — please start a new subscription.",
          },
          { status: 400 }
        );
      }

      if (
        body.plan_tier !== undefined &&
        body.plan_tier !== "starter" &&
        body.plan_tier !== "growth" &&
        body.plan_tier !== "firm"
      ) {
        return NextResponse.json({ ok: false, error: "Invalid plan tier." }, { status: 400 });
      }
      if (
        body.billing_interval !== undefined &&
        body.billing_interval !== "monthly" &&
        body.billing_interval !== "annual"
      ) {
        return NextResponse.json({ ok: false, error: "Invalid billing interval." }, { status: 400 });
      }

      const nextPlanTier: PlanTier =
        body.plan_tier === "growth" || body.plan_tier === "firm" ? body.plan_tier : "starter";
      const nextBillingInterval: BillingInterval =
        body.billing_interval === "annual" ? "annual" : "monthly";
      if (orgBilling.planTier === nextPlanTier && orgBilling.billingInterval === nextBillingInterval) {
        return NextResponse.json(
          {
            ok: false,
            code: "same_plan",
            error: "Your workspace is already on this plan and billing interval.",
          },
          { status: 400 }
        );
      }
      const nextProductId = resolveProductId(nextPlanTier, nextBillingInterval);
      if (!nextProductId) {
        console.error(
          `[dodo-checkout/change_plan] Missing or placeholder product mapping for ${nextPlanTier} (${nextBillingInterval}): check DODO_PRODUCT_${nextPlanTier.toUpperCase()}_${nextBillingInterval.toUpperCase()}.`
        );
        return NextResponse.json(
          {
            ok: false,
            code: "missing_live_product_id",
            error: "This plan is temporarily unavailable for online checkout. Please try another billing interval or contact support.",
          },
          { status: 503 }
        );
      }

      let changeData: Record<string, unknown> = {};
      try {
        const res = await dodo.client.subscriptions.changePlan(orgBilling.dodoSubscriptionId, {
          product_id: nextProductId,
          proration_billing_mode: "prorated_immediately",
          quantity: 1,
          on_payment_failure: "prevent_change",
          effective_at: "immediately",
          metadata: {
            org_id: orgId,
            plan_tier: nextPlanTier,
            billing_interval: nextBillingInterval,
            // Lets the billing webhook recognise this payment: if it is declined, the
            // subscription simply stays on the current plan (nothing goes on hold).
            plan_change: "true",
            previous_plan_tier: orgBilling.planTier,
          },
        });
        changeData = res as unknown as Record<string, unknown>;
      } catch (err) {
        const dodoErr = extractDodoError(err, "Could not change subscription plan with Dodo Payments.");
        if (dodoErr.status === 404) {
          let subMissing = false;
          try {
            await dodo.client.subscriptions.retrieve(orgBilling.dodoSubscriptionId);
          } catch (subErr) {
            if (extractDodoError(subErr, "").status === 404) subMissing = true;
          }
          if (subMissing) {
            await fetch(
              `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}`,
              {
                method: "PATCH",
                headers: db.headers,
                body: JSON.stringify({
                  dodo_subscription_id: null,
                  subscription_status: "trialing",
                }),
              }
            ).catch(() => {});
            await Promise.all([invalidateOrgContextByOrgId(orgId), invalidateWorkspaceLoadCacheNow(orgId)]);
            return NextResponse.json(
              {
                ok: false,
                code: "no_active_subscription",
                stale_cleared: true,
                error: "No active live subscription found for this workspace — starting a fresh checkout.",
              },
              { status: 400 }
            );
          }
        }
        return NextResponse.json(
          {
            ok: false,
            error: dodoErr.message,
          },
          { status: 400 }
        );
      }

      const paymentLink =
        (typeof changeData.payment_link === "string" && changeData.payment_link) ||
        (typeof changeData.checkout_url === "string" && changeData.checkout_url) ||
        "";

      if (paymentLink) {
        // The customer still has to pay on the hosted page. Nothing is changed here: the
        // workspace moves to the new plan only once that payment is confirmed.
        return NextResponse.json({
          ok: true,
          changed_in_place: true,
          planTier: nextPlanTier,
          billingInterval: nextBillingInterval,
          checkout_url: paymentLink,
        });
      }

      // No payment page: the saved payment method is charged in the background. The workspace
      // is moved to the new plan only after the provider confirms the subscription is on it.
      const confirmation = await confirmPlanChangeWithDodo({
        client: dodo.client,
        subscriptionId: orgBilling.dodoSubscriptionId,
        expectedProductId: nextProductId,
        paymentId: typeof changeData.payment_id === "string" ? changeData.payment_id.trim() : "",
      });

      if (confirmation.outcome === "failed") {
        await logBillingAuditEvent(
          db,
          orgId,
          memberCtx.memberName || session.email,
          "BILLING_PLAN_CHANGE_FAILED",
          `Plan change to ${nextPlanTier} (${nextBillingInterval}) was not applied: the payment was declined.`
        );
        return NextResponse.json(
          {
            ok: false,
            code: "plan_change_payment_failed",
            error:
              "Your payment method was declined, so your plan was not changed. Update your card under Plan & Billing and try again.",
          },
          { status: 402 }
        );
      }

      if (confirmation.outcome === "pending") {
        await logBillingAuditEvent(
          db,
          orgId,
          memberCtx.memberName || session.email,
          "BILLING_PLAN_CHANGE_REQUESTED",
          `Requested plan change to ${nextPlanTier} (${nextBillingInterval}); waiting for payment confirmation.`
        );
        return NextResponse.json({
          ok: true,
          changed_in_place: false,
          pending: true,
          planTier: nextPlanTier,
          billingInterval: nextBillingInterval,
        });
      }

      // Confirmed. Clear any pending-cancellation flags on the latest stored document, together
      // with the plan + typed billing columns, in one atomic write.
      const planSave = await patchOrgWithTypedBillingFallback({
        db,
        orgId,
        mutate: (cur) => {
          delete cur._cancelAtPeriodEnd;
          delete cur._cancelledAt;
          delete cur._cancelReason;
          return cur;
        },
        extraColumns: {
          plan_tier: nextPlanTier,
          billing_interval: nextBillingInterval,
          subscription_status: orgBilling.subscriptionStatus === "trialing" ? "trialing" : "active",
          cancel_at_period_end: false,
          cancelled_at: null,
          cancel_reason: null,
          last_billing_event_at: new Date().toISOString(),
          ...(confirmation.nextBillingDate ? { current_period_end: confirmation.nextBillingDate } : {}),
        },
      });
      if (!planSave.ok) {
        // Dodo has already switched the plan; the billing webhook / "sync subscription" will
        // bring the workspace in line. Tell the user rather than reporting a silent success.
        console.error("[dodo-checkout/change_plan] Could not save plan change", orgId, planSave.status ?? "conflict");
        return NextResponse.json(
          {
            ok: false,
            error:
              "Your plan was changed with the payment provider, but we could not update your workspace yet. Please refresh in a minute.",
          },
          { status: 500 }
        );
      }
      await Promise.all([invalidateOrgContextByOrgId(orgId), invalidateWorkspaceLoadCacheNow(orgId)]);

      await logBillingAuditEvent(
        db,
        orgId,
        memberCtx.memberName || session.email,
        "BILLING_PLAN_CHANGED",
        `Switched subscription plan to ${nextPlanTier} (${nextBillingInterval}).`
      );

      return NextResponse.json({
        ok: true,
        changed_in_place: true,
        planTier: nextPlanTier,
        billingInterval: nextBillingInterval,
      });
    }

    // 0. Cancel or Reactivate Subscription (Dedicated Owner-Only Action)
    if (action === "cancel" || action === "reactivate") {
      if (!memberCtx.isOrgOwner) {
        return NextResponse.json(
          { ok: false, error: "Only the primary workspace owner can cancel or reactivate the subscription." },
          { status: 403 }
        );
      }

      const db = getSupabaseServiceConfig();
      const orgBilling = await fetchOrgDodoIds(orgId);
      if (!db || !orgBilling) {
        return NextResponse.json({ ok: false, error: "Database unavailable." }, { status: 500 });
      }

      const isCancel = action === "cancel";
      const cancelMode = body.cancel_mode === "immediate" ? "immediate" : "end_of_period";
      const subId = orgBilling.dodoSubscriptionId;

      // Prevent pending_payment, on_hold, expired, or cancelled workspaces from self-activating via "reactivate"
      if (!isCancel) {
        if (!subId) {
          return NextResponse.json(
            { ok: false, error: "No active subscription found to reactivate. Please subscribe to a plan instead." },
            { status: 400 }
          );
        }
        const isReactivatableStatus =
          orgBilling.subscriptionStatus === "active" ||
          orgBilling.subscriptionStatus === "trialing";
        if (!isReactivatableStatus || !orgBilling.cancelAtPeriodEnd) {
          return NextResponse.json(
            { ok: false, error: "Only an active or trialing subscription scheduled for cancellation at period end can be reactivated. Please start a new subscription." },
            { status: 400 }
          );
        }
      }

      let verifiedDodoStatus = "";
      if (subId) {
        const dodoPayload = isCancel
          ? cancelMode === "immediate"
            ? { status: "cancelled" as const }
            : { cancel_at_next_billing_date: true }
          : { cancel_at_next_billing_date: false };

        try {
          const updatedSub = await dodo.client.subscriptions.update(subId, dodoPayload);
          verifiedDodoStatus = String(updatedSub.status || "").toLowerCase();
        } catch (err) {
          const dodoErr = extractDodoError(err, "Could not update subscription with Dodo Payments.");
          return NextResponse.json(
            { ok: false, error: dodoErr.message },
            { status: 400 }
          );
        }
      }

      const cancelledAtIso = new Date().toISOString();
      const cancelReason = typeof body.reason === "string" && body.reason ? body.reason.slice(0, 240) : "";
      const cancelAtPeriodEndFlag = isCancel && cancelMode === "end_of_period" && Boolean(subId);

      const nextStatus = isCancel
        ? cancelMode === "immediate" || !subId
          ? "cancelled"
          : orgBilling.subscriptionStatus
        : verifiedDodoStatus === "trialing" || orgBilling.subscriptionStatus === "trialing"
          ? "trialing"
          : "active";

      // Set or clear the cancellation flags on both typed columns and branding JSONB atomically.
      const patchRes = await patchOrgWithTypedBillingFallback({
        db,
        orgId,
        mutate: (cur) => {
          if (isCancel) {
            cur._cancelAtPeriodEnd = cancelAtPeriodEndFlag;
            cur._cancelledAt = cancelledAtIso;
            if (cancelReason) cur._cancelReason = cancelReason;
          } else {
            delete cur._cancelAtPeriodEnd;
            delete cur._cancelledAt;
            delete cur._cancelReason;
          }
          return cur;
        },
        extraColumns: {
          subscription_status: nextStatus,
          cancel_at_period_end: cancelAtPeriodEndFlag,
          cancelled_at: isCancel ? cancelledAtIso : null,
          cancel_reason: isCancel ? (cancelReason || null) : null,
          last_billing_event_at: cancelledAtIso,
        },
      });

      if (!patchRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not save updated subscription status." },
          { status: 500 }
        );
      }
      await Promise.all([invalidateOrgContextByOrgId(orgId), invalidateWorkspaceLoadCacheNow(orgId)]);

      await logBillingAuditEvent(
        db,
        orgId,
        memberCtx.memberName || session.email,
        isCancel ? "BILLING_CANCELLED" : "BILLING_REACTIVATED",
        isCancel
          ? `Subscription cancellation requested (${cancelMode === "immediate" ? "immediate" : "end of billing period"}).`
          : "Subscription reactivated."
      );

      return NextResponse.json({
        ok: true,
        subscriptionStatus: nextStatus,
        cancelAtPeriodEnd: isCancel && cancelMode === "end_of_period" && Boolean(subId),
      });
    }

    // 1. Self-Serve Customer Billing Portal
    if (action === "portal") {
      if (!memberCtx.isOrgOwner) {
        return NextResponse.json(
          { ok: false, error: "Only the primary workspace owner can open the billing portal." },
          { status: 403 }
        );
      }

      const orgBilling = await fetchOrgDodoIds(orgId);
      const customerId = orgBilling?.dodoCustomerId;
      if (!customerId) {
        return NextResponse.json(
          { ok: false, error: "No active billing profile found yet. Subscribe to a plan first." },
          { status: 400 }
        );
      }

      try {
        const portalSession = await dodo.client.customers.customerPortal.create(customerId, {
          send_email: false,
        });
        const portalObj = portalSession as unknown as Record<string, unknown>;
        const portalUrl =
          (typeof portalSession.link === "string" && portalSession.link) ||
          (typeof portalObj.portal_url === "string" && portalObj.portal_url) ||
          (typeof portalObj.url === "string" && portalObj.url) ||
          "";

        if (!portalUrl) {
          return NextResponse.json(
            { ok: false, error: "Unable to open billing portal." },
            { status: 400 }
          );
        }

        return NextResponse.json({ ok: true, portal_url: portalUrl });
      } catch (err) {
        const dodoErr = extractDodoError(err, "Unable to open billing portal.");
        return NextResponse.json(
          { ok: false, error: dodoErr.message },
          { status: 400 }
        );
      }
    }

    // 2. Post-Checkout Live Sync Fallback (eliminates webhook race-condition lockouts)
    if (action === "sync") {
      if (!memberCtx.isOrgOwner) {
        return NextResponse.json(
          { ok: false, synced: false, error: "Only the primary workspace owner can sync subscription billing." },
          { status: 403 }
        );
      }

      const db = getSupabaseServiceConfig();
      const orgBilling = await fetchOrgDodoIds(orgId);
      if (!db || !orgBilling) {
        return NextResponse.json({ ok: false, synced: false, error: "Database unavailable." }, { status: 500 });
      }

      const sessionId = typeof body.session_id === "string" ? body.session_id.trim() : "";
      const forceRefresh = Boolean(body.force_refresh);

      if (
        !sessionId &&
        !forceRefresh &&
        (orgBilling.subscriptionStatus === "active" ||
          (orgBilling.subscriptionStatus === "trialing" && !orgBilling.requiresCardSetup)) &&
        orgBilling.dodoSubscriptionId
      ) {
        return NextResponse.json({
          ok: true,
          synced: true,
          subscriptionStatus: orgBilling.subscriptionStatus,
        });
      }

      // Strictly require metadata.org_id === orgId (or an already-linked dodoSubscriptionId) to prevent cross-org hijacking
      const belongsToOrg = (record: Record<string, unknown>): boolean => {
        const meta =
          record.metadata && typeof record.metadata === "object"
            ? (record.metadata as Record<string, unknown>)
            : {};
        const metaOrgId = typeof meta.org_id === "string" ? meta.org_id.trim() : "";
        if (metaOrgId) {
          return metaOrgId === orgId;
        }
        const recSubId =
          typeof record.subscription_id === "string" ? record.subscription_id.trim() : "";
        if (orgBilling.dodoSubscriptionId && recSubId && recSubId === orgBilling.dodoSubscriptionId) {
          return true;
        }
        return false;
      };

      let matchedSub: Record<string, unknown> | null = null;
      let detectedSessionPaymentStatus: "processing" | "failed" | "cancelled" | null = null;

      // A force refresh must read the linked subscription directly. Searching the
      // provider's first page can miss it after a successful plan change.
      if (forceRefresh && !sessionId && orgBilling.dodoSubscriptionId) {
        const linked = (await dodo.client.subscriptions
          .retrieve(orgBilling.dodoSubscriptionId, undefined, { timeout: 8000 })
          .catch(() => null)) as unknown as Record<string, unknown> | null;
        if (!linked) {
          return NextResponse.json({ ok: false, synced: false, error: "Could not check your subscription with the payment provider. Please try again." }, { status: 503 });
        }
        const linkedId = typeof linked?.subscription_id === "string" ? linked.subscription_id.trim() : "";
        const linkedMeta = linked?.metadata && typeof linked.metadata === "object" ? linked.metadata as Record<string, unknown> : {};
        const linkedOrg = typeof linkedMeta.org_id === "string" ? linkedMeta.org_id.trim() : "";
        if ((linkedId && linkedId !== orgBilling.dodoSubscriptionId) || (linkedOrg && linkedOrg !== orgId)) {
          return NextResponse.json({ ok: false, synced: false, error: "Could not verify the linked subscription." }, { status: 502 });
        }
        const linkedStatus = String(linked.status || "").toLowerCase();
        if (linkedStatus === "active" || linkedStatus === "trialing") {
          matchedSub = linked;
        } else {
          // Do not use an older active subscription to reactivate a held or cancelled one.
          return NextResponse.json({ ok: true, synced: false, subscriptionStatus: orgBilling.subscriptionStatus, paymentStatus: linkedStatus || "processing" });
        }
      }

      if (sessionId && /^[a-zA-Z0-9_-]{6,120}$/.test(sessionId)) {
        const sessData = (await dodo.client.checkoutSessions
          .retrieve(sessionId)
          .catch(() => null)) as unknown as Record<string, unknown> | null;
        if (sessData) {
          // Reject immediately if this checkout session belongs to a different organization
          if (belongsToOrg(sessData)) {
            const paymentStatus = String(sessData.payment_status || sessData.status || "").toLowerCase();
            if (paymentStatus === "failed" || paymentStatus === "declined" || paymentStatus === "requires_payment_method") {
              detectedSessionPaymentStatus = "failed";
            } else if (paymentStatus === "cancelled" || paymentStatus === "canceled" || paymentStatus === "expired") {
              detectedSessionPaymentStatus = "cancelled";
            } else if (paymentStatus === "processing" || paymentStatus === "pending" || paymentStatus === "requires_action" || paymentStatus === "open") {
              detectedSessionPaymentStatus = "processing";
            }
            const subId = typeof sessData.subscription_id === "string" ? sessData.subscription_id : "";
            if (subId) {
              const subObj = (await dodo.client.subscriptions
                .retrieve(subId)
                .catch(() => null)) as unknown as Record<string, unknown> | null;
              if (subObj) {
                const st = String(subObj.status || "").toLowerCase();
                if (
                  (st === "active" || st === "trialing" || st === "succeeded") &&
                  belongsToOrg(subObj)
                ) {
                  matchedSub = subObj;
                } else if (st === "failed" || st === "on_hold" || st === "past_due") {
                  detectedSessionPaymentStatus = "failed";
                } else if (st === "cancelled" || st === "canceled") {
                  detectedSessionPaymentStatus = "cancelled";
                } else if (st === "pending" || st === "processing") {
                  detectedSessionPaymentStatus = "processing";
                }
              }
            }
            if (!matchedSub && !detectedSessionPaymentStatus) {
              detectedSessionPaymentStatus = "processing";
            }
          }
        }
      }

      if (!matchedSub && !detectedSessionPaymentStatus) {
        // Fallback: look up customer by email if dodoCustomerId is missing, then check subscriptions
        let resolvedLookupCustId = orgBilling.dodoCustomerId;
        const lookupOwnerEmail = resolveOwnerEmail(memberCtx.org, session.email);
        if (!resolvedLookupCustId && lookupOwnerEmail) {
          const custPage = await dodo.client.customers
            .list({
              email: lookupOwnerEmail,
              page_size: 5,
            })
            .catch(() => null);
          const custItems = (custPage?.items || []) as unknown as Array<Record<string, unknown>>;
          const firstCustId = custItems.find((c) => typeof c.customer_id === "string")?.customer_id;
          if (typeof firstCustId === "string" && firstCustId) {
            resolvedLookupCustId = firstCustId;
          }
        }
        const subPage = await dodo.client.subscriptions
          .list(
            resolvedLookupCustId
              ? { customer_id: resolvedLookupCustId, page_size: 10 }
              : { page_size: 50 }
          )
          .catch(() => null);

        if (subPage?.items) {
          const items = subPage.items as unknown as Array<Record<string, unknown>>;
          matchedSub =
            items.find((item) => {
              const st = String(item.status || "").toLowerCase();
              if (st !== "active" && st !== "trialing" && st !== "succeeded") return false;
              return belongsToOrg(item);
            }) || null;
        }
      }

      if (!matchedSub) {
        return NextResponse.json({
          ok: true,
          synced: false,
          paymentStatus: detectedSessionPaymentStatus || "processing",
          subscriptionStatus: orgBilling.subscriptionStatus,
        });
      }

      const meta = (matchedSub.metadata && typeof matchedSub.metadata === "object"
        ? matchedSub.metadata
        : {}) as Record<string, unknown>;
      const cust = (matchedSub.customer && typeof matchedSub.customer === "object"
        ? matchedSub.customer
        : {}) as Record<string, unknown>;

      const trialDaysFromSub = Number(matchedSub.trial_period_days || meta.trial_period_days || 0);
      const subStatusLower = String(matchedSub.status || "").toLowerCase();
      const isExplicitActive = subStatusLower === "active" || subStatusLower === "succeeded";
      const isTrialSub =
        subStatusLower === "trialing" ||
        (!isExplicitActive &&
          (trialDaysFromSub > 0 || String(meta.is_trial || "").toLowerCase() === "true"));
      const resolvedStatus = isTrialSub ? "trialing" : "active";

      const patchBody: Record<string, unknown> = {
        subscription_status: resolvedStatus,
      };
      // The product being billed says which plan this is. Metadata is only a fallback, because
      // it is not rewritten when a subscription is moved to another plan.
      const billedPlan = resolvePlanFromDodoProductId(matchedSub.product_id);
      if (!billedPlan && typeof matchedSub.product_id === "string" && matchedSub.product_id.trim()) {
        return NextResponse.json({ ok: false, synced: false, error: "The subscription product could not be matched to a configured plan. Contact support before trying again." }, { status: 503 });
      }
      if (billedPlan) {
        patchBody.plan_tier = billedPlan.planTier;
        patchBody.billing_interval = billedPlan.billingInterval;
      } else {
        if (typeof meta.plan_tier === "string" && ["starter", "growth", "firm"].includes(meta.plan_tier)) {
          patchBody.plan_tier = meta.plan_tier;
        }
        if (typeof meta.billing_interval === "string" && ["monthly", "annual"].includes(meta.billing_interval)) {
          patchBody.billing_interval = meta.billing_interval;
        }
      }
      const resolvedCustId =
        (typeof cust.customer_id === "string" && cust.customer_id) ||
        (typeof matchedSub.customer_id === "string" && matchedSub.customer_id) ||
        "";
      if (resolvedCustId) patchBody.dodo_customer_id = resolvedCustId;
      const resolvedSubId =
        (typeof matchedSub.subscription_id === "string" && matchedSub.subscription_id) || "";
      if (resolvedSubId) patchBody.dodo_subscription_id = resolvedSubId;
      const nextPeriodEnd =
        (typeof matchedSub.next_billing_date === "string" && matchedSub.next_billing_date) ||
        (typeof matchedSub.current_period_end === "string" && matchedSub.current_period_end) ||
        "";
      if (nextPeriodEnd) {
        patchBody.current_period_end = nextPeriodEnd;
      } else if (isTrialSub) {
        patchBody.current_period_end = new Date(
          Date.now() + (trialDaysFromSub > 0 ? trialDaysFromSub : 14) * 24 * 60 * 60 * 1000
        ).toISOString();
      }

      patchBody.requires_card_setup = false;
      patchBody.on_hold_since = null;
      patchBody.last_billing_event_at = new Date().toISOString();
      if (isTrialSub && typeof patchBody.current_period_end === "string") {
        patchBody.trial_ends_at = patchBody.current_period_end;
      }

      // Clear the card-setup / on-hold flags on both typed columns and branding JSONB atomically.
      const patchRes = await patchOrgWithTypedBillingFallback({
        db,
        orgId,
        mutate: (cur) => {
          delete cur._requiresCardSetup;
          delete cur._onHoldSince;
          if (resolvedStatus === "active") {
            delete cur._billingRemindersSent;
          }
          return cur;
        },
        extraColumns: patchBody,
      });

      if (!patchRes.ok) {
        return NextResponse.json({ ok: false, synced: false, error: "Could not save subscription status." }, { status: 500 });
      }
      await logBillingAuditEvent(
        db,
        orgId,
        memberCtx.memberName || session.email,
        "BILLING_SUBSCRIPTION_SYNCED",
        `Subscription synced (${String(patchBody.plan_tier || orgBilling.planTier)}, ${resolvedStatus}).`
      );
      await Promise.all([invalidateOrgContextByOrgId(orgId), invalidateWorkspaceLoadCacheNow(orgId)]);

      return NextResponse.json({
        ok: true,
        synced: true,
        paymentStatus: "succeeded",
        subscriptionStatus: resolvedStatus,
        planTier: String(patchBody.plan_tier || orgBilling.planTier || "starter"),
        billingInterval: String(patchBody.billing_interval || orgBilling.billingInterval || "monthly"),
        currentPeriodEnd: typeof patchBody.current_period_end === "string" ? patchBody.current_period_end : undefined,
      });
    }

    // 3. Live Subscription Checkout Session (14-day free trial for new workspaces)
    if (!memberCtx.isOrgOwner) {
      return NextResponse.json(
        { ok: false, error: "Only the primary workspace owner can subscribe or change plans." },
        { status: 403 }
      );
    }

    if (
      body.plan_tier !== undefined &&
      body.plan_tier !== "starter" &&
      body.plan_tier !== "growth" &&
      body.plan_tier !== "firm"
    ) {
      return NextResponse.json({ ok: false, error: "Invalid plan tier." }, { status: 400 });
    }
    if (
      body.billing_interval !== undefined &&
      body.billing_interval !== "monthly" &&
      body.billing_interval !== "annual"
    ) {
      return NextResponse.json({ ok: false, error: "Invalid billing interval." }, { status: 400 });
    }

    const planTier: PlanTier =
      body.plan_tier === "growth" || body.plan_tier === "firm" ? body.plan_tier : "starter";
    const billingInterval: BillingInterval =
      body.billing_interval === "annual" ? "annual" : "monthly";

    const productId = resolveProductId(planTier, billingInterval);
    if (!productId) {
      console.error(
        `[dodo-checkout] Missing or placeholder product mapping for ${planTier} (${billingInterval}): check DODO_PRODUCT_${planTier.toUpperCase()}_${billingInterval.toUpperCase()}.`
      );
      return NextResponse.json(
        {
          ok: false,
          code: "missing_live_product_id",
          error: "This plan is temporarily unavailable for online checkout. Please try another billing interval or contact support.",
        },
        { status: 503 }
      );
    }

    const orgBilling = await fetchOrgDodoIds(orgId);
    // Strict server-side trial eligibility: never grant a second 14-day trial in Dodo
    // when the workspace already received an upfront 14-day no-card trial.
    const hasUsedTrialOrSub = Boolean(
      orgBilling?.dodoSubscriptionId ||
      orgBilling?.dodoCustomerId ||
      orgBilling?.subscriptionStatus === "active" ||
      orgBilling?.subscriptionStatus === "cancelled" ||
      orgBilling?.subscriptionStatus === "expired" ||
      orgBilling?.subscriptionStatus === "on_hold" ||
      orgBilling?.cancelledAt ||
      orgBilling?.trialUsed ||
      orgBilling?.trialStartedAt ||
      orgBilling?.trialEndsAt
    );
    const trialDays = hasUsedTrialOrSub ? 0 : 14;

    const returnUrl = buildSafeReturnUrl(req, planTier, body.return_url);
    const customerEmail = resolveOwnerEmail(memberCtx.org, session.email);
    const customerName = (memberCtx.memberName || memberCtx.org.company_name || "").trim();

    try {
      const sessionRes = await dodo.client.checkoutSessions.create({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: {
          email: customerEmail,
          ...(customerName ? { name: customerName } : {}),
        },
        metadata: {
          org_id: orgId,
          plan_tier: planTier,
          billing_interval: billingInterval,
          ...(trialDays > 0
            ? { is_trial: "true", trial_period_days: String(trialDays) }
            : {}),
        },
        return_url: returnUrl,
        feature_flags: {
          redirect_immediately: true,
        },
        ...(trialDays > 0
          ? { subscription_data: { trial_period_days: trialDays } }
          : {}),
      });

      const checkoutUrl =
        (typeof sessionRes.checkout_url === "string" && sessionRes.checkout_url) || "";
      const sessionId =
        (typeof sessionRes.session_id === "string" && sessionRes.session_id) || "";

      if (!checkoutUrl) {
        return NextResponse.json(
          { ok: false, error: "Payment checkout could not be created." },
          { status: 400 }
        );
      }

      return NextResponse.json({
        ok: true,
        checkout_url: checkoutUrl,
        session_id: sessionId,
      });
    } catch (err) {
      const dodoErr = extractDodoError(err, "Payment checkout could not be created.");
      return NextResponse.json(
        { ok: false, error: dodoErr.message },
        { status: 400 }
      );
    }
  } catch (err) {
    logBillingSafe("error", "dodo-checkout", "Unexpected error", { error: err });
    return NextResponse.json(
      { ok: false, error: "Unexpected billing error. Please try again." },
      { status: 500 }
    );
  }
}
