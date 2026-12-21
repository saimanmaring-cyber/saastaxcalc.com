import { resolveFrom } from "@/lib/shared/resendFrom";
import { getSupportDeskPath } from "@/lib/admin/supportDeskGate";
import { fetchWithRetry } from "@/lib/admin/founderBatch";
import type { SupportKind, SupportPriority } from "@/lib/ecm/ecmSupportTypes";

function cleanEnv(val?: string | null): string {
  return (val || "").replace(/^["']|["']$/g, "").trim();
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getResendConfig() {
  const apiKey = cleanEnv(process.env.RESEND_API_KEY);
  if (!apiKey) return null;
  const fromEmail = resolveFrom(
    cleanEnv(process.env.RESEND_FROM_EMAIL) || cleanEnv(process.env.ECM_FROM_EMAIL),
    "SaaSTaxCalc Support <support@saastaxcalc.com>"
  );
  const fromHeader = fromEmail.includes("<")
    ? fromEmail
    : `SaaSTaxCalc Support <${fromEmail}>`;
  const supportInbox =
    cleanEnv(process.env.SUPPORT_INBOX_EMAIL) || "support@saastaxcalc.com";
  const founderAlertInbox =
    cleanEnv(process.env.SUPPORT_INBOX_EMAIL) ||
    cleanEnv(process.env.FOUNDER_ALERT_EMAIL) ||
    cleanEnv(process.env.FOUNDER_ADMIN_EMAIL) ||
    "support@saastaxcalc.com";
  const siteBase = (
    cleanEnv(process.env.NEXT_PUBLIC_SITE_URL) ||
    cleanEnv(process.env.NEXT_PUBLIC_APP_URL) ||
    "https://saastaxcalc.com"
  ).replace(/\/$/, "");
  return { apiKey, fromHeader, supportInbox, founderAlertInbox, siteBase };
}

async function postResendEmail(
  apiKey: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; messageId?: string; status?: number }> {
  try {
    const res = await fetchWithRetry(
      "https://api.resend.com/emails",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      },
      { timeoutMs: 8000, maxRetries: 2, baseDelayMs: 400 }
    );
    const data = (await res.json().catch(() => ({}))) as { id?: string };
    return { ok: res.ok, messageId: data?.id, status: res.status };
  } catch {
    return { ok: false };
  }
}

export async function notifySupportInboxByEmail(params: {
  ticketId: string;
  companyName: string;
  userName: string;
  userEmail: string;
  topic: string;
  subject: string;
  priority: SupportPriority;
  kind: SupportKind;
  message: string;
  isReply?: boolean;
}): Promise<boolean> {
  const cfg = getResendConfig();
  if (!cfg) return false;

  const kindLabel = params.kind === "live_chat" ? "Live Chat" : "Support Ticket";
  const subjectLine = params.isReply
    ? `[${params.ticketId}] New reply from ${params.companyName} — ${params.subject}`
    : `[${params.ticketId}] New ${kindLabel} (${params.priority.toUpperCase()}): ${params.subject} (${params.companyName})`;
  const deskPath = getSupportDeskPath();
  const adminUrl = deskPath ? `${cfg.siteBase}${deskPath}` : `${cfg.siteBase}/`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:620px;margin:0 auto;background:#fafbf7;border:1px solid #d5dbc9;border-radius:12px;overflow:hidden;">
      <div style="background:#17231d;color:#fafbf7;padding:18px 22px;">
        <div style="font-size:12px;letter-spacing:0.04em;opacity:0.85;">${escapeHtml(kindLabel)} · ${escapeHtml(params.priority.toUpperCase())}</div>
        <h2 style="margin:6px 0 0;font-size:18px;font-weight:700;">[${escapeHtml(params.ticketId)}] ${escapeHtml(params.subject)}</h2>
      </div>
      <div style="padding:20px 22px;color:#111a16;">
        <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:14px;">
          <tr><td style="padding:4px 0;color:#5b685c;width:110px;">From</td><td style="padding:4px 0;font-weight:600;">${escapeHtml(params.userName)} &lt;${escapeHtml(params.userEmail)}&gt;</td></tr>
          <tr><td style="padding:4px 0;color:#5b685c;">Company</td><td style="padding:4px 0;">${escapeHtml(params.companyName)}</td></tr>
          <tr><td style="padding:4px 0;color:#5b685c;">Topic</td><td style="padding:4px 0;">${escapeHtml(params.topic)}</td></tr>
          <tr><td style="padding:4px 0;color:#5b685c;">Priority</td><td style="padding:4px 0;text-transform:capitalize;">${escapeHtml(params.priority)}</td></tr>
        </table>
        <div style="background:#f3f5ec;border:1px solid #d5dbc9;border-radius:8px;padding:14px 16px;white-space:pre-wrap;font-size:14px;line-height:1.55;color:#111a16;">${escapeHtml(params.message)}</div>
        <p style="margin:14px 0 0;font-size:12.5px;color:#5b685c;">Reply live from your <a href="${escapeHtml(adminUrl)}" style="color:#17231d;font-weight:700;">Support Desk</a> or reply directly to this email.</p>
      </div>
    </div>
  `;

  const res = await postResendEmail(cfg.apiKey, {
    from: cfg.fromHeader,
    to: [cfg.founderAlertInbox],
    reply_to: params.userEmail,
    subject: subjectLine,
    text: `${kindLabel} ${params.ticketId}\nCompany: ${params.companyName}\nFrom: ${params.userName} <${params.userEmail}>\nTopic: ${params.topic}\nPriority: ${params.priority}\nSubject: ${params.subject}\n\n${params.message}`,
    html,
  });
  return res.ok;
}

export async function sendSupportCustomerReplyEmail(params: {
  ticketId: string;
  toEmail: string;
  toName: string;
  subject: string;
  agentName: string;
  replyText: string;
  isPublicContact?: boolean;
}): Promise<{ ok: boolean; messageId?: string }> {
  const cfg = getResendConfig();
  if (!cfg || !params.toEmail || !params.toEmail.includes("@")) {
    return { ok: false };
  }

  const portalUrl = params.isPublicContact
    ? `${cfg.siteBase}/contact/`
    : `${cfg.siteBase}/exemption-certificates/`;
  const subjectLine = `Re: [${params.ticketId}] ${params.subject}`;
  const greeting = params.toName ? `Hi ${params.toName},` : "Hi there,";

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d5e1f0;border-radius:10px;overflow:hidden;">
      <div style="background:#0f2547;color:#ffffff;padding:16px 22px;">
        <div style="font-size:11.5px;letter-spacing:0.06em;text-transform:uppercase;opacity:0.85;">SaaSTaxCalc Support · ${escapeHtml(params.ticketId)}</div>
        <h2 style="margin:5px 0 0;font-size:17px;font-weight:700;">${escapeHtml(params.subject)}</h2>
      </div>
      <div style="padding:20px 22px;color:#0f172a;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 12px;">${escapeHtml(greeting)}</p>
        <div style="background:#f8fafd;border:1px solid #d5e1f0;border-radius:8px;padding:14px 16px;white-space:pre-wrap;color:#1e293b;">${escapeHtml(params.replyText)}</div>
        <p style="margin:14px 0 0;font-size:13px;color:#475569;">— ${escapeHtml(params.agentName)}</p>
        <p style="margin:12px 0 0;font-size:12.5px;color:#64748b;">You can reply directly to this email or view your conversation at <a href="${escapeHtml(portalUrl)}" style="color:#0f2547;font-weight:600;">SaaSTaxCalc</a>.</p>
      </div>
    </div>
  `;

  return postResendEmail(cfg.apiKey, {
    from: cfg.fromHeader,
    to: [params.toEmail],
    reply_to: cfg.supportInbox,
    subject: subjectLine,
    text: `${greeting}\n\n${params.replyText}\n\n— ${params.agentName}\nTicket: ${params.ticketId}`,
    html,
  });
}

export async function sendPublicContactConfirmationEmail(params: {
  ticketId: string;
  toEmail: string;
  toName: string;
  topic: string;
}): Promise<boolean> {
  const cfg = getResendConfig();
  if (!cfg || !params.toEmail || !params.toEmail.includes("@")) return false;

  const greeting = params.toName ? `Hi ${params.toName},` : "Hi there,";
  const subjectLine = `[${params.ticketId}] We received your message — ${params.topic}`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d5e1f0;border-radius:10px;overflow:hidden;">
      <div style="background:#0f2547;color:#ffffff;padding:16px 22px;">
        <div style="font-size:11.5px;letter-spacing:0.06em;text-transform:uppercase;opacity:0.85;">SaaSTaxCalc Support</div>
        <h2 style="margin:5px 0 0;font-size:17px;font-weight:700;">Ticket ${escapeHtml(params.ticketId)} Received</h2>
      </div>
      <div style="padding:20px 22px;color:#0f172a;font-size:14px;line-height:1.6;">
        <p style="margin:0 0 10px;">${escapeHtml(greeting)}</p>
        <p style="margin:0 0 10px;">Thanks for reaching out about <strong>${escapeHtml(params.topic)}</strong>. Your request has been logged under ticket <strong>${escapeHtml(params.ticketId)}</strong> and our team will reply shortly.</p>
        <p style="margin:0;font-size:12.5px;color:#64748b;">Need to add more details? Just reply to this email and keep <strong>[${escapeHtml(params.ticketId)}]</strong> in the subject.</p>
      </div>
    </div>
  `;

  const res = await postResendEmail(cfg.apiKey, {
    from: cfg.fromHeader,
    to: [params.toEmail],
    reply_to: cfg.supportInbox,
    subject: subjectLine,
    text: `${greeting}\n\nThanks for reaching out about ${params.topic}. Your request is logged under ticket ${params.ticketId} and our team will reply shortly.\n\nJust reply to this email if you need to add more details.`,
    html,
  });
  return res.ok;
}

export async function sendFounderDirectEmail(params: {
  toEmail: string;
  toName?: string;
  subject: string;
  message: string;
}): Promise<boolean> {
  const cfg = getResendConfig();
  if (!cfg || !params.toEmail || !params.toEmail.includes("@")) return false;

  const greeting = params.toName ? `Hi ${params.toName},` : "Hi there,";
  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:580px;margin:0 auto;background:#fafbf7;border:1px solid #d5dbc9;border-radius:14px;overflow:hidden;">
      <div style="background:#17231d;color:#fafbf7;padding:18px 22px;">
        <div style="font-size:12px;opacity:0.82;">SaaSTaxCalc</div>
        <h2 style="margin:6px 0 0;font-size:18px;font-weight:700;">${escapeHtml(params.subject)}</h2>
      </div>
      <div style="padding:22px;color:#111a16;font-size:14px;line-height:1.65;">
        <p style="margin:0 0 12px;">${escapeHtml(greeting)}</p>
        <div style="white-space:pre-wrap;">${escapeHtml(params.message)}</div>
        <p style="margin:18px 0 0;font-size:13px;color:#5b685c;">— SaaSTaxCalc Team</p>
      </div>
    </div>
  `;

  const res = await postResendEmail(cfg.apiKey, {
    from: cfg.fromHeader,
    to: [params.toEmail],
    reply_to: cfg.supportInbox,
    subject: params.subject,
    text: `${greeting}\n\n${params.message}\n\n— SaaSTaxCalc Team`,
    html,
  });
  return res.ok;
}
