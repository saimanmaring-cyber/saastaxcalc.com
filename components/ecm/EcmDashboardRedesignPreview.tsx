"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  Users,
  FileText,
  ShieldCheck,
  Calculator,
  Settings,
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
  X,
  Menu,
  Building2,
  Sparkles,
  FileSpreadsheet,
  FileUp,
  FolderArchive,
} from "lucide-react";
import usStatesMapRaw from "@/data/us_states_map.json";
import "@/components/ecm/EcmDashboardRedesign.css";

interface StateShape {
  code: string;
  name: string;
  d: string;
  lx: number;
  ly: number;
}

const US_STATE_SHAPES: StateShape[] = usStatesMapRaw as StateShape[];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type CustomerStatus =
  | "valid"
  | "expiring_soon"
  | "pending_review"
  | "expired"
  | "needs_fix"
  | "missing";

type ExposureTier = "high" | "medium" | "low";
type PreviewDatasetMode = "demo" | "worst_case" | "empty";

interface DemoCustomer {
  id: string;
  companyName: string;
  contactEmail: string;
  stateCode: string;
  additionalStates?: string[];
  formNumber: string;
  exemptionType: string;
  status: CustomerStatus;
  expirationDate?: string;
  lastActivity: string;
  createdAt: string;
  certificateCount: number;
  taxId?: string;
  inNexus: boolean;
}

const EXPOSURE_MAP_FILL: Record<ExposureTier | "base_low", string> = {
  high: "#f28b82",
  medium: "#fcd368",
  low: "#93c5fd",
  base_low: "#c8dff8",
};

const EXPOSURE_MAP_HOVER: Record<ExposureTier | "base_low", string> = {
  high: "#e26a61",
  medium: "#f2be35",
  low: "#60a5fa",
  base_low: "#9ec5f8",
};

