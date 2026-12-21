"use client";

import React, { useMemo, useState } from "react";
import {
  Users,
  FileText,
  AlertTriangle,
  XCircle,
  Clock,
  Calendar,
  Zap,
  UserPlus,
  Upload,
  Download,
  Bell,
  Flag,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  ArrowRight,
  Pencil,
  Trash2,
  Mail,
  ExternalLink,
  Copy,
  RefreshCw,
  MapPin,
  FileWarning,
  CheckCircle2,
  Lock,
} from "lucide-react";
import usStatesMapRaw from "@/data/us_states_map.json";
import {
  EcmCustomer,
  EcmWorkspaceState,
  evaluateCustomerNexus,
  getCustomerAllStates,
  getCustomerCertificates,
} from "@/lib/ecm/ecmTypes";
import { computeLiveCustomerStatus, daysUntilDate } from "@/lib/ecm/ecmValidator";
import {
  buildTrendSeries,
  buildYAxis,
  computeHealthBreakdown,
  formatCertificateLabel,
  nearestBucketIndex,
} from "@/lib/ecm/ecmDashboardInsights";
import { formatCertificateValidity } from "@/lib/ecm/ecmStateRules";
import type { CustomerDrawerTab } from "@/components/ecm/EcmCustomerDetailDrawer";

interface StateShape {
  code: string;
  name: string;
  d: string;
  lx: number;
  ly: number;
}

const US_STATE_SHAPES: StateShape[] = usStatesMapRaw as StateShape[];

type ExposureTier = "high" | "medium" | "low" | "clear";

interface StateExposureInfo {
  code: string;
  name: string;
  tier: ExposureTier;
  total: number;
  valid: number;
  atRisk: number;
  expiring: number;
  hasCustomers: boolean;
}

const EXPOSURE_MAP_FILL: Record<ExposureTier | "base_low", string> = {
  high: "#d96b52",
  medium: "#f0a124",
  low: "#7fae90",
  clear: "#2d7a4a",
  base_low: "#f0f2ea",
};

const EXPOSURE_MAP_HOVER: Record<ExposureTier | "base_low", string> = {
  high: "#c2563e",
  medium: "#d98d17",
  low: "#6b9c7d",
  clear: "#23623b",
  base_low: "#e4e8dc",
};

const EXPOSURE_TIER_LABEL: Record<ExposureTier, string> = {
  high: "High Exposure",
  medium: "Medium Exposure",
  low: "Low Exposure",
  clear: "No Exposure",
};

const EXEMPTION_TYPE_SHORT: Record<string, string> = {
  resale: "Resale",
  nonprofit: "Exempt Org",
  government: "Gov",
  industrial: "Industrial",
  agricultural: "Ag",
  direct_pay: "Direct Pay",
  rd_software: "R&D",
  buyer_select: "Exemption",
};

