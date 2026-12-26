import { NextResponse } from "next/server";
import { generatePlaybookPdf } from "@/lib/tax/playbookPdfGenerator";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { addAudienceContact, findDeadlineAudienceId, getAudienceContactState } from "@/lib/shared/resendAudience";
import { resolveFrom } from "@/lib/shared/resendFrom";
import {
  buildOneClickUnsubscribeUrl,
  buildUnsubscribePageUrl,
  normalizeSubscriberEmail,
  subscriberRateKey,
} from "@/lib/shared/subscribeTokens";
import { enrollLeadInBrevoDrip } from "@/lib/shared/brevoDrip";

export const dynamic = "force-dynamic";

const DEFAULT_FROM = "SaaSTaxCalc <support@saastaxcalc.com>";
const SUPPORT_EMAIL = "support@saastaxcalc.com";
/** Checklist emails one address may be sent per day, no matter who submits the form. */
const MAX_EMAILS_PER_ADDRESS_PER_DAY = 10;

interface SubscribeBody {
  email?: string;
  source?: string;
}

function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const CHECKLIST_ITEMS: Array<{ title: string; detail: string }> = [
  {
    title: "Classify every product line.",
    detail: "Prewritten software and SaaS are taxable in both states; custom software stays exempt.",
  },
  {
    title: "Test economic nexus.",
    detail: "$500,000 in California sales, $100,000 in Colorado retail sales.",
  },
  {
    title: "Collect exemption certificates before January.",
    detail: "A missing certificate is an assessment, not a paperwork gap.",
  },
  {
    title: "Check the Colorado negotiated-license carve-out.",
    detail: "Only individually bargained, signed agreements qualify — click-through terms do not.",
  },
  {
    title: "Review multi-year contracts",
    detail: "that span January 1, 2027, along with your tax gross-up language.",
  },
  {
    title: "Store signature dates.",
    detail: "An undated certificate is treated as no certificate during an audit.",
  },
];

