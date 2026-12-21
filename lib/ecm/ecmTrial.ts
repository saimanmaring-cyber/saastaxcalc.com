import { EcmUserAccount } from "@/lib/ecm/ecmTypes";

export const TRIAL_DURATION_DAYS = 14;
export const ON_HOLD_GRACE_DAYS = 5;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type TrialComputedState =
  | "pending_payment"
  | "active"
  | "trialing"
  | "on_hold_grace"
  | "expired"
  | "on_hold"
  | "cancelled";

export interface TrialStatusSummary {
  state: TrialComputedState;
  daysRemaining: number;
  hoursRemaining: number;
  detailedCountdown: string;
  daysElapsed: number;
  totalTrialDays: number;
  graceDaysRemaining: number;
  progressPct: number;
  trialEndsAt: string;
  formattedEndDate: string;
  isUrgent: boolean;
  isLocked: boolean;
  hasAutoBilling: boolean;
  badgeLabel: string;
}

export function formatDetailedCountdown(remainingMs: number): {
  days: number;
  hours: number;
  text: string;
  shortText: string;
} {
  if (remainingMs <= 0) {
    return { days: 0, hours: 0, text: "0 days remaining", shortText: "Ended" };
  }
  const totalHours = Math.max(0, Math.floor(remainingMs / (60 * 60 * 1000)));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  let text = "";
  let shortText = "";
  if (days > 0) {
    text = `${days} ${days === 1 ? "day" : "days"}${hours > 0 ? `, ${hours}h` : ""} remaining`;
    shortText = hours > 0 ? `${days}d ${hours}h left` : `${days}d left`;
  } else if (hours > 0) {
    const mins = Math.floor((remainingMs % (60 * 60 * 1000)) / (60 * 1000));
    text = `${hours}h${mins > 0 ? ` ${mins}m` : ""} remaining`;
    shortText = `${hours}h left`;
  } else {
    const mins = Math.max(1, Math.floor(remainingMs / (60 * 1000)));
    text = `${mins} min remaining`;
    shortText = `${mins}m left`;
  }

  return { days, hours, text, shortText };
}

export function getDefaultTrialEndIso(createdAtIso?: string): string {
  const baseMs = createdAtIso ? Date.parse(createdAtIso) : NaN;
  const startMs = Number.isFinite(baseMs) ? baseMs : Date.now();
  return new Date(startMs + TRIAL_DURATION_DAYS * MS_PER_DAY).toISOString();
}

export function formatShortCalendarDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  try {
    return new Date(ms).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
}

