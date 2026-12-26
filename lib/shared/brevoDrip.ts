/**
 * Brevo Opt-In Contact Sync & 5-Email Drip Sequence (Day 0, 2, 5, 9, 14).
 *
 * Used by:
 * - POST /api/readiness-check/ (when marketingOptIn === true)
 * - POST /api/subscribe/ (inline blog & landing checklist forms)
 * - POST /api/subscribe/unsubscribe/ (syncs opt-outs so unsubscribed users never receive follow-ups)
 *
 * How it works:
 * 1. When BREVO_API_KEY is configured, every opted-in lead is upserted into Brevo Contacts
 *    and added to BREVO_LIST_ID (so any Brevo Automation workflow triggers immediately).
 * 2. When BREVO_DIRECT_DRIP_ENABLED=true, the server also schedules the 4 follow-up emails
 *    (Day 2, Day 5, Day 9, Day 14 — since Day 0 is delivered immediately by the route) via
 *    Brevo's transactional /v3/smtp/email `scheduledAt` API. Keeping this flag opt-in prevents
 *    duplicate emails if a Brevo Automation workflow is already active on the same list.
 */

const BREVO_API = "https://api.brevo.com/v3";
const TIMEOUT_MS = 10000;
const SUPPORT_EMAIL = "support@saastaxcalc.com";

export interface BrevoDripStep {
  day: 0 | 2 | 5 | 9 | 14;
  id: string;
  subject: string;
  previewText: string;
  buildBody: (ctx: {
    firstName: string;
    origin: string;
    unsubscribeUrl: string;
  }) => { html: string; text: string };
}