function checklistHtml(
  playbookUrl: string,
  tryUrl: string,
  checkUrl: string,
  trialUrl: string,
  unsubscribeUrl: string
): string {
  const rowsHtml = CHECKLIST_ITEMS.map(
    (item, idx) => `
      <tr>
        <td style="padding:0 0 14px 0;vertical-align:top;width:34px;">
          <div style="width:24px;height:24px;line-height:24px;text-align:center;border-radius:6px;background:#EEF3EA;border:1px solid #D4DFCD;color:#17221A;font-size:12px;font-weight:700;">${idx + 1}</div>
        </td>
        <td style="padding:0 0 14px 8px;vertical-align:top;font-size:14.5px;line-height:1.55;color:#27352C;">
          <strong style="color:#142119;">${esc(item.title)}</strong> ${esc(item.detail)}
        </td>
      </tr>`
  ).join("");

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Your 2027 SaaS sales tax deadline checklist</title>
</head>
<body style="margin:0;padding:0;background:#F4F6F0;font-family:system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#142119;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F6F0;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #DCE3D6;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="background:#17221A;padding:28px 30px 24px;">
              <div style="font-size:11px;letter-spacing:0.09em;text-transform:uppercase;color:#B8C9B8;font-weight:700;margin:0 0 8px;">
                SaaSTaxCalc.com &middot; January 1, 2027 Deadline
              </div>
              <h1 style="margin:0 0 8px;font-size:22px;line-height:1.25;font-weight:700;color:#FFFFFF;">
                Your 2027 SaaS sales tax deadline checklist
              </h1>
              <p style="margin:0;font-size:14px;line-height:1.5;color:#DCE5DC;">
                California SB 122 and Colorado HB 26-1223 both take effect January 1, 2027. Attached is the 50-state exemption certificate guide PDF.
              </p>
            </td>
          </tr>

          <tr>
            <td style="padding:26px 30px 8px;">
              <div style="font-size:12px;letter-spacing:0.06em;text-transform:uppercase;color:#4E6455;font-weight:700;margin:0 0 14px;">
                Six things to finish before your January invoices go out
              </div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${rowsHtml}
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:6px 30px 18px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F9F4;border:1px solid #DCE3D6;border-left:4px solid #2C5C43;border-radius:8px;">
                <tr>
                  <td style="padding:14px 16px;">
                    <div style="font-size:13.5px;font-weight:700;color:#17221A;margin:0 0 4px;">
                      Attached: The US Exemption Certificate Playbook (14-page PDF)
                    </div>
                    <div style="font-size:13px;line-height:1.5;color:#4E6455;">
                      State-by-state certificate rules, form numbers (CDTFA-230, DR 5002, ST-120, SSTGB F0003), and renewal timelines.
                      If your mail client stripped the attachment, <a href="${esc(playbookUrl)}" style="color:#1C5D3F;font-weight:600;text-decoration:underline;">download the PDF here</a>.
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:4px 30px 26px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F2F6EE;border:1px solid #CDD8C5;border-radius:10px;">
                <tr>
                  <td style="padding:20px 22px;">
                    <div style="font-size:16px;font-weight:700;color:#17221A;margin:0 0 6px;">
                      Collect, validate, and track certificates in one place
                    </div>
                    <p style="margin:0 0 16px;font-size:13.5px;line-height:1.5;color:#425549;">
                      Buyers sign CDTFA-230, DR 5002, ST-120, or SSTGB F0003 from a link without creating an account. Try the live workspace first or start your trial right away.
                    </p>
                    <table role="presentation" cellpadding="0" cellspacing="0">
                      <tr>
                        <td style="padding:0 10px 10px 0;">
                          <a href="${esc(trialUrl)}" style="display:inline-block;background:#17221A;color:#FFFFFF;text-decoration:none;padding:11px 18px;border-radius:8px;font-size:14px;font-weight:700;">Start 14-day free trial &rarr;</a>
                        </td>
                        <td style="padding:0 0 10px 0;">
                          <a href="${esc(tryUrl)}" style="display:inline-block;background:#FFFFFF;color:#17221A;border:1px solid #B8C6B0;text-decoration:none;padding:10px 18px;border-radius:8px;font-size:14px;font-weight:700;">Try live demo &rarr;</a>
                        </td>
                      </tr>
                    </table>
                    <div style="font-size:12.5px;color:#55685C;margin:4px 0 0;">
                      No card required &middot; $29/mo after the trial &middot; cancel in one click.
                    </div>
                  </td>
                </tr>
              </table>
              <p style="margin:14px 0 0;font-size:13px;color:#4E6455;">
                Want to check your 2027 exposure first? <a href="${esc(checkUrl)}" style="color:#1C5D3F;font-weight:600;text-decoration:underline;">Take the free 2-minute audit-risk score &rarr;</a>
              </p>
            </td>
          </tr>

          <tr>
            <td style="background:#FAFBF8;border-top:1px solid #E5EBE0;padding:16px 30px;font-size:12px;line-height:1.5;color:#66786D;">
              You are receiving this because the 2027 deadline checklist was requested for this address at saastaxcalc.com.
              Questions? Reply to <a href="mailto:${SUPPORT_EMAIL}" style="color:#4E6455;">${SUPPORT_EMAIL}</a> or
              <a href="${esc(unsubscribeUrl)}" style="color:#4E6455;text-decoration:underline;">unsubscribe here</a>.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();
}