function addDaysIso(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function fmtDateShort(dateStr?: string): string {
  if (!dateStr) return "—";
  const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function daysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(`${dateStr}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function buildDemoCustomers(): DemoCustomer[] {
  return [
    {
      id: "cust-1",
      companyName: "Northstar Logistics Inc.",
      contactEmail: "ap@northstarlogistics.com",
      stateCode: "CA",
      additionalStates: ["WA", "OR"],
      formNumber: "CDTFA-230 (Resale)",
      exemptionType: "Resale",
      status: "missing",
      lastActivity: addDaysIso(-2),
      createdAt: addDaysIso(-120),
      certificateCount: 0,
      inNexus: true,
    },
    {
      id: "cust-2",
      companyName: "Redwood Industrial Supply",
      contactEmail: "tax@redwoodindustrial.io",
      stateCode: "TX",
      formNumber: "01-339 (Resale)",
      exemptionType: "Resale",
      status: "expired",
      expirationDate: addDaysIso(-19),
      lastActivity: addDaysIso(-5),
      createdAt: addDaysIso(-260),
      certificateCount: 1,
      taxId: "TX-3204918821",
      inNexus: true,
    },
    {
      id: "cust-3",
      companyName: "Harborview Health Systems",
      contactEmail: "compliance@harborviewhealth.org",
      stateCode: "NY",
      additionalStates: ["NJ"],
      formNumber: "ST-119.1 (Exempt Org)",
      exemptionType: "Exempt Org",
      status: "needs_fix",
      expirationDate: addDaysIso(240),
      lastActivity: addDaysIso(-1),
      createdAt: addDaysIso(-90),
      certificateCount: 1,
      taxId: "NY-EX-882910",
      inNexus: true,
    },
    {
      id: "cust-4",
      companyName: "Summit Cloud Manufacturing",
      contactEmail: "finance@summitcloudmfg.com",
      stateCode: "FL",
      formNumber: "DR-13 (Resale)",
      exemptionType: "Resale",
      status: "expiring_soon",
      expirationDate: addDaysIso(14),
      lastActivity: addDaysIso(-4),
      createdAt: addDaysIso(-310),
      certificateCount: 1,
      taxId: "FL-78-8019442102",
      inNexus: true,
    },
    {
      id: "cust-5",
      companyName: "BluePeak SaaS Partners",
      contactEmail: "billing@bluepeaksaas.com",
      stateCode: "CA",
      formNumber: "CDTFA-230 (Resale)",
      exemptionType: "Resale",
      status: "expired",
      expirationDate: addDaysIso(-8),
      lastActivity: addDaysIso(-6),
      createdAt: addDaysIso(-210),
      certificateCount: 1,
      taxId: "CA-SR-FH-209114",
      inNexus: true,
    },
    {
      id: "cust-6",
      companyName: "Cascade Biotech Labs",
      contactEmail: "procurement@cascadebiotech.com",
      stateCode: "WA",
      formNumber: "Reseller Permit",
      exemptionType: "R&D",
      status: "pending_review",
      expirationDate: addDaysIso(340),
      lastActivity: addDaysIso(-1),
      createdAt: addDaysIso(-45),
      certificateCount: 1,
      taxId: "WA-604-912-331",
      inNexus: true,
    },
    {
      id: "cust-7",
      companyName: "Vanguard Retail Group",
      contactEmail: "taxops@vanguardretail.com",
      stateCode: "IL",
      formNumber: "CRT-61 (Resale)",
      exemptionType: "Resale",
      status: "valid",
      expirationDate: addDaysIso(420),
      lastActivity: addDaysIso(-11),
      createdAt: addDaysIso(-290),
      certificateCount: 2,
      taxId: "IL-4419-8821",
      inNexus: true,
    },
    {
      id: "cust-8",
      companyName: "Civic Horizon Foundation",
      contactEmail: "accounts@civichorizon.org",
      stateCode: "MA",
      formNumber: "ST-2 (Exempt Org)",
      exemptionType: "Exempt Org",
      status: "valid",
      expirationDate: addDaysIso(510),
      lastActivity: addDaysIso(-18),
      createdAt: addDaysIso(-180),
      certificateCount: 1,
      taxId: "MA-E04-291033",
      inNexus: true,
    },
    {
      id: "cust-9",
      companyName: "Meridian Robotics Corp.",
      contactEmail: "finance@meridianrobotics.io",
      stateCode: "TX",
      formNumber: "01-339 (Resale)",
      exemptionType: "Resale",
      status: "valid",
      expirationDate: addDaysIso(390),
      lastActivity: addDaysIso(-9),
      createdAt: addDaysIso(-140),
      certificateCount: 2,
      taxId: "TX-1920448112",
      inNexus: true,
    },
  ];
}

function buildWorstCaseCustomers(): DemoCustomer[] {
  return [
    {
      id: "wc-1",
      companyName:
        "International Consolidated Cloud Infrastructure & Enterprise Software Holdings LLC",
      contactEmail:
        "accounts-payable-north-america-indirect-tax-compliance@consolidated-cloud-enterprise-holdings.example.com",
      stateCode: "CA",
      additionalStates: ["TX", "NY", "FL", "WA", "IL", "MA"],
      formNumber: "MTC Uniform Sales & Use Tax Multijurisdiction Certificate (Resale)",
      exemptionType: "Resale",
      status: "missing",
      lastActivity: addDaysIso(-1),
      createdAt: addDaysIso(-60),
      certificateCount: 0,
      inNexus: true,
    },
    {
      id: "wc-2",
      companyName: "A",
      contactEmail: "x@a.co",
      stateCode: "NY",
      formNumber: "ST-120 (Resale)",
      exemptionType: "Resale",
      status: "expired",
      expirationDate: addDaysIso(-382),
      lastActivity: addDaysIso(-3),
      createdAt: addDaysIso(-320),
      certificateCount: 14,
      taxId: "NY-999999999999999",
      inNexus: true,
    },
    {
      id: "wc-3",
      companyName: "Pacific Northwest Aerospace & Precision Component Manufacturing Corporation",
      contactEmail: "taxcompliance.team@pnwaerospace-precision.com",
      stateCode: "TX",
      additionalStates: ["OH", "PA", "GA"],
      formNumber: "01-339 Texas Sales and Use Tax Resale Certificate",
      exemptionType: "Industrial",
      status: "needs_fix",
      expirationDate: addDaysIso(85),
      lastActivity: addDaysIso(-2),
      createdAt: addDaysIso(-150),
      certificateCount: 3,
      taxId: "TX-12049102941",
      inNexus: true,
    },
    {
      id: "wc-4",
      companyName: "Global Bio-Medical Diagnostics & Clinical Research Foundation of California",
      contactEmail: "exemption.renewals@globalbiomedicalresearch.org",
      stateCode: "CA",
      formNumber: "CDTFA-230-M (Partial Exemption)",
      exemptionType: "Exempt Org",
      status: "expiring_soon",
      expirationDate: addDaysIso(2),
      lastActivity: addDaysIso(-1),
      createdAt: addDaysIso(-200),
      certificateCount: 5,
      inNexus: true,
    },
    {
      id: "wc-5",
      companyName: "Northbridge Enterprise Distribution Co.",
      contactEmail: "ap@northbridgedist.com",
      stateCode: "CA",
      formNumber: "CDTFA-230 (Resale)",
      exemptionType: "Resale",
      status: "expired",
      expirationDate: addDaysIso(-45),
      lastActivity: addDaysIso(-10),
      createdAt: addDaysIso(-250),
      certificateCount: 2,
      inNexus: true,
    },
  ];
}

function buildAllClearCustomers(): DemoCustomer[] {
  return [
    {
      id: "ok-1",
      companyName: "Vanguard Retail Group",
      contactEmail: "taxops@vanguardretail.com",
      stateCode: "IL",
      formNumber: "CRT-61 (Resale)",
      exemptionType: "Resale",
      status: "valid",
      expirationDate: addDaysIso(420),
      lastActivity: addDaysIso(-5),
      createdAt: addDaysIso(-220),
      certificateCount: 2,
      taxId: "IL-4419-8821",
      inNexus: true,
    },
    {
      id: "ok-2",
      companyName: "Civic Horizon Foundation",
      contactEmail: "accounts@civichorizon.org",
      stateCode: "MA",
      formNumber: "ST-2 (Exempt Org)",
      exemptionType: "Exempt Org",
      status: "valid",
      expirationDate: addDaysIso(510),
      lastActivity: addDaysIso(-10),
      createdAt: addDaysIso(-180),
      certificateCount: 1,
      taxId: "MA-E04-291033",
      inNexus: true,
    },
    {
      id: "ok-3",
      companyName: "Meridian Robotics Corp.",
      contactEmail: "finance@meridianrobotics.io",
      stateCode: "TX",
      formNumber: "01-339 (Resale)",
      exemptionType: "Resale",
      status: "valid",
      expirationDate: addDaysIso(390),
      lastActivity: addDaysIso(-4),
      createdAt: addDaysIso(-140),
      certificateCount: 2,
      taxId: "TX-1920448112",
      inNexus: true,
    },
  ];
}

export function EcmDashboardRedesignPreview() {
  const [datasetMode, setDatasetMode] = useState<PreviewDatasetMode>("demo");
  const [customers, setCustomers] = useState<DemoCustomer[]>(() => buildDemoCustomers());
  const [nexusStates, setNexusStates] = useState<string[]>(["CA", "TX", "NY", "FL", "WA", "IL", "MA"]);
  const [timeRange, setTimeRange] = useState<"12m" | "6m" | "3m">("12m");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Interactive dashboard state
  const [hoveredState, setHoveredState] = useState<string | null>(null);
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(null);
  const [attentionTab, setAttentionTab] = useState<"all" | "missing" | "invalid" | "expiring">("all");
  const [queueSearch, setQueueSearch] = useState("");
  const [queueStateFilter, setQueueStateFilter] = useState("ALL");
  const [queueFormFilter, setQueueFormFilter] = useState("ALL");
  const [queueIssueFilter, setQueueIssueFilter] = useState("ALL");
  const [queuePage, setQueuePage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);

  // Popovers, Modals & Drawer
  const [openPopover, setOpenPopover] = useState<"import" | "export" | null>(null);
  const [activeModal, setActiveModal] = useState<"add_customer" | "alerts" | "nexus" | null>(null);
  const [inspectCustomerId, setInspectCustomerId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Add customer form fields
  const [newCompany, setNewCompany] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newState, setNewState] = useState("CA");
  const [alertDays, setAlertDays] = useState("30");

  const showToast = (msg: string) => {
    setToastMsg(msg);
  };

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 2800);
    return () => clearTimeout(t);
  }, [toastMsg]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setInspectCustomerId(null);
        setActiveModal(null);
        setOpenPopover(null);
        setOpenRowMenuId(null);
        setMobileNavOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const switchDataset = (mode: PreviewDatasetMode) => {
    setDatasetMode(mode);
    setSelectedIds([]);
    setQueuePage(1);
    setQueueStateFilter("ALL");
    setQueueFormFilter("ALL");
    setQueueIssueFilter("ALL");
    setAttentionTab("all");
    setQueueSearch("");
    setInspectCustomerId(null);
    if (mode === "demo") setCustomers(buildDemoCustomers());
    else if (mode === "worst_case") setCustomers(buildWorstCaseCustomers());
    else setCustomers(buildAllClearCustomers());
  };

  const monthsCount = timeRange === "3m" ? 3 : timeRange === "6m" ? 6 : 12;
  const timeRangeLabel =
    timeRange === "3m" ? "Last 3 Months" : timeRange === "6m" ? "Last 6 Months" : "Last 12 Months";

  // 1. Core KPI & Certificate Health counts
  const stats = useMemo(() => {
    const totalCustomers = customers.length;
    let totalCertificates = 0;
    let valid = 0;
    let expiring = 0;
    let pending = 0;
    let expired = 0;
    let needsFix = 0;
    let missing = 0;

    for (const c of customers) {
      totalCertificates += c.certificateCount;
      if (c.status === "valid") valid++;
      else if (c.status === "expiring_soon") expiring++;
      else if (c.status === "pending_review") pending++;
      else if (c.status === "expired") expired++;
      else if (c.status === "needs_fix") needsFix++;
      else missing++;
    }

    const invalid = expired + needsFix;
    const missingOrInvalid = missing + needsFix;
    // The donut's segments are customer statuses (a certificate cannot be
    // "missing"), so they normalise against customers — while certificate
    // volume is reported separately as its own KPI.
    const healthTotal = Math.max(0, totalCustomers);
    const pct = (n: number) => (healthTotal > 0 ? Math.round((n / healthTotal) * 100) : 0);

    const validForBar = valid + expiring;
    const rawPcts = [pct(validForBar), pct(expired), pct(pending), pct(missing + needsFix)];
    // Never derive a segment as the remainder of other rounded segments: that
    // is what produced a phantom "Missing / Invalid 1%" slice. Compute each
    // directly, then let the largest absorb any rounding drift so they tile 100.
    const drift = 100 - rawPcts.reduce((a, b) => a + b, 0);
    if (healthTotal > 0 && drift !== 0) {
      let biggest = 0;
      for (let i = 1; i < rawPcts.length; i++) if (rawPcts[i] > rawPcts[biggest]) biggest = i;
      rawPcts[biggest] = Math.max(0, rawPcts[biggest] + drift);
    }
    const [validPct, expiredPct, pendingPct, missingInvalidPct] = rawPcts;

    return {
      totalCustomers,
      totalCertificates,
      valid,
      validForBar,
      expiring,
      pending,
      expired,
      needsFix,
      missing,
      invalid,
      missingOrInvalid,
      healthTotal,
      validPct,
      expiredPct,
      pendingPct,
      missingInvalidPct,
    };
  }, [customers]);

  // 2. Certificate Activity Trend monthly series
  const trendSeries = useMemo(() => {
    const now = new Date();
    const pts: { label: string; fullLabel: string; valid: number; expired: number; pending: number }[] = [];

    for (let i = monthsCount - 1; i >= 0; i--) {
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59);
      const label = MONTH_NAMES[endOfMonth.getMonth()];
      const fullLabel = `${label} ${endOfMonth.getFullYear()}`;
      let valid = 0;
      let expired = 0;
      let pending = 0;

      for (const c of customers) {
        const created = new Date(c.createdAt);
        if (created > endOfMonth) continue;
        const expDate = c.expirationDate ? new Date(c.expirationDate) : null;
        if (expDate && expDate < endOfMonth) expired++;
        else if (c.status === "valid" || c.status === "expiring_soon") valid++;
        else if (c.status === "expired") expired++;
        else pending++;
      }
      pts.push({ label, fullLabel, valid, expired, pending });
    }
    return pts;
  }, [customers, monthsCount]);

  // 3. State Nexus Exposure Map & Top 5 States table
  const { stateExposureMap, topExposureStates } = useMemo(() => {
    const nameByCode = new Map<string, string>(US_STATE_SHAPES.map((s) => [s.code, s.name]));
    const counts = new Map<string, { total: number; valid: number; atRisk: number; expiring: number }>();

    for (const c of customers) {
      const allSt = [c.stateCode, ...(c.additionalStates || [])];
      for (const code of allSt) {
        const cur = counts.get(code) || { total: 0, valid: 0, atRisk: 0, expiring: 0 };
        cur.total++;
        if (c.status === "valid") cur.valid++;
        else if (c.status === "expiring_soon") cur.expiring++;
        else if (c.status === "missing" || c.status === "expired" || c.status === "needs_fix") cur.atRisk++;
        counts.set(code, cur);
      }
    }

    const maxRisk = Math.max(0, ...Array.from(counts.values()).map((v) => v.atRisk));
    const map: Record<
      string,
      {
        code: string;
        name: string;
        tier: ExposureTier;
        total: number;
        valid: number;
        atRisk: number;
        expiring: number;
        hasCustomers: boolean;
      }
    > = {};

    for (const shape of US_STATE_SHAPES) {
      const c = counts.get(shape.code) || { total: 0, valid: 0, atRisk: 0, expiring: 0 };
      let tier: ExposureTier = "low";
      if (c.atRisk >= 3 || (maxRisk >= 2 && c.atRisk >= Math.ceil(maxRisk * 0.65) && c.atRisk >= 2)) {
        tier = "high";
      } else if (c.atRisk >= 1 || c.expiring >= 1) {
        tier = "medium";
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

    const tierRank: Record<ExposureTier, number> = { high: 3, medium: 2, low: 1 };
    const ranked = Object.values(map)
      .filter((s) => s.hasCustomers || nexusStates.includes(s.code))
      .sort((a, b) => {
        if (tierRank[b.tier] !== tierRank[a.tier]) return tierRank[b.tier] - tierRank[a.tier];
        if (b.atRisk !== a.atRisk) return b.atRisk - a.atRisk;
        if (b.expiring !== a.expiring) return b.expiring - a.expiring;
        if (b.total !== a.total) return b.total - a.total;
        return a.code.localeCompare(b.code);
      });

    return { stateExposureMap: map, topExposureStates: ranked.slice(0, 5) };
  }, [customers, nexusStates]);

  // 4. Priority Actions (Top 3 most urgent)
  const priorityItems = useMemo(() => {
    const list: {
      customer: DemoCustomer;
      severity: "high" | "medium";
      issueText: string;
      dueText: string;
      ctaLabel: string;
      urgencyScore: number;
    }[] = [];

    for (const c of customers) {
      if (c.status === "valid") continue;
      const daysLeft = daysUntil(c.expirationDate);

      if (c.status === "missing") {
        list.push({
          customer: c,
          severity: "high",
          issueText: `${c.stateCode} · Certificate missing`,
          dueText: `Added ${fmtDateShort(c.createdAt)}`,
          ctaLabel: "Review",
          urgencyScore: 90,
        });
      } else if (c.status === "expired") {
        const overdue = daysLeft !== null && daysLeft < 0 ? `Expired ${Math.abs(daysLeft)}d ago` : "Expired";
        list.push({
          customer: c,
          severity: "high",
          issueText: `${c.stateCode} · Certificate expired`,
          dueText: c.expirationDate ? `${overdue} (${fmtDateShort(c.expirationDate)})` : overdue,
          ctaLabel: "Request renewal",
          urgencyScore: 95,
        });
      } else if (c.status === "needs_fix") {
        list.push({
          customer: c,
          severity: "medium",
          issueText: `${c.stateCode} · Invalid certificate (fix needed)`,
          dueText: `Updated ${fmtDateShort(c.lastActivity)}`,
          ctaLabel: "Resolve form",
          urgencyScore: 80,
        });
      } else if (c.status === "expiring_soon") {
        list.push({
          customer: c,
          severity: "medium",
          issueText: `${c.stateCode} · Certificate expiring`,
          dueText:
            daysLeft !== null
              ? `Due in ${daysLeft} day${daysLeft === 1 ? "" : "s"} (${fmtDateShort(c.expirationDate)})`
              : "Expiring soon",
          ctaLabel: "Request renewal",
          urgencyScore: 75,
        });
      } else if (c.status === "pending_review") {
        list.push({
          customer: c,
          severity: "medium",
          issueText: `${c.stateCode} · Pending review`,
          dueText: `Uploaded ${fmtDateShort(c.lastActivity)}`,
          ctaLabel: "Review",
          urgencyScore: 65,
        });
      }
    }

    return list.sort((a, b) => b.urgencyScore - a.urgencyScore).slice(0, 3);
  }, [customers]);

  // 5. Needs Attention Work Queue (strictly actionable issues only)
  const attentionRecords = useMemo(() => {
    const weight: Record<string, number> = {
      missing: 4,
      expired: 3,
      needs_fix: 2,
      expiring_soon: 1,
    };
    return customers
      .filter(
        (c) =>
          c.inNexus &&
          (c.status === "missing" ||
            c.status === "expired" ||
            c.status === "needs_fix" ||
            c.status === "expiring_soon")
      )
      .sort((a, b) => (weight[b.status] || 0) - (weight[a.status] || 0));
  }, [customers]);

  const queueCounts = useMemo(() => {
    let missing = 0;
    let invalid = 0;
    let expiring = 0;
    for (const c of attentionRecords) {
      if (c.status === "missing") missing++;
      else if (c.status === "expired" || c.status === "needs_fix") invalid++;
      else if (c.status === "expiring_soon") expiring++;
    }
    return { all: attentionRecords.length, missing, invalid, expiring };
  }, [attentionRecords]);

  const queueStates = useMemo(() => {
    const set = new Set<string>();
    for (const c of attentionRecords) {
      set.add(c.stateCode);
      (c.additionalStates || []).forEach((s) => set.add(s));
    }
    return Array.from(set).sort();
  }, [attentionRecords]);

  const queueForms = useMemo(() => {
    const set = new Set<string>();
    for (const c of attentionRecords) set.add(c.formNumber);
    return Array.from(set).sort();
  }, [attentionRecords]);

  const filteredQueue = useMemo(() => {
    return attentionRecords.filter((c) => {
      if (attentionTab === "missing" && c.status !== "missing") return false;
      if (attentionTab === "invalid" && c.status !== "expired" && c.status !== "needs_fix") return false;
      if (attentionTab === "expiring" && c.status !== "expiring_soon") return false;

      if (queueIssueFilter !== "ALL") {
        if (queueIssueFilter === "invalid" && c.status !== "needs_fix") return false;
        else if (queueIssueFilter !== "invalid" && c.status !== queueIssueFilter) return false;
      }

      if (queueStateFilter !== "ALL") {
        const allSt = [c.stateCode, ...(c.additionalStates || [])];
        if (!allSt.includes(queueStateFilter)) return false;
      }

      if (queueFormFilter !== "ALL" && c.formNumber !== queueFormFilter) return false;

      if (queueSearch.trim()) {
        const q = queueSearch.toLowerCase();
        const hay = `${c.companyName} ${c.contactEmail} ${c.stateCode} ${c.formNumber} ${c.taxId || ""}`.toLowerCase();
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

  const allQueueSelected =
    displayedQueue.length > 0 && displayedQueue.every((c) => selectedIds.includes(c.id));

  const scrollToQueueWithTab = (tab: "all" | "missing" | "invalid" | "expiring") => {
    setAttentionTab(tab);
    setQueueIssueFilter("ALL");
    setQueuePage(1);
    const el = document.getElementById("ecm-rd-attention-queue");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  // Chart Geometry
  const chartW = 340;
  const chartH = 104;
  const padL = 26;
  const padR = 8;
  const padT = 8;
  const padB = 19;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  const rawMax = Math.max(6, ...trendSeries.map((p) => Math.max(p.valid, p.expired, p.pending)));
  const step = rawMax <= 10 ? 2 : rawMax <= 20 ? 5 : 10;
  const maxY = Math.ceil(rawMax / step) * step;
  const yTicks: number[] = [];
  for (let v = 0; v <= maxY; v += step) yTicks.push(v);

  const xAt = (idx: number) =>
    trendSeries.length <= 1 ? padL : padL + (idx / (trendSeries.length - 1)) * plotW;
  const yAt = (val: number) => padT + plotH - (val / (maxY || 1)) * plotH;
  const linePath = (vals: number[]) =>
    vals.map((v, idx) => `${idx === 0 ? "M" : "L"}${xAt(idx).toFixed(1)},${yAt(v).toFixed(1)}`).join(" ");

  const pendingLine = linePath(trendSeries.map((p) => p.pending));
  const pendingArea =
    trendSeries.length > 0
      ? `${pendingLine} L${xAt(trendSeries.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${xAt(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : "";
  const validLine = linePath(trendSeries.map((p) => p.valid));
  const expiredLine = linePath(trendSeries.map((p) => p.expired));

  const hoveredStateInfo = hoveredState ? stateExposureMap[hoveredState] : null;
  const activeChartPt = hoveredChartIdx !== null ? trendSeries[hoveredChartIdx] : null;
  const inspectedCustomer = customers.find((c) => c.id === inspectCustomerId) || null;

  const handleAddDemoCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCompany.trim()) return;
    const created: DemoCustomer = {
      id: `cust-${Date.now()}`,
      companyName: newCompany.trim(),
      contactEmail: newEmail.trim() || "tax@company.com",
      stateCode: newState,
      formNumber: "Resale Certificate",
      exemptionType: "Resale",
      status: "missing",
      lastActivity: addDaysIso(0),
      createdAt: addDaysIso(0),
      certificateCount: 0,
      inNexus: true,
    };
    setCustomers((prev) => [created, ...prev]);
    setNewCompany("");
    setNewEmail("");
    setActiveModal(null);
    showToast(`Added ${created.companyName} to Needs Attention queue`);
  };

  const handleMarkValid = (customerId: string) => {
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customerId
          ? {
              ...c,
              status: "valid",
              certificateCount: Math.max(1, c.certificateCount),
              expirationDate: addDaysIso(365),
              lastActivity: addDaysIso(0),
            }
          : c
      )
    );
    setInspectCustomerId(null);
    showToast("Certificate marked as Valid and removed from Needs Attention");
  };

  const handleDeleteSelected = () => {
    setCustomers((prev) => prev.filter((c) => !selectedIds.includes(c.id)));
    showToast(`Removed ${selectedIds.length} customer record(s) from preview`);
    setSelectedIds([]);
  };

  return (
    <div className="ecm-rd-shell" onClick={() => openPopover && setOpenPopover(null)}>
      {/* Top Bar (Preserved Shell) */}
      <header className="ecm-rd-topbar">
        <div className="ecm-rd-topbar-left">
          <button
            type="button"
            className="ecm-rd-mobile-menu-btn"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileNavOpen((v) => !v)}
          >
            <Menu size={18} />
          </button>
          <a href="/exemptions/dashboard" className="ecm-rd-brand">
            <span className="ecm-rd-brand-mark">
              <ShieldCheck size={15} color="#f4f7fc" />
            </span>
            <span>SaaSTaxCalc</span>
          </a>
          <div className="ecm-rd-workspace-pill" title="Acme Cloud SaaS (Demo)">
            <Building2 size={13} />
            <span>Acme Cloud SaaS (Demo)</span>
          </div>
        </div>

        <div className="ecm-rd-topbar-right">
          <span className="ecm-rd-preview-badge">
            <Sparkles size={12} /> Redesign Preview
          </span>
          <span className="ecm-rd-trial-chip">14-Day Free Trial</span>
          <span className="ecm-rd-avatar" aria-label="Workspace owner">
            AC
          </span>
        </div>
      </header>

      <div className="ecm-rd-body">
        {/* Untouched Sidebar Navigation */}
        <aside className={`ecm-rd-sidebar ${mobileNavOpen ? "is-open" : ""}`} aria-label="Main navigation">
          <div className="ecm-rd-nav-group">
            <div className="ecm-rd-nav-label">Compliance</div>
            <button
              type="button"
              className="ecm-rd-nav-item is-active"
              onClick={() => setMobileNavOpen(false)}
            >
              <span className="ecm-rd-nav-item-left">
                <LayoutDashboard size={15} />
                <span>Dashboard</span>
              </span>
            </button>
            <button
              type="button"
              className="ecm-rd-nav-item"
              onClick={() => {
                setMobileNavOpen(false);
                showToast("Previewing Main Dashboard — sidebar navigation stays unchanged");
              }}
            >
              <span className="ecm-rd-nav-item-left">
                <Users size={15} />
                <span>Exempt Customers</span>
              </span>
              <span className="ecm-rd-nav-count">{stats.totalCustomers}</span>
            </button>
            <button
              type="button"
              className="ecm-rd-nav-item"
              onClick={() => {
                setMobileNavOpen(false);
                showToast("Previewing Main Dashboard — Certificates tab stays unchanged");
              }}
            >
              <span className="ecm-rd-nav-item-left">
                <FileText size={15} />
                <span>Certificates</span>
              </span>
              <span className="ecm-rd-nav-count">{stats.totalCertificates}</span>
            </button>
            <button
              type="button"
              className="ecm-rd-nav-item"
              onClick={() => {
                setMobileNavOpen(false);
                showToast("Previewing Main Dashboard — Compliance tab stays unchanged");
              }}
            >
              <span className="ecm-rd-nav-item-left">
                <ShieldCheck size={15} />
                <span>Compliance</span>
              </span>
            </button>

            <div className="ecm-rd-nav-label" style={{ marginTop: "10px" }}>
              Tools
            </div>
            <button
              type="button"
              className="ecm-rd-nav-item"
              onClick={() => {
                setMobileNavOpen(false);
                showToast("Tax Calculator remains on its existing route");
              }}
            >
              <span className="ecm-rd-nav-item-left">
                <Calculator size={15} />
                <span>Tax Calculator</span>
              </span>
            </button>
            <button
              type="button"
              className="ecm-rd-nav-item"
              onClick={() => {
                setMobileNavOpen(false);
                showToast("Settings remain on their existing route");
              }}
            >
              <span className="ecm-rd-nav-item-left">
                <Settings size={15} />
                <span>Settings</span>
              </span>
            </button>
          </div>

          <div className="ecm-rd-sidebar-foot">
            <strong>Safe Local Preview</strong>
            Your live dashboard is untouched. Use the bar below to test normal, worst-case, and empty states.
          </div>
        </aside>

        {/* Main Redesigned Dashboard Content */}
        <main className="ecm-rd-main">
          {/* Header Row */}
          <div className="ecm-rd-header">
            <div className="ecm-rd-title-block">
              <h1 className="ecm-rd-title">Compliance Overview</h1>
              <p className="ecm-rd-subtitle">
                Monitor certificate health, state coverage, and records requiring immediate action.
              </p>
            </div>
            <div className="ecm-rd-header-actions">
              <div className="ecm-rd-range-control">
                <Calendar size={14} className="ecm-rd-range-icon" />
                <select
                  className="ecm-rd-range-select"
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value as "12m" | "6m" | "3m")}
                  aria-label="Date range"
                >
                  <option value="12m">Last 12 Months</option>
                  <option value="6m">Last 6 Months</option>
                  <option value="3m">Last 3 Months</option>
                </select>
                <ChevronDown size={14} className="ecm-rd-range-chev" />
              </div>
            </div>
          </div>

          {/* 5-Card KPI Stat Strip */}
          <div className="ecm-rd-kpi-strip">
            <button
              type="button"
              className="ecm-rd-kpi-card"
              onClick={() => showToast(`Tracking ${stats.totalCustomers} exempt customers`)}
            >
              <span className="ecm-rd-kpi-icon blue">
                <Users size={16} />
              </span>
              <span className="ecm-rd-kpi-meta">
                <span className="ecm-rd-kpi-label">Total Customers</span>
                <span className="ecm-rd-kpi-value">{stats.totalCustomers}</span>
              </span>
            </button>

            <button
              type="button"
              className="ecm-rd-kpi-card"
              onClick={() => showToast(`${stats.totalCertificates} certificates stored on file`)}
            >
              <span className="ecm-rd-kpi-icon blue">
                <FileText size={16} />
              </span>
              <span className="ecm-rd-kpi-meta">
                <span className="ecm-rd-kpi-label">Total Certificates</span>
                <span className="ecm-rd-kpi-value">{stats.totalCertificates}</span>
              </span>
            </button>

            <button
              type="button"
              className={`ecm-rd-kpi-card ${attentionTab === "missing" ? "is-filtered" : ""}`}
              onClick={() => scrollToQueueWithTab("missing")}
            >
              <span className="ecm-rd-kpi-icon red">
                <AlertTriangle size={16} />
              </span>
              <span className="ecm-rd-kpi-meta">
                <span className="ecm-rd-kpi-label">Missing</span>
                <span className="ecm-rd-kpi-value">{stats.missing}</span>
              </span>
            </button>

            <button
              type="button"
              className={`ecm-rd-kpi-card ${attentionTab === "invalid" ? "is-filtered" : ""}`}
              onClick={() => scrollToQueueWithTab("invalid")}
            >
              <span className="ecm-rd-kpi-icon red">
                <XCircle size={16} />
              </span>
              <span className="ecm-rd-kpi-meta">
                <span className="ecm-rd-kpi-label">Invalid</span>
                <span className="ecm-rd-kpi-value">{stats.invalid}</span>
              </span>
            </button>

            <button
              type="button"
              className={`ecm-rd-kpi-card ${attentionTab === "expiring" ? "is-filtered" : ""}`}
              onClick={() => scrollToQueueWithTab("expiring")}
            >
              <span className="ecm-rd-kpi-icon amber">
                <Clock size={16} />
              </span>
              <span className="ecm-rd-kpi-meta">
                <span className="ecm-rd-kpi-label">Expiring Soon</span>
                <span className="ecm-rd-kpi-value">{stats.expiring}</span>
              </span>
            </button>
          </div>

          {/* Middle 3-Column Bento Grid */}
          <div className="ecm-rd-bento">
            {/* Column 1: Certificate Health + Activity Trend */}
            <section className="ecm-rd-card">
              <div className="ecm-rd-card-top">
                <h2 className="ecm-rd-card-title">Certificate Health</h2>
                <span className="ecm-rd-total-tag">
                  Customers: <strong>{stats.healthTotal}</strong>
                  <span className="ecm-rd-total-sub"> · {stats.totalCertificates} certs</span>
                </span>
              </div>

              <div className="ecm-rd-seg-bar" role="img" aria-label="Certificate health distribution">
                {stats.healthTotal === 0 ? (
                  <div className="ecm-rd-seg empty" style={{ width: "100%" }}>
                    No records yet
                  </div>
                ) : (
                  <>
                    {stats.validPct > 0 && (
                      <div
                        className="ecm-rd-seg valid"
                        style={{ width: `${stats.validPct}%` }}
                        title={`Valid: ${stats.validForBar} (${stats.validPct}%)`}
                      >
                        {stats.validPct >= 10 ? `${stats.validPct}%` : ""}
                      </div>
                    )}
                    {stats.expiredPct > 0 && (
                      <div
                        className="ecm-rd-seg expired"
                        style={{ width: `${stats.expiredPct}%` }}
                        title={`Expired: ${stats.expired} (${stats.expiredPct}%)`}
                      >
                        {stats.expiredPct >= 9 ? `${stats.expiredPct}%` : ""}
                      </div>
                    )}
                    {stats.pendingPct > 0 && (
                      <div
                        className="ecm-rd-seg pending"
                        style={{ width: `${stats.pendingPct}%` }}
                        title={`Pending: ${stats.pending} (${stats.pendingPct}%)`}
                      >
                        {stats.pendingPct >= 9 ? `${stats.pendingPct}%` : ""}
                      </div>
                    )}
                    {stats.missingInvalidPct > 0 && (
                      <div
                        className="ecm-rd-seg missing-invalid"
                        style={{ width: `${stats.missingInvalidPct}%` }}
                        title={`Missing / Invalid: ${stats.missingOrInvalid} (${stats.missingInvalidPct}%)`}
                      >
                        {stats.missingInvalidPct >= 10 ? `${stats.missingInvalidPct}%` : ""}
                      </div>
                    )}
                  </>
                )}
              </div>

              <div className="ecm-rd-health-list">
                <button
                  type="button"
                  className="ecm-rd-health-row"
                  onClick={() => showToast(`${stats.validForBar} valid or active certificates`)}
                >
                  <span className="ecm-rd-health-left">
                    <span className="ecm-rd-swatch valid" />
                    Valid
                  </span>
                  <span className="ecm-rd-health-right">
                    <strong>{stats.validForBar}</strong>{" "}
                    <span className="ecm-rd-pct">({stats.validPct}%)</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="ecm-rd-health-row"
                  onClick={() => scrollToQueueWithTab("invalid")}
                >
                  <span className="ecm-rd-health-left">
                    <span className="ecm-rd-swatch expired" />
                    Expired
                  </span>
                  <span className="ecm-rd-health-right">
                    <strong>{stats.expired}</strong>{" "}
                    <span className="ecm-rd-pct">({stats.expiredPct}%)</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="ecm-rd-health-row"
                  onClick={() => showToast(`${stats.pending} certificate(s) pending review`)}
                >
                  <span className="ecm-rd-health-left">
                    <span className="ecm-rd-swatch pending" />
                    Pending
                  </span>
                  <span className="ecm-rd-health-right">
                    <strong>{stats.pending}</strong>{" "}
                    <span className="ecm-rd-pct">({stats.pendingPct}%)</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="ecm-rd-health-row"
                  onClick={() => scrollToQueueWithTab("missing")}
                >
                  <span className="ecm-rd-health-left">
                    <span className="ecm-rd-swatch missing-invalid" />
                    Missing / Invalid
                  </span>
                  <span className="ecm-rd-health-right">
                    <strong>{stats.missingOrInvalid}</strong>{" "}
                    <span className="ecm-rd-pct">({stats.missingInvalidPct}%)</span>
                  </span>
                </button>
              </div>

              <div className="ecm-rd-divider" />

              <div className="ecm-rd-trend-head">
                <h3 className="ecm-rd-sub-title">Certificate Activity Trend</h3>
                <span className="ecm-rd-muted-sm">{timeRangeLabel}</span>
              </div>

              <div className="ecm-rd-chart-box" onMouseLeave={() => setHoveredChartIdx(null)}>
                <svg viewBox={`0 0 ${chartW} ${chartH}`} width="100%" className="ecm-rd-chart-svg">
                  {yTicks.map((tick) => {
                    const y = yAt(tick);
                    return (
                      <g key={tick}>
                        <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="#dbe5f2" strokeWidth="1" />
                        <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="#5b6f8a" fontWeight="600">
                          {tick}
                        </text>
                      </g>
                    );
                  })}

                  {pendingArea && <path d={pendingArea} fill="rgba(148, 163, 184, 0.16)" />}
                  <path d={pendingLine} fill="none" stroke="#94a3b8" strokeWidth="1.8" />
                  <path d={validLine} fill="none" stroke="#1d4ed8" strokeWidth="2.1" />
                  <path d={expiredLine} fill="none" stroke="#dc2626" strokeWidth="1.8" />

                  {hoveredChartIdx !== null && (
                    <line
                      x1={xAt(hoveredChartIdx)}
                      y1={padT}
                      x2={xAt(hoveredChartIdx)}
                      y2={padT + plotH}
                      stroke="#94a3b8"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                  )}

                  {trendSeries.map((pt, idx) => {
                    const cx = xAt(idx);
                    const isHov = hoveredChartIdx === idx;
                    return (
                      <g key={pt.fullLabel}>
                        <circle cx={cx} cy={yAt(pt.pending)} r={isHov ? 3.8 : 2.5} fill="#f5f8fd" stroke="#94a3b8" strokeWidth="1.7" />
                        <circle cx={cx} cy={yAt(pt.valid)} r={isHov ? 4 : 2.6} fill="#f5f8fd" stroke="#1d4ed8" strokeWidth="1.9" />
                        <circle cx={cx} cy={yAt(pt.expired)} r={isHov ? 3.8 : 2.5} fill="#f5f8fd" stroke="#dc2626" strokeWidth="1.7" />
                        <text
                          x={cx}
                          y={chartH - 5}
                          textAnchor="middle"
                          fontSize="9"
                          fill={isHov ? "#091d42" : "#617796"}
                          fontWeight={isHov ? "700" : "600"}
                        >
                          {pt.label}
                        </text>
                        <rect
                          x={cx - plotW / Math.max(1, trendSeries.length) / 2}
                          y={padT}
                          width={plotW / Math.max(1, trendSeries.length)}
                          height={plotH + padB}
                          fill="transparent"
                          style={{ cursor: "pointer" }}
                          onMouseEnter={() => setHoveredChartIdx(idx)}
                        />
                      </g>
                    );
                  })}
                </svg>

                {activeChartPt && (
                  <div className="ecm-rd-chart-tooltip">
                    <div className="ecm-rd-chart-tt-title">{activeChartPt.fullLabel}</div>
                    <div className="ecm-rd-chart-tt-row">
                      <span>Valid</span> <strong>{activeChartPt.valid}</strong>
                    </div>
                    <div className="ecm-rd-chart-tt-row">
                      <span>Expired</span> <strong>{activeChartPt.expired}</strong>
                    </div>
                    <div className="ecm-rd-chart-tt-row">
                      <span>Pending</span> <strong>{activeChartPt.pending}</strong>
                    </div>
                  </div>
                )}

                <div className="ecm-rd-chart-legend">
                  <span>
                    <i className="ecm-rd-leg-line valid" /> Valid
                  </span>
                  <span>
                    <i className="ecm-rd-leg-line expired" /> Expired
                  </span>
                  <span>
                    <i className="ecm-rd-leg-line pending" /> Pending
                  </span>
                </div>
              </div>
            </section>

            {/* Column 2: State Nexus Map & Ranking */}
            <section className="ecm-rd-card">
              <div className="ecm-rd-card-top">
                <h2 className="ecm-rd-card-title">
                  State Nexus <span className="ecm-rd-title-paren">(All U.S. States)</span>
                </h2>
                <button
                  type="button"
                  className="ecm-rd-link-btn"
                  onClick={() => setActiveModal("nexus")}
                >
                  View by jurisdiction <ArrowRight size={13} />
                </button>
              </div>

              <div className="ecm-rd-nexus-body">
                <div className="ecm-rd-map-wrap">
                  <svg
                    viewBox="0 0 975 610"
                    width="100%"
                    className="ecm-rd-us-map"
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
                          stroke="#f5f8fd"
                          strokeWidth={isSelected ? 2.4 : isHov ? 2 : 1.1}
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                          style={{ cursor: "pointer", transition: "fill 140ms ease" }}
                          onMouseEnter={() => setHoveredState(st.code)}
                          onMouseLeave={() => setHoveredState(null)}
                          onClick={() => {
                            setQueueStateFilter((prev) => (prev === st.code ? "ALL" : st.code));
                            setQueuePage(1);
                          }}
                        />
                      );
                    })}
                  </svg>

                  {hoveredStateInfo && (
                    <div className="ecm-rd-map-tooltip">
                      <strong>
                        {hoveredStateInfo.name} ({hoveredStateInfo.code})
                      </strong>
                      <span>
                        {" · "}
                        {hoveredStateInfo.tier === "high"
                          ? "High Exposure"
                          : hoveredStateInfo.tier === "medium"
                            ? "Medium Exposure"
                            : "Low Exposure"}
                      </span>
                      {hoveredStateInfo.total > 0 && (
                        <div className="ecm-rd-map-tooltip-sub">
                          {hoveredStateInfo.total} customer{hoveredStateInfo.total === 1 ? "" : "s"} ·{" "}
                          {hoveredStateInfo.atRisk} issue{hoveredStateInfo.atRisk === 1 ? "" : "s"} ·{" "}
                          {hoveredStateInfo.expiring} expiring
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="ecm-rd-state-table-col">
                  <table className="ecm-rd-state-table">
                    <thead>
                      <tr>
                        <th>State</th>
                        <th>Exposure</th>
                      </tr>
                    </thead>
                    <tbody>
                      {topExposureStates.map((st) => (
                        <tr
                          key={st.code}
                          className={queueStateFilter === st.code ? "is-selected" : ""}
                          onClick={() => {
                            setQueueStateFilter((prev) => (prev === st.code ? "ALL" : st.code));
                            setQueuePage(1);
                          }}
                        >
                          <td className="ecm-rd-state-code">{st.code}</td>
                          <td>
                            <span className={`ecm-rd-exp-pill ${st.tier}`}>
                              {st.tier === "high" ? "High" : st.tier === "medium" ? "Medium" : "Low"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <button
                    type="button"
                    className="ecm-rd-link-btn"
                    onClick={() => setActiveModal("nexus")}
                  >
                    Manage tracked states <ArrowRight size={13} />
                  </button>
                </div>
              </div>

              <div className="ecm-rd-map-legend">
                <div className="ecm-rd-map-leg-group">
                  <span className="ecm-rd-map-leg-item">
                    <span className="ecm-rd-map-swatch high" /> High Exposure
                  </span>
                  <span className="ecm-rd-map-leg-item">
                    <span className="ecm-rd-map-swatch medium" /> Medium Exposure
                  </span>
                  <span className="ecm-rd-map-leg-item">
                    <span className="ecm-rd-map-swatch low" /> Low Exposure
                  </span>
                </div>
                {queueStateFilter !== "ALL" && (
                  <button
                    type="button"
                    className="ecm-rd-active-state-chip"
                    onClick={() => setQueueStateFilter("ALL")}
                  >
                    Filtered: {queueStateFilter} <X size={11} />
                  </button>
                )}
              </div>
            </section>

            {/* Column 3: Stacked Quick Actions + Priority Actions */}
            <div className="ecm-rd-right-col">
              <section className="ecm-rd-card ecm-rd-qa-card">
                <div className="ecm-rd-qa-banner">
                  <Zap size={14} />
                  <span>Quick Actions</span>
                </div>
                <div className="ecm-rd-qa-grid">
                  <div className="ecm-rd-qa-cell">
                    <button
                      type="button"
                      className="ecm-rd-qa-tile"
                      onClick={() => setActiveModal("add_customer")}
                    >
                      <span className="ecm-rd-qa-tile-icon">
                        <UserPlus size={14} />
                      </span>
                      <span className="ecm-rd-qa-tile-text">
                        <strong>Add Customer</strong>
                        <span>Create a new exempt customer</span>
                      </span>
                    </button>
                  </div>

                  <div className="ecm-rd-qa-cell" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="ecm-rd-qa-tile"
                      aria-haspopup="menu"
                      aria-expanded={openPopover === "import"}
                      onClick={() => setOpenPopover((p) => (p === "import" ? null : "import"))}
                    >
                      <span className="ecm-rd-qa-tile-icon">
                        <Upload size={14} />
                      </span>
                      <span className="ecm-rd-qa-tile-text">
                        <strong>Bulk Import</strong>
                        <span>Upload customers or certificates</span>
                      </span>
                    </button>

                    {openPopover === "import" && (
                      <div className="ecm-rd-popover" role="menu">
                        <button
                          type="button"
                          className="ecm-rd-popover-item"
                          onClick={() => {
                            setOpenPopover(null);
                            showToast("Opened CSV / Excel Customer Import");
                          }}
                        >
                          <FileSpreadsheet size={15} color="#163b7a" />
                          <div>
                            <strong>Upload CSV / Excel</strong>
                            <span>Import customer list in bulk</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          className="ecm-rd-popover-item"
                          onClick={() => {
                            setOpenPopover(null);
                            showToast("Opened Scan Certificate PDFs importer");
                          }}
                        >
                          <FileUp size={15} color="#163b7a" />
                          <div>
                            <strong>Scan Certificate PDFs</strong>
                            <span>Batch upload exemption PDFs</span>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="ecm-rd-qa-cell" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="ecm-rd-qa-tile"
                      aria-haspopup="menu"
                      aria-expanded={openPopover === "export"}
                      onClick={() => setOpenPopover((p) => (p === "export" ? null : "export"))}
                    >
                      <span className="ecm-rd-qa-tile-icon">
                        <Download size={14} />
                      </span>
                      <span className="ecm-rd-qa-tile-text">
                        <strong>Export Data</strong>
                        <span>Download data (CSV / XLSX)</span>
                      </span>
                    </button>

                    {openPopover === "export" && (
                      <div className="ecm-rd-popover" role="menu">
                        <button
                          type="button"
                          className="ecm-rd-popover-item"
                          onClick={() => {
                            setOpenPopover(null);
                            showToast("Exported compliance summary as CSV");
                          }}
                        >
                          <FileSpreadsheet size={15} color="#163b7a" />
                          <div>
                            <strong>Export CSV Report</strong>
                            <span>Spreadsheet-ready compliance log</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          className="ecm-rd-popover-item"
                          onClick={() => {
                            setOpenPopover(null);
                            showToast("Exported Excel (.xlsx) workbook");
                          }}
                        >
                          <Download size={15} color="#163b7a" />
                          <div>
                            <strong>Export Excel (.xlsx)</strong>
                            <span>Formatted multi-tab workbook</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          className="ecm-rd-popover-item"
                          onClick={() => {
                            setOpenPopover(null);
                            showToast("Prepared Audit Packet ZIP");
                          }}
                        >
                          <FolderArchive size={15} color="#163b7a" />
                          <div>
                            <strong>Download Audit Packet</strong>
                            <span>All valid certificates in one ZIP</span>
                          </div>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="ecm-rd-qa-cell">
                    <button
                      type="button"
                      className="ecm-rd-qa-tile"
                      onClick={() => setActiveModal("alerts")}
                    >
                      <span className="ecm-rd-qa-tile-icon">
                        <Bell size={14} />
                      </span>
                      <span className="ecm-rd-qa-tile-text">
                        <strong>Set Up Alerts</strong>
                        <span>Get notified on expiry or missing records</span>
                      </span>
                    </button>
                  </div>
                </div>
              </section>

              <section className="ecm-rd-card ecm-rd-priority-card">
                <div className="ecm-rd-card-top">
                  <h2 className="ecm-rd-card-title">
                    <Flag size={14} /> Priority Actions
                  </h2>
                  <span className="ecm-rd-muted-sm">
                    {priorityItems.length} {priorityItems.length === 1 ? "item" : "items"}
                  </span>
                </div>

                {priorityItems.length === 0 ? (
                  <div className="ecm-rd-priority-empty">
                    <CheckCircle2 size={17} />
                    <span>All caught up — no urgent compliance actions right now.</span>
                  </div>
                ) : (
                  <div className="ecm-rd-priority-list">
                    {priorityItems.map((item) => (
                      <div key={item.customer.id} className="ecm-rd-priority-row">
                        <span className={`ecm-rd-exp-pill ${item.severity}`}>
                          {item.severity === "high" ? "High" : "Medium"}
                        </span>
                        <div
                          className="ecm-rd-priority-info"
                          onClick={() => setInspectCustomerId(item.customer.id)}
                        >
                          <div className="ecm-rd-priority-name" title={item.customer.companyName}>
                            {item.customer.companyName}
                          </div>
                          <div className="ecm-rd-priority-line">
                            <FileText size={11} />
                            <span>{item.issueText}</span>
                          </div>
                          <div className="ecm-rd-priority-line">
                            <Calendar size={11} />
                            <span>{item.dueText}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="ecm-rd-priority-btn"
                          onClick={() => setInspectCustomerId(item.customer.id)}
                        >
                          {item.ctaLabel}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>

          {/* Bottom Full-Width Card: Needs Attention Work Queue */}
          <section id="ecm-rd-attention-queue" className="ecm-rd-card">
            <div className="ecm-rd-queue-header">
              <div>
                <h2 className="ecm-rd-card-title">
                  <FileWarning size={16} /> Needs Attention
                </h2>
                <span className="ecm-rd-queue-sub">
                  Work queue of {queueCounts.all} {queueCounts.all === 1 ? "record" : "records"} needing
                  review, validation, or follow-up.
                </span>
              </div>

              <div className="ecm-rd-queue-controls">
                <div className="ecm-rd-search-wrap">
                  <Search size={13} className="ecm-rd-search-icon" />
                  <input
                    type="text"
                    className="ecm-rd-search-input"
                    placeholder="Search customers..."
                    value={queueSearch}
                    onChange={(e) => {
                      setQueueSearch(e.target.value);
                      setQueuePage(1);
                    }}
                  />
                </div>

                <select
                  className="ecm-rd-select"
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
                  className="ecm-rd-select"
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
                  className="ecm-rd-select"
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
                  <option value="expiring_soon">Expiring</option>
                </select>
              </div>
            </div>

            <div className="ecm-rd-queue-tabs-row">
              <div className="ecm-rd-queue-tabs" role="tablist">
                {(
                  [
                    { key: "all", label: `All (${queueCounts.all})` },
                    { key: "missing", label: `Missing (${queueCounts.missing})` },
                    { key: "invalid", label: `Invalid (${queueCounts.invalid})` },
                    { key: "expiring", label: `Expiring (${queueCounts.expiring})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={attentionTab === tab.key}
                    className={`ecm-rd-qtab ${attentionTab === tab.key ? "is-active" : ""}`}
                    onClick={() => {
                      setAttentionTab(tab.key);
                      setQueueIssueFilter("ALL");
                      setQueuePage(1);
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="ecm-rd-queue-utility">
                {selectedIds.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="ecm-rd-btn-outline"
                      onClick={() => showToast(`Opened Bulk Edit for ${selectedIds.length} records`)}
                    >
                      <Pencil size={12} /> Bulk Edit ({selectedIds.length})
                    </button>
                    <button
                      type="button"
                      className="ecm-rd-btn-outline danger"
                      onClick={handleDeleteSelected}
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="ecm-rd-btn-outline"
                  onClick={() => setActiveModal("nexus")}
                >
                  <MapPin size={12} /> Nexus ({nexusStates.length})
                </button>
                <button
                  type="button"
                  className="ecm-rd-btn-outline"
                  onClick={() => showToast("Dashboard data refreshed")}
                >
                  <RefreshCw size={12} /> Refresh
                </button>
              </div>
            </div>

            <div className="ecm-rd-table-wrap">
              {filteredQueue.length === 0 ? (
                <div className="ecm-rd-empty-queue">
                  <div className="ecm-rd-empty-queue-title">
                    {attentionRecords.length === 0
                      ? "No records currently need attention"
                      : "No records match your current filters"}
                  </div>
                  <p>
                    {attentionRecords.length === 0
                      ? "Every tracked customer has a valid exemption certificate on file."
                      : "Try clearing a filter or switching tabs to view other records."}
                  </p>
                  {(queueStateFilter !== "ALL" ||
                    queueFormFilter !== "ALL" ||
                    queueIssueFilter !== "ALL" ||
                    queueSearch.trim() !== "") && (
                    <button
                      type="button"
                      className="ecm-rd-btn-outline"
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
                <table className="ecm-rd-table">
                  <thead>
                    <tr>
                      <th style={{ width: "36px" }}>
                        <input
                          type="checkbox"
                          checked={allQueueSelected}
                          onChange={() =>
                            setSelectedIds(allQueueSelected ? [] : displayedQueue.map((c) => c.id))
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
                    {displayedQueue.map((customer) => {
                      const issueMeta =
                        customer.status === "missing"
                          ? { label: "Missing", tone: "red", cta: "Request certificate" }
                          : customer.status === "expired"
                            ? { label: "Expired", tone: "red", cta: "Review" }
                            : customer.status === "needs_fix"
                              ? { label: "Invalid", tone: "red", cta: "Validate form" }
                              : { label: "Expiring", tone: "amber", cta: "Send renewal" };

                      return (
                        <tr
                          key={customer.id}
                          className={`ecm-rd-row ${inspectCustomerId === customer.id ? "is-inspected" : ""}`}
                          onClick={() => setInspectCustomerId(customer.id)}
                        >
                          <td onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(customer.id)}
                              onChange={() =>
                                setSelectedIds((prev) =>
                                  prev.includes(customer.id)
                                    ? prev.filter((id) => id !== customer.id)
                                    : [...prev, customer.id]
                                )
                              }
                              aria-label={`Select ${customer.companyName}`}
                            />
                          </td>
                          <td className="ecm-rd-cust-cell">
                            <div className="ecm-rd-cust-name" title={customer.companyName}>
                              {customer.companyName}
                            </div>
                            <div className="ecm-rd-cust-email" title={customer.contactEmail}>
                              {customer.contactEmail}
                            </div>
                          </td>
                          <td className="ecm-rd-state-cell">
                            {customer.stateCode}
                            {customer.additionalStates && customer.additionalStates.length > 0 && (
                              <span className="ecm-rd-multi-st">+{customer.additionalStates.length}</span>
                            )}
                          </td>
                          <td className="ecm-rd-form-cell" title={customer.formNumber}>
                            {customer.formNumber}
                          </td>
                          <td>
                            <span className={`ecm-rd-issue-pill ${issueMeta.tone}`}>
                              {issueMeta.tone === "red" ? <AlertTriangle size={11} /> : <Clock size={11} />}
                              {issueMeta.label}
                            </span>
                          </td>
                          <td className="ecm-rd-date-cell">{fmtDateShort(customer.expirationDate)}</td>
                          <td className="ecm-rd-date-cell">{fmtDateShort(customer.lastActivity)}</td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              className="ecm-rd-next-btn"
                              onClick={() => setInspectCustomerId(customer.id)}
                            >
                              {issueMeta.cta}
                            </button>
                          </td>
                          <td onClick={(e) => e.stopPropagation()} style={{ position: "relative" }}>
                            <button
                              type="button"
                              className="ecm-rd-more-btn"
                              aria-label="More actions"
                              onClick={() =>
                                setOpenRowMenuId((id) => (id === customer.id ? null : customer.id))
                              }
                            >
                              <MoreHorizontal size={15} />
                            </button>

                            {openRowMenuId === customer.id && (
                              <div
                                className="ecm-rd-popover"
                                style={{ top: "36px", right: "8px", width: "188px" }}
                                onMouseLeave={() => setOpenRowMenuId(null)}
                              >
                                <button
                                  type="button"
                                  className="ecm-rd-popover-item"
                                  onClick={() => {
                                    setInspectCustomerId(customer.id);
                                    setOpenRowMenuId(null);
                                  }}
                                >
                                  <Search size={13} />
                                  <div>
                                    <strong>Inspect &amp; Review</strong>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  className="ecm-rd-popover-item"
                                  onClick={() => {
                                    showToast(`Sent email request to ${customer.contactEmail}`);
                                    setOpenRowMenuId(null);
                                  }}
                                >
                                  <Mail size={13} />
                                  <div>
                                    <strong>Send Email Request</strong>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  className="ecm-rd-popover-item"
                                  onClick={() => {
                                    showToast("Opened Buyer Upload Portal in new tab");
                                    setOpenRowMenuId(null);
                                  }}
                                >
                                  <ExternalLink size={13} />
                                  <div>
                                    <strong>Open Buyer Portal</strong>
                                  </div>
                                </button>
                                <button
                                  type="button"
                                  className="ecm-rd-popover-item"
                                  onClick={() => {
                                    showToast("Copied Buyer Portal link to clipboard");
                                    setOpenRowMenuId(null);
                                  }}
                                >
                                  <Copy size={13} />
                                  <div>
                                    <strong>Copy Portal Link</strong>
                                  </div>
                                </button>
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

            {filteredQueue.length > 0 && (
              <div className="ecm-rd-queue-footer">
                <span>
                  Showing {(safeQueuePage - 1) * QUEUE_PAGE_SIZE + 1}–
                  {Math.min(safeQueuePage * QUEUE_PAGE_SIZE, filteredQueue.length)} of{" "}
                  {filteredQueue.length} record{filteredQueue.length === 1 ? "" : "s"} · Click any row to
                  inspect details
                </span>
                <div className="ecm-rd-queue-footer-right">
                  <button
                    type="button"
                    className="ecm-rd-link-btn"
                    onClick={() => showToast("Opens full Exempt Customers directory")}
                  >
                    View all customers <ArrowRight size={13} />
                  </button>
                  {totalQueuePages > 1 && (
                    <div className="ecm-rd-page-btns">
                      <button
                        type="button"
                        aria-label="Previous page"
                        disabled={safeQueuePage <= 1}
                        onClick={() => setQueuePage((p) => Math.max(1, p - 1))}
                      >
                        <ChevronLeft size={14} />
                      </button>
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
        </main>
      </div>

      {/* Interactive Customer Detail Slide-Over Drawer */}
      {inspectedCustomer && (
        <div className="ecm-rd-backdrop" onClick={() => setInspectCustomerId(null)}>
          <div
            className="ecm-rd-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Customer certificate details"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="ecm-rd-drawer-head">
              <div>
                <h2 className="ecm-rd-drawer-title">{inspectedCustomer.companyName}</h2>
                <div style={{ fontSize: "12.5px", color: "#435a7a", marginTop: "3px" }}>
                  {inspectedCustomer.contactEmail}
                </div>
              </div>
              <button
                type="button"
                className="ecm-rd-more-btn"
                aria-label="Close drawer"
                onClick={() => setInspectCustomerId(null)}
              >
                <X size={17} />
              </button>
            </div>

            <div className="ecm-rd-drawer-body">
              <div className="ecm-rd-detail-grid">
                <div className="ecm-rd-detail-box">
                  <label>Primary State</label>
                  <div>{inspectedCustomer.stateCode}</div>
                </div>
                <div className="ecm-rd-detail-box">
                  <label>Status</label>
                  <div style={{ textTransform: "capitalize" }}>
                    {inspectedCustomer.status.replace("_", " ")}
                  </div>
                </div>
                <div className="ecm-rd-detail-box">
                  <label>Certificate / Form</label>
                  <div>{inspectedCustomer.formNumber}</div>
                </div>
                <div className="ecm-rd-detail-box">
                  <label>Expiration Date</label>
                  <div>{fmtDateShort(inspectedCustomer.expirationDate)}</div>
                </div>
                <div className="ecm-rd-detail-box">
                  <label>Tax ID / Permit</label>
                  <div>{inspectedCustomer.taxId || "Not on file yet"}</div>
                </div>
                <div className="ecm-rd-detail-box">
                  <label>Last Activity</label>
                  <div>{fmtDateShort(inspectedCustomer.lastActivity)}</div>
                </div>
              </div>
            </div>

            <div className="ecm-rd-drawer-foot">
              <button
                type="button"
                className="ecm-rd-btn-outline"
                onClick={() => {
                  showToast(`Sent certificate request email to ${inspectedCustomer.contactEmail}`);
                  setInspectCustomerId(null);
                }}
              >
                <Mail size={13} /> Send Request
              </button>
              <button
                type="button"
                className="ecm-rd-next-btn"
                onClick={() => handleMarkValid(inspectedCustomer.id)}
              >
                Mark as Valid
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Customer */}
      {activeModal === "add_customer" && (
        <div className="ecm-rd-modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="ecm-rd-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="ecm-rd-modal-head">
              <h3>Add Exempt Customer</h3>
              <button type="button" className="ecm-rd-modal-close" onClick={() => setActiveModal(null)}>
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleAddDemoCustomer}>
              <div className="ecm-rd-modal-body">
                <div className="ecm-rd-field">
                  <label htmlFor="rd-new-company">Company Name</label>
                  <input
                    id="rd-new-company"
                    type="text"
                    required
                    placeholder="e.g., Horizon Cloud Systems Inc."
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                  />
                </div>
                <div className="ecm-rd-field">
                  <label htmlFor="rd-new-email">Billing / Tax Contact Email</label>
                  <input
                    id="rd-new-email"
                    type="email"
                    placeholder="tax@horizoncloud.com"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                </div>
                <div className="ecm-rd-field">
                  <label htmlFor="rd-new-state">Primary Exemption State</label>
                  <select id="rd-new-state" value={newState} onChange={(e) => setNewState(e.target.value)}>
                    {["CA", "TX", "NY", "FL", "WA", "IL", "MA"].map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="ecm-rd-modal-foot">
                <button type="button" className="ecm-rd-btn-outline" onClick={() => setActiveModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="ecm-rd-next-btn">
                  Create Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Set Up Alerts */}
      {activeModal === "alerts" && (
        <div className="ecm-rd-modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="ecm-rd-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="ecm-rd-modal-head">
              <h3>Automated Renewal &amp; Missing Alerts</h3>
              <button type="button" className="ecm-rd-modal-close" onClick={() => setActiveModal(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="ecm-rd-modal-body">
              <p style={{ margin: 0 }}>
                Automatically email customers before certificates expire or when required forms are missing.
              </p>
              <div className="ecm-rd-field">
                <label htmlFor="rd-alert-days">Send first renewal reminder</label>
                <select id="rd-alert-days" value={alertDays} onChange={(e) => setAlertDays(e.target.value)}>
                  <option value="60">60 days before expiration</option>
                  <option value="30">30 days before expiration</option>
                  <option value="14">14 days before expiration</option>
                </select>
              </div>
            </div>
            <div className="ecm-rd-modal-foot">
              <button type="button" className="ecm-rd-btn-outline" onClick={() => setActiveModal(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="ecm-rd-next-btn"
                onClick={() => {
                  setActiveModal(null);
                  showToast(`Saved automated alerts (${alertDays} days before expiry)`);
                }}
              >
                Save Alert Rules
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nexus States */}
      {activeModal === "nexus" && (
        <div className="ecm-rd-modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="ecm-rd-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <div className="ecm-rd-modal-head">
              <h3>Tracked Nexus States ({nexusStates.length})</h3>
              <button type="button" className="ecm-rd-modal-close" onClick={() => setActiveModal(null)}>
                <X size={15} />
              </button>
            </div>
            <div className="ecm-rd-modal-body">
              <p style={{ margin: 0 }}>
                Toggle states where your SaaS business currently holds sales tax nexus.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {["CA", "TX", "NY", "FL", "WA", "IL", "MA", "PA", "OH", "GA"].map((st) => {
                  const active = nexusStates.includes(st);
                  return (
                    <button
                      key={st}
                      type="button"
                      className={active ? "ecm-rd-next-btn" : "ecm-rd-btn-outline"}
                      onClick={() =>
                        setNexusStates((prev) =>
                          prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
                        )
                      }
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="ecm-rd-modal-foot">
              <button type="button" className="ecm-rd-next-btn" onClick={() => setActiveModal(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="ecm-rd-toast" role="status" aria-live="polite">
          <CheckCircle2 size={15} color="#93c5fd" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Floating Bottom Stress-Test Bar (Demo Data / Worst Case / All Clear) */}
      <div className="ecm-rd-mode-dock" role="region" aria-label="Preview state switcher">
        <span className="ecm-rd-mode-label">Preview State:</span>
        <button
          type="button"
          className={`ecm-rd-mode-btn ${datasetMode === "demo" ? "is-active" : ""}`}
          onClick={() => switchDataset("demo")}
        >
          Demo Data
        </button>
        <button
          type="button"
          className={`ecm-rd-mode-btn ${datasetMode === "worst_case" ? "is-active" : ""}`}
          onClick={() => switchDataset("worst_case")}
        >
          Worst Case
        </button>
        <button
          type="button"
          className={`ecm-rd-mode-btn ${datasetMode === "empty" ? "is-active" : ""}`}
          onClick={() => switchDataset("empty")}
        >
          All Clear
        </button>
      </div>
    </div>
  );
}
