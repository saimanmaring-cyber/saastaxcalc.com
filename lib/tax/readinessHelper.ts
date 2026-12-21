export interface ReadinessAnswers {
  statesFocus: "ca" | "co" | "both" | "unsure";
  caRevenue: "under_100k" | "100k_500k" | "over_500k" | "over_5m";
  coRevenue: "none" | "under_100k" | "over_100k";
  customerMix: "b2b_only" | "mixed" | "b2c";
  contractType: "clickwrap" | "negotiated_msa" | "reseller_channel";
  certStatus: "none" | "scattered" | "automated";
  painPoints?: string[];
}

export interface PainSolutionItem {
  id: string;
  painLabel: string;
  howWeSolve: string;
  featureTag: string;
}

export interface ReadinessResult {
  score: number;
  riskLevel: "Low Risk" | "Moderate Risk" | "High Audit Exposure";
  pillars: {
    nexus: number;
    exemption: number;
    audit: number;
  };
  caStatus: string;
  coStatus: string;
  headline: string;
  findings: string[];
  actionSteps: string[];
  painSolutions: PainSolutionItem[];
  recommendedPlan: "starter" | "growth" | "firm";
}

export const PAIN_POINT_SOLUTIONS: Record<string, PainSolutionItem> = {
  chasing_buyers: {
    id: "chasing_buyers",
    painLabel: "Chasing customers over email for signed forms",
    howWeSolve:
      "Send a branded 1-click magic upload link—your buyer signs or uploads their official state PDF in 45 seconds with zero account creation or password.",
    featureTag: "1-Click Magic Buyer Portal",
  },
  avalara_cost: {
    id: "avalara_cost",
    painLabel: "Paying $8K–$15K/yr to legacy vendors like Avalara",
    howWeSolve:
      "Get self-serve certificate collection, renewal reminders, and Audit ZIP exports from $29–$149/month with no sales calls, no onboarding fees, and no 20–40% renewal hikes.",
    featureTag: "Transparent $29–$149/mo Pricing",
  },
  scattered_pdfs: {
    id: "scattered_pdfs",
    painLabel: "Certificates scattered in Drive or inboxes with missed renewals",
    howWeSolve:
      "Centralize every PDF in one searchable library with automatic 60, 30, and 7-day renewal emails sent to buyers before statutory certificates expire.",
    featureTag: "Automated 60/30/7-Day Renewals",
  },
  new_2027_laws: {
    id: "new_2027_laws",
    painLabel: "Navigating 2027 CA SB 122 ($5M Direct-Pay) & CO Negotiated MSAs",
    howWeSolve:
      "Built specifically for January 1, 2027—pre-configured workflows for California CDTFA-230, $5M Direct-Pay Permits (CDTFA-400-DP), Colorado DR 5002, and signed Negotiated MSAs.",
    featureTag: "2027 CA & CO Native Templates",
  },
  audit_scramble: {
    id: "audit_scramble",
    painLabel: "Scrambling to pull PDFs & Tax IDs when a state auditor knocks",
    howWeSolve:
      "Export a state-filtered package of available documents and a CSV ledger. Review tax IDs and source records separately; an export does not establish legal validity or completeness.",
    featureTag: "1-Click Audit-Ready ZIP Export",
  },
};

