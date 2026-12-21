"use client";

import { NEW_PASSWORD_MIN_LENGTH } from "@/lib/ecm/ecmPasswordPolicy";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  FileCheck2,
  Globe,
  Headphones,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sliders,
  TrendingUp,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { AdminSupportDesk } from "@/components/admin/AdminSupportDesk";
import {
  FounderOrgDetailPage,
  type FounderAuditItem,
  type FounderCertItem,
  type FounderEmailLogItem,
  type FounderOrg,
  type PlanTier,
  type SubStatus,
} from "@/components/admin/FounderOrgDetailPage";
import {
  FounderBillingPage,
  type FounderWebhookEvent,
} from "@/components/admin/FounderBillingPage";
import {
  FounderUsersPage,
  type FounderAuthUser,
} from "@/components/admin/FounderUsersPage";
import { FounderCustomerPreview } from "@/components/admin/FounderCustomerPreview";
import { FounderSiteControlsPage } from "@/components/admin/FounderSiteControlsPage";
import { FounderPaginationBar } from "@/components/admin/FounderPaginationBar";
import { FounderConfirmModal } from "@/components/admin/FounderConfirmModal";
import { clampPageIndex } from "@/lib/admin/founderPagination";
import type { SupportDeskSettings } from "@/lib/ecm/ecmSupportTypes";
import { playSupportChime } from "@/lib/admin/supportChime";
import "@/components/admin/AdminDashboardStyles.css";

type AdminSection =
  | "overview"
  | "support"
  | "accounts"
  | "billing"
  | "leads"
  | "certificates"
  | "users"
  | "emails"
  | "teams"
  | "audit"
  | "controls";

type AdminOrg = FounderOrg;
type AdminCertificate = FounderCertItem;
type AdminEmailLog = FounderEmailLogItem;
type AdminAuditEvent = FounderAuditItem;
type AdminWebhookEvent = FounderWebhookEvent;

interface AdminData {
  generatedAt: string;
  founderEmail: string;
  kpis: {
    totalOrgs: number;
    totalAuthUsers: number;
    activePaidCount: number;
    compCount: number;
    trialingCount: number;
    onHoldCount: number;
    cancelledCount: number;
    pendingPaymentCount: number;
    mrr: number;
    arr: number;
    planCounts: Record<PlanTier, number>;
    totalCustomers: number;
    totalCertificates: number;
    totalStorageBytes: number;
    totalTeamSeats: number;
    emailStats: {
      total: number;
      delivered: number;
      opened: number;
      uploaded: number;
      failed: number;
      sent: number;
    };
  };
  pagination?: {
    totalOrgs: number;
    totalCustomers: number;
    totalCertificates: number;
    loadedCertificates: number;
    totalEmailLogs: number;
    loadedEmailLogs: number;
    totalAuditEvents: number;
    loadedAuditEvents: number;
    totalWebhookEvents: number;
    loadedWebhookEvents: number;
  };
  monthlyTrends: Array<{
    month: string;
    label: string;
    newOrgs: number;
    newCustomers: number;
    certsUploaded: number;
    emailsSent: number;
  }>;
  organizations: AdminOrg[];
  certificates: AdminCertificate[];
  emailLogs: AdminEmailLog[];
  auditEvents: AdminAuditEvent[];
  webhookEvents: AdminWebhookEvent[];
  authUsers?: FounderAuthUser[];
  marketingLeads?: Array<{
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    audienceName: string;
    unsubscribed: boolean;
    createdAt: string;
  }>;
  siteSettings?: SupportDeskSettings;
  warnings?: string[];
}

