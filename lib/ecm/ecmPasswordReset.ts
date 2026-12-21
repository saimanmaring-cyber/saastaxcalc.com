import crypto from "crypto";
import { atomicPatchOrgBranding, cloneBrandingMap } from "@/lib/ecm/ecmBrandingPatch";
import { hashResetCode } from "@/lib/ecm/ecmServerAuth";
import { resolveMemberOrgContext, type getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";
import { fetchWithRetry } from "@/lib/admin/founderBatch";

const DEFAULT_LIVE_APP_ORIGIN = "https://app.saastaxcalc.com";

type AdminSupabaseConfig = NonNullable<ReturnType<typeof getSupabaseServiceConfig>>;

function isLocalHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  return (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "[::1]" ||
    h === "::1" ||
    h.endsWith(".localhost")
  );
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Resolves the canonical LIVE public app origin for customer-facing emails
 * (never returns localhost / loopback / request Origin headers from local dev).
 */
export function resolveLiveAppOrigin(params?: {
  envAppUrl?: string | null;
  envSiteUrl?: string | null;
  envProdUrl?: string | null;
}): string {
  const candidates = [
    params?.envAppUrl ?? process.env.NEXT_PUBLIC_APP_URL,
    params?.envSiteUrl ?? process.env.NEXT_PUBLIC_SITE_URL,
    params?.envProdUrl ?? process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ];

  for (const raw of candidates) {
    const trimmed = (raw || "").trim().replace(/^["']|["']$/g, "").trim();
    if (!trimmed) continue;
    try {
      const normalized = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      const parsed = new URL(normalized);
      if (parsed.protocol !== "https:") continue;
      const hostLower = parsed.hostname.toLowerCase();
      if (isLocalHostname(hostLower)) continue;
      if (hostLower === "saastaxcalc.com" || hostLower === "www.saastaxcalc.com") {
        return DEFAULT_LIVE_APP_ORIGIN;
      }
      return parsed.origin.replace(/\/$/, "");
    } catch {
      // Try next candidate
    }
  }
  return DEFAULT_LIVE_APP_ORIGIN;
}

export function buildPasswordResetPageUrl(
  email: string,
  options?: {
    codeSent?: boolean;
    envAppUrl?: string | null;
    envSiteUrl?: string | null;
    envProdUrl?: string | null;
  }
): string {
  const base = resolveLiveAppOrigin(options);
  const qs = new URLSearchParams();
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail) qs.set("email", cleanEmail);
  if (options?.codeSent) qs.set("code_sent", "1");
  const query = qs.toString();
  return `${base}/forgot-password/${query ? `?${query}` : ""}`;
}

async function sendBrandedResetCodeEmail(params: {
  email: string;
  userName?: string;
  companyName?: string;
  code: string;
  resetUrl: string;
}): Promise<{ ok: boolean; simulated?: boolean; error?: string }> {
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (!resendKey) return { ok: true, simulated: true };

  const fromHeader =
    process.env.RESEND_AUTH_FROM_EMAIL ||
    "SaaSTaxCalc Account Security <auth@saastaxcalc.com>";
  const greeting = params.userName?.trim() || "there";
  const orgLabel = params.companyName?.trim() ? ` for ${params.companyName.trim()}` : "";
  const formattedCode = params.code.replace(/^(\d{3})(\d{3})$/, "$1 $2");
  const subject = `${params.code} is your SaaSTaxCalc password reset code`;

  const text = [
    `Hi ${greeting},`,
    ``,
    `Enter this 6-digit code to choose a new password for your SaaSTaxCalc workspace${orgLabel}:`,
    ``,
    `${formattedCode}`,
    ``,
    `Open this page to enter your code and set a new password:`,
    params.resetUrl,
    ``,
    `This code expires in 15 minutes. If you didn't ask for a password reset, you can safely ignore this email.`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background:#f3f5ec;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#17231d;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #dfe6dc;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#17231d;padding:16px 22px;color:#ffffff;">
        <span style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">SaaSTaxCalc.com</span>
        <span style="color:#a7c4b3;font-size:12px;margin-left:10px;font-weight:500;">Password Reset</span>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 22px;font-size:14.5px;line-height:1.55;color:#17231d;">
        <p style="margin:0 0 12px;">Hi ${escapeHtml(greeting)},</p>
        <p style="margin:0 0 16px;">Enter this 6-digit code to choose a new password${escapeHtml(orgLabel)}:</p>
        <div style="margin:0 0 18px;padding:14px 18px;background:#f3f5ec;border:1px solid #c9d5c4;border-radius:8px;text-align:center;">
          <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:#17231d;">${escapeHtml(formattedCode)}</span>
        </div>
        <p style="margin:0 0 18px;text-align:center;">
          <a href="${escapeHtml(params.resetUrl)}" style="display:inline-block;padding:11px 22px;background:#17231d;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Enter Code &amp; Reset Password</a>
        </p>
        <p style="margin:0;font-size:12.5px;color:#516058;">This code expires in <strong>15 minutes</strong>. If you didn't ask for a password reset, you can safely ignore this email.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const res = await fetchWithRetry(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [params.email],
          subject,
          text,
          html,
        }),
      },
      { timeoutMs: 8000, maxRetries: 2, baseDelayMs: 400 }
    );
    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { message?: string };
      return { ok: false, error: errData?.message || `Email error (${res.status})` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Email delivery error." };
  }
}

