import { EcmCustomer, getCustomerCertificates } from "@/lib/ecm/ecmTypes";
import { evaluateMultiStateFormAcceptance, getStateComplianceRule } from "@/lib/ecm/ecmStateRules";
import type { OcrExtractedCertificate } from "@/app/api/ecm/ocr-certificate/route";

export type OcrMatchConfidence = "high" | "medium" | "low" | "none";
export type OcrMatchStatus = "matched" | "possible_match" | "multiple_matches" | "no_match";
export type OcrDuplicateStatus = "none" | "possible_duplicate" | "existing_certificate";

export interface OcrCustomerCandidate {
  customerId: string;
  companyName: string;
  stateCode: string;
  score: number;
  reason: string;
}

export interface OcrCustomerMatchResult {
  matchedCustomerId: string | null;
  status: OcrMatchStatus;
  confidence: OcrMatchConfidence;
  reason: string;
  tieDetected: boolean;
  candidates: OcrCustomerCandidate[];
}

export type OcrTriageBucket =
  | "ready_to_review"
  | "needs_review"
  | "suggested_reject"
  | "duplicate"
  | "unsupported";

export interface OcrTriageResult {
  bucket: OcrTriageBucket;
  bucketLabel: string;
  reasons: string[];
  duplicateStatus: OcrDuplicateStatus;
  duplicateOfCertId?: string;
  duplicateOfCustomerId?: string;
  duplicateOfBatchId?: string;
  duplicateSummary?: string;
}

export interface BatchDuplicateSibling {
  id: string;
  fileName: string;
  contentHash?: string;
  buyerName: string;
  stateCode: string;
  formNumber: string;
  taxId: string;
  targetCustomerId: string;
}

const LEGAL_SUFFIX_RE =
  /\b(inc|incorporated|llc|l\.l\.c|corp|corporation|ltd|limited|co|company|lp|llp|pllc|pc|p\.c|dba|the)\b/g;

