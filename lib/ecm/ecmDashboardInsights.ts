import type { EcmCertificate, EcmCustomer, EcmCustomerStatus } from "@/lib/ecm/ecmTypes";

/**
 * Pure helpers extracted from `EcmComplianceOverviewView` so the dashboard's
 * arithmetic can be tested without React. Everything here is side-effect free.
 */

export const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

type CertificateOwner = Pick<EcmCustomer, "certificate" | "certificates">;

/**
 * The set of certificates a customer actually holds, de-duplicated by id, with
 * the legacy `certificate` field kept in sync. Mirrors `getCustomerCertificates`
 * in `lib/ecm/ecmTypes.ts` but tolerates malformed rows.
 */
export function listCertificates(c: CertificateOwner): EcmCertificate[] {
  const out: EcmCertificate[] = [];
  const seen = new Set<string>();
  for (const cert of c.certificates || []) {
    if (cert?.id && !seen.has(cert.id)) {
      seen.add(cert.id);
      out.push(cert);
    }
  }
  if (c.certificate?.id && !seen.has(c.certificate.id)) {
    out.unshift(c.certificate);
  }
  return out;
}

/** True when the certificate's expiry date is on or before `at`. */
function isExpiredBy(cert: EcmCertificate, at: Date): boolean {
  if (!cert.expirationDate) return false; // blanket / no-expiry certificates never lapse
  const t = Date.parse(cert.expirationDate);
  if (Number.isNaN(t)) return false;
  return t < at.getTime();
}

/**
 * Status of a customer as of a specific instant, derived only from facts that
 * were true at that instant (creation date, certificate upload date, expiry
 * date). This makes the activity-trend chart genuinely historical instead of
 * repainting the past with today's status.
 *
 * Returns null when the customer did not exist yet at `at`.
 */
export function statusAsOfCustomer(customer: EcmCustomer, at: Date): EcmCustomerStatus | null {
  const createdRaw = customer.createdAt || customer.certificate?.uploadedAt;
  if (createdRaw) {
    const created = Date.parse(createdRaw);
    if (!Number.isNaN(created) && created > at.getTime()) return null;
  }

  const certs = listCertificates(customer);
  if (certs.length === 0) return "missing";

  // A certificate only counts if it had been uploaded by `at`.
  const uploadedByThen = certs.filter((cert) => {
    if (!cert.uploadedAt) return true;
    const t = Date.parse(cert.uploadedAt);
    return Number.isNaN(t) || t <= at.getTime();
  });
  if (uploadedByThen.length === 0) return "missing";

  const active = uploadedByThen.filter((cert) => !isExpiredBy(cert, at));
  if (active.length === 0) return "expired";

  // Rejected certificates are never "valid" on their own.
  const accepted = active.filter((cert) => cert.reviewStatus !== "rejected");
  if (accepted.length === 0) return "needs_fix";
  if (accepted.some((cert) => cert.reviewStatus === "pending_review")) return "pending_review";

  // "Expiring soon" is only knowable up to 60 days out from the instant we ask.
  const sixtyDaysOut = at.getTime() + 60 * 24 * 60 * 60 * 1000;
  const soonest = accepted
    .filter((cert) => cert.expirationDate)
    .map((cert) => Date.parse(cert.expirationDate))
    .filter((t) => !Number.isNaN(t))
    .sort((a, b) => a - b)[0];

  if (soonest !== undefined && soonest <= sixtyDaysOut) return "expiring_soon";
  return "valid";
}

export interface TrendPoint {
  label: string;
  fullLabel: string;
  valid: number;
  expired: number;
  pending: number;
  at: Date;
}

/**
 * Monthly buckets for the activity-trend chart. Each bucket reports how many
 * customers existed and what their status was at the END of that month, using
 * only information available then.
 */
