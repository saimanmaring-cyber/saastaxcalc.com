"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Filter,
  Globe,
  Layers,
  ListFilter,
  Lock,
  Mail,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  User,
  Users,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import {
  buildAuditExportRows,
  buildCleanCsv,
  buildXlsxBlob,
  formatAuditActor,
  formatAuditDetails,
  formatFriendlyDateTime,
  triggerBrowserDownload,
} from "@/lib/ecm/ecmExport";
import { EcmAuditEvent, EcmCustomer, EcmWorkspaceState, isLocalAuditEvent } from "@/lib/ecm/ecmTypes";
import { fetchAllWorkspaceAuditEvents, mergeAuditEvents } from "@/lib/ecm/ecmWorkflow";
import { formatAuditAction } from "@/components/ecm/EcmDashboardSubpages";

type AuditCategory = "reviews" | "emails" | "customers" | "settings";
type CategoryFilter = "ALL" | AuditCategory | "customers_settings";
type AuditOutcome = "success" | "warning" | "failed";
type DateRangeKey = "all" | "today" | "7d" | "30d";
type ActivityGranularity = "daily" | "weekly" | "monthly";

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

interface EnrichedAuditEvent {
  event: EcmAuditEvent;
  label: string;
  category: AuditCategory;
  outcome: AuditOutcome;
  actor: string;
  details: string;
  customer: EcmCustomer | null;
  timestampMs: number;
  displayDate: string;
  payloadJson: string;
  payloadSizeKb: string;
  payloadFileName: string;
}

function resolveEventOutcome(ev: EcmAuditEvent): AuditOutcome {
  if (ev.outcome === "success" || ev.outcome === "warning" || ev.outcome === "failed") {
    return ev.outcome;
  }
  const act = (ev.action || "").toUpperCase();
  const det = (ev.details || "").toUpperCase();
  if (
    act.includes("FAIL") ||
    act.includes("BOUNC") ||
    act.includes("ERROR") ||
    det.includes("FAILED")
  ) {
    return "failed";
  }
  if (
    act.includes("FIX") ||
    act.includes("DELETE") ||
    act.includes("WARN") ||
    act.includes("REJECT") ||
    act.includes("CANCEL") ||
    act.includes("REVOK") ||
    det.includes("PAUSED") ||
    det.includes("WARNING") ||
    det.includes("FLAGGED") ||
    det.includes("BLOCKER") ||
    det.includes("BLANK/UNFILLED")
  ) {
    return "warning";
  }
  return "success";
}

function getCategoryMeta(cat: AuditCategory): {
  label: string;
  shortLabel: string;
  color: string;
  className: string;
} {
  switch (cat) {
    case "emails":
      return { label: "Email", shortLabel: "Emails", color: "#4e7a5b", className: "cat-email" };
    case "reviews":
      return { label: "Review", shortLabel: "Reviews", color: "#2c5e3f", className: "cat-review" };
    case "customers":
      return {
        label: "Customer",
        shortLabel: "Customers",
        color: "#6b786c",
        className: "cat-customer",
      };
    default:
      return {
        label: "Settings",
        shortLabel: "Settings",
        color: "#b4690e",
        className: "cat-settings",
      };
  }
}

function getEventDescription(label: string, cat: AuditCategory): string {
  if (cat === "emails") return "Compliance email or renewal reminder dispatched.";
  if (cat === "reviews") return "Exemption certificate review or upload recorded.";
  if (cat === "customers") return "Customer account or contact record updated.";
  return "Workspace configuration or compliance setting updated.";
}

function buildPageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 6) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: (number | "...")[] = [1];
  if (current <= 3) {
    pages.push(2, 3, 4, "...", total);
  } else if (current >= total - 2) {
    pages.push("...", total - 3, total - 2, total - 1, total);
  } else {
    pages.push("...", current - 1, current, current + 1, "...", total);
  }
  return pages;
}

function enrichAuditEvents(
  events: EcmAuditEvent[],
  customers: EcmCustomer[],
  fmtShortTime: (iso: string) => string
): EnrichedAuditEvent[] {
  const customerById = new Map<string, EcmCustomer>();
  for (const c of customers) customerById.set(c.id, c);

  return events.map((ev) => {
    const meta = formatAuditAction(ev.action);
    const outcome = resolveEventOutcome(ev);
    const actor = formatAuditActor(ev.actor);
    const details = formatAuditDetails(ev.action, ev.details);
    const ts = Date.parse(ev.createdAt);
    const timestampMs = Number.isFinite(ts) ? ts : 0;

    let matchedCustomer: EcmCustomer | null = ev.customerId
      ? customerById.get(ev.customerId) || null
      : null;
    if (!matchedCustomer && ev.details) {
      const detLower = ev.details.toLowerCase();
      for (const c of customers) {
        const nameLower = (c.companyName || "").trim().toLowerCase();
        const emailLower = (c.contactEmail || "").trim().toLowerCase();
        const escapedName = nameLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const nameBoundaryMatch =
          nameLower.length >= 3 &&
          new RegExp(`(?:^|[^a-z0-9])${escapedName}(?:$|[^a-z0-9])`, "i").test(detLower);
        if (nameBoundaryMatch || (emailLower && detLower.includes(emailLower))) {
          matchedCustomer = c;
          break;
        }
      }
    }

    const payloadObj: Record<string, unknown> = {
      eventId: ev.id,
      timestamp: ev.createdAt,
      action: ev.action,
      label: meta.label,
      category: meta.category,
      outcome,
      performedBy: actor,
      source: ev.source || (isLocalAuditEvent(ev) ? "local" : "server"),
      customer: matchedCustomer
        ? {
            id: matchedCustomer.id,
            companyName: matchedCustomer.companyName,
            stateCode: matchedCustomer.stateCode,
            contactEmail: matchedCustomer.contactEmail,
          }
        : null,
      summary: details,
      ...(ev.metadata && Object.keys(ev.metadata).length > 0 ? { metadata: ev.metadata } : {}),
      ...(ev.ipAddress ? { ipAddress: ev.ipAddress } : {}),
      ...(ev.userAgent ? { userAgent: ev.userAgent } : {}),
      ...(ev.eventHash ? { eventHash: ev.eventHash } : {}),
    };
    const payloadJson = JSON.stringify(payloadObj, null, 2);
    const kb = Math.max(0.2, new Blob([payloadJson]).size / 1024).toFixed(1);
    const payloadFileName =
      meta.category === "emails"
        ? "email-payload.json"
        : meta.category === "reviews"
          ? "certificate-review.json"
          : meta.category === "customers"
            ? "customer-event.json"
            : "settings-change.json";

    return {
      event: ev,
      label: meta.label,
      category: meta.category,
      outcome,
      actor,
      details,
      customer: matchedCustomer,
      timestampMs,
      displayDate: formatFriendlyDateTime(ev.createdAt) || fmtShortTime(ev.createdAt),
      payloadJson,
      payloadSizeKb: `${kb} KB`,
      payloadFileName,
    };
  });
}

function scopeEventsByDateRange(
  events: EnrichedAuditEvent[],
  dateRange: DateRangeKey
): EnrichedAuditEvent[] {
  if (dateRange === "all") return events;
  const nowMs = Date.now();
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();
  return events.filter((item) => {
    if (!item.timestampMs) return true;
    if (dateRange === "today") return item.timestampMs >= todayMs;
    if (dateRange === "7d") return nowMs - item.timestampMs <= 7 * 86400000;
    if (dateRange === "30d") return nowMs - item.timestampMs <= 30 * 86400000;
    return true;
  });
}

