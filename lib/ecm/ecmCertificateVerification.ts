import { EcmCertificate, EcmCustomer, EcmExemptionType } from "@/lib/ecm/ecmTypes";
import {
  detectCertificateFormFamily,
  evaluateMultiStateFormAcceptance,
  getStateComplianceRule,
  getStateValidityRule,
  getStateVerifyInfo,
} from "@/lib/ecm/ecmStateRules";

export type VerificationCheckStatus = "pass" | "warn" | "fail" | "info";
export type VerificationReadiness =
  | "ready"
  | "needs_review"
  | "action_required"
  | "pending_verification"
  | "missing";

export interface ExtractedDocumentSnapshot {
  buyerLegalName?: string;
  buyerCompanyName?: string;
  buyerAddress?: string;
  signerName?: string;
  documentType?: string;
  isExemptionDocument?: boolean;
  isInvalidW9?: boolean;
  isBlankForm?: boolean;
  filledFieldCount?: number;
  totalFormFields?: number;
  engine?: string;
  stateCode?: string;
  coveredStates?: string[];
  exemptionType?: EcmExemptionType | string;
  formNumber?: string;
  taxId?: string;
  signedDate?: string;
  expirationDate?: string;
  hasSignature?: boolean;
  confidence?: number;
  notes?: string;
  cached?: boolean;
  scannedAt?: string;
}

export interface VerificationCheckItem {
  id:
    | "document_type"
    | "buyer_name"
    | "state_form"
    | "tax_id"
    | "signature_date"
    | "expiration";
  label: string;
  status: VerificationCheckStatus;
  badgeLabel?: string;
  expected: string;
  found: string;
  detail: string;
  suggestedFixReason?: string;
  portalLabel?: string;
  portalUrl?: string;
}

export interface CertificateVerificationResult {
  readiness: VerificationReadiness;
  readinessLabel: string;
  readinessSummary: string;
  passedCount: number;
  warningCount: number;
  blockerCount: number;
  totalCount: number;
  hasDocumentScan: boolean;
  isBlankForm?: boolean;
  scannedAt?: string;
  confidence?: number;
  checks: VerificationCheckItem[];
  suggestedCorrectionReason: string;
}

