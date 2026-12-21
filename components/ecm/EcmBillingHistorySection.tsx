"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";
import { buildCleanCsv, triggerBrowserDownload } from "@/lib/ecm/ecmExport";

export type BillingTransactionStatus =
  | "succeeded"
  | "processing"
  | "failed"
  | "refunded"
  | "partially_refunded"
  | "disputed"
  | "requires_action"
  | "cancelled";

export interface BillingTransaction {
  paymentId: string;
  invoiceId: string;
  createdAt: string;
  subtotalCents?: number;
  totalAmountCents: number;
  taxCents: number;
  refundedCents?: number;
  disputeStatus?: string | null;
  hostedInvoiceUrl?: string | null;
  currency: string;
  status: BillingTransactionStatus;
  paymentMethod: string;
  subscriptionId: string | null;
  description: string;
  canDownloadInvoice: boolean;
}

interface BillingHistoryPayload {
  ok: boolean;
  degraded?: boolean;
  hasBillingProfile: boolean;
  environment?: "live_mode" | "test_mode";
  transactions: BillingTransaction[];
  summary: {
    totalPaidCents: number;
    currency: string;
    succeededCount: number;
    failedCount: number;
    refundedCount: number;
    partiallyRefundedCount?: number;
    disputedCount?: number;
  };
  nextBilling: {
    date: string;
    amountCents: number | null;
    currency: string;
    status: string;
  } | null;
  error?: string;
}

function formatMoney(cents: number, currency = "USD"): string {
  const amount = cents / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currency || "USD",
      minimumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `$${amount.toFixed(2)}`;
  }
}

function formatDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: iso || "—", time: "" };
  return {
    date: d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
  };
}

function formatStatusLabel(status: BillingTransactionStatus): string {
  switch (status) {
    case "succeeded":
      return "Paid";
    case "partially_refunded":
      return "Partially Refunded";
    case "refunded":
      return "Refunded";
    case "disputed":
      return "Disputed";
    case "requires_action":
      return "Action Required";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    default:
      return "Pending";
  }
}

function statusCssClass(status: BillingTransactionStatus): string {
  if (status === "partially_refunded") return "is-refunded";
  if (status === "disputed") return "is-failed";
  if (status === "requires_action") return "is-processing";
  return `is-${status}`;
}

