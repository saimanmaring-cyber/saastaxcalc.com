import { NextResponse } from "next/server";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import {
  escapeReadinessHtml,
  evaluateReadiness,
  PAIN_POINT_SOLUTIONS,
  ReadinessAnswers,
  ReadinessResult,
  syncLeadToResend,
} from "@/lib/tax/readinessHelper";
import {
  addAudienceContact,
  findDeadlineAudienceId,
  getAudienceContactState,
} from "@/lib/shared/resendAudience";
import { resolveFrom } from "@/lib/shared/resendFrom";
import {
  buildOneClickUnsubscribeUrl,
  buildUnsubscribePageUrl,
} from "@/lib/shared/subscribeTokens";
import { enrollLeadInBrevoDrip } from "@/lib/shared/brevoDrip";
import { generateAuditReportPdf } from "@/lib/tax/readinessPdfGenerator";
import { generatePlaybookPdf } from "@/lib/tax/playbookPdfGenerator";

const VALID_STATES_FOCUS = new Set<ReadinessAnswers["statesFocus"]>(["ca", "co", "both", "unsure"]);
const VALID_CA_REVENUE = new Set<ReadinessAnswers["caRevenue"]>([
  "under_100k",
  "100k_500k",
  "over_500k",
  "over_5m",
]);
const VALID_CO_REVENUE = new Set<ReadinessAnswers["coRevenue"]>(["none", "under_100k", "over_100k"]);
const VALID_CUSTOMER_MIX = new Set<ReadinessAnswers["customerMix"]>(["b2b_only", "mixed", "b2c"]);
const VALID_CONTRACT_TYPE = new Set<ReadinessAnswers["contractType"]>([
  "clickwrap",
  "negotiated_msa",
  "reseller_channel",
]);
const VALID_CERT_STATUS = new Set<ReadinessAnswers["certStatus"]>(["none", "scattered", "automated"]);
const VALID_PAIN_POINTS = new Set(Object.keys(PAIN_POINT_SOLUTIONS));

const DEFAULT_ANSWERS: ReadinessAnswers = {
  statesFocus: "both",
  caRevenue: "under_100k",
  coRevenue: "under_100k",
  customerMix: "b2b_only",
  contractType: "clickwrap",
  certStatus: "none",
};

const SUPPORT_EMAIL = "support@saastaxcalc.com";

function validateAnswers(raw: unknown): ReadinessAnswers | null {
  if (raw === undefined) return DEFAULT_ANSWERS;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    !VALID_STATES_FOCUS.has(obj.statesFocus as ReadinessAnswers["statesFocus"]) ||
    !VALID_CA_REVENUE.has(obj.caRevenue as ReadinessAnswers["caRevenue"]) ||
    !VALID_CO_REVENUE.has(obj.coRevenue as ReadinessAnswers["coRevenue"]) ||
    !VALID_CUSTOMER_MIX.has(obj.customerMix as ReadinessAnswers["customerMix"]) ||
    !VALID_CONTRACT_TYPE.has(obj.contractType as ReadinessAnswers["contractType"]) ||
    !VALID_CERT_STATUS.has(obj.certStatus as ReadinessAnswers["certStatus"])
  ) {
    return null;
  }
  const painPoints = Array.isArray(obj.painPoints)
    ? obj.painPoints.filter((p): p is string => typeof p === "string" && VALID_PAIN_POINTS.has(p))
    : undefined;
  return {
    statesFocus: obj.statesFocus as ReadinessAnswers["statesFocus"],
    caRevenue: obj.caRevenue as ReadinessAnswers["caRevenue"],
    coRevenue: obj.coRevenue as ReadinessAnswers["coRevenue"],
    customerMix: obj.customerMix as ReadinessAnswers["customerMix"],
    contractType: obj.contractType as ReadinessAnswers["contractType"],
    certStatus: obj.certStatus as ReadinessAnswers["certStatus"],
    painPoints,
  };
}

