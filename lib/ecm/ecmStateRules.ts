import {
  EcmCertificate,
  EcmCustomer,
  EcmExemptionType,
  EcmFormFamily,
  EXEMPTION_TYPE_LABELS,
  getCustomerAllStates,
  getCustomerCertificates,
  NOMAD_NO_TAX_STATES,
  StateAcceptanceEvaluation,
} from "@/lib/ecm/ecmTypes";

export type SubmissionMode = "upload_only" | "esign_or_upload";

export interface StateComplianceRule {
  submissionMode: SubmissionMode;
  officialFormName: string;
  requiresSignature: boolean;
  requiresExpiry: boolean;
  issuerNote?: string;
}

export interface StateVerifyInfo {
  label: string;
  url: string;
}

/** 24 Streamlined Sales Tax (SST) full (23) + associate (TN) member states */
export const SST_STATES = new Set([
  "AR", "GA", "IN", "IA", "KS", "KY", "MI", "MN", "NE", "NV", "NJ", "NC",
  "ND", "OH", "OK", "RI", "SD", "TN", "UT", "VT", "WA", "WV", "WI", "WY",
]);

export function isSstState(stateCode: string): boolean {
  return SST_STATES.has((stateCode || "").toUpperCase().trim());
}

export function isNoSalesTaxState(stateCode: string): boolean {
  return NOMAD_NO_TAX_STATES.includes((stateCode || "").toUpperCase().trim());
}

/** Full 50-state + DC name-to-code lookup for zero-mismatch CSV normalization */
const STATE_NAME_TO_CODE: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA",
  colorado: "CO", connecticut: "CT", delaware: "DE", "district of columbia": "DC",
  "washington dc": "DC", "washington d.c.": "DC", florida: "FL", georgia: "GA",
  hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA",
  kansas: "KS", kentucky: "KY", louisiana: "LA", maine: "ME", maryland: "MD",
  massachusetts: "MA", michigan: "MI", minnesota: "MN", mississippi: "MS",
  missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV",
  "new hampshire": "NH", "new jersey": "NJ", "new mexico": "NM",
  "new york": "NY", "north carolina": "NC", "north dakota": "ND", ohio: "OH",
  oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI",
  "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX",
  utah: "UT", vermont: "VT", virginia: "VA", washington: "WA",
  "west virginia": "WV", wisconsin: "WI", wyoming: "WY",
};

const VALID_STATE_CODES = new Set(Object.values(STATE_NAME_TO_CODE));

/**
 * Normalizes messy ERP / Stripe state strings ("California", "Calif.", "New York", "tx")
 * into canonical 2-letter US state codes ("CA", "NY", "TX"), or returns "" if invalid.
 */
export function normalizeUsStateCode(raw: string): string {
  const cleaned = (raw || "").trim();
  if (!cleaned) return "";
  const upper = cleaned.toUpperCase();
  if (upper.length === 2 && VALID_STATE_CODES.has(upper)) return upper;
  const lower = cleaned.toLowerCase().replace(/\./g, "").replace(/\s+/g, " ");
  if (STATE_NAME_TO_CODE[lower]) return STATE_NAME_TO_CODE[lower];
  if (lower.startsWith("calif")) return "CA";
  if (lower.startsWith("mass")) return "MA";
  if (lower.startsWith("penn")) return "PA";
  if (lower.startsWith("tex")) return "TX";
  if (lower.startsWith("fla")) return "FL";
  if (lower.startsWith("wash")) return "WA";
  return "";
}

/**
 * Official US state Department of Revenue permit / certificate lookup portals.
 * States without online lookup portals return null so the UI displays "Good-faith / phone verify".
 */
const STATE_VERIFY_PORTALS: Record<string, StateVerifyInfo> = {
  AL: { label: "My Alabama Taxes", url: "https://myalabamataxes.alabama.gov/" },
  AZ: { label: "Verify on AZTaxes", url: "https://aztaxes.gov/" },
  AR: { label: "Verify on AR ATAP", url: "https://atap.arkansas.gov/" },
  CA: { label: "Verify on CA CDTFA", url: "https://cdtfa.ca.gov/services/" },
  CO: { label: "CO Revenue Online", url: "https://www.colorado.gov/revenueonline/" },
  CT: { label: "CT License Lookup", url: "https://www.elicense.ct.gov/" },
  DC: { label: "Verify on MyTax.DC", url: "https://mytax.dc.gov/" },
  FL: { label: "Verify on FL DOR", url: "https://floridarevenue.com/taxes/certificates" },
  GA: { label: "Georgia Tax Center", url: "https://gtc.dor.ga.gov/" },
  HI: { label: "Hawaii Tax Online", url: "https://hitax.hawaii.gov/" },
  ID: { label: "Idaho TAP Lookup", url: "https://idahotap.gentax.com/" },
  IL: { label: "Verify on MyTax IL", url: "https://mytax.illinois.gov/" },
  KS: { label: "KS DOR Verification", url: "https://www.kdor.ks.gov/" },
  LA: { label: "Verify on LA DOR", url: "https://revenue.louisiana.gov/Businesses" },
  ME: { label: "Maine Tax Portal", url: "https://revenue.maine.gov/" },
  MD: { label: "Maryland Tax Connect", url: "https://interactive.marylandtaxes.gov/" },
  MA: { label: "MassTaxConnect", url: "https://mtc.dor.state.ma.us/" },
  MS: { label: "MS DOR TAP Lookup", url: "https://tap.dor.ms.gov/" },
  NM: { label: "Verify on NM TAP", url: "https://tap.state.nm.us/Tap/_/" },
  NY: { label: "NY Tax Verification", url: "https://www.tax.ny.gov/bus/st/stidx.htm" },
  NC: { label: "NC DOR Registry", url: "https://www.ncdor.gov/" },
  OH: { label: "Ohio Active Vendors", url: "https://tax.ohio.gov/" },
  OK: { label: "OK Tax Commission", url: "https://oktap.tax.ok.gov/" },
  TN: { label: "TN TNTAP Lookup", url: "https://tntap.tn.gov/" },
  TX: { label: "Verify on TX Comptroller", url: "https://comptroller.texas.gov/taxes/sales/taxpayer-search.php" },
  WA: { label: "Verify on WA DOR", url: "https://secure.dor.wa.gov/gteunauth/?Link=Lookup" },
  WI: { label: "WI My Tax Account", url: "https://tap.revenue.wi.gov/" },
};

