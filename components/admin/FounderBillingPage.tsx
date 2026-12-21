"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Mail,
  RefreshCw,
  Search,
  TrendingUp,
} from "lucide-react";
import type { FounderOrg, PlanTier } from "@/components/admin/FounderOrgDetailPage";
import { FounderPaginationBar } from "@/components/admin/FounderPaginationBar";
import { clampPageIndex } from "@/lib/admin/founderPagination";

export interface FounderWebhookEvent {
  webhookId: string;
  eventType: string;
  status?: string;
  orgId?: string | null;
  orgName?: string | null;
  errorMessage?: string | null;
  processedAt: string;
}

const PLAN_MONTHLY_USD: Record<PlanTier, number> = {
  starter: 29,
  growth: 79,
  firm: 149,
};

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function daysUntil(iso?: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return Math.ceil((ms - Date.now()) / 86400000);
}

function StatusPill({ status, extra }: { status: string; extra?: string }) {
  const map: Record<string, { tone: string; label: string }> = {
    active: { tone: "tone-green", label: "Active" },
    trialing: { tone: "tone-sage", label: "Trialing" },
    pending_payment: { tone: "tone-amber", label: "Pending Payment" },
    on_hold: { tone: "tone-terra", label: "On Hold" },
    cancelled: { tone: "tone-red", label: "Cancelled" },
    expired: { tone: "tone-neutral", label: "Expired" },
    processed: { tone: "tone-green", label: "Processed" },
    failed: { tone: "tone-red", label: "Failed" },
  };
  const m = map[status] || { tone: "tone-neutral", label: status };
  return (
    <span className={`stc-adm-pill ${m.tone}`}>
      {m.label}
      {extra ? ` (${extra})` : ""}
    </span>
  );
}

