"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Edit3,
  FileCheck2,
  Filter,
  Mail,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  ALL_US_STATES_51,
  EXEMPTION_TYPE_LABELS,
  EcmCustomer,
  EcmEmailLog,
  EcmWorkspaceState,
  evaluateCustomerNexus,
  getCustomerAllStates,
  getCustomerCertificates,
} from "@/lib/ecm/ecmTypes";
import { computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";
import { computeCustomerStateCoverage, getStateComplianceRule } from "@/lib/ecm/ecmStateRules";
import { formatAuditDetails, formatFriendlyDateTime } from "@/lib/ecm/ecmExport";
import { formatAuditAction } from "@/components/ecm/EcmDashboardSubpages";

type DetailTab = "details" | "certificates" | "activity" | "reminders";
type StatusFilterKey =
  | "ALL"
  | "ACTION_NEEDED"
  | "valid"
  | "missing"
  | "pending_review"
  | "expiring_soon"
  | "expired"
  | "needs_fix";

export interface EcmCustomersSplitViewProps {
  ws: EcmWorkspaceState;
  selectedIds: string[];
  onToggleSelectId: (id: string) => void;
  onClearSelectedIds: () => void;
  canManageCustomers: boolean;
  canSendEmails: boolean;
  canReviewCerts: boolean;
  initialStateFilter?: string;
  onEditCustomer: (customer: EcmCustomer) => void;
  onReviewOrAddCertificate: (customer: EcmCustomer) => void;
  onSendReminder: (customer: EcmCustomer) => void;
  onCopyPortalLink: (customer: EcmCustomer) => void;
  onPreviewEmail: (log: EcmEmailLog) => void;
  onBulkRemind: () => void;
  onBulkEdit: () => void;
  onBulkDelete: () => void;
}

const DEFAULT_PAGE_SIZE = 25;

const SHORT_MONTHS = [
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

function formatShortDate(isoOrYmd?: string): string {
  if (!isoOrYmd) return "—";
  const ms = Date.parse(isoOrYmd);
  if (!Number.isFinite(ms)) return isoOrYmd;
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, "0");
  return `${SHORT_MONTHS[d.getMonth()]} ${dd}, ${d.getFullYear()}`;
}

function getStatusBadgeMeta(status: string): { label: string; tone: string } {
  switch (status) {
    case "valid":
      return { label: "Valid", tone: "valid" };
    case "pending_review":
      return { label: "Pending Review", tone: "pending" };
    case "expiring_soon":
      return { label: "Expiring Soon", tone: "expiring" };
    case "expired":
      return { label: "Expired", tone: "danger" };
    case "needs_fix":
      return { label: "Needs Fix", tone: "danger" };
    default:
      return { label: "Missing", tone: "danger" };
  }
}

function getFriendlyFormDisplay(customer: EcmCustomer): string {
  const certs = getCustomerCertificates(customer);
  const primaryCert = certs[0];
  const stateCode = primaryCert?.stateCode || customer.stateCode || "US";
  const stateName =
    ALL_US_STATES_51.find((s) => s.code === stateCode.toUpperCase())?.name || stateCode;
  const exType = primaryCert?.exemptionType || customer.exemptionType || "resale";
  const exLabel = EXEMPTION_TYPE_LABELS[exType]?.label || "Exemption";
  const ruleFormName = getStateComplianceRule(stateCode, exType)?.officialFormName || "";
  const formNum = (primaryCert?.formNumber || customer.expectedForm || "").trim();
  if (formNum) {
    if (
      formNum.toLowerCase().includes("certificate") ||
      formNum.toLowerCase().includes(stateName.toLowerCase())
    ) {
      return formNum;
    }
    return `${stateName} ${exLabel} (${formNum})`;
  }
  if (ruleFormName) {
    return ruleFormName.toLowerCase().includes(stateName.toLowerCase())
      ? ruleFormName
      : `${stateName} ${ruleFormName}`;
  }
  return `${stateName} ${exLabel} Certificate`;
}

export function EcmCustomersSplitView({
  ws,
  selectedIds,
  onToggleSelectId,
  onClearSelectedIds,
  canManageCustomers,
  canSendEmails,
  canReviewCerts,
  initialStateFilter = "ALL",
  onEditCustomer,
  onReviewOrAddCertificate,
  onSendReminder,
  onCopyPortalLink,
  onPreviewEmail,
  onBulkRemind,
  onBulkEdit,
  onBulkDelete,
}: EcmCustomersSplitViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>("ALL");
  const [stateFilter, setStateFilter] = useState<string>(initialStateFilter || "ALL");
  const [formFilter, setFormFilter] = useState<string>("ALL");
  const [nexusFilter, setNexusFilter] = useState<"ALL" | "IN_NEXUS" | "OUT_OF_NEXUS">("ALL");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  // Closed by default so the full structured customer directory shows immediately;
  // clicking any customer opens the compact side detail inspector cleanly
  const [activeCustomerId, setActiveCustomerId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>("details");
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  useEffect(() => {
    if (initialStateFilter && initialStateFilter !== "ALL") {
      setStateFilter(initialStateFilter);
    }
  }, [initialStateFilter]);

  const availableStates = useMemo(() => {
    const s = new Set<string>();
    for (const c of ws.customers) {
      for (const st of getCustomerAllStates(c)) s.add(st);
    }
    return Array.from(s).sort();
  }, [ws.customers]);

  const availableForms = useMemo(() => {
    const s = new Set<string>();
    for (const c of ws.customers) {
      const f = getCustomerCertificates(c)[0]?.formNumber || c.expectedForm;
      if (f) s.add(f);
    }
    return Array.from(s).sort();
  }, [ws.customers]);

  // Live status counts across all customers (respecting search/state/form/nexus filters)
  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilterKey, number> = {
      ALL: 0,
      ACTION_NEEDED: 0,
      valid: 0,
      pending_review: 0,
      missing: 0,
      expiring_soon: 0,
      expired: 0,
      needs_fix: 0,
    };
    const q = searchQuery.trim().toLowerCase();
    for (const c of ws.customers) {
      if (stateFilter !== "ALL" && !getCustomerAllStates(c).includes(stateFilter)) continue;
      if (formFilter !== "ALL") {
        const forms = getCustomerCertificates(c).map((cert) => cert.formNumber).filter(Boolean);
        if (!forms.includes(formFilter) && c.expectedForm !== formFilter) continue;
      }
      if (nexusFilter !== "ALL") {
        const nx = evaluateCustomerNexus(c, ws.nexusStates);
        if (nexusFilter === "IN_NEXUS" && nx.status !== "in_nexus") continue;
        if (nexusFilter === "OUT_OF_NEXUS" && nx.status === "in_nexus") continue;
      }
      if (q) {
        const match =
          c.companyName.toLowerCase().includes(q) ||
          c.contactEmail.toLowerCase().includes(q) ||
          (c.customerCode || "").toLowerCase().includes(q) ||
          getCustomerAllStates(c).some((st) => st.toLowerCase().includes(q));
        if (!match) continue;
      }
      counts.ALL += 1;
      const live = computeLiveCustomerStatus(c) as StatusFilterKey;
      if (live in counts) counts[live] += 1;
      if (["missing", "expired", "expiring_soon", "needs_fix"].includes(live)) {
        counts.ACTION_NEEDED += 1;
      }
    }
    return counts;
  }, [ws.customers, ws.nexusStates, searchQuery, stateFilter, formFilter, nexusFilter]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ws.customers.filter((c) => {
      if (stateFilter !== "ALL" && !getCustomerAllStates(c).includes(stateFilter)) {
        return false;
      }
      if (formFilter !== "ALL") {
        const forms = getCustomerCertificates(c).map((cert) => cert.formNumber).filter(Boolean);
        const matchesForm = forms.includes(formFilter) || c.expectedForm === formFilter;
        if (!matchesForm) return false;
      }
      if (nexusFilter !== "ALL") {
        const nx = evaluateCustomerNexus(c, ws.nexusStates);
        if (nexusFilter === "IN_NEXUS" && nx.status !== "in_nexus") return false;
        if (nexusFilter === "OUT_OF_NEXUS" && nx.status === "in_nexus") return false;
      }
      if (statusFilter !== "ALL") {
        const live = computeLiveCustomerStatus(c);
        if (statusFilter === "ACTION_NEEDED") {
          if (!["missing", "expired", "expiring_soon", "needs_fix"].includes(live)) return false;
        } else if (live !== statusFilter) {
          return false;
        }
      }
      if (!q) return true;
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.contactEmail.toLowerCase().includes(q) ||
        (c.customerCode || "").toLowerCase().includes(q) ||
        getCustomerAllStates(c).some((st) => st.toLowerCase().includes(q))
      );
    });
  }, [ws.customers, ws.nexusStates, searchQuery, statusFilter, stateFilter, formFilter, nexusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, stateFilter, formFilter, nexusFilter, pageSize]);

  const pagedCustomers = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredCustomers.slice(start, start + pageSize);
  }, [filteredCustomers, safePage, pageSize]);

  const activeCustomer = useMemo(() => {
    if (!activeCustomerId) return null;
    return (
      filteredCustomers.find((c) => c.id === activeCustomerId) ||
      ws.customers.find((c) => c.id === activeCustomerId) ||
      null
    );
  }, [activeCustomerId, filteredCustomers, ws.customers]);

  useEffect(() => {
    if (activeCustomerId && !ws.customers.some((c) => c.id === activeCustomerId)) {
      setActiveCustomerId(null);
      setMobileDetailOpen(false);
    }
  }, [activeCustomerId, ws.customers]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const allOnPageSelected = useMemo(() => {
    if (pagedCustomers.length === 0) return false;
    return pagedCustomers.every((c) => selectedSet.has(c.id));
  }, [pagedCustomers, selectedSet]);

  const handleTogglePageSelectAll = () => {
    if (allOnPageSelected) {
      for (const c of pagedCustomers) {
        if (selectedSet.has(c.id)) onToggleSelectId(c.id);
      }
    } else {
      for (const c of pagedCustomers) {
        if (!selectedSet.has(c.id)) onToggleSelectId(c.id);
      }
    }
  };

  const activeCustomerEmails = useMemo(() => {
    if (!activeCustomer) return [];
    const emailLower = (activeCustomer.contactEmail || "").trim().toLowerCase();
    const nameLower = (activeCustomer.companyName || "").trim().toLowerCase();
    return (ws.emailLogs || [])
      .filter((log) => {
        const logEmail = (log.recipientEmail || "").trim().toLowerCase();
        const logComp = (log.recipientCompany || "").trim().toLowerCase();
        return (
          (emailLower && logEmail === emailLower) ||
          (nameLower && logComp === nameLower) ||
          log.customerId === activeCustomer.id
        );
      })
      .sort((a, b) => Date.parse(b.scheduledAt || b.sentAt) - Date.parse(a.scheduledAt || a.sentAt));
  }, [activeCustomer, ws.emailLogs]);

  const activeCustomerTimeline = useMemo(() => {
    if (!activeCustomer) return [];
    const items: { id: string; dateMs: number; dateLabel: string; title: string; detail: string }[] =
      [];
    const nameLower = activeCustomer.companyName.toLowerCase();
    const emailLower = activeCustomer.contactEmail.toLowerCase();

    for (const ev of ws.auditEvents || []) {
      const hay = `${ev.details || ""} ${ev.actor || ""}`.toLowerCase();
      if (hay.includes(nameLower) || (emailLower && hay.includes(emailLower))) {
        const meta = formatAuditAction(ev.action);
        const ts = Date.parse(ev.createdAt);
        items.push({
          id: `aud-${ev.id}`,
          dateMs: Number.isFinite(ts) ? ts : 0,
          dateLabel: formatShortDate(ev.createdAt),
          title: meta.label,
          detail: formatAuditDetails(ev.action, ev.details),
        });
      }
    }

    for (const log of activeCustomerEmails) {
      const iso = log.scheduledAt || log.sentAt;
      const ts = Date.parse(iso);
      const isAlreadyLogged = items.some(
        (x) => Math.abs(x.dateMs - ts) < 60000 && x.title.toLowerCase().includes("remind")
      );
      if (!isAlreadyLogged) {
        const title =
          log.emailType === "initial_request"
            ? "Request sent"
            : log.emailType === "fix_requested"
            ? "Fix requested"
            : log.emailType === "approved_confirmation"
            ? "Approval confirmation sent"
            : "Reminder sent";
        items.push({
          id: `mail-${log.id}`,
          dateMs: Number.isFinite(ts) ? ts : 0,
          dateLabel: formatShortDate(iso),
          title,
          detail: log.subject || `Email sent to ${log.recipientEmail}.`,
        });
      }
    }

    const createdMs = Date.parse(activeCustomer.createdAt || "");
    const hasAdded = items.some((x) => x.title.toLowerCase().includes("added"));
    if (!hasAdded) {
      items.push({
        id: `created-${activeCustomer.id}`,
        dateMs: Number.isFinite(createdMs) ? createdMs : Date.now() - 86400000,
        dateLabel: formatShortDate(activeCustomer.createdAt),
        title: "Customer added",
        detail: `Added ${activeCustomer.companyName} (${activeCustomer.stateCode}) to exemption tracker.`,
      });
    }

    const liveStatus = computeLiveCustomerStatus(activeCustomer);
    const badge = getStatusBadgeMeta(liveStatus);
    if (items.length < 2) {
      items.push({
        id: `status-${activeCustomer.id}`,
        dateMs: (Number.isFinite(createdMs) ? createdMs : Date.now()) - 1000,
        dateLabel: formatShortDate(activeCustomer.updatedAt || activeCustomer.createdAt),
        title: "Status updated",
        detail: `Current compliance status is ${badge.label}.`,
      });
    }

    return items.sort((a, b) => b.dateMs - a.dateMs);
  }, [activeCustomer, ws.auditEvents, activeCustomerEmails]);

  const activeCerts = useMemo(
    () => (activeCustomer ? getCustomerCertificates(activeCustomer) : []),
    [activeCustomer]
  );

  const activeCoverage = useMemo(
    () => (activeCustomer ? computeCustomerStateCoverage(activeCustomer) : []),
    [activeCustomer]
  );

  const rangeStart = filteredCustomers.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const rangeEnd = Math.min(safePage * pageSize, filteredCustomers.length);

  const primaryExpirationDisplay = useMemo(() => {
    if (!activeCustomer) return "—";
    if (activeCerts.length === 0) return "—";
    const first = activeCerts[0];
    if (first.expirationDate) return formatShortDate(first.expirationDate);
    return "Blanket (No Expiry)";
  }, [activeCustomer, activeCerts]);

  const activeStatusMeta = activeCustomer
    ? getStatusBadgeMeta(computeLiveCustomerStatus(activeCustomer))
    : null;

  const hasActiveExtraFilters =
    stateFilter !== "ALL" || formFilter !== "ALL" || nexusFilter !== "ALL";

  const detailOpen = Boolean(activeCustomer);

  return (
    <div
      className={`ecm2-cust-shell ${detailOpen ? "has-detail" : "list-only"} ${
        mobileDetailOpen ? "mobile-detail-open" : ""
      }`}
    >
      {/* LEFT PANE: Structured Flat Exempt Customers Ledger */}
      <aside className="ecm2-cust-list-pane" aria-label="Exempt Customers Directory">
        {/* Classic 2D Deep Navy Bar matching all other dashboard panels */}
        <div className="ecm2-cust-bar-head">
          <div className="ecm2-cust-bar-title-group">
            <h2 className="ecm2-cust-list-title">Exempt Customers</h2>
            <span className="ecm2-cust-count-pill">{filteredCustomers.length}</span>
          </div>
          <span className="ecm2-cust-bar-hint">
            {detailOpen ? "Click × to expand table" : "Click any row for details"}
          </span>
        </div>

        {/* Search & Secondary Filters Toolbar */}
        <div className="ecm2-cust-toolbar">
          <div className="ecm2-cust-search-box">
            <Search size={14} color="#516480" />
            <input
              type="text"
              placeholder="Search company, email, code, or state..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="ecm2-cust-clear-x"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
              >
                <X size={13} />
              </button>
            )}
          </div>
          <button
            type="button"
            className={`ecm2-cust-filter-btn ${
              showFilters || hasActiveExtraFilters ? "is-active" : ""
            }`}
            aria-label="Filter by state, form, or exposure"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter size={13} />
            <span>Filters</span>
            {hasActiveExtraFilters && <span className="ecm2-cust-filter-dot" />}
          </button>
        </div>

        {/* Always-visible Quick Status Filter Strip for fast scanning of large lists */}
        <div className="ecm2-cust-status-strip" role="tablist" aria-label="Filter by status">
          {(
            [
              { id: "ALL", label: "All" },
              { id: "ACTION_NEEDED", label: "Action Needed" },
              { id: "valid", label: "Valid" },
              { id: "pending_review", label: "Pending" },
              { id: "missing", label: "Missing" },
              { id: "expiring_soon", label: "Expiring" },
              { id: "expired", label: "Expired" },
              { id: "needs_fix", label: "Fix Needed" },
            ] as { id: StatusFilterKey; label: string }[]
          ).map((f) => {
            const count = statusCounts[f.id] || 0;
            if (f.id !== "ALL" && f.id !== "ACTION_NEEDED" && count === 0 && statusFilter !== f.id) {
              return null;
            }
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={statusFilter === f.id}
                className={`ecm2-cust-chip ${statusFilter === f.id ? "is-active" : ""}`}
                onClick={() => setStatusFilter(f.id)}
              >
                <span>{f.label}</span>
                <span className="ecm2-cust-chip-cnt">{count}</span>
              </button>
            );
          })}
          {(statusFilter !== "ALL" || hasActiveExtraFilters || searchQuery) && (
            <button
              type="button"
              className="ecm2-cust-reset-btn"
              onClick={() => {
                setSearchQuery("");
                setStatusFilter("ALL");
                setStateFilter("ALL");
                setFormFilter("ALL");
                setNexusFilter("ALL");
              }}
            >
              Reset
            </button>
          )}
        </div>

        {/* Collapsible State / Form / Exposure Filter Drawer */}
        {showFilters && (
          <div className="ecm2-cust-filter-drawer">
            {availableStates.length > 0 && (
              <div className="ecm2-cust-filter-state-row">
                <label htmlFor="ecm-cust-state-filter">State</label>
                <select
                  id="ecm-cust-state-filter"
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                >
                  <option value="ALL">All States ({availableStates.length})</option>
                  {availableStates.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {availableForms.length > 0 && (
              <div className="ecm2-cust-filter-state-row">
                <label htmlFor="ecm-cust-form-filter">Form</label>
                <select
                  id="ecm-cust-form-filter"
                  value={formFilter}
                  onChange={(e) => setFormFilter(e.target.value)}
                >
                  <option value="ALL">All Form Types</option>
                  {availableForms.map((fm) => (
                    <option key={fm} value={fm}>
                      {fm}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="ecm2-cust-filter-state-row">
              <label htmlFor="ecm-cust-nexus-filter">Exposure</label>
              <select
                id="ecm-cust-nexus-filter"
                value={nexusFilter}
                onChange={(e) =>
                  setNexusFilter(e.target.value as "ALL" | "IN_NEXUS" | "OUT_OF_NEXUS")
                }
              >
                <option value="ALL">All Exposure</option>
                <option value="IN_NEXUS">In-Nexus Only</option>
                <option value="OUT_OF_NEXUS">Out-of-Nexus</option>
              </select>
            </div>
          </div>
        )}

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="ecm2-cust-bulk-bar">
            <span>{selectedIds.length} selected</span>
            <div className="ecm2-cust-bulk-actions">
              {canSendEmails && (
                <button type="button" onClick={onBulkRemind}>
                  <Mail size={12} /> Remind
                </button>
              )}
              {canManageCustomers && (
                <>
                  <button type="button" onClick={onBulkEdit}>
                    <Edit3 size={12} /> Edit
                  </button>
                  <button type="button" className="danger" onClick={onBulkDelete}>
                    <Trash2 size={12} /> Delete
                  </button>
                </>
              )}
              <button type="button" onClick={onClearSelectedIds} aria-label="Clear selection">
                <X size={12} />
              </button>
            </div>
          </div>
        )}

        {/* Structured Column Header Row */}
        <div className={`ecm2-cust-col-head ${detailOpen ? "is-compact" : ""}`}>
          <input
            type="checkbox"
            className="ecm2-cust-checkbox"
            checked={allOnPageSelected}
            aria-label="Select all customers on this page"
            onChange={handleTogglePageSelectAll}
          />
          <span className="ecm2-cust-col-lbl">Customer</span>
          <span className="ecm2-cust-col-lbl is-center">State</span>
          {!detailOpen && (
            <>
              <span className="ecm2-cust-col-lbl ecm2-cust-col-form">Expected Form</span>
              <span className="ecm2-cust-col-lbl">Status</span>
              <span className="ecm2-cust-col-lbl is-right ecm2-cust-col-exp">Expires</span>
              <span className="ecm2-cust-col-lbl is-right ecm2-cust-col-acts">Actions</span>
            </>
          )}
          {detailOpen && <span className="ecm2-cust-col-lbl is-right">Status</span>}
        </div>

        {/* Structured Indented Customer Rows */}
        <div className="ecm2-cust-rows">
          {pagedCustomers.length === 0 ? (
            <div className="ecm2-cust-empty">
              No customers match your current search or filters.
            </div>
          ) : (
            pagedCustomers.map((c, idx) => {
              const isActive = activeCustomer?.id === c.id;
              const isChecked = selectedSet.has(c.id);
              const allStates = getCustomerAllStates(c);
              const extraStates = Math.max(0, allStates.length - 1);
              const rowStatus = getStatusBadgeMeta(computeLiveCustomerStatus(c));
              const rowCerts = getCustomerCertificates(c);
              const rowExp = rowCerts[0]?.expirationDate
                ? formatShortDate(rowCerts[0].expirationDate)
                : rowCerts.length > 0
                ? "Blanket"
                : "—";
              const rowNum = (safePage - 1) * pageSize + idx + 1;
              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  className={`ecm2-cust-row ${detailOpen ? "is-compact" : ""} ${
                    isActive ? "is-active" : ""
                  }`}
                  onClick={() => {
                    setActiveCustomerId(c.id);
                    setMobileDetailOpen(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveCustomerId(c.id);
                      setMobileDetailOpen(true);
                    }
                  }}
                >
                  <input
                    type="checkbox"
                    className="ecm2-cust-checkbox"
                    checked={isChecked}
                    aria-label={`Select ${c.companyName}`}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggleSelectId(c.id)}
                  />
                  <div className="ecm2-cust-row-meta">
                    <div className="ecm2-cust-row-name">
                      <span className="ecm2-cust-row-idx">{rowNum}.</span> {c.companyName}
                    </div>
                    <div className="ecm2-cust-row-email">{c.contactEmail}</div>
                  </div>
                  <div className="ecm2-cust-cell-center">
                    <span className="ecm2-cust-state-pill">
                      {c.stateCode || "US"}
                      {extraStates > 0 ? `+${extraStates}` : ""}
                    </span>
                  </div>
                  {!detailOpen ? (
                    <>
                      <span className="ecm2-cust-row-form" title={getFriendlyFormDisplay(c)}>
                        {getFriendlyFormDisplay(c)}
                      </span>
                      <div className="ecm2-cust-cell-status">
                        <span className={`ecm2-cust-status-badge tone-${rowStatus.tone} is-compact`}>
                          {rowStatus.label}
                        </span>
                      </div>
                      <span className="ecm2-cust-row-exp">{rowExp}</span>
                      <div
                        className="ecm2-cust-row-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {(canReviewCerts || canManageCustomers) && (
                          <button
                            type="button"
                            className="ecm2-cust-row-act primary"
                            onClick={() => onReviewOrAddCertificate(c)}
                          >
                            Review
                          </button>
                        )}
                        {canSendEmails && (
                          <button
                            type="button"
                            className="ecm2-cust-row-act"
                            onClick={() => onSendReminder(c)}
                          >
                            Send
                          </button>
                        )}
                        {canManageCustomers && (
                          <button
                            type="button"
                            className="ecm2-cust-row-act is-icon"
                            title="Edit customer"
                            aria-label={`Edit ${c.companyName}`}
                            onClick={() => onEditCustomer(c)}
                          >
                            <Pencil size={12} />
                          </button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="ecm2-cust-cell-status is-right">
                      <span className={`ecm2-cust-status-badge tone-${rowStatus.tone} is-compact`}>
                        {rowStatus.label}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Organized Pagination Footer */}
        <div className="ecm2-cust-pagination">
          <div className="ecm2-cust-page-left">
            <span className="ecm2-cust-page-range">
              Showing <strong>{rangeStart}–{rangeEnd}</strong> of <strong>{filteredCustomers.length}</strong>
            </span>
            <select
              className="ecm2-cust-pagesize"
              aria-label="Customers per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              <option value={25}>25 / page</option>
              <option value={50}>50 / page</option>
              <option value={100}>100 / page</option>
            </select>
          </div>
          <div className="ecm2-cust-page-btns">
            <span className="ecm2-cust-page-indicator">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              aria-label="First page"
              disabled={safePage <= 1}
              onClick={() => setPage(1)}
            >
              <ChevronsLeft size={14} />
            </button>
            <button
              type="button"
              aria-label="Previous page"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              aria-label="Next page"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight size={14} />
            </button>
            <button
              type="button"
              aria-label="Last page"
              disabled={safePage >= totalPages}
              onClick={() => setPage(totalPages)}
            >
              <ChevronsRight size={14} />
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT PANE: Executive Flat Classic Brand Customer Dossier Sidebar */}
      {activeCustomer && (() => {
        const activeNexus = evaluateCustomerNexus(activeCustomer, ws.nexusStates);
        const nexusLabel =
          activeNexus.status === "in_nexus"
            ? "In-Nexus"
            : activeNexus.status === "no_sales_tax"
            ? "No Sales Tax"
            : "Out-of-Nexus";
        const allActiveStates = getCustomerAllStates(activeCustomer);
        return (
          <section className="ecm2-cust-detail-pane" aria-label="Customer Details">
            {/* Mobile / Tablet back bar */}
            <button
              type="button"
              className="ecm2-cust-mobile-back"
              onClick={() => {
                setMobileDetailOpen(false);
                setActiveCustomerId(null);
              }}
            >
              <ArrowLeft size={14} /> Back to Customers
            </button>

            {/* Zone 1A: Classic 2D Deep Navy Header Bar */}
            <div className="ecm2-cust-detail-head">
              <div className="ecm2-cust-detail-ident">
                <div className="ecm2-cust-detail-title-wrap">
                  <h3 className="ecm2-cust-detail-name">{activeCustomer.companyName}</h3>
                  <div className="ecm2-cust-detail-subline">
                    <span className="ecm2-cust-state-pill">
                      {allActiveStates.length > 1
                        ? `${activeCustomer.stateCode || "US"} +${allActiveStates.length - 1}`
                        : activeCustomer.stateCode || "US"}
                    </span>
                    {activeCustomer.customerCode && (
                      <span className="ecm2-cust-code-tag">#{activeCustomer.customerCode}</span>
                    )}
                    <span className="ecm2-cust-head-email">{activeCustomer.contactEmail}</span>
                  </div>
                </div>
              </div>

              <div className="ecm2-cust-detail-head-acts">
                {canManageCustomers && (
                  <button
                    type="button"
                    className="ecm2-cust-icon-btn"
                    title="Edit customer details"
                    aria-label="Edit customer"
                    onClick={() => onEditCustomer(activeCustomer)}
                  >
                    <Pencil size={13} />
                  </button>
                )}
                <button
                  type="button"
                  className="ecm2-cust-close-btn"
                  title="Close details"
                  aria-label="Close customer details"
                  onClick={() => {
                    setMobileDetailOpen(false);
                    setActiveCustomerId(null);
                  }}
                >
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Zone 1B: Always-Visible Compliance Summary Strip */}
            <div className="ecm2-cust-summary-strip">
              <div className="ecm2-cust-sum-cell">
                <span className="ecm2-cust-sum-k">Status</span>
                <div className="ecm2-cust-sum-v">
                  {activeStatusMeta && (
                    <span className={`ecm2-cust-status-badge tone-${activeStatusMeta.tone} is-compact`}>
                      {activeStatusMeta.label}
                    </span>
                  )}
                </div>
              </div>
              <div className="ecm2-cust-sum-cell">
                <span className="ecm2-cust-sum-k">Exposure</span>
                <div className="ecm2-cust-sum-v">
                  <span className="ecm2-cust-cov-pill">{nexusLabel}</span>
                </div>
              </div>
              <div className="ecm2-cust-sum-cell">
                <span className="ecm2-cust-sum-k">Expires</span>
                <div className="ecm2-cust-sum-v ecm2-cust-sum-date">
                  {primaryExpirationDisplay === "Blanket (No Expiry)"
                    ? "Blanket"
                    : primaryExpirationDisplay}
                </div>
              </div>
            </div>

            {/* Zone 2: Classic 2D Flat 4-Tab Ledger Bar */}
            <div className="ecm2-cust-tabs" role="tablist">
              {(
                [
                  { id: "details", label: "Details" },
                  {
                    id: "certificates",
                    label:
                      activeCerts.length > 0 ? `Certs (${activeCerts.length})` : "Certs",
                  },
                  { id: "activity", label: "Activity" },
                  {
                    id: "reminders",
                    label:
                      activeCustomerEmails.length > 0
                        ? `Emails (${activeCustomerEmails.length})`
                        : "Reminders",
                  },
                ] as { id: DetailTab; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === t.id}
                  className={`ecm2-cust-tab ${activeTab === t.id ? "is-active" : ""}`}
                  onClick={() => setActiveTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Zone 3: Structured Tab Content */}
            <div className="ecm2-cust-tab-body">
              {activeTab === "details" && (
                <div className="ecm2-cust-details-wrap">
                  <div className="ecm2-cust-sec-label">Account & Exemption Record</div>
                  <dl className="ecm2-cust-kv-list">
                    <div className="ecm2-cust-kv-row">
                      <dt>Email</dt>
                      <dd>{activeCustomer.contactEmail}</dd>
                    </div>
                    <div className="ecm2-cust-kv-row">
                      <dt>State(s)</dt>
                      <dd>{allActiveStates.join(", ") || activeCustomer.stateCode || "US"}</dd>
                    </div>
                    <div className="ecm2-cust-kv-row">
                      <dt>Form</dt>
                      <dd>{getFriendlyFormDisplay(activeCustomer)}</dd>
                    </div>
                    <div className="ecm2-cust-kv-row">
                      <dt>Expiration</dt>
                      <dd>{primaryExpirationDisplay}</dd>
                    </div>
                    <div className="ecm2-cust-kv-row">
                      <dt>On File</dt>
                      <dd>
                        {activeCerts.length === 0
                          ? "No certificate uploaded"
                          : `${activeCerts.length} certificate${activeCerts.length > 1 ? "s" : ""}`}
                      </dd>
                    </div>
                    {activeCoverage.length > 1 && (
                      <div className="ecm2-cust-kv-row">
                        <dt>Coverage</dt>
                        <dd className="ecm2-cust-state-coverage">
                          {activeCoverage.map((cov) => (
                            <span
                              key={cov.stateCode}
                              className={`ecm2-cust-cov-pill cov-${cov.status}`}
                              title={cov.reason}
                            >
                              {cov.stateCode}
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                  </dl>

                  <div className="ecm2-cust-action-dock">
                    <div className="ecm2-cust-detail-cta-row">
                      <button
                        type="button"
                        className="ecm2-cust-btn-primary"
                        disabled={!canReviewCerts && !canManageCustomers}
                        onClick={() => onReviewOrAddCertificate(activeCustomer)}
                      >
                        <FileCheck2 size={13} /> Review
                      </button>
                      <button
                        type="button"
                        className="ecm2-cust-btn-secondary"
                        disabled={!canSendEmails}
                        onClick={() => onSendReminder(activeCustomer)}
                      >
                        <Mail size={13} /> Send Reminder
                      </button>
                    </div>
                    <button
                      type="button"
                      className="ecm2-cust-btn-link-bar"
                      onClick={() => onCopyPortalLink(activeCustomer)}
                    >
                      <Copy size={12} /> Copy Customer Upload Link
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "certificates" && (
                <div className="ecm2-cust-certs-wrap">
                  {activeCerts.length === 0 ? (
                    <div className="ecm2-cust-certs-empty">
                      <FileCheck2 size={20} color="#516480" />
                      <strong>No certificate on file yet</strong>
                      <p>
                        Review or upload a signed PDF directly, or copy an upload link for{" "}
                        {activeCustomer.companyName}.
                      </p>
                    </div>
                  ) : (
                    <div className="ecm2-cust-cert-cards">
                      {activeCerts.map((cert) => {
                        const reviewMeta =
                          cert.reviewStatus === "approved"
                            ? { label: "Approved", tone: "valid" }
                            : cert.reviewStatus === "rejected"
                            ? { label: "Needs Fix", tone: "danger" }
                            : { label: "Pending", tone: "pending" };
                        return (
                          <div key={cert.id} className="ecm2-cust-cert-card">
                            <div className="ecm2-cust-cert-top">
                              <div className="ecm2-cust-cert-title-col">
                                <strong>{cert.formNumber || "Exemption Certificate"}</strong>
                                <span>
                                  {(cert.coveredStates?.length
                                    ? cert.coveredStates
                                    : [cert.stateCode]
                                  ).join(", ")}{" "}
                                  ·{" "}
                                  {EXEMPTION_TYPE_LABELS[
                                    cert.exemptionType || activeCustomer.exemptionType
                                  ]?.label || "Exemption"}
                                </span>
                              </div>
                              <span
                                className={`ecm2-cust-status-badge tone-${reviewMeta.tone} is-compact`}
                              >
                                {reviewMeta.label}
                              </span>
                            </div>
                            <div className="ecm2-cust-cert-grid">
                              <div>
                                <small>Permit / ID</small>
                                <span>{cert.taxId || "—"}</span>
                              </div>
                              <div>
                                <small>Signed</small>
                                <span>{formatShortDate(cert.signedDate)}</span>
                              </div>
                              <div>
                                <small>Expires</small>
                                <span>
                                  {cert.expirationDate
                                    ? formatShortDate(cert.expirationDate)
                                    : "Blanket"}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="ecm2-cust-action-dock">
                    <div className="ecm2-cust-detail-cta-row">
                      <button
                        type="button"
                        className="ecm2-cust-btn-primary"
                        disabled={!canReviewCerts && !canManageCustomers}
                        onClick={() => onReviewOrAddCertificate(activeCustomer)}
                      >
                        <FileCheck2 size={13} /> Review
                      </button>
                      <button
                        type="button"
                        className="ecm2-cust-btn-secondary"
                        onClick={() => onCopyPortalLink(activeCustomer)}
                      >
                        <Copy size={13} /> Copy Link
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === "activity" && (
                <div className="ecm2-cust-activity-box">
                  <div className="ecm2-cust-sec-label">Compliance Audit Trail</div>
                  <div className="ecm2-cust-timeline">
                    {activeCustomerTimeline.map((ev, idx) => (
                      <div key={ev.id} className="ecm2-cust-tl-item">
                        <div className="ecm2-cust-tl-rail" aria-hidden="true">
                          <span className={`ecm2-cust-tl-dot ${idx === 0 ? "is-latest" : ""}`} />
                          {idx < activeCustomerTimeline.length - 1 && (
                            <span className="ecm2-cust-tl-line" />
                          )}
                        </div>
                        <div className="ecm2-cust-tl-content">
                          <div className="ecm2-cust-tl-head">
                            <span className="ecm2-cust-tl-title">{ev.title}</span>
                            <span className="ecm2-cust-tl-date">{ev.dateLabel}</span>
                          </div>
                          <div className="ecm2-cust-tl-desc">{ev.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === "reminders" && (
                <div className="ecm2-cust-reminders-wrap">
                  {activeCustomerEmails.length === 0 ? (
                    <div className="ecm2-cust-certs-empty">
                      <Mail size={20} color="#516480" />
                      <strong>No reminders sent yet</strong>
                      <p>
                        Send a branded exemption request email to {activeCustomer.contactEmail} with a
                        direct upload link.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="ecm2-cust-sec-label">
                        Sent & Scheduled Emails (click to preview)
                      </div>
                      <div className="ecm2-cust-rem-list">
                        {activeCustomerEmails.map((log) => (
                          <button
                            key={log.id}
                            type="button"
                            className="ecm2-cust-rem-row"
                            onClick={() => onPreviewEmail(log)}
                          >
                            <div className="ecm2-cust-rem-main">
                              <strong>{log.subject || "Exemption Certificate Reminder"}</strong>
                              <span>
                                {formatFriendlyDateTime(log.scheduledAt || log.sentAt)} ·{" "}
                                {log.recipientEmail}
                              </span>
                            </div>
                            <span
                              className={`ecm2-cust-status-badge is-compact tone-${
                                log.deliveryStatus === "failed"
                                  ? "danger"
                                  : log.deliveryStatus === "scheduled"
                                  ? "pending"
                                  : "valid"
                              }`}
                            >
                              {log.deliveryStatus === "scheduled"
                                ? "Scheduled"
                                : log.deliveryStatus === "failed"
                                ? "Failed"
                                : "Sent"}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="ecm2-cust-action-dock">
                    <div className="ecm2-cust-detail-cta-row">
                      <button
                        type="button"
                        className="ecm2-cust-btn-primary"
                        disabled={!canSendEmails}
                        onClick={() => onSendReminder(activeCustomer)}
                      >
                        <Mail size={13} /> Send Reminder
                      </button>
                      <button
                        type="button"
                        className="ecm2-cust-btn-secondary"
                        onClick={() => onCopyPortalLink(activeCustomer)}
                      >
                        <Copy size={13} /> Copy Link
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