export interface CertificateVerificationInput {
  customer: {
    companyName: string;
    stateCode: string;
    exemptionType: EcmExemptionType;
    expectedForm?: string;
  };
  cert: {
    stateCode: string;
    coveredStates?: string[];
    exemptionType?: EcmExemptionType;
    formNumber?: string;
    buyerLegalName?: string;
    taxId?: string;
    signedDate?: string;
    expirationDate?: string;
    hasSignature?: boolean;
    hasUploadedFile?: boolean;
    reviewStatus?: EcmCertificate["reviewStatus"];
  } | null;
  extracted?: ExtractedDocumentSnapshot | null;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const LEGAL_SUFFIXES = new Set([
  "inc",
  "incorporated",
  "llc",
  "corp",
  "corporation",
  "ltd",
  "limited",
  "co",
  "company",
  "lp",
  "llp",
  "pllc",
  "pc",
  "pa",
  "plc",
  "holdings",
  "group",
  "the",
]);

function formatShortDate(isoOrYmd?: string): string {
  if (!isoOrYmd) return "";
  const clean = isoOrYmd.trim();
  const normalized = clean.includes("T") ? clean : `${clean}T00:00:00`;
  const ms = Date.parse(normalized);
  if (!Number.isFinite(ms)) return clean;
  const d = new Date(ms);
  return `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function daysUntilDate(ymd?: string): number | null {
  if (!ymd) return null;
  const clean = ymd.trim();
  const normalized = clean.includes("T") ? clean : `${clean}T00:00:00`;
  const ms = Date.parse(normalized);
  if (!Number.isFinite(ms)) return null;
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  return Math.ceil((ms - startOfToday) / (1000 * 60 * 60 * 24));
}

function normalizeCompanyTokens(raw: string): string[] {
  return (raw || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((tok) => tok && !LEGAL_SUFFIXES.has(tok));
}

function compareCompanyNames(
  expected: string,
  found: string
): "match" | "partial" | "mismatch" | "missing" {
  const cleanFound = (found || "").trim();
  if (!cleanFound) return "missing";
  const cleanExpected = (expected || "").trim();
  if (!cleanExpected) return "match";

  const expTokens = normalizeCompanyTokens(cleanExpected);
  const fndTokens = normalizeCompanyTokens(cleanFound);
  const expNorm = expTokens.join(" ");
  const fndNorm = fndTokens.join(" ");

  if (!expNorm || !fndNorm) {
    return cleanExpected.toLowerCase() === cleanFound.toLowerCase() ? "match" : "partial";
  }
  if (expNorm === fndNorm) return "match";
  if (
    (expNorm.length >= 4 && fndNorm.includes(expNorm)) ||
    (fndNorm.length >= 4 && expNorm.includes(fndNorm))
  ) {
    return "match";
  }

  const expSet = new Set(expTokens);
  const fndSet = new Set(fndTokens);
  let overlap = 0;
  for (const t of expSet) {
    if (fndSet.has(t)) overlap += 1;
  }
  const minSize = Math.min(expSet.size, fndSet.size);
  const maxSize = Math.max(expSet.size, fndSet.size);
  if (minSize > 0 && overlap / minSize >= 0.75) return "partial";
  if (maxSize > 0 && overlap / maxSize >= 0.5) return "partial";
  return "mismatch";
}

function normalizeConfidencePct(raw?: number): number | undefined {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return undefined;
  return Math.max(0, Math.min(100, Math.round(raw <= 1 ? raw * 100 : raw)));
}

export function evaluateCertificateVerification(
  input: CertificateVerificationInput
): CertificateVerificationResult {
  const { customer, cert, extracted } = input;
  const expectedState = (cert?.stateCode || customer.stateCode || "US").toUpperCase().trim();
  const exemptionType: EcmExemptionType =
    (cert?.exemptionType || customer.exemptionType || "resale") as EcmExemptionType;
  const complianceRule = getStateComplianceRule(expectedState, exemptionType);
  const validityRule = getStateValidityRule(expectedState, exemptionType);
  const portal = getStateVerifyInfo(expectedState);
  const expectedFormLabel = (customer.expectedForm || complianceRule.officialFormName || "").trim();

  if (!cert) {
    const missingChecks: VerificationCheckItem[] = [
      {
        id: "document_type",
        label: "Document Type",
        status: "warn",
        badgeLabel: "Missing",
        expected: expectedFormLabel || "Signed Exemption Certificate",
        found: "No file uploaded",
        detail: "Upload a signed certificate or send the customer a collection link.",
      },
      {
        id: "state_form",
        label: "State & Form",
        status: "info",
        badgeLabel: "Required",
        expected: `${expectedState} · ${expectedFormLabel || "State Exemption Form"}`,
        found: "Not uploaded",
        detail: `Collect ${complianceRule.officialFormName} for ${expectedState}.`,
      },
    ];
    return {
      readiness: "missing",
      readinessLabel: "No Certificate",
      readinessSummary: "No exemption certificate has been uploaded for this customer yet.",
      passedCount: 0,
      warningCount: 1,
      blockerCount: 0,
      totalCount: missingChecks.length,
      hasDocumentScan: false,
      checks: missingChecks,
      suggestedCorrectionReason: `Please upload a completed ${complianceRule.officialFormName} for ${expectedState}.`,
    };
  }

  const hasDocumentScan = Boolean(extracted);
  const isHeuristicFallback = extracted?.engine === "heuristic_fallback";

  // Form-aware signature requirement: SSTGB F0003 and MTC Uniform always require buyer signature + date,
  // even when the destination state also has a separate state-issued permit (e.g. WA Reseller Permit, FL DR-13).
  const formForRulePreview = (extracted?.formNumber || cert.formNumber || expectedFormLabel).trim();
  const formFamily = detectCertificateFormFamily(formForRulePreview);
  const formRequiresBuyerSignature =
    formFamily === "sst_f0003" || formFamily === "mtc_uniform"
      ? true
      : complianceRule.requiresSignature;

  // Strict Separation: "Not Scanned" != "Matched". Never fall back to cert.* DB values as "On Certificate".
  if (!hasDocumentScan) {
    const noUploadedFile = cert.hasUploadedFile === false;
    const pendingBadge = noUploadedFile ? "No file" : "Not scanned";
    const pendingFound = noUploadedFile ? "No file uploaded" : "Not scanned yet";
    const pendingChecks: VerificationCheckItem[] = [
      {
        id: "document_type",
        label: "Document Type",
        status: noUploadedFile ? "warn" : "info",
        badgeLabel: pendingBadge,
        expected: "Sales Tax Exemption / Resale Certificate",
        found: pendingFound,
        detail: noUploadedFile
          ? "No signed certificate file is attached yet — preview shows a blank official template."
          : "Click Verify Document to scan the uploaded file and check that it is a filled exemption certificate.",
      },
      {
        id: "buyer_name",
        label: "Buyer Legal Name",
        status: "info",
        badgeLabel: pendingBadge,
        expected: customer.companyName,
        found: pendingFound,
        detail: "Will be compared against the buyer name printed on the uploaded PDF once verified.",
      },
      {
        id: "state_form",
        label: "State & Form",
        status: "info",
        badgeLabel: pendingBadge,
        expected: `${expectedState} · ${expectedFormLabel}`,
        found: pendingFound,
        detail: `Will verify that the uploaded PDF is an accepted form for ${expectedState}.`,
      },
      {
        id: "tax_id",
        label: "Tax ID / Permit No.",
        status: "info",
        badgeLabel: pendingBadge,
        expected: `${expectedState} Seller's Permit or Tax ID`,
        found: pendingFound,
        detail: portal
          ? "Will read the permit number from the PDF. You can also verify status on the state portal."
          : "Will read the tax registration or permit number from the PDF once verified.",
        portalLabel: portal?.label,
        portalUrl: portal?.url,
      },
      {
        id: "signature_date",
        label: "Signature & Date",
        status: "info",
        badgeLabel: pendingBadge,
        expected: formRequiresBuyerSignature
          ? "Authorized signature & date"
          : "Not required (state-issued)",
        found: pendingFound,
        detail: formRequiresBuyerSignature
          ? "Will check the PDF for an authorized buyer signature and signed date."
          : `${expectedState} issues this permit directly — no buyer signature is required.`,
      },
      {
        id: "expiration",
        label: "Expiration & Validity",
        status: "info",
        badgeLabel: pendingBadge,
        expected: validityRule.shortLabel,
        found: pendingFound,
        detail: validityRule.statutoryNote,
      },
    ];

    return {
      readiness: "pending_verification",
      readinessLabel: noUploadedFile ? "No File Uploaded" : "Pending Verification",
      readinessSummary: noUploadedFile
        ? "No signed customer PDF is attached yet. Request a completed certificate before approving."
        : "Document has not been scanned yet. Run Verify Document to inspect the uploaded file before approving.",
      passedCount: 0,
      warningCount: noUploadedFile ? 1 : 0,
      blockerCount: 0,
      totalCount: pendingChecks.length,
      hasDocumentScan: false,
      checks: pendingChecks,
      suggestedCorrectionReason: `Please upload a completed, signed ${expectedFormLabel || complianceRule.officialFormName} for ${expectedState}.`,
    };
  }

  // Scanned values come strictly from the extracted PDF/image — never fall back to cert.* DB metadata.
  const foundForm = (extracted?.formNumber || "").trim();
  const foundBuyer = (extracted?.buyerLegalName || extracted?.buyerCompanyName || "").trim();
  const foundTaxId = (extracted?.taxId || "").trim();
  const foundSignedDate = (extracted?.signedDate || "").trim();
  const foundExpirationDate = (extracted?.expirationDate || "").trim();
  const foundSignerName = (extracted?.signerName || "").trim();
  const foundHasSignature = extracted?.hasSignature;
  const foundStatePrimary = (extracted?.stateCode || "").toUpperCase().trim();
  const foundCoveredStates = Array.from(
    new Set(
      [...(extracted?.coveredStates || []), foundStatePrimary]
        .map((s) => (s || "").toUpperCase().trim())
        .filter(Boolean)
    )
  );

  const isW9 = Boolean(extracted?.isInvalidW9) || /\bW-?9\b/i.test(foundForm);
  const isNotExemption = extracted?.isExemptionDocument === false;
  const isBlankForm =
    !isW9 &&
    !isNotExemption &&
    !isHeuristicFallback &&
    (Boolean(extracted?.isBlankForm) ||
      (!foundBuyer &&
        !foundTaxId &&
        !foundSignedDate &&
        !foundSignerName &&
        foundHasSignature !== true));

  const checks: VerificationCheckItem[] = [];

  // 1. Document Type & Blank Form Gate
  if (isW9) {
    checks.push({
      id: "document_type",
      label: "Document Type",
      status: "fail",
      badgeLabel: "Invalid Form",
      expected: "Sales Tax Exemption / Resale Certificate",
      found: "IRS Form W-9",
      detail: "Form W-9 is for federal tax reporting and cannot be used to exempt sales tax.",
      suggestedFixReason:
        `IRS Form W-9 cannot be accepted for sales tax exemption — please upload ${complianceRule.officialFormName}.`,
    });
  } else if (isNotExemption) {
    checks.push({
      id: "document_type",
      label: "Document Type",
      status: "fail",
      badgeLabel: "Invalid File",
      expected: "Sales Tax Exemption / Resale Certificate",
      found: extracted?.documentType || "Unrecognized document",
      detail: "Uploaded document does not appear to be a valid sales tax exemption certificate.",
      suggestedFixReason:
        `The uploaded file is not a valid exemption certificate — please upload ${complianceRule.officialFormName}.`,
    });
  } else if (isBlankForm) {
    const formLabelForMsg = foundForm || expectedFormLabel || complianceRule.officialFormName;
    const fieldNote =
      typeof extracted?.totalFormFields === "number" && extracted.totalFormFields > 0
        ? ` (0 of ${extracted.totalFormFields} form fields filled)`
        : "";
    checks.push({
      id: "document_type",
      label: "Document Type",
      status: "fail",
      badgeLabel: "Blank Form",
      expected: "Completed Sales Tax Exemption Certificate",
      found: foundForm ? `${foundForm} — Blank / Unfilled` : "Blank / Unfilled Form",
      detail: `The uploaded PDF is an empty form template with no buyer details filled in${fieldNote}.`,
      suggestedFixReason: `The uploaded ${formLabelForMsg} is blank — please fill out all required buyer fields (company name, tax ID, exemption reason, and signature/date) and re-upload.`,
    });
  } else if (isHeuristicFallback) {
    checks.push({
      id: "document_type",
      label: "Document Type",
      status: "warn",
      badgeLabel: "Manual Review",
      expected: "Sales Tax Exemption / Resale Certificate",
      found: "Could not read PDF text",
      detail:
        extracted?.notes ||
        "Automatic document scan could not read text from this file — review the PDF manually.",
    });
  } else {
    checks.push({
      id: "document_type",
      label: "Document Type",
      status: "pass",
      badgeLabel: "Match",
      expected: "Sales Tax Exemption / Resale Certificate",
      found:
        extracted?.documentType ||
        (exemptionType === "resale" ? "Resale Certificate" : "Sales Tax Exemption Certificate"),
      detail: "Confirmed as a filled sales tax exemption document.",
    });
  }

  // 2. Buyer Legal Name Match (Customer Record vs. Uploaded PDF)
  const nameMatch = compareCompanyNames(customer.companyName, foundBuyer);
  if (nameMatch === "match") {
    checks.push({
      id: "buyer_name",
      label: "Buyer Legal Name",
      status: "pass",
      badgeLabel: "Match",
      expected: customer.companyName,
      found: foundBuyer,
      detail: "Buyer name extracted from the PDF matches your customer record.",
    });
  } else if (nameMatch === "partial") {
    checks.push({
      id: "buyer_name",
      label: "Buyer Legal Name",
      status: "warn",
      badgeLabel: "Close Match",
      expected: customer.companyName,
      found: foundBuyer,
      detail: "Close match — confirm any DBA or legal entity suffix matches the billing account.",
    });
  } else if (nameMatch === "missing") {
    checks.push({
      id: "buyer_name",
      label: "Buyer Legal Name",
      status: isHeuristicFallback ? "warn" : "fail",
      badgeLabel: isHeuristicFallback ? "Review" : "Missing on PDF",
      expected: customer.companyName,
      found: isBlankForm ? "Blank on PDF" : "Missing on PDF",
      detail: isBlankForm
        ? "Purchaser name is blank on the uploaded PDF."
        : "Buyer legal name was not found on the uploaded PDF — check the document before approving.",
      suggestedFixReason:
        `Buyer legal name (${customer.companyName}) is missing on the certificate.`,
    });
  } else {
    checks.push({
      id: "buyer_name",
      label: "Buyer Legal Name",
      status: "fail",
      badgeLabel: "Mismatch",
      expected: customer.companyName,
      found: foundBuyer,
      detail: "Buyer name on the certificate does not match the customer record.",
      suggestedFixReason:
        `Buyer legal name on the certificate ("${foundBuyer}") does not match your account name ("${customer.companyName}").`,
    });
  }

  // 3. State & Form Acceptance (Official multi-state + single-state rules)
  const formAcceptanceList = evaluateMultiStateFormAcceptance({
    formNumber: foundForm || expectedFormLabel,
    exemptionType,
    claimedStates: [expectedState],
    primaryStateCode: foundStatePrimary || expectedState,
  });
  const stateEval = formAcceptanceList[0];
  const stateLabelFound = foundForm
    ? foundStatePrimary
      ? `${foundStatePrimary} · ${foundForm}`
      : foundForm
    : foundStatePrimary
    ? `${foundStatePrimary} (form not detected)`
    : "Missing on PDF";

  if (!foundForm) {
    checks.push({
      id: "state_form",
      label: "State & Form",
      status: "warn",
      badgeLabel: "Missing on PDF",
      expected: `${expectedState} · ${expectedFormLabel}`,
      found: stateLabelFound,
      detail: `Form number was not detected on the PDF — verify that the uploaded file is ${complianceRule.officialFormName}.`,
      suggestedFixReason: `Please upload ${complianceRule.officialFormName} for ${expectedState}.`,
    });
  } else if (stateEval?.status === "no_tax_state") {
    checks.push({
      id: "state_form",
      label: "State & Form",
      status: "info",
      badgeLabel: "Note",
      expected: `${expectedState} · No Statewide Tax`,
      found: stateLabelFound,
      detail: stateEval.reason,
    });
  } else if (stateEval?.status === "not_accepted") {
    checks.push({
      id: "state_form",
      label: "State & Form",
      status: "fail",
      badgeLabel: "Not Accepted",
      expected: `${expectedState} · ${expectedFormLabel}`,
      found: stateLabelFound,
      detail: stateEval.reason,
      suggestedFixReason: stateEval.recommendedForm
        ? `${foundForm} is not accepted in ${expectedState} — please submit ${stateEval.recommendedForm}.`
        : stateEval.reason,
    });
  } else if (stateEval?.status === "conditional") {
    checks.push({
      id: "state_form",
      label: "State & Form",
      status: "warn",
      badgeLabel: "Review",
      expected: `${expectedState} · ${expectedFormLabel}`,
      found: stateLabelFound,
      detail: stateEval.reason,
    });
  } else {
    const coversExpected =
      foundCoveredStates.length === 0 || foundCoveredStates.includes(expectedState);
    if (!coversExpected) {
      checks.push({
        id: "state_form",
        label: "State & Form",
        status: "fail",
        badgeLabel: "Mismatch",
        expected: `${expectedState} · ${expectedFormLabel}`,
        found: stateLabelFound,
        detail: `Certificate appears to cover ${foundCoveredStates.join(", ")} instead of ${expectedState}.`,
        suggestedFixReason: `This certificate does not cover ${expectedState} — please submit ${complianceRule.officialFormName}.`,
      });
    } else if (isBlankForm) {
      checks.push({
        id: "state_form",
        label: "State & Form",
        status: "warn",
        badgeLabel: "Unfilled Template",
        expected: `${expectedState} · ${expectedFormLabel}`,
        found: `${foundForm} (blank template)`,
        detail: `${foundForm} is an accepted form for ${expectedState}, but no buyer state or details are filled in.`,
      });
    } else {
      checks.push({
        id: "state_form",
        label: "State & Form",
        status: "pass",
        badgeLabel: "Match",
        expected: `${expectedState} · ${expectedFormLabel}`,
        found: stateLabelFound,
        detail: stateEval?.reason || `Accepted exemption form for ${expectedState}.`,
      });
    }
  }

  // 4. Tax ID / Permit Number + Direct State DOR Portal Link
  const compactTaxId = foundTaxId.replace(/[^A-Za-z0-9]/g, "");
  if (!foundTaxId) {
    checks.push({
      id: "tax_id",
      label: "Tax ID / Permit No.",
      status: isBlankForm ? "fail" : "warn",
      badgeLabel: "Missing on PDF",
      expected: `${expectedState} Seller's Permit or Tax ID`,
      found: isBlankForm ? "Blank on PDF" : "Missing on PDF",
      detail: "No permit or tax registration number was found on the PDF — verify the file or request it from the buyer.",
      suggestedFixReason: `Missing ${expectedState} tax registration or seller's permit number on the certificate.`,
      portalLabel: portal?.label,
      portalUrl: portal?.url,
    });
  } else if (compactTaxId.length < 5) {
    checks.push({
      id: "tax_id",
      label: "Tax ID / Permit No.",
      status: "warn",
      badgeLabel: "Review",
      expected: `${expectedState} Seller's Permit or Tax ID`,
      found: foundTaxId,
      detail: "Tax ID looks shorter than standard state permit numbers — verify the full ID on the PDF.",
      suggestedFixReason: "Tax registration / permit number appears incomplete — please provide the full permit number.",
      portalLabel: portal?.label,
      portalUrl: portal?.url,
    });
  } else {
    checks.push({
      id: "tax_id",
      label: "Tax ID / Permit No.",
      status: "pass",
      badgeLabel: "Match",
      expected: `${expectedState} Seller's Permit or Tax ID`,
      found: foundTaxId,
      detail: portal
        ? "Permit number read from PDF. Use the state portal link to confirm active status."
        : "Permit or tax registration number read from PDF.",
      portalLabel: portal?.label,
      portalUrl: portal?.url,
    });
  }

  // 5. Signature & Signed Date (Form-aware: SSTGB F0003 & MTC Uniform always require signature + date)
  if (!formRequiresBuyerSignature) {
    checks.push({
      id: "signature_date",
      label: "Signature & Date",
      status: "pass",
      badgeLabel: "Not Required",
      expected: "Not required (state-issued)",
      found: foundSignedDate ? `Issued ${formatShortDate(foundSignedDate)}` : "State-issued permit",
      detail: `${expectedState} issues this permit directly — no buyer signature is required.`,
    });
  } else if (foundHasSignature === false || (foundHasSignature === undefined && !foundSignedDate)) {
    checks.push({
      id: "signature_date",
      label: "Signature & Date",
      status: isHeuristicFallback ? "warn" : "fail",
      badgeLabel: isHeuristicFallback ? "Review" : "Missing on PDF",
      expected: "Authorized signature & date",
      found: isBlankForm ? "Blank on PDF" : "Signature missing",
      detail:
        formFamily === "sst_f0003" || formFamily === "mtc_uniform"
          ? `${foundForm || formForRulePreview} requires an authorized buyer signature and date to be valid.`
          : `${expectedState} requires an authorized buyer signature on this form.`,
      suggestedFixReason: "Missing authorized buyer signature and date — please sign, date, and re-upload the certificate.",
    });
  } else if (!foundSignedDate) {
    checks.push({
      id: "signature_date",
      label: "Signature & Date",
      status: "warn",
      badgeLabel: "Missing Date",
      expected: "Authorized signature & date",
      found: foundSignerName ? `Signed by ${foundSignerName} (date missing)` : "Signed (date missing)",
      detail: "Signature detected, but the signed date is missing — verify the date on the document.",
      suggestedFixReason: "Missing signed date on the certificate — please date and re-upload.",
    });
  } else {
    checks.push({
      id: "signature_date",
      label: "Signature & Date",
      status: "pass",
      badgeLabel: "Match",
      expected: "Authorized signature & date",
      found: foundSignerName
        ? `${foundSignerName} · ${formatShortDate(foundSignedDate)}`
        : `Signed ${formatShortDate(foundSignedDate)}`,
      detail: "Authorized buyer signature and date are present on the PDF.",
    });
  }

  // 6. Expiration & Validity Window
  if (foundExpirationDate) {
    const expDays = daysUntilDate(foundExpirationDate);
    const formattedExp = formatShortDate(foundExpirationDate);
    if (expDays !== null && expDays < 0) {
      const ago = Math.abs(expDays);
      checks.push({
        id: "expiration",
        label: "Expiration & Validity",
        status: "fail",
        badgeLabel: "Expired",
        expected: validityRule.shortLabel,
        found: `Expired ${formattedExp}`,
        detail: `Expired ${ago} day${ago === 1 ? "" : "s"} ago — a current renewal certificate is required.`,
        suggestedFixReason: `Certificate expired on ${formattedExp} — please upload a current renewal certificate.`,
      });
    } else if (expDays !== null && expDays <= 60) {
      checks.push({
        id: "expiration",
        label: "Expiration & Validity",
        status: "warn",
        badgeLabel: "Expiring Soon",
        expected: validityRule.shortLabel,
        found: `Expires ${formattedExp} (${expDays}d)`,
        detail: `Expiring soon — plan to collect a renewal before ${formattedExp}.`,
      });
    } else {
      checks.push({
        id: "expiration",
        label: "Expiration & Validity",
        status: "pass",
        badgeLabel: "Match",
        expected: validityRule.shortLabel,
        found: `Valid through ${formattedExp}`,
        detail: validityRule.statutoryNote,
      });
    }
  } else if (isBlankForm) {
    checks.push({
      id: "expiration",
      label: "Expiration & Validity",
      status: "warn",
      badgeLabel: "Missing on PDF",
      expected: validityRule.shortLabel,
      found: "Blank on PDF",
      detail: "No issue or expiration date is filled in on the uploaded PDF.",
    });
  } else if (complianceRule.requiresExpiry || validityRule.kind === "annual_dec31") {
    checks.push({
      id: "expiration",
      label: "Expiration & Validity",
      status: "warn",
      badgeLabel: "Missing on PDF",
      expected: validityRule.shortLabel,
      found: "Expiration date missing",
      detail: `${expectedState} certificates expire (${validityRule.shortLabel}) — verify the expiration date on the PDF.`,
      suggestedFixReason: `Missing expiration date on ${expectedState} certificate — please upload a current certificate with a visible expiration date.`,
    });
  } else {
    checks.push({
      id: "expiration",
      label: "Expiration & Validity",
      status: "pass",
      badgeLabel: "Match",
      expected: validityRule.shortLabel,
      found: "Blanket (No fixed expiry)",
      detail: validityRule.statutoryNote,
    });
  }

  const passedCount = checks.filter((c) => c.status === "pass" || c.status === "info").length;
  const warningCount = checks.filter((c) => c.status === "warn").length;
  const blockerCount = checks.filter((c) => c.status === "fail").length;
  const totalCount = checks.length;
  const confidencePct = normalizeConfidencePct(extracted?.confidence);
  const lowConfidence = confidencePct !== undefined && confidencePct < 75;

  let readiness: VerificationReadiness = "ready";
  let readinessLabel = "Ready to Approve";
  let readinessSummary = `All ${totalCount} document and state checks passed.`;

  if (isBlankForm) {
    readiness = "action_required";
    readinessLabel = "Blank Form";
    readinessSummary =
      "Uploaded PDF is a blank, unfilled form template. Request a completed, signed copy from the customer.";
  } else if (blockerCount > 0) {
    readiness = "action_required";
    readinessLabel = "Action Required";
    readinessSummary = `${blockerCount} issue${blockerCount === 1 ? "" : "s"} found on the PDF that must be fixed before approval.`;
  } else if (isHeuristicFallback || lowConfidence) {
    readiness = "needs_review";
    readinessLabel = "Needs Review";
    readinessSummary = isHeuristicFallback
      ? "Automatic scan could not read text from this file — review the PDF manually before approving."
      : `Scan confidence is ${confidencePct}% — confirm extracted fields against the PDF before approving.`;
  } else if (warningCount > 0) {
    readiness = "needs_review";
    readinessLabel = "Needs Review";
    readinessSummary = `${passedCount} of ${totalCount} checks passed · ${warningCount} item${warningCount === 1 ? "" : "s"} to confirm.`;
  }

  const fixReasons = checks
    .filter((c) => (c.status === "fail" || c.status === "warn") && c.suggestedFixReason)
    .map((c) => c.suggestedFixReason as string);

  const suggestedCorrectionReason =
    isBlankForm && checks[0]?.suggestedFixReason
      ? checks[0].suggestedFixReason
      : fixReasons.length > 0
        ? fixReasons.join(" ")
        : "Please upload a signed, complete exemption certificate.";

  return {
    readiness,
    readinessLabel,
    readinessSummary,
    passedCount,
    warningCount,
    blockerCount,
    totalCount,
    hasDocumentScan,
    isBlankForm,
    scannedAt: extracted?.scannedAt,
    confidence: confidencePct,
    checks,
    suggestedCorrectionReason,
  };
}
