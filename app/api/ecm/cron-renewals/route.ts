import { NextResponse } from "next/server";
import { reconcileDodoSubscriptions } from "@/lib/billing/dodoReconcile";
import { atomicPatchOrgBranding, cloneBrandingMap } from "@/lib/ecm/ecmBrandingPatch";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { readOrgBillingState, stripTypedBillingColumns } from "@/lib/ecm/ecmBillingState";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { getSessionFromRequest, isValidCronRequest } from "@/lib/ecm/ecmServerAuth";
import { getOrgComplianceReplyTo, getOrgOwnerEmail, getServerOrgTrialSummary, invalidateOrgContextByOrgId, resolveMemberOrgContext, resolveRequestedOrgContext, ServerOrgRow } from "@/lib/ecm/ecmServerOrg";
import {
  evaluateCustomerNexus,
  resolveCustomerReminderRecipients,
  type EcmCertificate,
  type EcmCustomer,
  type EcmCustomerContact,
  type EcmCustomerStatus,
  type EcmEmailType,
  type EcmExemptionType,
  type EcmFollowUpRule,
} from "@/lib/ecm/ecmTypes";
import {
  computeLiveCustomerStatus,
  daysUntilDate,
  getMostUrgentActiveCertificate,
} from "@/lib/ecm/ecmValidator";

export const dynamic = "force-dynamic";

const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const CRON_JITTER_MS = 2 * 60 * 60 * 1000;

interface OrgRecord {
  id: string;
  company_name?: string;
  reply_to_email?: string;
  plan_tier?: string;
  subscription_status?: string;
  current_period_end?: string | null;
  dodo_subscription_id?: string | null;
  dodo_customer_id?: string | null;
  created_at?: string;
  reminder_days?: number[] | null;
  branding?: Record<string, unknown> | null;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pickReminderType(daysLeft: number | null, liveStatus: EcmCustomerStatus): EcmEmailType {
  if (liveStatus === "missing") return "initial_request";
  if (liveStatus === "needs_fix") return "fix_requested";
  if (daysLeft !== null) {
    if (daysLeft <= 7) return "reminder_7d";
    if (daysLeft <= 30) return "reminder_30d";
  }
  return "reminder_60d";
}

function getTimeZoneDateParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || "0");
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour") === 24 ? 0 : get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

/**
/**
 * Computes the org's next preferred send timestamp in their chosen timezone
 * (supports US zones, Asia/Kolkata IST, UTC, etc.).
 * If today's wall-clock send time is still at least 2 minutes in the future,
 * schedules for today; otherwise bumps to TOMORROW at that exact local time so
 * saving a schedule NEVER silently falls back to sending immediately.
 */
function resolveSafeTimeZone(raw: unknown): string {
  const candidate = typeof raw === "string" && raw.trim() ? raw.trim() : "America/New_York";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: candidate });
    return candidate;
  } catch {
    return "America/New_York";
  }
}