export function computeTrialStatus(
  org: Partial<EcmUserAccount> | null | undefined,
  nowMs: number = Date.now()
): TrialStatusSummary {
  const rawStatus = org?.subscriptionStatus || "pending_payment";
  const createdAt = org?.createdAt || new Date(nowMs).toISOString();
  const hasAutoBilling = Boolean(org?.dodoSubscriptionId);
  const periodEndIso =
    org?.currentPeriodEnd ||
    org?.trialEndsAt ||
    createdAt;

  const endMs = Date.parse(periodEndIso);
  const effectiveEndMs = Number.isFinite(endMs) ? endMs : nowMs;
  const formattedEndDate = formatShortCalendarDate(
    new Date(effectiveEndMs).toISOString()
  );

  // Active paid subscription
  if (rawStatus === "active") {
    return {
      state: "active",
      daysRemaining: Math.max(0, Math.ceil((effectiveEndMs - nowMs) / MS_PER_DAY)),
      hoursRemaining: 0,
      detailedCountdown: "Active plan",
      daysElapsed: 0,
      totalTrialDays: 0,
      graceDaysRemaining: 0,
      progressPct: 100,
      trialEndsAt: new Date(effectiveEndMs).toISOString(),
      formattedEndDate,
      isUrgent: false,
      isLocked: false,
      hasAutoBilling: true,
      badgeLabel: "Active Plan",
    };
  }

  // Payment on hold (5-day grace period before locking; fail closed if onHoldSince is missing)
  if (rawStatus === "on_hold") {
    const holdStartMs = org?.onHoldSince ? Date.parse(org.onHoldSince) : NaN;
    if (!Number.isFinite(holdStartMs)) {
      return {
        state: "on_hold",
        daysRemaining: 0,
        hoursRemaining: 0,
        detailedCountdown: "Payment overdue",
        daysElapsed: 0,
        totalTrialDays: 0,
        graceDaysRemaining: 0,
        progressPct: 100,
        trialEndsAt: new Date(effectiveEndMs).toISOString(),
        formattedEndDate,
        isUrgent: true,
        isLocked: true,
        hasAutoBilling,
        badgeLabel: "Payment Overdue",
      };
    }
    const graceEndMs = holdStartMs + ON_HOLD_GRACE_DAYS * MS_PER_DAY;
    const graceRemainingMs = graceEndMs - nowMs;
    const graceDaysRemaining = Math.max(0, Math.ceil(graceRemainingMs / MS_PER_DAY));

    if (graceRemainingMs > 0) {
      const dayWord = graceDaysRemaining === 1 ? "day" : "days";
      return {
        state: "on_hold_grace",
        daysRemaining: 0,
        hoursRemaining: Math.max(0, Math.floor(Math.max(0, graceRemainingMs) / (60 * 60 * 1000))),
        detailedCountdown: `${graceDaysRemaining} ${dayWord} grace remaining`,
        daysElapsed: 0,
        totalTrialDays: 0,
        graceDaysRemaining,
        progressPct: 100,
        trialEndsAt: new Date(graceEndMs).toISOString(),
        formattedEndDate: formatShortCalendarDate(new Date(graceEndMs).toISOString()),
        isUrgent: true,
        isLocked: false,
        hasAutoBilling,
        badgeLabel: `Payment Failed · ${graceDaysRemaining} ${dayWord} grace`,
      };
    }

    return {
      state: "on_hold",
      daysRemaining: 0,
      hoursRemaining: 0,
      detailedCountdown: "Payment overdue",
      daysElapsed: 0,
      totalTrialDays: 0,
      graceDaysRemaining: 0,
      progressPct: 100,
      trialEndsAt: new Date(effectiveEndMs).toISOString(),
      formattedEndDate,
      isUrgent: true,
      isLocked: true,
      hasAutoBilling,
      badgeLabel: "Payment Overdue",
    };
  }

  if (rawStatus === "cancelled") {
    return {
      state: "cancelled",
      daysRemaining: 0,
      hoursRemaining: 0,
      detailedCountdown: "Subscription cancelled",
      daysElapsed: 0,
      totalTrialDays: 0,
      graceDaysRemaining: 0,
      progressPct: 100,
      trialEndsAt: new Date(effectiveEndMs).toISOString(),
      formattedEndDate,
      isUrgent: true,
      isLocked: true,
      hasAutoBilling: false,
      badgeLabel: "Subscription Cancelled",
    };
  }

  if (rawStatus === "expired") {
    return {
      state: "expired",
      daysRemaining: 0,
      hoursRemaining: 0,
      detailedCountdown: "Subscription inactive",
      daysElapsed: 0,
      totalTrialDays: 0,
      graceDaysRemaining: 0,
      progressPct: 100,
      trialEndsAt: new Date(effectiveEndMs).toISOString(),
      formattedEndDate,
      isUrgent: true,
      isLocked: true,
      hasAutoBilling: false,
      badgeLabel: "Subscription Inactive",
    };
  }

  // Trialing with an attached Dodo subscription (paid/card-on-file trial)
  if (rawStatus === "trialing" && hasAutoBilling) {
    if (Number.isFinite(endMs) && nowMs >= endMs) {
      return {
        state: "expired",
        daysRemaining: 0,
        hoursRemaining: 0,
        detailedCountdown: "Trial ended",
        daysElapsed: 0,
        totalTrialDays: 0,
        graceDaysRemaining: 0,
        progressPct: 100,
        trialEndsAt: new Date(effectiveEndMs).toISOString(),
        formattedEndDate,
        isUrgent: true,
        isLocked: true,
        hasAutoBilling: false,
        badgeLabel: "Trial Expired",
      };
    }
    return {
      state: "active",
      daysRemaining: Math.max(0, Math.ceil((effectiveEndMs - nowMs) / MS_PER_DAY)),
      hoursRemaining: 0,
      detailedCountdown: "Active plan",
      daysElapsed: 0,
      totalTrialDays: 0,
      graceDaysRemaining: 0,
      progressPct: 100,
      trialEndsAt: new Date(effectiveEndMs).toISOString(),
      formattedEndDate,
      isUrgent: false,
      isLocked: false,
      hasAutoBilling: true,
      badgeLabel: "Active Plan",
    };
  }

  // 14-day free trial without a credit card: full selected-plan access until trialEndsAt, then strict lock
  if (rawStatus === "trialing" && !hasAutoBilling) {
    const remainingMs = effectiveEndMs - nowMs;
    if (Number.isFinite(endMs) && remainingMs > 0) {
      const countdown = formatDetailedCountdown(remainingMs);
      const daysRemaining = Math.max(0, Math.ceil(remainingMs / MS_PER_DAY));
      const daysElapsed = Math.min(TRIAL_DURATION_DAYS, Math.max(0, TRIAL_DURATION_DAYS - daysRemaining));
      const progressPct = Math.min(100, Math.max(0, Math.round((daysElapsed / TRIAL_DURATION_DAYS) * 100)));
      return {
        state: "trialing",
        daysRemaining,
        hoursRemaining: countdown.hours,
        detailedCountdown: countdown.text,
        daysElapsed,
        totalTrialDays: TRIAL_DURATION_DAYS,
        graceDaysRemaining: 0,
        progressPct,
        trialEndsAt: new Date(effectiveEndMs).toISOString(),
        formattedEndDate,
        isUrgent: remainingMs <= 3 * MS_PER_DAY,
        isLocked: false,
        hasAutoBilling: false,
        badgeLabel: "14-Day Free Trial",
      };
    }
    return {
      state: "expired",
      daysRemaining: 0,
      hoursRemaining: 0,
      detailedCountdown: "14-day free trial ended",
      daysElapsed: TRIAL_DURATION_DAYS,
      totalTrialDays: TRIAL_DURATION_DAYS,
      graceDaysRemaining: 0,
      progressPct: 100,
      trialEndsAt: new Date(effectiveEndMs).toISOString(),
      formattedEndDate,
      isUrgent: true,
      isLocked: true,
      hasAutoBilling: false,
      badgeLabel: "Trial Expired",
    };
  }

  return {
    state: "pending_payment",
    daysRemaining: 0,
    hoursRemaining: 0,
    detailedCountdown: "Subscription required",
    daysElapsed: 0,
    totalTrialDays: 0,
    graceDaysRemaining: 0,
    progressPct: 0,
    trialEndsAt: new Date(effectiveEndMs).toISOString(),
    formattedEndDate,
    isUrgent: true,
    isLocked: true,
    hasAutoBilling: false,
    badgeLabel: "Subscription Required",
  };
}