/**
 * Triggers a customer password reset from the Founder Desk using the canonical live URL.
 * - For workspace owners and team members: issues a real 6-digit reset code and emails
 *   them a direct link to the live `/forgot-password/` page.
 * - For orphaned logins (no workspace attached): falls back to Supabase Auth recovery
 *   pointing strictly to the live `/forgot-password/` URL (never localhost).
 */
export async function sendFounderTriggeredPasswordReset(
  cfg: AdminSupabaseConfig,
  rawEmail: string
): Promise<{ ok: true; mode: "code" | "supabase_recover"; resetUrl: string } | { ok: false; error: string }> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { ok: false, error: "Valid email required." };
  }

  const memberCtx = await resolveMemberOrgContext(email, { skipCache: true });
  if (memberCtx?.org?.id) {
    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const resetCodeHash = hashResetCode(email, code);
    const isTeamMember = memberCtx.member !== null;

    const patchRes = await atomicPatchOrgBranding({
      supabaseUrl: cfg.supabaseUrl,
      serviceKey: cfg.serviceKey,
      orgId: memberCtx.org.id,
      mutate: (cur) => {
        const resets = cloneBrandingMap<Record<string, unknown>>(cur, "_passwordResets");
        resets[email] = {
          hash: resetCodeHash,
          expiresAt,
          attempts: 0,
        };
        cur._passwordResets = resets;
        if (!isTeamMember) {
          delete cur._resetCodeHash;
          delete cur._resetExpiresAt;
          delete cur._resetAttempts;
        }
        return cur;
      },
    });
    if (!patchRes.ok) {
      return { ok: false, error: "Could not start password reset for this workspace." };
    }

    const resetUrl = buildPasswordResetPageUrl(email, { codeSent: true });
    const mailRes = await sendBrandedResetCodeEmail({
      email,
      userName: memberCtx.memberName,
      companyName: memberCtx.org.company_name,
      code,
      resetUrl,
    });
    if (!mailRes.ok) {
      return { ok: false, error: mailRes.error || "Could not send password reset email." };
    }
    return { ok: true, mode: "code", resetUrl };
  }

  // Fallback for orphaned logins without an attached organization
  const resetUrl = buildPasswordResetPageUrl(email);
  let res: Response;
  try {
    res = await fetchWithRetry(
      `${cfg.supabaseUrl}/auth/v1/recover`,
      {
        method: "POST",
        headers: cfg.headers,
        body: JSON.stringify({
          email,
          redirect_to: resetUrl,
        }),
      },
      { timeoutMs: 8000, maxRetries: 1, baseDelayMs: 400 }
    );
  } catch {
    return { ok: false, error: "Could not send password reset email." };
  }
  if (!res.ok) {
    return { ok: false, error: "Could not send password reset email." };
  }
  return { ok: true, mode: "supabase_recover", resetUrl };
}
