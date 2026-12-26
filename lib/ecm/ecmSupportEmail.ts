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

// ---------------------------------------------------------------------------
// Managed Services Branded Emails (Sage-Cream / Forest-Green / Warm Gold)
// ---------------------------------------------------------------------------

export async function sendManagedIntakeConfirmationEmail(params: {
  ticketId: string;
  toEmail: string;
  toName: string;
  companyName: string;
  serviceName: string;
  priceLabel: string;
  customerCount: string;
  stateCount: string;
  isCustomQuote: boolean;
}): Promise<boolean> {
  const cfg = getResendConfig();
  if (!cfg || !params.toEmail || !params.toEmail.includes("@")) return false;

  const greeting = params.toName ? `Hi ${params.toName},` : "Hi there,";
  const subjectLine = `[${params.ticketId}] We got your ${params.serviceName} request`;
  const nextStepNote = params.isCustomQuote
    ? "Because you have more than 250 exempt customers, we will review your volume and reply within 1 business day with a flat quote and private upload link before any billing starts."
    : "We will review your details and reply within 1 business day with your confirmed scope and a private upload link. Nothing is billed unless you choose to start.";

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;background:#f3f5ec;padding:24px 16px;">
      <div style="background:#fafbf7;border:1px solid #d5ddd0;border-radius:14px;overflow:hidden;">
        <div style="background:#193b26;color:#fafbf7;padding:20px 24px;">
          <div style="font-size:12px;color:#f0e6c8;letter-spacing:0.03em;">SaaSTaxCalc Managed Services · ${escapeHtml(params.ticketId)}</div>
          <h2 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#fafbf7;">We received your request</h2>
        </div>
        <div style="padding:22px 24px;color:#111a16;font-size:14.5px;line-height:1.62;">
          <p style="margin:0 0 12px;">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 16px;">Thanks for reaching out about our <strong>${escapeHtml(params.serviceName)}</strong> (${escapeHtml(params.priceLabel)}) for <strong>${escapeHtml(params.companyName)}</strong>.</p>
          <div style="background:#eef2e8;border:1px solid #d5ddd0;border-radius:10px;padding:14px 16px;margin-bottom:16px;">
            <table style="width:100%;border-collapse:collapse;font-size:13.5px;">
              <tr><td style="padding:4px 0;color:#46574c;width:140px;">Service</td><td style="padding:4px 0;font-weight:600;color:#111a16;">${escapeHtml(params.serviceName)} (${escapeHtml(params.priceLabel)})</td></tr>
              <tr><td style="padding:4px 0;color:#46574c;">Company</td><td style="padding:4px 0;color:#111a16;">${escapeHtml(params.companyName)}</td></tr>
              <tr><td style="padding:4px 0;color:#46574c;">Exempt customers</td><td style="padding:4px 0;color:#111a16;">${escapeHtml(params.customerCount)}</td></tr>
              <tr><td style="padding:4px 0;color:#46574c;">States tracked</td><td style="padding:4px 0;color:#111a16;">${escapeHtml(params.stateCount)}</td></tr>
              <tr><td style="padding:4px 0;color:#46574c;">Reference</td><td style="padding:4px 0;font-weight:600;color:#193b26;">${escapeHtml(params.ticketId)}</td></tr>
            </table>
          </div>
          <div style="background:#fbf3d5;border:1px solid #d9b45c;border-radius:10px;padding:13px 16px;margin-bottom:16px;color:#4a3505;font-size:13.5px;line-height:1.55;">
            <strong>What happens next:</strong> ${escapeHtml(nextStepNote)}
          </div>
          <p style="margin:0 0 12px;font-size:13.5px;color:#46574c;">Please hold off on emailing certificate PDFs or tax IDs until we send your private upload link.</p>
          <p style="margin:0;font-size:13px;color:#55665b;">Need to add context? Just reply to this email and keep <strong>[${escapeHtml(params.ticketId)}]</strong> in the subject.</p>
        </div>
      </div>
    </div>
  `;

  const res = await postResendEmail(cfg.apiKey, {
    from: cfg.fromHeader,
    to: [params.toEmail],
    reply_to: cfg.supportInbox,
    subject: subjectLine,
    text: `${greeting}\n\nThanks for reaching out about our ${params.serviceName} (${params.priceLabel}) for ${params.companyName}.\n\nReference: ${params.ticketId}\nExempt customers: ${params.customerCount}\nStates tracked: ${params.stateCount}\n\nWhat happens next: ${nextStepNote}\n\nPlease hold off on emailing certificate PDFs until we send your private upload link.\n\n— SaaSTaxCalc Team`,
    html,
  });
  return res.ok;
}

export async function notifyManagedIntakeFounderEmail(params: {
  ticketId: string;
  companyName: string;
  userName: string;
  userEmail: string;
  serviceName: string;
  priceLabel: string;
  customerCount: string;
  stateCount: string;
  notes: string;
  isCustomQuote: boolean;
}): Promise<boolean> {
  const cfg = getResendConfig();
  if (!cfg) return false;

  const deskPath = getSupportDeskPath();
  const adminUrl = deskPath ? `${cfg.siteBase}${deskPath}` : `${cfg.siteBase}/`;
  const quoteTag = params.isCustomQuote ? "Custom Quote (250+)" : "Standard Scope";
  const subjectLine = `[${params.ticketId}] New Managed Lead: ${params.companyName} — ${params.serviceName} (${params.priceLabel})`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:620px;margin:0 auto;background:#f3f5ec;padding:20px 14px;">
      <div style="background:#fafbf7;border:1px solid #d5ddd0;border-radius:14px;overflow:hidden;">
        <div style="background:#193b26;color:#fafbf7;padding:18px 22px;">
          <div style="font-size:12px;color:#f0e6c8;">Managed Service Lead · ${escapeHtml(quoteTag)}</div>
          <h2 style="margin:6px 0 0;font-size:18px;font-weight:700;">[${escapeHtml(params.ticketId)}] ${escapeHtml(params.companyName)} — ${escapeHtml(params.serviceName)}</h2>
        </div>
        <div style="padding:20px 22px;color:#111a16;font-size:14px;line-height:1.6;">
          <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:14px;">
            <tr><td style="padding:4px 0;color:#46574c;width:130px;">Contact</td><td style="padding:4px 0;font-weight:600;">${escapeHtml(params.userName)} &lt;${escapeHtml(params.userEmail)}&gt;</td></tr>
            <tr><td style="padding:4px 0;color:#46574c;">Company</td><td style="padding:4px 0;">${escapeHtml(params.companyName)}</td></tr>
            <tr><td style="padding:4px 0;color:#46574c;">Service</td><td style="padding:4px 0;font-weight:600;color:#193b26;">${escapeHtml(params.serviceName)} (${escapeHtml(params.priceLabel)})</td></tr>
            <tr><td style="padding:4px 0;color:#46574c;">Exempt customers</td><td style="padding:4px 0;">${escapeHtml(params.customerCount)}</td></tr>
            <tr><td style="padding:4px 0;color:#46574c;">States tracked</td><td style="padding:4px 0;">${escapeHtml(params.stateCount)}</td></tr>
          </table>
          <div style="background:#eef2e8;border:1px solid #d5ddd0;border-radius:8px;padding:12px 14px;white-space:pre-wrap;font-size:13.5px;color:#111a16;">${escapeHtml(params.notes || "No additional notes provided.")}</div>
          <p style="margin:14px 0 0;font-size:12.5px;color:#46574c;">Reply directly to this email or open your <a href="${escapeHtml(adminUrl)}" style="color:#193b26;font-weight:700;">Support Desk</a>.</p>
        </div>
      </div>
    </div>
  `;

  const res = await postResendEmail(cfg.apiKey, {
    from: cfg.fromHeader,
    to: [cfg.founderAlertInbox],
    reply_to: params.userEmail,
    subject: subjectLine,
    text: `New Managed Service Lead (${quoteTag})\nReference: ${params.ticketId}\nContact: ${params.userName} <${params.userEmail}>\nCompany: ${params.companyName}\nService: ${params.serviceName} (${params.priceLabel})\nExempt customers: ${params.customerCount}\nStates tracked: ${params.stateCount}\n\nNotes:\n${params.notes || "None provided"}`,
    html,
  });
  return res.ok;
}