export function getStateVerifyInfo(stateCode: string): StateVerifyInfo | null {
  const st = (stateCode || "").toUpperCase().trim();
  return STATE_VERIFY_PORTALS[st] || null;
}

const NON_SST_RESALE_FORMS: Record<string, string> = {
  AL: "Alabama Sales Tax Exemption Certificate (Form STE-1)",
  AK: "Local Municipal Exemption (ARSSTC — No Statewide Tax)",
  AZ: "Arizona TPT Exemption Certificate (Form 5000)",
  CO: "Colorado Sales Tax Exemption Certificate (DR 5002)",
  CT: "Connecticut Sales and Use Tax Resale Certificate",
  DC: "D.C. Certificate of Resale (Form OTR-368)",
  HI: "Hawaii Resale Certificate (General Form 1)",
  ID: "Idaho Resale / Exemption Certificate (Form ST-101)",
  ME: "Maine Provisional / Annual Resale Certificate",
  MD: "Maryland Blanket Resale Certificate",
  MA: "Massachusetts Resale Certificate (Form ST-4)",
  MO: "Missouri Sales & Use Tax Exemption (Form 149)",
  SC: "South Carolina Resale Certificate (Form ST-8A)",
  VA: "Virginia Certificate of Exemption (Form ST-10)",
};

const SST_LOCAL_FORM_NOTES: Record<string, string> = {
  GA: "SST Form F0003 / GA Form ST-5",
  MI: "SST Form F0003 / MI Form 3372",
  MN: "SST Form F0003 / MN Form ST3",
  NE: "SST Form F0003 / NE Form 13",
  NJ: "SST Form F0003 / NJ Form ST-3",
  NC: "SST Form F0003 / NC Form E-595E",
  ND: "SST Form F0003 / ND SFN 21950",
  UT: "SST Form F0003 / UT Form TC-721",
  VT: "SST Form F0003 / VT Form S-3",
  WI: "SST Form F0003 / WI Form S-211",
};

/**
 * Deterministic State Compliance Matrix:
 * Strictly separates state-issued certificates (upload_only, no self-generated PDF)
 * from buyer-completed certificates (esign_or_upload), and flags NOMAD no-sales-tax states.
 */
export function getStateComplianceRule(
  stateCode: string,
  exemptionType: EcmExemptionType
): StateComplianceRule {
  const st = (stateCode || "CA").toUpperCase().trim();

  if (NOMAD_NO_TAX_STATES.includes(st)) {
    return {
      submissionMode: "esign_or_upload",
      officialFormName: "None — No statewide sales tax",
      requiresSignature: false,
      requiresExpiry: false,
    };
  }

  if (exemptionType === "buyer_select") {
    return {
      submissionMode: "esign_or_upload",
      officialFormName: "Buyer Confirms in Portal",
      requiresSignature: true,
      requiresExpiry: false,
    };
  }

  // --- STATE-ISSUED CERTIFICATES (UPLOAD ONLY — CANNOT BE SELF-GENERATED) ---
  if (st === "FL") {
    if (exemptionType === "resale") {
      return {
        submissionMode: "upload_only",
        officialFormName: "Florida Annual Resale Certificate (Form DR-13)",
        requiresSignature: false,
        requiresExpiry: true,
        issuerNote:
          "Florida issues Form DR-13 directly through the Florida Department of Revenue (valid through Dec 31 each year; no buyer signature required). Download your current-year PDF from FL DOR eServices and upload it below.",
      };
    }
    if (exemptionType === "nonprofit" || exemptionType === "government") {
      return {
        submissionMode: "upload_only",
        officialFormName: "Florida Consumer's Certificate of Exemption (Form DR-14)",
        requiresSignature: false,
        requiresExpiry: true,
        issuerNote:
          "Florida issues Form DR-14 directly to approved nonprofits and government entities. Please upload your official state-issued DR-14 PDF below.",
      };
    }
  }

  if (st === "WA" && exemptionType === "resale") {
    return {
      submissionMode: "upload_only",
      officialFormName: "Washington Reseller Permit",
      requiresSignature: false,
      requiresExpiry: true,
      issuerNote:
        "Washington issues Reseller Permits directly through WA DOR (My DOR). Download your active permit PDF from dor.wa.gov and upload it below.",
    };
  }

  if (st === "LA" && exemptionType === "resale") {
    return {
      submissionMode: "upload_only",
      officialFormName: "Louisiana Resale Certificate (Form R-1064)",
      requiresSignature: false,
      requiresExpiry: true,
      issuerNote:
        "Louisiana requires your official state-issued resale certificate downloaded from LaTAP (Louisiana Department of Revenue). Upload your current PDF below.",
    };
  }

  if (st === "MS" && exemptionType === "resale") {
    return {
      submissionMode: "upload_only",
      officialFormName: "Mississippi Sales Tax License",
      requiresSignature: false,
      requiresExpiry: false,
      issuerNote:
        "Mississippi does not use a blank resale form—a copy of your official state-issued Mississippi Sales Tax License is required. Upload your license PDF below.",
    };
  }

  if (st === "NM" && exemptionType === "resale") {
    return {
      submissionMode: "upload_only",
      officialFormName: "New Mexico Non-Taxable Transaction Certificate (NTTC)",
      requiresSignature: false,
      requiresExpiry: false,
      issuerNote:
        "New Mexico issues NTTCs directly through the NM Taxation & Revenue TAP portal. Download your issued NTTC and upload it below.",
    };
  }

  if (st === "NY" && exemptionType === "nonprofit") {
    return {
      submissionMode: "upload_only",
      officialFormName: "NY Exempt Organization Certificate (Form ST-119.1)",
      requiresSignature: false,
      requiresExpiry: false,
      issuerNote:
        "New York requires your official Exempt Organization Certification (Form ST-119.1) bearing your NY Exempt Organization number. Upload your PDF below.",
    };
  }

  if (st === "MD" && exemptionType === "nonprofit") {
    return {
      submissionMode: "upload_only",
      officialFormName: "Maryland Sales & Use Tax Exemption Certificate",
      requiresSignature: false,
      requiresExpiry: true,
      issuerNote:
        "Maryland issues state-printed exemption certificates with an 8-digit exemption number and expiration date. Upload a copy of your official Maryland certificate below.",
    };
  }

  // --- BUYER-COMPLETED CERTIFICATES (UPLOAD EXISTING PDF OR GUIDED E-SIGN) ---
  if (st === "CA") {
    if (exemptionType === "ca_direct_pay_5m") {
      return {
        submissionMode: "esign_or_upload",
        officialFormName: "CDTFA-400-DP / Direct-Pay Permit",
        requiresSignature: true,
        requiresExpiry: false,
      };
    }
    if (exemptionType === "ca_rd_partial") {
      return {
        submissionMode: "esign_or_upload",
        officialFormName: "CDTFA-230-M (R&D Partial)",
        requiresSignature: true,
        requiresExpiry: false,
      };
    }
    if (exemptionType === "resale") {
      return {
        submissionMode: "esign_or_upload",
        officialFormName: "California Resale Certificate (CDTFA-230)",
        requiresSignature: true,
        requiresExpiry: false,
      };
    }
  }

  if (st === "TX") {
    return {
      submissionMode: "esign_or_upload",
      officialFormName:
        exemptionType === "resale"
          ? "Texas Resale Certificate (Form 01-339)"
          : "Texas Exemption Certificate (Form 01-339)",
      requiresSignature: true,
      requiresExpiry: false,
    };
  }

  if (st === "NY" && exemptionType === "resale") {
    return {
      submissionMode: "esign_or_upload",
      officialFormName: "NY Resale Certificate (Form ST-120)",
      requiresSignature: true,
      requiresExpiry: false,
    };
  }

  if (st === "IL" && exemptionType === "resale") {
    return {
      submissionMode: "esign_or_upload",
      officialFormName: "Illinois Certificate of Resale (Form CRT-61)",
      requiresSignature: true,
      requiresExpiry: false,
    };
  }

  if (st === "PA") {
    return {
      submissionMode: "esign_or_upload",
      officialFormName: "Pennsylvania Exemption Certificate (Form REV-1220)",
      requiresSignature: true,
      requiresExpiry: false,
    };
  }

  if (st === "CO" && exemptionType === "co_negotiated_msa") {
    return {
      submissionMode: "upload_only",
      officialFormName: "CO Negotiated SaaS MSA (HB 26-1223)",
      requiresSignature: true,
      requiresExpiry: false,
      issuerNote:
        "Colorado HB 26-1223 requires a copy of the individually negotiated, signed Master Services Agreement (MSA). Upload your signed MSA PDF below.",
    };
  }

  if (exemptionType === "resale" && NON_SST_RESALE_FORMS[st]) {
    return {
      submissionMode: "esign_or_upload",
      officialFormName: NON_SST_RESALE_FORMS[st],
      requiresSignature: true,
      requiresExpiry: false,
    };
  }

  if (SST_STATES.has(st)) {
    return {
      submissionMode: "esign_or_upload",
      officialFormName:
        SST_LOCAL_FORM_NOTES[st] || "SST Certificate of Exemption (Form F0003)",
      requiresSignature: true,
      requiresExpiry: false,
    };
  }

  return {
    submissionMode: "esign_or_upload",
    officialFormName:
      EXEMPTION_TYPE_LABELS[exemptionType]?.defaultForm ||
      "State Exemption Certificate / MTC Form",
    requiresSignature: true,
    requiresExpiry: false,
  };
}