export function escapeReadinessHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function evaluateReadiness(a: ReadinessAnswers): ReadinessResult {
  let nexus = 78;
  let exemption = 55;
  let audit = 45;
  const findings: string[] = [];
  const actionSteps: string[] = [];

  let caStatus = "Below $500K CA Nexus";
  if (a.caRevenue === "over_5m") {
    caStatus = "Review California Direct-Pay Conditions";
    nexus -= 26;
    findings.push(
      "California SB 122: The entered amount is above $5,000,000, but this screen does not verify qualifying receipts, the crossing transaction, insurer treatment, sourcing, or purchaser documentation. Review the current law and CDTFA guidance before changing collection."
    );
    actionSteps.push("Review the purchaser-issued Use Tax Direct Payment Exemption Certificate and any separate permit requirements for the transaction that crosses the threshold.");
  } else if (a.caRevenue === "over_500k") {
    caStatus = "California Nexus Triggered ($500K+)";
    nexus -= 32;
    findings.push(
      "California SB 122 ($500K+ entered): qualifying prewritten software may be taxable from Jan 1, 2027. This simplified screen does not determine nexus, taxability, sourcing, or exemptions; confirm the address-specific rate and transaction facts with CDTFA guidance."
    );
    actionSteps.push("Register for a California Seller's Permit with CDTFA and verify every exempt CA account has a signed CDTFA-230.");
  } else if (a.caRevenue === "100k_500k") {
    caStatus = "Approaching $500K CA Threshold";
    nexus -= 10;
    findings.push(
      "California SB 122 ($100K–$500K): Below California's $500,000 nexus threshold today, but trailing 12-month growth should be tracked quarterly."
    );
  } else {
    caStatus = "Below $500K CA Threshold";
    nexus += 12;
  }

  let coStatus = "Below $100K CO Nexus";
  if (a.coRevenue === "over_100k") {
    if (a.contractType === "negotiated_msa") {
      coStatus = "CO Nexus Active · Negotiated MSA Eligible";
      nexus -= 14;
      exemption += 12;
      findings.push(
        "Colorado HB 26-1223 ($100K+ exceeded): Individually negotiated, signed MSAs can qualify for Colorado's statutory software exemption when countersigned contracts are archived."
      );
      actionSteps.push("Archive countersigned Colorado MSAs alongside Form DR 5002 in an audit-ready archive.");
    } else {
      coStatus = "Colorado Nexus Triggered ($100K+)";
      nexus -= 24;
      findings.push(
        "Colorado HB 26-1223 ($100K+ entered): qualifying software may be taxable from Jan 1, 2027. This simplified screen does not determine nexus, agreement eligibility, local home-rule treatment, or the address-specific rate."
      );
      actionSteps.push("Register via Colorado SUTS and collect Form DR 5002 from any tax-exempt Colorado buyers.");
    }
  } else if (a.coRevenue === "under_100k") {
    coStatus = "Monitoring $100K CO Threshold";
    nexus -= 4;
  } else {
    nexus += 8;
  }

  if (a.customerMix === "b2b_only" || a.customerMix === "mixed") {
    if (a.certStatus === "automated") {
      exemption += 35;
      audit += 44;
      findings.push(
        "Certificate Hub: Automated collection and expiration alerts keep your B2B exemption documentation audit-ready."
      );
    } else if (a.certStatus === "scattered") {
      exemption -= 8;
      audit -= 6;
      findings.push(
        "Scattered Certificate Risk: PDFs stored across inboxes or shared folders frequently miss authorized signatures, valid state Tax IDs, or renewal dates."
      );
      actionSteps.push("Bulk-import existing PDFs into one library and validate signatures and state Tax IDs before Q1 2027.");
    } else {
      exemption -= 28;
      audit -= 25;
      findings.push(
        "Unprotected B2B Exemptions: Marking a customer tax-exempt in billing without a signed state certificate leaves you liable for back-taxes plus 10–25% penalties in an audit."
      );
      actionSteps.push("Send 1-click upload links to all tax-exempt, resale, and nonprofit customers immediately.");
    }
  } else {
    exemption += 15;
    audit += a.certStatus === "automated" ? 30 : 10;
    actionSteps.push("Verify destination tax calculation rates for all California & Colorado B2C invoices.");
  }

  if (a.contractType === "reseller_channel") {
    actionSteps.push("Collect MTC Uniform Resale Certificates or Form CDTFA-230 from every reseller and MSP partner.");
  }

  if (actionSteps.length === 0) {
    actionSteps.push("Review California ($500K) and Colorado ($100K) nexus totals each quarter.");
  }

  nexus = Math.max(15, Math.min(98, nexus));
  exemption = Math.max(15, Math.min(98, exemption));
  audit = Math.max(15, Math.min(98, audit));
  const score = Math.round(nexus * 0.3 + exemption * 0.35 + audit * 0.35);

  const riskLevel: ReadinessResult["riskLevel"] =
    score >= 75 ? "Low Risk" : score >= 48 ? "Moderate Risk" : "High Audit Exposure";

  const headline =
    riskLevel === "Low Risk"
      ? "Solid foundation for January 1, 2027 — keep renewals and state thresholds monitored."
      : riskLevel === "Moderate Risk"
      ? "A few clear gaps to tighten up before January 1, 2027 enforcement begins."
      : "Immediate exposure: missing signed certificates put your 2027 B2B revenue at audit risk.";

  const selectedPains = (a.painPoints || []).filter((id) => Boolean(PAIN_POINT_SOLUTIONS[id]));
  const painSolutions: PainSolutionItem[] =
    selectedPains.length > 0
      ? selectedPains.map((id) => PAIN_POINT_SOLUTIONS[id])
      : [PAIN_POINT_SOLUTIONS.chasing_buyers, PAIN_POINT_SOLUTIONS.new_2027_laws, PAIN_POINT_SOLUTIONS.audit_scramble];

  const recommendedPlan: "starter" | "growth" | "firm" =
    a.caRevenue === "over_5m" || selectedPains.includes("avalara_cost")
      ? "growth"
      : a.caRevenue === "over_500k" || a.coRevenue === "over_100k"
      ? "growth"
      : "starter";

  return {
    score,
    riskLevel,
    pillars: { nexus, exemption, audit },
    caStatus,
    coStatus,
    headline,
    findings,
    actionSteps,
    painSolutions,
    recommendedPlan,
  };
}