const STATUS_META: Record<string, { tone: string; label: string }> = {
  active: { tone: "tone-green", label: "Active" },
  trialing: { tone: "tone-sage", label: "Trialing" },
  pending_payment: { tone: "tone-amber", label: "Pending" },
  on_hold: { tone: "tone-terra", label: "On Hold" },
  cancelled: { tone: "tone-red", label: "Cancelled" },
  expired: { tone: "tone-neutral", label: "Expired" },
  approved: { tone: "tone-green", label: "Approved" },
  pending_review: { tone: "tone-amber", label: "Pending Review" },
  rejected: { tone: "tone-red", label: "Rejected" },
  valid: { tone: "tone-green", label: "Valid" },
  expiring_soon: { tone: "tone-amber", label: "Expiring" },
  needs_fix: { tone: "tone-red", label: "Needs Fix" },
  missing: { tone: "tone-neutral", label: "Missing" },
  delivered: { tone: "tone-green", label: "Delivered" },
  opened: { tone: "tone-sage", label: "Opened" },
  uploaded: { tone: "tone-sage", label: "Uploaded" },
  failed: { tone: "tone-red", label: "Failed" },
  sent: { tone: "tone-neutral", label: "Sent" },
  verified: { tone: "tone-green", label: "Verified" },
  pending: { tone: "tone-amber", label: "Pending" },
};

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function fmtTime(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function fmtBytes(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function StatusPill({ status, extra }: { status: string; extra?: string }) {
  const m = STATUS_META[status] || { tone: "tone-neutral", label: status };
  return (
    <span className={`stc-adm-pill ${m.tone}`}>
      {m.label}
      {extra ? ` (${extra})` : ""}
    </span>
  );
}

export interface AdminDashboardEmbeddedProps {
  founderEmail?: string | null;
  onSignOut?: () => void;
  extraHeaderButton?: React.ReactNode;
  initialSection?: AdminSection;
}

export default function AdminDashboardClient({
  embeddedMode,
}: {
  embeddedMode?: AdminDashboardEmbeddedProps;
} = {}) {
  const isEmbedded = Boolean(embeddedMode);
  const [authChecked, setAuthChecked] = useState(isEmbedded);
  const [authenticated, setAuthenticated] = useState(isEmbedded);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [allowedEmail, setAllowedEmail] = useState(embeddedMode?.founderEmail || "");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(false);
  const [section, setSection] = useState<AdminSection>(embeddedMode?.initialSection || "overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [supportUnread, setSupportUnread] = useState<number>(0);
  const prevSupportUnreadRef = useRef<number | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Filters
  const [orgSearch, setOrgSearch] = useState("");
  const [orgStatusFilter, setOrgStatusFilter] = useState("all");
  const [orgPlanFilter, setOrgPlanFilter] = useState("all");
  const [orgHealthFilter, setOrgHealthFilter] = useState("all");
  const [leadSearch, setLeadSearch] = useState("");
  const [leadOptInFilter, setLeadOptInFilter] = useState<"all" | "subscribed" | "report_only">("all");
  const [certSearch, setCertSearch] = useState("");
  const [certStatusFilter, setCertStatusFilter] = useState("all");
  const [emailSearch, setEmailSearch] = useState("");
  const [auditSearch, setAuditSearch] = useState("");
  const [orgsPage, setOrgsPage] = useState(1);
  const [leadsPage, setLeadsPage] = useState(1);
  const [certsPage, setCertsPage] = useState(1);
  const [emailsPage, setEmailsPage] = useState(1);
  const [auditsPage, setAuditsPage] = useState(1);
  const [webhooksPage, setWebhooksPage] = useState(1);
  const [loadingMoreTable, setLoadingMoreTable] = useState<string | null>(null);
  const [trendMetric, setTrendMetric] = useState<
    "newOrgs" | "newCustomers" | "certsUploaded" | "emailsSent"
  >("newCustomers");

  // Full-Page Customer 360, Global Search (Cmd+K), Bulk Selections & Email Modal
  const [selectedOrgId, setSelectedOrgId] = useState<string | null>(null);
  const [previewOrgId, setPreviewOrgId] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<{
    tone: "danger" | "warn" | "primary";
    title: string;
    description: string;
    confirmButtonLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([]);
  const [selectedCertIds, setSelectedCertIds] = useState<string[]>([]);
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [bulkPlanTarget, setBulkPlanTarget] = useState<PlanTier>("growth");
  const [emailModalRecipients, setEmailModalRecipients] = useState<
    Array<{ email: string; name?: string }> | null
  >(null);
  const [emailModalSubject, setEmailModalSubject] = useState("");
  const [emailModalMessage, setEmailModalMessage] = useState("");

  // Create org state
  const [newCompany, setNewCompany] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPlan, setNewPlan] = useState<PlanTier>("growth");
  const [newStatus, setNewStatus] = useState<"active" | "trialing">("active");
  const [newInterval, setNewInterval] = useState<"monthly" | "annual">("monthly");
  const [newComp, setNewComp] = useState(true);

  const showNotice = useCallback((type: "ok" | "err", text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ type, text });
    const durationMs = text.length > 90 ? 6000 : 4000;
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/", { credentials: "same-origin", cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        setLoading(false);
        return;
      }
      const json = await res.json();
      if (json.ok) {
        setData(json as AdminData);
      } else {
        showNotice("err", json.error || "Failed to load admin data.");
      }
    } catch {
      showNotice("err", "Could not reach local admin API.");
    } finally {
      setLoading(false);
    }
  }, [showNotice]);

  useEffect(() => {
    if (isEmbedded) {
      setAuthenticated(true);
      setAuthChecked(true);
      void loadData();
      return;
    }
    fetch("/api/admin/auth/", { credentials: "same-origin", cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        setAuthenticated(Boolean(j.authenticated));
        setNeedsSetup(Boolean(j.needsSetup));
        if (j.allowedEmail) setAllowedEmail(j.allowedEmail);
        setAuthChecked(true);
        if (j.authenticated) {
          void loadData();
        }
      })
      .catch(() => setAuthChecked(true));
  }, [isEmbedded, loadData]);

  // Keep baseline unread count synced while actively viewing the Support tab
  useEffect(() => {
    if (section === "support") {
      prevSupportUnreadRef.current = supportUnread;
    }
  }, [section, supportUnread]);

  // Global background support listener so Founder Desk chimes & updates live on ANY tab
  useEffect(() => {
    if (!authenticated || section === "support") {
      return;
    }
    let cancelled = false;
    const pollUnread = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/support-desk/", { credentials: "same-origin", cache: "no-store" });
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        if (cancelled || !json?.ok) return;
        const threadsList = Array.isArray(json.threads) ? json.threads : [];
        const unread = threadsList.reduce(
          (sum: number, t: { unreadByAdmin?: number }) => sum + (Number(t?.unreadByAdmin) || 0),
          0
        );
        setSupportUnread(unread);
        if (prevSupportUnreadRef.current !== null && unread > prevSupportUnreadRef.current) {
          playSupportChime();
          showNotice("ok", `New live support message (${unread} unread) — click Support to reply.`);
        }
        prevSupportUnreadRef.current = unread;
      } catch {
        /* ignore background poll errors */
      }
    };
    void pollUnread();
    const timer = window.setInterval(() => void pollUnread(), 5_000);
    const onVis = () => {
      if (!document.hidden) void pollUnread();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [authenticated, section, showNotice]);

  const selectedOrg = useMemo(
    () => data?.organizations.find((o) => o.id === selectedOrgId) || null,
    [data, selectedOrgId]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      const res = await fetch("/api/admin/auth/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: needsSetup ? "setup" : "login",
          email: loginEmail,
          password: loginPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setAuthError(json.error || "Sign-in failed.");
      } else {
        setAuthenticated(true);
        setNeedsSetup(false);
        setLoginPassword("");
        await loadData();
      }
    } catch {
      setAuthError("Could not reach the local server.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    if (embeddedMode?.onSignOut) {
      embeddedMode.onSignOut();
      return;
    }
    await fetch("/api/admin/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "logout" }),
    });
    setAuthenticated(false);
    setData(null);
    setSelectedOrgId(null);
  }

  async function runAdminAction(payload: Record<string, unknown>, successMsg: string) {
    setBusyAction(true);
    try {
      const res = await fetch("/api/admin/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        showNotice("err", json.error || "Action failed.");
        return false;
      }
      const hasPartialFailure =
        typeof json.failedCount === "number" && json.failedCount > 0;
      const warningText =
        typeof json.warning === "string" && json.warning.trim()
          ? json.warning.trim()
          : "";
      const noticeText =
        hasPartialFailure && warningText
          ? warningText
          : warningText
          ? `${successMsg} Note: ${warningText}`
          : successMsg;
      showNotice("ok", noticeText);
      await loadData();
      return true;
    } catch {
      showNotice("err", "Could not complete that action.");
      return false;
    } finally {
      setBusyAction(false);
    }
  }

  async function handleViewCertPdf(filePath: string) {
    const res = await fetch("/api/admin/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "get_certificate_url", filePath }),
    });
    const json = await res.json();
    if (json.ok && json.url) {
      window.open(json.url, "_blank", "noopener,noreferrer");
    } else {
      showNotice("err", json.error || "Could not open PDF.");
    }
  }

  const filteredOrgs = useMemo(() => {
    if (!data) return [];
    const q = orgSearch.trim().toLowerCase();
    return data.organizations.filter((o) => {
      if (orgStatusFilter !== "all" && o.subscriptionStatus !== orgStatusFilter) return false;
      if (orgPlanFilter !== "all" && o.planTier !== orgPlanFilter) return false;
      if (orgHealthFilter === "upgrade_ready" && !o.upgradeReady) return false;
      if (
        orgHealthFilter !== "all" &&
        orgHealthFilter !== "upgrade_ready" &&
        (o.healthBand || "healthy") !== orgHealthFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        o.companyName.toLowerCase().includes(q) ||
        o.replyToEmail.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q)
      );
    });
  }, [data, orgSearch, orgStatusFilter, orgPlanFilter, orgHealthFilter]);

  const filteredLeads = useMemo(() => {
    const leads = data?.marketingLeads || [];
    const q = leadSearch.trim().toLowerCase();
    return leads.filter((l) => {
      if (leadOptInFilter === "subscribed" && l.unsubscribed) return false;
      if (leadOptInFilter === "report_only" && !l.unsubscribed) return false;
      if (!q) return true;
      return (
        l.email.toLowerCase().includes(q) ||
        (l.firstName || "").toLowerCase().includes(q) ||
        (l.lastName || "").toLowerCase().includes(q) ||
        (l.audienceName || "").toLowerCase().includes(q)
      );
    });
  }, [data, leadSearch, leadOptInFilter]);

  const cmdResults = useMemo(() => {
    if (!data) return { orgs: [] as AdminOrg[], certs: [] as AdminCertificate[], leads: [] as NonNullable<AdminData["marketingLeads"]> };
    const q = cmdQuery.trim().toLowerCase();
    const orgs = data.organizations
      .filter((o) =>
        !q
          ? true
          : o.companyName.toLowerCase().includes(q) ||
            o.replyToEmail.toLowerCase().includes(q) ||
            o.customers.some(
              (c) =>
                c.companyName.toLowerCase().includes(q) ||
                c.contactEmail.toLowerCase().includes(q)
            )
      )
      .slice(0, 6);
    const certs = q
      ? data.certificates
          .filter(
            (c) =>
              c.buyerLegalName.toLowerCase().includes(q) ||
              c.taxId.toLowerCase().includes(q) ||
              c.orgName.toLowerCase().includes(q) ||
              c.stateCode.toLowerCase().includes(q)
          )
          .slice(0, 5)
      : [];
    const leads = q
      ? (data.marketingLeads || [])
          .filter(
            (l) =>
              l.email.toLowerCase().includes(q) ||
              (l.firstName || "").toLowerCase().includes(q) ||
              (l.lastName || "").toLowerCase().includes(q)
          )
          .slice(0, 5)
      : [];
    return { orgs, certs, leads };
  }, [data, cmdQuery]);

  function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
    const safeCell = (raw: unknown) => {
      const str = String(raw ?? "");
      const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const csv = [
      headers.map(safeCell).join(","),
      ...rows.map((r) => r.map(safeCell).join(",")),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function openEmailModal(
    recipients: Array<{ email: string; name?: string }>,
    prefill?: { subject?: string; message?: string }
  ) {
    const clean = recipients.filter((r) => r.email && r.email.includes("@"));
    if (clean.length === 0) {
      showNotice("err", "No valid email addresses selected.");
      return;
    }
    setEmailModalRecipients(clean);
    setEmailModalSubject(prefill?.subject || "");
    setEmailModalMessage(prefill?.message || "");
  }

  const filteredCerts = useMemo(() => {
    if (!data) return [];
    const q = certSearch.trim().toLowerCase();
    return data.certificates.filter((c) => {
      if (certStatusFilter !== "all" && c.reviewStatus !== certStatusFilter) return false;
      if (!q) return true;
      return (
        c.orgName.toLowerCase().includes(q) ||
        c.buyerLegalName.toLowerCase().includes(q) ||
        c.stateCode.toLowerCase().includes(q) ||
        c.formNumber.toLowerCase().includes(q) ||
        c.taxId.toLowerCase().includes(q)
      );
    });
  }, [data, certSearch, certStatusFilter]);

  const filteredEmails = useMemo(() => {
    if (!data) return [];
    const q = emailSearch.trim().toLowerCase();
    if (!q) return data.emailLogs;
    return data.emailLogs.filter(
      (e) =>
        e.orgName.toLowerCase().includes(q) ||
        e.recipientEmail.toLowerCase().includes(q) ||
        e.recipientCompany.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q)
    );
  }, [data, emailSearch]);

  const filteredAudits = useMemo(() => {
    if (!data) return [];
    const q = auditSearch.trim().toLowerCase();
    if (!q) return data.auditEvents;
    return data.auditEvents.filter(
      (a) =>
        a.orgName.toLowerCase().includes(q) ||
        a.actor.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q)
    );
  }, [data, auditSearch]);

  useEffect(() => {
    setOrgsPage(1);
  }, [orgSearch, orgStatusFilter, orgPlanFilter, orgHealthFilter]);
  useEffect(() => {
    setLeadsPage(1);
  }, [leadSearch, leadOptInFilter]);
  useEffect(() => {
    setCertsPage(1);
  }, [certSearch, certStatusFilter]);
  useEffect(() => {
    setEmailsPage(1);
  }, [emailSearch]);
  useEffect(() => {
    setAuditsPage(1);
  }, [auditSearch]);

  const TABLE_PAGE_SIZE = 50;
  const safeOrgsPage = clampPageIndex(orgsPage, filteredOrgs.length, TABLE_PAGE_SIZE);
  const pagedOrgs = useMemo(() => {
    const start = (safeOrgsPage - 1) * TABLE_PAGE_SIZE;
    return filteredOrgs.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredOrgs, safeOrgsPage]);

  const safeLeadsPage = clampPageIndex(leadsPage, filteredLeads.length, TABLE_PAGE_SIZE);
  const pagedLeads = useMemo(() => {
    const start = (safeLeadsPage - 1) * TABLE_PAGE_SIZE;
    return filteredLeads.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredLeads, safeLeadsPage]);

  const safeCertsPage = clampPageIndex(certsPage, filteredCerts.length, TABLE_PAGE_SIZE);
  const pagedCerts = useMemo(() => {
    const start = (safeCertsPage - 1) * TABLE_PAGE_SIZE;
    return filteredCerts.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredCerts, safeCertsPage]);

  const safeEmailsPage = clampPageIndex(emailsPage, filteredEmails.length, TABLE_PAGE_SIZE);
  const pagedEmails = useMemo(() => {
    const start = (safeEmailsPage - 1) * TABLE_PAGE_SIZE;
    return filteredEmails.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredEmails, safeEmailsPage]);

  const safeAuditsPage = clampPageIndex(auditsPage, filteredAudits.length, TABLE_PAGE_SIZE);
  const pagedAudits = useMemo(() => {
    const start = (safeAuditsPage - 1) * TABLE_PAGE_SIZE;
    return filteredAudits.slice(start, start + TABLE_PAGE_SIZE);
  }, [filteredAudits, safeAuditsPage]);

  const allWebhooks = data?.webhookEvents || [];
  const safeWebhooksPage = clampPageIndex(webhooksPage, allWebhooks.length, TABLE_PAGE_SIZE);
  const pagedWebhooks = useMemo(() => {
    const start = (safeWebhooksPage - 1) * TABLE_PAGE_SIZE;
    return allWebhooks.slice(start, start + TABLE_PAGE_SIZE);
  }, [allWebhooks, safeWebhooksPage]);

  const loadMoreCollection = useCallback(
    async (table: "certificates" | "email_logs" | "audit_events" | "webhook_events") => {
      if (!data || loadingMoreTable) return;
      const currentOffset =
        table === "certificates"
          ? data.certificates.length
          : table === "email_logs"
            ? data.emailLogs.length
            : table === "audit_events"
              ? data.auditEvents.length
              : data.webhookEvents.length;
      setLoadingMoreTable(table);
      try {
        const res = await fetch(
          `/api/admin/?scope=page&table=${encodeURIComponent(table)}&offset=${currentOffset}&limit=250`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (!res.ok || !json.ok || !Array.isArray(json.items)) {
          showNotice("err", json.error || "Could not load additional records.");
          return;
        }
        const totalCount = typeof json.totalCount === "number" ? json.totalCount : undefined;
        setData((prev) => {
          if (!prev) return prev;
          const prevPag = prev.pagination;
          if (table === "certificates") {
            const seen = new Set(prev.certificates.map((c) => c.id));
            const merged = [
              ...prev.certificates,
              ...(json.items as AdminCertificate[]).filter((c) => !seen.has(c.id)),
            ];
            return {
              ...prev,
              certificates: merged,
              pagination: prevPag
                ? {
                    ...prevPag,
                    loadedCertificates: merged.length,
                    totalCertificates: Math.max(prevPag.totalCertificates, totalCount ?? merged.length),
                  }
                : prevPag,
            };
          }
          if (table === "email_logs") {
            const seen = new Set(prev.emailLogs.map((e) => e.id));
            const merged = [
              ...prev.emailLogs,
              ...(json.items as AdminEmailLog[]).filter((e) => !seen.has(e.id)),
            ];
            return {
              ...prev,
              emailLogs: merged,
              pagination: prevPag
                ? {
                    ...prevPag,
                    loadedEmailLogs: merged.length,
                    totalEmailLogs: Math.max(prevPag.totalEmailLogs, totalCount ?? merged.length),
                  }
                : prevPag,
            };
          }
          if (table === "audit_events") {
            const seen = new Set(prev.auditEvents.map((a) => a.id));
            const merged = [
              ...prev.auditEvents,
              ...(json.items as AdminAuditEvent[]).filter((a) => !seen.has(a.id)),
            ];
            return {
              ...prev,
              auditEvents: merged,
              pagination: prevPag
                ? {
                    ...prevPag,
                    loadedAuditEvents: merged.length,
                    totalAuditEvents: Math.max(prevPag.totalAuditEvents, totalCount ?? merged.length),
                  }
                : prevPag,
            };
          }
          const seen = new Set(prev.webhookEvents.map((w) => w.webhookId));
          const merged = [
            ...prev.webhookEvents,
            ...(json.items as AdminWebhookEvent[]).filter((w) => !seen.has(w.webhookId)),
          ];
          return {
            ...prev,
            webhookEvents: merged,
            pagination: prevPag
              ? {
                  ...prevPag,
                  loadedWebhookEvents: merged.length,
                  totalWebhookEvents: Math.max(prevPag.totalWebhookEvents, totalCount ?? merged.length),
                }
              : prevPag,
          };
        });
      } catch {
        showNotice("err", "Could not load additional records.");
      } finally {
        setLoadingMoreTable(null);
      }
    },
    [data, loadingMoreTable, showNotice]
  );

  const loadMoreOrgCustomers = useCallback(
    async (orgId: string) => {
      if (!data || loadingMoreTable) return;
      const targetOrg = data.organizations.find((o) => o.id === orgId);
      if (!targetOrg) return;
      const key = `org_customers:${orgId}`;
      setLoadingMoreTable(key);
      try {
        const res = await fetch(
          `/api/admin/?scope=page&table=org_customers&orgId=${encodeURIComponent(orgId)}&offset=${targetOrg.customers.length}&limit=250`,
          { cache: "no-store" }
        );
        const json = await res.json();
        if (!res.ok || !json.ok || !Array.isArray(json.items)) {
          showNotice("err", json.error || "Could not load more buyers.");
          return;
        }
        setData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            organizations: prev.organizations.map((o) => {
              if (o.id !== orgId) return o;
              const seen = new Set(o.customers.map((c) => c.id));
              const added = (json.items as AdminOrg["customers"]).filter((c) => !seen.has(c.id));
              return {
                ...o,
                customers: [...o.customers, ...added],
                customerCount: Math.max(
                  o.customerCount,
                  typeof json.totalCount === "number" ? json.totalCount : o.customers.length + added.length
                ),
              };
            }),
          };
        });
      } catch {
        showNotice("err", "Could not load more buyers.");
      } finally {
        setLoadingMoreTable(null);
      }
    },
    [data, loadingMoreTable, showNotice]
  );

  const selectSection = (next: AdminSection) => {
    setSelectedOrgId(null);
    setPreviewOrgId(null);
    setSection(next);
    setMobileNavOpen(false);
  };

  /* ---------- Checking Session ---------- */
  if (!authChecked) {
    return (
      <div className="stc-adm-shell">
        <div className="stc-adm-auth-wrap">
          <div className="stc-adm-auth-card" style={{ alignItems: "center", textAlign: "center" }}>
            <ShieldCheck size={26} color="#17231d" />
            <div style={{ fontSize: 14, fontWeight: 600, color: "#5b685c" }}>
              Checking local founder session…
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Sign-In Screen ---------- */
  if (!authenticated) {
    return (
      <div className="stc-adm-shell">
        <div className="stc-adm-auth-wrap">
          <div className="stc-adm-auth-card">
            <span className="stc-adm-auth-crest">
              <ShieldCheck size={14} /> SaaSTaxCalc Founder Desk
            </span>

            <div>
              <h1 className="stc-adm-auth-title">Sign in to your desk</h1>
              <p className="stc-adm-auth-sub">
                {allowedEmail
                  ? `Private local workspace locked to ${allowedEmail}.`
                  : "Private local workspace on this Mac only."}
              </p>
            </div>

            {needsSetup && (
              <div className="stc-adm-alert-info">
                First-time setup: enter your founder email and choose a password to create your local admin login.
              </div>
            )}

            <form onSubmit={handleLogin} className="stc-adm-auth-form">
              <div className="stc-adm-field">
                <label className="stc-adm-label" htmlFor="founder-email">
                  Founder email
                </label>
                <input
                  id="founder-email"
                  type="email"
                  className="stc-adm-input"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@saastaxcalc.com"
                  required
                />
              </div>

              <div className="stc-adm-field">
                <label className="stc-adm-label" htmlFor="founder-pass">
                  {needsSetup ? "Create founder password" : "Password"}
                </label>
                <input
                  id="founder-pass"
                  type="password"
                  className="stc-adm-input"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  required
                  minLength={6}
                  placeholder="Enter password"
                />
              </div>

              {authError && <div className="stc-adm-alert-err">{authError}</div>}

              <button
                type="submit"
                disabled={authBusy}
                className="stc-adm-btn-primary"
                style={{ width: "100%", padding: "11px 16px", marginTop: 2 }}
              >
                <Lock size={14} />
                {authBusy
                  ? "Verifying…"
                  : needsSetup
                  ? "Create founder login"
                  : "Enter Founder Desk"}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const kpis = data?.kpis;
  const maxTrendVal = Math.max(1, ...(data?.monthlyTrends.map((m) => m[trendMetric]) || [1]));
  const deliveryRate =
    kpis && kpis.emailStats.total > 0
      ? Math.round(
          ((kpis.emailStats.total - kpis.emailStats.failed) / kpis.emailStats.total) * 100
        )
      : 100;

  const navGroups: Array<{
    label: string;
    items: Array<{
      id: AdminSection;
      label: string;
      icon: React.ComponentType<{ size?: number }>;
      count: number | null;
      alert?: boolean;
    }>;
  }> = [
    {
      label: "Pulse",
      items: [
        { id: "overview", label: "Overview", icon: LayoutDashboard, count: null },
        {
          id: "support",
          label: "Support & Tickets",
          icon: MessageSquare,
          count: supportUnread,
          alert: supportUnread > 0,
        },
      ],
    },
    {
      label: "Customers",
      items: [
        { id: "accounts", label: "Accounts & Plans", icon: Building2, count: kpis?.totalOrgs ?? 0 },
        {
          id: "billing",
          label: "Billing & Revenue",
          icon: CreditCard,
          count: (kpis?.onHoldCount ?? 0) + (kpis?.pendingPaymentCount ?? 0),
          alert: (kpis?.onHoldCount ?? 0) + (kpis?.pendingPaymentCount ?? 0) > 0,
        },
        {
          id: "leads",
          label: "Assessment Leads",
          icon: Mail,
          count: data?.marketingLeads?.length ?? 0,
        },
        {
          id: "certificates",
          label: "Certificates",
          icon: FileCheck2,
          count: kpis?.totalCertificates ?? 0,
        },
      ],
    },
    {
      label: "Operations",
      items: [
        {
          id: "users",
          label: "Users & Logins",
          icon: ShieldCheck,
          count: data?.authUsers?.length ?? kpis?.totalAuthUsers ?? 0,
        },
        {
          id: "emails",
          label: "Emails & Delivery",
          icon: Mail,
          count: kpis?.emailStats.total ?? 0,
        },
        {
          id: "teams",
          label: "Teams & Domains",
          icon: Users,
          count: kpis?.totalTeamSeats ?? 0,
        },
        {
          id: "audit",
          label: "Audit & Payments",
          icon: Activity,
          count: data?.auditEvents.length ?? 0,
        },
        {
          id: "controls",
          label: "Site Controls",
          icon: Sliders,
          count: data?.siteSettings?.announcement?.enabled ? 1 : null,
          alert: Boolean(data?.siteSettings?.siteControls?.maintenanceMode),
        },
      ],
    },
  ];

  return (
    <div className="stc-adm-shell">
      {/* Slim Sticky Brand Header */}
      <header className="stc-adm-topbar">
        <div className="stc-adm-topbar-left">
          <button
            type="button"
            className="stc-adm-menu-toggle"
            aria-label="Toggle navigation"
            onClick={() => setMobileNavOpen((prev) => !prev)}
          >
            <Menu size={17} />
          </button>
          <span className="stc-adm-wordmark">SaaSTaxCalc</span>
          <span className="stc-adm-badge-local">
            <span className="stc-adm-live-dot" />
            Founder Desk
          </span>
          {data?.generatedAt && (
            <span className="stc-adm-founder-email" style={{ marginLeft: 4 }}>
              Synced {fmtTime(data.generatedAt)}
            </span>
          )}
        </div>

        <div className="stc-adm-topbar-right">
          <button
            type="button"
            className="stc-adm-cmd-trigger"
            onClick={() => {
              setCmdQuery("");
              setCmdOpen(true);
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
              <Search size={13} />
              <span>Jump to company, email, Tax ID…</span>
            </span>
            <span className="stc-adm-cmd-kbd">⌘K</span>
          </button>
          <span className="stc-adm-founder-email">
            {data?.founderEmail || embeddedMode?.founderEmail || allowedEmail}
          </span>
          {embeddedMode?.extraHeaderButton}
          <button
            type="button"
            className="stc-adm-btn-secondary"
            onClick={() => selectSection("support")}
          >
            <Headphones size={13} />
            Support
            {supportUnread > 0 && (
              <span className="stc-adm-nav-count alert" style={{ height: 17, minWidth: 17 }}>
                {supportUnread}
              </span>
            )}
          </button>
          <button
            type="button"
            className="stc-adm-btn-secondary"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw size={13} />
            {loading ? "Syncing…" : "Refresh"}
          </button>
          <button type="button" className="stc-adm-btn-ghost" onClick={() => void handleLogout()}>
            <LogOut size={13} />
            Sign out
          </button>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className={`stc-adm-toast ${toast.type === "err" ? "err" : ""}`}>
          {toast.type === "ok" ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Workspace Shell */}
      <div className="stc-adm-body">
        {/* Compact Grouped Left Rail */}
        <aside className={`stc-adm-sidebar ${mobileNavOpen ? "mobile-open" : ""}`}>
          {navGroups.map((group) => (
            <div key={group.label} className="stc-adm-nav-group">
              <div className="stc-adm-nav-group-label">{group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectSection(item.id)}
                    className={`stc-adm-nav-item ${active ? "active" : ""}`}
                  >
                    <span className="stc-adm-nav-item-left">
                      <Icon size={14} />
                      <span>{item.label}</span>
                    </span>
                    {item.count !== null && (
                      <span className={`stc-adm-nav-count ${item.alert ? "alert" : ""}`}>
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {/* Quiet Live Pulse Card at Bottom of Rail */}
          <div className="stc-adm-side-pulse">
            <div className="stc-adm-side-pulse-head">
              <span>Live Cloud Sync</span>
              <span className="stc-adm-live-dot" />
            </div>
            <div style={{ fontSize: 11.5, color: "#5b685c", lineHeight: 1.45 }}>
              Changes made here update live accounts right away.
            </div>
            {kpis && (
              <div className="stc-adm-side-pulse-stats">
                <div>
                  <div className="stc-adm-side-pulse-val">${kpis.mrr.toLocaleString()}</div>
                  <div className="stc-adm-side-pulse-lbl">Monthly MRR</div>
                </div>
                <div>
                  <div className="stc-adm-side-pulse-val">{kpis.activePaidCount}</div>
                  <div className="stc-adm-side-pulse-lbl">Paid accounts</div>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Main Screen Workspace */}
        <main className="stc-adm-main">
          {data?.warnings && data.warnings.length > 0 && (
            <div className="stc-adm-alert-warn">
              <strong>Partial sync notice:</strong> {data.warnings.join(" — ")}
            </div>
          )}

          {/* SAFE READ-ONLY CUSTOMER WORKSPACE PREVIEW */}
          {previewOrgId ? (
            <FounderCustomerPreview
              orgId={previewOrgId}
              onExit={() => setPreviewOrgId(null)}
              onOpenOrg360={(id) => {
                setSelectedOrgId(id);
                setPreviewOrgId(null);
                setSection("accounts");
              }}
              onViewCertPdf={handleViewCertPdf}
            />
          ) : /* FULL-PAGE CUSTOMER 360 VIEW */
          selectedOrg && data ? (
            <FounderOrgDetailPage
              org={selectedOrg}
              certificates={data.certificates}
              emailLogs={data.emailLogs}
              auditEvents={data.auditEvents}
              busyAction={busyAction}
              onBack={() => setSelectedOrgId(null)}
              onRunAction={runAdminAction}
              onViewCertPdf={handleViewCertPdf}
              onOpenEmailModal={openEmailModal}
              onOpenSupport={() => {
                setSelectedOrgId(null);
                setSection("support");
              }}
              onViewAsCustomer={() => setPreviewOrgId(selectedOrg.id)}
              onLoadMoreCustomers={loadMoreOrgCustomers}
              loadingMoreCustomers={loadingMoreTable === `org_customers:${selectedOrg.id}`}
              onDeleted={() => setSelectedOrgId(null)}
            />
          ) : (
            <>
          {/* SCREEN 1: LIVE SUPPORT & TICKETS */}
          {section === "support" && (
            <AdminSupportDesk
              embeddedInFounderDesk
              organizations={data?.organizations || []}
              onOpenOrg={(orgId) => {
                setSelectedOrgId(orgId);
                setSection("accounts");
              }}
              onViewAsCustomer={(orgId) => setPreviewOrgId(orgId)}
              onUnreadCountChange={setSupportUnread}
            />
          )}

          {/* SCREEN 2: PLATFORM OVERVIEW */}
          {section === "overview" && kpis && (
            <>
              <div className="stc-adm-page-head">
                <div>
                  <h1 className="stc-adm-h1">Platform Overview</h1>
                  <p className="stc-adm-sub">
                    Revenue, active subscriptions, storage usage, and email health across every account
                  </p>
                </div>
                <button
                  type="button"
                  className="stc-adm-btn-primary"
                  onClick={() => setShowCreateModal(true)}
                >
                  <Plus size={14} /> Create account
                </button>
              </div>

              {/* Asymmetric Financial Hero + 2x2 Compact Metrics */}
              <div className="stc-adm-hero-grid">
                <div className="stc-adm-rev-card">
                  <div>
                    <div className="stc-adm-rev-label">Estimated Monthly Recurring Revenue</div>
                    <div className="stc-adm-rev-big">${kpis.mrr.toLocaleString()}</div>
                    <div className="stc-adm-rev-sub stc-adm-num">
                      Annual run rate ${kpis.arr.toLocaleString()}
                    </div>
                  </div>
                  <div className="stc-adm-rev-strip">
                    <div>
                      <div className="stc-adm-rev-mini-val">{kpis.activePaidCount}</div>
                      <div className="stc-adm-rev-mini-lbl">Active paid</div>
                    </div>
                    <div>
                      <div className="stc-adm-rev-mini-val">{kpis.trialingCount}</div>
                      <div className="stc-adm-rev-mini-lbl">Active trials</div>
                    </div>
                    <div>
                      <div className="stc-adm-rev-mini-val">{kpis.compCount}</div>
                      <div className="stc-adm-rev-mini-lbl">Free comp</div>
                    </div>
                  </div>
                </div>

                <div className="stc-adm-kpi-quad">
                  <button
                    type="button"
                    className="stc-adm-kpi-tile clickable"
                    onClick={() => selectSection("accounts")}
                  >
                    <div className="stc-adm-kpi-top">
                      <span>Companies</span>
                      <Building2 size={14} color="#5b685c" />
                    </div>
                    <div className="stc-adm-kpi-val">{kpis.totalOrgs}</div>
                    <div className="stc-adm-kpi-sub stc-adm-num">
                      {kpis.totalAuthUsers} total logins, {kpis.pendingPaymentCount} pending
                    </div>
                  </button>

                  <button
                    type="button"
                    className="stc-adm-kpi-tile clickable"
                    onClick={() => selectSection("certificates")}
                  >
                    <div className="stc-adm-kpi-top">
                      <span>Certificates stored</span>
                      <FileCheck2 size={14} color="#5b685c" />
                    </div>
                    <div className="stc-adm-kpi-val">{kpis.totalCertificates}</div>
                    <div className="stc-adm-kpi-sub stc-adm-num">
                      {kpis.totalCustomers} customers, {fmtBytes(kpis.totalStorageBytes)}
                    </div>
                  </button>

                  <button
                    type="button"
                    className="stc-adm-kpi-tile clickable"
                    onClick={() => selectSection("emails")}
                  >
                    <div className="stc-adm-kpi-top">
                      <span>Email delivery</span>
                      <Mail size={14} color="#5b685c" />
                    </div>
                    <div className="stc-adm-kpi-val">{deliveryRate}%</div>
                    <div className="stc-adm-kpi-sub stc-adm-num">
                      {kpis.emailStats.total} sent, {kpis.emailStats.failed} failed
                    </div>
                  </button>

                  <button
                    type="button"
                    className="stc-adm-kpi-tile clickable"
                    onClick={() => selectSection("support")}
                  >
                    <div className="stc-adm-kpi-top">
                      <span>Support inbox</span>
                      <MessageSquare size={14} color={supportUnread > 0 ? "#c96b4b" : "#5b685c"} />
                    </div>
                    <div
                      className="stc-adm-kpi-val"
                      style={{ color: supportUnread > 0 ? "#c96b4b" : "#111a16" }}
                    >
                      {supportUnread}
                    </div>
                    <div className="stc-adm-kpi-sub">
                      {supportUnread === 0 ? "All caught up" : "Unread customer messages"}
                    </div>
                  </button>
                </div>
              </div>

              {/* 12-Month Activity + Plan Mix */}
              <div className="stc-adm-mid-grid">
                <div className="stc-adm-card">
                  <div className="stc-adm-card-head">
                    <span className="stc-adm-card-title">12-Month Platform Activity</span>
                    <div className="stc-adm-seg-group">
                      {(
                        [
                          { id: "newOrgs", label: "Companies" },
                          { id: "newCustomers", label: "Customers" },
                          { id: "certsUploaded", label: "Certs" },
                          { id: "emailsSent", label: "Emails" },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setTrendMetric(m.id)}
                          className={`stc-adm-seg-btn ${trendMetric === m.id ? "active" : ""}`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="stc-adm-card-pad">
                    <div className="stc-adm-chart-bars">
                      {data.monthlyTrends.map((m) => {
                        const val = m[trendMetric];
                        const pct = Math.max(6, Math.round((val / maxTrendVal) * 100));
                        return (
                          <div key={m.month} className="stc-adm-bar-col">
                            <div className="stc-adm-bar-val">{val > 0 ? val : ""}</div>
                            <div
                              title={`${m.label}: ${val}`}
                              className={`stc-adm-bar-fill ${val === 0 ? "empty" : ""}`}
                              style={{ height: `${pct}%` }}
                            />
                            <div className="stc-adm-bar-lbl">{m.label}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="stc-adm-card">
                  <div className="stc-adm-card-head">
                    <span className="stc-adm-card-title">Plan Tier Mix</span>
                    <span style={{ fontSize: 11.5, color: "#5b685c" }} className="stc-adm-num">
                      {kpis.totalOrgs} total
                    </span>
                  </div>
                  <div
                    className="stc-adm-card-pad"
                    style={{ display: "flex", flexDirection: "column", gap: 13 }}
                  >
                    {(
                      [
                        {
                          key: "starter",
                          label: "Starter ($29/mo)",
                          count: kpis.planCounts.starter,
                          color: "#6d8574",
                        },
                        {
                          key: "growth",
                          label: "Growth ($79/mo)",
                          count: kpis.planCounts.growth,
                          color: "#17231d",
                        },
                        {
                          key: "firm",
                          label: "CPA / Firm ($149/mo)",
                          count: kpis.planCounts.firm,
                          color: "#c96b4b",
                        },
                      ] as const
                    ).map((p) => {
                      const pct =
                        kpis.totalOrgs > 0 ? Math.round((p.count / kpis.totalOrgs) * 100) : 0;
                      return (
                        <div key={p.key} className="stc-adm-plan-row">
                          <div className="stc-adm-plan-row-top">
                            <span style={{ fontWeight: 600 }}>{p.label}</span>
                            <span style={{ fontWeight: 700 }} className="stc-adm-num">
                              {p.count} ({pct}%)
                            </span>
                          </div>
                          <div className="stc-adm-progress-track">
                            <div
                              className="stc-adm-progress-fill"
                              style={{ width: `${pct}%`, background: p.color }}
                            />
                          </div>
                        </div>
                      );
                    })}

                    <div
                      style={{
                        borderTop: "1px solid #e6ebde",
                        paddingTop: 10,
                        display: "flex",
                        flexWrap: "wrap",
                        gap: 6,
                      }}
                    >
                      <StatusPill
                        status="active"
                        extra={`${kpis.activePaidCount + kpis.compCount}`}
                      />
                      <StatusPill status="trialing" extra={`${kpis.trialingCount}`} />
                      <StatusPill status="on_hold" extra={`${kpis.onHoldCount}`} />
                      <StatusPill status="cancelled" extra={`${kpis.cancelledCount}`} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Accounts Table */}
              <div className="stc-adm-card">
                <div className="stc-adm-card-head">
                  <span className="stc-adm-card-title">Recent Company Accounts</span>
                  <button
                    type="button"
                    className="stc-adm-btn-ghost stc-adm-btn-sm"
                    onClick={() => selectSection("accounts")}
                  >
                    View all accounts
                  </button>
                </div>
                <div className="stc-adm-table-wrap">
                  <table className="stc-adm-table">
                    <thead>
                      <tr>
                        <th>Company</th>
                        <th>Plan</th>
                        <th>Status</th>
                        <th>Usage</th>
                        <th>Joined</th>
                        <th style={{ textAlign: "right" }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.organizations.slice(0, 8).map((o) => (
                        <tr key={o.id}>
                          <td>
                            <div style={{ fontWeight: 700, color: "#111a16" }}>{o.companyName}</div>
                            <div style={{ fontSize: 11.5, color: "#5b685c" }}>{o.replyToEmail}</div>
                          </td>
                          <td>
                            <span style={{ fontWeight: 600 }}>{o.planLabel}</span>{" "}
                            <span style={{ color: "#5b685c", fontSize: 11.5 }}>
                              ({o.billingInterval})
                            </span>
                          </td>
                          <td>
                            <StatusPill
                              status={o.subscriptionStatus}
                              extra={o.isComp ? "Comp" : undefined}
                            />
                          </td>
                          <td className="stc-adm-num">
                            {o.customerCount}/{!o.customMaxCerts && o.maxCerts >= 999999 ? "Unlimited" : o.maxCerts.toLocaleString()} certs,{" "}
                            {o.certificateCount} PDFs
                          </td>
                          <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                            {fmtDate(o.createdAt)}
                          </td>
                          <td style={{ textAlign: "right" }}>
                            <button
                              type="button"
                              className="stc-adm-btn-secondary stc-adm-btn-sm"
                              onClick={() => setSelectedOrgId(o.id)}
                            >
                              Open 360 →
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* SCREEN 3B: BILLING & REVENUE RECOVERY */}
          {section === "billing" && data && kpis && (
            <FounderBillingPage
              organizations={data.organizations}
              webhookEvents={data.webhookEvents}
              totalWebhookEvents={data.pagination?.totalWebhookEvents ?? data.webhookEvents.length}
              loadingMoreWebhooks={loadingMoreTable === "webhook_events"}
              onLoadMoreWebhooks={() => loadMoreCollection("webhook_events")}
              mrr={kpis.mrr}
              arr={kpis.arr}
              busyAction={busyAction}
              onRunAction={runAdminAction}
              onOpenOrg={(orgId) => setSelectedOrgId(orgId)}
              onOpenEmailModal={openEmailModal}
              onDownloadCsv={downloadCsv}
            />
          )}

          {/* SCREEN 3C: USERS & LOGINS */}
          {section === "users" && data && (
            <FounderUsersPage
              authUsers={data.authUsers || []}
              busyAction={busyAction}
              onRunAction={runAdminAction}
              onOpenOrg={(orgId) => setSelectedOrgId(orgId)}
              onOpenEmailModal={openEmailModal}
              onDownloadCsv={downloadCsv}
            />
          )}

          {/* SCREEN 3: ACCOUNTS & PLANS */}
          {section === "accounts" && data && (
            <>
              <div className="stc-adm-page-head">
                <div>
                  <h1 className="stc-adm-h1">Accounts &amp; Plans ({filteredOrgs.length})</h1>
                  <p className="stc-adm-sub">
                    Manage subscriptions, track account health, and run bulk actions across companies
                  </p>
                </div>
                <button
                  type="button"
                  className="stc-adm-btn-primary"
                  onClick={() => setShowCreateModal(true)}
                >
                  <Plus size={14} /> Create account
                </button>
              </div>

              <div className="stc-adm-filter-bar">
                <div className="stc-adm-search-wrap">
                  <Search size={14} className="stc-adm-search-ico" />
                  <input
                    value={orgSearch}
                    onChange={(e) => setOrgSearch(e.target.value)}
                    placeholder="Search company or email…"
                    className="stc-adm-search-input"
                  />
                </div>
                <select
                  value={orgStatusFilter}
                  onChange={(e) => setOrgStatusFilter(e.target.value)}
                  className="stc-adm-filter-select"
                >
                  <option value="all">All statuses</option>
                  <option value="active">Active</option>
                  <option value="trialing">Trialing</option>
                  <option value="pending_payment">Pending payment</option>
                  <option value="on_hold">On hold</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="expired">Expired</option>
                </select>
                <select
                  value={orgPlanFilter}
                  onChange={(e) => setOrgPlanFilter(e.target.value)}
                  className="stc-adm-filter-select"
                >
                  <option value="all">All plans</option>
                  <option value="starter">Starter ($29)</option>
                  <option value="growth">Growth ($79)</option>
                  <option value="firm">CPA / Firm ($149)</option>
                </select>
                <select
                  value={orgHealthFilter}
                  onChange={(e) => setOrgHealthFilter(e.target.value)}
                  className="stc-adm-filter-select"
                >
                  <option value="all">All health</option>
                  <option value="at_risk">At Risk</option>
                  <option value="watch">Needs Attention</option>
                  <option value="upgrade_ready">Upgrade Ready</option>
                  <option value="healthy">Healthy</option>
                </select>
              </div>

              {selectedOrgIds.length > 0 && (
                <div className="stc-adm-bulk-bar">
                  <span className="stc-adm-bulk-count">
                    {selectedOrgIds.length} compan{selectedOrgIds.length === 1 ? "y" : "ies"} selected
                  </span>
                  <div className="stc-adm-bulk-actions">
                    <button
                      type="button"
                      disabled={busyAction}
                      className="stc-adm-bulk-btn"
                      onClick={async () => {
                        const ok = await runAdminAction(
                          {
                            action: "bulk_update_orgs",
                            orgIds: selectedOrgIds,
                            bulkOp: "extend_trial_14",
                          },
                          `Extended trial by 14 days for ${selectedOrgIds.length} account(s).`
                        );
                        if (ok) setSelectedOrgIds([]);
                      }}
                    >
                      +14d Trial
                    </button>
                    <select
                      aria-label="Target plan for bulk update"
                      value={bulkPlanTarget}
                      onChange={(e) => setBulkPlanTarget(e.target.value as PlanTier)}
                      style={{
                        padding: "5px 8px",
                        borderRadius: 8,
                        border: "1px solid rgba(250,251,247,0.28)",
                        background: "#24362d",
                        color: "#fafbf7",
                        fontSize: 12,
                      }}
                    >
                      <option value="starter">Starter</option>
                      <option value="growth">Growth</option>
                      <option value="firm">CPA / Firm</option>
                    </select>
                    <button
                      type="button"
                      disabled={busyAction}
                      className="stc-adm-bulk-btn"
                      onClick={async () => {
                        const ok = await runAdminAction(
                          {
                            action: "bulk_update_orgs",
                            orgIds: selectedOrgIds,
                            bulkOp: "set_plan",
                            planTier: bulkPlanTarget,
                          },
                          `Updated plan to ${bulkPlanTarget} for ${selectedOrgIds.length} account(s).`
                        );
                        if (ok) setSelectedOrgIds([]);
                      }}
                    >
                      Apply Plan
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      className="stc-adm-bulk-btn"
                      onClick={() => {
                        const targetIds = [...selectedOrgIds];
                        setPendingConfirm({
                          tone: "warn",
                          title: "Put accounts on hold",
                          description: `Put ${targetIds.length} selected account${targetIds.length === 1 ? "" : "s"} on hold? Their workspaces will be paused until reactivated.`,
                          confirmButtonLabel: "Put on Hold",
                          onConfirm: async () => {
                            const ok = await runAdminAction(
                              {
                                action: "bulk_update_orgs",
                                orgIds: targetIds,
                                bulkOp: "set_status",
                                subscriptionStatus: "on_hold",
                              },
                              `Placed ${targetIds.length} account(s) on hold.`
                            );
                            setPendingConfirm(null);
                            if (ok) setSelectedOrgIds([]);
                          },
                        });
                      }}
                    >
                      Put on Hold
                    </button>
                    <button
                      type="button"
                      className="stc-adm-bulk-btn accent"
                      onClick={() => {
                        const picked = data.organizations.filter((o) =>
                          selectedOrgIds.includes(o.id)
                        );
                        openEmailModal(
                          picked.map((o) => ({ email: o.replyToEmail, name: o.companyName }))
                        );
                      }}
                    >
                      <Mail size={12} /> Email Selected
                    </button>
                    <button
                      type="button"
                      className="stc-adm-bulk-btn"
                      onClick={() => {
                        const picked = data.organizations.filter((o) =>
                          selectedOrgIds.includes(o.id)
                        );
                        downloadCsv(
                          "saastaxcalc-selected-accounts.csv",
                          ["Company", "Owner Email", "Plan", "Status", "MRR", "Customers", "Health Score"],
                          picked.map((o) => [
                            o.companyName,
                            o.replyToEmail,
                            o.planLabel,
                            o.subscriptionStatus,
                            o.isComp ? 0 : o.mrr,
                            o.customerCount,
                            o.healthScore ?? 70,
                          ])
                        );
                      }}
                    >
                      <Download size={12} /> CSV
                    </button>
                    <button
                      type="button"
                      className="stc-adm-bulk-btn"
                      onClick={() => setSelectedOrgIds([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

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
                              filteredOrgs.length > 0 &&
                              filteredOrgs.every((o) => selectedOrgIds.includes(o.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedOrgIds(filteredOrgs.map((o) => o.id));
                              } else {
                                setSelectedOrgIds([]);
                              }
                            }}
                          />
                        </th>
                        <th>Company &amp; Owner</th>
                        <th>Plan</th>
                        <th>Status</th>
                        <th>Health</th>
                        <th>MRR</th>
                        <th>Customers / Certs</th>
                        <th>Last Sign-In</th>
                        <th style={{ textAlign: "right" }}>Controls</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedOrgs.map((o) => {
                        const hScore = o.healthScore ?? 70;
                        const hBand = o.healthBand ?? "healthy";
                        const hTone =
                          hBand === "healthy"
                            ? "tone-green"
                            : hBand === "watch"
                            ? "tone-amber"
                            : "tone-red";
                        const checked = selectedOrgIds.includes(o.id);
                        return (
                          <tr key={o.id}>
                            <td>
                              <input
                                type="checkbox"
                                className="stc-adm-check"
                                aria-label={`Select ${o.companyName}`}
                                checked={checked}
                                onChange={() =>
                                  setSelectedOrgIds((prev) =>
                                    prev.includes(o.id)
                                      ? prev.filter((id) => id !== o.id)
                                      : [...prev, o.id]
                                  )
                                }
                              />
                            </td>
                            <td>
                              <button
                                type="button"
                                onClick={() => setSelectedOrgId(o.id)}
                                style={{
                                  background: "none",
                                  border: "none",
                                  padding: 0,
                                  textAlign: "left",
                                  cursor: "pointer",
                                  fontFamily: "inherit",
                                }}
                              >
                                <div style={{ fontWeight: 700, color: "#111a16" }}>
                                  {o.companyName}
                                </div>
                                <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                                  {o.replyToEmail}
                                </div>
                              </button>
                            </td>
                            <td>
                              <div style={{ fontWeight: 700 }}>{o.planLabel}</div>
                              <div style={{ fontSize: 11, color: "#5b685c" }}>
                                {o.billingInterval}, {o.teamCount} seat{o.teamCount === 1 ? "" : "s"}
                              </div>
                            </td>
                            <td>
                              <StatusPill
                                status={o.subscriptionStatus}
                                extra={o.isComp ? "Comp" : undefined}
                              />
                            </td>
                            <td>
                              <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                                <span className={`stc-adm-pill ${hTone} stc-adm-num`}>
                                  {hScore}/100
                                </span>
                                {o.upgradeReady && (
                                  <span className="stc-adm-pill tone-terra">
                                    <TrendingUp size={10} /> Upgrade Ready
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
                            <td className="stc-adm-num">
                              <div>
                                <strong>{o.customerCount}</strong> /{" "}
                                {!o.customMaxCerts && o.maxCerts >= 999999 ? "Unlimited" : o.maxCerts.toLocaleString()}
                              </div>
                              <div style={{ fontSize: 11, color: "#5b685c" }}>
                                {o.certificateCount} PDFs, {fmtBytes(o.storageBytes)}
                              </div>
                            </td>
                            <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                              {fmtDate(o.lastSignInAt)}
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <button
                                type="button"
                                className="stc-adm-btn-primary stc-adm-btn-sm"
                                onClick={() => setSelectedOrgId(o.id)}
                              >
                                Open 360 →
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <FounderPaginationBar
                  page={safeOrgsPage}
                  pageSize={TABLE_PAGE_SIZE}
                  totalFiltered={filteredOrgs.length}
                  itemLabel="accounts"
                  onPageChange={setOrgsPage}
                />
              </div>
            </>
          )}

          {/* SCREEN 4: ASSESSMENT LEADS */}
          {section === "leads" && data && (
            <>
              <div className="stc-adm-page-head">
                <div>
                  <h1 className="stc-adm-h1">
                    Assessment Leads &amp; Email List ({filteredLeads.length})
                  </h1>
                  <p className="stc-adm-sub">
                    Filter subscribed leads, send personal follow-ups, or export targeted CSV lists
                  </p>
                </div>
                <button
                  type="button"
                  className="stc-adm-btn-primary"
                  onClick={() => {
                    downloadCsv(
                      "saastaxcalc-marketing-leads.csv",
                      ["Email", "Name", "Company & Readiness Score", "Audience", "Marketing Status", "Collected Date"],
                      filteredLeads.map((l) => [
                        l.email,
                        l.firstName,
                        l.lastName,
                        l.audienceName,
                        l.unsubscribed ? "Report Only" : "Subscribed",
                        l.createdAt ? l.createdAt.slice(0, 10) : "",
                      ])
                    );
                  }}
                >
                  <Download size={14} /> Export CSV
                </button>
              </div>

              <div className="stc-adm-filter-bar">
                <div className="stc-adm-search-wrap">
                  <Search size={14} className="stc-adm-search-ico" />
                  <input
                    value={leadSearch}
                    onChange={(e) => setLeadSearch(e.target.value)}
                    placeholder="Search email, name, or company…"
                    className="stc-adm-search-input"
                  />
                </div>
                <div className="stc-adm-seg-group">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "subscribed", label: "Subscribed" },
                      { id: "report_only", label: "Report Only" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setLeadOptInFilter(f.id)}
                      className={`stc-adm-seg-btn ${leadOptInFilter === f.id ? "active" : ""}`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedLeadIds.length > 0 && (
                <div className="stc-adm-bulk-bar">
                  <span className="stc-adm-bulk-count">
                    {selectedLeadIds.length} lead{selectedLeadIds.length === 1 ? "" : "s"} selected
                  </span>
                  <div className="stc-adm-bulk-actions">
                    <button
                      type="button"
                      className="stc-adm-bulk-btn accent"
                      onClick={() => {
                        const picked = (data.marketingLeads || []).filter((l) =>
                          selectedLeadIds.includes(l.id)
                        );
                        openEmailModal(
                          picked.map((l) => ({ email: l.email, name: l.firstName || undefined }))
                        );
                      }}
                    >
                      <Mail size={12} /> Email Selected
                    </button>
                    <button
                      type="button"
                      className="stc-adm-bulk-btn"
                      onClick={() => {
                        const picked = (data.marketingLeads || []).filter((l) =>
                          selectedLeadIds.includes(l.id)
                        );
                        downloadCsv(
                          "saastaxcalc-selected-leads.csv",
                          ["Email", "Name", "Company & Score", "Audience", "Status", "Date"],
                          picked.map((l) => [
                            l.email,
                            l.firstName,
                            l.lastName,
                            l.audienceName,
                            l.unsubscribed ? "Report Only" : "Subscribed",
                            l.createdAt ? l.createdAt.slice(0, 10) : "",
                          ])
                        );
                      }}
                    >
                      <Download size={12} /> Export Selected CSV
                    </button>
                    <button
                      type="button"
                      className="stc-adm-bulk-btn"
                      onClick={() => setSelectedLeadIds([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              <div className="stc-adm-card">
                <div className="stc-adm-table-wrap">
                  <table className="stc-adm-table">
                    <thead>
                      <tr>
                        <th style={{ width: 32 }}>
                          <input
                            type="checkbox"
                            className="stc-adm-check"
                            aria-label="Select all visible leads"
                            checked={
                              filteredLeads.length > 0 &&
                              filteredLeads.every((l) => selectedLeadIds.includes(l.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedLeadIds(filteredLeads.map((l) => l.id));
                              } else {
                                setSelectedLeadIds([]);
                              }
                            }}
                          />
                        </th>
                        <th>Email</th>
                        <th>Name</th>
                        <th>Company &amp; Score</th>
                        <th>List</th>
                        <th>Opt-In</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredLeads.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            style={{ padding: 24, textAlign: "center", color: "#5b685c" }}
                          >
                            No matching leads yet. Visitors who complete the Readiness Assessment appear here automatically.
                          </td>
                        </tr>
                      ) : (
                        pagedLeads.map((l) => (
                          <tr key={l.id}>
                            <td>
                              <input
                                type="checkbox"
                                className="stc-adm-check"
                                aria-label={`Select ${l.email}`}
                                checked={selectedLeadIds.includes(l.id)}
                                onChange={() =>
                                  setSelectedLeadIds((prev) =>
                                    prev.includes(l.id)
                                      ? prev.filter((id) => id !== l.id)
                                      : [...prev, l.id]
                                  )
                                }
                              />
                            </td>
                            <td style={{ fontWeight: 700, color: "#111a16" }}>{l.email}</td>
                            <td>{l.firstName || "—"}</td>
                            <td style={{ color: "#2b3a30" }}>{l.lastName || "—"}</td>
                            <td style={{ color: "#5b685c" }}>{l.audienceName}</td>
                            <td>
                              <StatusPill
                                status={l.unsubscribed ? "cancelled" : "active"}
                                extra={l.unsubscribed ? "Report Only" : "Subscribed"}
                              />
                            </td>
                            <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                              {fmtDate(l.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <FounderPaginationBar
                  page={safeLeadsPage}
                  pageSize={TABLE_PAGE_SIZE}
                  totalFiltered={filteredLeads.length}
                  itemLabel="leads"
                  onPageChange={setLeadsPage}
                />
              </div>
            </>
          )}

          {/* SCREEN 5: CERTIFICATES */}
          {section === "certificates" && data && (
            <>
              <div className="stc-adm-page-head">
                <div>
                  <h1 className="stc-adm-h1">Uploaded Certificates ({filteredCerts.length})</h1>
                  <p className="stc-adm-sub">
                    Inspect PDFs and batch-approve or flag exemption certificates across all customer accounts
                  </p>
                </div>
              </div>

              <div className="stc-adm-filter-bar">
                <div className="stc-adm-search-wrap">
                  <Search size={14} className="stc-adm-search-ico" />
                  <input
                    value={certSearch}
                    onChange={(e) => setCertSearch(e.target.value)}
                    placeholder="Search company, buyer, state, form, or Tax ID…"
                    className="stc-adm-search-input"
                  />
                </div>
                <select
                  value={certStatusFilter}
                  onChange={(e) => setCertStatusFilter(e.target.value)}
                  className="stc-adm-filter-select"
                >
                  <option value="all">All review statuses</option>
                  <option value="pending_review">Pending review</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              {selectedCertIds.length > 0 && (
                <div className="stc-adm-bulk-bar">
                  <span className="stc-adm-bulk-count">
                    {selectedCertIds.length} certificate{selectedCertIds.length === 1 ? "" : "s"} selected
                  </span>
                  <div className="stc-adm-bulk-actions">
                    <button
                      type="button"
                      disabled={busyAction}
                      className="stc-adm-bulk-btn accent"
                      onClick={async () => {
                        const items = data.certificates
                          .filter((c) => selectedCertIds.includes(c.id))
                          .map((c) => ({ certId: c.id, customerId: c.customerId, orgId: c.orgId }));
                        const ok = await runAdminAction(
                          {
                            action: "bulk_review_certificates",
                            items,
                            decision: "approved",
                          },
                          `Approved ${items.length} certificate(s).`
                        );
                        if (ok) setSelectedCertIds([]);
                      }}
                    >
                      Approve Selected
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      className="stc-adm-bulk-btn"
                      onClick={async () => {
                        const items = data.certificates
                          .filter((c) => selectedCertIds.includes(c.id))
                          .map((c) => ({ certId: c.id, customerId: c.customerId, orgId: c.orgId }));
                        const ok = await runAdminAction(
                          {
                            action: "bulk_review_certificates",
                            items,
                            decision: "rejected",
                          },
                          `Flagged ${items.length} certificate(s) as needing revision.`
                        );
                        if (ok) setSelectedCertIds([]);
                      }}
                    >
                      Reject Selected
                    </button>
                    <button
                      type="button"
                      className="stc-adm-bulk-btn"
                      onClick={() => {
                        const picked = data.certificates.filter((c) =>
                          selectedCertIds.includes(c.id)
                        );
                        downloadCsv(
                          "saastaxcalc-selected-certificates.csv",
                          ["Buyer", "Account", "State", "Form", "Tax ID", "Status", "Uploaded"],
                          picked.map((c) => [
                            c.buyerLegalName || c.fileName,
                            c.orgName,
                            c.stateCode,
                            c.formNumber,
                            c.taxId,
                            c.reviewStatus,
                            c.uploadedAt ? c.uploadedAt.slice(0, 10) : "",
                          ])
                        );
                      }}
                    >
                      <Download size={12} /> CSV
                    </button>
                    <button
                      type="button"
                      className="stc-adm-bulk-btn"
                      onClick={() => setSelectedCertIds([])}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}

              <div className="stc-adm-card">
                <div className="stc-adm-table-wrap">
                  <table className="stc-adm-table">
                    <thead>
                      <tr>
                        <th style={{ width: 32 }}>
                          <input
                            type="checkbox"
                            className="stc-adm-check"
                            aria-label="Select all visible certificates"
                            checked={
                              filteredCerts.length > 0 &&
                              filteredCerts.every((c) => selectedCertIds.includes(c.id))
                            }
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedCertIds(filteredCerts.map((c) => c.id));
                              } else {
                                setSelectedCertIds([]);
                              }
                            }}
                          />
                        </th>
                        <th>Buyer &amp; Account</th>
                        <th>State &amp; Form</th>
                        <th>Tax ID</th>
                        <th>Status</th>
                        <th>Uploaded</th>
                        <th style={{ textAlign: "right" }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedCerts.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <input
                              type="checkbox"
                              className="stc-adm-check"
                              aria-label={`Select ${c.buyerLegalName || c.fileName}`}
                              checked={selectedCertIds.includes(c.id)}
                              onChange={() =>
                                setSelectedCertIds((prev) =>
                                  prev.includes(c.id)
                                    ? prev.filter((id) => id !== c.id)
                                    : [...prev, c.id]
                                )
                              }
                            />
                          </td>
                          <td>
                            <div style={{ fontWeight: 700, color: "#111a16" }}>
                              {c.buyerLegalName || c.fileName}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                              {c.orgName}, {fmtBytes(c.fileSizeBytes)}
                            </div>
                          </td>
                          <td>
                            <strong>{c.stateCode}</strong> {c.formNumber || "Certificate"}
                          </td>
                          <td className="stc-adm-mono">{c.taxId || "—"}</td>
                          <td>
                            <StatusPill status={c.reviewStatus} />
                          </td>
                          <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                            {fmtDate(c.uploadedAt)}
                          </td>
                          <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            <div style={{ display: "inline-flex", gap: 5 }}>
                              <button
                                type="button"
                                className="stc-adm-btn-secondary stc-adm-btn-sm"
                                onClick={() => void handleViewCertPdf(c.filePath)}
                              >
                                <ExternalLink size={11} /> PDF
                              </button>
                              {c.reviewStatus !== "approved" && (
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  className="stc-adm-btn-approve"
                                  onClick={() =>
                                    void runAdminAction(
                                      {
                                        action: "review_certificate",
                                        certId: c.id,
                                        customerId: c.customerId,
                                        orgId: c.orgId,
                                        decision: "approved",
                                      },
                                      `Approved certificate for ${c.buyerLegalName}.`
                                    )
                                  }
                                >
                                  Approve
                                </button>
                              )}
                              {c.reviewStatus !== "rejected" && (
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  className="stc-adm-btn-danger-soft"
                                  onClick={() =>
                                    void runAdminAction(
                                      {
                                        action: "review_certificate",
                                        certId: c.id,
                                        customerId: c.customerId,
                                        orgId: c.orgId,
                                        decision: "rejected",
                                      },
                                      "Marked certificate as needing revision."
                                    )
                                  }
                                >
                                  Reject
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <FounderPaginationBar
                  page={safeCertsPage}
                  pageSize={TABLE_PAGE_SIZE}
                  totalFiltered={filteredCerts.length}
                  loadedCount={data.certificates.length}
                  serverTotal={data.pagination?.totalCertificates ?? data.kpis.totalCertificates}
                  itemLabel="certificates"
                  loadingMore={loadingMoreTable === "certificates"}
                  onPageChange={setCertsPage}
                  onLoadMore={() => void loadMoreCollection("certificates")}
                />
              </div>
            </>
          )}

          {/* SCREEN 6: EMAILS & DELIVERY */}
          {section === "emails" && data && kpis && (
            <>
              <div className="stc-adm-page-head">
                <div>
                  <h1 className="stc-adm-h1">Emails &amp; Delivery</h1>
                  <p className="stc-adm-sub">
                    Live delivery, open, and upload tracking across all outgoing renewal requests
                  </p>
                </div>
              </div>

              <div className="stc-adm-stat-strip">
                {[
                  { label: "Total sent", val: kpis.emailStats.total },
                  { label: "Delivered", val: kpis.emailStats.delivered },
                  { label: "Opened", val: kpis.emailStats.opened },
                  { label: "Uploaded", val: kpis.emailStats.uploaded },
                  { label: "Failed", val: kpis.emailStats.failed },
                ].map((s) => (
                  <div key={s.label} className="stc-adm-stat-mini">
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: "#5b685c" }}>
                      {s.label}
                    </div>
                    <div
                      className="stc-adm-num"
                      style={{
                        fontSize: 22,
                        fontWeight: 800,
                        color: s.label === "Failed" && s.val > 0 ? "#9e2f1e" : "#111a16",
                        marginTop: 2,
                      }}
                    >
                      {s.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="stc-adm-filter-bar">
                <div className="stc-adm-search-wrap">
                  <Search size={14} className="stc-adm-search-ico" />
                  <input
                    value={emailSearch}
                    onChange={(e) => setEmailSearch(e.target.value)}
                    placeholder="Search by company, recipient, or subject…"
                    className="stc-adm-search-input"
                  />
                </div>
              </div>

              <div className="stc-adm-card">
                <div className="stc-adm-table-wrap">
                  <table className="stc-adm-table">
                    <thead>
                      <tr>
                        <th>Account</th>
                        <th>Recipient</th>
                        <th>Subject</th>
                        <th>Status</th>
                        <th>Sent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedEmails.map((e) => (
                        <tr key={e.id}>
                          <td style={{ fontWeight: 700 }}>{e.orgName}</td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{e.recipientCompany}</div>
                            <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                              {e.recipientEmail}
                            </div>
                          </td>
                          <td style={{ maxWidth: 320 }}>{e.subject}</td>
                          <td>
                            <StatusPill status={e.deliveryStatus} />
                          </td>
                          <td
                            className="stc-adm-num"
                            style={{ color: "#5b685c", whiteSpace: "nowrap" }}
                          >
                            {fmtDate(e.sentAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <FounderPaginationBar
                  page={safeEmailsPage}
                  pageSize={TABLE_PAGE_SIZE}
                  totalFiltered={filteredEmails.length}
                  loadedCount={data.emailLogs.length}
                  serverTotal={data.pagination?.totalEmailLogs ?? data.kpis.emailStats.total}
                  itemLabel="emails"
                  loadingMore={loadingMoreTable === "email_logs"}
                  onPageChange={setEmailsPage}
                  onLoadMore={() => void loadMoreCollection("email_logs")}
                />
              </div>
            </>
          )}

          {/* SCREEN 7: TEAMS & DOMAINS */}
          {section === "teams" && data && (
            <>
              <div className="stc-adm-page-head">
                <div>
                  <h1 className="stc-adm-h1">Teams &amp; Sending Domains</h1>
                  <p className="stc-adm-sub">
                    Custom email domains and team member roles across every organization
                  </p>
                </div>
              </div>

              <div className="stc-adm-card">
                <div className="stc-adm-card-head">
                  <span className="stc-adm-card-title">
                    <Globe size={14} /> Custom Sending Domains
                  </span>
                </div>
                <div className="stc-adm-card-pad">
                  {data.organizations.filter((o) => o.customDomain?.domain).length === 0 ? (
                    <div style={{ color: "#5b685c", fontSize: 12.5 }}>
                      No accounts have set up a custom sending domain yet.
                    </div>
                  ) : (
                    <div className="stc-adm-table-wrap">
                      <table className="stc-adm-table">
                        <tbody>
                          {data.organizations
                            .filter((o) => o.customDomain?.domain)
                            .map((o) => (
                              <tr key={o.id}>
                                <td style={{ fontWeight: 700 }}>{o.companyName}</td>
                                <td className="stc-adm-mono">{o.customDomain?.domain}</td>
                                <td>
                                  <StatusPill status={o.customDomain?.status || "pending"} />
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="stc-adm-card">
                <div className="stc-adm-card-head">
                  <span className="stc-adm-card-title">
                    <Users size={14} /> All Team Seats
                  </span>
                </div>
                <div className="stc-adm-table-wrap">
                  <table className="stc-adm-table">
                    <thead>
                      <tr>
                        <th>Company</th>
                        <th>Member</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th style={{ textAlign: "right" }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.organizations.flatMap((o) =>
                        o.teamMembers.map((m) => (
                          <tr key={m.id}>
                            <td style={{ fontWeight: 700 }}>{o.companyName}</td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{m.name}</div>
                              <div style={{ fontSize: 11.5, color: "#5b685c" }}>{m.email}</div>
                            </td>
                            <td>
                              <select
                                value={m.role}
                                disabled={busyAction}
                                className="stc-adm-filter-select"
                                style={{ padding: "4px 8px", fontSize: 12 }}
                                onChange={(e) =>
                                  void runAdminAction(
                                    {
                                      action: "update_team_role",
                                      orgId: o.id,
                                      memberId: m.id,
                                      role: e.target.value,
                                    },
                                    `Updated ${m.email} role to ${e.target.value}.`
                                  )
                                }
                              >
                                <option value="owner">Owner</option>
                                <option value="reviewer">Reviewer</option>
                                <option value="operator">Operator</option>
                                <option value="viewer">Viewer</option>
                              </select>
                            </td>
                            <td>
                              <StatusPill status={m.status === "active" ? "active" : "trialing"} />
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <button
                                type="button"
                                disabled={busyAction}
                                className="stc-adm-btn-danger-soft"
                                onClick={() => {
                                  setPendingConfirm({
                                    tone: "danger",
                                    title: "Remove team member",
                                    description: `Remove ${m.email} from ${o.companyName}? They will lose access to this workspace right away.`,
                                    confirmButtonLabel: "Remove Member",
                                    onConfirm: async () => {
                                      await runAdminAction(
                                        {
                                          action: "remove_team_member",
                                          orgId: o.id,
                                          memberId: m.id,
                                        },
                                        `Removed ${m.email}.`
                                      );
                                      setPendingConfirm(null);
                                    },
                                  });
                                }}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* SCREEN 8: AUDIT & PAYMENTS */}
          {section === "audit" && data && (
            <>
              <div className="stc-adm-page-head">
                <div>
                  <h1 className="stc-adm-h1">Audit Trail &amp; Payment Events</h1>
                  <p className="stc-adm-sub">
                    Activity log across all accounts alongside incoming billing updates
                  </p>
                </div>
              </div>

              <div className="stc-adm-filter-bar">
                <div className="stc-adm-search-wrap">
                  <Search size={14} className="stc-adm-search-ico" />
                  <input
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Filter by company, actor, or action…"
                    className="stc-adm-search-input"
                  />
                </div>
              </div>

              <div className="stc-adm-audit-grid">
                <div className="stc-adm-card">
                  <div className="stc-adm-card-head">
                    <span className="stc-adm-card-title">
                      <Activity size={14} /> Audit Trail ({(data.pagination?.totalAuditEvents ?? filteredAudits.length).toLocaleString()})
                    </span>
                  </div>
                  <div className="stc-adm-table-wrap">
                    <table className="stc-adm-table">
                      <tbody>
                        {pagedAudits.map((a) => (
                          <tr key={a.id}>
                            <td
                              className="stc-adm-num"
                              style={{ whiteSpace: "nowrap", color: "#5b685c", fontSize: 11.5 }}
                            >
                              {fmtDate(a.createdAt)}
                            </td>
                            <td style={{ fontWeight: 700, color: "#111a16" }}>{a.orgName}</td>
                            <td>
                              <div style={{ fontWeight: 700, color: "#17231d" }}>{a.action}</div>
                              <div style={{ color: "#2b3a30", fontSize: 12 }}>{a.details}</div>
                              <div style={{ fontSize: 11, color: "#5b685c" }}>{a.actor}</div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <FounderPaginationBar
                    page={safeAuditsPage}
                    pageSize={TABLE_PAGE_SIZE}
                    totalFiltered={filteredAudits.length}
                    loadedCount={data.auditEvents.length}
                    serverTotal={data.pagination?.totalAuditEvents ?? data.auditEvents.length}
                    itemLabel="events"
                    loadingMore={loadingMoreTable === "audit_events"}
                    onPageChange={setAuditsPage}
                    onLoadMore={() => void loadMoreCollection("audit_events")}
                  />
                </div>

                <div className="stc-adm-card">
                  <div className="stc-adm-card-head">
                    <span className="stc-adm-card-title">
                      <CreditCard size={14} /> Payment Events ({(data.pagination?.totalWebhookEvents ?? data.webhookEvents.length).toLocaleString()})
                    </span>
                  </div>
                  <div
                    className="stc-adm-card-pad"
                    style={{ display: "flex", flexDirection: "column", gap: 8 }}
                  >
                    {pagedWebhooks.length === 0 ? (
                      <div style={{ color: "#5b685c", fontSize: 12.5 }}>
                        No payment events recorded yet.
                      </div>
                    ) : (
                      pagedWebhooks.map((w) => (
                        <div key={w.webhookId} className="stc-adm-webhook-item">
                          <div style={{ fontWeight: 700, color: "#111a16" }}>{w.eventType}</div>
                          <div className="stc-adm-mono" style={{ color: "#5b685c" }}>
                            {w.webhookId}
                          </div>
                          <div className="stc-adm-num" style={{ color: "#5b685c" }}>
                            {fmtDate(w.processedAt)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <FounderPaginationBar
                    page={safeWebhooksPage}
                    pageSize={TABLE_PAGE_SIZE}
                    totalFiltered={allWebhooks.length}
                    loadedCount={data.webhookEvents.length}
                    serverTotal={data.pagination?.totalWebhookEvents ?? data.webhookEvents.length}
                    itemLabel="payment events"
                    loadingMore={loadingMoreTable === "webhook_events"}
                    onPageChange={setWebhooksPage}
                    onLoadMore={() => void loadMoreCollection("webhook_events")}
                  />
                </div>
              </div>
            </>
          )}

          {/* SCREEN 11: LIVE SITE CONTROLS & ANNOUNCEMENTS */}
          {section === "controls" && (
            <FounderSiteControlsPage
              siteSettings={data?.siteSettings}
              busyAction={busyAction}
              onRunAction={runAdminAction}
            />
          )}
            </>
          )}
        </main>
      </div>

      {/* GLOBAL INSTANT SEARCH MODAL (Cmd+K) */}
      {cmdOpen && (
        <div className="stc-adm-modal-overlay" onClick={() => setCmdOpen(false)}>
          <div className="stc-adm-cmd-modal" onClick={(e) => e.stopPropagation()}>
            <div className="stc-adm-cmd-input-row">
              <Search size={16} color="#5b685c" />
              <input
                autoFocus
                className="stc-adm-cmd-input"
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Search companies, owner emails, buyers, Tax IDs, or leads…"
              />
              <button
                type="button"
                className="stc-adm-btn-ghost stc-adm-btn-sm"
                onClick={() => setCmdOpen(false)}
              >
                Esc
              </button>
            </div>
            <div className="stc-adm-cmd-results">
              {cmdResults.orgs.length > 0 && (
                <>
                  <div className="stc-adm-cmd-group">Companies</div>
                  {cmdResults.orgs.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      className="stc-adm-cmd-item"
                      onClick={() => {
                        setSelectedOrgId(o.id);
                        setSection("accounts");
                        setCmdOpen(false);
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700 }}>{o.companyName}</div>
                        <div style={{ fontSize: 11.5, color: "#5b685c" }}>{o.replyToEmail}</div>
                      </div>
                      <StatusPill status={o.subscriptionStatus} extra={o.planLabel} />
                    </button>
                  ))}
                </>
              )}

              {cmdResults.certs.length > 0 && (
                <>
                  <div className="stc-adm-cmd-group">Certificates &amp; Tax IDs</div>
                  {cmdResults.certs.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className="stc-adm-cmd-item"
                      onClick={() => {
                        setSelectedOrgId(null);
                        setCertSearch(c.taxId || c.buyerLegalName);
                        setSection("certificates");
                        setCmdOpen(false);
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700 }}>
                          {c.buyerLegalName} ({c.stateCode})
                        </div>
                        <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                          {c.orgName} · Tax ID {c.taxId || "—"}
                        </div>
                      </div>
                      <StatusPill status={c.reviewStatus} />
                    </button>
                  ))}
                </>
              )}

              {cmdResults.leads.length > 0 && (
                <>
                  <div className="stc-adm-cmd-group">Assessment Leads</div>
                  {cmdResults.leads.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      className="stc-adm-cmd-item"
                      onClick={() => {
                        setSelectedOrgId(null);
                        setLeadSearch(l.email);
                        setSection("leads");
                        setCmdOpen(false);
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700 }}>{l.email}</div>
                        <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                          {l.firstName || "Lead"} {l.lastName ? `· ${l.lastName}` : ""}
                        </div>
                      </div>
                      <StatusPill status={l.unsubscribed ? "cancelled" : "active"} />
                    </button>
                  ))}
                </>
              )}

              {cmdResults.orgs.length === 0 &&
                cmdResults.certs.length === 0 &&
                cmdResults.leads.length === 0 && (
                  <div style={{ padding: 20, textAlign: "center", color: "#5b685c" }}>
                    No matches found for &ldquo;{cmdQuery}&rdquo;.
                  </div>
                )}
            </div>
          </div>
        </div>
      )}

      {/* TARGETED FOUNDER EMAIL MODAL */}
      {emailModalRecipients && (
        <div
          className="stc-adm-modal-overlay"
          onClick={() => setEmailModalRecipients(null)}
        >
          <div className="stc-adm-modal" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div className="stc-adm-drawer-head">
              <div>
                <div style={{ fontWeight: 800, fontSize: 14.5 }}>
                  Send Direct Email ({emailModalRecipients.length} recipient
                  {emailModalRecipients.length === 1 ? "" : "s"})
                </div>
                <div style={{ fontSize: 11.5, color: "rgba(250,251,247,0.75)", marginTop: 2 }}>
                  Replies come straight back to your founder inbox
                </div>
              </div>
              <button
                type="button"
                aria-label="Close email modal"
                onClick={() => setEmailModalRecipients(null)}
                style={{
                  background: "rgba(250, 251, 247, 0.12)",
                  border: "none",
                  borderRadius: 8,
                  width: 28,
                  height: 28,
                  color: "#fafbf7",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <X size={15} />
              </button>
            </div>

            <form
              className="stc-adm-drawer-body"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await runAdminAction(
                  {
                    action: "send_founder_email",
                    recipients: emailModalRecipients,
                    subject: emailModalSubject,
                    message: emailModalMessage,
                  },
                  `Sent email to ${emailModalRecipients.length} recipient(s).`
                );
                if (ok) {
                  setEmailModalRecipients(null);
                  setSelectedOrgIds([]);
                  setSelectedLeadIds([]);
                }
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                {emailModalRecipients.slice(0, 8).map((r) => (
                  <span key={r.email} className="stc-adm-pill tone-sage">
                    {r.email}
                  </span>
                ))}
                {emailModalRecipients.length > 8 && (
                  <span className="stc-adm-pill tone-neutral">
                    +{emailModalRecipients.length - 8} more
                  </span>
                )}
              </div>

              <div className="stc-adm-field">
                <label className="stc-adm-label">Subject</label>
                <input
                  required
                  className="stc-adm-input"
                  value={emailModalSubject}
                  onChange={(e) => setEmailModalSubject(e.target.value)}
                  placeholder="Quick check-in on your SaaSTaxCalc account"
                />
              </div>

              <div className="stc-adm-field">
                <label className="stc-adm-label">Message</label>
                <textarea
                  required
                  rows={6}
                  className="stc-adm-textarea"
                  value={emailModalMessage}
                  onChange={(e) => setEmailModalMessage(e.target.value)}
                  placeholder="Write your message here…"
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  type="button"
                  className="stc-adm-btn-secondary"
                  onClick={() => setEmailModalRecipients(null)}
                >
                  Cancel
                </button>
                <button type="submit" disabled={busyAction} className="stc-adm-btn-primary">
                  <Send size={13} /> {busyAction ? "Sending…" : "Send Email"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE NEW ACCOUNT MODAL */}
      {showCreateModal && (
        <div className="stc-adm-modal-overlay" onClick={() => setShowCreateModal(false)}>
          <div className="stc-adm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="stc-adm-drawer-head">
              <span style={{ fontWeight: 800, fontSize: 14.5 }}>Create New Company Account</span>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowCreateModal(false)}
                style={{
                  background: "rgba(250, 251, 247, 0.12)",
                  border: "none",
                  borderRadius: 8,
                  width: 28,
                  height: 28,
                  color: "#fafbf7",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <X size={15} />
              </button>
            </div>

            <form
              className="stc-adm-drawer-body"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await runAdminAction(
                  {
                    action: "create_org",
                    companyName: newCompany,
                    email: newEmail,
                    password: newPassword,
                    planTier: newPlan,
                    subscriptionStatus: newStatus,
                    billingInterval: newInterval,
                    isComp: newComp,
                  },
                  `Created account for ${newCompany}.`
                );
                if (ok) {
                  setShowCreateModal(false);
                  setNewCompany("");
                  setNewEmail("");
                  setNewPassword("");
                }
              }}
            >
              <div className="stc-adm-field">
                <label className="stc-adm-label">Company name</label>
                <input
                  required
                  className="stc-adm-input"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  placeholder="Acme Cloud Inc."
                />
              </div>

              <div className="stc-adm-field">
                <label className="stc-adm-label">Owner email</label>
                <input
                  required
                  type="email"
                  className="stc-adm-input"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="owner@company.com"
                />
              </div>

              <div className="stc-adm-field">
                <label className="stc-adm-label">
                  Initial password ({NEW_PASSWORD_MIN_LENGTH}+ characters)
                </label>
                <input
                  required
                  type="password"
                  className="stc-adm-input"
                  minLength={NEW_PASSWORD_MIN_LENGTH}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>

              <div className="stc-adm-form-2col">
                <div className="stc-adm-field">
                  <label className="stc-adm-label">Plan</label>
                  <select
                    className="stc-adm-select"
                    value={newPlan}
                    onChange={(e) => setNewPlan(e.target.value as PlanTier)}
                  >
                    <option value="starter">Starter ($29)</option>
                    <option value="growth">Growth ($79)</option>
                    <option value="firm">CPA / Firm ($149)</option>
                  </select>
                </div>
                <div className="stc-adm-field">
                  <label className="stc-adm-label">Status</label>
                  <select
                    className="stc-adm-select"
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as "active" | "trialing")}
                  >
                    <option value="active">Active</option>
                    <option value="trialing">14-Day Trial</option>
                  </select>
                </div>
              </div>

              <div className="stc-adm-field">
                <label className="stc-adm-label">Billing cycle</label>
                <select
                  className="stc-adm-select"
                  value={newInterval}
                  onChange={(e) => setNewInterval(e.target.value as "monthly" | "annual")}
                >
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={newComp}
                  onChange={(e) => setNewComp(e.target.checked)}
                />
                Mark as free / comp account
              </label>

              <button type="submit" disabled={busyAction} className="stc-adm-btn-primary">
                {busyAction ? "Creating…" : "Create account"}
              </button>
            </form>
          </div>
        </div>
      )}

      <FounderConfirmModal
        open={Boolean(pendingConfirm)}
        tone={pendingConfirm?.tone}
        title={pendingConfirm?.title || ""}
        description={pendingConfirm?.description || ""}
        confirmButtonLabel={pendingConfirm?.confirmButtonLabel || "Confirm"}
        busy={busyAction}
        onCancel={() => setPendingConfirm(null)}
        onConfirm={async () => {
          if (!pendingConfirm) return;
          await pendingConfirm.onConfirm();
        }}
      />
    </div>
  );
}