export type ValidityKind =
  | "annual_dec31"
  | "fixed_years"
  | "statutory_sunset"
  | "blanket_no_expiry";

export interface StateValidityRule {
  kind: ValidityKind;
  years?: number;
  sunsetDate?: string; // YYYY-MM-DD
  shortLabel: string;
  statutoryNote: string;
}

const FIXED_YEAR_VALIDITY: Record<string, { years: number; note: string }> = {
  AL: { years: 1, note: "Alabama exemption certificates are valid for 1 year from issuance." },
  DC: { years: 1, note: "DC resale certificates are generally renewed annually." },
  LA: { years: 1, note: "Louisiana resale certificates expire 1 year from issuance." },
  IL: { years: 3, note: "Illinois recommends/requires renewing resale certificates (CRT-61) every 3 years." },
  VA: { years: 3, note: "Virginia blanket exemption certificates are typically refreshed every 3 years." },
  CT: { years: 3, note: "Connecticut resale certificates are valid for 3 years from execution." },
  WA: { years: 4, note: "Washington Reseller Permits are issued for 4 years (WAC 458-20-193)." },
  MI: { years: 4, note: "Michigan blanket exemption certificates are valid for 4 years (MCL 205.54a)." },
  WI: { years: 4, note: "Wisconsin blanket exemption certificates are refreshed on a 4-year cycle." },
  MD: { years: 5, note: "Maryland state-issued exemption certificates are valid for up to 5 years." },
  NV: { years: 5, note: "Nevada resale/exemption certificates are refreshed every 5 years." },
};

export function getStateValidityRule(
  stateCode: string,
  exemptionType: EcmExemptionType | string = "resale"
): StateValidityRule {
  const st = (stateCode || "").toUpperCase().trim();

  if (st === "FL") {
    return {
      kind: "annual_dec31",
      shortLabel: "Annual (Dec 31)",
      statutoryNote:
        "Florida Annual Resale Certificates (DR-13) expire every December 31 under Fla. Stat. §212.13.",
    };
  }

  if (st === "CA" && exemptionType === "ca_rd_partial") {
    return {
      kind: "statutory_sunset",
      sunsetDate: "2030-06-30",
      shortLabel: "Sunsets Jun 30, 2030",
      statutoryNote:
        "California Manufacturing & R&D Partial Exemption (CDTFA-230-M / Reg. 1525.4) sunsets June 30, 2030 under RTC §6377.1.",
    };
  }

  if (st === "MA" && exemptionType === "nonprofit") {
    return {
      kind: "fixed_years",
      years: 10,
      shortLabel: "Valid 10 Years",
      statutoryNote:
        "Massachusetts exempt organization certificates (ST-2) are generally valid for 10 years from issuance.",
    };
  }

  if (FIXED_YEAR_VALIDITY[st]) {
    const cfg = FIXED_YEAR_VALIDITY[st];
    return {
      kind: "fixed_years",
      years: cfg.years,
      shortLabel: `Valid ${cfg.years} ${cfg.years === 1 ? "Year" : "Years"}`,
      statutoryNote: cfg.note,
    };
  }

  if (st === "CA") {
    return {
      kind: "blanket_no_expiry",
      shortLabel: "No Fixed Expiration",
      statutoryNote:
        "California blanket resale certificates (CDTFA-230 / Reg. 1668) stay valid until revoked in writing.",
    };
  }

  if (st === "TX") {
    return {
      kind: "blanket_no_expiry",
      shortLabel: "No Fixed Expiration",
      statutoryNote:
        "Texas resale and exemption certificates (Form 01-339 / 34 TAC §3.285) stay valid until revoked.",
    };
  }

  if (st === "NY") {
    return {
      kind: "blanket_no_expiry",
      shortLabel: "No Fixed Expiration",
      statutoryNote:
        "New York blanket resale certificates (ST-120) stay valid until revoked in writing or business details change.",
    };
  }

  if (SST_STATES.has(st)) {
    return {
      kind: "blanket_no_expiry",
      shortLabel: "No Fixed Expiration",
      statutoryNote:
        "SST Certificate of Exemption (Form F0003) stays valid until revoked in writing across recurring purchases.",
    };
  }

  return {
    kind: "blanket_no_expiry",
    shortLabel: "No Fixed Expiration",
    statutoryNote:
      "Blanket exemption certificate remains valid until revoked in writing or qualifying details change.",
  };
}

