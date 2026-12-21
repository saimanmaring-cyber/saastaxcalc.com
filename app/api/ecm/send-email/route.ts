import { NextResponse } from "next/server";
import { resolveFrom } from "@/lib/shared/resendFrom";
const isGenericDisplayName = (s: string) => /^(admin|user|team|support|info|hello|contact)$/i.test(s.trim());
import { randomInt } from "crypto";
import { tokenMemoryCache } from "../portal-lookup/route";
import {
  checkRateLimitDistributed,
  getClientIp,
  getSessionFromRequest,
  isValidCronRequest,
} from "@/lib/ecm/ecmServerAuth";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { discardSignupCode, storeSignupCode } from "@/lib/ecm/ecmSignupCode";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import {
  getOrgComplianceReplyTo,
  getSupabaseServiceConfig,
  isTrustedPortalUrl,
  requireUnlockedOrg,
  resolveRequestedOrgContext,
  verifySavedCustomerRecipient,
} from "@/lib/ecm/ecmServerOrg";

interface SendEmailPayload {
  org_id?: string;
  sender_company?: string;
  sender_display_name?: string;
  sender_display_format?: "via_platform" | "direct";
  customer_id?: string;
  token?: string;
  state_code?: string;
  expected_form?: string;
  exemption_type?: string;
  recipient_email: string;
  recipient_name?: string;
  cc_emails?: string[];
  recipient_company?: string;
  user_name?: string;
  verification_code?: string;
  email_type:
    | "signup_verification"
    | "initial_request"
    | "reminder_60d"
    | "reminder_30d"
    | "reminder_7d"
    | "fix_requested"
    | "approved_confirmation";
  company_name?: string;
  marketing_opt_in?: boolean;
  subject?: string;
  body_text?: string;
  body_html?: string;
  reply_to?: string;
  scheduled_at?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildSignupOtpEmail(params: {
  code: string;
  userName?: string;
  companyName?: string;
}): { subject: string; text: string; html: string } {
  const rawName = params.userName?.trim() || "";
  // Never greet someone as "Hi auth," — a misconfigured env var or a DNS label must not leak in.
  const greetingName = rawName && !isGenericDisplayName(rawName) ? rawName : "there";
  const orgSuffix = params.companyName?.trim() ? ` for ${params.companyName.trim()}` : "";
  const formattedCode = params.code.replace(/^(\d{3})(\d{3})$/, "$1 $2");
  const subject = `${params.code} is your SaaSTaxCalc verification code`;
  const text = [
    `Hi ${greetingName},`,
    ``,
    `Enter this 6-digit verification code to confirm your email address and activate your SaaSTaxCalc Exemption Certificate Manager workspace${orgSuffix}:`,
    ``,
    `${formattedCode}`,
    ``,
    `This code expires in 10 minutes. If you did not request a SaaSTaxCalc account, you can safely ignore this email.`,
    ``,
    `This is an automated verification code. Replies to this address are not monitored. For support, please visit: https://saastaxcalc.com/contact/`,
    ``,
    `SaaSTaxCalc.com Account Security`,
    `https://saastaxcalc.com`,
  ].join("\n");

  const digits = params.code.replace(/\D/g, "").padEnd(6, "0").slice(0, 6).split("");
  const digitBoxesHtml = digits
    .map((d, idx) => {
      const gap = idx === 2 ? "14px" : idx === 5 ? "0" : "7px";
      return `<td style="padding-right:${gap};"><div style="width:40px;height:48px;line-height:48px;background:#ffffff;border:1px solid #dfe3d6;border-radius:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:22px;font-weight:800;color:#111a16;text-align:center;box-shadow:0 2px 6px rgba(17,26,22,0.06);">${escapeHtml(d)}</div></td>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:32px 12px;background:#f4f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111a16;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#fcfcf9;border:1px solid #e1e4d9;border-radius:14px;overflow:hidden;box-shadow:0 12px 32px rgba(17,26,22,0.08);">
    <tr>
      <td style="background:#131d18;padding:18px 26px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#fafbf7;">SaaSTaxCalc</td>
            <td align="right">
              <span style="display:inline-block;padding:5px 12px;border-radius:999px;border:1px solid rgba(255,255,255,0.24);color:#cbd5cb;font-size:10.5px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">ACCOUNT VERIFICATION</span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="height:3px;background:#d96b52;font-size:0;line-height:0;">&nbsp;</td>
    </tr>
    <tr>
      <td style="padding:26px 28px 22px;font-size:14.5px;line-height:1.58;color:#111a16;">
        <p style="margin:0 0 12px;font-size:16px;font-weight:700;color:#111a16;">Hi ${escapeHtml(greetingName)},</p>
        <p style="margin:0 0 20px;color:#2a362d;">Enter the 6-digit verification code below to confirm your email address and activate your Exemption Certificate Manager workspace${escapeHtml(orgSuffix)}:</p>
        <div style="margin:0 0 20px;padding:20px 16px;background:#f2f4ec;border:1px solid #dfe3d6;border-radius:12px;text-align:center;">
          <div style="margin:0 0 14px;">
            <span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:#d96b52;vertical-align:middle;margin-right:7px;"></span>
            <span style="font-size:11px;font-weight:700;letter-spacing:0.1em;color:#465347;vertical-align:middle;text-transform:uppercase;">VERIFICATION CODE</span>
          </div>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 auto;">
            <tr>${digitBoxesHtml}</tr>
          </table>
          <div style="margin:14px 0 0;font-size:12px;color:#556256;">&#9201; Expires in 10 minutes</div>
        </div>
        <p style="margin:0 0 18px;font-size:13.5px;color:#2a362d;">If you did not request a SaaSTaxCalc account, you can safely ignore this message.</p>
        <div style="border-top:1px solid #e6e9de;margin:0 0 16px;"></div>
        <p style="margin:0;font-size:12.5px;line-height:1.55;color:#556256;">This is an automated security verification &mdash; replies to this address are not monitored.<br/>Need help? Visit <a href="https://saastaxcalc.com/contact" style="color:#d96b52;text-decoration:none;font-weight:600;">saastaxcalc.com/contact</a>.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:13px 28px;background:#eef0e6;border-top:1px solid #e1e4d9;font-size:12px;color:#556256;">
        Sent by SaaSTaxCalc Account Security &middot; <a href="https://saastaxcalc.com" style="color:#556256;text-decoration:none;">saastaxcalc.com</a>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

interface EmailBrandOptions {
  accentColor?: string;
  logoSrc?: string;
  footerSignature?: string;
}

function sanitizeHexColor(raw?: string): string {
  const trimmed = (raw || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : "#193b25";
}

function formatEmailHeaderAddress(displayName: string | undefined, email: string): string {
  const cleanEmail = email.replace(/[\r\n<>"]/g, "").trim();
  const cleanName = (displayName || "").replace(/[\r\n<>"]/g, "").trim().slice(0, 120);
  if (!cleanName) return cleanEmail;
  const needsQuotes = /[,:;()[\]\\]/.test(cleanName);
  return needsQuotes ? `"${cleanName}" <${cleanEmail}>` : `${cleanName} <${cleanEmail}>`;
}

function parseInlineLogoAttachment(logoUrl?: string): {
  logoSrc?: string;
  attachment?: { filename: string; content: string; content_id: string };
} {
  if (!logoUrl || typeof logoUrl !== "string") return {};
  const clean = logoUrl.trim();
  if (!clean || clean.length > 500_000) return {};
  if (/^https:\/\//i.test(clean)) {
    return { logoSrc: clean };
  }
  const dataMatch = /^data:image\/(png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(clean);
  if (dataMatch) {
    const ext = dataMatch[1].toLowerCase() === "jpeg" ? "jpg" : dataMatch[1].toLowerCase();
    const base64 = dataMatch[2].replace(/\s+/g, "");
    if (base64.length > 480_000) return {};
    return {
      logoSrc: "cid:org-brand-logo",
      attachment: {
        filename: `company-logo.${ext}`,
        content: base64,
        content_id: "org-brand-logo",
      },
    };
  }
  return {};
}

function isUploadPortalActionUrl(raw: string): boolean {
  if (!isTrustedPortalUrl(raw)) return false;
  try {
    const u = new URL(raw);
    return u.pathname.startsWith("/upload") || u.pathname.startsWith("/exemptions/upload");
  } catch {
    return false;
  }
}

function buildDefaultHtml(bodyText: string, senderCompany?: string, brand?: EmailBrandOptions): string {
  const accent = sanitizeHexColor(brand?.accentColor);
  const companyLabel = escapeHtml(senderCompany || "Tax Compliance");
  const logoHtml = brand?.logoSrc
    ? `<img src="${escapeHtml(brand.logoSrc)}" alt="${companyLabel}" style="max-height:34px;max-width:140px;object-fit:contain;background:#FFFFFF;padding:3px 6px;border-radius:3px;vertical-align:middle;margin-right:10px;" />`
    : "";

  const paragraphs = bodyText
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return "";
      if (isUploadPortalActionUrl(trimmed)) {
        const safeUrl = escapeHtml(trimmed);
        return `<p style="margin:18px 0"><a href="${safeUrl}" style="display:inline-block;background:${accent};color:#FFFFFF;text-decoration:none;font-family:Arial,sans-serif;font-size:13px;font-weight:700;padding:11px 20px;border-radius:4px">Upload or E-Sign Certificate (No Login Required)</a></p>`;
      }
      return `<p style="margin:0 0 10px">${escapeHtml(trimmed)}</p>`;
    })
    .filter(Boolean)
    .join("");

  const customSignature = brand?.footerSignature?.trim()
    ? `<div style="margin-top:16px;padding-top:10px;border-top:1px solid #dfe4d6;font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#111a16;">${escapeHtml(brand.footerSignature.trim())}</div>`
    : "";

  const footerNotice = `<div style="margin-top:14px;padding-top:10px;border-top:1px solid #dfe4d6;font-family:Arial,sans-serif;font-size:11px;color:#556256;line-height:1.45">This is an automated tax compliance notification sent on behalf of <strong>${companyLabel}</strong>. Please do not reply directly to this email &mdash; certificates must be uploaded or e-signed through the secure portal link above for audit proof.</div>`;

  return `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:20px 12px;background:#f5f6f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111a16;"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#fcfcf9;border:1px solid #dfe4d6;border-radius:10px;overflow:hidden;"><tr><td style="background:${accent};padding:14px 20px;color:#ffffff;">${logoHtml}<span style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;font-weight:700;vertical-align:middle;">${companyLabel}</span></td></tr><tr><td style="padding:20px;font-size:14px;line-height:1.6;color:#111a16;">${paragraphs}${customSignature}${footerNotice}</td></tr></table></body></html>`;
}

function extractEmailAddress(fromHeader: string): string {
  const match = fromHeader.match(/<([^>]+)>/);
  return (match ? match[1] : fromHeader).trim();
}

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  try {
    let payload: SendEmailPayload;
    try {
      const raw = await req.json();
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
      }
      payload = raw as SendEmailPayload;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
    }
    const resendKey = process.env.RESEND_API_KEY;

    if (!resendKey) {
      return NextResponse.json(
        { ok: false, error: "RESEND_API_KEY is not configured on the server." },
        { status: 500 }
      );
    }

    const recipientEmail = String(payload.recipient_email || "").trim().toLowerCase();
    if (!recipientEmail || recipientEmail.length > 180 || !EMAIL_RE.test(recipientEmail)) {
      return NextResponse.json(
        { ok: false, error: "Please provide a valid recipient email address." },
        { status: 400 }
      );
    }
    payload.recipient_email = recipientEmail;

    const isAuthEmail = payload.email_type === "signup_verification";
    // The browser must never choose the OTP that is signed and later accepted
    // by /api/ecm/auth. Generate it here so only the recipient learns the code.
    const signupCode = isAuthEmail ? String(randomInt(100000, 1_000_000)) : "";
    const clientIp = getClientIp(req);
    let orgBrandingForEmail: Record<string, unknown> | null = null;
    let orgPlanTierForEmail = "starter";
    let isCronRequest = false;
    let allowedCcEmails: Set<string> | null = null;
    let authoritativeCompanyName = "";
    let isTrialingOrg = false;
    let resolvedOrgIdForTrial = "";
    let resolvedOrgIdForLogging = "";
    let verifiedCustomerIdForLogging: string | null = null;
    let actorForLogging = "System";

    if (isAuthEmail) {
      const [ipLimit, emailLimit] = await Promise.all([
        checkRateLimitDistributed(`otp_ip:${clientIp}`, 8, 10 * 60 * 1000),
        checkRateLimitDistributed(`otp_email:${recipientEmail}`, 5, 10 * 60 * 1000),
      ]);
      if (!ipLimit.allowed || !emailLimit.allowed) {
        return NextResponse.json(
          { ok: false, error: "Too many verification emails requested. Please wait a few minutes." },
          { status: 429, headers: { "Retry-After": String(Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec)) } }
        );
      }
    } else {
      const allowedTypes = new Set([
        "initial_request",
        "reminder_60d",
        "reminder_30d",
        "reminder_7d",
        "fix_requested",
        "approved_confirmation",
      ]);
      if (!allowedTypes.has(String(payload.email_type || ""))) {
        return NextResponse.json(
          { ok: false, error: "Unsupported email type." },
          { status: 400 }
        );
      }
      const session = getSessionFromRequest(req);
      const isCron = isValidCronRequest(req);
      isCronRequest = isCron;
      if (!session && !isCron) {
        return NextResponse.json(
          { ok: false, error: "Unauthorized — please log in again to send compliance emails." },
          { status: 401 }
        );
      }
      let resolvedOrgForEmail: NonNullable<Awaited<ReturnType<typeof resolveRequestedOrgContext>>>["org"] | null = null;
      if (!isCron && session?.email) {
        const memberCtx = await resolveRequestedOrgContext(session.email, payload.org_id, { sessionIat: session.iat });
        // Fail closed: require a verified active organization membership AND email permission
        if (!memberCtx) {
          return NextResponse.json(
            { ok: false, error: "Unauthorized — your workspace membership could not be verified. Please sign in again." },
            { status: 403 }
          );
        }
        if (!memberCtx.perms.canSendEmails) {
          return NextResponse.json(
            { ok: false, error: `Your role (${memberCtx.perms.label}) cannot send compliance emails.` },
            { status: 403 }
          );
        }
        resolvedOrgForEmail = memberCtx.org;
        resolvedOrgIdForLogging = memberCtx.org.id;
        actorForLogging = memberCtx.memberName
          ? `${memberCtx.memberName} (${memberCtx.memberEmail})`
          : memberCtx.memberEmail || session.email || "System";
        authoritativeCompanyName = String(memberCtx.org.company_name || "").trim();
      } else if (isCron) {
        actorForLogging = "Automated Cron";
      }
      const actorKey = isCron ? "cron" : resolvedOrgForEmail?.id || session!.email;
      const orgLimit = await checkRateLimitDistributed(`email_org:${actorKey}`, 40, 10 * 60 * 1000);
      if (!orgLimit.allowed) {
        return NextResponse.json(
          { ok: false, error: "Email rate limit reached. Please try again in a few minutes." },
          { status: 429, headers: { "Retry-After": String(orgLimit.retryAfterSec) } }
        );
      }

      // Server-side 14-day free trial / subscription enforcement for ALL non-cron users (owners & team members)
      if (!isCron && resolvedOrgForEmail) {
        try {
          const orgRow = resolvedOrgForEmail;
          orgPlanTierForEmail = String(orgRow.plan_tier || "starter");
          const rawOrgBranding =
            orgRow.branding && typeof orgRow.branding === "object"
              ? (orgRow.branding as Record<string, unknown>)
              : null;
          if ((orgPlanTierForEmail === "growth" || orgPlanTierForEmail === "firm") && rawOrgBranding) {
            orgBrandingForEmail = rawOrgBranding;
          }
          // Always use the workspace's authoritative server-side compliance Reply-To email
          // so callers cannot spoof an arbitrary reply-to header from the browser.
          const orgReplyTo = getOrgComplianceReplyTo(orgRow);
          payload.reply_to = orgReplyTo || undefined;
          if (orgRow) {
            const lockedRes = requireUnlockedOrg(orgRow);
            if (lockedRes) return lockedRes;
          }
          if (String(orgRow.subscription_status || "trialing") === "trialing") {
            isTrialingOrg = true;
            resolvedOrgIdForTrial = orgRow.id;
          }
        } catch {
          return NextResponse.json(
            { ok: false, error: "Could not verify workspace subscription status. Please try again." },
            { status: 503 }
          );
        }

        const recipientCheck = await verifySavedCustomerRecipient({
          orgId: resolvedOrgForEmail.id,
          recipientEmail,
          token: payload.token,
          customerId: payload.customer_id,
          orgBranding:
            resolvedOrgForEmail.branding && typeof resolvedOrgForEmail.branding === "object"
              ? (resolvedOrgForEmail.branding as Record<string, unknown>)
              : null,
        });
        if (!recipientCheck.ok) {
          return NextResponse.json(
            {
              ok: false,
              ...(recipientCheck.code ? { code: recipientCheck.code } : {}),
              error: recipientCheck.error,
            },
            { status: recipientCheck.status }
          );
        }
        allowedCcEmails = recipientCheck.allowedCcEmails;
        verifiedCustomerIdForLogging = recipientCheck.customerId;
      }
    }
    const baseFrom = isAuthEmail
      ? resolveFrom(process.env.ECM_AUTH_FROM_EMAIL, "SaaSTaxCalc Account Security <auth@saastaxcalc.com>")
      : resolveFrom(
          process.env.ECM_FROM_EMAIL || process.env.RESEND_FROM_EMAIL,
          "SaaSTaxCalc Compliance <certs@saastaxcalc.com>"
        );

    const senderAddr = extractEmailAddress(baseFrom);
    // For authenticated non-cron users, use the authoritative org company_name so callers cannot spoof sender_company
    const rawCompanySource = isCronRequest
      ? payload.sender_company || ""
      : authoritativeCompanyName || payload.sender_company || "";
    const cleanCompany = rawCompanySource.replace(/[<>"\r\n]/g, "").trim();

    // Only Growth & CPA / Firm plans can use "direct" sender formatting; Starter always uses "via_platform"
    const allowDirectSenderFormat = orgPlanTierForEmail === "growth" || orgPlanTierForEmail === "firm";
    const requestedFormat: "via_platform" | "direct" =
      payload.sender_display_format === "direct" || payload.sender_display_format === "via_platform"
        ? payload.sender_display_format
        : orgBrandingForEmail?.senderDisplayFormat === "direct"
          ? "direct"
          : "via_platform";
    const effectiveFormat: "via_platform" | "direct" =
      allowDirectSenderFormat ? requestedFormat : "via_platform";

    const rawDisplayName = isCronRequest && payload.sender_display_name
      ? payload.sender_display_name.replace(/[<>"\r\n]/g, "").trim()
      : cleanCompany;

    const verifiedCustomFrom =
      !isAuthEmail &&
      orgPlanTierForEmail === "firm" &&
      orgBrandingForEmail &&
      orgBrandingForEmail._customDomainStatus === "verified" &&
      typeof orgBrandingForEmail._customFromEmail === "string" &&
      orgBrandingForEmail._customFromEmail.includes("@")
        ? orgBrandingForEmail._customFromEmail.trim().toLowerCase()
        : "";
    const effectiveSenderAddr = verifiedCustomFrom || senderAddr;

    const formattedDisplayName = (() => {
      if (verifiedCustomFrom) return cleanCompany || rawDisplayName || "Tax Compliance";
      if (!rawDisplayName) return "";
      if (effectiveFormat === "via_platform" && !/via\s+saastaxcalc/i.test(rawDisplayName)) {
        return `${rawDisplayName} via SaaSTaxCalc`;
      }
      return rawDisplayName;
    })();

    const fromEmail =
      !isAuthEmail && (verifiedCustomFrom || formattedDisplayName)
        ? formatEmailHeaderAddress(formattedDisplayName, effectiveSenderAddr)
        : baseFrom;

    const toHeaderAddress = isAuthEmail
      ? formatEmailHeaderAddress(
          payload.user_name && !isGenericDisplayName(payload.user_name) ? payload.user_name : undefined,
          payload.recipient_email
        )
      : formatEmailHeaderAddress(
          payload.recipient_name || payload.recipient_company,
          payload.recipient_email
        );

    if (!isAuthEmail && payload.token) {
      tokenMemoryCache.set(payload.token, {
        vendorCompany: cleanCompany || "Vendor",
        customerCompany: payload.recipient_company || "Customer",
        contactEmail: payload.recipient_email,
        stateCode: payload.state_code || "CA",
        expectedForm: payload.expected_form || "State Resale Certificate",
        exemptionType: payload.exemption_type || "resale",
        uploadToken: payload.token,
        cachedAt: Date.now(),
      });
    }

    let finalSubject = String(payload.subject || "SaaSTaxCalc Notification")
      .replace(/[\r\n]+/g, " ")
      .trim()
      .slice(0, 200);
    let finalText = String(payload.body_text || "").slice(0, 6000);
    // Never accept raw HTML from browser requests; always render server-side templates.
    let finalHtml = isCronRequest ? String(payload.body_html || "") : "";

    if (isAuthEmail) {
      const otpMail = buildSignupOtpEmail({
        code: signupCode,
        userName: payload.user_name,
        companyName: payload.recipient_company,
      });
      finalSubject = otpMail.subject;
      finalText = otpMail.text;
      finalHtml = otpMail.html;
    } else if (!finalHtml) {
      // Email brand logo is unlocked on Growth ($79/mo) & CPA / Firm ($149/mo) plans
      const inlineLogo =
        orgPlanTierForEmail === "growth" || orgPlanTierForEmail === "firm"
          ? parseInlineLogoAttachment(
              typeof orgBrandingForEmail?.logoUrl === "string" ? orgBrandingForEmail.logoUrl : undefined
            )
          : {};
      finalHtml = buildDefaultHtml(finalText, cleanCompany, {
        accentColor: typeof orgBrandingForEmail?.accentColor === "string" ? orgBrandingForEmail.accentColor : undefined,
        logoSrc: inlineLogo.logoSrc,
        footerSignature: typeof orgBrandingForEmail?.emailFooterSignature === "string" ? orgBrandingForEmail.emailFooterSignature : undefined,
      });
      if (inlineLogo.attachment) {
        (payload as SendEmailPayload & { _inlineLogoAttachment?: { filename: string; content: string; content_id: string } })._inlineLogoAttachment = inlineLogo.attachment;
      }
    }

    const ccList = isAuthEmail
      ? []
      : Array.from(
          new Set(
            (payload.cc_emails || [])
              .map((e) => e.trim().toLowerCase())
              .filter(
                (e) =>
                  e &&
                  e.includes("@") &&
                  e !== payload.recipient_email.trim().toLowerCase() &&
                  (!allowedCcEmails || allowedCcEmails.has(e))
              )
          )
        ).slice(0, 10);

    // For auth / OTP verification emails: omit reply_to completely so there is no Reply-To header at all.
    // For customer exemption requests: validate reply_to strictly to prevent header injection / invalid values.
    let customReplyTo: string | undefined;
    if (!isAuthEmail && typeof payload.reply_to === "string" && payload.reply_to.trim()) {
      const candidateReplyTo = payload.reply_to.replace(/[\r\n]/g, "").trim().toLowerCase();
      if (candidateReplyTo.length > 180 || !EMAIL_RE.test(candidateReplyTo)) {
        return NextResponse.json(
          { ok: false, error: "Invalid reply_to email address." },
          { status: 400 }
        );
      }
      customReplyTo = candidateReplyTo;
    }
    const inlineLogoAttachment = (payload as SendEmailPayload & { _inlineLogoAttachment?: { filename: string; content: string; content_id: string } })._inlineLogoAttachment;

    // Strictly validate scheduled_at so a past or malformed timestamp can NEVER send immediately
    let validatedScheduledAt: string | undefined;
    if (payload.scheduled_at && !isAuthEmail) {
      const parsedMs = Date.parse(payload.scheduled_at);
      const nowMs = Date.now();
      const maxWindowMs = 30 * 24 * 60 * 60 * 1000; // Resend max 30 days ahead
      if (!Number.isFinite(parsedMs)) {
        return NextResponse.json(
          {
            ok: false,
            delivery_status: "failed",
            error: "Invalid scheduled_at timestamp format.",
          },
          { status: 400 }
        );
      }
      if (parsedMs <= nowMs + 30 * 1000) {
        return NextResponse.json(
          {
            ok: false,
            delivery_status: "failed",
            error: "Scheduled time is in the past (or less than 30 seconds away). Please pick a future date and time.",
          },
          { status: 400 }
        );
      }
      if (parsedMs > nowMs + maxWindowMs) {
        return NextResponse.json(
          {
            ok: false,
            delivery_status: "failed",
            error: "Scheduled time cannot be more than 30 days in the future.",
          },
          { status: 400 }
        );
      }
      validatedScheduledAt = new Date(parsedMs).toISOString();
    }

    // Consume trial daily send quota only AFTER all input, recipient, and schedule validations succeed
    if (isTrialingOrg && resolvedOrgIdForTrial) {
      const trialDailyLimit = await checkRateLimitDistributed(
        `email_trial_day:${resolvedOrgIdForTrial}`,
        15,
        24 * 60 * 60 * 1000
      );
      if (!trialDailyLimit.allowed) {
        return NextResponse.json(
          {
            ok: false,
            error: "Free trial accounts can send up to 15 compliance emails per 24 hours. Upgrade your plan for higher sending limits.",
          },
          { status: 429, headers: { "Retry-After": String(trialDailyLimit.retryAfterSec) } }
        );
      }
    }

    const resendPayload: Record<string, unknown> = {
      from: fromEmail,
      to: [toHeaderAddress],
      ...(ccList.length > 0 ? { cc: ccList } : {}),
      ...(customReplyTo ? { reply_to: customReplyTo } : {}),
      ...(validatedScheduledAt ? { scheduled_at: validatedScheduledAt } : {}),
      ...(inlineLogoAttachment ? { attachments: [inlineLogoAttachment] } : {}),
      subject: finalSubject,
      text: finalText,
      html: finalHtml,
      headers: {
        "X-Entity-Ref-ID": `${payload.email_type}-${Date.now()}`,
      },
    };

    const codeId = isAuthEmail ? await storeSignupCode(recipientEmail, signupCode, clientIp) : null;
    let resendRes: Response;
    try {
      resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(resendPayload),
        signal: AbortSignal.timeout(8000),
      });
    } catch (error) {
      if (codeId) await discardSignupCode(codeId).catch(() => {});
      throw error;
    }

    const resendJson = await resendRes.json().catch(() => ({}));

    const persistComplianceLog = async (params: {
      status: "sent" | "scheduled" | "failed";
      providerMessageId?: string;
      errorMessage?: string;
    }) => {
      if (isAuthEmail || !resolvedOrgIdForLogging) return null;
      const cfg = getSupabaseServiceConfig();
      if (!cfg) return null;
      const nowIso = new Date().toISOString();
      const bodyPreview =
        params.status === "failed" && params.errorMessage
          ? `[Send failed: ${params.errorMessage}] ${finalText}`.slice(0, 4000)
          : finalText.slice(0, 4000);
      try {
        const logRes = await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_email_logs`, {
          method: "POST",
          headers: { ...cfg.headers, Prefer: "return=representation" },
          body: JSON.stringify({
            org_id: resolvedOrgIdForLogging,
            customer_id: verifiedCustomerIdForLogging,
            recipient_email: payload.recipient_email,
            cc_emails: ccList,
            recipient_company: (payload.recipient_company || "").slice(0, 180),
            email_type: payload.email_type,
            subject: finalSubject,
            body_preview: bodyPreview,
            provider_message_id: params.providerMessageId || null,
            delivery_status: params.status,
            sent_at: params.status === "failed" ? nowIso : validatedScheduledAt || nowIso,
          }),
        });
        let createdLogId: string | null = null;
        if (logRes.ok) {
          const rows = (await logRes.json().catch(() => [])) as Array<{ id?: string }>;
          if (Array.isArray(rows) && rows[0]?.id) createdLogId = String(rows[0].id);
        }
        if ((params.status === "sent" || params.status === "scheduled") && verifiedCustomerIdForLogging) {
          await fetch(
            `${cfg.supabaseUrl}/rest/v1/ecm_customers?id=eq.${encodeURIComponent(verifiedCustomerIdForLogging)}&org_id=eq.${encodeURIComponent(resolvedOrgIdForLogging)}`,
            {
              method: "PATCH",
              headers: cfg.headers,
              body: JSON.stringify({ last_reminded_at: nowIso, updated_at: nowIso }),
            }
          ).catch(() => {});
        }
        const auditAction =
          params.status === "failed"
            ? "EMAIL_BOUNCED"
            : `EMAIL_${payload.email_type.toUpperCase()}`;
        const recipientLabel = payload.recipient_company
          ? `${payload.recipient_company} (${payload.recipient_email})`
          : payload.recipient_email;
        const ccSuffix = ccList.length > 0 ? ` [CC: ${ccList.join(", ")}]` : "";
        const auditDetails =
          params.status === "failed"
            ? `Failed to send ${payload.email_type} email to ${recipientLabel}: ${params.errorMessage || "Delivery error"}.`
            : params.status === "scheduled"
              ? `Scheduled ${payload.email_type} email to ${recipientLabel}${ccSuffix} for ${validatedScheduledAt || nowIso}: "${finalSubject}".`
              : `Sent ${payload.email_type} email to ${recipientLabel}${ccSuffix}: "${finalSubject}".`;
        await writeAuditEvent(
          cfg,
          {
            orgId: resolvedOrgIdForLogging,
            customerId: verifiedCustomerIdForLogging,
            actor: actorForLogging,
            action: auditAction,
            details: auditDetails,
            outcome: params.status === "failed" ? "failed" : "success",
            metadata: {
              emailType: payload.email_type,
              recipientEmail: payload.recipient_email,
              ccEmails: ccList,
              deliveryStatus: params.status,
              providerMessageId: params.providerMessageId ?? null,
              scheduledAt: validatedScheduledAt ?? null,
            },
            ipAddress: clientIp,
            userAgent: req.headers.get("user-agent") || undefined,
          },
          { skipCacheInvalidation: true }
        ).catch(() => {});
        await invalidateWorkspaceLoadCacheNow(resolvedOrgIdForLogging).catch(() => {});
        return createdLogId;
      } catch {
        return null;
      }
    };

    if (resendRes.ok && resendJson?.id) {
      const deliveryStatus = validatedScheduledAt ? "scheduled" : "sent";
      const logId = await persistComplianceLog({
        status: deliveryStatus,
        providerMessageId: String(resendJson.id),
      });
      return NextResponse.json({
        ok: true,
        delivery_status: deliveryStatus,
        ...(validatedScheduledAt ? { scheduled_at: validatedScheduledAt } : {}),
        provider_message_id: resendJson.id,
        ...(logId ? { log_id: logId } : {}),
        from: fromEmail,
      });
    }

    const errMessage = resendJson?.message || `Resend error (${resendRes.status})`;
    if (!isAuthEmail && resolvedOrgIdForLogging) {
      await persistComplianceLog({
        status: "failed",
        errorMessage: errMessage,
      });
    }
    if (codeId) await discardSignupCode(codeId).catch(() => {});
    return NextResponse.json(
      {
        ok: false,
        delivery_status: "failed",
        error: errMessage,
      },
      { status: resendRes.status >= 400 ? resendRes.status : 502 }
    );
  } catch (err) {
    console.error("[send-email] error:", err);
    return NextResponse.json(
      { ok: false, error: "Unexpected email delivery error. Please try again." },
      { status: 500 }
    );
  }
}