export function buildTrendSeries(
  customers: EcmCustomer[],
  monthsCount: number,
  now: Date = new Date()
): TrendPoint[] {
  const points: TrendPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
    const label = MONTH_LABELS[endOfMonth.getMonth()];
    const fullLabel = `${label} ${endOfMonth.getFullYear()}`;
    let valid = 0;
    let expired = 0;
    let pending = 0;

    for (const c of customers) {
      const st = statusAsOfCustomer(c, endOfMonth);
      if (st === null) continue; // did not exist yet
      if (st === "valid" || st === "expiring_soon") valid++;
      else if (st === "expired") expired++;
      else pending++;
    }

    points.push({ label, fullLabel, valid, expired, pending, at: endOfMonth });
  }
  return points;
}

/**
 * Certificate volume counts each distinct certificate exactly once. The old
 * `certificates.length || (certificate ? 1 : 0)` expression dropped the legacy
 * primary certificate whenever the array was populated.
 */
export function countCertificates(customer: CertificateOwner): number {
  return listCertificates(customer).length;
}

export interface HealthBreakdown {
  totalCustomers: number;
  totalCertificates: number;
  valid: number;
  validForBar: number;
  expiring: number;
  pending: number;
  expired: number;
  needsFix: number;
  missing: number;
  invalid: number;
  missingOrInvalid: number;
  healthTotal: number;
  validPct: number;
  expiredPct: number;
  pendingPct: number;
  missingInvalidPct: number;
}

/**
 * Breakdown behind the health donut.
 *
 * The four segments are `valid | expired | pending | missing-or-invalid` — and
 * "missing" is a *customer* state (a certificate cannot be missing), so the
 * segments must be normalised against the CUSTOMER count. Normalising customer
 * counts by certificate volume is a units mismatch: it can produce segments
 * that sum past 100% and makes the card's "Total" label disagree with the
 * numbers underneath it.
 *
 * Percentages are computed directly (never as a remainder, which used to
 * invent a phantom slice) and then adjusted so they always sum to exactly 100.
 */
export function computeHealthBreakdown(
  customers: EcmCustomer[],
  statusOf: (c: EcmCustomer) => EcmCustomerStatus
): HealthBreakdown {
  let totalCertificates = 0;
  let valid = 0;
  let expiring = 0;
  let pending = 0;
  let expired = 0;
  let needsFix = 0;
  let missing = 0;

  for (const c of customers) {
    totalCertificates += countCertificates(c);
    const st = statusOf(c);
    if (st === "valid") valid++;
    else if (st === "expiring_soon") expiring++;
    else if (st === "pending_review") pending++;
    else if (st === "expired") expired++;
    else if (st === "needs_fix") needsFix++;
    else missing++;
  }

  const validForBar = valid + expiring;
  const missingOrInvalid = missing + needsFix;
  // Segments are customer statuses, so the denominator is the customer count.
  const healthTotal = Math.max(0, customers.length);

  const exact = (n: number) => (healthTotal > 0 ? (n / healthTotal) * 100 : 0);
  const raw = [exact(validForBar), exact(expired), exact(pending), exact(missingOrInvalid)];
  const rounded = raw.map((v) => Math.round(v));

  // Distribute the rounding residual onto the largest segment so the four
  // displayed percentages always add up to exactly 100.
  const drift = 100 - rounded.reduce((a, b) => a + b, 0);
  if (healthTotal > 0 && drift !== 0) {
    let biggest = 0;
    for (let i = 1; i < raw.length; i++) if (raw[i] > raw[biggest]) biggest = i;
    rounded[biggest] = Math.max(0, rounded[biggest] + drift);
  }

  return {
    totalCustomers: customers.length,
    totalCertificates,
    valid,
    validForBar,
    expiring,
    pending,
    expired,
    needsFix,
    missing,
    invalid: expired + needsFix,
    missingOrInvalid,
    healthTotal,
    validPct: rounded[0],
    expiredPct: rounded[1],
    pendingPct: rounded[2],
    missingInvalidPct: rounded[3],
  };
}