function addYearsIso(baseDateStr: string, years: number): string {
  const clean = (baseDateStr || "").slice(0, 10);
  const parts = clean.split("-").map((n) => parseInt(n, 10));
  const base =
    parts.length === 3 && parts.every((n) => Number.isFinite(n))
      ? new Date(Date.UTC(parts[0] + years, parts[1] - 1, parts[2]))
      : new Date(Date.UTC(new Date().getUTCFullYear() + years, new Date().getUTCMonth(), new Date().getUTCDate()));
  return base.toISOString().slice(0, 10);
}

export function computeOfficialExpirationDate(
  stateCode: string,
  exemptionType: EcmExemptionType | string = "resale",
  signedDateIso?: string
): {
  expirationDate: string;
  displayLabel: string;
  rule: StateValidityRule;
  autoFilled: boolean;
} {
  const rule = getStateValidityRule(stateCode, exemptionType);
  const refDate =
    signedDateIso && /^\d{4}-\d{2}-\d{2}/.test(signedDateIso)
      ? signedDateIso.slice(0, 10)
      : new Date().toISOString().slice(0, 10);

  if (rule.kind === "annual_dec31") {
    const yr = refDate.slice(0, 4);
    const exp = `${yr}-12-31`;
    return { expirationDate: exp, displayLabel: exp, rule, autoFilled: true };
  }

  if (rule.kind === "statutory_sunset" && rule.sunsetDate) {
    return {
      expirationDate: rule.sunsetDate,
      displayLabel: rule.sunsetDate,
      rule,
      autoFilled: true,
    };
  }

  if (rule.kind === "fixed_years" && rule.years) {
    const exp = addYearsIso(refDate, rule.years);
    return { expirationDate: exp, displayLabel: exp, rule, autoFilled: true };
  }

  return {
    expirationDate: "",
    displayLabel: "No Expiration (Valid Until Revoked)",
    rule,
    autoFilled: false,
  };
}

export function formatCertificateValidity(
  expirationDate: string | undefined | null,
  stateCode: string,
  exemptionType?: EcmExemptionType | string
): { primary: string; note: string; resolvedDate: string } {
  const rule = getStateValidityRule(stateCode, exemptionType);
  const cleanExp = (expirationDate || "").trim();
  if (cleanExp && /^\d{4}-\d{2}-\d{2}$/.test(cleanExp)) {
    return { primary: cleanExp, note: rule.shortLabel, resolvedDate: cleanExp };
  }
  const computed = computeOfficialExpirationDate(stateCode, exemptionType);
  if (computed.expirationDate) {
    return {
      primary: computed.expirationDate,
      note: rule.shortLabel,
      resolvedDate: computed.expirationDate,
    };
  }
  return {
    primary: "No Expiration",
    note: "Valid until revoked",
    resolvedDate: "",
  };
}


// =========================================================================
// MULTI-STATE FORM ACCEPTANCE RULEBOOK (SSTGB F0003 & MTC UNIFORM RESALE)
// Verified against official SSTGB Form F0003 & MTC Uniform Resale Cert (Rev. Oct 14, 2022)
// =========================================================================

/**
 * Official states listed on the MTC Uniform Sales & Use Tax Resale Certificate
 * (Revised Oct 14, 2022 — mtc.gov). Strictly valid for RESALE only (subject to state notes).
 * Non-participating sales-tax states (e.g., NY, VA, MA, IN, LA, MS, WV, WY, DC) are NOT in this set.
 */
export const MTC_PARTICIPATING_STATES = new Set([
  "AK", "AL", "AR", "AZ", "CA", "CO", "CT", "FL", "GA", "HI",
  "ID", "IL", "IA", "KS", "KY", "ME", "MD", "MI", "MN", "MO",
  "NE", "NV", "NJ", "NM", "NC", "ND", "OH", "OK", "PA", "RI",
  "SC", "SD", "TN", "TX", "UT", "VT", "WA", "WI",
]);

/** States where MTC Note #5 excludes resale of taxable services (important for B2B SaaS) */
export const MTC_SERVICE_EXCLUDED_STATES = new Set(["CO", "HI", "IL", "NM"]);

/** States with strict MTC state-specific conditions requiring reviewer verification */
const MTC_CONDITIONAL_NOTES: Record<string, string> = {
  FL: "Florida accepts MTC for resale only if seller also obtains a Florida Annual Resale Authorization Number (expires Dec 31).",
  CO: "Colorado MTC covers state-administered tangible resale only — excludes taxable services (MTC Note #5) and self-collecting home-rule cities. Collect CO Form DR 5002 for SaaS.",
  HI: "Hawaii MTC excludes resale of taxable services (MTC Note #5) and applies to lower GET wholesale rate rules.",
  IL: "Illinois requires an Illinois registration/resale number (no out-of-state IDs) and excludes resale of services (MTC Note #5, #12).",
  NM: "New Mexico MTC applies only to tangible goods for resale by out-of-state buyers not required to register in NM — excludes services (MTC Note #5, #21).",
  MD: "Maryland requires the buyer's Maryland sales and use tax registration number on the form (MTC Note #16).",
  KS: "Kansas requires a valid Kansas Registration Number issued by the Kansas Department of Revenue (MTC Note #13).",
  PA: "Pennsylvania requires an 8-digit PA Sales & Use Tax license number (or written explanation) and is strictly resale-only (MTC Note #25).",
  CA: "California accepts MTC strictly for tangible personal property resale under Reg. 1668. For 2027 CA SB 122 SaaS resale, Form CDTFA-230 is recommended.",
};