export function FounderBillingPage({
  organizations,
  webhookEvents,
  totalWebhookEvents,
  loadingMoreWebhooks = false,
  onLoadMoreWebhooks,
  mrr,
  arr,
  busyAction,
  onRunAction,
  onOpenOrg,
  onOpenEmailModal,
  onDownloadCsv,
}: {
  organizations: FounderOrg[];
  webhookEvents: FounderWebhookEvent[];
  totalWebhookEvents?: number;
  loadingMoreWebhooks?: boolean;
  onLoadMoreWebhooks?: () => Promise<void>;
  mrr: number;
  arr: number;
  busyAction: boolean;
  onRunAction: (payload: Record<string, unknown>, successMsg: string) => Promise<boolean>;
  onOpenOrg: (orgId: string) => void;
  onOpenEmailModal: (
    recipients: Array<{ email: string; name?: string }>,
    prefill?: { subject?: string; message?: string }
  ) => void;
  onDownloadCsv: (filename: string, headers: string[], rows: unknown[][]) => void;
}) {
  const [tab, setTab] = useState<"recovery" | "active" | "churned" | "events">("recovery");
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<"all" | "paid" | "comp" | "annual" | "monthly">("all");
  const [eventFilter, setEventFilter] = useState<"all" | "failed" | "processed">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [orgsPage, setOrgsPage] = useState(1);
  const [eventsPage, setEventsPage] = useState(1);

  const { recoveryOrgs, activeOrgs, churnedOrgs, revenueAtRisk, trialsEndingSoon, failedEventsCount } =
    useMemo(() => {
      const recovery: FounderOrg[] = [];
      const active: FounderOrg[] = [];
      const churned: FounderOrg[] = [];
      let atRiskUsd = 0;
      let endingSoon = 0;

      for (const o of organizations) {
        const trialDays = o.subscriptionStatus === "trialing" ? daysUntil(o.trialEndsAt || o.currentPeriodEnd) : null;
        const isEndingSoon = trialDays !== null && trialDays <= 7;
        if (isEndingSoon) endingSoon++;

        const needsAttention =
          o.subscriptionStatus === "on_hold" ||
          o.subscriptionStatus === "pending_payment" ||
          Boolean(o.cancelAtPeriodEnd) ||
          isEndingSoon;

        if (needsAttention) {
          recovery.push(o);
          if (
            o.subscriptionStatus === "on_hold" ||
            o.subscriptionStatus === "pending_payment" ||
            o.cancelAtPeriodEnd
          ) {
            atRiskUsd += o.mrr > 0 ? o.mrr : PLAN_MONTHLY_USD[o.planTier] || 29;
          }
        }

        if (o.subscriptionStatus === "active" || o.subscriptionStatus === "trialing") {
          active.push(o);
        }

        if (o.subscriptionStatus === "cancelled" || o.subscriptionStatus === "expired") {
          churned.push(o);
        }
      }

      const failedEvents = webhookEvents.filter(
        (w) => (w.status || "").toLowerCase() === "failed" || Boolean(w.errorMessage)
      ).length;

      return {
        recoveryOrgs: recovery,
        activeOrgs: active,
        churnedOrgs: churned,
        revenueAtRisk: Math.round(atRiskUsd),
        trialsEndingSoon: endingSoon,
        failedEventsCount: failedEvents,
      };
    }, [organizations, webhookEvents]);

  const q = search.trim().toLowerCase();

  const filteredRecovery = useMemo(() => {
    if (!q) return recoveryOrgs;
    return recoveryOrgs.filter(
      (o) =>
        o.companyName.toLowerCase().includes(q) ||
        o.replyToEmail.toLowerCase().includes(q) ||
        o.planLabel.toLowerCase().includes(q)
    );
  }, [recoveryOrgs, q]);

  const filteredActive = useMemo(() => {
    return activeOrgs.filter((o) => {
      if (activeFilter === "paid" && (o.isComp || o.subscriptionStatus !== "active")) return false;
      if (activeFilter === "comp" && !o.isComp) return false;
      if (activeFilter === "annual" && o.billingInterval !== "annual") return false;
      if (activeFilter === "monthly" && o.billingInterval !== "monthly") return false;
      if (!q) return true;
      return (
        o.companyName.toLowerCase().includes(q) ||
        o.replyToEmail.toLowerCase().includes(q) ||
        o.planLabel.toLowerCase().includes(q)
      );
    });
  }, [activeOrgs, activeFilter, q]);

  const filteredChurned = useMemo(() => {
    if (!q) return churnedOrgs;
    return churnedOrgs.filter(
      (o) =>
        o.companyName.toLowerCase().includes(q) ||
        o.replyToEmail.toLowerCase().includes(q) ||
        (o.cancelReason || "").toLowerCase().includes(q)
    );
  }, [churnedOrgs, q]);

  const filteredEvents = useMemo(() => {
    return webhookEvents.filter((w) => {
      const isFailed = (w.status || "").toLowerCase() === "failed" || Boolean(w.errorMessage);
      if (eventFilter === "failed" && !isFailed) return false;
      if (eventFilter === "processed" && isFailed) return false;
      if (!q) return true;
      return (
        w.eventType.toLowerCase().includes(q) ||
        w.webhookId.toLowerCase().includes(q) ||
        (w.orgName || "").toLowerCase().includes(q) ||
        (w.errorMessage || "").toLowerCase().includes(q)
      );
    });
  }, [webhookEvents, eventFilter, q]);

  const activeTableOrgs =
    tab === "recovery" ? filteredRecovery : tab === "active" ? filteredActive : filteredChurned;

  const BILLING_PAGE_SIZE = 50;
  const safeOrgsPage = clampPageIndex(orgsPage, activeTableOrgs.length, BILLING_PAGE_SIZE);
  const pagedTableOrgs = useMemo(() => {
    const start = (safeOrgsPage - 1) * BILLING_PAGE_SIZE;
    return activeTableOrgs.slice(start, start + BILLING_PAGE_SIZE);
  }, [activeTableOrgs, safeOrgsPage]);

  const safeEventsPage = clampPageIndex(eventsPage, filteredEvents.length, BILLING_PAGE_SIZE);
  const pagedEvents = useMemo(() => {
    const start = (safeEventsPage - 1) * BILLING_PAGE_SIZE;
    return filteredEvents.slice(start, start + BILLING_PAGE_SIZE);
  }, [filteredEvents, safeEventsPage]);

  const webhookDisplayTotal = Math.max(totalWebhookEvents ?? webhookEvents.length, webhookEvents.length);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="stc-c360-wrap">
      <div className="stc-adm-page-head">
        <div>
          <h1 className="stc-adm-h1">Billing &amp; Revenue Recovery</h1>
          <p className="stc-adm-sub">
            Track monthly revenue, rescue on-hold or pending payments, convert trials, and inspect payment events
          </p>
        </div>
        <button
          type="button"
          className="stc-adm-btn-secondary"
          onClick={() =>
            onDownloadCsv(
              "saastaxcalc-billing-report.csv",
              ["Company", "Email", "Plan", "Cycle", "Status", "Comp", "MRR", "Renewal / Trial End"],
              organizations.map((o) => [
                o.companyName,
                o.replyToEmail,
                o.planLabel,
                o.billingInterval,
                o.subscriptionStatus,
                o.isComp ? "Yes" : "No",
                o.isComp ? 0 : o.mrr,
                o.currentPeriodEnd ? o.currentPeriodEnd.slice(0, 10) : "",
              ])
            )
          }
        >
          <Download size={13} /> Export Billing CSV
        </button>
      </div>

      {/* 4-Card Billing Summary Strip */}
      <div className="stc-c360-kpi-row">
        <div className="stc-adm-kpi-tile">
          <div className="stc-adm-kpi-top">
            <span>Monthly Revenue (MRR)</span>
            <TrendingUp size={14} color="#175c34" />
          </div>
          <div className="stc-adm-kpi-val">${mrr.toLocaleString()}</div>
          <div className="stc-adm-kpi-sub stc-adm-num">
            Annual run rate ${arr.toLocaleString()}
          </div>
        </div>

        <button
          type="button"
          className="stc-adm-kpi-tile clickable"
          onClick={() => {
            setTab("recovery");
            setSelectedIds([]);
          }}
        >
          <div className="stc-adm-kpi-top">
            <span>Revenue at Risk</span>
            <AlertTriangle size={14} color={revenueAtRisk > 0 ? "#c96b4b" : "#5b685c"} />
          </div>
          <div
            className="stc-adm-kpi-val"
            style={{ color: revenueAtRisk > 0 ? "#9a291a" : "#111a16" }}
          >
            ${revenueAtRisk.toLocaleString()}
          </div>
          <div className="stc-adm-kpi-sub">
            {recoveryOrgs.length} account{recoveryOrgs.length === 1 ? "" : "s"} needing attention
          </div>
        </button>

        <button
          type="button"
          className="stc-adm-kpi-tile clickable"
          onClick={() => {
            setTab("recovery");
            setSelectedIds([]);
          }}
        >
          <div className="stc-adm-kpi-top">
            <span>Trials Ending Soon</span>
            <Clock size={14} color="#5b685c" />
          </div>
          <div className="stc-adm-kpi-val">{trialsEndingSoon}</div>
          <div className="stc-adm-kpi-sub">Within next 7 days</div>
        </button>

        <button
          type="button"
          className="stc-adm-kpi-tile clickable"
          onClick={() => {
            setTab("events");
            setSelectedIds([]);
          }}
        >
          <div className="stc-adm-kpi-top">
            <span>Payment Events</span>
            <CreditCard size={14} color={failedEventsCount > 0 ? "#9a291a" : "#5b685c"} />
          </div>
          <div className="stc-adm-kpi-val">{webhookDisplayTotal.toLocaleString()}</div>
          <div className="stc-adm-kpi-sub">
            {failedEventsCount === 0 ? "All processed cleanly" : `${failedEventsCount} failed event(s)`}
          </div>
        </button>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="stc-c360-tabs">
        {(
          [
            { id: "recovery", label: `Needs Attention (${recoveryOrgs.length})` },
            { id: "active", label: `Active & Trials (${activeOrgs.length})` },
            { id: "churned", label: `Cancelled & Expired (${churnedOrgs.length})` },
            { id: "events", label: `Payment Events (${webhookDisplayTotal.toLocaleString()})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            className={`stc-c360-tab ${tab === t.id ? "active" : ""}`}
            onClick={() => {
              setTab(t.id);
              setSelectedIds([]);
              setOrgsPage(1);
              setEventsPage(1);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="stc-adm-filter-bar">
        <div className="stc-adm-search-wrap">
          <Search size={14} className="stc-adm-search-ico" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setOrgsPage(1);
              setEventsPage(1);
            }}
            placeholder={
              tab === "events"
                ? "Search event type, company, or payment ID…"
                : "Search company, email, or plan…"
            }
            className="stc-adm-search-input"
          />
        </div>

        {tab === "active" && (
          <div className="stc-adm-seg-group">
            {(
              [
                { id: "all", label: "All" },
                { id: "paid", label: "Paid Only" },
                { id: "comp", label: "Free Comp" },
                { id: "annual", label: "Annual" },
                { id: "monthly", label: "Monthly" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                className={`stc-adm-seg-btn ${activeFilter === f.id ? "active" : ""}`}
                onClick={() => setActiveFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        {tab === "events" && (
          <div className="stc-adm-seg-group">
            {(
              [
                { id: "all", label: "All Events" },
                { id: "processed", label: "Processed" },
                { id: "failed", label: "Failed" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                className={`stc-adm-seg-btn ${eventFilter === f.id ? "active" : ""}`}
                onClick={() => setEventFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Floating Bulk Action Bar for Org Billing Tabs */}
      {tab !== "events" && selectedIds.length > 0 && (
        <div className="stc-adm-bulk-bar">
          <span className="stc-adm-bulk-count">
            {selectedIds.length} account{selectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="stc-adm-bulk-actions">
            <button
              type="button"
              disabled={busyAction}
              className="stc-adm-bulk-btn"
              onClick={async () => {
                const ok = await onRunAction(
                  { action: "bulk_update_orgs", orgIds: selectedIds, bulkOp: "extend_trial_14" },
                  `Extended trial by 14 days for ${selectedIds.length} account(s).`
                );
                if (ok) setSelectedIds([]);
              }}
            >
              +14d Trial
            </button>
            <button
              type="button"
              disabled={busyAction}
              className="stc-adm-bulk-btn"
              onClick={async () => {
                const ok = await onRunAction(
                  {
                    action: "bulk_update_orgs",
                    orgIds: selectedIds,
                    bulkOp: "set_status",
                    subscriptionStatus: "active",
                  },
                  `Reactivated ${selectedIds.length} account(s).`
                );
                if (ok) setSelectedIds([]);
              }}
            >
              <RefreshCw size={12} /> Reactivate
            </button>
            <button
              type="button"
              className="stc-adm-bulk-btn accent"
              onClick={() => {
                const picked = organizations.filter((o) => selectedIds.includes(o.id));
                onOpenEmailModal(
                  picked.map((o) => ({ email: o.replyToEmail, name: o.companyName })),
                  tab === "recovery"
                    ? {
                        subject: "Quick heads-up on your SaaSTaxCalc subscription",
                        message:
                          "Hi there,\n\nI noticed your SaaSTaxCalc account needs a quick billing update to stay active without any interruption. Just reply to this email if you have any questions or need extra time on your trial—happy to help right away.\n\nBest,\nSaaSTaxCalc Team",
                      }
                    : tab === "churned"
                    ? {
                        subject: "Would you like us to reactivate your SaaSTaxCalc account?",
                        message:
                          "Hi there,\n\nWe saw your SaaSTaxCalc account was cancelled and wanted to check if there is anything we can improve or help with. If you'd like to come back, just reply and I can add 14 free days right away.\n\nBest,\nSaaSTaxCalc Team",
                      }
                    : undefined
                );
              }}
            >
              <Mail size={12} /> Email Selected
            </button>
            <button
              type="button"
              className="stc-adm-bulk-btn"
              onClick={() => setSelectedIds([])}
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* TAB CONTENT: RECOVERY / ACTIVE / CHURNED */}
      {tab !== "events" ? (
        <div className="stc-adm-card">
          <div className="stc-adm-table-wrap">
            <table className="stc-adm-table">
              <thead>
                <tr>
                  <th style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      className="stc-adm-check"
                      aria-label="Select all visible accounts"
                      checked={
                        activeTableOrgs.length > 0 &&
                        activeTableOrgs.every((o) => selectedIds.includes(o.id))
                      }
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds(activeTableOrgs.map((o) => o.id));
                        else setSelectedIds([]);
                      }}
                    />
                  </th>
                  <th>Company &amp; Owner</th>
                  <th>Plan &amp; Cycle</th>
                  <th>Status</th>
                  <th>MRR</th>
                  <th>{tab === "churned" ? "Cancelled / Reason" : "Renewal / Trial End"}</th>
                  <th style={{ textAlign: "right" }}>Quick Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedTableOrgs.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: "center", padding: 26, color: "#5b685c" }}>
                      {tab === "recovery"
                        ? "All clear — no accounts are on hold, pending payment, or expiring in the next 7 days."
                        : tab === "churned"
                        ? "No cancelled or expired accounts."
                        : "No subscriptions match this filter."}
                    </td>
                  </tr>
                ) : (
                  pagedTableOrgs.map((o) => {
                    const trialDays =
                      o.subscriptionStatus === "trialing"
                        ? daysUntil(o.trialEndsAt || o.currentPeriodEnd)
                        : null;
                    return (
                      <tr key={o.id}>
                        <td>
                          <input
                            type="checkbox"
                            className="stc-adm-check"
                            aria-label={`Select ${o.companyName}`}
                            checked={selectedIds.includes(o.id)}
                            onChange={() => toggleId(o.id)}
                          />
                        </td>
                        <td>
                          <button
                            type="button"
                            onClick={() => onOpenOrg(o.id)}
                            style={{
                              background: "none",
                              border: "none",
                              padding: 0,
                              textAlign: "left",
                              cursor: "pointer",
                              fontFamily: "inherit",
                            }}
                          >
                            <div style={{ fontWeight: 700, color: "#111a16" }}>{o.companyName}</div>
                            <div style={{ fontSize: 11.5, color: "#5b685c" }}>{o.replyToEmail}</div>
                          </button>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700 }}>{o.planLabel}</div>
                          <div style={{ fontSize: 11, color: "#5b685c" }}>
                            {o.billingInterval}
                            {o.paymentMethodSummary ? ` · ${o.paymentMethodSummary}` : ""}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                            <StatusPill
                              status={o.subscriptionStatus}
                              extra={o.isComp ? "Comp" : undefined}
                            />
                            {o.cancelAtPeriodEnd && (
                              <span className="stc-adm-pill tone-amber">Cancels at period end</span>
                            )}
                            {trialDays !== null && trialDays <= 7 && (
                              <span className="stc-adm-pill tone-terra">
                                {trialDays <= 0 ? "Trial ended" : `Trial ends in ${trialDays}d`}
                              </span>
                            )}
                          </div>
                        </td>
                        <td
                          className="stc-adm-num"
                          style={{ fontWeight: 700, color: o.mrr > 0 ? "#175c34" : "#5b685c" }}
                        >
                          {o.isComp ? "$0 (Comp)" : `$${o.mrr}`}
                        </td>
                        <td className="stc-adm-num" style={{ color: "#2b3a30" }}>
                          {tab === "churned" ? (
                            <div>
                              <div>{fmtDate(o.cancelledAt || o.currentPeriodEnd)}</div>
                              {o.cancelReason && (
                                <div style={{ fontSize: 11, color: "#5b685c" }}>{o.cancelReason}</div>
                              )}
                            </div>
                          ) : (
                            fmtDate(o.currentPeriodEnd || o.trialEndsAt)
                          )}
                        </td>
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", gap: 5 }}>
                            {o.subscriptionStatus !== "active" && (
                              <button
                                type="button"
                                disabled={busyAction}
                                className="stc-adm-btn-approve"
                                onClick={() =>
                                  void onRunAction(
                                    {
                                      action: "update_subscription",
                                      orgId: o.id,
                                      subscriptionStatus: "active",
                                    },
                                    `Reactivated ${o.companyName}.`
                                  )
                                }
                              >
                                <CheckCircle2 size={11} /> Reactivate
                              </button>
                            )}
                            <button
                              type="button"
                              className="stc-adm-btn-secondary stc-adm-btn-sm"
                              onClick={() =>
                                onOpenEmailModal(
                                  [{ email: o.replyToEmail, name: o.companyName }],
                                  {
                                    subject:
                                      tab === "churned"
                                        ? `Checking in on ${o.companyName}'s SaaSTaxCalc account`
                                        : `Quick billing update for ${o.companyName}`,
                                    message:
                                      tab === "churned"
                                        ? `Hi ${o.companyName} team,\n\nI saw your SaaSTaxCalc subscription ended and wanted to check in. If you'd like to give it another try, just reply and I'll add 14 free days right away.\n\nBest,\nSaaSTaxCalc Team`
                                        : `Hi ${o.companyName} team,\n\nJust reaching out about your SaaSTaxCalc subscription. Let me know if you need any help with billing or want extra time on your trial.\n\nBest,\nSaaSTaxCalc Team`,
                                  }
                                )
                              }
                            >
                              <Mail size={11} /> Email
                            </button>
                            <button
                              type="button"
                              className="stc-adm-btn-primary stc-adm-btn-sm"
                              onClick={() => onOpenOrg(o.id)}
                            >
                              360 →
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <FounderPaginationBar
            page={safeOrgsPage}
            pageSize={BILLING_PAGE_SIZE}
            totalFiltered={activeTableOrgs.length}
            itemLabel="accounts"
            onPageChange={setOrgsPage}
          />
        </div>
      ) : (
        /* TAB 4: PAYMENT EVENTS LOG */
        <div className="stc-adm-card">
          <div className="stc-adm-table-wrap">
            <table className="stc-adm-table">
              <thead>
                <tr>
                  <th>Event Type</th>
                  <th>Company</th>
                  <th>Status</th>
                  <th>Payment Event ID</th>
                  <th>Processed</th>
                </tr>
              </thead>
              <tbody>
                {pagedEvents.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: "center", padding: 24, color: "#5b685c" }}>
                      No payment events match this filter yet.
                    </td>
                  </tr>
                ) : (
                  pagedEvents.map((w) => {
                    const isFailed =
                      (w.status || "").toLowerCase() === "failed" || Boolean(w.errorMessage);
                    return (
                      <tr key={w.webhookId}>
                        <td>
                          <div style={{ fontWeight: 700, color: "#111a16" }}>{w.eventType}</div>
                          {w.errorMessage && (
                            <div style={{ fontSize: 11.5, color: "#9a291a", marginTop: 2 }}>
                              {w.errorMessage}
                            </div>
                          )}
                        </td>
                        <td>
                          {w.orgId ? (
                            <button
                              type="button"
                              className="stc-adm-btn-ghost stc-adm-btn-sm"
                              style={{ padding: 0, color: "#17231d", textDecoration: "underline" }}
                              onClick={() => onOpenOrg(w.orgId!)}
                            >
                              {w.orgName || "Open Company"}
                            </button>
                          ) : (
                            <span style={{ color: "#5b685c" }}>—</span>
                          )}
                        </td>
                        <td>
                          <StatusPill status={isFailed ? "failed" : "processed"} />
                        </td>
                        <td className="stc-adm-mono" style={{ color: "#5b685c" }}>
                          {w.webhookId}
                        </td>
                        <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                          {fmtDate(w.processedAt)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <FounderPaginationBar
            page={safeEventsPage}
            pageSize={BILLING_PAGE_SIZE}
            totalFiltered={filteredEvents.length}
            loadedCount={webhookEvents.length}
            serverTotal={webhookDisplayTotal}
            itemLabel="payment events"
            loadingMore={loadingMoreWebhooks}
            onPageChange={setEventsPage}
            onLoadMore={onLoadMoreWebhooks ? () => void onLoadMoreWebhooks() : undefined}
          />
        </div>
      )}
    </div>
  );
}