/**
 * Human label for a customer's certificate column. The old code defaulted to
 * the literal `"Resale Cert"`, which mislabelled direct-pay and other non-resale
 * accounts that have no certificate on file yet.
 */
export function formatCertificateLabel(
  customer: Pick<EcmCustomer, "certificate" | "expectedForm" | "exemptionType">,
  typeLabels: Record<string, string>
): string {
  const typeLabel = typeLabels[customer.exemptionType] || "Exemption";
  const form = (customer.certificate?.formNumber || customer.expectedForm || "").trim();
  if (!form) return `No certificate on file (${typeLabel})`;
  return form.toLowerCase().includes(typeLabel.toLowerCase()) ? form : `${form} (${typeLabel})`;
}

/**
 * Choose the chart hover bucket actually closest to the cursor. The old code
 * drew overlapping full-height rects and let whichever rectangle painted last
 * win, so some months could never be hovered.
 */
export function nearestBucketIndex(
  pointerX: number,
  bucketCount: number,
  padLeft: number,
  plotWidth: number
): number {
  if (bucketCount <= 1) return 0;
  const ratio = (pointerX - padLeft) / plotWidth;
  const idx = Math.round(ratio * (bucketCount - 1));
  return Math.min(bucketCount - 1, Math.max(0, idx));
}

/**
 * Chart y-axis capped at a sensible ceiling. The old floor of 10 made a
 * workspace holding one or two certificates look completely flat.
 */
export function buildYAxis(series: { valid: number; expired: number; pending: number }[]): {
  maxY: number;
  step: number;
  ticks: number[];
} {
  const peak = Math.max(0, ...series.map((p) => Math.max(p.valid, p.expired, p.pending)));
  const rawMax = Math.max(2, peak);
  const step =
    rawMax <= 4
      ? 1
      : rawMax <= 10
        ? 2
        : rawMax <= 20
          ? 5
          : rawMax <= 50
            ? 10
            : rawMax <= 150
              ? 25
              : Math.ceil(rawMax / 5 / 10) * 10;
  const maxY = Math.ceil(rawMax / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= maxY; v += step) ticks.push(v);
  return { maxY, step, ticks };
}

// ---------------------------------------------------------------------------
// Certificate selection for list/table views
// ---------------------------------------------------------------------------

export interface DisplayCertificate {
  /**
   * The certificate a list row should describe, or undefined when the customer
   * holds none.
   */
  certificate: EcmCertificate | undefined;
  /** How many certificates the customer actually holds. */
  count: number;
  /** True when the chosen certificate is past its expiry date. */
  isExpired: boolean;
}

/**
 * Pick the certificate that best represents a customer in a compact list view.
 *
 * The old table used `customer.certificate`, the legacy primary pointer, which
 * is usually just the *first* certificate ever uploaded. A customer who added a
 * replacement certificate would still show the old form number and expiry date
 * next to a status pill that (correctly) considered all certificates.
 *
 * Selection order:
 *   1. certificates with no expiry (blanket) — always current
 *   2. the certificate that expires latest — the one giving current coverage
 *   3. failing that, the one with the most recent expiry (least stale)
 */
export function pickDisplayCertificate(
  customer: CertificateOwner & Partial<Pick<EcmCustomer, "stateCode" | "exemptionType">>,
  now: Date = new Date()
): DisplayCertificate {
  const certs = listCertificates(customer);
  if (certs.length === 0) {
    return { certificate: undefined, count: 0, isExpired: false };
  }

  // Display semantics — the certificate that best represents the buyer's coverage on a
  // table row / drawer headline (NOT the most urgent one, which is what reminder flows
  // want; see getMostUrgentActiveCertificate in lib/ecmValidator):
  //   1. A blanket certificate (no expiration) always wins the display slot.
  //   2. Otherwise the certificate with the latest expiration — including already
  //      expired ones, so when everything has lapsed the least stale is shown.
  const sorted = [...certs].sort((a, b) => {
    const aBlanket = !a.expirationDate;
    const bBlanket = !b.expirationDate;
    if (aBlanket !== bBlanket) return aBlanket ? -1 : 1;
    const aExp = a.expirationDate ? Date.parse(a.expirationDate) : Number.POSITIVE_INFINITY;
    const bExp = b.expirationDate ? Date.parse(b.expirationDate) : Number.POSITIVE_INFINITY;
    return bExp - aExp;
  });

  const best = sorted[0];
  const bestExpiry = best?.expirationDate ? Date.parse(best.expirationDate) : Number.POSITIVE_INFINITY;

  return {
    certificate: best,
    count: certs.length,
    isExpired: Number.isFinite(bestExpiry) ? bestExpiry < now.getTime() : false,
  };
}

