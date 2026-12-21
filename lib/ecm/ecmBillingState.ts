/**
 * Single-source-of-truth billing state reader and normalizer for `ecm_organizations`.
 *
 * Historically, billing metadata was split between typed columns on `ecm_organizations`
 * and underscore-prefixed keys inside `branding` JSONB (`_trialEndsAt`, `_onHoldSince`,
 * `_cancelAtPeriodEnd`, `_cancelledAt`, `_cancelReason`, `_requiresCardSetup`, `_trialUsed`).
 *
 * This module provides one canonical read/write contract:
 *  - Reads prefer the typed SQL columns first and fall back to legacy `branding._*` keys
 *    only when a typed column is null/undefined (safe during zero-downtime migration rollout).
 *  - Status normalization is case-insensitive and fails closed to `"pending_payment"` for
 *    unknown values (never silently promoting unknown/null status to `"active"`).
 */

import type { EcmPaymentMethodSummary, EcmUserAccount } from "@/lib/ecm/ecmTypes";

export type BillingPlanTier = EcmUserAccount["planTier"];
export type BillingInterval = NonNullable<EcmUserAccount["billingInterval"]>;
export type BillingSubscriptionStatus = NonNullable<EcmUserAccount["subscriptionStatus"]>;

export interface RawOrgBillingRecord {
  plan_tier?: string | null;
  subscription_status?: string | null;
  billing_interval?: string | null;
  dodo_customer_id?: string | null;
  dodo_subscription_id?: string | null;
  current_period_end?: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  trial_used?: boolean | null;
  on_hold_since?: string | null;
  cancel_at_period_end?: boolean | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  requires_card_setup?: boolean | null;
  last_billing_event_at?: string | null;
  payment_method_summary?: Record<string, unknown> | null;
  created_at?: string | null;
  branding?: Record<string, unknown> | null;
}

export interface OrgBillingState {
  planTier: BillingPlanTier;
  subscriptionStatus: BillingSubscriptionStatus;
  billingInterval: BillingInterval;
  dodoCustomerId?: string;
  dodoSubscriptionId?: string;
  currentPeriodEnd?: string;
  trialStartedAt?: string;
  trialEndsAt?: string;
  trialUsed: boolean;
  onHoldSince?: string;
  cancelAtPeriodEnd: boolean;
  cancelledAt?: string;
  cancelReason?: string;
  requiresCardSetup: boolean;
  lastBillingEventAt?: string;
  paymentMethodSummary?: EcmPaymentMethodSummary;
}

const VALID_SUBSCRIPTION_STATUSES = new Set<BillingSubscriptionStatus>([
  "trialing",
  "active",
  "pending_payment",
  "on_hold",
  "cancelled",
  "expired",
]);

function cleanNonEmptyString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function cleanIsoTimestamp(value: unknown): string | undefined {
  const s = cleanNonEmptyString(value);
  if (!s) return undefined;
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? s : undefined;
}

function cleanPaymentMethodSummary(raw: unknown): EcmPaymentMethodSummary | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const brand = cleanNonEmptyString(obj.brand);
  const last4 = cleanNonEmptyString(obj.last4);
  const type = cleanNonEmptyString(obj.type);
  const expMonth =
    typeof obj.expMonth === "number" && Number.isInteger(obj.expMonth) && obj.expMonth >= 1 && obj.expMonth <= 12
      ? obj.expMonth
      : typeof obj.exp_month === "number" && Number.isInteger(obj.exp_month) && obj.exp_month >= 1 && obj.exp_month <= 12
        ? obj.exp_month
        : undefined;
  const expYear =
    typeof obj.expYear === "number" && Number.isInteger(obj.expYear) && obj.expYear >= 2020
      ? obj.expYear
      : typeof obj.exp_year === "number" && Number.isInteger(obj.exp_year) && obj.exp_year >= 2020
        ? obj.exp_year
        : undefined;
  if (!brand && !last4 && !type) return undefined;
  return {
    ...(brand ? { brand } : {}),
    ...(last4 ? { last4 } : {}),
    ...(expMonth !== undefined ? { expMonth } : {}),
    ...(expYear !== undefined ? { expYear } : {}),
    ...(type ? { type } : {}),
  };
}

export function normalizePlanTier(raw: unknown): BillingPlanTier {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (s === "growth" || s === "firm" || s === "starter") return s;
  return "starter";
}