function buildReportEmailHtml(params: {
  fullName: string;
  companyName: string;
  result: ReadinessResult;
  trialUrl: string;
  tryUrl: string;
  unsubscribeUrl: string;
}): string {
  const { fullName, companyName, result, trialUrl, tryUrl, unsubscribeUrl } = params;
  const greetingName = escapeReadinessHtml(fullName || "there");
  const companyBadge = companyName ? ` for ${escapeReadinessHtml(companyName)}` : "";
  const riskColor =
    result.riskLevel === "Low Risk"
      ? "#166534"
      : result.riskLevel === "Moderate Risk"
      ? "#b45309"
      : "#991b1b";

  const actionItemsHtml = result.actionSteps
    .map((step) => `<li style="margin-bottom:8px;color:#334155;">${escapeReadinessHtml(step)}</li>`)
    .join("");

  return `
  <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;max-width:600px;margin:0 auto;color:#111a16;line-height:1.6;background:#ffffff;border:1px solid #e0e6dc;border-radius:12px;overflow:hidden;">
    <div style="background:#17221a;color:#ffffff;padding:24px 28px;">
      <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;color:#b8c9b8;font-weight:700;">SaaSTaxCalc.com</div>
      <h1 style="margin:6px 0 4px;font-size:22px;line-height:1.25;">Your 2027 Tax Readiness Report${companyBadge}</h1>
      <p style="margin:0;font-size:14px;color:#dce5dc;">Attached: your custom Audit Report PDF &amp; The US Exemption Certificate Playbook (14-page PDF).</p>
    </div>
    <div style="padding:24px 28px;">
      <p style="margin:0 0 16px;">Hi ${greetingName},</p>
      <p style="margin:0 0 18px;color:#334155;">${escapeReadinessHtml(result.headline)}</p>

      <div style="background:#f6f8f1;border:1px solid #dce2d5;border-radius:10px;padding:18px;margin-bottom:20px;">
        <div style="font-size:13px;color:#556358;font-weight:600;">Overall Readiness Score</div>
        <div style="font-size:34px;font-weight:800;color:#111a16;line-height:1.15;margin:4px 0;">
          ${result.score}<span style="font-size:18px;color:#64748b;font-weight:600;">/100</span>
          <span style="display:inline-block;margin-left:10px;font-size:12px;font-weight:700;color:${riskColor};vertical-align:middle;">${escapeReadinessHtml(result.riskLevel)}</span>
        </div>
        <div style="font-size:13px;color:#334155;margin-top:10px;">
          <strong>Nexus Exposure:</strong> ${result.pillars.nexus}/100 &nbsp;&middot;&nbsp;
          <strong>Exemption Defense:</strong> ${result.pillars.exemption}/100 &nbsp;&middot;&nbsp;
          <strong>Audit Readiness:</strong> ${result.pillars.audit}/100
        </div>
        <div style="font-size:13px;color:#334155;margin-top:8px;">
          <strong>California (SB 122):</strong> ${escapeReadinessHtml(result.caStatus)}<br/>
          <strong>Colorado (HB 26-1223):</strong> ${escapeReadinessHtml(result.coStatus)}
        </div>
      </div>

      <h3 style="margin:0 0 10px;font-size:15px;color:#17221a;">Priority Actions Before January 1, 2027</h3>
      <ol style="padding-left:20px;margin:0 0 22px;">${actionItemsHtml}</ol>

      <div style="margin:0 0 18px;">
        <a href="${escapeReadinessHtml(trialUrl)}" style="display:inline-block;background:#17221a;color:#ffffff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:700;font-size:14px;margin-right:8px;">Start 14-Day Free Trial &rarr;</a>
        <a href="${escapeReadinessHtml(tryUrl)}" style="display:inline-block;background:#ffffff;color:#17221a;border:1px solid #cbd5c8;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:700;font-size:14px;">Try It Yourself &rarr;</a>
      </div>

      <hr style="border:none;border-top:1px solid #e2e8e0;margin:20px 0;" />
      <p style="font-size:12px;color:#64748b;margin:0;">
        You received this report because it was requested at saastaxcalc.com.
        <a href="${escapeReadinessHtml(unsubscribeUrl)}" style="color:#64748b;text-decoration:underline;">Unsubscribe from 2027 deadline updates</a>.
      </p>
    </div>
  </div>`.trim();
}

