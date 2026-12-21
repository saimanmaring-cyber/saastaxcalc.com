/**
 * Canonical, versioned statutory ruleset metadata for SaaSTaxCalc.com.
 * Referenced by Auditor Defense Packets, the Public Verification API (/api/v1/exemptions/check),
 * and the Compliance & Audit Readiness views.
 */

export const TAX_RULESET_VERSION = "2027.1";
export const TAX_RULESET_EFFECTIVE_DATE = "2027-01-01";
export const TAX_RULESET_PUBLISHED_AT = "2026-12-16";

export interface StateStatutoryCitation {
  stateCode: string;
  stateName: string;
  agency: string;
  statute: string;
  primaryForm: string;
  renewalRule: string;
  verificationUrl: string;
  notes: string;
}

const STATE_CITATIONS: Record<string, StateStatutoryCitation> = {
  CA: {
    stateCode: "CA",
    stateName: "California",
    agency: "California Department of Tax and Fee Administration (CDTFA)",
    statute: "Cal. Rev. & Tax. Code §6010.15 (SB 122, eff. Jan 1, 2027); §6421; §6451.8 ($5M Direct-Pay)",
    primaryForm: "CDTFA-230 (General Resale) / CDTFA Direct Payment Permit",
    renewalRule: "Blanket certificate valid until revoked; verify active CDTFA Seller's Permit.",
    verificationUrl: "https://onlineservices.cdtfa.ca.gov/_/#1",
    notes: "Remote SaaS taxable Jan 1, 2027 under SB 122. Single-buyer $5M+ SaaS threshold shifts tax to buyer via Direct Payment Permit.",
  },
  CO: {
    stateCode: "CO",
    stateName: "Colorado",
    agency: "Colorado Department of Revenue (CDOR)",
    statute: "C.R.S. §39-26-102(15)(c) (HB 26-1223, eff. Jan 1, 2027); §39-26-704",
    primaryForm: "CO DR 0563 / DR 5002 / Executed Negotiable License Agreement",
    renewalRule: "Standard resale/exemption certificates or signed MSA for negotiated enterprise licenses.",
    verificationUrl: "https://www.colorado.gov/revenueonline/_/",
    notes: "HB 26-1223 taxes non-negotiated SaaS Jan 1, 2027; individually negotiated signed agreements qualify for state exemption (home-rule cities vary).",
  },
  TX: {
    stateCode: "TX",
    stateName: "Texas",
    agency: "Texas Comptroller of Public Accounts",
    statute: "Tex. Tax Code §151.0101(a)(5) (Data Processing, 80% taxable); §151.151",
    primaryForm: "TX 01-339 (Texas Sales and Use Tax Resale/Exemption Certificate)",
    renewalRule: "Blanket certificate valid if accepted in good faith with active TX Taxpayer ID.",
    verificationUrl: "https://mycpa.cpa.state.tx.us/coa/",
    notes: "SaaS treated as taxable data processing (20% statutory exemption unless full resale/exemption applies).",
  },
  NY: {
    stateCode: "NY",
    stateName: "New York",
    agency: "New York State Department of Taxation and Finance",
    statute: "N.Y. Tax Law §1105(a), §1101(b)(6) (Prewritten Software); TB-ST-128",
    primaryForm: "NY ST-120 (Resale) / ST-119.1 (Exempt Org) / ST-121",
    renewalRule: "Collect within 90 days of transaction; retain for 3+ years after last exempt sale.",
    verificationUrl: "https://www8.tax.ny.gov/STLR/stlrHome",
    notes: "Prewritten SaaS is taxable; MPU allocation requires documented user-location breakdown.",
  },
  WA: {
    stateCode: "WA",
    stateName: "Washington",
    agency: "Washington State Department of Revenue",
    statute: "RCW 82.04.050(6)(c) (Remote Access Software); RCW 82.04.192",
    primaryForm: "WA Reseller Permit / Digital Products & Remote Access Software Exemption Certificate",
    renewalRule: "WA Reseller Permits expire every 24–48 months; re-verify before expiration.",
    verificationUrl: "https://secure.dor.wa.gov/gteunauth/_/",
    notes: "Requires active WA Reseller Permit or MPU (Multiple Points of Use) certificate for multi-state allocation.",
  },
  IL: {
    stateCode: "IL",
    stateName: "Illinois",
    agency: "Illinois Department of Revenue (IDOR)",
    statute: "35 ILCS 120/2-5; 86 Ill. Adm. Code §130.1935 (Chicago Lease Tax 11%)",
    primaryForm: "IL CRT-61 (Certificate of Resale)",
    renewalRule: "Verify active IL Account ID; update every 3 years as audit best practice.",
    verificationUrl: "https://mytax.illinois.gov/_/",
    notes: "Statewide SaaS generally exempt if 5-part license test met; Chicago Personal Property Lease Transaction Tax applies locally.",
  },
  MA: {
    stateCode: "MA",
    stateName: "Massachusetts",
    agency: "Massachusetts Department of Revenue (DOR)",
    statute: "M.G.L. c. 64H, §1, §6; 830 CMR 64H.1.3 (Computer Industry Services)",
    primaryForm: "MA Form ST-4 (Resale) / ST-5 (Exempt) / MPU Certificate",
    renewalRule: "Good-faith acceptance; retain signed certificate and MPU allocation workpapers.",
    verificationUrl: "https://mtc.dor.state.ma.us/mtc/_/",
    notes: "SaaS taxable; Multiple Points of Use (MPU) allocation permitted when documented at purchase.",
  },
  PA: {
    stateCode: "PA",
    stateName: "Pennsylvania",
    agency: "Pennsylvania Department of Revenue",
    statute: "72 P.S. §7201(m) (Canned Software); 61 Pa. Code §32.2",
    primaryForm: "PA REV-1220 (Pennsylvania Exemption Certificate)",
    renewalRule: "Blanket REV-1220 valid until revoked; re-validate on material account changes.",
    verificationUrl: "https://mypath.pa.gov/_/",
    notes: "Canned/SaaS software taxable at 6% state (+1% Allegheny / +2% Philadelphia).",
  },
};

export function getStateTaxCitation(
  stateCode: string,
  exemptionType?: string
): StateStatutoryCitation {
  const code = (stateCode || "US").trim().toUpperCase();
  const matched = STATE_CITATIONS[code];
  if (matched) return matched;

  return {
    stateCode: code,
    stateName: code,
    agency: `${code} Department of Revenue`,
    statute:
      exemptionType === "ca_direct_pay_5m"
        ? "Cal. Rev. & Tax. Code §6010.15 / §6451.8 (SB 122)"
        : exemptionType === "co_negotiated_msa"
          ? "C.R.S. §39-26-102(15)(c) (HB 26-1223)"
          : `${code} State Sales & Use Tax Exemption Statute (Good-Faith Acceptance)`,
    primaryForm: "SSTGB Form F0003 / MTC Uniform Sales & Use Tax Certificate / State Form",
    renewalRule: "Retain signed, dated certificate with valid Tax ID; re-verify at expiration.",
    verificationUrl: "https://www.streamlinedsalestax.org/",
    notes: "Evaluated under SaaSTaxCalc Ruleset 2027.1 (good-faith completeness, signature, tax ID, and expiration checks).",
  };
}