/** Every form number a customer actually has on file (used by filter options). */
export function customerFormNumbers(customer: CertificateOwner & { expectedForm?: string }): string[] {
  const forms = new Set<string>();
  for (const cert of listCertificates(customer)) {
    const f = (cert.formNumber || "").trim();
    if (f) forms.add(f);
  }
  if (forms.size === 0) {
    const fallback = (customer.expectedForm || "").trim();
    if (fallback) forms.add(fallback);
  }
  return Array.from(forms);
}

/** True when the customer holds any certificate matching one of `forms`. */
export function customerMatchesAnyForm(
  customer: CertificateOwner & { expectedForm?: string },
  forms: string[]
): boolean {
  if (forms.length === 0) return true;
  const owned = new Set(customerFormNumbers(customer));
  if (owned.size === 0) owned.add((customer.expectedForm || "").trim());
  return forms.some((f) => owned.has(f));
}

// ---------------------------------------------------------------------------
// Customer table ordering
// ---------------------------------------------------------------------------

export type CustomerSortKey = "company" | "state" | "expiration" | "created";
export type CustomerSortDir = "asc" | "desc";

/**
 * Order customers for the table view.
 *
 * The Customers page used to render storage order while the dashboard card
 * sorted newest-first, and there was no way to ask for anything else. Both now
 * go through this function so the two views cannot drift apart again.
 *
 * Certificate-less customers have no meaningful expiry, so they sink to the
 * bottom of an expiration sort in *both* directions and never masquerade as the
 * most urgent renewal.
 */
export function sortCustomers<T extends CertificateOwner & { companyName: string; stateCode?: string; createdAt?: string }>(
  customers: T[],
  key: CustomerSortKey,
  dir: CustomerSortDir,
  now: Date = new Date()
): T[] {
  const sign = dir === "asc" ? 1 : -1;
  const expiries = new Map<T, { value: number; blank: boolean }>();
  if (key === "expiration") {
    for (const customer of customers) {
      const cert = pickDisplayCertificate(customer, now).certificate;
      if (!cert || !cert.expirationDate) expiries.set(customer, { value: 0, blank: true });
      else expiries.set(customer, { value: Date.parse(cert.expirationDate) || 0, blank: false });
    }
  }

  return [...customers].sort((a, b) => {
    let diff = 0;
    if (key === "expiration") {
      const ea = expiries.get(a)!;
      const eb = expiries.get(b)!;
      if (ea.blank !== eb.blank) return ea.blank ? 1 : -1;
      diff = ea.value - eb.value;
    } else if (key === "created") {
      diff = (Date.parse(a.createdAt || "") || 0) - (Date.parse(b.createdAt || "") || 0);
    }

    if (diff !== 0) return diff * sign;

    // Ties (and the name columns) fall back to a case-insensitive company name,
    // then to id, so the order is stable across re-renders.
    if (key === "state") {
      const byState = (a.stateCode || "").localeCompare(b.stateCode || "");
      if (byState !== 0) return byState * sign;
    }
    const byName = a.companyName.localeCompare(b.companyName, undefined, { sensitivity: "base" });
    if (byName !== 0) return byName * sign;
    return String((a as { id?: string }).id || "").localeCompare(String((b as { id?: string }).id || ""));
  });
}