function buildReportEmailText(params: {
  fullName: string;
  companyName: string;
  result: ReadinessResult;
  trialUrl: string;
  tryUrl: string;
  unsubscribeUrl: string;
}): string {
  const { fullName, companyName, result, trialUrl, tryUrl, unsubscribeUrl } = params;
  return [
    `Your 2027 Tax Readiness Report${companyName ? ` for ${companyName}` : ""}`,
    "",
    `Hi ${fullName || "there"},`,
    result.headline,
    "",
    `Overall Score: ${result.score}/100 (${result.riskLevel})`,
    `Nexus Exposure: ${result.pillars.nexus}/100 | Exemption Defense: ${result.pillars.exemption}/100 | Audit Readiness: ${result.pillars.audit}/100`,
    `California (SB 122): ${result.caStatus}`,
    `Colorado (HB 26-1223): ${result.coStatus}`,
    "",
    "Priority Actions Before January 1, 2027:",
    ...result.actionSteps.map((s, i) => `${i + 1}. ${s}`),
    "",
    "Attached: Your custom Audit Report PDF and The US Exemption Certificate Playbook (14-page PDF).",
    "",
    `Start 14-Day Free Trial: ${trialUrl}`,
    `Try It Yourself (Live Sandbox): ${tryUrl}`,
    "",
    `Unsubscribe from deadline updates: ${unsubscribeUrl}`,
  ].join("\n");
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitDistributed(`readiness:${ip}`, 15, 60 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Too many requests. Please wait ${rl.retryAfterSec}s.` },
      { status: 429 }
    );
  }

  let body: {
    email?: string;
    fullName?: string;
    companyName?: string;
    marketingOptIn?: boolean;
    answers?: ReadinessAnswers;
  } = {};

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  const email = (body.email || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json(
      { ok: false, error: "Please enter a valid work email address." },
      { status: 400 }
    );
  }

  const fullName = (body.fullName || "").trim();
  const companyName = (body.companyName || "").trim();
  const marketingOptIn = body.marketingOptIn === true;
  const answers = validateAnswers(body.answers);
  if (!answers) {
    return NextResponse.json(
      { ok: false, error: "Invalid readiness assessment answers." },
      { status: 400 }
    );
  }

  const result = evaluateReadiness(answers);
  const origin = (process.env.NEXT_PUBLIC_APP_URL || "https://saastaxcalc.com").replace(/\/$/, "");
  const unsubscribeUrl = buildUnsubscribePageUrl(origin, email);
  const oneClickUrl = buildOneClickUnsubscribeUrl(origin, email);
  const resendKey = (process.env.RESEND_API_KEY || "").trim();

  let resendSynced = false;
  let marketingSynced = false;
  let emailSent = false;
  let brevoSynced = false;
  let brevoDripScheduled = 0;

  // Enroll opted-in leads into the 5-email Brevo opt-in drip (Day 0, 2, 5, 9, 14)
  if (marketingOptIn) {
    try {
      const brevoRes = await enrollLeadInBrevoDrip({
        email,
        firstName: fullName,
        companyName,
        source: "readiness_check",
        readinessScore: result.score,
        riskLevel: result.riskLevel,
        origin,
        unsubscribeUrl,
      });
      brevoSynced = brevoRes.contactSynced;
      brevoDripScheduled = brevoRes.dripScheduledCount;
    } catch {
      brevoSynced = false;
      brevoDripScheduled = 0;
    }
  }

  if (resendKey) {
    const syncRes = await syncLeadToResend({
      resendKey,
      email,
      fullName,
      companyName,
      score: result.score,
      riskLevel: result.riskLevel,
      marketingOptIn,
    });
    resendSynced = syncRes.ok;

    // Also add opted-in leads to the 2027 Deadline Marketing Audience without overriding prior unsubscribes
    if (marketingOptIn) {
      try {
        const deadlineAudId = await findDeadlineAudienceId(resendKey, true);
        if (deadlineAudId) {
          const state = await getAudienceContactState(resendKey, deadlineAudId, email);
          if (state === "subscribed") {
            marketingSynced = true;
          } else if (state !== "unsubscribed") {
            marketingSynced = await addAudienceContact(
              resendKey,
              deadlineAudId,
              email,
              "readiness_check"
            );
          }
        }
      } catch {
        marketingSynced = false;
      }
    }

    // Automatically generate both PDFs and email them to the user
    try {
      const from = resolveFrom(process.env.RESEND_FROM_EMAIL);
      const trialUrl = `${origin}/exemptions/signup/?plan=${result.recommendedPlan}`;
      const tryUrl = `${origin}/try/`;

      const [auditBytes, playbookBytes] = await Promise.all([
        generateAuditReportPdf({
          fullName,
          companyName,
          email,
          answers: { ...answers, painPoints: answers.painPoints || [] },
          result,
          downloadDate: new Date(),
        }),
        generatePlaybookPdf(),
      ]);

      const slug = (companyName || fullName || "SaaSTaxCalc")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 28) || "SaaSTaxCalc";

      const sendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from,
          to: [email],
          reply_to: SUPPORT_EMAIL,
          subject: `Your 2027 Tax Readiness Report (${result.score}/100) + 14-Page Playbook`,
          html: buildReportEmailHtml({
            fullName,
            companyName,
            result,
            trialUrl,
            tryUrl,
            unsubscribeUrl,
          }),
          text: buildReportEmailText({
            fullName,
            companyName,
            result,
            trialUrl,
            tryUrl,
            unsubscribeUrl,
          }),
          attachments: [
            {
              filename: `${slug}-2027-Audit-Report.pdf`,
              content: Buffer.from(auditBytes).toString("base64"),
            },
            {
              filename: "The_US_Exemption_Certificate_Playbook.pdf",
              content: Buffer.from(playbookBytes).toString("base64"),
            },
          ],
          headers: {
            "List-Unsubscribe": `<${oneClickUrl}>, <mailto:${SUPPORT_EMAIL}?subject=unsubscribe>`,
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
          },
        }),
        signal: AbortSignal.timeout(15000),
      });
      emailSent = sendRes.ok;
    } catch {
      emailSent = false;
    }
  }

  return NextResponse.json({
    ok: true,
    resendSynced,
    marketingSynced,
    brevoSynced,
    brevoDripScheduled,
    emailSent,
    result,
  });
}
