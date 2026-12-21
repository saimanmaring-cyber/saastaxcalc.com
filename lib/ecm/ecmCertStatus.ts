export type ApprovedCustomerStatus = "valid" | "expiring_soon" | "expired";

/**
 * Computes the customer compliance status when a certificate is approved,
 * respecting its expiration date (blanket/no-expiry -> valid, past -> expired,
 * within 60 days -> expiring_soon). Matches `statusAsOfCustomer` in
 * `lib/ecm/ecmDashboardInsights.ts`.
 */
export function resolveApprovedCustomerStatus(
  expirationDate?: string | null,
  nowMs: number = Date.now()
): ApprovedCustomerStatus {
  const raw = String(expirationDate || "").trim();
  if (!raw) return "valid";
  const expMs = Date.parse(raw);
  if (Number.isNaN(expMs)) return "valid";
  if (expMs < nowMs) return "expired";
  const sixtyDaysOut = nowMs + 60 * 24 * 60 * 60 * 1000;
  if (expMs <= sixtyDaysOut) return "expiring_soon";
  return "valid";
}