export function detectCertificateFormFamily(formNumber?: string): EcmFormFamily {
  const norm = (formNumber || "").toLowerCase();
  if (norm.includes("f0003") || norm.includes("sst") || norm.includes("streamlined")) {
    return "sst_f0003";
  }
  if (
    norm.includes("mtc") ||
    norm.includes("multijurisdiction") ||
    norm.includes("multi-jurisdiction") ||
    norm.includes("uniform sales") ||
    norm.includes("uniform resale")
  ) {
    return "mtc_uniform";
  }
  return "state_specific";
}

/**
 * Evaluates EVERY claimed state individually for a single-state or multi-state certificate.
 * Never blindly turns unsupported states green.
 */
export function evaluateMultiStateFormAcceptance(params: {
  formNumber: string;
  exemptionType: EcmExemptionType;
  claimedStates: string[];
  primaryStateCode?: string;
}): StateAcceptanceEvaluation[] {
  const family = detectCertificateFormFamily(params.formNumber);
  const primary = (params.primaryStateCode || "").trim().toUpperCase();
  const uniqueStates = Array.from(
    new Set(
      (params.claimedStates || [])
        .map((s) => (s || "").trim().toUpperCase())
        .filter(Boolean)
    )
  );
  if (uniqueStates.length === 0 && primary) uniqueStates.push(primary);

  return uniqueStates.map((st): StateAcceptanceEvaluation => {
    const validity = getStateValidityRule(st, params.exemptionType);
    const recommended = getStateComplianceRule(st, params.exemptionType).officialFormName;

    // 1. NOMAD states (DE, MT, NH, OR have no statewide sales tax; AK has local ARSSTC only)
    if (NOMAD_NO_TAX_STATES.includes(st) && st !== "AK") {
      return {
        stateCode: st,
        status: "no_tax_state",
        reason: `${st} has no statewide sales tax — no state exemption certificate required.`,
        validityLabel: "No Statewide Tax",
      };
    }

    // 2. SSTGB Form F0003 (Streamlined Sales Tax Certificate of Exemption)
    if (family === "sst_f0003") {
      if (!SST_STATES.has(st)) {
        return {
          stateCode: st,
          status: "not_accepted",
          reason: `${st} is not a Streamlined Sales Tax (SST) member state and does not accept Form F0003.`,
          recommendedForm: recommended,
          validityLabel: validity.shortLabel,
        };
      }
      if (st === "GA") {
        return {
          stateCode: st,
          status: "conditional",
          reason: "Georgia accepts SST Form F0003, but requires the seller to verify the buyer's ID number (per SSTGB instructions).",
          recommendedForm: recommended,
          validityLabel: validity.shortLabel,
        };
      }
      return {
        stateCode: st,
        status: "accepted",
        reason: `${st} is an official Streamlined Sales Tax member state and accepts SSTGB Form F0003.`,
        validityLabel: validity.shortLabel,
      };
    }

    // 3. MTC Uniform Sales & Use Tax Resale Certificate — Multijurisdiction
    if (family === "mtc_uniform") {
      if (params.exemptionType !== "resale" && params.exemptionType !== "buyer_select") {
        return {
          stateCode: st,
          status: "not_accepted",
          reason: `The MTC Uniform Certificate is strictly for Resale exemptions — not valid for ${EXEMPTION_TYPE_LABELS[params.exemptionType]?.label || params.exemptionType}.`,
          recommendedForm: recommended,
          validityLabel: validity.shortLabel,
        };
      }
      if (!MTC_PARTICIPATING_STATES.has(st)) {
        return {
          stateCode: st,
          status: "not_accepted",
          reason: `${st} does not participate in the MTC Uniform Resale Certificate. Collect ${recommended}.`,
          recommendedForm: recommended,
          validityLabel: validity.shortLabel,
        };
      }
      if (MTC_CONDITIONAL_NOTES[st]) {
        return {
          stateCode: st,
          status: "conditional",
          reason: MTC_CONDITIONAL_NOTES[st],
          recommendedForm: recommended,
          validityLabel: validity.shortLabel,
        };
      }
      return {
        stateCode: st,
        status: "accepted",
        reason: `${st} accepts the MTC Uniform Resale Certificate for qualifying resale purchases (subject to state good-faith rules).`,
        validityLabel: validity.shortLabel,
      };
    }

    // 4. State-Specific Form (only covers its own issuing state)
    if (primary && st !== primary) {
      return {
        stateCode: st,
        status: "not_accepted",
        reason: `${params.formNumber || "This state-specific form"} only covers ${primary} — collect ${recommended} for ${st}.`,
        recommendedForm: recommended,
        validityLabel: validity.shortLabel,
      };
    }
    return {
      stateCode: st,
      status: "accepted",
      reason: `Official state form accepted for ${st}.`,
      validityLabel: validity.shortLabel,
    };
  });
}

export type CustomerStateCoverageStatus =
  | "valid"
  | "conditional"
  | "pending_review"
  | "expiring_soon"
  | "expired"
  | "not_accepted"
  | "missing"
  | "no_tax_state";

export interface CustomerStateCoverageRow {
  stateCode: string;
  status: CustomerStateCoverageStatus;
  certificateId?: string;
  formNumber?: string;
  exemptionType?: EcmExemptionType;
  expirationLabel?: string;
  reason: string;
  recommendedForm?: string;
}

/**
 * Computes true per-state compliance coverage across ALL certificates attached to a customer.
 * Ensures a single customer can hold multiple separate state certificates AND that multi-state
 * forms only turn accepted states green while flagging conditional or unsupported states.
 */