export function EcmBillingHistorySection({
  orgId,
  hasDodoCustomer,
  onOpenPortal,
  portalBusy = false,
  onToast,
}: {
  orgId: string;
  hasDodoCustomer: boolean;
  onOpenPortal?: () => void;
  portalBusy?: boolean;
  onToast: (msg: string) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<BillingHistoryPayload | null>(null);
  const [statusFilter, setStatusFilter] = useState<
    "all" | "succeeded" | "refunded" | "processing" | "failed"
  >("all");
  const [search, setSearch] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadHistory = useCallback(
    async (opts?: { silent?: boolean; forceRefresh?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      setError(null);
      try {
        const refreshSuffix = opts?.forceRefresh ? "&refresh=1" : "";
        const res = await fetch(
          `/api/ecm/billing-history/?org_id=${encodeURIComponent(orgId)}${refreshSuffix}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }
        );
        const json = (await res.json().catch(() => ({}))) as BillingHistoryPayload;
        if (!res.ok || !json.ok) {
          setError(json.error || "Unable to load live billing history right now.");
          return;
        }
        setData(json);
      } catch {
        setError("Could not reach the billing server. Please try again.");
      } finally {
        setLoading(false);
      }
    },
    [orgId]
  );

  useEffect(() => {
    void loadHistory({ silent: false });
  }, [loadHistory]);

  const transactions = data?.transactions || [];

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (statusFilter === "refunded") {
        if (tx.status !== "refunded" && tx.status !== "partially_refunded") return false;
      } else if (statusFilter === "failed") {
        if (tx.status !== "failed" && tx.status !== "disputed") return false;
      } else if (statusFilter === "processing") {
        if (tx.status !== "processing" && tx.status !== "requires_action") return false;
      } else if (statusFilter !== "all" && tx.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const hay = `${tx.description} ${tx.invoiceId} ${tx.paymentId} ${tx.paymentMethod} ${tx.status} ${formatStatusLabel(
        tx.status
      )} ${formatMoney(tx.totalAmountCents, tx.currency)}`.toLowerCase();
      return hay.includes(q);
    });
  }, [transactions, statusFilter, search]);

  const handleDownloadInvoice = async (tx: BillingTransaction) => {
    if (!tx.canDownloadInvoice || downloadingId) return;
    setDownloadingId(tx.paymentId);
    try {
      const res = await fetch(
        `/api/ecm/billing-history/?org_id=${encodeURIComponent(
          orgId
        )}&download_invoice=${encodeURIComponent(tx.paymentId)}`,
        {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        }
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        onToast(err.error || "Invoice PDF is not ready for this transaction yet.");
        return;
      }
      const blob = await res.blob();
      triggerBrowserDownload(blob, `SaaSTaxCalc-Invoice-${tx.invoiceId}.pdf`);
      onToast(`Downloaded invoice PDF (${tx.invoiceId}).`);
    } catch {
      onToast("Network error while downloading invoice PDF.");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const headers = [
      "Date",
      "Description",
      "Invoice / Payment ID",
      "Payment Method",
      "Subtotal",
      "Tax",
      "Total",
      "Refunded",
      "Currency",
      "Status",
    ];
    const rows = filtered.map((tx) => {
      const subtotal =
        typeof tx.subtotalCents === "number"
          ? tx.subtotalCents
          : Math.max(0, tx.totalAmountCents - tx.taxCents);
      return [
        tx.createdAt ? new Date(tx.createdAt).toISOString().slice(0, 10) : "",
        tx.description,
        tx.invoiceId,
        tx.paymentMethod,
        (subtotal / 100).toFixed(2),
        (tx.taxCents / 100).toFixed(2),
        (tx.totalAmountCents / 100).toFixed(2),
        ((tx.refundedCents || 0) / 100).toFixed(2),
        tx.currency,
        formatStatusLabel(tx.status),
      ];
    });
    const csv = buildCleanCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    triggerBrowserDownload(
      blob,
      `billing-transactions-${new Date().toISOString().slice(0, 10)}.csv`
    );
    onToast(`Exported ${filtered.length} transaction${filtered.length === 1 ? "" : "s"} to CSV.`);
  };

  return (
    <section className="ecm2-ws-card ecm2-bh-card">
      <div className="ecm2-ws-card-head is-static ecm2-bh-head">
        <div className="ecm2-ws-card-head-left">
          <span className="ecm2-ws-card-icon">
            <Receipt size={17} />
          </span>
          <div>
            <h2>Billing &amp; Transaction History</h2>
            <p>Live payment records and official tax invoices synced directly from your account</p>
          </div>
        </div>

        <div className="ecm2-bh-head-acts">
          <button
            type="button"
            className="ecm2-ws-outline-btn is-sm"
            onClick={() => void loadHistory({ silent: false, forceRefresh: true })}
            disabled={loading}
            title="Refresh live transactions"
          >
            <RefreshCw size={13} className={loading ? "ecm2-bh-spin" : ""} />
            <span>{loading ? "Refreshing…" : "Refresh"}</span>
          </button>
          {filtered.length > 0 && (
            <button
              type="button"
              className="ecm2-ws-outline-btn is-sm"
              onClick={handleExportCsv}
            >
              <Download size={13} />
              <span>Export CSV</span>
            </button>
          )}
          {hasDodoCustomer && onOpenPortal && (
            <button
              type="button"
              className="ecm2-ws-outline-btn is-sm"
              onClick={onOpenPortal}
              disabled={portalBusy}
            >
              <ExternalLink size={13} />
              <span>{portalBusy ? "Opening portal…" : "Billing Portal"}</span>
            </button>
          )}
        </div>
      </div>

      <div className="ecm2-ws-card-body ecm2-bh-body">
        {!loading && !error && data?.degraded && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "10px 12px",
              borderRadius: 10,
              background: "#fffbeb",
              border: "1px solid #fde68a",
              color: "#92400e",
              fontSize: 12.5,
              marginBottom: 14,
            }}
            role="status"
          >
            <AlertTriangle size={15} style={{ flexShrink: 0 }} />
            <span>
              Showing saved payment records while live billing provider sync reconnects. Click Refresh in a moment to check for newer invoices.
            </span>
          </div>
        )}

        {/* Summary Strip */}
        {!loading && !error && data && (
          <div className="ecm2-bh-summary-grid">
            <div className="ecm2-bh-stat">
              <span className="ecm2-bh-stat-label">Total Paid</span>
              <strong className="ecm2-bh-stat-val">
                {formatMoney(data.summary.totalPaidCents, data.summary.currency)}
              </strong>
              <span className="ecm2-bh-stat-sub">
                {data.summary.succeededCount} completed{" "}
                {data.summary.succeededCount === 1 ? "payment" : "payments"}
              </span>
            </div>

            <div className="ecm2-bh-stat">
              <span className="ecm2-bh-stat-label">Transactions</span>
              <strong className="ecm2-bh-stat-val">{transactions.length}</strong>
              <span className="ecm2-bh-stat-sub">
                {data.summary.refundedCount} refunded · {data.summary.failedCount} failed
                {(data.summary.disputedCount || 0) > 0
                  ? ` · ${data.summary.disputedCount} disputed`
                  : ""}
              </span>
            </div>

            <div className="ecm2-bh-stat">
              <span className="ecm2-bh-stat-label">Next Scheduled Charge</span>
              <strong className="ecm2-bh-stat-val">
                {data.nextBilling
                  ? data.nextBilling.amountCents !== null
                    ? formatMoney(data.nextBilling.amountCents, data.nextBilling.currency)
                    : "Scheduled"
                  : "None"}
              </strong>
              <span className="ecm2-bh-stat-sub">
                {data.nextBilling
                  ? `On ${formatDateTime(data.nextBilling.date).date}`
                  : "No upcoming charge scheduled"}
              </span>
            </div>
          </div>
        )}

        {/* Filter & Search Bar */}
        {!loading && !error && transactions.length > 0 && (
          <div className="ecm2-bh-toolbar">
            <div className="ecm2-bh-filter-pills" role="group" aria-label="Filter transactions by status">
              {(
                [
                  { id: "all", label: `All (${transactions.length})` },
                  { id: "succeeded", label: "Paid" },
                  { id: "refunded", label: "Refunded" },
                  { id: "processing", label: "Pending" },
                  { id: "failed", label: "Failed / Disputed" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`ecm2-bh-pill ${statusFilter === f.id ? "is-active" : ""}`}
                  onClick={() => setStatusFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="ecm2-bh-search">
              <Search size={13} color="#5b708f" />
              <input
                type="text"
                placeholder="Search invoice #, method, or amount..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="ecm2-bh-loading">
            <div className="ecm2-bh-skel" />
            <div className="ecm2-bh-skel" />
            <div className="ecm2-bh-skel" />
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="ecm2-bh-error">
            <AlertCircle size={16} color="#b91c1c" />
            <span>{error}</span>
            <button
              type="button"
              className="ecm2-ws-outline-btn is-sm"
              onClick={() => void loadHistory({ silent: false, forceRefresh: true })}
            >
              Try Again
            </button>
          </div>
        )}

        {/* Honest Empty State */}
        {!loading && !error && transactions.length === 0 && (
          <div className="ecm2-bh-empty">
            <FileText size={22} color="#556256" />
            <strong>No billing transactions yet</strong>
            <p>
              {data?.hasBillingProfile
                ? "Your payment method is connected, and no charges have been billed yet. Your first receipt and tax invoice PDF will appear here automatically."
                : "You haven't been billed yet. Once you subscribe or your free trial converts, every payment and downloadable tax invoice will appear here in real time."}
            </p>
          </div>
        )}

        {/* Live Transactions Table */}
        {!loading && !error && transactions.length > 0 && (
          <div className="ecm2-table-wrap">
            {filtered.length === 0 ? (
              <div className="ecm2-bh-empty">
                <strong>No transactions match your filter</strong>
                <p>Try clearing your search or switching back to All transactions.</p>
              </div>
            ) : (
              <table className="ecm2-bh-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description &amp; Reference</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((tx) => {
                    const dt = formatDateTime(tx.createdAt);
                    const isDl = downloadingId === tx.paymentId;
                    const subtotal =
                      typeof tx.subtotalCents === "number"
                        ? tx.subtotalCents
                        : Math.max(0, tx.totalAmountCents - tx.taxCents);
                    return (
                      <tr key={tx.paymentId}>
                        <td className="ecm2-bh-date-cell">
                          <strong>{dt.date}</strong>
                          {dt.time && <span>{dt.time}</span>}
                        </td>
                        <td>
                          <div className="ecm2-bh-desc">{tx.description}</div>
                          <div className="ecm2-bh-ref">{tx.invoiceId}</div>
                        </td>
                        <td className="ecm2-bh-method-cell">
                          <CreditCard size={13} color="#4b607e" />
                          <span>{tx.paymentMethod}</span>
                        </td>
                        <td className="ecm2-bh-amount-cell">
                          <strong>{formatMoney(tx.totalAmountCents, tx.currency)}</strong>
                          {tx.taxCents > 0 && (
                            <span>
                              {formatMoney(subtotal, tx.currency)} + {formatMoney(tx.taxCents, tx.currency)} tax
                            </span>
                          )}
                          {(tx.refundedCents || 0) > 0 && (
                            <span>Refunded {formatMoney(tx.refundedCents || 0, tx.currency)}</span>
                          )}
                        </td>
                        <td>
                          <span className={`ecm2-bh-status ${statusCssClass(tx.status)}`}>
                            {tx.status === "succeeded" ? (
                              <CheckCircle2 size={12} />
                            ) : tx.status === "refunded" || tx.status === "partially_refunded" ? (
                              <RotateCcw size={12} />
                            ) : tx.status === "failed" || tx.status === "disputed" ? (
                              <XCircle size={12} />
                            ) : tx.status === "requires_action" ? (
                              <AlertTriangle size={12} />
                            ) : (
                              <Clock size={12} />
                            )}
                            <span>{formatStatusLabel(tx.status)}</span>
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {tx.canDownloadInvoice ? (
                            <button
                              type="button"
                              className="ecm2-bh-dl-btn"
                              disabled={Boolean(downloadingId)}
                              onClick={() => void handleDownloadInvoice(tx)}
                            >
                              <Download size={12} />
                              <span>{isDl ? "Downloading…" : "PDF"}</span>
                            </button>
                          ) : (
                            <span className="ecm2-bh-muted">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
