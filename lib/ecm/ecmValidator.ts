import {
  EcmCertificate,
  EcmCustomer,
  EcmCustomerStatus,
  ValidationIssue,
  getCustomerCertificates,
} from "@/lib/ecm/ecmTypes";
import { getStateComplianceRule, isNoSalesTaxState } from "@/lib/ecm/ecmStateRules";

export interface ValidationInput {
  buyerLegalName: string;
  stateCode: string;
  expectedStateCode: string;
  formNumber: string;
  taxId: string;
  hasSignature: boolean;
  signedDate: string;
  expirationDate: string;
  exemptionType: EcmCustomer["exemptionType"];
}

export interface ValidationResult {
  score: number;
  issues: ValidationIssue[];
  recommendedStatus: EcmCustomerStatus;
}

export function parseStrictCalendarDate(dateStr: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((dateStr || "").trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function daysUntilDate(dateStr: string): number | null {
  if (!dateStr) return null;
  const parsed = parseStrictCalendarDate(dateStr);
  if (!parsed) return null;
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const targetUtc = Date.UTC(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

export function validateCertificateSubmission(input: ValidationInput): ValidationResult {
  const issues: ValidationIssue[] = [];
  let score = 100;
  const stateRule = getStateComplianceRule(input.stateCode, input.exemptionType);

  if (!input.buyerLegalName.trim()) {
    issues.push({
      severity: "error",
      code: "MISSING_BUYER_NAME",
      message: "Buyer legal entity name is blank.",
    });
    score -= 20;
  }

  if (stateRule.requiresSignature && !input.hasSignature) {
    issues.push({
      severity: "error",
      code: "MISSING_SIGNATURE",
      message: "Authorized buyer signature is missing — state auditors disallow unsigned buyer-completed certificates.",
    });
    score -= 35;
  }

  if (input.signedDate && !parseStrictCalendarDate(input.signedDate)) {
    issues.push({
      severity: "error",
      code: "INVALID_SIGNED_DATE",
      message: `Signed date '${input.signedDate}' is not a valid calendar date.`,
    });
    score -= 20;
  } else if (stateRule.requiresSignature && !input.signedDate) {
    issues.push({
      severity: "warning",
      code: "MISSING_SIGNED_DATE",
      message: "Execution / signed date was not provided.",
    });
    score -= 10;
  }

  const cleanedTaxId = input.taxId.replace(/[^a-zA-Z0-9-]/g, "");
  const isNoSalesTax = isNoSalesTaxState(input.stateCode);
  if (input.exemptionType !== "co_negotiated_msa" && !isNoSalesTax) {
    if (!cleanedTaxId || cleanedTaxId.length < 6) {
      issues.push({
        severity: "error",
        code: "INVALID_TAX_ID",
        message: "State Tax ID / Seller's Permit / FEIN is missing or shorter than 6 characters.",
      });
      score -= 30;
    }
  } else if (
    input.exemptionType === "co_negotiated_msa" &&
    !input.formNumber.toLowerCase().includes("msa") &&
    !input.formNumber.toLowerCase().includes("agreement")
  ) {
    issues.push({
      severity: "warning",
      code: "CO_MSA_LABEL",
      message: "Colorado HB 26-1223 requires an individually negotiated, signed MSA (not click-through ToS).",
    });
    score -= 10;
  }

  if (
    input.stateCode &&
    input.expectedStateCode &&
    input.stateCode.toUpperCase() !== input.expectedStateCode.toUpperCase()
  ) {
    issues.push({
      severity: "error",
      code: "STATE_MISMATCH",
      message: `Uploaded form state (${input.stateCode}) does not match customer's nexus state (${input.expectedStateCode}).`,
    });
    score -= 25;
  }

  if (input.exemptionType === "ca_direct_pay_5m" && !input.formNumber.toUpperCase().includes("230")) {
    issues.push({
      severity: "warning",
      code: "CA_DIRECT_PAY_FORM",
      message: "California >$5M SB 122 Direct-Pay transfers typically require CDTFA-400-DP or an official CDTFA Direct-Pay Permit copy.",
    });
    score -= 10;
  }

  if (input.exemptionType === "ca_rd_partial" && !input.formNumber.toUpperCase().includes("230-M")) {
    issues.push({
      severity: "warning",
      code: "CA_RD_FORM",
      message: "California R&D 3.9375% partial exemption under Reg. 1525.4 requires CDTFA-230-M.",
    });
    score -= 10;
  }

  if (stateRule.requiresExpiry && !input.expirationDate) {
    issues.push({
      severity: "error",
      code: "STATE_EXPIRY_REQUIRED",
      message: `${stateRule.officialFormName} requires an expiration date for audit validity.`,
    });
    score -= 20;
  }

  if (input.expirationDate) {
    const days = daysUntilDate(input.expirationDate);
    if (days === null) {
      issues.push({
        severity: "error",
        code: "INVALID_EXPIRATION_DATE",
        message: `Expiration date '${input.expirationDate}' is not a valid calendar date.`,
      });
      score -= 25;
    } else if (days < 0) {
      issues.push({
        severity: "error",
        code: "CERTIFICATE_EXPIRED",
        message: `Certificate expired ${Math.abs(days)} day(s) ago on ${input.expirationDate}.`,
      });
      score -= 40;
    } else if (days <= 60) {
      issues.push({
        severity: "warning",
        code: "EXPIRING_SOON",
        message: `Certificate expires in ${days} day(s) (${input.expirationDate}) — queue automated renewal outreach.`,
      });
      score -= 5;
    }
  }

  score = Math.max(0, Math.min(100, score));
  const hasErrors = issues.some((i) => i.severity === "error");

  return {
    score,
    issues,
    recommendedStatus: hasErrors ? "needs_fix" : "pending_review",
  };
}

/**
 * Status of the customer as a whole, derived from EVERY certificate they hold
 * rather than only the legacy `certificate` field.
 *
 * Resolution order (worst-wins, because compliance risk is set by the weakest
 * document on file):
 *   no certificates at all            -> "missing"
 *   any rejected cert                 -> "needs_fix"
 *   any cert with error-severity issue-> "needs_fix"
 *   any cert still pending review     -> "pending_review"
 *   all certs lapsed                  -> "expired"
 *   any cert lapsing within 60 days   -> "expiring_soon"
 *   otherwise                         -> "valid"
 *
 * A customer holding one good certificate and one lapsed certificate is NOT
 * "valid": the lapsed document is still an audit exposure.
 */
export function computeLiveCustomerStatus(customer: EcmCustomer): EcmCustomerStatus {
  const certs = getCustomerCertificates(customer);
  if (certs.length === 0) return "missing";

  /** Every jurisdiction a certificate claims, upper-cased. */
  const statesOf = (cert: EcmCertificate): string[] => {
    const covered = (cert.coveredStates || []).map((s) => s.toUpperCase());
    if (covered.length > 0) return covered;
    return cert.stateCode ? [cert.stateCode.toUpperCase()] : [];
  };

  let anyPending = false;
  let anyExpiring = false;
  let anyActive = false;
  const activeStates = new Set<string>();
  const lapsed: EcmCertificate[] = [];

  for (const cert of certs) {
    if (cert.reviewStatus === "rejected") return "needs_fix";
    if (cert.reviewStatus === "pending_review") {
      if (cert.validationIssues?.some((i) => i.severity === "error")) return "needs_fix";
      anyPending = true;
      continue;
    }

    if (cert.expirationDate) {
      const days = daysUntilDate(cert.expirationDate);
      if (days !== null && days < 0) {
        lapsed.push(cert);
        continue;
      }
      if (days !== null && days <= 60) anyExpiring = true;
    }

    anyActive = true;
    for (const st of statesOf(cert)) activeStates.add(st);
  }

  if (anyActive) {
    // A lapsed certificate is only harmless when a *currently valid* document
    // covers the same jurisdiction (that is the normal renewal trail). A lapse
    // that leaves a state uncovered is real exposure and must not read as
    // "valid" just because some other certificate happens to be current.
    const uncoveredLapse = lapsed.some((cert) => {
      const states = statesOf(cert);
      if (states.length === 0) return true;
      return states.some((st) => !activeStates.has(st));
    });
    if (uncoveredLapse) return "expired";
    return anyExpiring ? "expiring_soon" : "valid";
  }
  if (anyPending) return "pending_review";
  return "expired";
}

export interface ClassifiedCertificate {
  cert: EcmCertificate;
  isSuperseded: boolean;
  supersededById?: string;
  supersededReason?: string;
  daysLeft: number | null;
  liveState: "valid" | "expiring_soon" | "expired" | "pending_review" | "needs_fix";
}

function getCertCoveredStates(cert: EcmCertificate, fallbackState?: string): string[] {
  const raw =
    cert.coveredStates && cert.coveredStates.length > 0
      ? cert.coveredStates
      : cert.stateCode
        ? [cert.stateCode]
        : fallbackState
          ? [fallbackState]
          : [];
  return Array.from(new Set(raw.map((s) => s.trim().toUpperCase()).filter(Boolean)));
}

function getCertTimestamp(cert: EcmCertificate): number {
  const u = Date.parse(cert.uploadedAt || "");
  if (Number.isFinite(u)) return u;
  const s = Date.parse(cert.signedDate || "");
  return Number.isFinite(s) ? s : 0;
}

/**
 * Evaluates a single certificate's live compliance status using the same 60-day
 * warning threshold and calendar-date math as computeLiveCustomerStatus.
 */
export function computeCertificateLiveStatus(cert: EcmCertificate): EcmCustomerStatus {
  if (cert.reviewStatus === "rejected") return "needs_fix";
  if (cert.reviewStatus === "pending_review") {
    if (cert.validationIssues?.some((i) => i.severity === "error")) return "needs_fix";
    return "pending_review";
  }
  if (cert.expirationDate) {
    const days = daysUntilDate(cert.expirationDate);
    if (days !== null && days < 0) return "expired";
    if (days !== null && days <= 60) return "expiring_soon";
  }
  return "valid";
}

/**
 * Evaluates a customer's live compliance status strictly for one jurisdiction.
 * Shared across Reports, CSV/Excel exports, and Audit ZIP packages.
 */
export function computeCustomerStatusForState(
  customer: Pick<EcmCustomer, "stateCode" | "certificate" | "certificates">,
  stateCode: string
): EcmCustomerStatus {
  const target = (stateCode || "").trim().toUpperCase();
  const stateCerts = getCustomerCertificates(customer).filter((cert) => {
    const covered = (cert.coveredStates || []).map((s) => s.toUpperCase());
    const primary = (cert.stateCode || "").toUpperCase();
    return primary === target || covered.includes(target);
  });
  if (stateCerts.length === 0) return "missing";

  let hasValid = false;
  let hasExpiringSoon = false;
  let hasPending = false;
  let hasExpired = false;
  let hasRejected = false;
  for (const cert of stateCerts) {
    const st = computeCertificateLiveStatus(cert);
    if (st === "valid") hasValid = true;
    else if (st === "expiring_soon") hasExpiringSoon = true;
    else if (st === "pending_review") hasPending = true;
    else if (st === "expired") hasExpired = true;
    else if (st === "needs_fix") hasRejected = true;
  }
  if (hasValid) return "valid";
  if (hasExpiringSoon) return "expiring_soon";
  if (hasPending) return "pending_review";
  if (hasExpired) return "expired";
  if (hasRejected) return "needs_fix";
  return "missing";
}

/**
 * Classifies a customer's certificates into Active vs. Archived/Superseded.
 * A certificate is marked superseded when a newer approved, non-expired certificate
 * covers all of its jurisdictions (and matching exemption type when specified).
 * Pending-review uploads are never marked superseded so reviewers always see them.
 */
export function classifyCustomerCertificates(
  customer: Pick<EcmCustomer, "stateCode" | "exemptionType" | "certificate" | "certificates">
): {
  active: ClassifiedCertificate[];
  archived: ClassifiedCertificate[];
  all: ClassifiedCertificate[];
} {
  const certs = getCustomerCertificates(customer);
  if (certs.length === 0) return { active: [], archived: [], all: [] };

  const sorted = [...certs].sort((a, b) => getCertTimestamp(b) - getCertTimestamp(a));

  const evalSingle = (
    cert: EcmCertificate
  ): { daysLeft: number | null; liveState: ClassifiedCertificate["liveState"] } => {
    const daysLeft = cert.expirationDate ? daysUntilDate(cert.expirationDate) : null;
    if (cert.reviewStatus === "rejected") return { daysLeft, liveState: "needs_fix" };
    if (cert.reviewStatus === "pending_review") {
      if (cert.validationIssues?.some((i) => i.severity === "error")) {
        return { daysLeft, liveState: "needs_fix" };
      }
      return { daysLeft, liveState: "pending_review" };
    }
    if (daysLeft !== null && daysLeft < 0) return { daysLeft, liveState: "expired" };
    if (daysLeft !== null && daysLeft <= 60) return { daysLeft, liveState: "expiring_soon" };
    return { daysLeft, liveState: "valid" };
  };

  const classified: ClassifiedCertificate[] = sorted.map((cert) => {
    const { daysLeft, liveState } = evalSingle(cert);
    return { cert, isSuperseded: false, daysLeft, liveState };
  });

  // Newer valid/expiring_soon approved certificates can supersede older certs covering the same states
  for (let i = 0; i < classified.length; i++) {
    const item = classified[i];
    if (item.liveState === "pending_review") continue;
    const itemStates = getCertCoveredStates(item.cert, customer.stateCode);
    if (itemStates.length === 0) continue;
    const itemType = item.cert.exemptionType || customer.exemptionType;

    // Look for any strictly newer (index < i) approved & currently active cert covering all of itemStates
    for (let j = 0; j < i; j++) {
      const newer = classified[j];
      if (newer.cert.reviewStatus !== "approved") continue;
      if (newer.liveState !== "valid" && newer.liveState !== "expiring_soon") continue;

      const newerStates = new Set(getCertCoveredStates(newer.cert, customer.stateCode));
      const coversAllStates = itemStates.every((st) => newerStates.has(st));
      if (!coversAllStates) continue;

      const newerType = newer.cert.exemptionType || customer.exemptionType;
      const sameTypeOrLapsed =
        newerType === itemType || item.liveState === "expired" || item.liveState === "needs_fix";
      if (!sameTypeOrLapsed) continue;

      item.isSuperseded = true;
      item.supersededById = newer.cert.id;
      item.supersededReason = `Replaced by newer ${newer.cert.formNumber || "certificate"} (${newer.cert.stateCode})`;
      break;
    }
  }

  const active = classified.filter((c) => !c.isSuperseded);
  const archived = classified.filter((c) => c.isSuperseded);
  return { active, archived, all: classified };
}

/**
 * Returns the single most urgent active (non-superseded) certificate for a customer.
 * Priority: expired -> expiring_soon (earliest) -> needs_fix -> pending_review -> valid with earliest expiry -> blanket.
 */
export function getMostUrgentActiveCertificate(
  customer: Pick<EcmCustomer, "stateCode" | "exemptionType" | "certificate" | "certificates">
): ClassifiedCertificate | null {
  const { active, all } = classifyCustomerCertificates(customer);
  const pool = active.length > 0 ? active : all;
  if (pool.length === 0) return null;

  const rank: Record<ClassifiedCertificate["liveState"], number> = {
    expired: 1,
    needs_fix: 2,
    expiring_soon: 3,
    pending_review: 4,
    valid: 5,
  };

  const sorted = [...pool].sort((a, b) => {
    const rDiff = rank[a.liveState] - rank[b.liveState];
    if (rDiff !== 0) return rDiff;
    const aDays = a.daysLeft ?? Number.POSITIVE_INFINITY;
    const bDays = b.daysLeft ?? Number.POSITIVE_INFINITY;
    return aDays - bDays;
  });
  return sorted[0] || null;
}