export function normalizeCompanyName(raw: string): string {
  return (raw || "")
    .toLowerCase()
    .replace(/[.,&'’"()\-/]/g, " ")
    .replace(LEGAL_SUFFIX_RE, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSimilarity(a: string, b: string): number {
  const na = normalizeCompanyName(a);
  const nb = normalizeCompanyName(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1.0;
  if (na.includes(nb) || nb.includes(na)) {
    const ratio = Math.min(na.length, nb.length) / Math.max(na.length, nb.length);
    return 0.78 + ratio * 0.18;
  }
  const ta = new Set(na.split(" ").filter((t) => t.length >= 2));
  const tb = new Set(nb.split(" ").filter((t) => t.length >= 2));
  if (ta.size === 0 || tb.size === 0) return 0;
  let inter = 0;
  for (const t of ta) {
    if (tb.has(t)) inter++;
  }
  const union = new Set([...ta, ...tb]).size;
  return union > 0 ? inter / union : 0;
}

/**
 * Matches an extracted certificate against existing workspace customers.
 * Priority: 1. Tax ID, 2. Exact normalized legal name, 3. Email/alias, 4. Fuzzy name + state.
 */
export function matchCustomerByOcr(
  extracted: OcrExtractedCertificate,
  customers: EcmCustomer[]
): OcrCustomerMatchResult {
  if (!customers || customers.length === 0) {
    return {
      matchedCustomerId: null,
      status: "no_match",
      confidence: "none",
      reason: "No existing customers in workspace yet.",
      tieDetected: false,
      candidates: [],
    };
  }

  const cleanTaxId = (extracted.taxId || "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  const extractedEmail = (extracted.contactEmail || "").trim().toLowerCase();
  const extractedDomain = extractedEmail.includes("@") ? extractedEmail.split("@")[1] : "";
  const normBuyer = normalizeCompanyName(extracted.buyerLegalName || extracted.buyerCompanyName || "");
  const scored: OcrCustomerCandidate[] = [];

  for (const c of customers) {
    const normCust = normalizeCompanyName(c.companyName);
    let score = tokenSimilarity(extracted.buyerLegalName || extracted.buyerCompanyName || "", c.companyName);
    let reason = "Similar company name";

    if (normBuyer && normCust && normBuyer === normCust) {
      score = Math.max(score, 0.96);
      reason = "Exact normalized legal company name";
    }

    // Priority 1: Tax ID match across existing customer certificates
    if (cleanTaxId.length >= 5) {
      const certs = getCustomerCertificates(c);
      const hasTaxIdMatch = certs.some(
        (cert) => cert.taxId.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() === cleanTaxId
      );
      if (hasTaxIdMatch) {
        score = Math.max(score, 0.98);
        reason = "Matched existing Tax ID / permit number";
      }
    }

    // Priority 3: Known contact email or company domain / customer code alias
    const custEmail = (c.contactEmail || "").trim().toLowerCase();
    const custDomain = custEmail.includes("@") ? custEmail.split("@")[1] : "";
    if (extractedEmail && custEmail && extractedEmail === custEmail && score < 0.92) {
      score = Math.max(score, 0.91);
      reason = "Matched buyer contact email";
    } else if (
      extractedDomain &&
      custDomain &&
      extractedDomain === custDomain &&
      !/^(gmail|yahoo|outlook|hotmail|icloud|proton)\./i.test(extractedDomain) &&
      score >= 0.3
    ) {
      score = Math.max(score, 0.84);
      reason = "Matched company email domain";
    }

    // Small boost if state matches
    if (score >= 0.45 && extracted.stateCode && c.stateCode === extracted.stateCode) {
      score = Math.min(1, score + 0.04);
      if (reason === "Similar company name") {
        reason = `Similar company name + ${extracted.stateCode} state match`;
      }
    }

    if (score >= 0.38) {
      scored.push({
        customerId: c.id,
        companyName: c.companyName,
        stateCode: c.stateCode,
        score: Number(score.toFixed(2)),
        reason,
      });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const second = scored[1];

  if (!top) {
    return {
      matchedCustomerId: null,
      status: "no_match",
      confidence: "none",
      reason: "No matching customer found in directory.",
      tieDetected: false,
      candidates: [],
    };
  }

  const tieDetected = Boolean(second && Math.abs(top.score - second.score) <= 0.06 && top.score < 0.95);

  let confidence: OcrMatchConfidence = "low";
  let status: OcrMatchStatus = "possible_match";
  if (tieDetected) {
    confidence = "medium";
    status = "multiple_matches";
  } else if (top.score >= 0.88) {
    confidence = "high";
    status = "matched";
  } else if (top.score >= 0.6) {
    confidence = "medium";
    status = "possible_match";
  } else {
    confidence = "low";
    status = "possible_match";
  }

  return {
    matchedCustomerId: status === "matched" ? top.customerId : null,
    status,
    confidence,
    reason: tieDetected
      ? `Multiple close matches (${top.companyName}, ${second?.companyName})`
      : top.reason,
    tieDetected,
    candidates: scored.slice(0, 5),
  };
}

/**
 * Classifies an extracted certificate into a transparent triage bucket with duplicate checks
 * against BOTH existing workspace certificates AND sibling documents in the same batch.
 * Note: Multiple certificates for the same buyer across DIFFERENT states or forms are NOT duplicates.
 */
export function classifyOcrCertificate(
  extracted: OcrExtractedCertificate,
  match: OcrCustomerMatchResult,
  customers: EcmCustomer[],
  options?: {
    contentHash?: string;
    batchSiblings?: BatchDuplicateSibling[];
    selectedCustomerId?: string | null;
  }
): OcrTriageResult {
  const reasons: string[] = [];

  // 1. Unsupported / non-exemption file (e.g., invoice or random PDF)
  if (!extracted.isExemptionDocument && !extracted.isInvalidW9) {
    return {
      bucket: "unsupported",
      bucketLabel: "Unsupported",
      duplicateStatus: "none",
      reasons: [
        extracted.notes || "This file does not appear to be a U.S. sales tax exemption certificate.",
      ],
    };
  }

  // 2. Hard reject: IRS Form W-9
  if (extracted.isInvalidW9) {
    return {
      bucket: "suggested_reject",
      bucketLabel: "W-9 flagged",
      duplicateStatus: "none",
      reasons: [
        "IRS Form W-9 detected — a W-9 only confirms federal taxpayer identity and is not a valid state sales tax exemption certificate.",
      ],
    };
  }

  // 2b. Hard reject: Blank / unfilled form template
  if (extracted.isBlankForm) {
    return {
      bucket: "suggested_reject",
      bucketLabel: "Blank form",
      duplicateStatus: "none",
      reasons: [
        "Uploaded PDF appears to be a blank, unfilled form template with no buyer details or signature.",
      ],
    };
  }

  // 3. Duplicate check against existing workspace certificates
  const cleanTaxId = (extracted.taxId || "").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
  const stateUpper = (extracted.stateCode || "").trim().toUpperCase();
  const formLower = (extracted.formNumber || "").trim().toLowerCase();
  const resolvedCustId = options?.selectedCustomerId || match.matchedCustomerId || match.candidates[0]?.customerId || null;

  if (resolvedCustId && stateUpper) {
    const matchedCust = customers.find((c) => c.id === resolvedCustId);
    if (matchedCust) {
      const existing = getCustomerCertificates(matchedCust).find((cert) => {
        if (cert.reviewStatus === "rejected") return false;
        const sameState = cert.stateCode.toUpperCase() === stateUpper;
        if (!sameState) return false;
        const sameForm = Boolean(formLower && cert.formNumber.trim().toLowerCase() === formLower);
        const sameTax = Boolean(
          cleanTaxId.length >= 5 &&
            cert.taxId.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() === cleanTaxId
        );
        return sameForm || sameTax;
      });
      if (existing) {
        const summary = `${matchedCust.companyName} already has ${existing.formNumber} for ${existing.stateCode} on file (${existing.reviewStatus === "approved" ? "Approved" : "Pending Review"}).`;
        return {
          bucket: "duplicate",
          bucketLabel: "Existing certificate found",
          duplicateStatus: "existing_certificate",
          duplicateOfCertId: existing.id,
          duplicateOfCustomerId: matchedCust.id,
          duplicateSummary: summary,
          reasons: [summary],
        };
      }
    }
  }

  // 3b. Duplicate check against other documents in the current batch
  if (options?.batchSiblings && options.batchSiblings.length > 0) {
    const normBuyer = normalizeCompanyName(extracted.buyerLegalName || extracted.buyerCompanyName || "");
    const batchMatch = options.batchSiblings.find((sib) => {
      if (options.contentHash && sib.contentHash && sib.contentHash === options.contentHash) {
        return true;
      }
      const sameState = stateUpper && sib.stateCode.toUpperCase() === stateUpper;
      if (!sameState) return false;
      const sameBuyer =
        (resolvedCustId && sib.targetCustomerId === resolvedCustId) ||
        (normBuyer && normalizeCompanyName(sib.buyerName) === normBuyer);
      if (!sameBuyer) return false;
      const sameForm = Boolean(formLower && sib.formNumber.trim().toLowerCase() === formLower);
      const sameTax = Boolean(
        cleanTaxId.length >= 5 &&
          sib.taxId.replace(/[^a-zA-Z0-9]/g, "").toLowerCase() === cleanTaxId
      );
      return sameForm || sameTax;
    });
    if (batchMatch) {
      const summary = `Matches another document in this batch (${batchMatch.fileName} — ${batchMatch.stateCode} ${batchMatch.formNumber}).`;
      return {
        bucket: "duplicate",
        bucketLabel: "Possible duplicate",
        duplicateStatus: "possible_duplicate",
        duplicateOfBatchId: batchMatch.id,
        duplicateSummary: summary,
        reasons: [summary],
      };
    }
  }

  // 4. Evaluate expiration
  if (extracted.expirationDate && /^\d{4}-\d{2}-\d{2}$/.test(extracted.expirationDate)) {
    const expMs = new Date(`${extracted.expirationDate}T00:00:00`).getTime();
    if (expMs < new Date().setHours(0, 0, 0, 0)) {
      reasons.push(`Certificate expired on ${extracted.expirationDate}.`);
      return {
        bucket: "suggested_reject",
        bucketLabel: "Expired",
        duplicateStatus: "none",
        reasons,
      };
    }
  }

  // 5. Evaluate multi-state / state form acceptance
  const claimed =
    extracted.coveredStates.length > 0
      ? extracted.coveredStates
      : extracted.stateCode
        ? [extracted.stateCode]
        : [];
  const evals =
    claimed.length > 0
      ? evaluateMultiStateFormAcceptance({
          formNumber: extracted.formNumber,
          exemptionType: extracted.exemptionType,
          claimedStates: claimed,
          primaryStateCode: extracted.stateCode || claimed[0],
        })
      : [];

  const notAccepted = evals.filter((e) => e.status === "not_accepted");
  const conditional = evals.filter((e) => e.status === "conditional");

  // 6. Signature & state acceptance warnings (SSTGB F0003 & MTC Uniform always require buyer signature)
  const formLowerForSig = (extracted.formNumber || "").toLowerCase();
  const isMultiStateSignedForm =
    formLowerForSig.includes("f0003") || formLowerForSig.includes("mtc");
  const primaryStateForRule = extracted.stateCode || claimed[0] || "";
  const stateRule = primaryStateForRule
    ? getStateComplianceRule(primaryStateForRule, extracted.exemptionType)
    : null;
  const isStateIssuedNoBuyerSig = Boolean(
    !isMultiStateSignedForm &&
      stateRule &&
      (stateRule.submissionMode === "upload_only" || !stateRule.requiresSignature)
  );
  if (!extracted.hasSignature && !isStateIssuedNoBuyerSig) {
    reasons.push("No signature detected — verify signature on the original document before approving.");
  }
  if (claimed.length > 0 && notAccepted.length === claimed.length) {
    reasons.push(notAccepted[0].reason);
  }

  // 7. Needs Review checks
  if (!extracted.buyerLegalName) reasons.push("Buyer legal name could not be read clearly.");
  if (!extracted.stateCode) reasons.push("State could not be detected — please select the state.");
  if (!extracted.taxId) reasons.push("State permit / Tax ID number was not detected.");
  if (notAccepted.length > 0 && notAccepted.length < claimed.length) {
    reasons.push(
      `Form not accepted in: ${notAccepted.map((e) => e.stateCode).join(", ")} (separate state form required).`
    );
  }
  if (conditional.length > 0) {
    reasons.push(
      `Conditional acceptance in: ${conditional.map((e) => e.stateCode).join(", ")} — verify state rules.`
    );
  }
  if (match.status === "multiple_matches") {
    reasons.push("Multiple customers matched closely — please confirm the right customer.");
  } else if (match.status === "no_match" || match.status === "possible_match") {
    reasons.push("Customer match is not confirmed — select an existing customer, create a new one, or leave unmatched for review.");
  }
  if (typeof extracted.confidence === "number" && extracted.confidence < 70) {
    reasons.push("Low extraction confidence — double-check fields against the original document.");
  }

  if (reasons.length > 0) {
    return {
      bucket: "needs_review",
      bucketLabel: "Needs review",
      duplicateStatus: "none",
      reasons,
    };
  }

  return {
    bucket: "ready_to_review",
    bucketLabel: "Ready for review",
    duplicateStatus: "none",
    reasons: ["Fields extracted and ready for Pending Review verification."],
  };
}