export async function syncLeadToResend(params: {
  resendKey: string;
  email: string;
  fullName: string;
  companyName: string;
  score: number;
  riskLevel: string;
  marketingOptIn: boolean;
}): Promise<{ ok: boolean; audienceId?: string }> {
  const hdrs = new Headers({ "Content-Type": "application/json" });
  hdrs.set("Authorization", ["Bearer", params.resendKey].join(" "));
  try {
    const listRes = await fetch("https://api.resend.com/audiences", { headers: hdrs, cache: "no-store" });
    let audienceId: string | undefined;
    if (listRes.ok) {
      const listJson = (await listRes.json()) as { data?: Array<{ id: string; name: string }> };
      const audiences = Array.isArray(listJson.data) ? listJson.data : [];
      const targetName = "2027 Readiness Assessment Leads";
      const match = audiences.find((a) => a.name === targetName);
      if (match) {
        audienceId = match.id;
      } else {
        const createRes = await fetch("https://api.resend.com/audiences", {
          method: "POST",
          headers: hdrs,
          body: JSON.stringify({ name: targetName }),
        });
        if (createRes.ok) {
          const created = (await createRes.json()) as { id?: string };
          audienceId = created.id;
        } else {
          audienceId = audiences[0]?.id;
        }
      }
    }
    if (!audienceId) return { ok: false };

    const firstName = params.fullName || params.companyName || params.email.split("@")[0];
    const lastName = `${params.companyName ? `${params.companyName} · ` : ""}${params.score}/100 (${params.riskLevel})`;

    const cRes = await fetch(
      `https://api.resend.com/audiences/${encodeURIComponent(audienceId)}/contacts`,
      {
        method: "POST",
        headers: hdrs,
        body: JSON.stringify({
          email: params.email,
          first_name: firstName.slice(0, 80),
          last_name: lastName.slice(0, 120),
          unsubscribed: !params.marketingOptIn,
        }),
      }
    );
    return { ok: cRes.ok, audienceId };
  } catch {
    return { ok: false };
  }
}

export async function syncTryLeadToResend(params: {
  resendKey: string;
  email: string;
}): Promise<{ ok: boolean; audienceId?: string }> {
  const hdrs = new Headers({ "Content-Type": "application/json" });
  hdrs.set("Authorization", ["Bearer", params.resendKey].join(" "));
  try {
    let audienceId = (
      process.env.RESEND_TRY_AUDIENCE_ID ||
      process.env.RESEND_AUDIENCE_ID ||
      ""
    ).trim() || undefined;

    if (!audienceId) {
      const listRes = await fetch("https://api.resend.com/audiences", {
        headers: hdrs,
        cache: "no-store",
      });
      if (listRes.ok) {
        const listJson = (await listRes.json()) as {
          data?: Array<{ id: string; name: string }>;
        };
        const audiences = Array.isArray(listJson.data) ? listJson.data : [];
        const targetName = "Try-It Demo Leads";
        const match = audiences.find((a) => a.name === targetName);
        if (match) {
          audienceId = match.id;
        } else {
          const createRes = await fetch("https://api.resend.com/audiences", {
            method: "POST",
            headers: hdrs,
            body: JSON.stringify({ name: targetName }),
          });
          if (createRes.ok) {
            const created = (await createRes.json()) as { id?: string };
            audienceId = created.id;
          } else {
            audienceId = audiences[0]?.id;
          }
        }
      }
    }

    if (!audienceId) return { ok: false };

    const firstName = (params.email.split("@")[0] || "Visitor").slice(0, 80);
    const cRes = await fetch(
      `https://api.resend.com/audiences/${encodeURIComponent(audienceId)}/contacts`,
      {
        method: "POST",
        headers: hdrs,
        body: JSON.stringify({
          email: params.email,
          first_name: firstName,
          last_name: "Try-It Demo",
          unsubscribed: false,
        }),
      }
    );
    return { ok: cRes.ok, audienceId };
  } catch {
    return { ok: false };
  }
}

export async function listResendLeads(resendKey: string): Promise<
  Array<{
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    audienceName: string;
    unsubscribed: boolean;
    createdAt: string;
  }>
> {
  const hdrs = new Headers();
  hdrs.set("Authorization", ["Bearer", resendKey].join(" "));
  try {
    const audRes = await fetch("https://api.resend.com/audiences", { headers: hdrs, cache: "no-store" });
    if (!audRes.ok) return [];
    const audJson = (await audRes.json()) as { data?: Array<{ id: string; name: string }> };
    const audiences = Array.isArray(audJson.data) ? audJson.data : [];
    const allContacts: Array<{
      id: string;
      email: string;
      firstName: string;
      lastName: string;
      audienceName: string;
      unsubscribed: boolean;
      createdAt: string;
    }> = [];

    for (const aud of audiences) {
      const cRes = await fetch(
        `https://api.resend.com/audiences/${encodeURIComponent(aud.id)}/contacts`,
        { headers: hdrs, cache: "no-store" }
      );
      if (!cRes.ok) continue;
      const cJson = (await cRes.json()) as {
        data?: Array<{
          id: string;
          email: string;
          first_name?: string;
          last_name?: string;
          unsubscribed?: boolean;
          created_at?: string;
        }>;
      };
      for (const c of cJson.data || []) {
        allContacts.push({
          id: String(c.id),
          email: String(c.email || ""),
          firstName: String(c.first_name || ""),
          lastName: String(c.last_name || ""),
          audienceName: aud.name,
          unsubscribed: Boolean(c.unsubscribed),
          createdAt: String(c.created_at || ""),
        });
      }
    }
    return allContacts.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  } catch {
    return [];
  }
}