function checklistText(
  playbookUrl: string,
  tryUrl: string,
  checkUrl: string,
  trialUrl: string,
  unsubscribeUrl: string
): string {
  return [
    "Your 2027 SaaS sales tax deadline checklist",
    "",
    "California SB 122 and Colorado HB 26-1223 both take effect January 1, 2027.",
    "Six things to finish before your January invoices go out:",
    "",
    ...CHECKLIST_ITEMS.map((item, idx) => `${idx + 1}. ${item.title} ${item.detail}`),
    "",
    "Attached: The US Exemption Certificate Playbook (14-page PDF)",
    `Download link: ${playbookUrl}`,
    "",
    "Collect, validate, and track certificates in one place:",
    `Start 14-day free trial: ${trialUrl}`,
    `Try live demo (no signup): ${tryUrl}`,
    "No card required. $29/mo after the trial. Cancel in one click.",
    "",
    `Take the free 2-minute audit-risk score: ${checkUrl}`,
    "",
    "You are receiving this because the 2027 deadline checklist was requested for this address at saastaxcalc.com.",
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n");
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitDistributed(`subscribe:${ip}`, 8, 60 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Too many requests. Please wait ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: SubscribeBody = {};
  try {
    body = (await req.json()) as SubscribeBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  const email = normalizeSubscriberEmail(body.email);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid work email address." },
      { status: 400 }
    );
  }
  const source =
    String(body.source || "blog")
      .replace(/[^a-zA-Z0-9:_-]/g, "")
      .slice(0, 80) || "blog";

  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (!resendKey) {
    return NextResponse.json(
      { ok: false, error: "Email signup is temporarily unavailable. Please use the readiness check instead." },
      { status: 503 }
    );
  }

  // Cap how often any one address can be emailed, whoever is submitting the form and from
  // whatever network, so the form cannot be used to flood someone else's inbox. The response is
  // the same as a normal success so the form does not reveal anything about the address.
  const perAddress = await checkRateLimitDistributed(
    `subscribe_addr:${subscriberRateKey(email)}`,
    MAX_EMAILS_PER_ADDRESS_PER_DAY,
    24 * 60 * 60 * 1000
  );
  if (!perAddress.allowed) {
    return NextResponse.json({ ok: true, audienceJoined: false });
  }

  // A display name with no address is accepted by Resend (HTTP 200) but cannot
  // be delivered, so require a real address or use the verified sender.
  const from = resolveFrom(process.env.RESEND_FROM_EMAIL, DEFAULT_FROM);
  const origin = (process.env.NEXT_PUBLIC_APP_URL || "https://saastaxcalc.com").replace(/\/$/, "");

  // 1) Add to the deadline-list audience (best effort — never block the email on it).
  //    An address that unsubscribed earlier is NOT silently re-subscribed.
  let audienceJoined = false;
  try {
    const audienceId = await findDeadlineAudienceId(resendKey, true);
    if (audienceId) {
      const state = await getAudienceContactState(resendKey, audienceId, email);
      if (state === "subscribed") {
        audienceJoined = true;
      } else if (state !== "unsubscribed") {
        audienceJoined = await addAudienceContact(resendKey, audienceId, email, source);
      }
    }
  } catch {
    audienceJoined = false;
  }

  // 2) Enroll in Brevo 5-email opt-in drip (Day 0, 2, 5, 9, 14; best effort — never blocks Day-0 email).
  const unsubscribePageUrl = buildUnsubscribePageUrl(origin, email);
  const oneClickUrl = buildOneClickUnsubscribeUrl(origin, email);
  let brevoSynced = false;
  let brevoDripScheduled = 0;
  try {
    const brevoRes = await enrollLeadInBrevoDrip({
      email,
      source,
      origin,
      unsubscribeUrl: unsubscribePageUrl,
    });
    brevoSynced = brevoRes.contactSynced;
    brevoDripScheduled = brevoRes.dripScheduledCount;
  } catch {
    brevoSynced = false;
    brevoDripScheduled = 0;
  }

  // 3) Send the Day-0 checklist + Field Guide PDF attachment. If this fails, the request fails.
  const playbookUrl = `${origin}/The_US_Exemption_Certificate_Playbook.pdf`;
  const campaign = "utm_source=checklist_email&utm_medium=email&utm_campaign=2027_checklist";
  const tryUrl = `${origin}/try/?${campaign}`;
  const checkUrl = `${origin}/readiness-check/?${campaign}`;
  const trialUrl = `${origin}/exemptions/signup/?plan=starter&${campaign}`;

  let attachments: Array<{ filename: string; content: string }> = [];
  try {
    const playbookBytes = await generatePlaybookPdf();
    attachments = [
      {
        filename: "The_US_Exemption_Certificate_Playbook.pdf",
        content: Buffer.from(playbookBytes).toString("base64"),
      },
    ];
  } catch {
    attachments = [];
  }

  try {
    const sendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendKey}` },
      body: JSON.stringify({
        from,
        to: [email],
        reply_to: SUPPORT_EMAIL,
        subject: "Your 2027 SaaS sales tax deadline checklist + 14-Page Playbook (PDF)",
        html: checklistHtml(playbookUrl, tryUrl, checkUrl, trialUrl, unsubscribePageUrl),
        text: checklistText(playbookUrl, tryUrl, checkUrl, trialUrl, unsubscribePageUrl),
        ...(attachments.length > 0 ? { attachments } : {}),
        // RFC 8058 one-click unsubscribe: mail apps show their own "Unsubscribe" button
        headers: {
          "List-Unsubscribe": `<${oneClickUrl}>, <mailto:${SUPPORT_EMAIL}?subject=unsubscribe>`,
          "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!sendRes.ok) {
      return NextResponse.json(
        { ok: false, error: "We could not send the checklist. Please try again in a minute." },
        { status: 502 }
      );
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "We could not send the checklist. Please try again in a minute." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, audienceJoined, brevoSynced, brevoDripScheduled });
}