function fmtDateShort(dateStr?: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function getLastActivityIso(c: EcmCustomer): string {
  const candidates = [c.updatedAt, c.lastRemindedAt, c.certificate?.uploadedAt, c.createdAt].filter(
    (v): v is string => Boolean(v)
  );
  if (candidates.length === 0) return "";
  return candidates.sort((a, b) => Date.parse(b) - Date.parse(a))[0];
}

function formatGreetingCompany(rawName?: string): string {
  const base = (rawName || "").trim();
  if (!base) return "there";
  const cleaned = base
    .replace(/\s*\(demo\)\s*$/i, "")
    .replace(/,?\s+\b(LLC|L\.L\.C\.|Inc\.?|Corp\.?|Corporation|Ltd\.?|Co\.?)\b\.?$/i, "")
    .trim();
  return cleaned || base;
}

function getTimeOfDayGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export interface EcmComplianceOverviewViewProps {
  ws: EcmWorkspaceState;
  timeRange: "12m" | "6m" | "3m";
  onChangeTimeRange: (range: "12m" | "6m" | "3m") => void;
  perms: {
    canManageCustomers: boolean;
    canDeleteCustomers: boolean;
    canSendEmails: boolean;
    canExportAudit: boolean;
    canReviewCerts: boolean;
    canManageTeam: boolean;
  };
  selectedIds: string[];
  onToggleSelectOne: (id: string) => void;
  onToggleSelectMany: (ids: string[], select: boolean) => void;
  onOpenAddCustomer: () => void;
  onToggleImportPopover: (el: HTMLElement) => void;
  onToggleExportPopover: (el: HTMLElement) => void;
  importBtnRef: React.RefObject<HTMLButtonElement | null>;
  exportBtnRef: React.RefObject<HTMLButtonElement | null>;
  showImportPicker: boolean;
  showExportPicker: boolean;
  onOpenRemindersModal: () => void;
  onOpenBulkEdit: () => void;
  onBulkDelete: () => void;
  onOpenNexusModal: () => void;
  onRefresh: () => void;
  onNavigateView: (view: "customers" | "certificates" | "compliance") => void;
  onOpenCustomerDrawer: (customerId: string, tab?: CustomerDrawerTab) => void;
  onSendRequest: (customer: EcmCustomer) => void;
  onEditCustomer: (customer: EcmCustomer) => void;
  onOpenPortalAndCopy: (customer: EcmCustomer) => void;
  onCopyPortalLink: (customer: EcmCustomer) => void;
  onDeleteCustomer: (customer: EcmCustomer) => void;
  inspectCustomerId: string | null;
  canBulkImport?: boolean;
}

export function EcmComplianceOverviewView({
  ws,
  timeRange,
  onChangeTimeRange,
  perms,
  selectedIds,
  onToggleSelectOne,
  onToggleSelectMany,
  onOpenAddCustomer,
  onToggleImportPopover,
  onToggleExportPopover,
  importBtnRef,
  exportBtnRef,
  showImportPicker,
  showExportPicker,
  onOpenRemindersModal,
  onOpenBulkEdit,
  onBulkDelete,
  onOpenNexusModal,
  onRefresh,
  onNavigateView,
  onOpenCustomerDrawer,
  onSendRequest,
  onEditCustomer,
  onOpenPortalAndCopy,
  onCopyPortalLink,
  onDeleteCustomer,
  inspectCustomerId,
  canBulkImport = true,
}: EcmComplianceOverviewViewProps) {
  const [hoveredState, setHoveredState] = useState<string | null>(null);
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null);
  const [attentionTab, setAttentionTab] = useState<
    "all" | "missing" | "invalid" | "expiring" | "pending"
  >("all");
  const [queueSearch, setQueueSearch] = useState("");
  const [queueStateFilter, setQueueStateFilter] = useState("ALL");
  const [queueFormFilter, setQueueFormFilter] = useState("ALL");
  const [queueIssueFilter, setQueueIssueFilter] = useState("ALL");
  const [queuePage, setQueuePage] = useState(1);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const monthsCount = timeRange === "3m" ? 3 : timeRange === "6m" ? 6 : 12;
  const timeRangeLabel =
    timeRange === "3m" ? "Last 3 Months" : timeRange === "6m" ? "Last 6 Months" : "Last 12 Months";
  const greetingName = formatGreetingCompany(ws.org?.companyName || ws.org?.fullName);
  const greetingPrefix = getTimeOfDayGreeting();

  // 1. Core KPI & Certificate Health counts
  const stats = useMemo(
    () => computeHealthBreakdown(ws.customers, computeLiveCustomerStatus),
    [ws.customers]
  );

  // 2. Certificate Activity Trend monthly series (genuinely historical — see
  //    statusAsOfCustomer, which only uses facts true at each month end).
  const trendSeries = useMemo(
    () => buildTrendSeries(ws.customers, monthsCount),
    [ws.customers, monthsCount]
  );

  // 3. State Nexus Exposure Map & Top 5 States table
  const { stateExposureMap, topExposureStates } = useMemo(() => {
    const nameByCode = new Map<string, string>(US_STATE_SHAPES.map((s) => [s.code, s.name]));
    const counts = new Map<string, { total: number; valid: number; atRisk: number; expiring: number }>();

    for (const c of ws.customers) {
      const live = computeLiveCustomerStatus(c);
      const states = getCustomerAllStates(c);
      for (const rawCode of states) {
        const code = rawCode.toUpperCase();
        const cur = counts.get(code) || { total: 0, valid: 0, atRisk: 0, expiring: 0 };
        cur.total++;
        if (live === "valid") cur.valid++;
        else if (live === "expiring_soon") cur.expiring++;
        else if (live === "missing" || live === "expired" || live === "needs_fix") cur.atRisk++;
        counts.set(code, cur);
      }
    }

    const maxRisk = Math.max(0, ...Array.from(counts.values()).map((v) => v.atRisk));
    const map: Record<string, StateExposureInfo> = {};

    for (const shape of US_STATE_SHAPES) {
      const c = counts.get(shape.code) || { total: 0, valid: 0, atRisk: 0, expiring: 0 };
      // Distinguish "customers here are all healthy" from "slightly exposed".
      // A state whose customers are all valid gets "clear"; only states with a
      // real question mark against them are labelled an exposure tier.
      let tier: ExposureTier;
      if (c.atRisk >= 3 || (maxRisk >= 2 && c.atRisk >= Math.ceil(maxRisk * 0.65) && c.atRisk >= 2)) {
        tier = "high";
      } else if (c.atRisk >= 1 || c.expiring >= 1) {
        tier = "medium";
      } else if (c.total > 0 && c.valid === c.total) {
        tier = "clear";
      } else if (c.total > 0) {
        tier = "low";
      } else {
        tier = "clear";
      }
      map[shape.code] = {
        code: shape.code,
        name: nameByCode.get(shape.code) || shape.code,
        tier,
        total: c.total,
        valid: c.valid,
        atRisk: c.atRisk,
        expiring: c.expiring,
        hasCustomers: c.total > 0,
      };
    }

    const tierRank: Record<ExposureTier, number> = { high: 4, medium: 3, low: 2, clear: 1 };
    const ranked = Object.values(map)
      .filter((s) => s.hasCustomers || (ws.nexusStates || []).includes(s.code))
      .sort((a, b) => {
        if (tierRank[b.tier] !== tierRank[a.tier]) return tierRank[b.tier] - tierRank[a.tier];
        if (b.atRisk !== a.atRisk) return b.atRisk - a.atRisk;
        if (b.expiring !== a.expiring) return b.expiring - a.expiring;
        if (b.total !== a.total) return b.total - a.total;
        return a.code.localeCompare(b.code);
      });

    return {
      stateExposureMap: map,
      topExposureStates: ranked.slice(0, 5),
    };
  }, [ws.customers, ws.nexusStates]);

  // 4. Priority Actions (top 3 most urgent items)
  const priorityItems = useMemo(() => {
    const list: {
      customer: EcmCustomer;
      severity: "high" | "medium";
      issueText: string;
      dueText: string;
      ctaLabel: string;
      actionType: "review" | "renew" | "resolve";
      urgencyScore: number;
    }[] = [];

    for (const c of ws.customers) {
      const live = computeLiveCustomerStatus(c);
      if (live === "valid") continue;

      const nx = evaluateCustomerNexus(c, ws.nexusStates);
      const nxBoost = nx.status === "in_nexus" ? 100 : 0;
      // Worst-case expiry across every certificate the customer holds, not just
      // the legacy primary one — a lapsed second certificate still needs action.
      const expiryDates = getCustomerCertificates(c)
        .map((cert) => cert.expirationDate)
        .filter((d): d is string => Boolean(d))
        .map((d) => Date.parse(d))
        .filter((t) => !Number.isNaN(t));
      // The document that lapses soonest drives the deadline we show.
      const exp = expiryDates.length > 0 ? new Date(Math.min(...expiryDates)).toISOString() : undefined;
      const daysLeft = exp ? daysUntilDate(exp) : null;

      if (live === "missing") {
        list.push({
          customer: c,
          severity: "high",
          issueText: `${c.stateCode} · Certificate missing`,
          dueText: c.createdAt ? `Added ${fmtDateShort(c.createdAt)}` : "Action required",
          ctaLabel: "Review certificate",
          actionType: "review",
          urgencyScore: nxBoost + 90,
        });
      } else if (live === "expired") {
        const overdue = daysLeft !== null && daysLeft < 0 ? `Expired ${Math.abs(daysLeft)}d ago` : "Expired";
        list.push({
          customer: c,
          severity: "high",
          issueText: `${c.stateCode} · Certificate expired`,
          dueText: exp ? `${overdue} (${fmtDateShort(exp)})` : overdue,
          ctaLabel: "Request renewal",
          actionType: "renew",
          urgencyScore: nxBoost + 95,
        });
      } else if (live === "needs_fix") {
        list.push({
          customer: c,
          severity: "medium",
          issueText: `${c.stateCode} · Invalid certificate (fix needed)`,
          // Say what is wrong and when it was flagged — "Updated <date>" reads
          // as an action already taken, and gives no handle on urgency.
          dueText: `Flagged ${fmtDateShort(getLastActivityIso(c))} · needs correction`,
          ctaLabel: "Resolve missing form",
          actionType: "resolve",
          urgencyScore: nxBoost + 80,
        });
      } else if (live === "expiring_soon") {
        const dueStr =
          daysLeft !== null
            ? daysLeft === 0
              ? `Expires today (${fmtDateShort(exp)})`
              : `Due in ${daysLeft} day${daysLeft === 1 ? "" : "s"} (${fmtDateShort(exp)})`
            : `Expiring soon`;
        list.push({
          customer: c,
          severity: "medium",
          issueText: `${c.stateCode} · Certificate expiring`,
          dueText: dueStr,
          ctaLabel: "Request renewal",
          actionType: "renew",
          urgencyScore: nxBoost + 75 - Math.min(60, Math.max(0, daysLeft ?? 30)),
        });
      } else if (live === "pending_review") {
        list.push({
          customer: c,
          severity: "medium",
          issueText: `${c.stateCode} · Pending certificate review`,
          dueText: `Uploaded ${fmtDateShort(c.certificate?.uploadedAt || c.updatedAt)}`,
          ctaLabel: "Review certificate",
          actionType: "review",
          urgencyScore: nxBoost + 65,
        });
      }
    }

    return list.sort((a, b) => b.urgencyScore - a.urgencyScore).slice(0, 3);
  }, [ws.customers, ws.nexusStates]);

  // 5. Needs Attention Work Queue
  //
  // Every customer needing action appears here, whether or not they are in a
  // nexus state — the KPI cards above count the same population, so the card
  // and the table it scrolls to can never disagree. Nexus status is kept on
  // the record for ranking and display rather than used as a filter.
  const attentionRecords = useMemo(() => {
    const weight: Record<string, number> = {
      missing: 4,
      expired: 3,
      needs_fix: 2,
      pending_review: 2,
      expiring_soon: 1,
    };
    return ws.customers
      .map((c) => {
        const live = computeLiveCustomerStatus(c);
        const nx = evaluateCustomerNexus(c, ws.nexusStates);
        return { customer: c, live, inNexus: nx.status === "in_nexus" };
      })
      .filter(
        ({ live }) =>
          live === "missing" ||
          live === "expired" ||
          live === "needs_fix" ||
          live === "pending_review" ||
          live === "expiring_soon"
      )
      .sort((a, b) => {
        // In-nexus work outranks otherwise-identical non-nexus work.
        const nxDiff = Number(b.inNexus) - Number(a.inNexus);
        if (nxDiff !== 0 && (weight[b.live] || 0) === (weight[a.live] || 0)) return nxDiff;
        const diff = (weight[b.live] || 0) - (weight[a.live] || 0);
        if (diff !== 0) return diff;
        if (nxDiff !== 0) return nxDiff;
        return Date.parse(getLastActivityIso(b.customer)) - Date.parse(getLastActivityIso(a.customer));
      });
  }, [ws.customers, ws.nexusStates]);

  const queueCounts = useMemo(() => {
    let missing = 0;
    let invalid = 0;
    let expiring = 0;
    let pending = 0;
    for (const r of attentionRecords) {
      if (r.live === "missing") missing++;
      else if (r.live === "expired" || r.live === "needs_fix") invalid++;
      else if (r.live === "expiring_soon") expiring++;
      else if (r.live === "pending_review") pending++;
    }
    return {
      all: attentionRecords.length,
      missing,
      invalid,
      expiring,
      pending,
    };
  }, [attentionRecords]);

  const queueStates = useMemo(() => {
    const set = new Set<string>();
    for (const r of attentionRecords) {
      for (const st of getCustomerAllStates(r.customer)) set.add(st);
    }
    return Array.from(set).sort();
  }, [attentionRecords]);

  const queueForms = useMemo(() => {
    const set = new Set<string>();
    for (const r of attentionRecords) {
      const f = (r.customer.certificate?.formNumber || r.customer.expectedForm || "").trim();
      if (f) set.add(f);
    }
    return Array.from(set).sort();
  }, [attentionRecords]);

  const filteredQueue = useMemo(() => {
    return attentionRecords.filter(({ customer, live }) => {
      if (attentionTab === "missing" && live !== "missing") return false;
      if (attentionTab === "invalid" && live !== "expired" && live !== "needs_fix") return false;
      if (attentionTab === "expiring" && live !== "expiring_soon") return false;
      if (attentionTab === "pending" && live !== "pending_review") return false;

      if (queueIssueFilter !== "ALL") {
        // "invalid" is the umbrella the KPI card uses, so it must include
        // expired certificates as well as ones that need fixing.
        if (queueIssueFilter === "invalid") {
          if (live !== "needs_fix" && live !== "expired") return false;
        } else if (queueIssueFilter === "expired") {
          if (live !== "expired") return false;
        } else if (live !== queueIssueFilter) {
          return false;
        }
      }

      if (queueStateFilter !== "ALL") {
        const allSt = getCustomerAllStates(customer);
        if (!allSt.includes(queueStateFilter)) return false;
      }

      const formVal = (customer.certificate?.formNumber || customer.expectedForm || "").trim();
      if (queueFormFilter !== "ALL" && formVal !== queueFormFilter) return false;

      if (queueSearch.trim()) {
        const q = queueSearch.toLowerCase();
        const hay = `${customer.companyName} ${customer.contactEmail} ${customer.stateCode} ${formVal} ${customer.certificate?.taxId || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [attentionRecords, attentionTab, queueIssueFilter, queueStateFilter, queueFormFilter, queueSearch]);

  const QUEUE_PAGE_SIZE = 4;
  const totalQueuePages = Math.max(1, Math.ceil(filteredQueue.length / QUEUE_PAGE_SIZE));
  const safeQueuePage = Math.min(queuePage, totalQueuePages);
  const displayedQueue = filteredQueue.slice(
    (safeQueuePage - 1) * QUEUE_PAGE_SIZE,
    safeQueuePage * QUEUE_PAGE_SIZE
  );

  // Whenever the filtered result set changes, persist the clamp so the pager
  // cannot snap back to a stale high page once the filter is cleared.
  React.useEffect(() => {
    setQueuePage((p) => Math.min(p, totalQueuePages));
  }, [totalQueuePages]);

  const allQueueSelected =
    displayedQueue.length > 0 && displayedQueue.every((r) => selectedIds.includes(r.customer.id));

  // A selection left over from a previous filter must never be able to act on
  // rows the operator can no longer see. Anything not in the current view is
  // dropped before a bulk action runs.
  const visibleSelectedIds = useMemo(
    () => filteredQueue.filter((r) => selectedIds.includes(r.customer.id)).map((r) => r.customer.id),
    [filteredQueue, selectedIds]
  );
  const hiddenSelectionCount = selectedIds.length - visibleSelectedIds.length;
  const clearHiddenSelection = () => {
    if (hiddenSelectionCount > 0) onToggleSelectMany(selectedIds, false);
  };

  const scrollToQueueWithTab = (
    tab: "all" | "missing" | "invalid" | "expiring" | "pending"
  ) => {
    setAttentionTab(tab);
    setQueueIssueFilter("ALL");
    setQueuePage(1);
    const el = document.getElementById("ecm-needs-attention-queue");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // SVG Donut Ring geometry for Certificate Health
  const donutRadius = 50;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const healthSegments = useMemo(() => {
    const segs = [
      { key: "valid", label: "Valid", pct: stats.validPct, color: "#2ea053", tab: null },
      { key: "expired", label: "Expired", pct: stats.expiredPct, color: "#e06c4b", tab: "invalid" as const },
      { key: "pending", label: "Pending", pct: stats.pendingPct, color: "#8e9a97", tab: "pending" as const },
      {
        key: "missingInvalid",
        label: "Missing / Invalid",
        pct: stats.missingInvalidPct,
        color: "#edb136",
        tab: "missing" as const,
      },
    ].filter((s) => s.pct > 0);

    let offsetAcc = 0;
    return segs.map((s) => {
      const length = (s.pct / 100) * donutCircumference;
      const dashOffset = -offsetAcc;
      offsetAcc += length;
      return { ...s, length, dashOffset };
    });
  }, [stats.validPct, stats.expiredPct, stats.pendingPct, stats.missingInvalidPct, donutCircumference]);

  // Chart geometry for Certificate Activity Trend
  const chartW = 360;
  const chartH = 152;
  const padL = 26;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const { maxY, ticks: yTicks } = buildYAxis(trendSeries);

  const xAt = (idx: number) =>
    trendSeries.length <= 1 ? padL : padL + (idx / (trendSeries.length - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - (val / (maxY || 1)) * plotH;

  const linePath = (vals: number[]) =>
    vals
      .map((v, idx) => `${idx === 0 ? "M" : "L"}${xAt(idx).toFixed(1)},${yAt(v).toFixed(1)}`)
      .join(" ");

  const pendingLine = linePath(trendSeries.map((p) => p.pending));
  const validLine = linePath(trendSeries.map((p) => p.valid));
  const expiredLine = linePath(trendSeries.map((p) => p.expired));

  const hoveredStateInfo = hoveredState ? stateExposureMap[hoveredState] : null;
  const activeChartPt = hoveredChartIdx !== null ? trendSeries[hoveredChartIdx] : null;

  return (
    <div className="ecm-ov-wrap">
      {/* Header Row */}
      <div className="ecm-ov-header">
        <div>
          <h1 className="ecm-ov-title">
            {greetingPrefix}, {greetingName}
          </h1>
          <p className="ecm-ov-subtitle">
            Check your certificates, see where you have state exposure, and catch renewals early.
          </p>
        </div>
        <div className="ecm-ov-range-wrap">
          <Calendar size={14} className="ecm-ov-range-icon" />
          <select
            className="ecm-ov-range-select"
            value={timeRange}
            onChange={(e) => onChangeTimeRange(e.target.value as "12m" | "6m" | "3m")}
            aria-label="Date range"
          >
            <option value="12m">Last 12 months</option>
            <option value="6m">Last 6 months</option>
            <option value="3m">Last 3 months</option>
          </select>
          <ChevronDown size={14} className="ecm-ov-range-chev" />
        </div>
      </div>

      {/* 5-Card KPI Stat Strip */}
      <div className="ecm-ov-kpi-strip">
        <button
          type="button"
          className="ecm-ov-kpi-card"
          onClick={() => onNavigateView("customers")}
        >
          <span className="ecm-ov-kpi-icon green">
            <Users size={17} />
          </span>
          <span className="ecm-ov-kpi-meta">
            <span className="ecm-ov-kpi-label">Total Customers</span>
            <span className="ecm-ov-kpi-value">{stats.totalCustomers}</span>
          </span>
        </button>

        <button
          type="button"
          className="ecm-ov-kpi-card"
          onClick={() => onNavigateView("certificates")}
        >
          <span className="ecm-ov-kpi-icon green">
            <FileText size={17} />
          </span>
          <span className="ecm-ov-kpi-meta">
            <span className="ecm-ov-kpi-label">Total Certificates</span>
            <span className="ecm-ov-kpi-value">{stats.totalCertificates}</span>
          </span>
        </button>

        <button
          type="button"
          className="ecm-ov-kpi-card"
          onClick={() => scrollToQueueWithTab("missing")}
        >
          <span className="ecm-ov-kpi-icon red">
            <AlertTriangle size={17} />
          </span>
          <span className="ecm-ov-kpi-meta">
            <span className="ecm-ov-kpi-label">Missing</span>
            <span className="ecm-ov-kpi-value red">{stats.missing}</span>
          </span>
        </button>

        <button
          type="button"
          className="ecm-ov-kpi-card"
          onClick={() => scrollToQueueWithTab("invalid")}
        >
          <span className="ecm-ov-kpi-icon red">
            <XCircle size={17} />
          </span>
          <span className="ecm-ov-kpi-meta">
            <span className="ecm-ov-kpi-label">Invalid</span>
            <span className="ecm-ov-kpi-value red">{stats.invalid}</span>
          </span>
        </button>

        <button
          type="button"
          className="ecm-ov-kpi-card ecm-ov-kpi-card-last"
          onClick={() => scrollToQueueWithTab("expiring")}
        >
          <span className="ecm-ov-kpi-icon amber">
            <Clock size={17} />
          </span>
          <span className="ecm-ov-kpi-meta">
            <span className="ecm-ov-kpi-label">Expiring Soon</span>
            <span className="ecm-ov-kpi-value amber">{stats.expiring}</span>
          </span>
        </button>
      </div>

      {/* Middle 3-Column Row: Certificate Health (Dark Green) | State Nexus Map | Quick Actions */}
      <div className="ecm-ov-mid-row">
        {/* Card 1: Dark Forest Green Certificate Health Card */}
        <section className="ecm-ov-card ecm-ov-health-card">
          <div className="ecm-ov-card-top">
            <h2 className="ecm-ov-card-title">Certificate Health</h2>
            <span
              className="ecm-ov-total-tag"
              title={`${stats.healthTotal} customer${
                stats.healthTotal === 1 ? "" : "s"
              } · ${stats.totalCertificates} certificate${
                stats.totalCertificates === 1 ? "" : "s"
              } on file`}
            >
              {stats.healthTotal} customer{stats.healthTotal === 1 ? "" : "s"}
            </span>
          </div>

          <div className="ecm-ov-health-body">
            {/* SVG Donut Chart */}
            <div className="ecm-ov-donut-wrap">
              <svg viewBox="0 0 140 140" className="ecm-ov-donut-svg" role="img" aria-label={`${stats.validPct}% Valid certificates`}>
                <circle
                  cx="70"
                  cy="70"
                  r={donutRadius}
                  fill="none"
                  stroke="rgba(255, 255, 255, 0.12)"
                  strokeWidth="18"
                />
                {healthSegments.map((seg) => (
                  <circle
                    key={seg.key}
                    cx="70"
                    cy="70"
                    r={donutRadius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={`${seg.length} ${donutCircumference}`}
                    strokeDashoffset={seg.dashOffset}
                    transform="rotate(-90 70 70)"
                    style={{ cursor: seg.tab ? "pointer" : "default" }}
                    onMouseEnter={() => seg.tab && setHoveredSegment(seg.key)}
                    onMouseLeave={() => setHoveredSegment(null)}
                    onClick={() => {
                      // The donut and the legend below it now behave identically.
                      if (seg.key === "valid") onNavigateView("certificates");
                      else if (seg.tab) scrollToQueueWithTab(seg.tab);
                    }}
                  >
                    <title>{`${seg.label}: ${seg.pct}%`}</title>
                  </circle>
                ))}
              </svg>
              <div className="ecm-ov-donut-center">
                <span className="ecm-ov-donut-pct">{stats.validPct}%</span>
                <span className="ecm-ov-donut-sub">Valid</span>
              </div>
            </div>

            {/* 4-Row Breakdown Legend */}
            <div className="ecm-ov-health-list">
              <button
                type="button"
                className={`ecm-ov-health-row${hoveredSegment === "valid" ? " is-hot" : ""}`}
                onMouseEnter={() => setHoveredSegment("valid")}
                onMouseLeave={() => setHoveredSegment(null)}
                onClick={() => onNavigateView("certificates")}
              >
                <span className="ecm-ov-health-left">
                  <span className="ecm-ov-swatch valid" />
                  Valid
                </span>
                <span className="ecm-ov-health-right">
                  {stats.validForBar} <span className="ecm-ov-pct">({stats.validPct}%)</span>
                </span>
              </button>

              <button
                type="button"
                className={`ecm-ov-health-row${hoveredSegment === "expired" ? " is-hot" : ""}`}
                onMouseEnter={() => setHoveredSegment("expired")}
                onMouseLeave={() => setHoveredSegment(null)}
                onClick={() => scrollToQueueWithTab("invalid")}
              >
                <span className="ecm-ov-health-left">
                  <span className="ecm-ov-swatch expired" />
                  Expired
                </span>
                <span className="ecm-ov-health-right">
                  {stats.expired} <span className="ecm-ov-pct">({stats.expiredPct}%)</span>
                </span>
              </button>

              <button
                type="button"
                className={`ecm-ov-health-row${hoveredSegment === "pending" ? " is-hot" : ""}`}
                onMouseEnter={() => setHoveredSegment("pending")}
                onMouseLeave={() => setHoveredSegment(null)}
                onClick={() => scrollToQueueWithTab("pending")}
              >
                <span className="ecm-ov-health-left">
                  <span className="ecm-ov-swatch pending" />
                  Pending
                </span>
                <span className="ecm-ov-health-right">
                  {stats.pending} <span className="ecm-ov-pct">({stats.pendingPct}%)</span>
                </span>
              </button>

              <button
                type="button"
                className={`ecm-ov-health-row${hoveredSegment === "missingInvalid" ? " is-hot" : ""}`}
                onMouseEnter={() => setHoveredSegment("missingInvalid")}
                onMouseLeave={() => setHoveredSegment(null)}
                onClick={() => scrollToQueueWithTab("missing")}
              >
                <span className="ecm-ov-health-left">
                  <span className="ecm-ov-swatch missing-invalid" />
                  Missing / Invalid
                </span>
                <span className="ecm-ov-health-right">
                  {stats.missingOrInvalid} <span className="ecm-ov-pct">({stats.missingInvalidPct}%)</span>
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Card 2: State Nexus Map */}
        <section className="ecm-ov-card ecm-ov-nexus-card">
          <div className="ecm-ov-card-top">
            <h2 className="ecm-ov-card-title">
              State Nexus <span className="ecm-ov-title-paren">(All U.S. States)</span>
            </h2>
            <button
              type="button"
              className="ecm-ov-link-btn"
              onClick={() => onNavigateView("compliance")}
            >
              View by jurisdiction <ArrowRight size={13} />
            </button>
          </div>

          <div className="ecm-ov-map-wrap">
            <svg
              viewBox="0 0 975 610"
              width="100%"
              className="ecm-ov-us-map"
              role="img"
              aria-label="United States State Nexus Exposure Map"
            >
              {US_STATE_SHAPES.map((st) => {
                const info = stateExposureMap[st.code];
                const colorKey: ExposureTier | "base_low" =
                  info?.tier === "high"
                    ? "high"
                    : info?.tier === "medium"
                      ? "medium"
                      : info?.hasCustomers
                        ? "low"
                        : "base_low";
                const isHov = hoveredState === st.code;
                const isSelected = queueStateFilter === st.code;
                const fill =
                  isHov || isSelected ? EXPOSURE_MAP_HOVER[colorKey] : EXPOSURE_MAP_FILL[colorKey];

                return (
                  <path
                    key={st.code}
                    d={st.d}
                    fill={fill}
                    stroke="#d5dacb"
                    strokeWidth={isSelected ? 2.2 : isHov ? 1.8 : 1.0}
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                    style={{ cursor: "pointer", transition: "fill 0.14s ease" }}
                    onMouseEnter={() => setHoveredState(st.code)}
                    onMouseLeave={() => setHoveredState(null)}
                    onClick={() => {
                      setQueueStateFilter((prev) => (prev === st.code ? "ALL" : st.code));
                      setQueuePage(1);
                    }}
                  />
                );
              })}

              {US_STATE_SHAPES.map((st) => {
                const info = stateExposureMap[st.code];
                if (!info?.hasCustomers) return null;
                const pinColor = EXPOSURE_MAP_FILL[info.tier];
                return (
                  <g
                    key={`pin-${st.code}`}
                    transform={`translate(${st.lx}, ${st.ly + 4})`}
                    style={{ pointerEvents: "none" }}
                  >
                    <ellipse cx="0" cy="2" rx="7" ry="2.4" fill="rgba(17, 26, 22, 0.16)" />
                    <path
                      d="M0,0 C-5.5,-8.5 -10.5,-14 -10.5,-19.5 A10.5,10.5 0 1,1 10.5,-19.5 C10.5,-14 5.5,-8.5 0,0 Z"
                      fill={pinColor}
                      stroke="#fcfcf9"
                      strokeWidth="1.8"
                      strokeLinejoin="round"
                    />
                    <circle cx="0" cy="-19.5" r="3.4" fill="none" stroke="#fcfcf9" strokeWidth="1.6" />
                  </g>
                );
              })}
            </svg>

            {hoveredStateInfo && (
              <div className="ecm-ov-map-tooltip">
                <strong>
                  {hoveredStateInfo.name} ({hoveredStateInfo.code})
                </strong>
                <span>
                  {" "}
                  ·{" "}
                  {EXPOSURE_TIER_LABEL[hoveredStateInfo.tier]}
                </span>
                {hoveredStateInfo.total > 0 && (
                  <div className="ecm-ov-map-tooltip-sub">
                    {hoveredStateInfo.total} customer{hoveredStateInfo.total === 1 ? "" : "s"} ·{" "}
                    {hoveredStateInfo.atRisk} issue{hoveredStateInfo.atRisk === 1 ? "" : "s"} ·{" "}
                    {hoveredStateInfo.expiring} expiring
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="ecm-ov-map-legend">
            {(["high", "medium", "low", "clear"] as const).map((tier) => (
              <span key={tier}>
                <i style={{ background: EXPOSURE_MAP_FILL[tier] }} />
                {EXPOSURE_TIER_LABEL[tier]}
              </span>
            ))}
          </div>
        </section>

        {/* Card 3: Quick Actions (2x2 Centered Tile Grid) */}
        <section className="ecm-ov-card ecm-ov-qa-card">
          <div className="ecm-ov-card-top">
            <h2 className="ecm-ov-card-title ecm-ov-title-with-icon">
              <Zap size={16} /> Quick Actions
            </h2>
          </div>

          <div className="ecm-ov-qa-grid">
            <button
              type="button"
              className="ecm-ov-qa-tile"
              data-try-target="try-add-customer"
              onClick={onOpenAddCustomer}
              disabled={!perms.canManageCustomers}
            >
              <span className="ecm-ov-qa-tile-icon">
                <UserPlus size={20} />
              </span>
              <span className="ecm-ov-qa-tile-label">Add Customer</span>
            </button>

            <button
              ref={importBtnRef}
              type="button"
              className="ecm-ov-qa-tile"
              aria-haspopup="dialog"
              aria-expanded={showImportPicker}
              onClick={(e) => onToggleImportPopover(e.currentTarget)}
              disabled={!perms.canManageCustomers}
            >
              {!canBulkImport && (
                <span className="ecm-ov-qa-lock-badge">
                  <Lock size={9} /> Growth
                </span>
              )}
              <span className="ecm-ov-qa-tile-icon">
                <Upload size={20} />
              </span>
              <span className="ecm-ov-qa-tile-label">Bulk Import</span>
            </button>

            <button
              ref={exportBtnRef}
              type="button"
              className="ecm-ov-qa-tile"
              aria-haspopup="dialog"
              aria-expanded={showExportPicker}
              onClick={(e) => onToggleExportPopover(e.currentTarget)}
              disabled={!perms.canExportAudit}
            >
              <span className="ecm-ov-qa-tile-icon">
                <Download size={20} />
              </span>
              <span className="ecm-ov-qa-tile-label">Export Data</span>
            </button>

            <button
              type="button"
              className="ecm-ov-qa-tile"
              onClick={onOpenRemindersModal}
            >
              <span className="ecm-ov-qa-tile-icon">
                <Bell size={20} />
              </span>
              <span className="ecm-ov-qa-tile-label">Set Up Alerts</span>
            </button>
          </div>
        </section>
      </div>

      {/* Bottom 3-Column Row: Certificate Activity Trend | State Exposure | Priority Actions */}
      <div className="ecm-ov-bot-row">
        {/* Card 1: Certificate Activity Trend */}
        <section className="ecm-ov-card ecm-ov-trend-card">
          <div className="ecm-ov-card-top">
            <h2 className="ecm-ov-card-title">Certificate Activity Trend</h2>
            <span className="ecm-ov-muted-sm">{timeRangeLabel}</span>
          </div>

          <div className="ecm-ov-chart-box" onMouseLeave={() => setHoveredChartIdx(null)}>
            <svg viewBox={`0 0 ${chartW} ${chartH}`} width="100%" className="ecm-ov-chart-svg">
              {yTicks.map((tick) => {
                const y = yAt(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#eceee6"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 7}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="9.5"
                      fill="#5a665b"
                      fontWeight="600"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              <path d={pendingLine} fill="none" stroke="#8c9891" strokeWidth="2" />
              <path d={validLine} fill="none" stroke="#2d7a4a" strokeWidth="2.2" />
              <path d={expiredLine} fill="none" stroke="#e06c4b" strokeWidth="2" />

              {hoveredChartIdx !== null && (
                <line
                  x1={xAt(hoveredChartIdx)}
                  y1={padT}
                  x2={xAt(hoveredChartIdx)}
                  y2={padT + plotH}
                  stroke="#9ba89a"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
              )}

              {trendSeries.map((pt, idx) => {
                const cx = xAt(idx);
                const isHov = hoveredChartIdx === idx;
                return (
                  <g key={pt.fullLabel}>
                    <circle
                      cx={cx}
                      cy={yAt(pt.pending)}
                      r={isHov ? 4 : 3}
                      fill="#fcfcf9"
                      stroke="#8c9891"
                      strokeWidth="1.9"
                    />
                    <circle
                      cx={cx}
                      cy={yAt(pt.valid)}
                      r={isHov ? 4 : 3.2}
                      fill="#fcfcf9"
                      stroke="#2d7a4a"
                      strokeWidth="2"
                    />
                    <circle
                      cx={cx}
                      cy={yAt(pt.expired)}
                      r={isHov ? 4 : 3}
                      fill="#fcfcf9"
                      stroke="#e06c4b"
                      strokeWidth="1.9"
                    />
                    <text
                      x={cx}
                      y={chartH - 5}
                      textAnchor="middle"
                      fontSize="9"
                      fill={isHov ? "#111a16" : "#6c796c"}
                      fontWeight={isHov ? "700" : "550"}
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}

              {/* One overlay resolves the hover from the pointer position, so
                  every month is reachable even when buckets overlap. */}
              <rect
                x={padL}
                y={padT}
                width={plotW}
                height={plotH + padB}
                fill="transparent"
                style={{ cursor: "crosshair" }}
                onMouseMove={(e) => {
                  const svg = e.currentTarget.ownerSVGElement;
                  if (!svg) return;
                  const box = svg.getBoundingClientRect();
                  if (box.width === 0) return;
                  const svgX = ((e.clientX - box.left) / box.width) * chartW;
                  setHoveredChartIdx(nearestBucketIndex(svgX, trendSeries.length, padL, plotW));
                }}
                onMouseLeave={() => setHoveredChartIdx(null)}
              />
            </svg>

            {activeChartPt && hoveredChartIdx !== null && (
              <div
                className={`ecm-ov-chart-tooltip ${
                  hoveredChartIdx > (trendSeries.length - 1) / 2 ? "is-left" : "is-right"
                }`}
                style={{
                  left: `${(xAt(hoveredChartIdx) / chartW) * 100}%`,
                  top: `${(yAt(
                    Math.max(activeChartPt.valid, activeChartPt.expired, activeChartPt.pending)
                  ) / chartH) * 100}%`,
                }}
              >
                <div className="ecm-ov-chart-tt-title">{activeChartPt.fullLabel}</div>
                <div className="ecm-ov-chart-tt-row">
                  <span style={{ color: "#6ee7b7" }}>● Valid:</span> <strong>{activeChartPt.valid}</strong>
                </div>
                <div className="ecm-ov-chart-tt-row">
                  <span style={{ color: "#fda4af" }}>● Expired:</span> <strong>{activeChartPt.expired}</strong>
                </div>
                <div className="ecm-ov-chart-tt-row">
                  <span style={{ color: "#cbd5e1" }}>● Pending:</span> <strong>{activeChartPt.pending}</strong>
                </div>
              </div>
            )}

            <div className="ecm-ov-chart-legend">
              <span>
                <i className="ecm-ov-leg-line valid" /> Valid
              </span>
              <span>
                <i className="ecm-ov-leg-line expired" /> Expired
              </span>
              <span>
                <i className="ecm-ov-leg-line pending" /> Pending
              </span>
            </div>
          </div>
        </section>

        {/* Card 2: State Exposure */}
        <section className="ecm-ov-card ecm-ov-exposure-card">
          <div className="ecm-ov-card-top">
            <h2 className="ecm-ov-card-title">State Exposure</h2>
            <button
              type="button"
              className="ecm-ov-link-btn"
              onClick={() => onNavigateView("compliance")}
            >
              View all states <ArrowRight size={13} />
            </button>
          </div>

          <table className="ecm-ov-state-table">
            <thead>
              <tr>
                <th>State</th>
                <th>Exposure</th>
              </tr>
            </thead>
            <tbody>
              {topExposureStates.length === 0 ? (
                <tr>
                  <td colSpan={2} className="ecm-ov-empty-cell">
                    No states tracked yet
                  </td>
                </tr>
              ) : (
                topExposureStates.map((st) => (
                  <tr
                    key={st.code}
                    className={queueStateFilter === st.code ? "is-selected" : ""}
                    onClick={() => {
                      setQueueStateFilter((prev) => (prev === st.code ? "ALL" : st.code));
                      setQueuePage(1);
                    }}
                  >
                    <td className="ecm-ov-state-code">{st.code}</td>
                    <td>
                      <span className={`ecm-ov-exp-pill ${st.tier}`}>
                        {st.tier === "high"
                          ? "High"
                          : st.tier === "medium"
                            ? "Medium"
                            : st.tier === "low"
                              ? "Low"
                              : "None"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>

        {/* Card 3: Priority Actions */}
        <section className="ecm-ov-card ecm-ov-priority-card">
          <div className="ecm-ov-card-top">
            <h2 className="ecm-ov-card-title ecm-ov-title-with-icon">
              <Flag size={15} /> Priority Actions
            </h2>
            <span className="ecm-ov-muted-sm">
              {priorityItems.length} {priorityItems.length === 1 ? "item" : "items"}
            </span>
          </div>

          {priorityItems.length === 0 ? (
            <div className="ecm-ov-priority-empty">
              <CheckCircle2 size={18} color="#2d7a4a" />
              <span>Nothing urgent right now — every tracked certificate is in good shape.</span>
            </div>
          ) : (
            <div className="ecm-ov-priority-list">
              {priorityItems.map((item) => (
                <div key={item.customer.id} className="ecm-ov-priority-row">
                  <span className={`ecm-ov-exp-pill ${item.severity}`}>
                    {item.severity === "high" ? "High" : "Medium"}
                  </span>
                  <div
                    className="ecm-ov-priority-info"
                    onClick={() => onOpenCustomerDrawer(item.customer.id, "review")}
                  >
                    <div className="ecm-ov-priority-name">{item.customer.companyName}</div>
                    <div className="ecm-ov-priority-line">
                      <FileText size={11} />
                      <span>{item.issueText}</span>
                    </div>
                    <div className="ecm-ov-priority-line">
                      <Calendar size={11} />
                      <span>{item.dueText}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ecm-ov-priority-btn"
                    title={
                      item.actionType === "renew" && !perms.canSendEmails
                        ? "You do not have permission to send email requests. Opening the certificate instead."
                        : undefined
                    }
                    onClick={() => {
                      if (item.actionType === "renew" && perms.canSendEmails) {
                        onSendRequest(item.customer);
                      } else {
                        onOpenCustomerDrawer(item.customer.id, "review");
                      }
                    }}
                  >
                    {item.actionType === "renew" && !perms.canSendEmails
                      ? item.ctaLabel.replace(/^Request renewal$|^Send renewal$/, "Review renewal")
                      : item.ctaLabel}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Bottom Full-Width Card: Needs Attention Work Queue */}
      <section id="ecm-needs-attention-queue" className="ecm-ov-card ecm-ov-queue-card">
        <div className="ecm-ov-queue-header">
          <div className="ecm-ov-queue-title-wrap">
            <h2 className="ecm-ov-card-title ecm-ov-title-with-icon">
              <FileWarning size={17} /> Needs Attention
            </h2>
            <span className="ecm-ov-queue-sub">
              {queueCounts.all} {queueCounts.all === 1 ? "customer needs" : "customers need"} a
              review, fix, or renewal follow-up.
            </span>
          </div>

          <div className="ecm-ov-queue-controls">
            <div className="ecm-ov-queue-search">
              <Search size={13} className="ecm-ov-queue-search-icon" />
              <input
                type="text"
                aria-label="Search customers"
                placeholder="Search customers..."
                value={queueSearch}
                onChange={(e) => {
                  setQueueSearch(e.target.value);
                  setQueuePage(1);
                }}
              />
            </div>

            <select
              className="ecm-ov-queue-select"
              value={queueStateFilter}
              onChange={(e) => {
                setQueueStateFilter(e.target.value);
                setQueuePage(1);
              }}
              aria-label="Filter by state"
            >
              <option value="ALL">All States</option>
              {queueStates.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select
              className="ecm-ov-queue-select"
              value={queueFormFilter}
              onChange={(e) => {
                setQueueFormFilter(e.target.value);
                setQueuePage(1);
              }}
              aria-label="Filter by certificate type"
            >
              <option value="ALL">All Certificate Types</option>
              {queueForms.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            <select
              className="ecm-ov-queue-select"
              value={queueIssueFilter}
              onChange={(e) => {
                setQueueIssueFilter(e.target.value);
                setQueuePage(1);
              }}
              aria-label="Filter by issue"
            >
              <option value="ALL">All Issues</option>
              <option value="missing">Missing</option>
              <option value="expired">Expired</option>
              <option value="invalid">Invalid</option>
              <option value="pending_review">Pending Review</option>
              <option value="expiring_soon">Expiring</option>
            </select>
          </div>
        </div>

        {/* Queue Tabs + Preserved Bulk/Utility Controls */}
        <div className="ecm-ov-queue-tabs-row">
          <div className="ecm-ov-queue-tabs">
            <button
              type="button"
              className={`ecm-ov-qtab ${attentionTab === "all" ? "active" : ""}`}
              onClick={() => {
                setAttentionTab("all");
                setQueueIssueFilter("ALL");
                setQueuePage(1);
              }}
            >
              All ({queueCounts.all})
            </button>
            <button
              type="button"
              className={`ecm-ov-qtab ${attentionTab === "missing" ? "active" : ""}`}
              onClick={() => {
                setAttentionTab("missing");
                setQueueIssueFilter("ALL");
                setQueuePage(1);
              }}
            >
              Missing ({queueCounts.missing})
            </button>
            <button
              type="button"
              className={`ecm-ov-qtab ${attentionTab === "invalid" ? "active" : ""}`}
              onClick={() => {
                setAttentionTab("invalid");
                setQueueIssueFilter("ALL");
                setQueuePage(1);
              }}
            >
              Invalid ({queueCounts.invalid})
            </button>
            <button
              type="button"
              className={`ecm-ov-qtab ${attentionTab === "expiring" ? "active" : ""}`}
              onClick={() => {
                setAttentionTab("expiring");
                setQueueIssueFilter("ALL");
                setQueuePage(1);
              }}
            >
              Expiring ({queueCounts.expiring})
            </button>
            <button
              type="button"
              className={`ecm-ov-qtab ${attentionTab === "pending" ? "active" : ""}`}
              onClick={() => {
                setAttentionTab("pending");
                setQueueIssueFilter("ALL");
                setQueuePage(1);
              }}
            >
              Pending ({queueCounts.pending})
            </button>
          </div>

          <div className="ecm-ov-queue-utility">
            {selectedIds.length > 0 && perms.canManageCustomers && (
              <>
                {hiddenSelectionCount > 0 && (
                  <button
                    type="button"
                    className="ecm2-btn-outline ecm-ov-hidden-sel"
                    onClick={clearHiddenSelection}
                    title={`${hiddenSelectionCount} selected record(s) are hidden by the current filters`}
                  >
                    <AlertTriangle size={12} />
                    {hiddenSelectionCount} hidden — clear
                  </button>
                )}
                <button
                  type="button"
                  className="ecm2-btn-outline"
                  disabled={visibleSelectedIds.length === 0}
                  title={
                    visibleSelectedIds.length === 0
                      ? "None of the selected records are visible under the current filters"
                      : undefined
                  }
                  onClick={() => {
                    // Narrow the parent selection to what the operator can see
                    // before opening a destructive/bulk surface.
                    if (hiddenSelectionCount > 0) {
                      onToggleSelectMany(selectedIds, false);
                      onToggleSelectMany(visibleSelectedIds, true);
                    }
                    onOpenBulkEdit();
                  }}
                >
                  <Pencil size={12} /> Bulk Edit ({visibleSelectedIds.length})
                </button>
                {perms.canDeleteCustomers && (
                  <button
                    type="button"
                    className="ecm2-btn-outline"
                    style={{ color: "#b91c1c" }}
                    disabled={visibleSelectedIds.length === 0}
                    title={
                      visibleSelectedIds.length === 0
                        ? "None of the selected records are visible under the current filters"
                        : undefined
                    }
                    onClick={() => {
                      if (hiddenSelectionCount > 0) {
                        // Never let Delete touch rows the operator cannot see.
                        onToggleSelectMany(selectedIds, false);
                        onToggleSelectMany(visibleSelectedIds, true);
                        window.setTimeout(onBulkDelete, 0);
                        return;
                      }
                      onBulkDelete();
                    }}
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                )}
              </>
            )}
            <button type="button" className="ecm2-btn-outline" onClick={onOpenNexusModal}>
              <MapPin size={12} /> Nexus
              {ws.nexusStates && ws.nexusStates.length > 0 ? ` (${ws.nexusStates.length})` : ""}
            </button>
            <button
              type="button"
              className="ecm2-btn-outline"
              disabled={isRefreshing}
              onClick={() => {
                if (isRefreshing) return; // guard against a double cloud pull
                setIsRefreshing(true);
                onRefresh();
                // The parent's refresh is a fire-and-forget async void; give the
                // round-trip a beat before re-arming the button.
                window.setTimeout(() => setIsRefreshing(false), 1200);
              }}
            >
              <RefreshCw size={12} className={isRefreshing ? "ecm-ov-spin" : undefined} />
              {isRefreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
        </div>

        {/* Queue Table */}
        <div className="ecm-ov-table-wrap">
          {filteredQueue.length === 0 ? (
            <div className="ecm-ov-empty-queue">
              <div className="ecm-ov-empty-queue-title">
                {attentionRecords.length === 0
                  ? "Nothing needs your attention right now"
                  : "No customers match these filters"}
              </div>
              <p>
                {attentionRecords.length === 0
                  ? stats.totalCustomers === 0
                    ? "Add your first customer to start collecting and tracking exemption certificates."
                    : `All ${stats.totalCustomers} tracked customer${
                        stats.totalCustomers === 1 ? "" : "s"
                      } have a valid certificate on file.`
                  : "Clear a filter or switch tabs to see the rest of your list."}
              </p>
              {(queueStateFilter !== "ALL" ||
                queueFormFilter !== "ALL" ||
                queueIssueFilter !== "ALL" ||
                queueSearch.trim() !== "") && (
                <button
                  type="button"
                  className="ecm2-btn-outline"
                  onClick={() => {
                    setQueueStateFilter("ALL");
                    setQueueFormFilter("ALL");
                    setQueueIssueFilter("ALL");
                    setQueueSearch("");
                    setAttentionTab("all");
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <table className="ecm-ov-table">
              <thead>
                <tr>
                  <th style={{ width: "36px" }}>
                    <input
                      type="checkbox"
                      checked={allQueueSelected}
                      onChange={() =>
                        onToggleSelectMany(
                          displayedQueue.map((r) => r.customer.id),
                          !allQueueSelected
                        )
                      }
                      aria-label="Select all visible rows"
                    />
                  </th>
                  <th>Customer</th>
                  <th>State</th>
                  <th>Certificate / Form</th>
                  <th>Issue</th>
                  <th>Expiration Date</th>
                  <th>Last Activity</th>
                  <th>Next Action</th>
                  <th style={{ width: "38px" }} />
                </tr>
              </thead>
              <tbody>
                {displayedQueue.map(({ customer, live }) => {
                  const formDisplay = formatCertificateLabel(customer, EXEMPTION_TYPE_SHORT);

                  const issueMeta =
                    live === "missing"
                      ? { label: "Missing", tone: "red", cta: "Request certificate", kind: "email" as const }
                      : live === "expired"
                        ? { label: "Expired", tone: "red", cta: "Review", kind: "review" as const }
                        : live === "needs_fix"
                          ? { label: "Invalid", tone: "red", cta: "Validate form", kind: "review" as const }
                          : live === "expiring_soon"
                            ? { label: "Expiring", tone: "amber", cta: "Send renewal", kind: "email" as const }
                            : { label: "Pending", tone: "blue", cta: "Review", kind: "review" as const };
                  // An email action the operator has no permission for must say
                  // so, rather than quietly turning into a read-only "Review".
                  const emailBlocked = issueMeta.kind === "email" && !perms.canSendEmails;
                  const nextActionLabel = emailBlocked ? "Review" : issueMeta.cta;
                  const nextActionTitle = emailBlocked
                    ? "You do not have permission to send email requests. Opening the certificate instead."
                    : undefined;

                  const expText = customer.certificate
                    ? formatCertificateValidity(
                        customer.certificate.expirationDate,
                        customer.stateCode,
                        customer.exemptionType
                      ).primary
                    : "—";

                  return (
                    <tr
                      key={customer.id}
                      className={`ecm-ov-row ${inspectCustomerId === customer.id ? "is-inspected" : ""}`}
                      onClick={() => onOpenCustomerDrawer(customer.id, "details")}
                    >
                      <td onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(customer.id)}
                          onChange={() => onToggleSelectOne(customer.id)}
                          aria-label={`Select ${customer.companyName}`}
                        />
                      </td>
                      <td className="ecm-ov-cust-cell">{customer.companyName}</td>
                      <td className="ecm-ov-state-cell">
                        {customer.stateCode}
                        {customer.additionalStates && customer.additionalStates.length > 0 && (
                          <span className="ecm-ov-multi-st">+{customer.additionalStates.length}</span>
                        )}
                      </td>
                      <td className="ecm-ov-form-cell">{formDisplay}</td>
                      <td>
                        <span className={`ecm-ov-issue-pill ${issueMeta.tone}`}>
                          {issueMeta.label}
                        </span>
                      </td>
                      <td className="ecm-ov-date-cell">{expText}</td>
                      <td className="ecm-ov-date-cell">
                        {fmtDateShort(getLastActivityIso(customer))}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="ecm-ov-next-btn"
                          title={nextActionTitle}
                          onClick={() => {
                            if (issueMeta.kind === "email" && perms.canSendEmails) {
                              onSendRequest(customer);
                            } else {
                              onOpenCustomerDrawer(customer.id, "review");
                            }
                          }}
                        >
                          {nextActionLabel}
                        </button>
                      </td>
                      <td onClick={(e) => e.stopPropagation()} style={{ position: "relative" }}>
                        <button
                          type="button"
                          className="ecm-ov-more-btn"
                          onClick={() =>
                            setOpenRowMenuId(openRowMenuId === customer.id ? null : customer.id)
                          }
                          aria-label="More actions"
                        >
                          <MoreHorizontal size={15} />
                        </button>

                        {openRowMenuId === customer.id && (
                          <div
                            className="ecm2-org-menu"
                            style={{ top: "34px", right: "8px", width: "175px" }}
                            onMouseLeave={() => setOpenRowMenuId(null)}
                          >
                            <button
                              type="button"
                              className="ecm2-org-menu-item"
                              onClick={() => {
                                onOpenCustomerDrawer(customer.id, "review");
                                setOpenRowMenuId(null);
                              }}
                            >
                              <Search size={12} /> Inspect &amp; Review
                            </button>
                            {perms.canSendEmails && (
                              <button
                                type="button"
                                className="ecm2-org-menu-item"
                                onClick={() => {
                                  onSendRequest(customer);
                                  setOpenRowMenuId(null);
                                }}
                              >
                                <Mail size={12} /> Send Email Request
                              </button>
                            )}
                            <button
                              type="button"
                              className="ecm2-org-menu-item"
                              onClick={() => {
                                onOpenPortalAndCopy(customer);
                                setOpenRowMenuId(null);
                              }}
                            >
                              <ExternalLink size={12} /> Open Buyer Portal
                            </button>
                            <button
                              type="button"
                              className="ecm2-org-menu-item"
                              onClick={() => {
                                onCopyPortalLink(customer);
                                setOpenRowMenuId(null);
                              }}
                            >
                              <Copy size={12} /> Copy Portal Link
                            </button>
                            {perms.canManageCustomers && (
                              <button
                                type="button"
                                className="ecm2-org-menu-item"
                                onClick={() => {
                                  onEditCustomer(customer);
                                  setOpenRowMenuId(null);
                                }}
                              >
                                <Pencil size={12} /> Edit Customer
                              </button>
                            )}
                            {perms.canDeleteCustomers && (
                              <button
                                type="button"
                                className="ecm2-org-menu-item"
                                style={{ color: "#b91c1c" }}
                                onClick={() => {
                                  onDeleteCustomer(customer);
                                  setOpenRowMenuId(null);
                                }}
                              >
                                <Trash2 size={12} /> Delete Account
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer Bar */}
        {filteredQueue.length > 0 && (
          <div className="ecm-ov-queue-footer">
            <span>
              Showing {(safeQueuePage - 1) * QUEUE_PAGE_SIZE + 1}–
              {Math.min(safeQueuePage * QUEUE_PAGE_SIZE, filteredQueue.length)} of{" "}
              {filteredQueue.length} customer{filteredQueue.length === 1 ? "" : "s"} · Click any row
              to open details
            </span>
            <div className="ecm-ov-queue-footer-right">
              <button
                type="button"
                className="ecm-ov-link-btn"
                onClick={() => onNavigateView("customers")}
              >
                View all customers <ArrowRight size={13} />
              </button>
              {totalQueuePages > 1 && (
                <div className="ecm2-cust-page-btns">
                  <button
                    type="button"
                    aria-label="Previous page"
                    disabled={safeQueuePage <= 1}
                    onClick={() => setQueuePage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="ecm-ov-page-pill" aria-live="polite">
                    Page {safeQueuePage} of {totalQueuePages}
                  </span>
                  <button
                    type="button"
                    aria-label="Next page"
                    disabled={safeQueuePage >= totalQueuePages}
                    onClick={() => setQueuePage((p) => Math.min(totalQueuePages, p + 1))}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
