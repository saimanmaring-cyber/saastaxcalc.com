import { getDodoClient } from "@/lib/billing/dodoClient";
import { resolvePlanFromDodoProductId } from "@/lib/ecm/ecmDodoPlans";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import {
  BillingSubscriptionStatus,
  RawOrgBillingRecord,
  readOrgBillingState,
  stripTypedBillingColumns,
} from "@/lib/ecm/ecmBillingState";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { invalidateOrgContextByOrgId } from "@/lib/ecm/ecmServerOrg";
import { logBillingSafe } from "@/lib/shared/safeLog";

const RECENT_WEBHOOK_GUARD_MS = 5 * 60 * 1000;
const STALE_WEBHOOK_LOCK_MS = 10 * 60 * 1000;
const PERIOD_DRIFT_TOLERANCE_MS = 60 * 1000;
const MAX_ORGS_PER_RUN = 40;
const CONCURRENCY = 3;

export interface ReconcileDriftItem {
  orgId: string;
  changes: string[];
  applied: boolean;
}

export interface ReconcileBillingSummary {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  checked: number;
  skippedRecentWebhook: number;
  drifted: number;
  updated: number;
  errors: number;
  staleWebhooksReleased: number;
  driftItems: ReconcileDriftItem[];
}

function mapDodoStatusToLocal(raw: unknown): BillingSubscriptionStatus | null {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (s === "active" || s === "succeeded") return "active";
  if (s === "trialing") return "trialing";
  if (s === "on_hold" || s === "past_due" || s === "unpaid") return "on_hold";
  if (s === "cancelled" || s === "canceled" || s === "expired") return "cancelled";
  return null;
}

function timestampsDiffer(a?: string, b?: string): boolean {
  if (!a && !b) return false;
  if (!a || !b) return true;
  const ma = Date.parse(a);
  const mb = Date.parse(b);
  if (!Number.isFinite(ma) || !Number.isFinite(mb)) return a !== b;
  return Math.abs(ma - mb) > PERIOD_DRIFT_TOLERANCE_MS;
}

async function releaseStaleWebhookLocks(
  supabaseUrl: string,
  headers: Record<string, string>,
  nowMs: number,
  dryRun: boolean
): Promise<number> {
  try {
    const cutoffIso = new Date(nowMs - STALE_WEBHOOK_LOCK_MS).toISOString();
    const res = await fetch(
      `${supabaseUrl}/rest/v1/dodo_webhook_events?status=eq.processing&received_at=lt.${encodeURIComponent(cutoffIso)}&select=webhook_id,event_type`,
      { headers, cache: "no-store" }
    );
    if (!res.ok) return 0;
    const rows = (await res.json().catch(() => [])) as Array<{ webhook_id?: string; event_type?: string }>;
    if (!Array.isArray(rows) || rows.length === 0) return 0;
    if (dryRun) return rows.length;

    let released = 0;
    for (const row of rows) {
      if (!row.webhook_id) continue;
      const patchRes = await fetch(
        `${supabaseUrl}/rest/v1/dodo_webhook_events?webhook_id=eq.${encodeURIComponent(row.webhook_id)}&status=eq.processing`,
        {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status: "failed",
            error_message: "Stale processing lock released by reconciliation",
          }),
        }
      );
      if (patchRes.ok) released++;
    }
    if (released > 0) {
      logBillingSafe("warn", "billing-reconcile", "Released stale webhook processing locks", {
        released,
      });
    }
    return released;
  } catch {
    return 0;
  }
}