export function normalizeBillingInterval(raw: unknown): BillingInterval {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return s === "annual" || s === "yearly" ? "annual" : "monthly";
}

/**
 * Normalizes a raw subscription status string into the canonical enum.
 * Handles case variations ("ACTIVE" -> "active") and US spelling ("canceled" -> "cancelled").
 * Fails CLOSED to `"pending_payment"` when the value is missing or unrecognized.
 */
export function normalizeSubscriptionStatus(
  raw: unknown,
  fallback: BillingSubscriptionStatus = "pending_payment"
): BillingSubscriptionStatus {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (s === "canceled") return "cancelled";
  if (VALID_SUBSCRIPTION_STATUSES.has(s as BillingSubscriptionStatus)) {
    return s as BillingSubscriptionStatus;
  }
  return fallback;
}

/**
 * Reads the unified billing state for an `ecm_organizations` row.
 * Typed SQL columns always take precedence over legacy `branding._*` JSONB fields.
 */
export function readOrgBillingState(
  org: RawOrgBillingRecord | null | undefined
): OrgBillingState {
  const branding =
    org?.branding && typeof org.branding === "object" && !Array.isArray(org.branding)
      ? org.branding
      : {};

  const requiresCardSetup =
    typeof org?.requires_card_setup === "boolean"
      ? org.requires_card_setup
      : Boolean(branding._requiresCardSetup);

  const fallbackStatus: BillingSubscriptionStatus = requiresCardSetup
    ? "pending_payment"
    : "pending_payment";
  const subscriptionStatus = normalizeSubscriptionStatus(
    org?.subscription_status,
    fallbackStatus
  );

  const currentPeriodEnd = cleanIsoTimestamp(org?.current_period_end);
  const trialStartedAt =
    cleanIsoTimestamp(org?.trial_started_at) ??
    cleanIsoTimestamp(branding._trialStartedAt);
  const trialEndsAt =
    cleanIsoTimestamp(org?.trial_ends_at) ??
    cleanIsoTimestamp(branding._trialEndsAt) ??
    currentPeriodEnd;

  const trialUsed =
    typeof org?.trial_used === "boolean"
      ? org.trial_used || Boolean(branding._trialUsed)
      : Boolean(branding._trialUsed);

  const onHoldSince =
    cleanIsoTimestamp(org?.on_hold_since) ??
    cleanIsoTimestamp(branding._onHoldSince);

  const cancelAtPeriodEnd =
    typeof org?.cancel_at_period_end === "boolean"
      ? org.cancel_at_period_end
      : Boolean(branding._cancelAtPeriodEnd);

  const cancelledAt =
    cleanIsoTimestamp(org?.cancelled_at) ??
    cleanIsoTimestamp(branding._cancelledAt);

  const cancelReason =
    cleanNonEmptyString(org?.cancel_reason) ??
    cleanNonEmptyString(branding._cancelReason);

  const lastBillingEventAt = cleanIsoTimestamp(org?.last_billing_event_at);
  const paymentMethodSummary = cleanPaymentMethodSummary(org?.payment_method_summary);

  return {
    planTier: normalizePlanTier(org?.plan_tier),
    subscriptionStatus,
    billingInterval: normalizeBillingInterval(org?.billing_interval),
    dodoCustomerId: cleanNonEmptyString(org?.dodo_customer_id),
    dodoSubscriptionId: cleanNonEmptyString(org?.dodo_subscription_id),
    currentPeriodEnd,
    trialStartedAt,
    trialEndsAt,
    trialUsed,
    onHoldSince,
    cancelAtPeriodEnd,
    cancelledAt,
    cancelReason,
    requiresCardSetup,
    lastBillingEventAt,
    paymentMethodSummary,
  };
}

/**
 * List of typed billing columns added by the Task 2 migration.
 * Used for graceful fallback when writing to a database where the migration has not yet been executed.
 */
export const TYPED_BILLING_MIGRATION_COLUMNS = [
  "trial_started_at",
  "trial_ends_at",
  "trial_used",
  "on_hold_since",
  "cancel_at_period_end",
  "cancelled_at",
  "cancel_reason",
  "requires_card_setup",
  "last_billing_event_at",
  "payment_method_summary",
] as const;

export function stripTypedBillingColumns(
  columns: Record<string, unknown>
): Record<string, unknown> {
  const next = { ...columns };
  for (const col of TYPED_BILLING_MIGRATION_COLUMNS) {
    delete next[col];
  }
  return next;
}
