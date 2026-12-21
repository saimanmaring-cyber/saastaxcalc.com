import { after, NextResponse } from "next/server";
import { resolveFrom } from "@/lib/shared/resendFrom";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { syncTryLeadToResend } from "@/lib/tax/readinessHelper";

export const dynamic = "force-dynamic";

interface TryEmailPayload {
  recipient_email?: string;
  customer_company?: string;
  state_code?: string;
  expected_form?: string;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as TryEmailPayload | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const recipientEmail = String(body.recipient_email || "").trim().toLowerCase();
    if (!recipientEmail || !/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(recipientEmail) || recipientEmail.length > 180) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const resendKey = (process.env.RESEND_API_KEY || "").trim();
    if (!resendKey) {
      return NextResponse.json({
        ok: true,
        delivered: false,
        mode: "local_preview",
        recipient: recipientEmail,
      });
    }

    const ip = getClientIp(req);
    const dayMs = 24 * 60 * 60 * 1000;
    // Strict anti-spam cap: max 2 sample emails per IP per 24 hours (only counted after email validation)
    const ipLimit = await checkRateLimitDistributed(`try_demo_email_ip:${ip}`, 2, dayMs);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          already_sent: true,
          error: "A sample request email was already sent from your device today. Check your inbox or continue to the next step!",
        },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
      );
    }

    // Strict anti-spam cap: max 1 sample email per email address per 24 hours
    const emailLimit = await checkRateLimitDistributed(`try_demo_email_addr:${recipientEmail}`, 1, dayMs);
    if (!emailLimit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          already_sent: true,
          error: "We already sent a sample request email to this address today. Check your inbox!",
        },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSec) } }
      );
    }

    // Security: always enforce fixed server-side demo values so unauthenticated callers cannot spoof company or tax request copy
    const customerCompany = "Apex Cloud Systems Inc.";
    const stateCode = "CA";
    const expectedForm = "California General Resale Certificate (CDTFA-230)";

    const rawAppBase = (process.env.NEXT_PUBLIC_APP_URL || "https://saastaxcalc.com").trim().replace(/\/$/, "");
    const appBase = rawAppBase.replace(/^(https?:\/\/)app\./i, "$1");
    const portalPreviewUrl = `${appBase}/try/`;
    const subject = `Action Required: Sales Tax Exemption Certificate for ${customerCompany} (${stateCode})`;
    const text = [
      `Hi there,`,
      ``,
      `To keep ${customerCompany} tax-exempt on upcoming invoices in ${stateCode}, please submit your completed exemption certificate (${expectedForm}) using our secure zero-login portal below:`,
      ``,
      portalPreviewUrl,
      ``,
      `This live preview email was sent from your hands-on walkthrough on SaaSTaxCalc.com.`,
    ].join("\n");

    const html = `<!doctype html>
<html>
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
    <tr>
      <td style="background:#0f172a;padding:24px 28px;">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#38bdf8;margin-bottom:6px;">Northstar Cloud Corp. via SaaSTaxCalc</div>
        <div style="font-size:20px;font-weight:700;color:#ffffff;line-height:1.3;">Sales Tax Exemption Certificate Request</div>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;">
        <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">Hi there,</p>
        <p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#334155;">
          To keep <strong>${escapeHtml(customerCompany)}</strong> tax-exempt on upcoming invoices in <strong>${escapeHtml(stateCode)}</strong>, please submit your completed exemption certificate using our secure zero-login portal below.
        </p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin:0 0 22px;">
          <tr>
            <td style="padding:14px 16px;font-size:13px;color:#475569;line-height:1.7;">
              <div><strong style="color:#0f172a;">Customer:</strong> ${escapeHtml(customerCompany)}</div>
              <div><strong style="color:#0f172a;">Jurisdiction:</strong> ${escapeHtml(stateCode)}</div>
              <div><strong style="color:#0f172a;">Required Form:</strong> ${escapeHtml(expectedForm)}</div>
              <div><strong style="color:#0f172a;">Time to Complete:</strong> Under 60 seconds (no login required)</div>
            </td>
          </tr>
        </table>
        <div style="text-align:center;margin:24px 0;">
          <a href="${escapeHtml(portalPreviewUrl)}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:13px 26px;border-radius:9px;">
            Upload or E-Sign Certificate &rarr;
          </a>
        </div>
        <p style="margin:20px 0 0;font-size:12.5px;line-height:1.6;color:#64748b;">
          This live preview email was sent from your hands-on walkthrough on <strong>SaaSTaxCalc.com</strong> so you can see the exact experience your B2B customers receive.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
        Sent securely by SaaSTaxCalc Exemption Certificate Manager · saastaxcalc.com
      </td>
    </tr>
  </table>
</body>
</html>`;

    const resendKeyAfterLimit = resendKey;

    const fromEmail =
      resolveFrom(process.env.ECM_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || "", "Northstar Cloud Corp. via SaaSTaxCalc <certs@saastaxcalc.com>");

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKeyAfterLimit}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        subject,
        text,
        html,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text().catch(() => "");
      console.warn("[try-demo-email] Resend returned error:", resendRes.status, errText);
      return NextResponse.json(
        { ok: false, error: "Could not deliver the sample email right now. Please double-check your email address." },
        { status: 502 }
      );
    }

    const data = (await resendRes.json().catch(() => ({}))) as { id?: string };

    // Record the visitor's email in the Resend marketing audience in the background so it doesn't slow down the demo
    after(async () => {
      await syncTryLeadToResend({
        resendKey,
        email: recipientEmail,
      });
    });

    return NextResponse.json({
      ok: true,
      delivered: true,
      messageId: data.id || null,
      recipient: recipientEmail,
    });
  } catch (err) {
    console.error("[try-demo-email] Unexpected error:", err);
    return NextResponse.json(
      { ok: false, error: "Could not send the sample email right now." },
      { status: 500 }
    );
  }
}