export async function reconcileDodoSubscriptions(params: {
  supabaseUrl: string;
  serviceKey: string;
  orgs: Array<RawOrgBillingRecord & { id: string; company_name?: string }>;
  dryRun?: boolean;
  nowMs?: number;
}): Promise<ReconcileBillingSummary> {
  const { supabaseUrl, serviceKey, orgs, dryRun = false, nowMs = Date.now() } = params;
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };

  const staleWebhooksReleased = await releaseStaleWebhookLocks(supabaseUrl, headers, nowMs, dryRun);

  const dodo = getDodoClient({ unconfiguredError: "Billing provider is not configured." });
  if (!dodo.ok) {
    return {
      ok: true,
      skipped: true,
      reason: dodo.error,
      checked: 0,
      skippedRecentWebhook: 0,
      drifted: 0,
      updated: 0,
      errors: 0,
      staleWebhooksReleased,
      driftItems: [],
    };
  }

  const candidates = orgs
    .filter((org) => {
      const branding =
        org.branding && typeof org.branding === "object" && !Array.isArray(org.branding)
          ? org.branding
          : {};
      if (branding._isChildEntity === true) return false;
      const billing = readOrgBillingState(org);
      return Boolean(billing.dodoSubscriptionId);
    })
    .slice(0, MAX_ORGS_PER_RUN);

  let checked = 0;
  let skippedRecentWebhook = 0;
  let drifted = 0;
  let updated = 0;
  let errors = 0;
  const driftItems: ReconcileDriftItem[] = [];

  const processOne = async (org: RawOrgBillingRecord & { id: string; company_name?: string }) => {
    const billing = readOrgBillingState(org);
    const subId = billing.dodoSubscriptionId;
    if (!subId) return;

    // Avoid racing with a webhook processed in the last 5 minutes
    if (billing.lastBillingEventAt) {
      const lastMs = Date.parse(billing.lastBillingEventAt);
      if (Number.isFinite(lastMs) && nowMs - lastMs < RECENT_WEBHOOK_GUARD_MS) {
        skippedRecentWebhook++;
        return;
      }
    }

    checked++;
    let sub: Record<string, unknown>;
    try {
      sub = (await dodo.client.subscriptions.retrieve(subId)) as unknown as Record<string, unknown>;
    } catch (err) {
      errors++;
      logBillingSafe("warn", "billing-reconcile", "Failed to retrieve subscription from Dodo", {
        orgId: org.id,
        subId,
        error: err,
      });
      return;
    }

    const remoteStatus = mapDodoStatusToLocal(sub.status);
    const billedPlan = resolvePlanFromDodoProductId(sub.product_id);
    const remotePeriodEnd =
      (typeof sub.next_billing_date === "string" && sub.next_billing_date) ||
      (typeof sub.current_period_end === "string" && sub.current_period_end) ||
      undefined;
    const remoteCancelAtEnd =
      typeof sub.cancel_at_next_billing_date === "boolean"
        ? sub.cancel_at_next_billing_date
        : typeof sub.cancel_at_period_end === "boolean"
          ? sub.cancel_at_period_end
          : billing.cancelAtPeriodEnd;

    const changes: string[] = [];
    const patchColumns: Record<string, unknown> = {};

    if (remoteStatus && remoteStatus !== billing.subscriptionStatus) {
      changes.push(`status: ${billing.subscriptionStatus} -> ${remoteStatus}`);
      patchColumns.subscription_status = remoteStatus;
      if (remoteStatus === "on_hold" && !billing.onHoldSince) {
        patchColumns.on_hold_since = new Date(nowMs).toISOString();
      } else if (remoteStatus === "active" || remoteStatus === "trialing") {
        patchColumns.on_hold_since = null;
        patchColumns.requires_card_setup = false;
      } else if (remoteStatus === "cancelled" && !billing.cancelledAt) {
        patchColumns.cancelled_at = new Date(nowMs).toISOString();
        patchColumns.cancel_at_period_end = false;
      }
    } else if (remoteStatus === "on_hold" && !billing.onHoldSince) {
      changes.push("on_hold_since: missing -> set");
      patchColumns.on_hold_since = new Date(nowMs).toISOString();
    } else if ((remoteStatus === "active" || remoteStatus === "trialing") && billing.onHoldSince) {
      changes.push("on_hold_since: stale -> cleared");
      patchColumns.on_hold_since = null;
    }

    if (billedPlan) {
      if (billedPlan.planTier !== billing.planTier) {
        changes.push(`plan: ${billing.planTier} -> ${billedPlan.planTier}`);
        patchColumns.plan_tier = billedPlan.planTier;
      }
      if (billedPlan.billingInterval !== billing.billingInterval) {
        changes.push(`interval: ${billing.billingInterval} -> ${billedPlan.billingInterval}`);
        patchColumns.billing_interval = billedPlan.billingInterval;
      }
    }

    if (remotePeriodEnd && timestampsDiffer(remotePeriodEnd, billing.currentPeriodEnd)) {
      changes.push("current_period_end: updated");
      patchColumns.current_period_end = remotePeriodEnd;
      if (remoteStatus === "trialing") {
        patchColumns.trial_ends_at = remotePeriodEnd;
      }
    }

    if (remoteStatus !== "cancelled" && remoteCancelAtEnd !== billing.cancelAtPeriodEnd) {
      changes.push(`cancel_at_period_end: ${billing.cancelAtPeriodEnd} -> ${remoteCancelAtEnd}`);
      patchColumns.cancel_at_period_end = remoteCancelAtEnd;
    }

    if (changes.length === 0) return;

    drifted++;
    if (dryRun) {
      driftItems.push({ orgId: org.id, changes, applied: false });
      return;
    }

    patchColumns.last_billing_event_at = new Date(nowMs).toISOString();
    let patchRes = await fetch(
      `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(org.id)}`,
      {
        method: "PATCH",
        headers,
        body: JSON.stringify(patchColumns),
      }
    );
    if (!patchRes.ok && patchRes.status === 400) {
      const legacyColumns = stripTypedBillingColumns(patchColumns);
      if (Object.keys(legacyColumns).length > 0) {
        patchRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(org.id)}`,
          {
            method: "PATCH",
            headers,
            body: JSON.stringify(legacyColumns),
          }
        );
      }
    }

    if (!patchRes.ok) {
      errors++;
      driftItems.push({ orgId: org.id, changes, applied: false });
      logBillingSafe("error", "billing-reconcile", "Failed to apply reconciled billing state", {
        orgId: org.id,
        status: patchRes.status,
      });
      return;
    }

    // Keep legacy branding flags aligned when recovering or cancelling
    if (remoteStatus === "active" || remoteStatus === "trialing" || remoteStatus === "on_hold") {
      await atomicPatchOrgBranding({
        supabaseUrl,
        serviceKey,
        orgId: org.id,
        mutate: (cur) => {
          if (remoteStatus === "active" || remoteStatus === "trialing") {
            delete cur._onHoldSince;
            delete cur._requiresCardSetup;
          } else if (remoteStatus === "on_hold" && !cur._onHoldSince) {
            cur._onHoldSince = new Date(nowMs).toISOString();
          }
          if (typeof patchColumns.cancel_at_period_end === "boolean") {
            cur._cancelAtPeriodEnd = patchColumns.cancel_at_period_end;
          }
          return cur;
        },
      }).catch(() => {});
    }

    await writeAuditEvent(
      { supabaseUrl, headers },
      {
        orgId: org.id,
        actor: "Billing Reconciliation Cron",
        action: "BILLING_RECONCILED",
        details: `Reconciled subscription drift with Dodo Payments (${changes.join(", ")}).`,
      }
    );
    await Promise.all([
      invalidateOrgContextByOrgId(org.id),
      invalidateWorkspaceLoadCacheNow(org.id),
    ]).catch(() => {});

    updated++;
    driftItems.push({ orgId: org.id, changes, applied: true });
    logBillingSafe("info", "billing-reconcile", "Reconciled subscription drift", {
      orgId: org.id,
      changes,
    });
  };

  for (let i = 0; i < candidates.length; i += CONCURRENCY) {
    const batch = candidates.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(processOne));
  }

  return {
    ok: true,
    checked,
    skippedRecentWebhook,
    drifted,
    updated,
    errors,
    staleWebhooksReleased,
    driftItems,
  };
}