function esc(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function wrapDripEmailHtml(params: {
  title: string;
  paragraphs: string[];
  ctaLabel: string;
  ctaUrl: string;
  secondaryLabel?: string;
  secondaryUrl?: string;
  unsubscribeUrl: string;
}): string {
  const { title, paragraphs, ctaLabel, ctaUrl, secondaryLabel, secondaryUrl, unsubscribeUrl } = params;
  const bodyHtml = paragraphs
    .map((p) => `<p style="margin:0 0 14px;font-size:14.5px;line-height:1.6;color:#27352C;">${p}</p>`)
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(title)}</title>
</head>
<body style="margin:0;padding:0;background:#F4F6F0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#142119;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6F0;padding:24px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#FFFFFF;border:1px solid #DCE3D6;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#17221A;padding:20px 26px;">
              <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#B8C9B8;font-weight:700;">SaaSTaxCalc.com</div>
              <h1 style="margin:6px 0 0;font-size:19px;line-height:1.3;color:#FFFFFF;font-weight:700;">${esc(title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 26px 18px;">
              ${bodyHtml}
              <div style="margin:20px 0 6px;">
                <a href="${esc(ctaUrl)}" style="display:inline-block;background:#193B26;color:#FFFFFF;text-decoration:none;padding:11px 18px;border-radius:8px;font-size:14px;font-weight:700;">${esc(ctaLabel)} &rarr;</a>
                ${
                  secondaryLabel && secondaryUrl
                    ? `<a href="${esc(secondaryUrl)}" style="display:inline-block;margin-left:8px;background:#F3F5EC;color:#111A16;border:1px solid #C4D0BC;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:13.5px;font-weight:700;">${esc(secondaryLabel)}</a>`
                    : ""
                }
              </div>
            </td>
          </tr>
          <tr>
            <td style="background:#FAFBF8;border-top:1px solid #E5EBE0;padding:14px 26px;font-size:12px;line-height:1.5;color:#66786D;">
              You opted in to 2027 sales tax &amp; exemption certificate updates at saastaxcalc.com.
              Reply to <a href="mailto:${SUPPORT_EMAIL}" style="color:#4E6455;">${SUPPORT_EMAIL}</a> or
              <a href="${esc(unsubscribeUrl)}" style="color:#4E6455;text-decoration:underline;">unsubscribe in one click</a>.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

/**
 * 5-Email Opt-In Drip Schedule (Day 0, 2, 5, 9, 14).
 * Day 0 is delivered immediately by /api/readiness-check/ or /api/subscribe/.
 * Days 2, 5, 9, and 14 are scheduled when BREVO_DIRECT_DRIP_ENABLED=true (or mirrored in Brevo Automation).
 */
export const BREVO_5_EMAIL_DRIP: BrevoDripStep[] = [
  {
    day: 0,
    id: "day0_guide_delivery",
    subject: "Your 2027 SaaS sales tax checklist + The US Exemption Certificate Playbook (14-page PDF)",
    previewText: "Your PDF playbook and six deadline items before January 1, 2027.",
    buildBody: ({ firstName, origin, unsubscribeUrl }) => {
      const pdfUrl = `${origin}/The_US_Exemption_Certificate_Playbook.pdf`;
      const checkUrl = `${origin}/readiness-check/`;
      const greeting = firstName ? `Hi ${esc(firstName)},` : "Hi there,";
      return {
        html: wrapDripEmailHtml({
          title: "Your 2027 checklist and 14-page PDF playbook",
          paragraphs: [
            greeting,
            "Your copy of The US Exemption Certificate Playbook (14-page PDF) is ready. Keep it handy as California SB 122 and Colorado HB 26-1223 take effect on January 1, 2027.",
            "Start with the three items that trigger most B2B audit assessments: missing buyer signatures, expired annual certificates like Florida Form DR-13, and exempt flags in Stripe Tax with no PDF on file.",
          ],
          ctaLabel: "Download 14-Page Playbook (PDF)",
          ctaUrl: pdfUrl,
          secondaryLabel: "Run 2-Min Readiness Check",
          secondaryUrl: checkUrl,
          unsubscribeUrl,
        }),
        text: [
          firstName ? `Hi ${firstName},` : "Hi there,",
          "",
          "Your copy of The US Exemption Certificate Playbook (14-page PDF) is ready.",
          `Download PDF: ${pdfUrl}`,
          `Run 2-Min Readiness Check: ${checkUrl}`,
          "",
          `Unsubscribe: ${unsubscribeUrl}`,
        ].join("\n"),
      };
    },
  },
  {
    day: 2,
    id: "day2_stripe_tax_gap",
    subject: "Why a Stripe Tax 'exempt' flag will not pass a state audit",
    previewText: "What Stripe Tax handles vs. what auditors ask for.",
    buildBody: ({ firstName, origin, unsubscribeUrl }) => {
      const guideUrl = `${origin}/stripe-tax-exemption-certificates/`;
      const tryUrl = `${origin}/try/`;
      const greeting = firstName ? `Hi ${esc(firstName)},` : "Hi there,";
      return {
        html: wrapDripEmailHtml({
          title: "The Stripe Tax exemption certificate gap",
          paragraphs: [
            greeting,
            "A common mistake we see in B2B SaaS finance teams is flipping a customer to tax-exempt in Stripe Tax and moving on. When a state auditor reviews your zero-tax invoices two years later, a billing flag does not count as proof.",
            "Auditors ask for a signed, dated state form (such as California CDTFA-230, Florida Form DR-13, or SSTGB F0003) that matches the buyer's legal name and tax ID. Stripe Tax calculates rates well, but it does not validate your certificates or chase buyers before annual renewals expire.",
            "We put together a short breakdown showing how to pair Stripe Tax with a simple certificate workflow—no enterprise contract needed.",
          ],
          ctaLabel: "Read the Stripe Tax Certificate Guide",
          ctaUrl: guideUrl,
          secondaryLabel: "Try Live Sandbox",
          secondaryUrl: tryUrl,
          unsubscribeUrl,
        }),
        text: [
          firstName ? `Hi ${firstName},` : "Hi there,",
          "",
          "Flipping a customer to tax-exempt in Stripe Tax stops tax from being charged, but auditors still require a signed, dated state certificate on file.",
          "",
          `Read the Stripe Tax Exemption Certificates guide: ${guideUrl}`,
          `Try the no-login sandbox: ${tryUrl}`,
          "",
          `Unsubscribe: ${unsubscribeUrl}`,
        ].join("\n"),
      };
    },
  },
  {
    day: 5,
    id: "day5_ca_co_fl_deadlines",
    subject: "Three state rules catching B2B SaaS teams off guard in 2027",
    previewText: "Florida DR-13 annual renewals, CA SB 122, and CO negotiated MSAs.",
    buildBody: ({ firstName, origin, unsubscribeUrl }) => {
      const flUrl = `${origin}/blog/florida-dr-13-annual-resale-certificate-2027/`;
      const caUrl = `${origin}/california-saas-sales-tax-calculator/`;
      const greeting = firstName ? `Hi ${esc(firstName)},` : "Hi there,";
      return {
        html: wrapDripEmailHtml({
          title: "Three 2027 certificate rules to check this week",
          paragraphs: [
            greeting,
            "Three state rules cause the bulk of preventable sales tax assessments for B2B SaaS teams:",
            "<strong>1. Florida Form DR-13 expires every December 31.</strong> A 2026 resale certificate is not valid for 2027 renewals—you need each Florida reseller's new 2027 DR-13 on file.",
            "<strong>2. California SB 122 taxes SaaS starting January 1, 2027.</strong> If you cross $500,000 in California sales, collect CDTFA-230 resale certificates or $5M Direct-Pay certificates before your January invoices go out.",
            "<strong>3. Colorado HB 26-1223 exempts negotiated written MSAs, not click-through terms.</strong> Keep signed enterprise agreements separate from self-serve accounts.",
          ],
          ctaLabel: "Check Your CA 2027 Tax Exposure",
          ctaUrl: caUrl,
          secondaryLabel: "Read Florida DR-13 Guide",
          secondaryUrl: flUrl,
          unsubscribeUrl,
        }),
        text: [
          firstName ? `Hi ${firstName},` : "Hi there,",
          "",
          "Three 2027 certificate rules to check this week:",
          "1. Florida Form DR-13 expires every December 31.",
          "2. California SB 122 taxes SaaS starting Jan 1, 2027 ($500K nexus / $5M direct-pay).",
          "3. Colorado HB 26-1223 exempts individually negotiated written MSAs, not clickwrap terms.",
          "",
          `California 2027 Calculator: ${caUrl}`,
          `Florida DR-13 Guide: ${flUrl}`,
          "",
          `Unsubscribe: ${unsubscribeUrl}`,
        ].join("\n"),
      };
    },
  },
  {
    day: 9,
    id: "day9_self_serve_vs_avalara",
    subject: "Collecting certificates without an enterprise sales call",
    previewText: "Zero-login buyer upload links vs. $8K–$15K/yr legacy contracts.",
    buildBody: ({ firstName, origin, unsubscribeUrl }) => {
      const avUrl = `${origin}/avalara-certcapture-alternative/`;
      const signupUrl = "https://app.saastaxcalc.com/signup/?plan=starter";
      const greeting = firstName ? `Hi ${esc(firstName)},` : "Hi there,";
      return {
        html: wrapDripEmailHtml({
          title: "Collect buyer certificates in 2 minutes—no buyer login",
          paragraphs: [
            greeting,
            "Most B2B buyers ignore certificate requests because enterprise portals force them to create a username and password just to upload one PDF.",
            "With SaaSTaxCalc ECM, you send a direct upload link. Your buyer opens it, fills or uploads their state form, signs in under two minutes, and you get automated 60/30/7-day renewal reminders and 1-click state-sorted audit ZIP exports.",
            "Plans are published month-to-month starting at $29/mo (up to 100 active certificates) with a 14-day free trial and no credit card required.",
          ],
          ctaLabel: "Start 14-Day Free Trial",
          ctaUrl: signupUrl,
          secondaryLabel: "Compare vs. Avalara CertCapture",
          secondaryUrl: avUrl,
          unsubscribeUrl,
        }),
        text: [
          firstName ? `Hi ${firstName},` : "Hi there,",
          "",
          "With SaaSTaxCalc ECM, buyers upload or sign their exemption certificate from a single link with no account creation.",
          "Plans start at $29/mo with a 14-day free trial (no card required).",
          "",
          `Start 14-Day Free Trial: ${signupUrl}`,
          `Compare vs. Avalara CertCapture: ${avUrl}`,
          "",
          `Unsubscribe: ${unsubscribeUrl}`,
        ].join("\n"),
      };
    },
  },
  {
    day: 14,
    id: "day14_managed_service_offer",
    subject: "Want us to audit your certificate folder for you?",
    previewText: "$299 one-time Audit-Risk Scan or $399/mo Managed Service.",
    buildBody: ({ firstName, origin, unsubscribeUrl }) => {
      const scanUrl = `${origin}/managed-intake/?service=scan`;
      const managedUrl = `${origin}/managed-intake/?service=managed`;
      const greeting = firstName ? `Hi ${esc(firstName)},` : "Hi there,";
      return {
        html: wrapDripEmailHtml({
          title: "Hand off your exemption certificate backlog",
          paragraphs: [
            greeting,
            "If your team would rather skip setting up software and chasing customers yourself, we offer two done-for-you options:",
            "<strong>Audit-Risk Scan ($299 one-time):</strong> Send us your exempt customer list and current PDF folder. We flag missing signatures, expired permits, and wrong state forms and send back a clear fix list.",
            "<strong>Managed Certificate Service ($399/mo):</strong> We handle buyer outreach, document completeness checks, annual renewal reminders, and state-sorted audit folders every month.",
            "Requesting scope is free and takes under two minutes—reply directly to this email if you have a quick question.",
          ],
          ctaLabel: "Request $299 Audit-Risk Scan",
          ctaUrl: scanUrl,
          secondaryLabel: "Explore $399/mo Managed Service",
          secondaryUrl: managedUrl,
          unsubscribeUrl,
        }),
        text: [
          firstName ? `Hi ${firstName},` : "Hi there,",
          "",
          "Rather hand off your exemption certificate cleanup?",
          "- Audit-Risk Scan ($299 one-time): Full review of your exempt customer list and existing PDFs.",
          "- Managed Certificate Service ($399/mo): Ongoing buyer outreach, validation, renewal tracking, and audit ZIP folders.",
          "",
          `Request $299 Scan: ${scanUrl}`,
          `Start $399/mo Managed Service: ${managedUrl}`,
          "",
          `Unsubscribe: ${unsubscribeUrl}`,
        ].join("\n"),
      };
    },
  },
];

export interface BrevoSyncResult {
  configured: boolean;
  contactSynced: boolean;
  dripScheduledCount: number;
}

/**
 * Syncs an opted-in lead to Brevo Contacts (adding to BREVO_LIST_ID) and, when
 * BREVO_DIRECT_DRIP_ENABLED=true, schedules follow-up Emails 2–5 (Days 2, 5, 9, 14)
 * via Brevo's transactional scheduledAt endpoint.
 */
export async function enrollLeadInBrevoDrip(params: {
  email: string;
  firstName?: string;
  companyName?: string;
  source: string;
  readinessScore?: number;
  riskLevel?: string;
  origin: string;
  unsubscribeUrl: string;
}): Promise<BrevoSyncResult> {
  const apiKey = (process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) {
    return { configured: false, contactSynced: false, dripScheduledCount: 0 };
  }

  const listIdRaw = (process.env.BREVO_LIST_ID || "").trim();
  const listId = listIdRaw && /^\d+$/.test(listIdRaw) ? Number(listIdRaw) : null;
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || SUPPORT_EMAIL).trim();
  const senderName = (process.env.BREVO_SENDER_NAME || "SaaSTaxCalc").trim();
  const directDripEnabled =
    (process.env.BREVO_DIRECT_DRIP_ENABLED || "").trim().toLowerCase() === "true";

  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
    "api-key": apiKey,
  };

  let contactSynced = false;
  try {
    const attributes: Record<string, string | number | boolean> = {
      SOURCE: params.source.slice(0, 80),
      DRIP_OPT_IN: true,
    };
    if (params.firstName?.trim()) attributes.FIRSTNAME = params.firstName.trim().slice(0, 80);
    if (params.companyName?.trim()) attributes.COMPANY = params.companyName.trim().slice(0, 120);
    if (typeof params.readinessScore === "number") attributes.READINESS_SCORE = params.readinessScore;
    if (params.riskLevel?.trim()) attributes.RISK_LEVEL = params.riskLevel.trim().slice(0, 40);

    const contactPayload: Record<string, unknown> = {
      email: params.email,
      attributes,
      updateEnabled: true,
      emailBlacklisted: false,
    };
    if (listId !== null) {
      contactPayload.listIds = [listId];
    }

    const res = await fetch(`${BREVO_API}/contacts`, {
      method: "POST",
      headers,
      body: JSON.stringify(contactPayload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    contactSynced = res.ok || res.status === 204;
  } catch {
    contactSynced = false;
  }

  let dripScheduledCount = 0;
  if (directDripEnabled) {
    const followUpSteps = BREVO_5_EMAIL_DRIP.filter((step) => step.day > 0);
    const nowMs = Date.now();
    const firstName = (params.firstName || "").trim().split(/\s+/)[0] || "";

    const results = await Promise.all(
      followUpSteps.map(async (step) => {
        try {
          const scheduledAt = new Date(nowMs + step.day * 24 * 60 * 60 * 1000).toISOString();
          const { html, text } = step.buildBody({
            firstName,
            origin: params.origin,
            unsubscribeUrl: params.unsubscribeUrl,
          });
          const sendRes = await fetch(`${BREVO_API}/smtp/email`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              sender: { name: senderName, email: senderEmail },
              to: [{ email: params.email, ...(firstName ? { name: firstName } : {}) }],
              replyTo: { email: SUPPORT_EMAIL, name: senderName },
              subject: step.subject,
              htmlContent: html,
              textContent: text,
              scheduledAt,
              tags: ["optin_drip", step.id, params.source.slice(0, 40)],
              headers: {
                "List-Unsubscribe": `<${params.unsubscribeUrl}>, <mailto:${SUPPORT_EMAIL}?subject=unsubscribe>`,
              },
            }),
            signal: AbortSignal.timeout(TIMEOUT_MS),
          });
          return sendRes.ok;
        } catch {
          return false;
        }
      })
    );
    dripScheduledCount = results.filter(Boolean).length;
  }

  return {
    configured: true,
    contactSynced,
    dripScheduledCount,
  };
}

/**
 * Marks a contact as unsubscribed/blacklisted in Brevo so they stop receiving drip emails.
 */
export async function unsubscribeBrevoContact(email: string): Promise<boolean> {
  const apiKey = (process.env.BREVO_API_KEY || "").trim();
  if (!apiKey) return false;

  try {
    const res = await fetch(`${BREVO_API}/contacts/${encodeURIComponent(email)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "api-key": apiKey,
      },
      body: JSON.stringify({ emailBlacklisted: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.ok || res.status === 204 || res.status === 404;
  } catch {
    return false;
  }
}