function computeScheduledAtForOrg(branding: Record<string, unknown>, now: Date): string | undefined {
  const timeZone = resolveSafeTimeZone(branding.autoReminderTimeZone);
  const h12 = Number(branding.autoReminderHour || "9");
  const minute = Number(branding.autoReminderMinute || "0");
  const safeMinute = Number.isFinite(minute) && minute >= 0 && minute <= 59 ? minute : 0;
  const meridiem = branding.autoReminderMeridiem === "PM" ? "PM" : "AM";
  if (!Number.isFinite(h12) || h12 < 1 || h12 > 12) return undefined;

  const resolveForDayOffset = (dayOffset: number): number => {
    const refDate = new Date(now.getTime() + dayOffset * 24 * 60 * 60 * 1000);
    const parts = getTimeZoneDateParts(refDate, timeZone);
    const hour24 = meridiem === "AM" ? (h12 === 12 ? 0 : h12) : h12 === 12 ? 12 : h12 + 12;
    const targetWall = Date.UTC(parts.year, parts.month - 1, parts.day, hour24, safeMinute, 0, 0);

    let guess = targetWall;
    for (let i = 0; i < 2; i++) {
      const p = getTimeZoneDateParts(new Date(guess), timeZone);
      const actualWall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second, 0);
      guess += targetWall - actualWall;
    }
    return guess;
  };

  try {
    const todayGuess = resolveForDayOffset(0);
    if (todayGuess > now.getTime() + 2 * 60 * 1000) {
      return new Date(todayGuess).toISOString();
    }
    // Today's send time already passed (or is < 2 min away) — schedule for tomorrow at that exact local time
    const tomorrowGuess = resolveForDayOffset(1);
    if (tomorrowGuess > now.getTime() + 2 * 60 * 1000) {
      return new Date(tomorrowGuess).toISOString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function buildAutoReminderEmail(params: {
  companyName: string;
  vendorCompany: string;
  stateCode: string;
  expectedForm: string;
  expirationDate?: string;
  daysLeft: number | null;
  liveStatus: EcmCustomerStatus;
  portalUrl: string;
  accentColor?: string;
  footerSignature?: string;
}): { subject: string; text: string; html: string } {
  const accent =
    typeof params.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(params.accentColor.trim())
      ? params.accentColor.trim()
      : "#2C5E3F";
  const isMissing = params.liveStatus === "missing" || !params.expirationDate;
  const isExpired = !isMissing && params.daysLeft !== null && params.daysLeft < 0;
  const isExpiringToday = !isMissing && params.daysLeft === 0;
  const urgency = isMissing
    ? "Action Required"
    : isExpired
      ? "Expired — Action Required"
      : isExpiringToday
        ? "Expiring Today — Action Required"
        : (params.daysLeft ?? 0) <= 7
          ? `Expiring in ${params.daysLeft} day${params.daysLeft === 1 ? "" : "s"}`
          : `Expiring on ${params.expirationDate}`;

  const subject = isMissing
    ? `[${urgency}] Submit your ${params.stateCode} tax exemption certificate for ${params.vendorCompany}`
    : `[${urgency}] Renew your ${params.stateCode} tax exemption certificate for ${params.vendorCompany}`;

  const statusLine = isMissing
    ? `We do not yet have a valid ${params.stateCode} tax exemption certificate (${params.expectedForm}) on file for your account with ${params.vendorCompany}.`
    : `Your ${params.stateCode} tax exemption certificate (${params.expectedForm}) on file with ${params.vendorCompany} is ${
        isExpired
          ? `expired as of ${params.expirationDate}`
          : isExpiringToday
            ? `expiring today (${params.expirationDate})`
            : `scheduled to expire on ${params.expirationDate} (${params.daysLeft} days remaining)`
      }.`;

  const signatureText = params.footerSignature?.trim() || `${params.vendorCompany} Tax Compliance Team`;

  const text = [
    `Hello ${params.companyName} Accounts Payable / Tax Team,`,
    ``,
    statusLine,
    ``,
    `To keep your account tax-exempt without interruption, please upload or complete your certificate using your secure portal link below:`,
    ``,
    params.portalUrl,
    ``,
    `Thank you,`,
    signatureText,
  ].join("\n");

  const signatureHtml = params.footerSignature?.trim()
    ? `<div style="margin-top:16px;padding-top:10px;border-top:1px solid #DFE4D6;font-size:12px;font-weight:700;color:#111A16;">${escapeHtml(params.footerSignature.trim())}</div>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background:#F5F6F0;font-family:Arial,Helvetica,sans-serif;color:#111A16;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FCFCF9;border:1px solid #DFE4D6;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="background:${accent};padding:16px 22px;color:#FFFFFF;">
        <div style="font-size:16px;font-weight:700;">${escapeHtml(params.vendorCompany)}</div>
        <div style="font-size:12px;color:#DCE8DE;margin-top:2px;">Tax Exemption Certificate Compliance</div>
      </td>
    </tr>
    <tr>
      <td style="padding:22px;font-size:14px;line-height:1.6;color:#2D3A31;">
        <p style="margin:0 0 12px;">Hello ${escapeHtml(params.companyName)} Team,</p>
        <p style="margin:0 0 16px;">${escapeHtml(statusLine)}</p>
        <p style="margin:0 0 22px;text-align:center;">
          <a href="${escapeHtml(params.portalUrl)}" style="display:inline-block;background:${accent};color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:8px;">
            Submit Exemption Certificate
          </a>
        </p>
        <p style="margin:0;font-size:12px;color:#556256;">
          Direct link: <a href="${escapeHtml(params.portalUrl)}" style="color:${accent};">${escapeHtml(params.portalUrl)}</a>
        </p>
        ${signatureHtml}
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

async function sendResendEmail(params: {
  apiKey: string;
  from: string;
  to: string;
  cc?: string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  scheduledAt?: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const body: Record<string, unknown> = {
    from: params.from,
    to: [params.to],
    subject: params.subject,
    text: params.text,
    html: params.html,
  };
  if (params.cc && params.cc.length > 0) body.cc = params.cc;
  if (params.replyTo) body.reply_to = params.replyTo;
  if (params.scheduledAt) body.scheduled_at = params.scheduledAt;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return { ok: false, error: data?.message || `HTTP ${res.status}` };
  }
  return { ok: true, id: data?.id };
}

function isComplianceDigestDue(
  branding: Record<string, unknown>,
  now: Date
): { due: boolean; cadence: "weekly" | "monthly" | "off"; recipient: string } {
  const cadence =
    branding.digestCadence === "weekly" || branding.digestCadence === "monthly"
      ? branding.digestCadence
      : "off";
  const recipient =
    typeof branding.digestRecipientEmail === "string"
      ? branding.digestRecipientEmail.trim()
      : "";
  if (cadence === "off" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    return { due: false, cadence, recipient };
  }
  const lastSentMs =
    typeof branding._lastDigestSentAt === "string" ? Date.parse(branding._lastDigestSentAt) : NaN;
  const nowMs = now.getTime();
  if (cadence === "weekly") {
    const due =
      now.getUTCDay() === 1 &&
      (!Number.isFinite(lastSentMs) || nowMs - lastSentMs >= 5 * 86400000);
    return { due, cadence, recipient };
  }
  const due =
    now.getUTCDate() === 1 &&
    (!Number.isFinite(lastSentMs) || nowMs - lastSentMs >= 20 * 86400000);
  return { due, cadence, recipient };
}

function escapeHtmlDigest(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type BillingReminderKey =
  | "trial_3d"
  | "trial_1d"
  | "trial_expired"
  | "dunning_grace_final"
  | "dunning_locked";

function buildBillingLifecycleEmail(params: {
  key: BillingReminderKey;
  companyName: string;
  billingUrl: string;
  daysRemaining?: number;
  graceDaysRemaining?: number;
  formattedEndDate?: string;
}): { subject: string; text: string; html: string } {
  const company = params.companyName || "your workspace";
  const safeCompany = escapeHtml(company);
  const safeUrl = escapeHtml(params.billingUrl);

  let subject = "";
  let heading = "";
  let bodyLines: string[] = [];
  let ctaLabel = "Manage Plan & Billing";

  if (params.key === "trial_3d") {
    const d = Math.max(2, params.daysRemaining || 3);
    subject = `${d} days left in your SaaSTaxCalc free trial`;
    heading = `${d} days left in your 14-day free trial`;
    bodyLines = [
      `Your 14-day free trial for ${company} ends on ${params.formattedEndDate || "soon"}.`,
      "Choose a plan in Settings -> Plan & Billing before your trial ends to keep certificate tracking, buyer upload links, and automated renewal alerts running without interruption.",
    ];
    ctaLabel = "Choose a Plan";
  } else if (params.key === "trial_1d") {
    subject = "Final day of your SaaSTaxCalc free trial";
    heading = "Your 14-day free trial ends tomorrow";
    bodyLines = [
      `Your free trial for ${company} ends on ${params.formattedEndDate || "tomorrow"}.`,
      "Subscribe now to keep your team and automated buyer renewal reminders active. All of your uploaded certificates and audit records stay safely stored either way.",
    ];
    ctaLabel = "Activate Subscription";
  } else if (params.key === "trial_expired") {
    subject = "Your SaaSTaxCalc 14-day free trial has ended";
    heading = "Your 14-day free trial has ended";
    bodyLines = [
      `The 14-day free trial for ${company} has ended and new certificate requests are paused.`,
      "All of your existing certificates, customer records, and audit trail remain safely stored. Subscribe anytime to restore full workspace access immediately.",
    ];
    ctaLabel = "Subscribe & Restore Access";
  } else if (params.key === "dunning_grace_final") {
    const gd = Math.max(1, params.graceDaysRemaining || 1);
    const dayWord = gd === 1 ? "day" : "days";
    subject = `Final reminder: ${gd} ${dayWord} left to update your SaaSTaxCalc payment method`;
    heading = `Only ${gd} ${dayWord} left in your payment grace period`;
    bodyLines = [
      `We still haven't been able to process the renewal payment for ${company}. Your 5-day grace period ends on ${params.formattedEndDate || "soon"}.`,
      "Update your payment method now to keep certificate collection and automated renewal reminders active without interruption.",
    ];
    ctaLabel = "Update Payment Method";
  } else {
    subject = "Workspace access paused: update your SaaSTaxCalc payment method";
    heading = "Your workspace access is paused";
    bodyLines = [
      `Your 5-day payment grace period for ${company} has ended because the renewal charge could not be completed.`,
      "All of your existing certificates and audit records remain safely stored. Update your payment method in Plan & Billing to restore full access immediately.",
    ];
    ctaLabel = "Update Payment Method";
  }

  const text = [
    heading,
    "",
    ...bodyLines,
    "",
    `${ctaLabel}: ${params.billingUrl}`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background:#F5F6F0;font-family:Arial,Helvetica,sans-serif;color:#111A16;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#FCFCF9;border:1px solid #DFE4D6;border-radius:10px;overflow:hidden;">
    <tr>
      <td style="background:#17231D;padding:16px 22px;color:#FFFFFF;">
        <div style="font-size:16px;font-weight:700;">SaaSTaxCalc</div>
        <div style="font-size:12px;color:#C8D8CE;margin-top:2px;">${safeCompany} · Billing &amp; Subscription</div>
      </td>
    </tr>
    <tr>
      <td style="padding:22px;font-size:14px;line-height:1.6;color:#2D3A31;">
        <h2 style="margin:0 0 12px;font-size:17px;color:#111A16;">${escapeHtml(heading)}</h2>
        ${bodyLines.map((line) => `<p style="margin:0 0 12px;">${escapeHtml(line)}</p>`).join("")}
        <p style="margin:18px 0 0;">
          <a href="${safeUrl}" style="display:inline-block;background:#193B25;color:#FFFFFF;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:8px;">${escapeHtml(ctaLabel)}</a>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

async function runRenewalsForOrgs(params: {
  supabaseUrl: string;
  serviceKey: string;
  resendKey: string;
  fromEmail: string;
  appUrl: string;
  orgs: OrgRecord[];
  parentOrgById?: Map<string, OrgRecord>;
  dryRun: boolean;
  immediateManualRun: boolean;
}) {
  const { supabaseUrl, serviceKey, resendKey, fromEmail, appUrl, orgs, parentOrgById, dryRun, immediateManualRun } = params;
  const orgById = new Map<string, OrgRecord>(orgs.map((o) => [o.id, o]));
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
  const now = new Date();
  const nowIso = now.toISOString();
  const billingUrl = appUrl.includes("://app.")
    ? `${appUrl}/settings/billing/`
    : `${appUrl}/exemptions/dashboard/?view=settings&tab=billing`;

  let workspacesScanned = 0;
  let workspacesPaused = 0;
  let customersEvaluated = 0;
  let remindersTriggered = 0;
  let remindersFailed = 0;
  let remindersSkippedCooldown = 0;
  let remindersSkippedOutOfNexus = 0;
  let digestsSent = 0;
  let trialsExpired = 0;
  let billingEmailsSent = 0;
  let billingEmailsFailed = 0;
  const actions: { orgEmail: string; customer: string; state: string; status: string; scheduledAt?: string; error?: string }[] = [];

  for (const org of orgs) {
    workspacesScanned++;
    const branding = (org.branding && typeof org.branding === "object" ? org.branding : {}) as Record<string, unknown>;

    // 1. Strictly enforce active/trialing subscription — CPA/Firm child client workspaces inherit billing from their parent Firm org
    const parentOrgId =
      branding._isChildEntity === true && typeof branding._parentOrgId === "string"
        ? branding._parentOrgId.trim()
        : "";
    const billingOrgForLockCheck =
      (parentOrgId && (parentOrgById?.get(parentOrgId) || orgById.get(parentOrgId))) || org;
    const trialSummary = getServerOrgTrialSummary(billingOrgForLockCheck as unknown as ServerOrgRow);

    // 1b. Scheduled daily billing lifecycle pass (primary workspaces only):
    //     - Persist expired cardless trials (trialing -> expired) so DB state matches live lock state
    //     - Send idempotent trial-ending and dunning-grace owner alerts
    if (!immediateManualRun && branding._isChildEntity !== true) {
      const billing = readOrgBillingState(org as unknown as Record<string, unknown>);
      const sentMap = cloneBrandingMap<string>(branding, "_billingRemindersSent");
      const ownerEmail = getOrgOwnerEmail(org as unknown as ServerOrgRow);
      const isOverdueCardlessTrial =
        billing.subscriptionStatus === "trialing" &&
        !billing.dodoSubscriptionId &&
        trialSummary.state === "expired";

      if (isOverdueCardlessTrial) {
        trialsExpired++;
        if (!dryRun) {
          const expireColumns: Record<string, unknown> = {
            subscription_status: "expired",
            last_billing_event_at: nowIso,
          };
          let expRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(org.id)}&subscription_status=eq.trialing`,
            {
              method: "PATCH",
              headers,
              body: JSON.stringify(expireColumns),
            }
          );
          if (!expRes.ok && expRes.status === 400) {
            expRes = await fetch(
              `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(org.id)}&subscription_status=eq.trialing`,
              {
                method: "PATCH",
                headers,
                body: JSON.stringify(stripTypedBillingColumns(expireColumns)),
              }
            );
          }
          if (expRes.ok) {
            await writeAuditEvent(
              { supabaseUrl, headers },
              {
                orgId: org.id,
                actor: "Billing Lifecycle Cron",
                action: "BILLING_TRIAL_EXPIRED",
                details: `14-day free trial expired on ${trialSummary.formattedEndDate || nowIso.slice(0, 10)}; status transitioned to expired.`,
              }
            );
            await Promise.all([
              invalidateOrgContextByOrgId(org.id),
              invalidateWorkspaceLoadCacheNow(org.id),
            ]).catch(() => {});
          }
        }
        actions.push({
          orgEmail: ownerEmail || String(org.reply_to_email || ""),
          customer: String(org.company_name || org.id),
          state: "BILLING",
          status: dryRun ? "trial_expired_dry_run" : "trial_expired",
        });
      }

      let reminderKey: BillingReminderKey | null = null;
      if (billing.subscriptionStatus === "trialing" && !billing.dodoSubscriptionId) {
        if (trialSummary.state === "expired") {
          reminderKey = "trial_expired";
        } else if (trialSummary.state === "trialing" && trialSummary.daysRemaining <= 1) {
          reminderKey = "trial_1d";
        } else if (trialSummary.state === "trialing" && trialSummary.daysRemaining <= 3) {
          reminderKey = "trial_3d";
        }
      } else if (billing.subscriptionStatus === "on_hold") {
        if (trialSummary.state === "on_hold") {
          reminderKey = "dunning_locked";
        } else if (trialSummary.state === "on_hold_grace" && trialSummary.graceDaysRemaining <= 2) {
          reminderKey = "dunning_grace_final";
        }
      }

      if (reminderKey && !sentMap[reminderKey] && ownerEmail) {
        const emailPayload = buildBillingLifecycleEmail({
          key: reminderKey,
          companyName: String(org.company_name || "your workspace"),
          billingUrl,
          daysRemaining: trialSummary.daysRemaining,
          graceDaysRemaining: trialSummary.graceDaysRemaining,
          formattedEndDate: trialSummary.formattedEndDate,
        });
        if (dryRun) {
          billingEmailsSent++;
          actions.push({
            orgEmail: ownerEmail,
            customer: String(org.company_name || org.id),
            state: "BILLING",
            status: `${reminderKey}_dry_run`,
          });
        } else if (resendKey) {
          const sendRes = await sendResendEmail({
            apiKey: resendKey,
            from: fromEmail,
            to: ownerEmail,
            subject: emailPayload.subject,
            text: emailPayload.text,
            html: emailPayload.html,
          });
          if (sendRes.ok) {
            billingEmailsSent++;
            await atomicPatchOrgBranding({
              supabaseUrl,
              serviceKey,
              orgId: org.id,
              mutate: (cur) => {
                const nextSent = cloneBrandingMap<string>(cur, "_billingRemindersSent");
                nextSent[reminderKey] = nowIso;
                cur._billingRemindersSent = nextSent;
                return cur;
              },
            }).catch(() => {});
            actions.push({
              orgEmail: ownerEmail,
              customer: String(org.company_name || org.id),
              state: "BILLING",
              status: `${reminderKey}_sent`,
            });
          } else {
            billingEmailsFailed++;
            actions.push({
              orgEmail: ownerEmail,
              customer: String(org.company_name || org.id),
              state: "BILLING",
              status: `${reminderKey}_failed`,
              error: sendRes.error,
            });
          }
        }
      }
    }

    if (trialSummary.isLocked) continue;

    const rawFollowUpRules = Array.isArray(branding.followUpRules)
      ? (branding.followUpRules as EcmFollowUpRule[])
      : [];
    const hasDueFollowUpRules = rawFollowUpRules.some(
      (rule) =>
        rule &&
        rule.remainingRuns > 0 &&
        Array.isArray(rule.customerIds) &&
        rule.customerIds.length > 0 &&
        Number.isFinite(Date.parse(rule.nextRunAt)) &&
        Date.parse(rule.nextRunAt) <= now.getTime() + 60_000
    );
    const autoRenewEnabled = branding.autoRemindersEnabled !== false;
    const digestCheck = !immediateManualRun
      ? isComplianceDigestDue(branding, now)
      : { due: false, cadence: "off" as const, recipient: "" };

    // 2. Strictly enforce On / Off toggle for daily auto-renewals (still process due follow-ups or scheduled digests)
    if (!autoRenewEnabled) {
      workspacesPaused++;
      if (!hasDueFollowUpRules && !digestCheck.due) continue;
    }

    // 3. Load this org's customers + certificates + contact routing snapshot
    const [custRes, snapRes] = await Promise.all([
      fetch(
        `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${org.id}&select=*,ecm_certificates(*)`,
        { headers, cache: "no-store" }
      ),
      fetch(
        `${supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_id=eq.${org.id}&select=workspace_json&order=updated_at.desc&limit=1`,
        { headers, cache: "no-store" }
      ).catch(() => null),
    ]);
    if (!custRes.ok) continue;
    const custRows = (await custRes.json().catch(() => [])) as Array<Record<string, unknown>>;
    const snapRows = snapRes && snapRes.ok ? await snapRes.json().catch(() => []) : [];
    const contactsByToken: Record<string, EcmCustomerContact[]> =
      Array.isArray(snapRows) &&
      snapRows[0]?.workspace_json?.customerContactsByToken &&
      typeof snapRows[0].workspace_json.customerContactsByToken === "object"
        ? (snapRows[0].workspace_json.customerContactsByToken as Record<string, EcmCustomerContact[]>)
        : {};

    const nexusStates = Array.isArray(branding._nexusStates) ? (branding._nexusStates as string[]) : undefined;
    const reminderDays =
      Array.isArray(org.reminder_days) && org.reminder_days.length > 0 ? org.reminder_days : [60, 30, 7];
    const maxReminderWindow = Math.max(...reminderDays, 7);
    const scheduledAt = immediateManualRun ? undefined : computeScheduledAtForOrg(branding, now);
    const orgEmail = getOrgComplianceReplyTo(org as unknown as ServerOrgRow, "compliance@saastaxcalc.com");
    const vendorName = String(org.company_name || "Tax Compliance");
    const effectivePlanTier = billingOrgForLockCheck.plan_tier || org.plan_tier;
    const allowCustomBranding = effectivePlanTier === "growth" || effectivePlanTier === "firm";
    const allowCustomDomain = effectivePlanTier === "firm";
    const orgCustomFrom =
      allowCustomDomain &&
      branding._customDomainStatus === "verified" &&
      typeof branding._customFromEmail === "string" &&
      branding._customFromEmail.includes("@")
        ? `${vendorName} <${branding._customFromEmail.trim().toLowerCase()}>`
        : fromEmail;

    const customerById = new Map<string, EcmCustomer>();
    const sentCustomerIdsThisRun = new Set<string>();

    for (const r of custRows) {
      customersEvaluated++;
      const certList = [...((r.ecm_certificates as Array<Record<string, unknown>>) || [])].sort(
        (a, b) => new Date(String(b.uploaded_at || 0)).getTime() - new Date(String(a.uploaded_at || 0)).getTime()
      );
      const mappedCerts: EcmCertificate[] = certList.map((certRow) => ({
        id: String(certRow.id),
        customerId: String(r.id),
        fileName: String(certRow.file_name || ""),
        mimeType: String(certRow.mime_type || "application/pdf"),
        fileSizeBytes: Number(certRow.file_size_bytes || 0),
        formNumber: String(certRow.form_number || ""),
        buyerLegalName: String(certRow.buyer_legal_name || r.company_name),
        stateCode: String(certRow.state_code || r.state_code),
        taxId: String(certRow.tax_id || ""),
        hasSignature: Boolean(certRow.has_signature),
        signedDate: String(certRow.signed_date || ""),
        expirationDate: certRow.expiration_date ? String(certRow.expiration_date) : "",
        validationScore: Number(certRow.validation_score || 80),
        validationIssues: Array.isArray(certRow.validation_issues)
          ? (certRow.validation_issues as EcmCertificate["validationIssues"])
          : [],
        reviewStatus: (certRow.review_status || "pending_review") as "pending_review" | "approved" | "rejected",
        uploadedAt: String(certRow.uploaded_at || ""),
      }));
      const uploadToken = String(r.upload_token || "");
      const assocUsers = Array.isArray(contactsByToken[uploadToken])
        ? contactsByToken[uploadToken]
        : undefined;
      const customer: EcmCustomer = {
        id: String(r.id),
        companyName: String(r.company_name || ""),
        contactName: String(r.contact_name || ""),
        contactEmail: String(r.contact_email || ""),
        ccEmails: Array.isArray(r.cc_emails) ? (r.cc_emails as string[]) : undefined,
        ...(assocUsers && assocUsers.length > 0 ? { associatedUsers: assocUsers } : {}),
        stateCode: String(r.state_code || "CA"),
        additionalStates: Array.isArray(r.additional_states) ? (r.additional_states as string[]) : undefined,
        exemptionType: (r.exemption_type || "resale") as EcmExemptionType,
        expectedForm: String(r.expected_form || "Tax Exemption Certificate"),
        uploadToken,
        status: (r.status || "missing") as EcmCustomerStatus,
        lastRemindedAt: r.last_reminded_at ? String(r.last_reminded_at) : undefined,
        createdAt: String(r.created_at || ""),
        updatedAt: String(r.updated_at || ""),
        certificate: mappedCerts[0] || undefined,
        certificates: mappedCerts.length > 0 ? mappedCerts : undefined,
      };

      customerById.set(customer.id, customer);
      if (!autoRenewEnabled || (!immediateManualRun && !scheduledAt)) continue;
      if (!customer.contactEmail) continue;

      const nexusEval = evaluateCustomerNexus(customer, nexusStates);
      if (nexusEval.status !== "in_nexus") {
        remindersSkippedOutOfNexus++;
        continue;
      }

      const liveStatus = computeLiveCustomerStatus(customer);
      if (liveStatus === "valid" || liveStatus === "pending_review") continue;

      const urgentCert = getMostUrgentActiveCertificate(customer)?.cert;
      const targetStateCode = urgentCert?.stateCode || customer.stateCode;
      const targetForm = urgentCert?.formNumber || customer.expectedForm;
      const expDate = urgentCert?.expirationDate || undefined;
      const daysLeft = expDate ? daysUntilDate(expDate) : null;

      // For expiring certificates, respect the org's selected reminder_days window
      if (liveStatus === "expiring_soon" && daysLeft !== null && daysLeft > maxReminderWindow) {
        continue;
      }

      // Enforce 7-day anti-spam cooldown (with 2-hour cron jitter tolerance)
      if (customer.lastRemindedAt) {
        const lastMs = Date.parse(customer.lastRemindedAt);
        if (Number.isFinite(lastMs) && now.getTime() - lastMs < COOLDOWN_MS - CRON_JITTER_MS) {
          remindersSkippedCooldown++;
          continue;
        }
      }

      const resolvedRecipients = resolveCustomerReminderRecipients(customer, targetStateCode);
      const emailType = pickReminderType(daysLeft, liveStatus);
      const portalUrl = `${appUrl}/upload/?token=${encodeURIComponent(customer.uploadToken)}`;
      const emailContent = buildAutoReminderEmail({
        companyName: customer.companyName,
        vendorCompany: vendorName,
        stateCode: targetStateCode,
        expectedForm: targetForm,
        expirationDate: expDate,
        daysLeft,
        liveStatus,
        portalUrl,
        accentColor:
          allowCustomBranding && typeof branding.accentColor === "string"
            ? branding.accentColor
            : undefined,
        footerSignature:
          allowCustomBranding && typeof branding.emailFooterSignature === "string"
            ? branding.emailFooterSignature
            : undefined,
      });

      let deliveryStatus: "sent" | "scheduled" | "failed" = scheduledAt ? "scheduled" : "sent";
      let messageId: string | undefined;
      let sendError: string | undefined;

      if (!dryRun && resendKey) {
        const sendRes = await sendResendEmail({
          apiKey: resendKey,
          from: orgCustomFrom,
          to: resolvedRecipients.to || customer.contactEmail,
          cc: resolvedRecipients.cc,
          replyTo: orgEmail,
          subject: emailContent.subject,
          text: emailContent.text,
          html: emailContent.html,
          scheduledAt,
        });
        deliveryStatus = sendRes.ok ? (scheduledAt ? "scheduled" : "sent") : "failed";
        messageId = sendRes.id;
        sendError = sendRes.error;
      }

      if (deliveryStatus === "failed") {
        remindersFailed++;
      } else {
        remindersTriggered++;
      }
      actions.push({
        orgEmail,
        customer: customer.companyName,
        state: customer.stateCode,
        status: dryRun ? "dry_run" : deliveryStatus,
        ...(scheduledAt ? { scheduledAt } : {}),
        ...(sendError ? { error: sendError } : {}),
      });

      if (!dryRun) {
        const writes: Promise<unknown>[] = [
          fetch(`${supabaseUrl}/rest/v1/ecm_email_logs`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              org_id: org.id,
              customer_id: customer.id,
              recipient_email: (resolvedRecipients.to || customer.contactEmail).toLowerCase(),
              cc_emails: resolvedRecipients.cc,
              recipient_company: customer.companyName,
              email_type: emailType,
              subject: emailContent.subject,
              body_preview:
                deliveryStatus === "failed" && sendError
                  ? `[Send failed: ${sendError}] ${emailContent.text}`.slice(0, 4000)
                  : emailContent.text.slice(0, 4000),
              provider_message_id: messageId || null,
              delivery_status: deliveryStatus,
              sent_at: deliveryStatus === "failed" ? nowIso : scheduledAt || nowIso,
            }),
          }),
          writeAuditEvent(
            { supabaseUrl, headers },
            {
              orgId: org.id,
              customerId: customer.id,
              actor: "Automated Renewal Engine",
              action:
                deliveryStatus === "failed"
                  ? "AUTO_RENEWAL_REMINDER_FAILED"
                  : scheduledAt
                    ? "AUTO_RENEWAL_REMINDER_SCHEDULED"
                    : "AUTO_RENEWAL_REMINDER_SENT",
              details:
                deliveryStatus === "failed"
                  ? `Automatic reminder to ${customer.contactEmail} for ${customer.companyName} (${customer.stateCode}) failed: ${sendError || "Unknown error"}.`
                  : scheduledAt
                    ? `Automatic reminder scheduled for ${scheduledAt} to ${customer.contactEmail} for ${customer.companyName} (${customer.stateCode}).`
                    : `Automatic reminder sent to ${customer.contactEmail} for ${customer.companyName} (${customer.stateCode}).`,
            }
          ),
        ];
        if (deliveryStatus === "sent" || deliveryStatus === "scheduled") {
          sentCustomerIdsThisRun.add(customer.id);
          writes.push(
            fetch(`${supabaseUrl}/rest/v1/ecm_customers?id=eq.${customer.id}`, {
              method: "PATCH",
              headers,
              body: JSON.stringify({ last_reminded_at: nowIso, updated_at: nowIso }),
            })
          );
        }
        await Promise.all(writes);
        await invalidateWorkspaceLoadCacheNow(org.id).catch(() => {});
      }
    }

    // 4. Process due campaign follow-up & weekly/monthly repeat rules
    if (hasDueFollowUpRules) {
      let rulesChanged = false;
      const updatedRules: EcmFollowUpRule[] = [];

      for (const rule of rawFollowUpRules) {
        const dueMs = Date.parse(rule.nextRunAt);
        const isDue = rule.remainingRuns > 0 && Number.isFinite(dueMs) && dueMs <= now.getTime() + 60_000;
        if (!isDue) {
          if (rule.remainingRuns > 0 && rule.customerIds.length > 0) updatedRules.push(rule);
          continue;
        }

        rulesChanged = true;
        const remainingCustomerIds: string[] = [];
        const ruleDelayDays = Math.max(1, Number(rule.delayDays) || (rule.mode === "monthly" ? 30 : 7));
        const ruleCooldownMs = Math.max(
          12 * 60 * 60 * 1000,
          Math.min(COOLDOWN_MS, ruleDelayDays * 24 * 60 * 60 * 1000) - CRON_JITTER_MS
        );
        const followUpScheduledAt = immediateManualRun
          ? undefined
          : computeScheduledAtForOrg(
              {
                ...branding,
                ...(rule.timeZone ? { autoReminderTimeZone: rule.timeZone } : {}),
              },
              now
            );
        let ruleTriggeredCount = 0;
        let ruleSkippedCooldownCount = 0;

        for (const cid of rule.customerIds) {
          const customer = customerById.get(cid);
          if (!customer || !customer.contactEmail) continue;

          const nexusEval = evaluateCustomerNexus(customer, nexusStates);
          if (nexusEval.status !== "in_nexus") {
            remindersSkippedOutOfNexus++;
            continue;
          }

          const liveStatus = computeLiveCustomerStatus(customer);
          if (rule.autoStopOnUpload !== false && (liveStatus === "valid" || liveStatus === "pending_review")) {
            // Auto-stop: buyer already uploaded or certificate is valid
            continue;
          }

          remainingCustomerIds.push(cid);
          if (sentCustomerIdsThisRun.has(cid)) continue;

          if (rule.skipRecentlyEmailed !== false && customer.lastRemindedAt) {
            const lastMs = Date.parse(customer.lastRemindedAt);
            if (Number.isFinite(lastMs) && now.getTime() - lastMs < ruleCooldownMs) {
              remindersSkippedCooldown++;
              ruleSkippedCooldownCount++;
              continue;
            }
          }

          const urgentCert = getMostUrgentActiveCertificate(customer)?.cert;
          const targetStateCode = urgentCert?.stateCode || customer.stateCode;
          const targetForm = urgentCert?.formNumber || customer.expectedForm;
          const expDate = urgentCert?.expirationDate || undefined;
          const daysLeft = expDate ? daysUntilDate(expDate) : null;
          const resolvedRecipients = resolveCustomerReminderRecipients(customer, targetStateCode);
          const emailType = pickReminderType(daysLeft, liveStatus);
          const portalUrl = `${appUrl}/upload/?token=${encodeURIComponent(customer.uploadToken)}`;
          const emailContent = buildAutoReminderEmail({
            companyName: customer.companyName,
            vendorCompany: vendorName,
            stateCode: targetStateCode,
            expectedForm: targetForm,
            expirationDate: expDate,
            daysLeft,
            liveStatus,
            portalUrl,
            accentColor:
              allowCustomBranding && typeof branding.accentColor === "string"
                ? branding.accentColor
                : undefined,
            footerSignature:
              allowCustomBranding && typeof branding.emailFooterSignature === "string"
                ? branding.emailFooterSignature
                : undefined,
          });

          let deliveryStatus: "sent" | "scheduled" | "failed" = followUpScheduledAt ? "scheduled" : "sent";
          let messageId: string | undefined;
          let sendError: string | undefined;

          if (!dryRun && resendKey) {
            const sendRes = await sendResendEmail({
              apiKey: resendKey,
              from: orgCustomFrom,
              to: resolvedRecipients.to || customer.contactEmail,
              cc: resolvedRecipients.cc,
              replyTo: orgEmail,
              subject: emailContent.subject,
              text: emailContent.text,
              html: emailContent.html,
              scheduledAt: followUpScheduledAt,
            });
            deliveryStatus = sendRes.ok ? (followUpScheduledAt ? "scheduled" : "sent") : "failed";
            messageId = sendRes.id;
            sendError = sendRes.error;
          }

          if (deliveryStatus === "failed") {
            remindersFailed++;
          } else {
            remindersTriggered++;
            ruleTriggeredCount++;
            sentCustomerIdsThisRun.add(customer.id);
          }
          actions.push({
            orgEmail,
            customer: customer.companyName,
            state: customer.stateCode,
            status: dryRun ? "dry_run_followup" : deliveryStatus,
            ...(followUpScheduledAt ? { scheduledAt: followUpScheduledAt } : {}),
            ...(sendError ? { error: sendError } : {}),
          });

          if (!dryRun) {
            const ruleKindLabel =
              rule.mode === "weekly"
                ? "Weekly repeat"
                : rule.mode === "monthly"
                  ? "Monthly repeat"
                  : `${rule.delayDays}-day follow-up`;
            const writes: Promise<unknown>[] = [
              fetch(`${supabaseUrl}/rest/v1/ecm_email_logs`, {
                method: "POST",
                headers,
                body: JSON.stringify({
                  org_id: org.id,
                  customer_id: customer.id,
                  recipient_email: (resolvedRecipients.to || customer.contactEmail).toLowerCase(),
                  cc_emails: resolvedRecipients.cc,
                  recipient_company: customer.companyName,
                  email_type: emailType,
                  subject: emailContent.subject,
                  body_preview:
                    deliveryStatus === "failed" && sendError
                      ? `[Send failed: ${sendError}] ${emailContent.text}`.slice(0, 4000)
                      : emailContent.text.slice(0, 4000),
                  provider_message_id: messageId || null,
                  delivery_status: deliveryStatus,
                  sent_at: deliveryStatus === "failed" ? nowIso : followUpScheduledAt || nowIso,
                }),
              }),
              writeAuditEvent(
                { supabaseUrl, headers },
                {
                  orgId: org.id,
                  customerId: customer.id,
                  actor: "Automated Follow-Up Engine",
                  action:
                    deliveryStatus === "failed"
                      ? "CAMPAIGN_FOLLOWUP_FAILED"
                      : followUpScheduledAt
                        ? "CAMPAIGN_FOLLOWUP_SCHEDULED"
                        : "CAMPAIGN_FOLLOWUP_SENT",
                  details:
                    deliveryStatus === "failed"
                      ? `${ruleKindLabel} reminder to ${customer.contactEmail} for ${customer.companyName} (${customer.stateCode}) failed: ${sendError || "Unknown error"}.`
                      : followUpScheduledAt
                        ? `${ruleKindLabel} reminder scheduled for ${followUpScheduledAt} to ${customer.contactEmail} for ${customer.companyName} (${customer.stateCode}).`
                        : `${ruleKindLabel} reminder sent to ${customer.contactEmail} for ${customer.companyName} (${customer.stateCode}).`,
                }
              ),
            ];
            if (deliveryStatus === "sent" || deliveryStatus === "scheduled") {
              writes.push(
                fetch(`${supabaseUrl}/rest/v1/ecm_customers?id=eq.${customer.id}`, {
                  method: "PATCH",
                  headers,
                  body: JSON.stringify({ last_reminded_at: nowIso, updated_at: nowIso }),
                })
              );
            }
            await Promise.all(writes);
          }
        }

        if (ruleTriggeredCount === 0 && ruleSkippedCooldownCount > 0 && remainingCustomerIds.length > 0) {
          // All remaining customers were still inside cooldown — do not burn remainingRuns; retry tomorrow.
          updatedRules.push({
            ...rule,
            customerIds: remainingCustomerIds,
            nextRunAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
          });
        } else {
          const nextRemaining = Math.max(0, rule.remainingRuns - 1);
          if (nextRemaining > 0 && remainingCustomerIds.length > 0) {
            const anchorMs =
              followUpScheduledAt && Number.isFinite(Date.parse(followUpScheduledAt))
                ? Date.parse(followUpScheduledAt)
                : now.getTime();
            updatedRules.push({
              ...rule,
              customerIds: remainingCustomerIds,
              remainingRuns: nextRemaining,
              nextRunAt: new Date(anchorMs + ruleDelayDays * 24 * 60 * 60 * 1000).toISOString(),
            });
          }
        }
      }

      if (!dryRun && rulesChanged) {
        await atomicPatchOrgBranding({
          supabaseUrl,
          serviceKey,
          orgId: org.id,
          mutate: (cur) => ({ ...cur, followUpRules: updatedRules }),
        }).catch(() => {});
        await invalidateWorkspaceLoadCacheNow(org.id).catch(() => {});
      }
    }

    if (digestCheck.due) {
      let dTotal = 0;
      let dValid = 0;
      let dExpiring = 0;
      let dExpired = 0;
      let dPending = 0;
      let dMissing = 0;
      let dInNexusTotal = 0;
      let dInNexusValid = 0;
      for (const c of customerById.values()) {
        dTotal++;
        const st = computeLiveCustomerStatus(c);
        const nx = evaluateCustomerNexus(c, nexusStates);
        if (nx.status === "in_nexus") {
          dInNexusTotal++;
          if (st === "valid") dInNexusValid++;
        }
        if (st === "valid") dValid++;
        else if (st === "expiring_soon") dExpiring++;
        else if (st === "expired") dExpired++;
        else if (st === "pending_review") dPending++;
        else dMissing++;
      }
      const readinessPct =
        dInNexusTotal > 0
          ? Math.round((dInNexusValid / dInNexusTotal) * 100)
          : dTotal > 0
            ? Math.round((dValid / dTotal) * 100)
            : 0;
      const cadenceLabel = digestCheck.cadence === "weekly" ? "Weekly" : "Monthly";
      const safeVendor = escapeHtmlDigest(vendorName);
      const reportsUrl = `${appUrl}/reports/`;
      const subject = `[${vendorName}] ${cadenceLabel} Compliance Digest — ${readinessPct}% Audit Ready`;
      const text = [
        `${vendorName} — ${cadenceLabel} Exemption Certificate Digest`,
        `Audit Readiness: ${readinessPct}% (${dTotal} total accounts)`,
        `Valid: ${dValid}`,
        `Expiring Soon: ${dExpiring}`,
        `Past Due / Expired: ${dExpired}`,
        `Pending Review: ${dPending}`,
        `Missing / Needs Fix: ${dMissing}`,
        `Open Reports & Analytics: ${reportsUrl}`,
      ].join("\n");
      const html = [
        `<div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8f9f5;border:1px solid #d8dbd0;border-radius:12px;color:#1b281c;">`,
        `<h2 style="margin:0 0 8px;color:#193b25;font-size:18px;">${safeVendor} — ${cadenceLabel} Compliance Digest</h2>`,
        `<p style="margin:0 0 16px;color:#465347;font-size:14px;">Audit Readiness: <strong>${readinessPct}%</strong> across <strong>${dTotal}</strong> customer accounts.</p>`,
        `<table style="width:100%;border-collapse:collapse;background:#ffffff;border:1px solid #e4e6dc;border-radius:8px;font-size:13px;">`,
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #eef0e8;">Valid</td><td style="padding:8px 12px;border-bottom:1px solid #eef0e8;text-align:right;font-weight:700;color:#2c5e3f;">${dValid}</td></tr>`,
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #eef0e8;">Expiring Soon</td><td style="padding:8px 12px;border-bottom:1px solid #eef0e8;text-align:right;font-weight:700;color:#b4690e;">${dExpiring}</td></tr>`,
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #eef0e8;">Past Due / Expired</td><td style="padding:8px 12px;border-bottom:1px solid #eef0e8;text-align:right;font-weight:700;color:#b43d23;">${dExpired}</td></tr>`,
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #eef0e8;">Pending Review</td><td style="padding:8px 12px;border-bottom:1px solid #eef0e8;text-align:right;font-weight:700;">${dPending}</td></tr>`,
        `<tr><td style="padding:8px 12px;">Missing / Needs Fix</td><td style="padding:8px 12px;text-align:right;font-weight:700;color:#b43d23;">${dMissing}</td></tr>`,
        `</table>`,
        `<p style="margin:18px 0 0;"><a href="${reportsUrl}" style="display:inline-block;padding:10px 16px;background:#193b25;color:#ffffff;text-decoration:none;border-radius:8px;font-size:13px;font-weight:600;">Open Reports &amp; Analytics</a></p>`,
        `</div>`,
      ].join("");

      if (dryRun) {
        digestsSent++;
        actions.push({ orgEmail, customer: digestCheck.recipient, state: "ALL", status: "digest_dry_run" });
      } else if (!resendKey) {
        actions.push({
          orgEmail,
          customer: digestCheck.recipient,
          state: "ALL",
          status: "digest_failed",
          error: "Email service not configured",
        });
      } else {
        const sent = await sendResendEmail({
          apiKey: resendKey,
          from: orgCustomFrom,
          to: digestCheck.recipient,
          replyTo: orgEmail,
          subject,
          text,
          html,
        });
        if (sent.ok) {
          digestsSent++;
          actions.push({ orgEmail, customer: digestCheck.recipient, state: "ALL", status: "digest_sent" });
          await atomicPatchOrgBranding({
            supabaseUrl,
            serviceKey,
            orgId: org.id,
            mutate: (cur) => ({ ...cur, _lastDigestSentAt: nowIso }),
          }).catch(() => {});
          await writeAuditEvent(
            { supabaseUrl, headers },
            {
              orgId: org.id,
              actor: "System Cron",
              action: "COMPLIANCE_DIGEST_SENT",
              details: `Sent ${digestCheck.cadence} compliance digest to ${digestCheck.recipient} (${readinessPct}% audit ready).`,
              outcome: "success",
              metadata: {
                cadence: digestCheck.cadence,
                recipient: digestCheck.recipient,
                readinessPct,
                totalAccounts: dTotal,
              },
            }
          ).catch(() => {});
          await invalidateWorkspaceLoadCacheNow(org.id).catch(() => {});
        } else {
          actions.push({
            orgEmail,
            customer: digestCheck.recipient,
            state: "ALL",
            status: "digest_failed",
            error: sent.error,
          });
        }
      }
    }
  }

  return {
    ok: true,
    dryRun,
    paused: orgs.length > 0 && workspacesPaused === orgs.length,
    workspacesScanned,
    workspacesPaused,
    customersEvaluated,
    sent: remindersTriggered,
    failed: remindersFailed,
    skippedCooldown: remindersSkippedCooldown,
    skippedOutOfNexus: remindersSkippedOutOfNexus,
    digestsSent,
    billingLifecycle: {
      trialsExpired,
      billingEmailsSent,
      billingEmailsFailed,
    },
    actions,
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dryRun") === "1";
  const reconcileOnly = url.searchParams.get("reconcileOnly") === "1";

  const cronSecret = (process.env.CRON_SECRET || "").trim();
  if (!cronSecret) {
    return NextResponse.json({ ok: false, error: "Cron authorization secret is not configured." }, { status: 500 });
  }
  if (!isValidCronRequest(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail =
    (process.env.RESEND_FROM_EMAIL || "").trim() || "SaaSTaxCalc Compliance <compliance@saastaxcalc.com>";
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://app.saastaxcalc.com").trim().replace(/\/$/, "");

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ ok: false, error: "Supabase credentials not configured" }, { status: 500 });
  }
  if (!resendKey && !dryRun && !reconcileOnly) {
    return NextResponse.json({ ok: false, error: "Reminder email service is not configured." }, { status: 503 });
  }

  const orgRes = await fetch(
    `${supabaseUrl}/rest/v1/ecm_organizations?select=*`,
    {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
    }
  );
  if (!orgRes.ok) {
    return NextResponse.json({ ok: false, error: `Failed to load organizations: HTTP ${orgRes.status}` }, { status: 502 });
  }
  let orgs = (await orgRes.json().catch(() => [])) as OrgRecord[];

  const billingReconciliation = await reconcileDodoSubscriptions({
    supabaseUrl,
    serviceKey,
    orgs,
    dryRun,
  });

  if (reconcileOnly) {
    return NextResponse.json({
      ok: true,
      dryRun,
      reconcileOnly: true,
      billingReconciliation,
    });
  }

  if (billingReconciliation.updated > 0 && !dryRun) {
    const refreshedRes = await fetch(
      `${supabaseUrl}/rest/v1/ecm_organizations?select=*`,
      {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
      }
    ).catch(() => null);
    if (refreshedRes?.ok) {
      orgs = (await refreshedRes.json().catch(() => orgs)) as OrgRecord[];
    }
  }

  const result = await runRenewalsForOrgs({
    supabaseUrl,
    serviceKey,
    resendKey,
    fromEmail,
    appUrl,
    orgs,
    dryRun,
    immediateManualRun: false,
  });

  return NextResponse.json({
    ...result,
    billingReconciliation,
  });
}

/**
 * Authenticated POST for the logged-in user to run an immediate auto-reminder check
 * for their own organization (respects On/Off toggle, reminder_days, and 7-day cooldown).
 */
export async function POST(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session?.email) {
    return NextResponse.json({ ok: false, error: "Please log in again." }, { status: 401 });
  }

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  const fromEmail =
    (process.env.RESEND_FROM_EMAIL || "").trim() || "SaaSTaxCalc Compliance <compliance@saastaxcalc.com>";
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://app.saastaxcalc.com").trim().replace(/\/$/, "");

  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json({ ok: false, error: "Supabase credentials not configured" }, { status: 500 });
  }
  if (!resendKey) {
    return NextResponse.json({ ok: false, error: "Reminder email service is not configured." }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    org_id?: string;
    schedule_for_today?: boolean;
    schedule_override?: {
      hour?: string;
      minute?: string;
      meridiem?: "AM" | "PM";
      timeZone?: string;
    };
  };

  const memberCtx = await resolveRequestedOrgContext(session.email, body?.org_id, { sessionIat: session.iat });
  if (!memberCtx) {
    return NextResponse.json({ ok: false, error: "Organization not found." }, { status: 404 });
  }
  if (!memberCtx.perms.canSendEmails) {
    return NextResponse.json(
      { ok: false, error: `Your role (${memberCtx.perms.label}) cannot trigger renewal reminder emails.` },
      { status: 403 }
    );
  }

  const orgRes = await fetch(
    `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(memberCtx.org.id)}&select=*&limit=1`,
    {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
      cache: "no-store",
    }
  );
  const orgs = orgRes.ok ? ((await orgRes.json().catch(() => [])) as OrgRecord[]) : [];
  if (orgs.length === 0) {
    return NextResponse.json({ ok: false, error: "Organization not found." }, { status: 404 });
  }
  const scheduleForToday = Boolean(body?.schedule_for_today);

  if (scheduleForToday && body?.schedule_override && orgs[0]) {
    const existingBranding = (orgs[0].branding || {}) as Record<string, unknown>;
    orgs[0] = {
      ...orgs[0],
      branding: {
        ...existingBranding,
        ...(body.schedule_override.hour ? { autoReminderHour: body.schedule_override.hour } : {}),
        ...(body.schedule_override.minute ? { autoReminderMinute: body.schedule_override.minute } : {}),
        ...(body.schedule_override.meridiem ? { autoReminderMeridiem: body.schedule_override.meridiem } : {}),
        ...(body.schedule_override.timeZone ? { autoReminderTimeZone: body.schedule_override.timeZone } : {}),
      },
    };
  }

  const parentOrgById = new Map<string, OrgRecord>();
  const firstBranding = (orgs[0]?.branding && typeof orgs[0].branding === "object" ? orgs[0].branding : {}) as Record<string, unknown>;
  const firstParentId =
    firstBranding._isChildEntity === true && typeof firstBranding._parentOrgId === "string"
      ? firstBranding._parentOrgId.trim()
      : "";
  if (firstParentId) {
    const parentRes = await fetch(
      `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(firstParentId)}&select=*&limit=1`,
      {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        cache: "no-store",
      }
    ).catch(() => null);
    if (parentRes?.ok) {
      const parentRows = (await parentRes.json().catch(() => [])) as OrgRecord[];
      if (parentRows[0]) parentOrgById.set(parentRows[0].id, parentRows[0]);
    }
  }

  const result = await runRenewalsForOrgs({
    supabaseUrl,
    serviceKey,
    resendKey,
    fromEmail,
    appUrl,
    orgs,
    parentOrgById,
    dryRun: false,
    immediateManualRun: !scheduleForToday,
  });

  return NextResponse.json(result);
}