export function computeCustomerStateCoverage(
  customer: Pick<EcmCustomer, "stateCode" | "additionalStates" | "exemptionType" | "certificate" | "certificates">,
  expiringThresholdDays = 60
): CustomerStateCoverageRow[] {
  const allStates = getCustomerAllStates(customer);
  const certs = getCustomerCertificates(customer);
  const now = new Date();
  const todayUtcMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const thresholdDays = Math.max(1, Math.min(365, Math.round(expiringThresholdDays || 60)));

  return allStates.map((st): CustomerStateCoverageRow => {
    if (NOMAD_NO_TAX_STATES.includes(st) && st !== "AK") {
      return {
        stateCode: st,
        status: "no_tax_state",
        reason: `${st} has no statewide sales tax.`,
      };
    }

    // Find all certificates that claim this state
    const matching: Array<{ cert: EcmCertificate; evalItem: StateAcceptanceEvaluation }> = [];
    for (const cert of certs) {
      const claimed =
        cert.coveredStates && cert.coveredStates.length > 0
          ? cert.coveredStates.map((s) => s.toUpperCase())
          : [cert.stateCode.toUpperCase()];
      if (!claimed.includes(st)) continue;

      const evals =
        cert.stateEvaluations && cert.stateEvaluations.length > 0
          ? cert.stateEvaluations
          : evaluateMultiStateFormAcceptance({
              formNumber: cert.formNumber,
              exemptionType: cert.exemptionType || customer.exemptionType,
              claimedStates: claimed,
              primaryStateCode: cert.stateCode,
            });
      const evalItem = evals.find((e) => e.stateCode === st);
      if (evalItem) matching.push({ cert, evalItem });
    }

    if (matching.length === 0) {
      const rec = getStateComplianceRule(st, customer.exemptionType).officialFormName;
      return {
        stateCode: st,
        status: "missing",
        reason: `No certificate on file for ${st}.`,
        recommendedForm: rec,
      };
    }

    // Prioritize best valid/conditional/pending certificate for this state
    const rank = (m: { cert: EcmCertificate; evalItem: StateAcceptanceEvaluation }) => {
      if (m.evalItem.status === "not_accepted") return 1;
      if (m.cert.reviewStatus === "rejected") return 2;
      if (m.cert.reviewStatus === "pending_review") return 4;
      if (m.evalItem.status === "conditional") return 5;
      return 6;
    };
    matching.sort((a, b) => rank(b) - rank(a));
    const best = matching[0];
    const { cert, evalItem } = best;

    if (evalItem.status === "not_accepted") {
      return {
        stateCode: st,
        status: "not_accepted",
        certificateId: cert.id,
        formNumber: cert.formNumber,
        exemptionType: cert.exemptionType || customer.exemptionType,
        reason: evalItem.reason,
        recommendedForm: evalItem.recommendedForm,
      };
    }

    if (cert.reviewStatus === "pending_review") {
      return {
        stateCode: st,
        status: "pending_review",
        certificateId: cert.id,
        formNumber: cert.formNumber,
        exemptionType: cert.exemptionType || customer.exemptionType,
        expirationLabel: cert.expirationDate || evalItem.validityLabel || "Valid until revoked",
        reason: `Submitted (${cert.formNumber}) — awaiting reviewer approval.`,
      };
    }

    if (cert.reviewStatus === "rejected") {
      return {
        stateCode: st,
        status: "missing",
        certificateId: cert.id,
        formNumber: cert.formNumber,
        exemptionType: cert.exemptionType || customer.exemptionType,
        reason: cert.reviewerNotes || "Previous certificate was rejected — replacement required.",
        recommendedForm: evalItem.recommendedForm,
      };
    }

    // Check expiration on approved certificate using DST-safe UTC calendar days
    if (cert.expirationDate && /^\d{4}-\d{2}-\d{2}$/.test(cert.expirationDate)) {
      const [ey, em, ed] = cert.expirationDate.split("-").map(Number);
      const expUtcMs = Date.UTC(ey, em - 1, ed);
      const daysLeft = Math.round((expUtcMs - todayUtcMs) / 86_400_000);
      if (daysLeft < 0) {
        return {
          stateCode: st,
          status: "expired",
          certificateId: cert.id,
          formNumber: cert.formNumber,
          exemptionType: cert.exemptionType || customer.exemptionType,
          expirationLabel: cert.expirationDate,
          reason: `Expired on ${cert.expirationDate} — renewal required.`,
        };
      }
      if (daysLeft <= thresholdDays) {
        return {
          stateCode: st,
          status: "expiring_soon",
          certificateId: cert.id,
          formNumber: cert.formNumber,
          exemptionType: cert.exemptionType || customer.exemptionType,
          expirationLabel: cert.expirationDate,
          reason: `Expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"} (${cert.expirationDate}).`,
        };
      }
    }

    if (evalItem.status === "conditional") {
      return {
        stateCode: st,
        status: "conditional",
        certificateId: cert.id,
        formNumber: cert.formNumber,
        exemptionType: cert.exemptionType || customer.exemptionType,
        expirationLabel: cert.expirationDate || evalItem.validityLabel || "Valid until revoked",
        reason: evalItem.reason,
        recommendedForm: evalItem.recommendedForm,
      };
    }

    return {
      stateCode: st,
      status: "valid",
      certificateId: cert.id,
      formNumber: cert.formNumber,
      exemptionType: cert.exemptionType || customer.exemptionType,
      expirationLabel: cert.expirationDate || evalItem.validityLabel || "Valid until revoked",
      reason: evalItem.reason,
    };
  });
}


// =========================================================================
// FEATURE 2: STATE AUDIT CHEAT SHEET & MANDATORY REVIEWER CHECKLIST
// Verified against official state revenue instructions (Last verified: Nov 24, 2026)
// Strictly distinguishes Mandatory State Requirements vs. Recommended Internal Checks.
// =========================================================================

export interface ReviewerCheatSheetItem {
  id: string;
  label: string;
}

export interface StateReviewerCheatSheet {
  heading: string;
  formTitle: string;
  lastVerified: string;
  mandatoryChecks: ReviewerCheatSheetItem[];
  recommendedChecks: ReviewerCheatSheetItem[];
  officialReferenceLabel: string;
  officialReferenceUrl: string;
  verifyPortalLabel?: string;
  verifyPortalUrl?: string;
  disclaimer: string;
}

const VERIFIED_DATE = "Nov 24, 2026";
const DEFAULT_DISCLAIMER =
  "Reviewer guidance based on official state instructions — not legal or tax advice. Always confirm edge cases with your tax advisor or state revenue agency.";

