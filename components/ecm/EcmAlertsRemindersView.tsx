"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Filter,
  LayoutList,
  List,
  Mail,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  User,
  Users,
  X,
} from "lucide-react";
import {
  EcmCampaign,
  EcmCustomer,
  EcmCustomerContact,
  deriveReminderCcEmails,
  EcmCustomerStatus,
  EcmEmailLog,
  EcmWorkspaceState,
  evaluateCustomerNexus,
} from "@/lib/ecm/ecmTypes";
import { computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";
import type { ReminderCandidateItem } from "@/components/ecm/EcmRemindersScheduleModal";

function allowDesktopAutoFocus(): boolean {
  if (typeof window === "undefined") return false;
  if (window.innerWidth <= 1024) return false;
  if (window.matchMedia?.("(pointer: coarse)").matches) return false;
  if (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) return false;
  return true;
}

const ROLE_OPTIONS = [
  "Owner",
  "Finance",
  "Tax Manager",
  "AP / Billing",
  "Controller",
  "Accounting",
  "Compliance",
  "Primary Contact",
];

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

type UnifiedContactItem = EcmCustomerContact & { isPrimary: boolean };

function getUnifiedCustomerContacts(customer: EcmCustomer): UnifiedContactItem[] {
  const list: UnifiedContactItem[] = [];
  const seenEmails = new Set<string>();

  const primaryEmail = (customer.contactEmail || "").trim();
  if (primaryEmail) {
    seenEmails.add(primaryEmail.toLowerCase());
    list.push({
      id: `primary_${customer.id}`,
      name: (customer.contactName || "").trim() || primaryEmail.split("@")[0],
      email: primaryEmail,
      role: "Primary Contact",
      isPrimary: true,
    });
  }

  for (const u of customer.associatedUsers || []) {
    const em = (u.email || "").trim().toLowerCase();
    if (!em || seenEmails.has(em)) continue;
    seenEmails.add(em);
    list.push({
      ...u,
      id: u.id || `usr_${em}`,
      name: (u.name || "").trim() || em.split("@")[0],
      email: u.email.trim(),
      role: (u.role || "").trim() || "Finance",
      receivesReminders: u.receivesReminders !== false,
      isPrimary: false,
    });
  }

  for (const cc of customer.ccEmails || []) {
    const em = (cc || "").trim();
    if (!em || seenEmails.has(em.toLowerCase())) continue;
    seenEmails.add(em.toLowerCase());
    const guessedName = em
      .split("@")[0]
      .replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (m) => m.toUpperCase());
    list.push({
      id: `cc_${customer.id}_${em.toLowerCase()}`,
      name: guessedName,
      email: em,
      role: "Finance",
      isPrimary: false,
    });
  }

  return list;
}

function getInitials(name: string, email: string): string {
  const clean = (name || "").trim();
  if (clean) {
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }
  const local = (email || "U").split("@")[0] || "U";
  return local.slice(0, 2).toUpperCase();
}

function getCertStatusMeta(status: EcmCustomerStatus): { label: string; tone: string } {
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
      return { label: "Missing Certificate", tone: "danger" };
  }
}

function formatSentStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, "0");
  return `${SHORT_MONTHS[d.getMonth()]} ${dd}, ${d.getFullYear()}`;
}

function smoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  let d = `M${coords[0].x.toFixed(1)},${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C${cx},${p0.y.toFixed(1)} ${cx},${p1.y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }
  return d;
}

function buildPageNumbers(current: number, total: number): (number | "...")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: (number | "...")[] = [1];
  if (current <= 4) {
    pages.push(2, 3, 4, 5, "...", total);
  } else if (current >= total - 3) {
    pages.push("...", total - 4, total - 3, total - 2, total - 1, total);
  } else {
    pages.push("...", current - 1, current, current + 1, "...", total);
  }
  return pages;
}

/* ============================================================================
   Interactive 30-Day Reminder Activity Area Chart
   ============================================================================ */
function ReminderActivity30dChart({
  emailLogs,
  scheduleTick,
}: {
  emailLogs: EcmEmailLog[];
  scheduleTick: number;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState<number | null>(null);
  const activeIdx = hoveredIdx !== null ? hoveredIdx : pinnedIdx;

  const series = useMemo(() => {
    const today = new Date(scheduleTick);
    today.setHours(0, 0, 0, 0);
    const days: {
      ymd: string;
      shortLabel: string;
      fullLabel: string;
      sent: number;
      scheduled: number;
      total: number;
    }[] = [];
    const map = new Map<string, number>();

    for (let i = 29; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const shortLabel = `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}`;
      const fullLabel = `${SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
      map.set(ymd, days.length);
      days.push({ ymd, shortLabel, fullLabel, sent: 0, scheduled: 0, total: 0 });
    }

    for (const log of emailLogs) {
      if (log.deliveryStatus === "failed" || log.deliveryStatus === "canceled") continue;
      const iso = log.scheduledAt || log.sentAt;
      if (!iso) continue;
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) continue;
      const ymd = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
        d.getDate()
      ).padStart(2, "0")}`;
      const idx = map.get(ymd);
      if (idx === undefined) continue;
      const isUpcoming =
        log.deliveryStatus === "scheduled" && d.getTime() > scheduleTick;
      if (isUpcoming) {
        days[idx].scheduled += 1;
      } else {
        days[idx].sent += 1;
      }
      days[idx].total += 1;
    }

    return days;
  }, [emailLogs, scheduleTick]);

  const W = 400;
  const H = 148;
  const padL = 28;
  const padR = 14;
  const padT = 14;
  const padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const rawMax = Math.max(4, ...series.map((p) => p.total));
  const niceStep =
    rawMax <= 4
      ? 1
      : rawMax <= 12
        ? 3
        : rawMax <= 24
          ? 6
          : rawMax <= 40
            ? 10
            : rawMax <= 80
              ? 20
              : Math.ceil(rawMax / 4 / 10) * 10;
  const maxY = Math.ceil(rawMax / niceStep) * niceStep;
  const yTicks: number[] = [];
  for (let v = 0; v <= maxY; v += niceStep) yTicks.push(v);

  const xAt = (idx: number) =>
    series.length <= 1 ? padL : padL + (idx / (series.length - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - (val / (maxY || 1)) * plotH;

  const pts = series.map((p, idx) => ({ x: xAt(idx), y: yAt(p.total) }));
  const lineCurve = smoothPath(pts);
  const areaPath =
    pts.length === 0
      ? ""
      : `${lineCurve} L${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const activePoint = activeIdx !== null ? series[activeIdx] : null;
  const activePt = activeIdx !== null ? pts[activeIdx] : null;
  const lastPt = pts[pts.length - 1];
  const xTickIndices = [0, 5, 10, 15, 20, 25, 29];
  const colW = series.length > 1 ? plotW / (series.length - 1) : plotW;
  const flipLeft = activeIdx !== null && activeIdx > series.length * 0.56;
  const leftPct = activePt ? (activePt.x / W) * 100 : 0;

  return (
    <div
      className="ecm2-ar-chart-card"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setHoveredIdx(null);
          setPinnedIdx(null);
        }
      }}
    >
      <div className="ecm2-ar-chart-head">
        <h3>Reminder Activity (Last 30 Days)</h3>
        <span className="ecm2-ar-chart-live-hint">
          {activePoint
            ? `${activePoint.shortLabel} · ${activePoint.total} ${activePoint.total === 1 ? "email" : "emails"}`
            : "Hover or tap any day"}
        </span>
      </div>

      <div className="ecm2-ar-chart-canvas" onMouseLeave={() => setHoveredIdx(null)}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
        >
          <defs>
            <linearGradient id="ecmArActivityFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4e7a5b" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#4e7a5b" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {yTicks.map((v) => {
            const y = yAt(v);
            return (
              <g key={v}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#e4e6dc"
                  strokeWidth="1"
                />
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

          {activePt && (
            <line
              x1={activePt.x}
              y1={padT}
              x2={activePt.x}
              y2={padT + plotH}
              stroke="#2c5e3f"
              strokeWidth="1.2"
              strokeDasharray="3 3"
              opacity="0.7"
            />
          )}

          <path d={areaPath} fill="url(#ecmArActivityFill)" />
          <path d={lineCurve} fill="none" stroke="#2c5e3f" strokeWidth="2.3" strokeLinecap="round" />

          {/* Highlighted end dot when nothing hovered */}
          {lastPt && activeIdx === null && (
            <g>
              <circle cx={lastPt.x} cy={lastPt.y} r="6.5" fill="#2c5e3f" opacity="0.18" />
              <circle cx={lastPt.x} cy={lastPt.y} r="3.6" fill="#2c5e3f" stroke="#fcfcf9" strokeWidth="1.6" />
            </g>
          )}

          {/* Active hover/pinned dot */}
          {activePt && (
            <g>
              <circle cx={activePt.x} cy={activePt.y} r="7.5" fill="#2c5e3f" opacity="0.2" />
              <circle cx={activePt.x} cy={activePt.y} r="4.4" fill="#2c5e3f" stroke="#fcfcf9" strokeWidth="1.8" />
            </g>
          )}

          {xTickIndices.map((idx) => {
            const p = series[idx];
            if (!p) return null;
            const isAct = activeIdx === idx;
            const isIntermediate = idx === 5 || idx === 15 || idx === 25;
            return (
              <text
                key={`xt-${idx}`}
                x={xAt(idx)}
                y={H - 5}
                textAnchor={idx === 0 ? "start" : idx === 29 ? "end" : "middle"}
                fontSize="9"
                fill={isAct ? "#111a16" : "#556256"}
                fontWeight={isAct ? "800" : "600"}
                className={isIntermediate ? "ecm2-ar-xtick-dense" : undefined}
              >
                {p.shortLabel}
              </text>
            );
          })}

          {series.map((p, idx) => {
            const cx = xAt(idx);
            const rx = Math.max(padL, cx - colW / 2);
            const rw = Math.min(W - padR - rx, colW);
            return (
              <rect
                key={`hit-${idx}`}
                x={rx}
                y={padT}
                width={Math.max(10, rw)}
                height={plotH + 14}
                fill="transparent"
                style={{ cursor: "pointer", outline: "none" }}
                tabIndex={0}
                role="button"
                aria-label={`${p.fullLabel}: ${p.sent} sent, ${p.scheduled} scheduled`}
                onMouseEnter={() => setHoveredIdx(idx)}
                onFocus={() => setHoveredIdx(idx)}
                onBlur={() => setHoveredIdx(null)}
                onClick={() => setPinnedIdx((prev) => (prev === idx ? null : idx))}
              />
            );
          })}
        </svg>

        {activePoint && activePt && (
          <div
            role="tooltip"
            className="ecm2-ar-chart-tooltip"
            style={{
              left: flipLeft
                ? undefined
                : `min(calc(${leftPct.toFixed(1)}% + 10px), calc(100% - 140px))`,
              right: flipLeft
                ? `min(calc(${(100 - leftPct).toFixed(1)}% + 10px), calc(100% - 140px))`
                : undefined,
            }}
          >
            <div className="ecm2-ar-tt-head">
              <span>{activePoint.fullLabel}</span>
            </div>
            <div className="ecm2-ar-tt-row">
              <span style={{ color: "#86efac" }}>● Sent</span>
              <strong>{activePoint.sent}</strong>
            </div>
            <div className="ecm2-ar-tt-row">
              <span style={{ color: "#fde68a" }}>● Scheduled</span>
              <strong>{activePoint.scheduled}</strong>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   Main Alerts & Reminders View Props
   ============================================================================ */
export interface EcmAlertsRemindersViewProps {
  ws: EcmWorkspaceState;
  remindCandidates: ReminderCandidateItem[];
  allCampaigns: EcmCampaign[];
  scheduleTick: number;
  canManageCustomers: boolean;
  canSendEmails: boolean;
  canManageTeam: boolean;
  onOpenScheduleModal: (preselectedIds?: string[]) => void;
  onOpenAutoModal: () => void;
  onSendReminder: (
    customer: EcmCustomer,
    override?: { to: string; cc?: string[] }
  ) => void;
  onOpenCustomerDrawer: (customerId: string, tab?: "details" | "review" | "reminders") => void;
  onEditCustomer: (customer: EcmCustomer) => void;
  onCopyPortalLink: (customer: EcmCustomer) => void;
  onUpdateAssociatedUsers: (
    customerId: string,
    associatedUsers: EcmCustomerContact[],
    ccEmails: string[]
  ) => void | Promise<void>;
  onSelectCampaign: (camp: EcmCampaign) => void;
  onPreviewEmail: (log: EcmEmailLog) => void;
  fmtShortTime: (iso: string) => string;
}

export function EcmAlertsRemindersView({
  ws,
  remindCandidates,
  allCampaigns,
  scheduleTick,
  canManageCustomers,
  canSendEmails,
  canManageTeam,
  onOpenScheduleModal,
  onOpenAutoModal,
  onSendReminder,
  onOpenCustomerDrawer,
  onEditCustomer,
  onCopyPortalLink,
  onUpdateAssociatedUsers,
  onSelectCampaign,
  onPreviewEmail,
  fmtShortTime,
}: EcmAlertsRemindersViewProps) {
  // Primary tabs & view density
  const [activeTab, setActiveTab] = useState<"customers" | "users">("customers");
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");

  // Search, Filters, Sorting, Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [quickFilterOpen, setQuickFilterOpen] = useState(false);
  const [needsReminderOnly, setNeedsReminderOnly] = useState(false);
  const [scheduledOnly, setScheduledOnly] = useState(false);
  const [multiUserOnly, setMultiUserOnly] = useState(false);
  const [sortAsc, setSortAsc] = useState(true);
  const [userSortKey, setUserSortKey] = useState<"user" | "customer" | "state" | "status">("user");
  const [userSortAsc, setUserSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [usersPage, setUsersPage] = useState(1);
  const [showAllCampaigns, setShowAllCampaigns] = useState(false);
  const [showAllEmailLogs, setShowAllEmailLogs] = useState(false);

  // Donut interactivity
  const [hoveredDonutKey, setHoveredDonutKey] = useState<string | null>(null);
  const [pinnedDonutKey, setPinnedDonutKey] = useState<string | null>(null);
  const activeDonutKey = hoveredDonutKey ?? pinnedDonutKey;

  // Row selection, expansion, inline Add User & row action menu
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [addingUserForId, setAddingUserForId] = useState<string | null>(null);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserRole, setNewUserRole] = useState("Finance");
  const [addUserError, setAddUserError] = useState<string | null>(null);
  const [openMenuCustomerId, setOpenMenuCustomerId] = useState<string | null>(null);
  const [syncingUserCustomerId, setSyncingUserCustomerId] = useState<string | null>(null);

  React.useEffect(() => {
    if (!openMenuCustomerId) return;
    const onDocDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-ecm-ar-menu]")) return;
      setOpenMenuCustomerId(null);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenuCustomerId(null);
    };
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [openMenuCustomerId]);

  // Map remindCandidates by customerId for O(1) lookups
  const candidateById = useMemo(() => {
    const m = new Map<string, ReminderCandidateItem>();
    for (const rc of remindCandidates) {
      m.set(rc.customer.id, rc);
    }
    return m;
  }, [remindCandidates]);

  // Next auto-cadence date (if auto reminders enabled)
  const autoCadenceIso = useMemo(() => {
    const autoCamp = allCampaigns.find(
      (c) => c.id === "camp_auto_cadence" && c.status === "scheduled" && c.scheduledAt
    );
    return autoCamp?.scheduledAt || null;
  }, [allCampaigns]);

  // Enrich every customer with contacts, live status, lastSentAt, and nextScheduledAt
  const enrichedCustomers = useMemo(() => {
    const now = scheduleTick;
    return ws.customers.map((customer) => {
      const contacts = getUnifiedCustomerContacts(customer);
      const liveStatus = computeLiveCustomerStatus(customer);
      const candidate = candidateById.get(customer.id);
      const nexusEval = evaluateCustomerNexus(customer, ws.nexusStates);

      // Compute lastSentAt
      let lastSentAt: string | null = candidate?.lastSentAt || null;
      if (!lastSentAt) {
        const sentLogs = ws.emailLogs.filter((l) => {
          if (l.customerId !== customer.id) return false;
          if (l.deliveryStatus === "failed" || l.deliveryStatus === "canceled") return false;
          const ts = Date.parse(l.scheduledAt || l.sentAt);
          if (l.deliveryStatus === "scheduled" && Number.isFinite(ts) && ts > now) return false;
          return true;
        });
        const timestamps = [
          customer.lastRemindedAt,
          ...sentLogs.map((l) => l.scheduledAt || l.sentAt),
        ]
          .filter((v): v is string => Boolean(v))
          .filter((v) => {
            const ms = Date.parse(v);
            return Number.isFinite(ms) && ms <= now + 5000;
          })
          .sort((a, b) => Date.parse(b) - Date.parse(a));
        lastSentAt = timestamps[0] || null;
      }

      // Compute nextScheduledAt
      let nextScheduledAt: string | null = candidate?.nextScheduledAt || null;
      if (!nextScheduledAt) {
        const upcoming: string[] = [];
        for (const camp of ws.campaigns || []) {
          if (camp.status === "scheduled" && camp.scheduledAt && Date.parse(camp.scheduledAt) > now) {
            if (camp.recipients.some((r) => r.customerId === customer.id && r.status !== "failed" && r.status !== "canceled")) {
              upcoming.push(camp.scheduledAt);
            }
          }
        }
        for (const l of ws.emailLogs) {
          if (l.customerId === customer.id && l.deliveryStatus === "scheduled") {
            const t = l.scheduledAt || l.sentAt;
            if (t && Date.parse(t) > now) upcoming.push(t);
          }
        }
        upcoming.sort((a, b) => Date.parse(a) - Date.parse(b));
        nextScheduledAt = upcoming[0] || (candidate && autoCadenceIso ? autoCadenceIso : null);
      }

      return {
        customer,
        contacts,
        liveStatus,
        needsAction: Boolean(candidate),
        inNexus: nexusEval.status === "in_nexus",
        lastSentAt,
        nextScheduledAt,
      };
    });
  }, [ws.customers, ws.emailLogs, ws.campaigns, ws.nexusStates, candidateById, autoCadenceIso, scheduleTick]);

  // Flattened directory of ALL associated users connected to their customer
  const allAssociatedUsers = useMemo(() => {
    const rows: {
      contact: UnifiedContactItem;
      customer: EcmCustomer;
      liveStatus: EcmCustomerStatus;
      needsAction: boolean;
    }[] = [];
    for (const item of enrichedCustomers) {
      for (const contact of item.contacts) {
        rows.push({
          contact,
          customer: item.customer,
          liveStatus: item.liveStatus,
          needsAction: item.needsAction,
        });
      }
    }
    return rows;
  }, [enrichedCustomers]);

  // Contact summary metrics (no fake Active/Inactive status!)
  const contactStats = useMemo(() => {
    const total = allAssociatedUsers.length;
    const primary = allAssociatedUsers.filter((u) => u.contact.isPrimary).length;
    const additional = total - primary;
    const primaryPct = total > 0 ? Math.round((primary / total) * 100) : 0;
    const additionalPct = total > 0 ? Math.round((additional / total) * 100) : 0;
    return { total, primary, additional, primaryPct, additionalPct };
  }, [allAssociatedUsers]);

  // Donut chart segments (exact labels & colors from mockup)
  const scheduledCampaignsCount = useMemo(
    () => allCampaigns.filter((c) => c.status === "scheduled").length,
    [allCampaigns]
  );

  const donutSegments = useMemo(() => {
    const needsAction = remindCandidates.length;
    const scheduled = scheduledCampaignsCount;
    const emailsSent = ws.emailLogs.filter(
      (l) =>
        l.deliveryStatus === "sent" ||
        l.deliveryStatus === "delivered" ||
        l.deliveryStatus === "opened"
    ).length;
    const sum = Math.max(1, needsAction + scheduled + emailsSent);
    return [
      {
        key: "needs_action",
        label: "Needs Action",
        count: needsAction,
        pct: Math.round((needsAction / sum) * 100),
        color: "#c95438",
        note: "Accounts needing certificate follow-up",
      },
      {
        key: "scheduled",
        label: "Scheduled",
        count: scheduled,
        pct: Math.round((scheduled / sum) * 100),
        color: "#b4690e",
        note: "Upcoming scheduled reminder batches",
      },
      {
        key: "emails_sent",
        label: "Emails Sent",
        count: emailsSent,
        pct: Math.round((emailsSent / sum) * 100),
        color: "#2c5e3f",
        note: "Total reminder emails delivered",
      },
    ];
  }, [remindCandidates.length, scheduledCampaignsCount, ws.emailLogs]);

  const activeDonutSeg = donutSegments.find((s) => s.key === activeDonutKey) || null;

  // Available states & roles for dropdowns
  const availableStates = useMemo(() => {
    const set = new Set<string>();
    for (const c of ws.customers) {
      if (c.stateCode) set.add(c.stateCode.toUpperCase());
    }
    return Array.from(set).sort();
  }, [ws.customers]);

  const availableRoles = useMemo(() => {
    const set = new Set<string>();
    for (const u of allAssociatedUsers) {
      if (u.contact.role) set.add(u.contact.role);
    }
    return Array.from(set).sort();
  }, [allAssociatedUsers]);

  // Filtered & sorted Customers
  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = enrichedCustomers.filter((item) => {
      if (stateFilter !== "ALL" && item.customer.stateCode.toUpperCase() !== stateFilter) {
        return false;
      }
      if (statusFilter === "NEEDS_ACTION") {
        if (!item.needsAction) return false;
      } else if (statusFilter !== "ALL" && item.liveStatus !== statusFilter) {
        return false;
      }
      if (needsReminderOnly && !item.needsAction) return false;
      if (scheduledOnly && !item.nextScheduledAt) return false;
      if (multiUserOnly && item.contacts.length < 2) return false;
      if (q) {
        const contactHay = item.contacts
          .map((u) => `${u.name} ${u.email} ${u.role}`)
          .join(" ")
          .toLowerCase();
        const hay = `${item.customer.companyName} ${item.customer.contactEmail} ${item.customer.stateCode} ${contactHay}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      // Put Needs Action first when default, or purely alphabetical when toggled
      const cmp = a.customer.companyName.localeCompare(b.customer.companyName);
      return sortAsc ? cmp : -cmp;
    });
  }, [
    enrichedCustomers,
    searchQuery,
    stateFilter,
    statusFilter,
    needsReminderOnly,
    scheduledOnly,
    multiUserOnly,
    sortAsc,
  ]);

  const toggleUserSort = (key: "user" | "customer" | "state" | "status") => {
    setUsersPage(1);
    if (userSortKey === key) {
      setUserSortAsc((v) => !v);
    } else {
      setUserSortKey(key);
      setUserSortAsc(true);
    }
  };

  // Filtered & Sorted Users (for Users tab)
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allAssociatedUsers.filter((row) => {
      if (stateFilter !== "ALL" && row.customer.stateCode.toUpperCase() !== stateFilter) {
        return false;
      }
      if (roleFilter !== "ALL" && row.contact.role !== roleFilter) return false;
      if (needsReminderOnly && !row.needsAction) return false;
      if (q) {
        const hay = `${row.contact.name} ${row.contact.email} ${row.contact.role} ${row.customer.companyName} ${row.customer.stateCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    const dir = userSortAsc ? 1 : -1;
    return [...list].sort((a, b) => {
      if (userSortKey === "customer") {
        return dir * a.customer.companyName.localeCompare(b.customer.companyName);
      }
      if (userSortKey === "state") {
        return dir * (a.customer.stateCode || "").localeCompare(b.customer.stateCode || "");
      }
      if (userSortKey === "status") {
        return dir * getCertStatusMeta(a.liveStatus).label.localeCompare(getCertStatusMeta(b.liveStatus).label);
      }
      const aName = (a.contact.name || a.contact.email || "").toLowerCase();
      const bName = (b.contact.name || b.contact.email || "").toLowerCase();
      return dir * aName.localeCompare(bName);
    });
  }, [allAssociatedUsers, searchQuery, stateFilter, roleFilter, needsReminderOnly, userSortKey, userSortAsc]);

  // Pagination (Default 25 per page, next 25 on next page)
  const PAGE_SIZE = 25;
  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageCustomers = filteredCustomers.slice(pageStart, pageStart + PAGE_SIZE);

  const totalUserPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safeUsersPage = Math.min(usersPage, totalUserPages);
  const usersPageStart = (safeUsersPage - 1) * PAGE_SIZE;
  const pageUsers = filteredUsers.slice(usersPageStart, usersPageStart + PAGE_SIZE);

  const allPageSelected =
    pageCustomers.length > 0 &&
    pageCustomers.every((item) => selectedIds.includes(item.customer.id));

  const toggleSelectPage = () => {
    const pageIds = pageCustomers.map((i) => i.customer.id);
    if (allPageSelected) {
      const rem = new Set(pageIds);
      setSelectedIds((prev) => prev.filter((id) => !rem.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleExpand = (customerId: string) => {
    setExpandedIds((prev) => ({ ...prev, [customerId]: !prev[customerId] }));
  };

  const openInlineAddUser = (customerId: string) => {
    setExpandedIds((prev) => ({ ...prev, [customerId]: true }));
    setAddingUserForId(customerId);
    setNewUserName("");
    setNewUserEmail("");
    setNewUserRole("Finance");
    setAddUserError(null);
  };

  const handleSaveNewUser = (e: React.FormEvent, customer: EcmCustomer) => {
    e.preventDefault();
    setAddUserError(null);
    const trimmedName = newUserName.trim();
    const trimmedEmail = newUserEmail.trim().toLowerCase();
    if (!trimmedName) {
      setAddUserError("Enter the contact's full name.");
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setAddUserError("Enter a valid email address.");
      return;
    }
    const existing = getUnifiedCustomerContacts(customer);
    if (existing.some((u) => u.email.toLowerCase() === trimmedEmail)) {
      setAddUserError("That email is already associated with this customer.");
      return;
    }
    const existingExtra: EcmCustomerContact[] = existing
      .filter((u) => !u.isPrimary)
      .map(({ id, name, email, role, receivesReminders, assignedStates, source, addedAt }) => ({
        id,
        name,
        email,
        role,
        receivesReminders: receivesReminders !== false,
        ...(assignedStates && assignedStates.length > 0 ? { assignedStates } : {}),
        ...(source ? { source } : {}),
        ...(addedAt ? { addedAt } : {}),
      }));
    const activeReminderCount = existingExtra.filter((u) => u.receivesReminders !== false).length;
    const nextExtra: EcmCustomerContact[] = [
      ...existingExtra,
      {
        id: `usr_${Date.now()}`,
        name: trimmedName,
        email: trimmedEmail,
        role: newUserRole.trim() || "Finance",
        receivesReminders: activeReminderCount < 10,
        source: "manual",
        addedAt: new Date().toISOString(),
      },
    ];
    setAddingUserForId(null);
    setNewUserName("");
    setNewUserEmail("");
    setNewUserRole("Finance");
    setSyncingUserCustomerId(customer.id);
    void Promise.resolve(
      onUpdateAssociatedUsers(
        customer.id,
        nextExtra,
        deriveReminderCcEmails(nextExtra, customer.contactEmail)
      )
    ).finally(() => {
      setSyncingUserCustomerId((prev) => (prev === customer.id ? null : prev));
    });
  };

  const handleRemoveAssociatedUser = (customer: EcmCustomer, emailToRemove: string) => {
    if (typeof window !== "undefined") {
      const ok = window.confirm(`Remove ${emailToRemove} from ${customer.companyName}?`);
      if (!ok) return;
    }
    const targetLower = emailToRemove.toLowerCase();
    const existing = getUnifiedCustomerContacts(customer);
    const nextExtra: EcmCustomerContact[] = existing
      .filter((u) => !u.isPrimary && u.email.toLowerCase() !== targetLower)
      .map(({ id, name, email, role, receivesReminders, assignedStates, source, addedAt }) => ({
        id,
        name,
        email,
        role,
        receivesReminders: receivesReminders !== false,
        ...(assignedStates && assignedStates.length > 0 ? { assignedStates } : {}),
        ...(source ? { source } : {}),
        ...(addedAt ? { addedAt } : {}),
      }));
    setSyncingUserCustomerId(customer.id);
    void Promise.resolve(
      onUpdateAssociatedUsers(
        customer.id,
        nextExtra,
        deriveReminderCcEmails(nextExtra, customer.contactEmail)
      )
    ).finally(() => {
      setSyncingUserCustomerId((prev) => (prev === customer.id ? null : prev));
    });
  };

  // Donut SVG geometry
  const r = 52;
  const cx = 68;
  const cy = 68;
  const circ = 2 * Math.PI * r;
  const donutSum = Math.max(
    1,
    donutSegments.reduce((acc, s) => acc + s.count, 0)
  );
  let donutOffset = 0;

  const hasActiveQuickFilters = needsReminderOnly || scheduledOnly || multiUserOnly;
  const autoEnabled = ws.branding?.autoRemindersEnabled !== false;
  const autoDaysText = (ws.reminderDays?.length ? ws.reminderDays : [60, 30, 7]).join("/");

  return (
    <div className="ecm2-ar-page">
      {/* 1. Header Row (Exact Mockup Layout) */}
      <div className="ecm2-ar-header">
        <div className="ecm2-ar-header-left">
          <div className="ecm2-ar-bell-badge" aria-hidden="true">
            <Bell size={21} strokeWidth={2.1} />
          </div>
          <div className="ecm2-ar-title-col">
            <div className="ecm2-ar-title-line">
              <h1 className="ecm2-ar-title">Alerts &amp; Reminders</h1>
              <button
                type="button"
                className={`ecm2-ar-auto-pill ${autoEnabled ? "is-on" : "is-off"}`}
                onClick={onOpenAutoModal}
                title="Configure automatic renewal reminder schedule"
              >
                {autoEnabled ? `Auto: ${autoDaysText}d` : "Auto: Off"}
              </button>
            </div>
            <p className="ecm2-ar-subtitle">
              Track expiring certificates, automatic reminders, and renewal follow-ups in one place.
            </p>
          </div>
        </div>

        {(canSendEmails || canManageCustomers || canManageTeam) && (
          <button
            type="button"
            className="ecm2-ar-primary-cta"
            onClick={() => onOpenScheduleModal()}
          >
            <Mail size={15} />
            <span>
              Send &amp; Schedule Reminders
              {remindCandidates.length > 0 ? ` (${remindCandidates.length})` : ""}
            </span>
          </button>
        )}
      </div>

      {/* 2. Top Analytics Row: Overview Donut + 3 Contact Tiles (Left) | 30-Day Interactive Chart (Right) */}
      <div className="ecm2-ar-analytics-row">
        <div className="ecm2-ar-overview-card">
          {/* Interactive Donut + Legend */}
          <div
            className="ecm2-ar-donut-section"
            onMouseLeave={() => setHoveredDonutKey(null)}
          >
            <div className="ecm2-ar-donut-svg-wrap">
              <svg viewBox="0 0 136 136" className="ecm2-ar-donut-svg">
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke="#e4e6dc"
                  strokeWidth="20"
                />
                {donutSegments.map((seg) => {
                  if (seg.count <= 0) return null;
                  const frac = seg.count / donutSum;
                  const dash = Math.max(0, frac * circ - 2);
                  const dashArray = `${dash} ${circ}`;
                  const dashOffset = -donutOffset;
                  donutOffset += frac * circ;
                  const isAct = activeDonutKey === seg.key;
                  const dimmed = activeDonutKey !== null && !isAct;
                  return (
                    <circle
                      key={seg.key}
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={isAct ? "23" : "20"}
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      transform={`rotate(-90 ${cx} ${cy})`}
                      opacity={dimmed ? 0.35 : 1}
                      style={{
                        cursor: "pointer",
                        transition: "stroke-width 150ms ease, opacity 150ms ease",
                        outline: "none",
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`${seg.label}: ${seg.count} (${seg.pct}%)`}
                      onMouseEnter={() => setHoveredDonutKey(seg.key)}
                      onFocus={() => setHoveredDonutKey(seg.key)}
                      onBlur={() => setHoveredDonutKey(null)}
                      onClick={() => {
                        setPinnedDonutKey((prev) => (prev === seg.key ? null : seg.key));
                        if (seg.key === "needs_action") {
                          setActiveTab("customers");
                          setStatusFilter((prev) => (prev === "NEEDS_ACTION" ? "ALL" : "NEEDS_ACTION"));
                          setPage(1);
                        } else if (seg.key === "scheduled") {
                          setActiveTab("customers");
                          setScheduledOnly((prev) => !prev);
                          setPage(1);
                        }
                      }}
                    />
                  );
                })}
                <text
                  x={cx}
                  y={cy - 2}
                  textAnchor="middle"
                  fontSize="23"
                  fontWeight="800"
                  fill="#111a16"
                >
                  {activeDonutSeg ? activeDonutSeg.count : ws.customers.length}
                </text>
                <text
                  x={cx}
                  y={cy + 14}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="700"
                  fill={activeDonutSeg ? activeDonutSeg.color : "#556256"}
                >
                  {activeDonutSeg ? activeDonutSeg.label : "Customers"}
                </text>
                {activeDonutSeg && (
                  <text
                    x={cx}
                    y={cy + 27}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="#64748b"
                  >
                    {activeDonutSeg.pct}%
                  </text>
                )}
              </svg>

              {activeDonutSeg && (
                <div role="tooltip" className="ecm2-ar-donut-tooltip">
                  <strong>{activeDonutSeg.label}:</strong> {activeDonutSeg.count} (
                  {activeDonutSeg.pct}%) · {activeDonutSeg.note}
                </div>
              )}
            </div>

            <div className="ecm2-ar-donut-legend">
              {donutSegments.map((seg) => {
                const isAct = activeDonutKey === seg.key;
                return (
                  <button
                    key={seg.key}
                    type="button"
                    className={`ecm2-ar-legend-row ${isAct ? "is-active" : ""}`}
                    onMouseEnter={() => setHoveredDonutKey(seg.key)}
                    onFocus={() => setHoveredDonutKey(seg.key)}
                    onBlur={() => setHoveredDonutKey(null)}
                    onClick={() => {
                      setPinnedDonutKey((prev) => (prev === seg.key ? null : seg.key));
                      if (seg.key === "needs_action") {
                        setActiveTab("customers");
                        setStatusFilter((prev) =>
                          prev === "NEEDS_ACTION" ? "ALL" : "NEEDS_ACTION"
                        );
                        setPage(1);
                      } else if (seg.key === "scheduled") {
                        setActiveTab("customers");
                        setScheduledOnly((prev) => !prev);
                        setPage(1);
                      }
                    }}
                  >
                    <span className="ecm2-ar-legend-left">
                      <span
                        className="ecm2-ar-legend-dot"
                        style={{ background: seg.color }}
                      />
                      <span>{seg.label}</span>
                    </span>
                    <span className="ecm2-ar-legend-val">
                      <strong>{seg.count}</strong>{" "}
                      <span className="ecm2-ar-legend-pct">({seg.pct}%)</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="ecm2-ar-overview-divider" aria-hidden="true" />

          {/* 3 Contact Metric Tiles (No fake Active/Inactive status — real customer-connected contacts) */}
          <div className="ecm2-ar-metric-tiles">
            <button
              type="button"
              className="ecm2-ar-metric-tile"
              onClick={() => {
                setActiveTab("users");
                setRoleFilter("ALL");
                setUsersPage(1);
              }}
              title="View all associated contacts across customers"
            >
              <Users size={19} className="ecm2-ar-tile-icon is-blue" />
              <div className="ecm2-ar-tile-num">{contactStats.total}</div>
              <div className="ecm2-ar-tile-label">
                <span className="ecm2-ar-tile-txt-full">Total Users</span>
                <span className="ecm2-ar-tile-txt-short">Total Users</span>
                <span className="ecm2-ar-tile-sub">(Directory)</span>
              </div>
            </button>

            <button
              type="button"
              className="ecm2-ar-metric-tile"
              onClick={() => {
                setActiveTab("users");
                setRoleFilter("Primary Contact");
                setUsersPage(1);
              }}
              title="View primary customer contacts"
            >
              <CheckCircle2 size={19} className="ecm2-ar-tile-icon is-green" />
              <div className="ecm2-ar-tile-num">{contactStats.primary}</div>
              <div className="ecm2-ar-tile-label">
                <span className="ecm2-ar-tile-txt-full">Primary Contacts</span>
                <span className="ecm2-ar-tile-txt-short">Primary</span>
                <span className="ecm2-ar-tile-sub">({contactStats.primaryPct}%)</span>
              </div>
            </button>

            <button
              type="button"
              className="ecm2-ar-metric-tile"
              onClick={() => {
                setActiveTab("users");
                setRoleFilter("ALL");
                setUsersPage(1);
              }}
              title="View additional associated users"
            >
              <User size={19} className="ecm2-ar-tile-icon is-slate" />
              <div className="ecm2-ar-tile-num">{contactStats.additional}</div>
              <div className="ecm2-ar-tile-label">
                <span className="ecm2-ar-tile-txt-full">Additional Users</span>
                <span className="ecm2-ar-tile-txt-short">Additional</span>
                <span className="ecm2-ar-tile-sub">({contactStats.additionalPct}%)</span>
              </div>
            </button>
          </div>
        </div>

        {/* Interactive 30-Day Activity Chart */}
        <ReminderActivity30dChart emailLogs={ws.emailLogs} scheduleTick={scheduleTick} />
      </div>

      {/* 3. Tab + Search + Filter + View Density Bar */}
      <div className="ecm2-ar-toolbar">
        <div className="ecm2-ar-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "customers"}
            className={`ecm2-ar-tab ${activeTab === "customers" ? "is-active" : ""}`}
            onClick={() => {
              setActiveTab("customers");
              setPage(1);
            }}
          >
            <Building2 size={15} />
            <span>Customers</span>
            <span className="ecm2-ar-tab-badge">{ws.customers.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "users"}
            className={`ecm2-ar-tab ${activeTab === "users" ? "is-active" : ""}`}
            onClick={() => {
              setActiveTab("users");
              setUsersPage(1);
            }}
          >
            <Users size={15} />
            <span>Users</span>
            <span className="ecm2-ar-tab-badge">{contactStats.total}</span>
          </button>
        </div>

        <div className="ecm2-ar-controls">
          <div className="ecm2-ar-search">
            <Search size={14} className="ecm2-ar-search-icon" />
            <input
              type="text"
              placeholder={
                activeTab === "customers"
                  ? "Search customers..."
                  : "Search users, email, role, or customer..."
              }
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
                setUsersPage(1);
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="ecm2-ar-search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setSearchQuery("");
                  setPage(1);
                  setUsersPage(1);
                }}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <select
            className="ecm2-ar-select"
            aria-label="Filter by state"
            value={stateFilter}
            onChange={(e) => {
              setStateFilter(e.target.value);
              setPage(1);
              setUsersPage(1);
            }}
          >
            <option value="ALL">All States</option>
            {availableStates.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {activeTab === "customers" ? (
            <select
              className="ecm2-ar-select"
              aria-label="Filter by certificate status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">All Statuses</option>
              <option value="NEEDS_ACTION">Needs Action ({remindCandidates.length})</option>
              <option value="missing">Missing Certificate</option>
              <option value="expired">Expired</option>
              <option value="expiring_soon">Expiring Soon</option>
              <option value="needs_fix">Needs Fix</option>
              <option value="pending_review">Pending Review</option>
              <option value="valid">Valid</option>
            </select>
          ) : (
            <select
              className="ecm2-ar-select"
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value);
                setUsersPage(1);
              }}
            >
              <option value="ALL">All Roles</option>
              {availableRoles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            className={`ecm2-ar-icon-btn ${quickFilterOpen || hasActiveQuickFilters ? "is-active" : ""}`}
            aria-label="Toggle quick filters"
            title="Quick filters"
            onClick={() => setQuickFilterOpen((v) => !v)}
          >
            <Filter size={15} />
          </button>

          <div className="ecm2-ar-view-toggle" role="group" aria-label="Row density">
            <button
              type="button"
              className={density === "comfortable" ? "is-active" : ""}
              title="Comfortable view"
              aria-label="Comfortable view"
              onClick={() => {
                setDensity("comfortable");
                setPage(1);
                setUsersPage(1);
              }}
            >
              <LayoutList size={15} />
            </button>
            <button
              type="button"
              className={density === "compact" ? "is-active" : ""}
              title="Compact view"
              aria-label="Compact view"
              onClick={() => {
                setDensity("compact");
                setPage(1);
                setUsersPage(1);
              }}
            >
              <List size={15} />
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Quick Filter Strip */}
      {quickFilterOpen && (
        <div className="ecm2-ar-quick-strip">
          <button
            type="button"
            className={`ecm2-ar-quick-chip ${needsReminderOnly ? "is-active" : ""}`}
            onClick={() => {
              setNeedsReminderOnly((v) => !v);
              setPage(1);
              setUsersPage(1);
            }}
          >
            Needs Reminder Only
          </button>
          {activeTab === "customers" && (
            <>
              <button
                type="button"
                className={`ecm2-ar-quick-chip ${scheduledOnly ? "is-active" : ""}`}
                onClick={() => {
                  setScheduledOnly((v) => !v);
                  setPage(1);
                }}
              >
                Has Next Reminder
              </button>
              <button
                type="button"
                className={`ecm2-ar-quick-chip ${multiUserOnly ? "is-active" : ""}`}
                onClick={() => {
                  setMultiUserOnly((v) => !v);
                  setPage(1);
                }}
              >
                Multi-User Accounts (2+)
              </button>
            </>
          )}
          {(hasActiveQuickFilters ||
            stateFilter !== "ALL" ||
            statusFilter !== "ALL" ||
            roleFilter !== "ALL" ||
            searchQuery) && (
            <button
              type="button"
              className="ecm2-ar-quick-reset"
              onClick={() => {
                setNeedsReminderOnly(false);
                setScheduledOnly(false);
                setMultiUserOnly(false);
                setStateFilter("ALL");
                setStatusFilter("ALL");
                setRoleFilter("ALL");
                setSearchQuery("");
                setPage(1);
                setUsersPage(1);
              }}
            >
              Reset all filters
            </button>
          )}
        </div>
      )}

      {/* 4. Main Customers / Users Table Card */}
      {activeTab === "customers" ? (
        <section className={`ecm2-ar-table-card ${density === "compact" ? "is-compact" : ""}`}>
          {selectedIds.length > 0 && (
            <div className="ecm2-ar-bulk-bar">
              <span>
                <strong>{selectedIds.length}</strong>{" "}
                {selectedIds.length === 1 ? "customer" : "customers"} selected
              </span>
              <div className="ecm2-ar-bulk-acts">
                {canSendEmails && (
                  <button
                    type="button"
                    className="ecm2-ar-bulk-send"
                    onClick={() => {
                      onOpenScheduleModal(selectedIds);
                    }}
                  >
                    <Mail size={13} /> Send / Schedule Selected
                  </button>
                )}
                <button
                  type="button"
                  className="ecm2-ar-bulk-clear"
                  onClick={() => setSelectedIds([])}
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          <div className="ecm2-ar-table-wrap">
            {filteredCustomers.length === 0 ? (
              <div className="ecm2-ar-empty-state">
                <strong>No customers match your current filters</strong>
                <p>Try clearing your search or status filter to view all customers.</p>
                <button
                  type="button"
                  className="ecm2-ar-bulk-clear"
                  style={{ marginTop: "10px" }}
                  onClick={() => {
                    setSearchQuery("");
                    setStateFilter("ALL");
                    setStatusFilter("ALL");
                    setRoleFilter("ALL");
                    setNeedsReminderOnly(false);
                    setPage(1);
                  }}
                >
                  Reset All Filters
                </button>
              </div>
            ) : (
              <table className="ecm2-ar-table">
                <thead>
                  <tr>
                    <th style={{ width: "36px" }}>
                      <input
                        type="checkbox"
                        aria-label="Select all customers on this page"
                        checked={allPageSelected}
                        onChange={toggleSelectPage}
                      />
                    </th>
                    <th style={{ width: "30px" }} aria-label="Expand row" />
                    <th>
                      <button
                        type="button"
                        className="ecm2-ar-sort-btn"
                        onClick={() => setSortAsc((v) => !v)}
                      >
                        <span>Customer</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th>State</th>
                    <th>Users</th>
                    <th>Certificate Status</th>
                    <th>Last Sent</th>
                    <th>Next Reminder</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageCustomers.map((item, rowIdx) => {
                    const { customer, contacts, liveStatus, lastSentAt, nextScheduledAt } = item;
                    const isExpanded = Boolean(expandedIds[customer.id]);
                    const isSelected = selectedIds.includes(customer.id);
                    const statusMeta = getCertStatusMeta(liveStatus);
                    const isAddingHere = addingUserForId === customer.id;

                    return (
                      <React.Fragment key={customer.id}>
                        <tr className={`ecm2-ar-row ${isExpanded ? "is-expanded" : ""}`}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select ${customer.companyName}`}
                              checked={isSelected}
                              onChange={() => toggleSelectOne(customer.id)}
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="ecm2-ar-expand-btn"
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded
                                  ? `Collapse associated users for ${customer.companyName}`
                                  : `Expand associated users for ${customer.companyName}`
                              }
                              onClick={() => toggleExpand(customer.id)}
                            >
                              {isExpanded ? (
                                <ChevronDown size={15} />
                              ) : (
                                <ChevronRight size={15} />
                              )}
                            </button>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="ecm2-ar-cust-link"
                              onClick={() => onOpenCustomerDrawer(customer.id, "details")}
                            >
                              <span className="ecm2-ar-cust-name">{customer.companyName}</span>
                              <span className="ecm2-ar-cust-email">{customer.contactEmail}</span>
                            </button>
                          </td>
                          <td>
                            <span className="ecm2-ar-state-pill">{customer.stateCode || "US"}</span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`ecm2-ar-users-pill ${isExpanded ? "is-open" : ""}`}
                              onClick={() => toggleExpand(customer.id)}
                              title="Show or hide associated users"
                            >
                              <Users size={12} />
                              <span>
                                {contacts.length} {contacts.length === 1 ? "user" : "users"}
                              </span>
                            </button>
                          </td>
                          <td>
                            <span className={`ecm2-ar-status-pill tone-${statusMeta.tone}`}>
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="ecm2-ar-sent-cell">
                            {lastSentAt ? (
                              <>
                                <span className="ecm2-ar-sent-prefix">Sent:</span>{" "}
                                {formatSentStamp(lastSentAt)}
                              </>
                            ) : (
                              <span className="ecm2-ar-muted">Never sent</span>
                            )}
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`ecm2-ar-next-pill ${nextScheduledAt ? "has-date" : ""}`}
                              onClick={() => onOpenScheduleModal([customer.id])}
                              title={
                                nextScheduledAt
                                  ? "Click to reschedule reminder"
                                  : "Schedule a reminder for this customer"
                              }
                            >
                              <Calendar size={12} />
                              <span>
                                {nextScheduledAt ? formatShortDate(nextScheduledAt) : "Schedule"}
                              </span>
                            </button>
                          </td>
                          <td>
                            <div className="ecm2-ar-row-acts">
                              {canSendEmails && (
                                <button
                                  type="button"
                                  className="ecm2-ar-send-btn"
                                  onClick={() => {
                                    const lastMs = customer.lastRemindedAt ? Date.parse(customer.lastRemindedAt) : NaN;
                                    if (Number.isFinite(lastMs) && Date.now() - lastMs < 24 * 60 * 60 * 1000) {
                                      if (!window.confirm(`A reminder was already sent to ${customer.companyName} within the last 24 hours. Send another one now?`)) {
                                        return;
                                      }
                                    }
                                    onSendReminder(customer);
                                  }}
                                  title={`Send reminder email to ${customer.companyName}`}
                                >
                                  <Mail size={12} />
                                  <span>Send</span>
                                </button>
                              )}
                              {canSendEmails && (
                                <button
                                  type="button"
                                  className="ecm2-ar-act-icon"
                                  onClick={() => onOpenScheduleModal([customer.id])}
                                  title={`Schedule reminder for ${customer.companyName}`}
                                  aria-label={`Schedule reminder for ${customer.companyName}`}
                                >
                                  <Calendar size={13} />
                                </button>
                              )}
                              <div className="ecm2-ar-menu-wrap" data-ecm-ar-menu>
                                <button
                                  type="button"
                                  className="ecm2-ar-act-icon"
                                  aria-label={`More actions for ${customer.companyName}`}
                                  aria-expanded={openMenuCustomerId === customer.id}
                                  onClick={() =>
                                    setOpenMenuCustomerId((prev) =>
                                      prev === customer.id ? null : customer.id
                                    )
                                  }
                                >
                                  <MoreHorizontal size={14} />
                                </button>
                                {openMenuCustomerId === customer.id && (
                                  <div
                                    className="ecm2-ar-dropdown"
                                    style={
                                      pageCustomers.length >= 3 && rowIdx >= pageCustomers.length - 2
                                        ? { bottom: "32px", top: "auto", zIndex: 60 }
                                        : { zIndex: 60 }
                                    }
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onOpenCustomerDrawer(customer.id, "details");
                                        setOpenMenuCustomerId(null);
                                      }}
                                    >
                                      <Eye size={13} /> View Customer Details
                                    </button>
                                    {canManageCustomers && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          openInlineAddUser(customer.id);
                                          setOpenMenuCustomerId(null);
                                        }}
                                      >
                                        <Plus size={13} /> Add Associated User
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onOpenCustomerDrawer(customer.id, "review");
                                        setOpenMenuCustomerId(null);
                                      }}
                                    >
                                      <Search size={13} /> Review Certificate
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onCopyPortalLink(customer);
                                        setOpenMenuCustomerId(null);
                                      }}
                                    >
                                      <Copy size={13} /> Copy Portal Link
                                    </button>
                                    {canManageCustomers && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onEditCustomer(customer);
                                          setOpenMenuCustomerId(null);
                                        }}
                                      >
                                        <Pencil size={13} /> Edit Customer
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>

                        {/* Expanded Associated Users Panel (Connected to Customer — NO Status, NO Last Login) */}
                        {isExpanded && (
                          <tr className="ecm2-ar-expand-row">
                            <td colSpan={9}>
                              <div className="ecm2-ar-assoc-panel">
                                <div className="ecm2-ar-assoc-head">
                                  <strong>Associated Users ({contacts.length})</strong>
                                  {canManageCustomers && (
                                    <button
                                      type="button"
                                      className="ecm2-ar-assoc-add-btn"
                                      onClick={() => {
                                        if (isAddingHere) {
                                          setAddingUserForId(null);
                                        } else {
                                          openInlineAddUser(customer.id);
                                        }
                                      }}
                                    >
                                      <Plus size={13} /> Add User
                                    </button>
                                  )}
                                </div>

                                {isAddingHere && (
                                  <form
                                    className="ecm2-ar-assoc-form"
                                    onSubmit={(e) => handleSaveNewUser(e, customer)}
                                  >
                                    <div className="ecm2-ar-assoc-form-grid">
                                      <input
                                        type="text"
                                        placeholder="Full name (e.g. Lisa Park)"
                                        value={newUserName}
                                        onChange={(e) => setNewUserName(e.target.value)}
                                        autoFocus={allowDesktopAutoFocus()}
                                      />
                                      <input
                                        type="email"
                                        placeholder="Email (e.g. lisa@company.com)"
                                        value={newUserEmail}
                                        onChange={(e) => setNewUserEmail(e.target.value)}
                                      />
                                      <select
                                        aria-label="User role"
                                        value={newUserRole}
                                        onChange={(e) => setNewUserRole(e.target.value)}
                                      >
                                        {ROLE_OPTIONS.map((roleOpt) => (
                                          <option key={roleOpt} value={roleOpt}>
                                            {roleOpt}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                    {addUserError && (
                                      <div className="ecm2-ar-assoc-err">{addUserError}</div>
                                    )}
                                    <div className="ecm2-ar-assoc-form-acts">
                                      <button
                                        type="button"
                                        className="ecm2-ar-assoc-cancel"
                                        onClick={() => setAddingUserForId(null)}
                                      >
                                        Cancel
                                      </button>
                                      <button type="submit" className="ecm2-ar-assoc-save">
                                        Save User
                                      </button>
                                    </div>
                                  </form>
                                )}

                                <table className="ecm2-ar-assoc-table">
                                  <thead>
                                    <tr>
                                      <th>User</th>
                                      <th>Email</th>
                                      <th>Role</th>
                                      <th style={{ textAlign: "right", width: "120px" }}>Action</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {contacts.map((u) => (
                                      <tr key={u.id}>
                                        <td>
                                          <div className="ecm2-ar-assoc-user-cell">
                                            <span className="ecm2-ar-assoc-avatar">
                                              {getInitials(u.name, u.email)}
                                            </span>
                                            <span className="ecm2-ar-assoc-name">{u.name}</span>
                                            {u.isPrimary && (
                                              <span className="ecm2-ar-primary-tag">Primary</span>
                                            )}
                                          </div>
                                        </td>
                                        <td className="ecm2-ar-assoc-email">{u.email}</td>
                                        <td className="ecm2-ar-assoc-role">{u.role}</td>
                                        <td>
                                          <div className="ecm2-ar-assoc-row-acts">
                                            {canSendEmails && (
                                              <button
                                                type="button"
                                                className="ecm2-ar-mini-send"
                                                disabled={syncingUserCustomerId === customer.id}
                                                title={`Send reminder directly to ${u.name}`}
                                                onClick={() =>
                                                  onSendReminder(customer, {
                                                    to: u.email,
                                                    cc: [],
                                                  })
                                                }
                                              >
                                                <Mail size={11} /> {syncingUserCustomerId === customer.id ? "Saving..." : "Send"}
                                              </button>
                                            )}
                                            {!u.isPrimary && canManageCustomers && (
                                              <button
                                                type="button"
                                                className="ecm2-ar-assoc-del"
                                                title={`Remove ${u.name} from ${customer.companyName}`}
                                                aria-label={`Remove ${u.name}`}
                                                onClick={() =>
                                                  handleRemoveAssociatedUser(customer, u.email)
                                                }
                                              >
                                                <Trash2 size={13} />
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination Footer */}
          {filteredCustomers.length > 0 && (
            <div className="ecm2-ar-pagination">
              <span className="ecm2-ar-page-info">
                Showing {pageStart + 1}–
                {Math.min(pageStart + PAGE_SIZE, filteredCustomers.length)} of{" "}
                {filteredCustomers.length}{" "}
                {filteredCustomers.length === 1 ? "customer" : "customers"}
              </span>
              <div className="ecm2-ar-page-nums">
                <button
                  type="button"
                  className="ecm2-ar-page-btn"
                  aria-label="Previous page"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                </button>
                {buildPageNumbers(safePage, totalPages).map((pg, i) =>
                  pg === "..." ? (
                    <span key={`el-${i}`} className="ecm2-ar-page-ellipsis">
                      …
                    </span>
                  ) : (
                    <button
                      key={pg}
                      type="button"
                      className={`ecm2-ar-page-btn ${safePage === pg ? "is-active" : ""}`}
                      onClick={() => setPage(pg)}
                    >
                      {pg}
                    </button>
                  )
                )}
                <button
                  type="button"
                  className="ecm2-ar-page-btn"
                  aria-label="Next page"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        /* Users Tab (Connected to Customers — NO Status, NO Last Login) */
        <section className={`ecm2-ar-table-card ${density === "compact" ? "is-compact" : ""}`}>
          <div className="ecm2-ar-table-wrap">
            {filteredUsers.length === 0 ? (
              <div className="ecm2-ar-empty-state">
                <strong>No associated users match your filters</strong>
                <p>Try clearing your search or role filter to view all customer contacts.</p>
              </div>
            ) : (
              <table className="ecm2-ar-table">
                <thead>
                  <tr>
                    <th>
                      <button type="button" className="ecm2-ar-sort-btn" onClick={() => toggleUserSort("user")}>
                        <span>User</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>
                      <button type="button" className="ecm2-ar-sort-btn" onClick={() => toggleUserSort("customer")}>
                        <span>Customer</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="ecm2-ar-sort-btn" onClick={() => toggleUserSort("state")}>
                        <span>State</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th>
                      <button type="button" className="ecm2-ar-sort-btn" onClick={() => toggleUserSort("status")}>
                        <span>Certificate Status</span>
                        <ArrowUpDown size={12} />
                      </button>
                    </th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageUsers.map(({ contact, customer, liveStatus }) => {
                    const statusMeta = getCertStatusMeta(liveStatus);
                    return (
                      <tr key={`${customer.id}_${contact.id}`} className="ecm2-ar-row">
                        <td>
                          <div className="ecm2-ar-assoc-user-cell">
                            <span className="ecm2-ar-assoc-avatar">
                              {getInitials(contact.name, contact.email)}
                            </span>
                            <span className="ecm2-ar-assoc-name">{contact.name}</span>
                            {contact.isPrimary && (
                              <span className="ecm2-ar-primary-tag">Primary</span>
                            )}
                          </div>
                        </td>
                        <td className="ecm2-ar-assoc-email">{contact.email}</td>
                        <td className="ecm2-ar-assoc-role">{contact.role}</td>
                        <td>
                          <button
                            type="button"
                            className="ecm2-ar-cust-link"
                            onClick={() => onOpenCustomerDrawer(customer.id, "details")}
                          >
                            <span className="ecm2-ar-cust-name">{customer.companyName}</span>
                          </button>
                        </td>
                        <td>
                          <span className="ecm2-ar-state-pill">{customer.stateCode || "US"}</span>
                        </td>
                        <td>
                          <span className={`ecm2-ar-status-pill tone-${statusMeta.tone}`}>
                            {statusMeta.label}
                          </span>
                        </td>
                        <td>
                          <div className="ecm2-ar-row-acts">
                            {canSendEmails && (
                              <button
                                type="button"
                                className="ecm2-ar-send-btn"
                                disabled={syncingUserCustomerId === customer.id}
                                onClick={() =>
                                  onSendReminder(customer, { to: contact.email, cc: [] })
                                }
                              >
                                <Mail size={12} />
                                <span>{syncingUserCustomerId === customer.id ? "Saving..." : "Send"}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="ecm2-ar-act-icon"
                              title={`Open ${customer.companyName} details`}
                              aria-label={`Open ${customer.companyName} details`}
                              onClick={() => onOpenCustomerDrawer(customer.id, "details")}
                            >
                              <Eye size={13} />
                            </button>
                            {!contact.isPrimary && canManageCustomers && (
                              <button
                                type="button"
                                className="ecm2-ar-assoc-del"
                                title={`Remove ${contact.name} from ${customer.companyName}`}
                                aria-label={`Remove ${contact.name}`}
                                onClick={() =>
                                  handleRemoveAssociatedUser(customer, contact.email)
                                }
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {filteredUsers.length > 0 && (
            <div className="ecm2-ar-pagination">
              <span className="ecm2-ar-page-info">
                Showing {usersPageStart + 1}–
                {Math.min(usersPageStart + PAGE_SIZE, filteredUsers.length)} of{" "}
                {filteredUsers.length} {filteredUsers.length === 1 ? "user" : "users"}
              </span>
              <div className="ecm2-ar-page-nums">
                <button
                  type="button"
                  className="ecm2-ar-page-btn"
                  aria-label="Previous page"
                  disabled={safeUsersPage <= 1}
                  onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft size={14} />
                </button>
                {buildPageNumbers(safeUsersPage, totalUserPages).map((pg, i) =>
                  pg === "..." ? (
                    <span key={`uel-${i}`} className="ecm2-ar-page-ellipsis">
                      …
                    </span>
                  ) : (
                    <button
                      key={pg}
                      type="button"
                      className={`ecm2-ar-page-btn ${safeUsersPage === pg ? "is-active" : ""}`}
                      onClick={() => setUsersPage(pg)}
                    >
                      {pg}
                    </button>
                  )
                )}
                <button
                  type="button"
                  className="ecm2-ar-page-btn"
                  aria-label="Next page"
                  disabled={safeUsersPage >= totalUserPages}
                  onClick={() => setUsersPage((p) => Math.min(totalUserPages, p + 1))}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 5. Synced Campaigns & Scheduled Batches + Recent Email Delivery Log */}
      <div className="ecm2-ar-sync-grid">
        <section className="ecm2-ar-sync-card">
          <div className="ecm2-ar-sync-head">
            <h2>
              <Calendar size={15} color="#2c5e3f" /> Campaigns &amp; Scheduled Batches
            </h2>
            <span className="ecm2-ar-sync-count">{allCampaigns.length}</span>
          </div>
          <div className="ecm2-ar-sync-list">
            {allCampaigns.length === 0 ? (
              <div className="ecm2-ar-sync-empty">
                No reminder batches scheduled yet. Use &ldquo;Send &amp; Schedule Reminders&rdquo; above to create one.
              </div>
            ) : (
              (showAllCampaigns ? allCampaigns : allCampaigns.slice(0, 12)).map((camp) => (
                <button
                  key={camp.id}
                  type="button"
                  className="ecm2-ar-sync-row"
                  onClick={() => onSelectCampaign(camp)}
                >
                  <div className="ecm2-ar-sync-main">
                    <span className="ecm2-ar-sync-title">{camp.name}</span>
                    <span className="ecm2-ar-sync-sub">
                      {camp.totalRecipients} {camp.totalRecipients === 1 ? "recipient" : "recipients"}
                      {camp.sentCount > 0 ? ` · ${camp.sentCount} sent` : ""}
                      {camp.failedCount > 0 ? ` · ${camp.failedCount} failed` : ""}
                    </span>
                  </div>
                  <div className="ecm2-ar-sync-meta">
                    <span
                      className={
                        camp.status === "succeeded"
                          ? "ecm2-badge-sage"
                          : camp.status === "failed" || camp.status === "canceled"
                            ? "ecm2-badge-red"
                            : "ecm2-badge-amber"
                      }
                    >
                      {camp.status === "scheduled"
                        ? "Scheduled"
                        : camp.status === "running"
                          ? "Running"
                          : camp.status === "failed"
                            ? "Failed"
                            : camp.status === "canceled"
                              ? "Canceled"
                              : "Completed"}
                    </span>
                    <span className="ecm2-ar-sync-time">
                      {fmtShortTime(camp.scheduledAt || camp.completedAt || camp.createdAt)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
          {allCampaigns.length > 12 && (
            <div style={{ padding: "8px 12px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "center" }}>
              <button
                type="button"
                className="ecm2-ar-bulk-clear"
                onClick={() => setShowAllCampaigns((v) => !v)}
              >
                {showAllCampaigns ? "Show recent 12" : `View all (${allCampaigns.length})`}
              </button>
            </div>
          )}
        </section>

        <section className="ecm2-ar-sync-card">
          <div className="ecm2-ar-sync-head">
            <h2>
              <Mail size={15} color="#2c5e3f" /> Email Delivery Log
            </h2>
            <span className="ecm2-ar-sync-count">{ws.emailLogs.length}</span>
          </div>
          <div className="ecm2-ar-sync-list">
            {ws.emailLogs.length === 0 ? (
              <div className="ecm2-ar-sync-empty">
                No emails sent yet. Sent and scheduled reminders appear here automatically.
              </div>
            ) : (
              (showAllEmailLogs ? ws.emailLogs : ws.emailLogs.slice(0, 15)).map((log) => (
                <button
                  key={log.id}
                  type="button"
                  className="ecm2-ar-sync-row"
                  onClick={() => onPreviewEmail(log)}
                >
                  <div className="ecm2-ar-sync-main">
                    <span className="ecm2-ar-sync-title">
                      {log.recipientCompany || log.recipientEmail}
                    </span>
                    <span className="ecm2-ar-sync-sub">
                      {log.subject || log.recipientEmail}
                    </span>
                  </div>
                  <div className="ecm2-ar-sync-meta">
                    <span
                      className={
                        log.deliveryStatus === "failed" || log.deliveryStatus === "canceled"
                          ? "ecm2-badge-red"
                          : log.deliveryStatus === "scheduled"
                            ? "ecm2-badge-amber"
                            : "ecm2-badge-sage"
                      }
                    >
                      {log.deliveryStatus === "scheduled"
                        ? "Scheduled"
                        : log.deliveryStatus === "failed"
                          ? "Failed"
                          : log.deliveryStatus === "canceled"
                            ? "Canceled"
                            : "Sent"}
                    </span>
                    <span className="ecm2-ar-sync-time">
                      {fmtShortTime(log.scheduledAt || log.sentAt)}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
          {ws.emailLogs.length > 15 && (
            <div style={{ padding: "8px 12px", borderTop: "1px solid #e2e8f0", display: "flex", justifyContent: "center" }}>
              <button
                type="button"
                className="ecm2-ar-bulk-clear"
                onClick={() => setShowAllEmailLogs((v) => !v)}
              >
                {showAllEmailLogs ? "Show recent 15" : `View all (${ws.emailLogs.length})`}
              </button>
            </div>
          )}
        </section>
      </div>

    </div>
  );
}