export async function sendManagedPaymentConfirmedCustomerEmail(params: {
  ticketId: string;
  toEmail: string;
  toName: string;
  companyName: string;
  serviceName: string;
  amountLabel: string;
  isRecurring: boolean;
}): Promise<boolean> {
  const cfg = getResendConfig();
  if (!cfg || !params.toEmail || !params.toEmail.includes("@")) return false;

  const greeting = params.toName ? `Hi ${params.toName},` : "Hi there,";
  const subjectLine = `[${params.ticketId}] Payment confirmed — your ${params.serviceName} is queued`;
  const stepsHtml = params.isRecurring
    ? `<ol style="margin:8px 0 0;padding-left:18px;color:#111a16;font-size:13.5px;line-height:1.65;">
        <li>Within 1 business day, we will email your private upload link for your exempt customer list and any existing certificate PDFs.</li>
        <li>We will set up your company workspace, import your records, and confirm how you want buyer requests addressed.</li>
        <li>We begin collecting missing certificates, reviewing returned forms by hand, and sharing read-only access with your finance team and CPA.</li>
      </ol>`
    : `<ol style="margin:8px 0 0;padding-left:18px;color:#111a16;font-size:13.5px;line-height:1.65;">
        <li>Within 1 business day, we will email your private upload link for your exempt customer list and any existing certificate files.</li>
        <li>We review every record for missing forms, expired permits, and state mismatches (including 2027 CA and CO rules).</li>
        <li>You receive a clear gap report and ordered cleanup list ready to share with your CPA.</li>
      </ol>`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:600px;margin:0 auto;background:#f3f5ec;padding:24px 16px;">
      <div style="background:#fafbf7;border:1px solid #d5ddd0;border-radius:14px;overflow:hidden;">
        <div style="background:#193b26;color:#fafbf7;padding:20px 24px;">
          <div style="font-size:12px;color:#f0e6c8;">Payment Confirmed · ${escapeHtml(params.ticketId)}</div>
          <h2 style="margin:6px 0 0;font-size:20px;font-weight:700;color:#fafbf7;">We're on it</h2>
        </div>
        <div style="padding:22px 24px;color:#111a16;font-size:14.5px;line-height:1.62;">
          <p style="margin:0 0 12px;">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 16px;">Your payment of <strong>${escapeHtml(params.amountLabel)}</strong> for <strong>${escapeHtml(params.serviceName)}</strong> (${escapeHtml(params.companyName)}) is confirmed.</p>
          <div style="background:#fbf3d5;border:1px solid #d9b45c;border-radius:10px;padding:14px 16px;margin-bottom:16px;">
            <div style="font-size:13.5px;font-weight:700;color:#4a3505;">What happens next</div>
            ${stepsHtml}
          </div>
          <p style="margin:0;font-size:13px;color:#55665b;">Questions before we send your upload link? Reply directly to this email and keep <strong>[${escapeHtml(params.ticketId)}]</strong> in the subject.</p>
        </div>
      </div>
    </div>
  `;

  const res = await postResendEmail(cfg.apiKey, {
    from: cfg.fromHeader,
    to: [params.toEmail],
    reply_to: cfg.supportInbox,
    subject: subjectLine,
    text: `${greeting}\n\nYour payment of ${params.amountLabel} for ${params.serviceName} (${params.companyName}) is confirmed.\nReference: ${params.ticketId}\n\nWithin 1 business day, we will email your private upload link for your exempt customer list and existing certificates.\n\nReply directly to this email if you have any questions.\n\n— SaaSTaxCalc Team`,
    html,
  });
  return res.ok;
}

export async function notifyManagedPaymentFounderEmail(params: {
  ticketId: string;
  companyName: string;
  userName: string;
  userEmail: string;
  serviceName: string;
  amountLabel: string;
  eventType: string;
  paymentId?: string;
  subscriptionId?: string;
  summary: string;
}): Promise<boolean> {
  const cfg = getResendConfig();
  if (!cfg) return false;

  const deskPath = getSupportDeskPath();
  const adminUrl = deskPath ? `${cfg.siteBase}${deskPath}` : `${cfg.siteBase}/`;
  const isPaid =
    params.eventType === "payment.succeeded" ||
    params.eventType === "subscription.active" ||
    params.eventType === "subscription.renewed";
  const badge = isPaid ? "PAID MANAGED CLIENT" : `MANAGED BILLING EVENT (${params.eventType})`;
  const subjectLine = isPaid
    ? `[PAID ${params.amountLabel}] ${params.companyName} — ${params.serviceName} (${params.ticketId})`
    : `[Managed Billing] ${params.eventType}: ${params.companyName} (${params.ticketId})`;

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:620px;margin:0 auto;background:#f3f5ec;padding:20px 14px;">
      <div style="background:#fafbf7;border:1px solid #d5ddd0;border-radius:14px;overflow:hidden;">
        <div style="background:${isPaid ? "#193b26" : "#4a3505"};color:#fafbf7;padding:18px 22px;">
          <div style="font-size:12px;color:#f0e6c8;">${escapeHtml(badge)}</div>
          <h2 style="margin:6px 0 0;font-size:18px;font-weight:700;">${escapeHtml(params.companyName)} — ${escapeHtml(params.serviceName)}</h2>
        </div>
        <div style="padding:20px 22px;color:#111a16;font-size:14px;line-height:1.6;">
          <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:14px;">
            <tr><td style="padding:4px 0;color:#46574c;width:135px;">Reference</td><td style="padding:4px 0;font-weight:700;color:#193b26;">${escapeHtml(params.ticketId)}</td></tr>
            <tr><td style="padding:4px 0;color:#46574c;">Client</td><td style="padding:4px 0;font-weight:600;">${escapeHtml(params.userName)} &lt;${escapeHtml(params.userEmail)}&gt;</td></tr>
            <tr><td style="padding:4px 0;color:#46574c;">Service</td><td style="padding:4px 0;">${escapeHtml(params.serviceName)}</td></tr>
            <tr><td style="padding:4px 0;color:#46574c;">Amount</td><td style="padding:4px 0;font-weight:700;">${escapeHtml(params.amountLabel)}</td></tr>
            <tr><td style="padding:4px 0;color:#46574c;">Event</td><td style="padding:4px 0;">${escapeHtml(params.eventType)}</td></tr>
            ${params.paymentId ? `<tr><td style="padding:4px 0;color:#46574c;">Payment ID</td><td style="padding:4px 0;">${escapeHtml(params.paymentId)}</td></tr>` : ""}
            ${params.subscriptionId ? `<tr><td style="padding:4px 0;color:#46574c;">Subscription ID</td><td style="padding:4px 0;">${escapeHtml(params.subscriptionId)}</td></tr>` : ""}
          </table>
          <div style="background:#fbf3d5;border:1px solid #d9b45c;border-radius:8px;padding:12px 14px;font-size:13.5px;color:#4a3505;">${escapeHtml(params.summary)}</div>
          <p style="margin:14px 0 0;font-size:12.5px;color:#46574c;">Logged automatically on ticket <strong>${escapeHtml(params.ticketId)}</strong> in your <a href="${escapeHtml(adminUrl)}" style="color:#193b26;font-weight:700;">Support Desk</a>. Reply directly to email the client their private upload link.</p>
        </div>
      </div>
    </div>
  `;

  const res = await postResendEmail(cfg.apiKey, {
    from: cfg.fromHeader,
    to: [cfg.founderAlertInbox],
    reply_to: params.userEmail || undefined,
    subject: subjectLine,
    text: `${badge}\nReference: ${params.ticketId}\nClient: ${params.userName} <${params.userEmail}>\nCompany: ${params.companyName}\nService: ${params.serviceName}\nAmount: ${params.amountLabel}\nEvent: ${params.eventType}\n${params.paymentId ? `Payment ID: ${params.paymentId}\n` : ""}${params.subscriptionId ? `Subscription ID: ${params.subscriptionId}\n` : ""}\nSummary: ${params.summary}`,
    html,
  });
  return res.ok;
}