function filterAndSortAuditEvents(
  dateScoped: EnrichedAuditEvent[],
  opts: {
    categoryFilter: CategoryFilter;
    outcomeFilter: "ALL" | AuditOutcome;
    actorFilter: string;
    customerFilter: string;
    selectedBucketKey: string | null;
    selectedBucketRange: { startMs: number; endMs: number } | null;
    granularity: ActivityGranularity;
    searchQuery: string;
    sortDesc: boolean;
  }
): EnrichedAuditEvent[] {
  const q = opts.searchQuery.trim().toLowerCase();
  const list = dateScoped.filter((item) => {
    if (opts.categoryFilter === "customers_settings") {
      if (item.category !== "customers" && item.category !== "settings") return false;
    } else if (opts.categoryFilter !== "ALL" && item.category !== opts.categoryFilter) {
      return false;
    }
    if (opts.outcomeFilter !== "ALL" && item.outcome !== opts.outcomeFilter) return false;
    if (opts.actorFilter !== "ALL" && item.actor !== opts.actorFilter) return false;
    if (opts.customerFilter !== "ALL") {
      if (!item.customer || item.customer.id !== opts.customerFilter) return false;
    }
    if (opts.selectedBucketKey && item.timestampMs) {
      const d = new Date(item.timestampMs);
      if (opts.granularity === "daily") {
        const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
          d.getDate()
        ).padStart(2, "0")}`;
        if (ymd !== opts.selectedBucketKey) return false;
      } else if (opts.granularity === "monthly") {
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        if (ym !== opts.selectedBucketKey) return false;
      } else if (opts.granularity === "weekly" && opts.selectedBucketRange) {
        if (
          item.timestampMs < opts.selectedBucketRange.startMs ||
          item.timestampMs > opts.selectedBucketRange.endMs
        ) {
          return false;
        }
      }
    }
    if (q) {
      const hay = `${item.actor} ${item.label} ${item.details} ${
        item.customer?.companyName || ""
      } ${item.customer?.stateCode || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return [...list].sort((a, b) =>
    opts.sortDesc ? b.timestampMs - a.timestampMs : a.timestampMs - b.timestampMs
  );
}

function CategoryEventIcon({ category, size = 15 }: { category: AuditCategory; size?: number }) {
  if (category === "emails") return <Mail size={size} />;
  if (category === "reviews") return <CheckCircle2 size={size} />;
  if (category === "customers") return <Users size={size} />;
  return <Settings size={size} />;
}

/* ============================================================================
   Interactive Event Activity Bar Chart (Daily / Weekly / Monthly)
   ============================================================================ */
function AuditActivityBarChart({
  events,
  granularity,
  onChangeGranularity,
  selectedBucketKey,
  onSelectBucket,
}: {
  events: EnrichedAuditEvent[];
  granularity: ActivityGranularity;
  onChangeGranularity: (g: ActivityGranularity) => void;
  selectedBucketKey: string | null;
  onSelectBucket: (key: string | null, range?: { startMs: number; endMs: number } | null) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const buckets = useMemo(() => {
    const now = new Date();
    const list: {
      key: string;
      label: string;
      fullLabel: string;
      total: number;
      emails: number;
      reviews: number;
      customers: number;
      settings: number;
      startMs: number;
      endMs: number;
    }[] = [];

    if (granularity === "daily") {
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      for (let i = 6; i >= 0; i--) {
        const start = new Date(today.getTime() - i * 86400000);
        const end = new Date(start.getTime() + 86400000 - 1);
        const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(
          start.getDate()
        ).padStart(2, "0")}`;
        const label = `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()}`;
        list.push({
          key,
          label,
          fullLabel: `${label}, ${start.getFullYear()}`,
          total: 0,
          emails: 0,
          reviews: 0,
          customers: 0,
          settings: 0,
          startMs: start.getTime(),
          endMs: end.getTime(),
        });
      }
    } else if (granularity === "weekly") {
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      for (let i = 5; i >= 0; i--) {
        const end = new Date(today.getTime() - i * 7 * 86400000 + 86400000 - 1);
        const start = new Date(end.getTime() - 7 * 86400000 + 1);
        const key = `wk_${i}`;
        const label = `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()}`;
        const fullLabel = `${SHORT_MONTHS[start.getMonth()]} ${start.getDate()} – ${
          SHORT_MONTHS[end.getMonth()]
        } ${end.getDate()}`;
        list.push({
          key,
          label,
          fullLabel,
          total: 0,
          emails: 0,
          reviews: 0,
          customers: 0,
          settings: 0,
          startMs: start.getTime(),
          endMs: end.getTime(),
        });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
        const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
        const label = SHORT_MONTHS[start.getMonth()];
        list.push({
          key,
          label,
          fullLabel: `${label} ${start.getFullYear()}`,
          total: 0,
          emails: 0,
          reviews: 0,
          customers: 0,
          settings: 0,
          startMs: start.getTime(),
          endMs: end.getTime(),
        });
      }
    }

    for (const item of events) {
      if (!item.timestampMs) continue;
      for (const b of list) {
        if (item.timestampMs >= b.startMs && item.timestampMs <= b.endMs) {
          b.total += 1;
          b[item.category] += 1;
          break;
        }
      }
    }

    return list;
  }, [events, granularity]);

  const W = 440;
  const H = 148;
  const padL = 30;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMax = Math.max(6, ...buckets.map((b) => b.total));
  const step =
    rawMax <= 6
      ? 2
      : rawMax <= 15
        ? 5
        : rawMax <= 30
          ? 10
          : rawMax <= 60
            ? 20
            : Math.ceil(rawMax / 3 / 10) * 10;
  const maxY = Math.ceil(rawMax / step) * step;
  const yTicks: number[] = [];
  for (let v = 0; v <= maxY; v += step) yTicks.push(v);

  const yAt = (val: number) => padT + plotH - (val / (maxY || 1)) * plotH;
  const slotW = plotW / Math.max(1, buckets.length);
  const barW = Math.min(40, Math.max(18, slotW * 0.56));

  const activeIdx =
    hoveredIdx !== null
      ? hoveredIdx
      : selectedBucketKey
        ? buckets.findIndex((b) => b.key === selectedBucketKey)
        : null;
  const activeBucket = activeIdx !== null && activeIdx >= 0 ? buckets[activeIdx] : null;
  const flipLeft = activeIdx !== null && activeIdx > buckets.length * 0.55;
  const activeXCenter =
    activeIdx !== null && activeIdx >= 0 ? padL + slotW * activeIdx + slotW / 2 : 0;
  const leftPct = (activeXCenter / W) * 100;

  return (
    <div className="ecm2-at-chart-card">
      <div className="ecm2-at-chart-head">
        <h3>Event Activity</h3>
        <div className="ecm2-at-gran-toggle" role="group" aria-label="Activity granularity">
          {(["daily", "weekly", "monthly"] as const).map((g) => (
            <button
              key={g}
              type="button"
              className={granularity === g ? "is-active" : ""}
              onClick={() => {
                onChangeGranularity(g);
                onSelectBucket(null);
              }}
            >
              {g === "daily" ? "Daily" : g === "weekly" ? "Weekly" : "Monthly"}
            </button>
          ))}
        </div>
      </div>

      <div className="ecm2-at-chart-canvas" onMouseLeave={() => setHoveredIdx(null)}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
        >
          {yTicks.map((v) => {
            const y = yAt(v);
            return (
              <g key={v}>
                <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#e4e6dc" strokeWidth="1" />
                <text
                  x={padL - 7}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="#556256"
                  fontWeight="600"
                >
                  {v}
                </text>
              </g>
            );
          })}

          {buckets.map((b, idx) => {
            const xCenter = padL + slotW * idx + slotW / 2;
            const x = xCenter - barW / 2;
            const barH = b.total > 0 ? Math.max(4, (b.total / (maxY || 1)) * plotH) : 2;
            const y = padT + plotH - barH;
            const isLast = idx === buckets.length - 1;
            const isSelected = selectedBucketKey === b.key;
            const isHovered = hoveredIdx === idx;
            const isDark = isSelected || isHovered || (selectedBucketKey === null && isLast);
            const fill =
              b.total === 0
                ? "#e4e6dc"
                : isDark
                  ? "#193b25"
                  : "#5a8a69";

            return (
              <g
                key={b.key}
                style={{ cursor: "pointer" }}
                tabIndex={0}
                role="button"
                aria-label={`${b.fullLabel}: ${b.total} events`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                onClick={() =>
                  onSelectBucket(selectedBucketKey === b.key ? null : b.key, {
                    startMs: b.startMs,
                    endMs: b.endMs,
                  })
                }
              >
                {/* Invisible full-height hover column */}
                <rect
                  x={padL + slotW * idx}
                  y={padT}
                  width={slotW}
                  height={plotH + 20}
                  fill="transparent"
                />
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={barH}
                  rx="4"
                  ry="4"
                  fill={fill}
                  style={{ transition: "fill 140ms ease, opacity 140ms ease" }}
                  opacity={
                    selectedBucketKey && !isSelected && !isHovered ? 0.45 : 1
                  }
                />
                <text
                  x={xCenter}
                  y={H - 6}
                  textAnchor="middle"
                  fontSize="9.5"
                  fill={isDark ? "#111a16" : "#556256"}
                  fontWeight={isDark ? "800" : "600"}
                >
                  {b.label}
                </text>
              </g>
            );
          })}
        </svg>

        {activeBucket && (
          <div
            role="tooltip"
            className="ecm2-at-chart-tooltip"
            style={{
              left: flipLeft
                ? undefined
                : `min(calc(${leftPct.toFixed(1)}% + 8px), calc(100% - 146px))`,
              right: flipLeft
                ? `min(calc(${(100 - leftPct).toFixed(1)}% + 8px), calc(100% - 146px))`
                : undefined,
            }}
          >
            <div className="ecm2-at-tt-head">
              <span>{activeBucket.fullLabel}</span>
              <strong>{activeBucket.total}</strong>
            </div>
            <div className="ecm2-at-tt-row">
              <span style={{ color: "#86efac" }}>● Emails</span>
              <strong>{activeBucket.emails}</strong>
            </div>
            <div className="ecm2-at-tt-row">
              <span style={{ color: "#86efac" }}>● Reviews</span>
              <strong>{activeBucket.reviews}</strong>
            </div>
            <div className="ecm2-at-tt-row">
              <span style={{ color: "#c4b5fd" }}>● Customers</span>
              <strong>{activeBucket.customers}</strong>
            </div>
            <div className="ecm2-at-tt-row">
              <span style={{ color: "#fcd34d" }}>● Settings</span>
              <strong>{activeBucket.settings}</strong>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   Main Redesigned Audit Trail View
   ============================================================================ */
export interface EcmAuditTrailViewProps {
  ws: EcmWorkspaceState;
  fmtShortTime: (iso: string) => string;
  onToast: (msg: string) => void;
  onOpenCustomerDrawer?: (customerId: string, tab?: "details" | "review" | "activity") => void;
  canExportAudit?: boolean;
}

export function EcmAuditTrailView({
  ws,
  fmtShortTime,
  onToast,
  onOpenCustomerDrawer,
  canExportAudit = true,
}: EcmAuditTrailViewProps) {
  const [dateRange, setDateRange] = useState<DateRangeKey>("all");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("ALL");
  const [outcomeFilter, setOutcomeFilter] = useState<"ALL" | AuditOutcome>("ALL");
  const [actorFilter, setActorFilter] = useState<string>("ALL");
  const [customerFilter, setCustomerFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearchStrip, setShowSearchStrip] = useState(false);
  const [sortDesc, setSortDesc] = useState(true);
  const [granularity, setGranularity] = useState<ActivityGranularity>("daily");
  const [selectedBucketKey, setSelectedBucketKey] = useState<string | null>(null);
  const [selectedBucketRange, setSelectedBucketRange] = useState<{ startMs: number; endMs: number } | null>(null);

  const [hoveredDonutCat, setHoveredDonutCat] = useState<AuditCategory | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-ecm-at-export]")) return;
      setExportMenuOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [exportMenuOpen]);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [inspectorDismissed, setInspectorDismissed] = useState(false);
  const [extraCloudEvents, setExtraCloudEvents] = useState<EcmAuditEvent[]>([]);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreCloud, setHasMoreCloud] = useState(true);

  useEffect(() => {
    setExtraCloudEvents([]);
    setHasMoreCloud(true);
  }, [ws.org.id]);

  const mergedAuditEvents = useMemo(() => {
    const seen = new Set<string>();
    const combined: EcmAuditEvent[] = [];
    for (const ev of [...(ws.auditEvents || []), ...extraCloudEvents]) {
      if (ev?.id && !seen.has(ev.id)) {
        seen.add(ev.id);
        combined.push(ev);
      }
    }
    return combined;
  }, [ws.auditEvents, extraCloudEvents]);

  const handleLoadOlderHistory = async () => {
    if (loadingOlder || !ws.org?.id || ws.org.authMode === "local") return;
    setLoadingOlder(true);
    try {
      const knownIds = new Set(mergedAuditEvents.map((e) => e.id).filter(Boolean));
      const sortedOldest = [...mergedAuditEvents]
        .filter((e) => e.createdAt && !isLocalAuditEvent(e))
        .sort((a, b) => {
          const diff = Date.parse(a.createdAt) - Date.parse(b.createdAt);
          return diff !== 0 ? diff : a.id.localeCompare(b.id);
        });
      let cursorBefore = sortedOldest[0]?.createdAt;
      let cursorBeforeId = sortedOldest[0]?.id;
      const collected: EcmAuditEvent[] = [];
      let outOfHistory = false;
      let serverHasMore = true;

      for (let attempt = 0; attempt < 3 && collected.length === 0 && !outOfHistory; attempt++) {
        const params = new URLSearchParams({ org_id: ws.org.id, limit: "100" });
        if (cursorBefore) params.set("before", cursorBefore);
        if (cursorBeforeId) params.set("before_id", cursorBeforeId);
        const res = await fetch(`/api/ecm/audit-events/?${params.toString()}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) {
          onToast("Could not load older history right now.");
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          events?: EcmAuditEvent[];
          hasMore?: boolean;
          nextCursor?: { before?: string; beforeId?: string };
        };
        const incoming = Array.isArray(data.events) ? data.events : [];
        if (incoming.length === 0) {
          outOfHistory = true;
          break;
        }
        for (const ev of incoming) {
          if (ev?.id && !knownIds.has(ev.id)) {
            knownIds.add(ev.id);
            collected.push(ev);
          }
        }
        const lastIncoming = incoming[incoming.length - 1];
        cursorBefore = data.nextCursor?.before || lastIncoming?.createdAt || cursorBefore;
        cursorBeforeId = data.nextCursor?.beforeId || lastIncoming?.id || cursorBeforeId;
        if (data.hasMore === false) {
          serverHasMore = false;
          if (collected.length === 0) outOfHistory = true;
        }
      }

      if (collected.length > 0) {
        setExtraCloudEvents((prev) => [...prev, ...collected]);
      }
      if (!serverHasMore || outOfHistory) {
        setHasMoreCloud(false);
      }
      if (collected.length === 0) {
        onToast("You have reached the beginning of your audit history.");
        return;
      }
      onToast(`Loaded ${collected.length} older audit event${collected.length === 1 ? "" : "s"}.`);
    } catch {
      onToast("Could not load older history right now.");
    } finally {
      setLoadingOlder(false);
    }
  };

  // Enrich all audit events with resolved customer, category, outcome, and JSON payload
  const enrichedEvents = useMemo<EnrichedAuditEvent[]>(() => {
    return enrichAuditEvents(mergedAuditEvents, ws.customers, fmtShortTime);
  }, [mergedAuditEvents, ws.customers, fmtShortTime]);

  // Date-scoped events (used by KPIs, charts, and table)
  const dateScopedEvents = useMemo(() => {
    return scopeEventsByDateRange(enrichedEvents, dateRange);
  }, [enrichedEvents, dateRange]);

  // Category counts & period-over-period growth deltas matched to active dateRange
  const stats = useMemo(() => {
    let reviews = 0;
    let emails = 0;
    let customers = 0;
    let settings = 0;
    for (const item of dateScopedEvents) {
      if (item.category === "reviews") reviews++;
      else if (item.category === "emails") emails++;
      else if (item.category === "customers") customers++;
      else settings++;
    }

    const nowMs = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();
    const yesterdayMs = todayMs - 86400000;

    let recentTotal = 0;
    let priorTotal = 0;
    let recentReviews = 0;
    let priorReviews = 0;
    let recentEmails = 0;
    let priorEmails = 0;

    for (const item of enrichedEvents) {
      if (!item.timestampMs) continue;
      let inRecent = false;
      let inPrior = false;
      if (dateRange === "today") {
        inRecent = item.timestampMs >= todayMs;
        inPrior = item.timestampMs >= yesterdayMs && item.timestampMs < todayMs;
      } else if (dateRange === "7d") {
        const age = nowMs - item.timestampMs;
        inRecent = age >= 0 && age <= 7 * 86400000;
        inPrior = age > 7 * 86400000 && age <= 14 * 86400000;
      } else {
        const age = nowMs - item.timestampMs;
        inRecent = age >= 0 && age <= 30 * 86400000;
        inPrior = age > 30 * 86400000 && age <= 60 * 86400000;
      }
      if (inRecent) {
        recentTotal++;
        if (item.category === "reviews") recentReviews++;
        if (item.category === "emails") recentEmails++;
      } else if (inPrior) {
        priorTotal++;
        if (item.category === "reviews") priorReviews++;
        if (item.category === "emails") priorEmails++;
      }
    }

    const windowSuffix = dateRange === "today" ? "today" : dateRange === "7d" ? "in 7d" : "in 30d";
    const priorLabel = dateRange === "today" ? "vs. yesterday" : dateRange === "7d" ? "vs. prior 7d" : "vs. prior 30d";

    const pctDelta = (recent: number, prior: number) => {
      if (prior <= 0) return recent > 0 ? { text: `+${recent} ${windowSuffix}`, hasPrior: false } : null;
      const diff = Math.round(((recent - prior) / prior) * 100);
      return { text: diff >= 0 ? `+${diff}%` : `${diff}%`, hasPrior: true };
    };

    const totalDelta = pctDelta(recentTotal, priorTotal);
    const reviewsDelta = pctDelta(recentReviews, priorReviews);
    const emailsDelta = pctDelta(recentEmails, priorEmails);

    return {
      total: dateScopedEvents.length,
      reviews,
      emails,
      customers,
      settings,
      totalDelta: totalDelta?.text ?? null,
      totalDeltaSub: totalDelta?.hasPrior ? priorLabel : null,
      reviewsDelta: reviewsDelta?.text ?? null,
      emailsDelta: emailsDelta?.text ?? null,
    };
  }, [dateScopedEvents, enrichedEvents, dateRange]);

  // Donut segments
  const donutSegments = useMemo(() => {
    const total = Math.max(1, stats.total);
    return [
      {
        key: "emails" as AuditCategory,
        label: "Emails",
        count: stats.emails,
        pct: Math.round((stats.emails / total) * 100),
        color: "#4e7a5b",
      },
      {
        key: "reviews" as AuditCategory,
        label: "Reviews",
        count: stats.reviews,
        pct: Math.round((stats.reviews / total) * 100),
        color: "#2c5e3f",
      },
      {
        key: "customers" as AuditCategory,
        label: "Customers",
        count: stats.customers,
        pct: Math.round((stats.customers / total) * 100),
        color: "#6b786c",
      },
      {
        key: "settings" as AuditCategory,
        label: "Settings",
        count: stats.settings,
        pct: Math.round((stats.settings / total) * 100),
        color: "#b4690e",
      },
    ];
  }, [stats]);

  // Filter dropdown options
  const uniqueActors = useMemo(() => {
    const set = new Set<string>();
    for (const item of dateScopedEvents) {
      if (item.actor) set.add(item.actor);
    }
    return Array.from(set).sort();
  }, [dateScopedEvents]);

  const uniqueCustomers = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of dateScopedEvents) {
      if (item.customer) map.set(item.customer.id, item.customer.companyName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [dateScopedEvents]);

  // Filtered & sorted table rows
  const filteredEvents = useMemo(() => {
    return filterAndSortAuditEvents(dateScopedEvents, {
      categoryFilter,
      outcomeFilter,
      actorFilter,
      customerFilter,
      selectedBucketKey,
      selectedBucketRange,
      granularity,
      searchQuery,
      sortDesc,
    });
  }, [
    dateScopedEvents,
    categoryFilter,
    outcomeFilter,
    actorFilter,
    customerFilter,
    selectedBucketKey,
    selectedBucketRange,
    granularity,
    searchQuery,
    sortDesc,
  ]);

  // Auto-select first event on desktop unless explicitly closed
  useEffect(() => {
    if (inspectorDismissed) return;
    if (filteredEvents.length === 0) {
      setSelectedEventId(null);
      return;
    }
    if (!selectedEventId || !filteredEvents.some((e) => e.event.id === selectedEventId)) {
      setSelectedEventId(filteredEvents[0].event.id);
    }
  }, [filteredEvents, selectedEventId, inspectorDismissed]);

  const selectedItem = useMemo(() => {
    if (inspectorDismissed || !selectedEventId) return null;
    return (
      filteredEvents.find((e) => e.event.id === selectedEventId) ||
      enrichedEvents.find((e) => e.event.id === selectedEventId) ||
      null
    );
  }, [filteredEvents, enrichedEvents, selectedEventId, inspectorDismissed]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * rowsPerPage;
  const pageEvents = filteredEvents.slice(pageStart, pageStart + rowsPerPage);

  // Export Handlers (fetches complete server archive when more history exists on cloud)
  const resolveEventsForExport = async (): Promise<EnrichedAuditEvent[] | null> => {
    if (exporting) return null;
    setExporting(true);
    try {
      if (ws.org.authMode !== "local" && hasMoreCloud) {
        const serverArchive = await fetchAllWorkspaceAuditEvents(ws.org);
        if (serverArchive) {
          if (serverArchive.truncated) {
            onToast("Export capped at the newest 10,000 events. Narrow the date range to export older history.");
          }
          const combined = mergeAuditEvents(serverArchive.events, mergedAuditEvents);
          const enriched = enrichAuditEvents(combined, ws.customers, fmtShortTime);
          const scoped = scopeEventsByDateRange(enriched, dateRange);
          return filterAndSortAuditEvents(scoped, {
            categoryFilter,
            outcomeFilter,
            actorFilter,
            customerFilter,
            selectedBucketKey,
            selectedBucketRange,
            granularity,
            searchQuery,
            sortDesc,
          });
        }
      }
      return filteredEvents;
    } finally {
      setExporting(false);
    }
  };

  const handleExportCsv = async () => {
    const targetEvents = await resolveEventsForExport();
    if (!targetEvents) return;
    if (targetEvents.length === 0) {
      setExportMenuOpen(false);
      onToast("No audit events match your current filters to export.");
      return;
    }
    const rawEvents = targetEvents.map((e) => e.event);
    const { headers, rows, count } = buildAuditExportRows(rawEvents, formatAuditAction);
    const csv = buildCleanCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    triggerBrowserDownload(blob, `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`);
    setExportMenuOpen(false);
    onToast(`Exported ${count} audit event${count === 1 ? "" : "s"} to clean CSV.`);
  };

  const handleExportGoogleSheets = async () => {
    const targetEvents = await resolveEventsForExport();
    if (!targetEvents) return;
    if (targetEvents.length === 0) {
      setExportMenuOpen(false);
      onToast("No audit events match your current filters to export.");
      return;
    }
    const rawEvents = targetEvents.map((e) => e.event);
    const { headers, rows, count } = buildAuditExportRows(rawEvents, formatAuditAction);
    const catCounts = { reviews: 0, emails: 0, customers: 0, settings: 0 };
    for (const ev of targetEvents) catCounts[ev.category]++;
    const summaryRows: (string | number)[][] = [
      ["Organization", ws.org.companyName || ws.org.fullName || "Organization"],
      ["Exported On", formatFriendlyDateTime(new Date().toISOString())],
      ["Category Filter", categoryFilter === "ALL" ? "All Categories" : categoryFilter],
      [
        "Date Range",
        dateRange === "all"
          ? "All Time"
          : dateRange === "today"
            ? "Today"
            : dateRange === "7d"
              ? "Last 7 Days"
              : "Last 30 Days",
      ],
      ["Exported Events", count],
      ["Reviews & Approvals", catCounts.reviews],
      ["Emails & Reminders", catCounts.emails],
      ["Customers", catCounts.customers],
      ["Settings", catCounts.settings],
    ];
    const blob = buildXlsxBlob([
      { name: "Summary", headers: ["Report Field", "Value"], rows: summaryRows },
      { name: "Audit Trail", headers, rows },
    ]);
    triggerBrowserDownload(
      blob,
      `audit-trail-${new Date().toISOString().slice(0, 10)}-google-sheets.xlsx`
    );
    setExportMenuOpen(false);
    onToast(`Exported ${count} audit event${count === 1 ? "" : "s"} to Google Sheets (.xlsx).`);
  };

  const handleDownloadEventPayload = (item: EnrichedAuditEvent) => {
    const blob = new Blob([item.payloadJson], { type: "application/json;charset=utf-8;" });
    triggerBrowserDownload(blob, item.payloadFileName);
    onToast(`Downloaded ${item.payloadFileName}.`);
  };

  // Donut SVG geometry
  const donutR = 46;
  const donutCx = 60;
  const donutCy = 60;
  const donutCirc = 2 * Math.PI * donutR;
  const donutSum = Math.max(1, stats.total);
  let donutOffset = 0;
  const activeDonutSeg =
    donutSegments.find((s) => s.key === (hoveredDonutCat || (categoryFilter !== "ALL" ? categoryFilter : null))) ||
    null;

  const hasAnyFilter =
    dateRange !== "all" ||
    categoryFilter !== "ALL" ||
    outcomeFilter !== "ALL" ||
    actorFilter !== "ALL" ||
    customerFilter !== "ALL" ||
    Boolean(searchQuery.trim()) ||
    Boolean(selectedBucketKey) ||
    Boolean(selectedBucketRange);

  return (
    <div className="ecm2-page-stack ecm2-at-page">
      {/* 1. Header Row */}
      <div className="ecm2-at-header">
        <div className="ecm2-at-title-col">
          <h1 className="ecm2-at-title">Audit Trail</h1>
          <p className="ecm2-at-subtitle">
            A timestamped record of every certificate request, upload, review, approval, and account change.
          </p>
        </div>

        <div className="ecm2-at-header-acts">
          <div className="ecm2-at-date-select">
            <Calendar size={14} className="ecm2-at-date-icon" />
            <select
              value={dateRange}
              onChange={(e) => {
                setDateRange(e.target.value as DateRangeKey);
                setSelectedBucketKey(null);
                setSelectedBucketRange(null);
                setPage(1);
              }}
              aria-label="Date range"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
          </div>

          {canExportAudit ? (
            <div className="ecm2-at-export-wrap" data-ecm-at-export>
              <button
                type="button"
                className="ecm2-at-export-btn"
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                disabled={exporting}
                onClick={() => setExportMenuOpen((v) => !v)}
              >
                <Download size={14} />
                <span>{exporting ? "Exporting..." : "Export"}</span>
                <ChevronDown size={14} />
              </button>

              {exportMenuOpen && (
                <div className="ecm2-at-export-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={exporting}
                    onClick={() => void handleExportGoogleSheets()}
                  >
                    <FileSpreadsheet size={14} color="#15803d" />
                    <span>Google Sheets (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={exporting}
                    onClick={() => void handleExportCsv()}
                  >
                    <FileText size={14} color="#2c5e3f" />
                    <span>Clean CSV Log</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              className="ecm2-at-export-btn"
              disabled
              title="Your role can view the audit trail but cannot export audit packets. Ask an Owner / Admin for the Auditor (read-only) role if you need exports."
              style={{ opacity: 0.55, cursor: "not-allowed" }}
            >
              <Download size={14} />
              <span>Export</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Main Split Workspace: Left Analytics + Table | Right Event Details Inspector */}
      <div className={`ecm2-at-workspace ${selectedItem ? "has-inspector" : "no-inspector"}`}>
        {/* LEFT COLUMN */}
        <div className="ecm2-at-main-col">
          {/* 4 KPI Cards */}
          <div className="ecm2-at-kpi-grid">
            <button
              type="button"
              className={`ecm2-at-kpi-card ${categoryFilter === "ALL" ? "is-active" : ""}`}
              onClick={() => {
                setCategoryFilter("ALL");
                setPage(1);
              }}
            >
              <div className="ecm2-at-kpi-top">
                <Layers size={18} className="ecm2-at-kpi-ico" />
                <span className="ecm2-at-kpi-label">Total Events</span>
              </div>
              <div className="ecm2-at-kpi-num">{stats.total}</div>
              <div className="ecm2-at-kpi-trend">
                <span className="ecm2-at-trend-badge">
                  {stats.totalDelta
                    ? stats.totalDelta.startsWith("-")
                      ? `↓ ${stats.totalDelta.slice(1)}`
                      : `↑ ${stats.totalDelta}`
                    : "All activity"}
                </span>
                {stats.totalDeltaSub && (
                  <span className="ecm2-at-trend-sub">{stats.totalDeltaSub}</span>
                )}
              </div>
            </button>

            <button
              type="button"
              className={`ecm2-at-kpi-card ${categoryFilter === "reviews" ? "is-active" : ""}`}
              onClick={() => {
                setCategoryFilter((prev) => (prev === "reviews" ? "ALL" : "reviews"));
                setPage(1);
              }}
            >
              <div className="ecm2-at-kpi-top">
                <CheckCircle2 size={18} className="ecm2-at-kpi-ico" />
                <span className="ecm2-at-kpi-label">Reviews &amp; Approvals</span>
              </div>
              <div className="ecm2-at-kpi-num">{stats.reviews}</div>
              <div className="ecm2-at-kpi-trend">
                <span className="ecm2-at-trend-badge">
                  {stats.reviewsDelta
                    ? stats.reviewsDelta.startsWith("-")
                      ? `↓ ${stats.reviewsDelta.slice(1)}`
                      : `↑ ${stats.reviewsDelta}`
                    : "Certificates"}
                </span>
              </div>
            </button>

            <button
              type="button"
              className={`ecm2-at-kpi-card is-amber ${categoryFilter === "emails" ? "is-active" : ""}`}
              onClick={() => {
                setCategoryFilter((prev) => (prev === "emails" ? "ALL" : "emails"));
                setPage(1);
              }}
            >
              <div className="ecm2-at-kpi-top">
                <Mail size={18} className="ecm2-at-kpi-ico is-amber" />
                <span className="ecm2-at-kpi-label">Emails &amp; Reminders</span>
              </div>
              <div className="ecm2-at-kpi-num">{stats.emails}</div>
              <div className="ecm2-at-kpi-trend">
                <span className="ecm2-at-trend-badge">
                  {stats.emailsDelta
                    ? stats.emailsDelta.startsWith("-")
                      ? `↓ ${stats.emailsDelta.slice(1)}`
                      : `↑ ${stats.emailsDelta}`
                    : "Sent & scheduled"}
                </span>
              </div>
            </button>

            <button
              type="button"
              className={`ecm2-at-kpi-card ${
                categoryFilter === "customers_settings" ||
                categoryFilter === "customers" ||
                categoryFilter === "settings"
                  ? "is-active"
                  : ""
              }`}
              onClick={() => {
                setCategoryFilter((prev) =>
                  prev === "customers_settings" ? "ALL" : "customers_settings"
                );
                setPage(1);
              }}
            >
              <div className="ecm2-at-kpi-top">
                <Users size={18} className="ecm2-at-kpi-ico" />
                <span className="ecm2-at-kpi-label">Customers &amp; Settings</span>
              </div>
              <div className="ecm2-at-kpi-num-row">
                <span className="ecm2-at-kpi-num">{stats.customers + stats.settings}</span>
                <ChevronRight size={16} color="#556256" />
              </div>
            </button>
          </div>

          {/* 2 Interactive Charts Row */}
          <div className="ecm2-at-charts-row">
            <AuditActivityBarChart
              events={dateScopedEvents}
              granularity={granularity}
              onChangeGranularity={setGranularity}
              selectedBucketKey={selectedBucketKey}
              onSelectBucket={(k, range) => {
                setSelectedBucketKey(k);
                setSelectedBucketRange(range ?? null);
                setPage(1);
              }}
            />

            {/* Events by Category Interactive Donut */}
            <div
              className="ecm2-at-chart-card"
              onMouseLeave={() => setHoveredDonutCat(null)}
            >
              <div className="ecm2-at-chart-head">
                <h3>Events by Category</h3>
                {categoryFilter !== "ALL" && (
                  <button
                    type="button"
                    className="ecm2-at-clear-chip"
                    onClick={() => {
                      setCategoryFilter("ALL");
                      setPage(1);
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="ecm2-at-donut-body">
                <svg viewBox="0 0 120 120" className="ecm2-at-donut-svg">
                  <circle
                    cx={donutCx}
                    cy={donutCy}
                    r={donutR}
                    fill="none"
                    stroke="#e4e6dc"
                    strokeWidth="16"
                  />
                  {stats.total > 0 &&
                    donutSegments.map((seg) => {
                      if (seg.count <= 0) return null;
                      const frac = seg.count / donutSum;
                      const dash = Math.max(0, frac * donutCirc - 1.5);
                      const dashArray = `${dash} ${donutCirc}`;
                      const dashOffset = -donutOffset;
                      donutOffset += frac * donutCirc;
                      const isAct =
                        hoveredDonutCat === seg.key || categoryFilter === seg.key;
                      const dimmed =
                        (hoveredDonutCat !== null && hoveredDonutCat !== seg.key) ||
                        (hoveredDonutCat === null &&
                          categoryFilter !== "ALL" &&
                          categoryFilter !== seg.key);
                      return (
                        <circle
                          key={seg.key}
                          cx={donutCx}
                          cy={donutCy}
                          r={donutR}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth={isAct ? "19" : "16"}
                          strokeDasharray={dashArray}
                          strokeDashoffset={dashOffset}
                          transform={`rotate(-90 ${donutCx} ${donutCy})`}
                          opacity={dimmed ? 0.35 : 1}
                          style={{
                            cursor: "pointer",
                            transition: "stroke-width 140ms ease, opacity 140ms ease",
                            outline: "none",
                          }}
                          tabIndex={0}
                          role="button"
                          aria-label={`${seg.label}: ${seg.count} (${seg.pct}%)`}
                          onMouseEnter={() => setHoveredDonutCat(seg.key)}
                          onFocus={() => setHoveredDonutCat(seg.key)}
                          onBlur={() => setHoveredDonutCat(null)}
                          onClick={() => {
                            setCategoryFilter((prev) =>
                              prev === seg.key ? "ALL" : seg.key
                            );
                            setPage(1);
                          }}
                        />
                      );
                    })}
                  <text
                    x={donutCx}
                    y={donutCy - 2}
                    textAnchor="middle"
                    fontSize="19"
                    fontWeight="800"
                    fill="#111a16"
                  >
                    {activeDonutSeg ? activeDonutSeg.count : stats.total}
                  </text>
                  <text
                    x={donutCx}
                    y={donutCy + 12}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill={activeDonutSeg ? activeDonutSeg.color : "#556256"}
                  >
                    {activeDonutSeg ? activeDonutSeg.label : "Events"}
                  </text>
                </svg>

                <div className="ecm2-at-donut-legend">
                  {donutSegments.map((seg) => {
                    const isAct =
                      hoveredDonutCat === seg.key || categoryFilter === seg.key;
                    return (
                      <button
                        key={seg.key}
                        type="button"
                        className={`ecm2-at-legend-item ${isAct ? "is-active" : ""}`}
                        onMouseEnter={() => setHoveredDonutCat(seg.key)}
                        onFocus={() => setHoveredDonutCat(seg.key)}
                        onBlur={() => setHoveredDonutCat(null)}
                        onClick={() => {
                          setCategoryFilter((prev) =>
                            prev === seg.key ? "ALL" : seg.key
                          );
                          setPage(1);
                        }}
                      >
                        <span className="ecm2-at-legend-left">
                          <i style={{ background: seg.color }} />
                          <span>{seg.label}</span>
                        </span>
                        <span className="ecm2-at-legend-pct">{seg.pct}%</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Tabbed Filterable Event Log Card */}
          <section className="ecm2-at-table-card">
            {/* Folder-Style Category Tabs */}
            <div className="ecm2-at-tabs" role="tablist">
              {(
                [
                  { id: "ALL", label: `All Events (${stats.total})`, icon: <Layers size={14} /> },
                  { id: "reviews", label: `Reviews (${stats.reviews})`, icon: <CheckCircle2 size={14} /> },
                  { id: "emails", label: `Emails (${stats.emails})`, icon: <Mail size={14} /> },
                  { id: "customers", label: `Customers (${stats.customers})`, icon: <Users size={14} /> },
                  { id: "settings", label: `Settings (${stats.settings})`, icon: <Settings size={14} /> },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={categoryFilter === t.id}
                  className={`ecm2-at-tab ${categoryFilter === t.id ? "is-active" : ""}`}
                  onClick={() => {
                    setCategoryFilter(t.id);
                    setPage(1);
                  }}
                >
                  {t.icon}
                  <span>{t.label}</span>
                </button>
              ))}
            </div>

            {/* Filter Dropdown Row */}
            <div className="ecm2-at-filter-bar">
              <div className="ecm2-at-inline-select">
                <Calendar size={13} color="#556256" />
                <select
                  aria-label="Filter by date range"
                  value={dateRange}
                  onChange={(e) => {
                    setDateRange(e.target.value as DateRangeKey);
                    setSelectedBucketKey(null);
                    setSelectedBucketRange(null);
                    setPage(1);
                  }}
                >
                  <option value="all">All Time</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                </select>
              </div>

              <select
                className="ecm2-at-filter-select"
                aria-label="Filter by category"
                value={categoryFilter === "customers_settings" ? "ALL" : categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value as CategoryFilter);
                  setPage(1);
                }}
              >
                <option value="ALL">All Categories</option>
                <option value="reviews">Reviews</option>
                <option value="emails">Emails</option>
                <option value="customers">Customers</option>
                <option value="settings">Settings</option>
              </select>

              <select
                className="ecm2-at-filter-select"
                aria-label="Filter by outcome"
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value as "ALL" | AuditOutcome);
                  setPage(1);
                }}
              >
                <option value="ALL">All Outcomes</option>
                <option value="success">Success</option>
                <option value="warning">Warning</option>
                <option value="failed">Failed</option>
              </select>

              <select
                className="ecm2-at-filter-select"
                aria-label="Filter by team member"
                value={actorFilter}
                onChange={(e) => {
                  setActorFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Team Members</option>
                {uniqueActors.map((act) => (
                  <option key={act} value={act}>
                    {act}
                  </option>
                ))}
              </select>

              <select
                className="ecm2-at-filter-select"
                aria-label="Filter by customer"
                value={customerFilter}
                onChange={(e) => {
                  setCustomerFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="ALL">All Customers</option>
                {uniqueCustomers.map(([cid, cname]) => (
                  <option key={cid} value={cid}>
                    {cname}
                  </option>
                ))}
              </select>

              <button
                type="button"
                className={`ecm2-at-filter-icon-btn ${
                  showSearchStrip || Boolean(searchQuery.trim()) ? "is-active" : ""
                }`}
                aria-label="Search audit events"
                title="Search events"
                onClick={() => setShowSearchStrip((v) => !v)}
              >
                <Filter size={14} />
              </button>
            </div>

            {(showSearchStrip || hasAnyFilter) && (
              <div className="ecm2-at-search-strip">
                <div className="ecm2-at-search-input-wrap">
                  <Search size={13} color="#556256" />
                  <input
                    type="text"
                    placeholder="Search events by team member, action, customer, or details..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      className="ecm2-at-x-mini"
                      onClick={() => setSearchQuery("")}
                      aria-label="Clear search"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                {hasAnyFilter && (
                  <button
                    type="button"
                    className="ecm2-at-reset-link"
                    onClick={() => {
                      setDateRange("all");
                      setCategoryFilter("ALL");
                      setOutcomeFilter("ALL");
                      setActorFilter("ALL");
                      setCustomerFilter("ALL");
                      setSearchQuery("");
                      setSelectedBucketKey(null);
                      setSelectedBucketRange(null);
                      setPage(1);
                    }}
                  >
                    Reset filters
                  </button>
                )}
              </div>
            )}

            {/* Event Table */}
            <div className="ecm2-at-table-wrap">
              {filteredEvents.length === 0 ? (
                <div className="ecm2-at-empty">
                  <strong>
                    {mergedAuditEvents.length === 0
                      ? "No audit events recorded yet"
                      : "No events match your filters"}
                  </strong>
                  <p>
                    {mergedAuditEvents.length === 0
                      ? "Certificate requests, uploads, approvals, and account changes will appear here automatically."
                      : "Try resetting your filters or broadening your date range."}
                  </p>
                </div>
              ) : (
                <table className="ecm2-at-table">
                  <thead>
                    <tr>
                      <th>
                        <button
                          type="button"
                          className="ecm2-at-sort-btn"
                          onClick={() => setSortDesc((v) => !v)}
                        >
                          <span>Date &amp; Time</span>
                          {sortDesc ? <ArrowDown size={12} /> : <ArrowUp size={12} />}
                        </button>
                      </th>
                      <th>Event</th>
                      <th>Category</th>
                      <th>Team Member</th>
                      <th>Customer</th>
                      <th>Outcome</th>
                      <th style={{ width: "26px" }} aria-label="Inspect" />
                    </tr>
                  </thead>
                  <tbody>
                    {pageEvents.map((item) => {
                      const catMeta = getCategoryMeta(item.category);
                      const isSel = selectedItem?.event.id === item.event.id;
                      return (
                        <tr
                          key={item.event.id}
                          className={`ecm2-at-row ${isSel ? "is-selected" : ""}`}
                          onClick={() => {
                            setInspectorDismissed(false);
                            setSelectedEventId(item.event.id);
                          }}
                        >
                          <td className="ecm2-at-date-cell">{item.displayDate}</td>
                          <td>
                            <div className="ecm2-at-event-cell">
                              <span
                                className={`ecm2-at-ev-ico ${catMeta.className}`}
                                aria-hidden="true"
                              >
                                <CategoryEventIcon category={item.category} size={14} />
                              </span>
                              <strong>{item.label}</strong>
                              {isLocalAuditEvent(item.event) && (
                                <span
                                  className="ecm2-at-cat-pill"
                                  title="Recorded on this device only — not stored in the server audit log"
                                  style={{
                                    fontSize: "10px",
                                    fontWeight: 700,
                                    padding: "2px 7px",
                                    background: "#F1F5F9",
                                    color: "#64748B",
                                    border: "1px solid #CBD5E1",
                                  }}
                                >
                                  Local
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <span className={`ecm2-at-cat-pill ${catMeta.className}`}>
                              {catMeta.label}
                            </span>
                          </td>
                          <td className="ecm2-at-actor-cell">{item.actor}</td>
                          <td className="ecm2-at-cust-cell">
                            {item.customer ? item.customer.companyName : "—"}
                          </td>
                          <td>
                            <span className={`ecm2-at-outcome-pill is-${item.outcome}`}>
                              {item.outcome === "success" ? (
                                <CheckCircle2 size={12} />
                              ) : item.outcome === "warning" ? (
                                <AlertTriangle size={12} />
                              ) : (
                                <XCircle size={12} />
                              )}
                              <span>
                                {item.outcome === "success"
                                  ? "Success"
                                  : item.outcome === "warning"
                                    ? "Warning"
                                    : "Failed"}
                              </span>
                            </span>
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <ChevronRight size={14} color="#64748b" />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Pagination Footer */}
            {filteredEvents.length > 0 && (
              <div className="ecm2-at-pagination">
                <span className="ecm2-at-page-info">
                  Showing {pageStart + 1}–
                  {Math.min(pageStart + rowsPerPage, filteredEvents.length)} of{" "}
                  {filteredEvents.length}{" "}
                  {filteredEvents.length === 1 ? "event" : "events"}
                </span>

                <div className="ecm2-at-page-right">
                  <label className="ecm2-at-rows-select">
                    <span>Rows per page</span>
                    <select
                      value={rowsPerPage}
                      onChange={(e) => {
                        setRowsPerPage(Number(e.target.value));
                        setPage(1);
                      }}
                    >
                      <option value={10}>10</option>
                      <option value={25}>25</option>
                      <option value={50}>50</option>
                    </select>
                  </label>

                  <div className="ecm2-at-page-nums">
                    <button
                      type="button"
                      className="ecm2-at-page-btn"
                      aria-label="Previous page"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft size={14} />
                    </button>
                    {buildPageNumbers(safePage, totalPages).map((pg, idx) =>
                      pg === "..." ? (
                        <span key={`el-${idx}`} className="ecm2-at-ellipsis">
                          …
                        </span>
                      ) : (
                        <button
                          key={pg}
                          type="button"
                          className={`ecm2-at-page-btn ${safePage === pg ? "is-active" : ""}`}
                          onClick={() => setPage(pg)}
                        >
                          {pg}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      className="ecm2-at-page-btn"
                      aria-label="Next page"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {ws.org?.authMode !== "local" && (
              <div className="ecm2-at-history-bar">
                <span>
                  Loaded <strong>{mergedAuditEvents.length}</strong> audit event
                  {mergedAuditEvents.length === 1 ? "" : "s"} from your account history.
                </span>
                <button
                  type="button"
                  className="ecm2-at-load-more-btn"
                  disabled={loadingOlder || !hasMoreCloud}
                  onClick={() => void handleLoadOlderHistory()}
                >
                  {loadingOlder
                    ? "Loading older events..."
                    : hasMoreCloud
                      ? "Load Older History"
                      : "All History Loaded"}
                </button>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN — Event Details Inspector */}
        {selectedItem && (
          <aside className="ecm2-at-inspector" aria-label="Event Details">
            <div className="ecm2-at-insp-head">
              <h2>Event Details</h2>
              <button
                type="button"
                className="ecm2-at-insp-close"
                aria-label="Close event details"
                onClick={() => setInspectorDismissed(true)}
              >
                <X size={17} />
              </button>
            </div>

            <div className="ecm2-at-insp-summary">
              <div
                className={`ecm2-at-insp-icon-tile ${getCategoryMeta(selectedItem.category).className}`}
              >
                <CategoryEventIcon category={selectedItem.category} size={20} />
              </div>
              <div className="ecm2-at-insp-sum-text">
                <div className="ecm2-at-insp-sum-top">
                  <strong>{selectedItem.label}</strong>
                  <span className={`ecm2-at-outcome-pill is-${selectedItem.outcome}`}>
                    {selectedItem.outcome === "success" ? (
                      <CheckCircle2 size={11} />
                    ) : selectedItem.outcome === "warning" ? (
                      <AlertTriangle size={11} />
                    ) : (
                      <XCircle size={11} />
                    )}
                    <span>
                      {selectedItem.outcome === "success"
                        ? "Success"
                        : selectedItem.outcome === "warning"
                          ? "Warning"
                          : "Failed"}
                    </span>
                  </span>
                </div>
                <p>{getEventDescription(selectedItem.label, selectedItem.category)}</p>
              </div>
            </div>

            <dl className="ecm2-at-insp-kv">
              <div>
                <dt>
                  <Calendar size={13} /> Date &amp; Time
                </dt>
                <dd>{selectedItem.displayDate}</dd>
              </div>
              <div>
                <dt>
                  <User size={13} /> Performed By
                </dt>
                <dd>{selectedItem.actor}</dd>
              </div>
              <div>
                <dt>
                  <Building2 size={13} /> Customer
                </dt>
                <dd>
                  {selectedItem.customer ? (
                    <button
                      type="button"
                      className="ecm2-at-insp-cust-link"
                      onClick={() =>
                        onOpenCustomerDrawer?.(selectedItem.customer!.id, "details")
                      }
                    >
                      <span>
                        {selectedItem.customer.companyName} ({selectedItem.customer.stateCode})
                      </span>
                      <ExternalLink size={12} />
                    </button>
                  ) : (
                    <span>—</span>
                  )}
                </dd>
              </div>
              <div>
                <dt>
                  <Tag size={13} /> Category
                </dt>
                <dd>
                  <span
                    className={`ecm2-at-cat-pill ${
                      getCategoryMeta(selectedItem.category).className
                    }`}
                  >
                    {getCategoryMeta(selectedItem.category).label}
                  </span>
                </dd>
              </div>
              <div>
                <dt>
                  <Zap size={13} /> Action
                </dt>
                <dd>{selectedItem.label}</dd>
              </div>
              <div>
                <dt>
                  <CheckCircle2 size={13} /> Outcome
                </dt>
                <dd>
                  <span className={`ecm2-at-outcome-pill is-${selectedItem.outcome}`}>
                    {selectedItem.outcome === "success" ? (
                      <CheckCircle2 size={11} />
                    ) : selectedItem.outcome === "warning" ? (
                      <AlertTriangle size={11} />
                    ) : (
                      <XCircle size={11} />
                    )}
                    <span>
                      {selectedItem.outcome === "success"
                        ? "Success"
                        : selectedItem.outcome === "warning"
                          ? "Warning"
                          : "Failed"}
                    </span>
                  </span>
                </dd>
              </div>
              <div>
                <dt>
                  <ShieldCheck size={13} /> Record Source
                </dt>
                <dd>
                  {isLocalAuditEvent(selectedItem.event)
                    ? "Local device (not in server log)"
                    : "Server log (immutable)"}
                </dd>
              </div>
              {selectedItem.event.ipAddress && (
                <div>
                  <dt>
                    <Globe size={13} /> IP Address
                  </dt>
                  <dd>{selectedItem.event.ipAddress}</dd>
                </div>
              )}
              {selectedItem.event.eventHash && (
                <div>
                  <dt>
                    <Lock size={13} /> Integrity Hash
                  </dt>
                  <dd title={selectedItem.event.eventHash}>
                    <code>{selectedItem.event.eventHash.slice(0, 14)}…</code>
                  </dd>
                </div>
              )}
            </dl>

            <div className="ecm2-at-insp-sec">
              <h3>What Happened</h3>
              <p>{selectedItem.details}</p>
            </div>

            <div className="ecm2-at-insp-sec">
              <h3>Related Data</h3>
              <div className="ecm2-at-payload-card">
                <div className="ecm2-at-payload-left">
                  <FileCode2 size={15} color="#2c5e3f" />
                  <span className="ecm2-at-payload-name">{selectedItem.payloadFileName}</span>
                  <span className="ecm2-at-payload-size">({selectedItem.payloadSizeKb})</span>
                </div>
                <button
                  type="button"
                  className="ecm2-at-payload-dl"
                  title={`Download ${selectedItem.payloadFileName}`}
                  aria-label={`Download ${selectedItem.payloadFileName}`}
                  onClick={() => handleDownloadEventPayload(selectedItem)}
                >
                  <Download size={14} />
                </button>
              </div>
            </div>

            <div className="ecm2-at-insp-footer">
              <button
                type="button"
                className="ecm2-at-insp-btn"
                disabled={!selectedItem.customer || !onOpenCustomerDrawer}
                onClick={() => {
                  if (selectedItem.customer) {
                    onOpenCustomerDrawer?.(selectedItem.customer.id, "details");
                  }
                }}
              >
                <ExternalLink size={13} /> View Customer
              </button>
              <button
                type="button"
                className="ecm2-at-insp-btn"
                onClick={() => {
                  setOutcomeFilter("ALL");
                  setActorFilter("ALL");
                  setSearchQuery("");
                  setSelectedBucketKey(null);
                  setSelectedBucketRange(null);
                  if (selectedItem.customer) {
                    setCustomerFilter(selectedItem.customer.id);
                    setCategoryFilter("ALL");
                    setPage(1);
                    onToast(`Showing all events for ${selectedItem.customer.companyName}.`);
                  } else {
                    setCustomerFilter("ALL");
                    setCategoryFilter(selectedItem.category);
                    setPage(1);
                    onToast(
                      `Showing all ${getCategoryMeta(selectedItem.category).shortLabel.toLowerCase()} events.`
                    );
                  }
                }}
              >
                <ListFilter size={13} /> View Related Events
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