export function getStateReviewerCheatSheet(
  stateCode: string,
  formNumber?: string
): StateReviewerCheatSheet {
  const st = (stateCode || "").toUpperCase().trim();
  const family = detectCertificateFormFamily(formNumber);
  const portal = getStateVerifyInfo(st);

  if (family === "sst_f0003") {
    return {
      heading: "Streamlined Sales Tax (SSTGB Form F0003) — Reviewer Guidance",
      formTitle: "SSTGB Certificate of Exemption (24 Member States)",
      lastVerified: VERIFIED_DATE,
      mandatoryChecks: [
        {
          id: "sst_member",
          label: "Confirm claimed state(s) are official SST member states and Sections 1–6 are complete (purchaser/seller info, business type, exemption reason letter, and Tax ID).",
        },
        {
          id: "sst_timely",
          label: "Confirm the completed certificate was obtained at time of sale or within 90 days (electronic submissions do not require a handwritten signature).",
        },
        {
          id: "sst_ga",
          label: "If Georgia (GA) is claimed, verify the purchaser's ID number per SSTGB Form F0003 instructions.",
        },
      ],
      recommendedChecks: [
        {
          id: "sst_rec_blanket",
          label: "Check whether Single-Purchase or Blanket is selected (blanket stays effective while recurring purchases occur within 12 months).",
        },
        {
          id: "sst_rec_match",
          label: "Confirm the purchaser's legal entity name matches your billing account.",
        },
      ],
      officialReferenceLabel: "Official SSTGB Form F0003 Instructions (PDF)",
      officialReferenceUrl: "https://www.streamlinedsalestax.org/docs/default-source/forms/exemption-certificateb926a7ab4a0d43e1ad4fe8eb19e79cbb.pdf?sfvrsn=857843d_5",
      verifyPortalLabel: portal?.label,
      verifyPortalUrl: portal?.url,
      disclaimer: DEFAULT_DISCLAIMER,
    };
  }

  if (family === "mtc_uniform") {
    return {
      heading: "MTC Uniform Resale Certificate — Reviewer Guidance",
      formTitle: "Multistate Tax Commission Uniform Resale Form (Rev. Oct 14, 2022)",
      lastVerified: VERIFIED_DATE,
      mandatoryChecks: [
        {
          id: "mtc_resale",
          label: "Confirm the exemption claimed is strictly Resale (MTC is not valid for Nonprofit, Government, or Direct-Pay) and every claimed state participates in MTC.",
        },
        {
          id: "mtc_ids",
          label: "Confirm a valid state registration / seller's permit number is entered next to each claimed state, plus business and item descriptions.",
        },
        {
          id: "mtc_sig_caveats",
          label: "Confirm authorized signature, title, and date are present, and review state caveats (CO/HI/IL/NM exclude resale of taxable services like SaaS; FL requires an annual FL Resale Authorization #).",
        },
      ],
      recommendedChecks: [
        {
          id: "mtc_rec_seller",
          label: "Confirm your company is listed in the 'Issued to Seller' section.",
        },
        {
          id: "mtc_rec_portal",
          label: "Check any conditional states (FL, IL, MD, KS, PA) on their state revenue portals.",
        },
      ],
      officialReferenceLabel: "Official MTC Uniform Resale Certificate & State Notes (PDF)",
      officialReferenceUrl: "https://www.mtc.gov/wp-content/uploads/2023/01/Unif-Resale-Cert-revised-10-14-22.pdf",
      verifyPortalLabel: portal?.label,
      verifyPortalUrl: portal?.url,
      disclaimer: DEFAULT_DISCLAIMER,
    };
  }

  const STATE_SHEETS: Record<string, Omit<StateReviewerCheatSheet, "lastVerified" | "verifyPortalLabel" | "verifyPortalUrl" | "disclaimer">> = {
    CA: {
      heading: "California — Reviewer Guidance",
      formTitle: "CDTFA-230 General Resale Certificate (Reg. 1668)",
      mandatoryChecks: [
        {
          id: "ca_buyer",
          label: "Check purchaser's legal name, address, and nature of business are provided.",
        },
        {
          id: "ca_permit",
          label: "Check California Seller's Permit number is entered (or a written explanation of why a permit is not required).",
        },
        {
          id: "ca_desc",
          label: "Check description of property/software being purchased and explicit statement that it is purchased for resale.",
        },
        {
          id: "ca_sig",
          label: "Check authorized signature (purchaser, employee, or representative) and date are present.",
        },
      ],
      recommendedChecks: [
        {
          id: "ca_rec_seller",
          label: "Confirm your company is named as the seller and buyer's legal name matches your billing record.",
        },
        {
          id: "ca_rec_retain",
          label: "Retain the signed certificate in good faith for at least 4 years (blanket CDTFA-230 stays valid until revoked).",
        },
      ],
      officialReferenceLabel: "California CDTFA Pub 103 — Valid Resale Certificates",
      officialReferenceUrl: "https://cdtfa.ca.gov/formspubs/pub103/valid-resale-certificates.htm",
    },
    CO: {
      heading: "Colorado — Reviewer Guidance",
      formTitle: "Colorado Form DR 5002 / HB 26-1223 Exemption",
      mandatoryChecks: [
        {
          id: "co_buyer",
          label: "Check purchaser's legal name, address, and Colorado sales tax account or exemption number.",
        },
        {
          id: "co_reason",
          label: "Check the claimed exemption basis is clearly documented (Resale, Exempt Organization, or Negotiated Software License under HB 26-1223).",
        },
        {
          id: "co_sig",
          label: "Check authorized signature and date (or countersigned negotiated enterprise MSA for CO HB 26-1223 software exemptions).",
        },
      ],
      recommendedChecks: [
        {
          id: "co_rec_homerule",
          label: "Check whether the purchaser address is within a self-collecting home-rule jurisdiction and review that municipality's current filing and taxability rules.",
        },
        {
          id: "co_rec_msa",
          label: "Archive countersigned negotiated MSAs alongside Form DR 5002 in this customer record.",
        },
      ],
      officialReferenceLabel: "Colorado DOR — Sales Tax Guide & Exemption Rules",
      officialReferenceUrl: "https://tax.colorado.gov/sales-tax-guide",
    },
    TX: {
      heading: "Texas — Reviewer Guidance",
      formTitle: "Texas Form 01-339 (Resale Front / Exemption Back)",
      mandatoryChecks: [
        {
          id: "tx_parties",
          label: "Check both purchaser's name/address and seller's name/address are completed.",
        },
        {
          id: "tx_id",
          label: "For Resale (front): confirm 11-digit Texas taxpayer number is entered (a permit copy alone is NOT a substitute). For Exemption (back): confirm exemption reason is stated.",
        },
        {
          id: "tx_desc_sig",
          label: "Check description of items/services purchased, purchaser's signature, and date.",
        },
      ],
      recommendedChecks: [
        {
          id: "tx_rec_retain",
          label: "Retain signed Form 01-339 for at least 4 years and check active resale status on the Texas Taxpayer Search portal.",
        },
      ],
      officialReferenceLabel: "Texas Comptroller — Resale Certificate FAQs",
      officialReferenceUrl: "https://comptroller.texas.gov/taxes/sales/faq/resale.php",
    },
    NY: {
      heading: "New York — Reviewer Guidance",
      formTitle: "New York Form ST-120 Resale Certificate",
      mandatoryChecks: [
        {
          id: "ny_entries",
          label: "Check all required entries are complete: seller name/address, purchaser name/address, and NY Certificate of Authority number (unless qualifying out-of-state buyer).",
        },
        {
          id: "ny_sig",
          label: "Check Single-Use vs. Blanket box is selected and authorized signature + date are present.",
        },
        {
          id: "ny_90days",
          label: "Confirm the properly completed certificate was received in good faith within 90 days of delivery/service.",
        },
      ],
      recommendedChecks: [
        {
          id: "ny_rec_retain",
          label: "Link exempt customer invoices to this certificate and retain it for at least 3 years after the related return due date.",
        },
      ],
      officialReferenceLabel: "NY Dept. of Tax — Exemption Certificates for Sales Tax",
      officialReferenceUrl: "https://www.tax.ny.gov/pubs_and_bulls/tg_bulletins/st/exemption_certificates_for_sales_tax.htm",
    },
    FL: {
      heading: "Florida — Reviewer Guidance",
      formTitle: "Florida Form DR-13 Annual Resale Certificate",
      mandatoryChecks: [
        {
          id: "fl_year",
          label: "Confirm the certificate is issued for the current calendar year (Florida Annual Resale Certificates expire every December 31).",
        },
        {
          id: "fl_doc",
          label: "Confirm you have either a copy of the customer's current-year Annual Resale Certificate OR a Florida DOR Transaction/Vendor Authorization Number.",
        },
      ],
      recommendedChecks: [
        {
          id: "fl_rec_verify",
          label: "Verify the certificate number on the Florida DOR portal and save the authorization confirmation number.",
        },
      ],
      officialReferenceLabel: "Florida DOR — Annual Resale Certificate Guide",
      officialReferenceUrl: "https://floridarevenue.com/taxes/taxesfees/Pages/annual_resale_certificate_sut.aspx",
    },
    WA: {
      heading: "Washington — Reviewer Guidance",
      formTitle: "Washington DOR Reseller Permit",
      mandatoryChecks: [
        {
          id: "wa_permit",
          label: "Confirm the document is an official Washington DOR-issued Reseller Permit (or approved SSTGB F0003) obtained at the time of sale.",
        },
        {
          id: "wa_dates",
          label: "Confirm the permit's effective and expiration dates cover the transaction period (generally 4 years, or 2 years for contractors/new businesses).",
        },
      ],
      recommendedChecks: [
        {
          id: "wa_rec_verify",
          label: "Verify active status on Washington My DOR Reseller Permit Lookup at least once per year.",
        },
      ],
      officialReferenceLabel: "Washington DOR — How to Verify Reseller Permits",
      officialReferenceUrl: "https://dor.wa.gov/taxes-rates/retail-sales-tax/reseller-permits/how-verify-reseller-permits",
    },
    IL: {
      heading: "Illinois — Reviewer Guidance",
      formTitle: "Illinois Form CRT-61 Certificate of Resale",
      mandatoryChecks: [
        {
          id: "il_parties",
          label: "Check seller's name/address, purchaser's name/address, property description, and explicit resale statement.",
        },
        {
          id: "il_id",
          label: "Check valid Illinois Account ID, Illinois resale number, or out-of-state resale certification (IDOR requires sellers to verify the IL Account ID is active).",
        },
        {
          id: "il_sig",
          label: "Check purchaser's signature and date of signing.",
        },
      ],
      recommendedChecks: [
        {
          id: "il_rec_refresh",
          label: "Retain Form CRT-61 for at least 3.5 years and refresh blanket certificates at least once every 3 years per IDOR guidance.",
        },
      ],
      officialReferenceLabel: "Illinois DOR — Form CRT-61 Official Instructions",
      officialReferenceUrl: "https://tax.illinois.gov/forms/sales/crt-61-instructions.html",
    },
    PA: {
      heading: "Pennsylvania — Reviewer Guidance",
      formTitle: "Pennsylvania Form REV-1220 Exemption Certificate",
      mandatoryChecks: [
        {
          id: "pa_top",
          label: "Check tax type is selected, Unit vs. Blanket box is checked, and seller name/address is filled in.",
        },
        {
          id: "pa_box",
          label: "Check only ONE exemption reason box is marked with the required account number (e.g., 8-digit PA Sales Tax License # for Box 3 Resale, or explanation under Box 7).",
        },
        {
          id: "pa_sig",
          label: "Check purchaser details, authorized signature, and date are complete.",
        },
      ],
      recommendedChecks: [
        {
          id: "pa_rec_match",
          label: "Confirm the purchaser name on Form REV-1220 matches your purchase order and sales invoice.",
        },
      ],
      officialReferenceLabel: "PA Business Hub — Complete Form REV-1220 Guide",
      officialReferenceUrl: "https://hub.business.pa.gov/Home/HelpCenterDetail/CompletethePATaxExemptionCertificate",
    },
  };

  if (STATE_SHEETS[st]) {
    return {
      ...STATE_SHEETS[st],
      lastVerified: VERIFIED_DATE,
      verifyPortalLabel: portal?.label,
      verifyPortalUrl: portal?.url,
      disclaimer: DEFAULT_DISCLAIMER,
    };
  }

  return {
    heading: `${st || "State"} — Reviewer Guidance`,
    formTitle: formNumber || getStateComplianceRule(st, "resale").officialFormName,
    lastVerified: VERIFIED_DATE,
    mandatoryChecks: [
      {
        id: "gen_parties",
        label: "Check that purchaser and seller legal names and addresses are properly completed.",
      },
      {
        id: "gen_reason",
        label: "Check that the claimed exemption reason, state registration/Tax ID number, and item description are provided.",
      },
      {
        id: "gen_sig",
        label: "Check that the required authorized signature and date (plus expiration date if applicable) are present.",
      },
    ],
    recommendedChecks: [
      {
        id: "gen_rec_match",
        label: "Confirm the buyer's legal name matches your billing account and retain this certificate per state retention rules.",
      },
    ],
    officialReferenceLabel: portal?.label || "State Department of Revenue Guidance",
    officialReferenceUrl: portal?.url || "https://www.taxadmin.org/state-tax-agencies",
    verifyPortalLabel: portal?.label,
    verifyPortalUrl: portal?.url,
    disclaimer: DEFAULT_DISCLAIMER,
  };
}
