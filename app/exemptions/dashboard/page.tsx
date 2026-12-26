"use client";

import { computeTrialStatus } from "@/lib/ecm/ecmTrial";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Home,
  LayoutDashboard,
  Users,
  FileText,
  FileCheck2,
  Layers,
  ShieldCheck,
  BarChart3,
  Bell,
  Clock,
  Settings,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Hourglass,
  AlertTriangle,
  Plus,
  Sparkles,
  Upload,
  Mail,
  Download,
  FileSpreadsheet,
  ExternalLink,
  RefreshCw,
  CheckCircle2,
  MoreHorizontal,
  MapPin,
  Pencil,
  Trash2,
  LogOut,
  Building2,
  Menu,
  X,
  Copy,
  Volume2,
  VolumeX,
  ArrowLeft,
  ArrowUpRight,
  Megaphone,
  Plug,
} from "lucide-react";
import { playSupportChime } from "@/lib/admin/supportChime";
import "@/components/ecm/EcmDashboardStyles.css";
import { ECM_PLAN_LIMITS,
  ECM_ROLE_META,
  getEffectivePlanLimits,
  ALL_US_STATES_51,
  EcmCampaign,
  EcmCampaignRecipient,
  EcmCustomer,
  EcmCustomerStatus,
  EcmDeliveryStatus,
  EcmEmailLog,
  EcmFollowUpRule,
  EcmReminderCampaignOptions,
  EcmCustomerContact,
  EcmUserAccount,
  EcmWorkspaceState,
  evaluateCustomerNexus,
  getCustomerAllStates,
} from "@/lib/ecm/ecmTypes";
import { saveOrgProfile,
  clearActiveOrg,
  clearWorkspaceCacheOnLogout,
  getActiveOrg,
  listEntitiesForUser,
  setActiveOrg,
  writeOrgWorkspace,
} from "@/lib/ecm/ecmSession";
import {
  broadcastLogoutSignal,
  getLoginRedirectUrl,
  startSessionLivenessGuard,
  verifyServerSessionAlive,
} from "@/lib/ecm/ecmSessionGuard";
import {
  addExemptCustomer,
  applyEmailDeliveryResult,
  addCertificateToCustomer,
  approveCertificate,
  buildBuyerUploadLink,
  bulkUpdateExemptCustomers,
  createClientEntity,
  deleteExemptCustomers,
  dispatchLiveResendEmail,
  extractPdfCustomersInCloud,
  getActiveTeamMember,
  inviteTeamMemberWithCloud,
  isRealWorkspaceOwner,
  loadOrInitWorkspace,
  pullWorkspaceFromCloud,
  fetchWorkspaceEmailLogs,
  fetchWorkspaceAuditEvents,
  mergeAuditEvents,
  removeTeamMemberWithCloud,
  requestCertificateFix,
  sendAutomatedEmail,
  setOwnerPreviewRole,
  syncWorkspaceToCloud,
  updateExemptCustomer,
  updateNexusStates,
} from "@/lib/ecm/ecmWorkflow";
import { computeLiveCustomerStatus, daysUntilDate } from "@/lib/ecm/ecmValidator";
import {
  customerFormNumbers,
  customerMatchesAnyForm,
  pickDisplayCertificate,
  sortCustomers,
  type CustomerSortDir,
  type CustomerSortKey,
} from "@/lib/ecm/ecmDashboardInsights";
import { formatCertificateValidity,
  getStateComplianceRule, getStateVerifyInfo, isSstState } from "@/lib/ecm/ecmStateRules";
import { generateAuditZip } from "@/lib/ecm/ecmZip";
import {
  buildAuditExportRows,
  buildCleanCsv,
  buildComplianceWorkbookSheets,
  buildCustomerExportRows,
  buildXlsxBlob,
  triggerBrowserDownload,
} from "@/lib/ecm/ecmExport";
import {
  AddCustomerModal,
  BulkEditCustomersModal,
  CampaignDetailsModal,
  CsvImportModal,
  EditCustomerModal,
  EmailPreviewModal,
  NexusStatesModal,
  ReviewCertificateModal,
  SendEmailModal,
  UnifiedRemindersModal,
} from "@/components/ecm/EcmModals";
import { EcmBulkOcrModal, BulkOcrCommitItem } from "@/components/ecm/EcmBulkOcrModal";
import { EcmAuditExportModal } from "@/components/ecm/EcmAuditExportModal";
import { EcmExportPopover } from "@/components/ecm/EcmExportPopover";
import { EcmImportPopover } from "@/components/ecm/EcmImportPopover";
import { EcmRemindersScheduleModal } from "@/components/ecm/EcmRemindersScheduleModal";
import { EcmAlertsRemindersView } from "@/components/ecm/EcmAlertsRemindersView";
import { EcmFormsLibraryView } from "@/components/ecm/EcmFormsLibraryView";
import {
  EcmCertificatesVaultView,
  type DemoCertificateUploadPayload,
} from "@/components/ecm/EcmCertificatesVaultView";
import { CustomerDrawerTab, EcmCustomerDetailDrawer } from "@/components/ecm/EcmCustomerDetailDrawer";
import { EcmRowActionMenu } from "@/components/ecm/EcmRowActionMenu";
import { EcmComplianceOverviewView } from "@/components/ecm/EcmComplianceOverviewView";
import {
  EcmStateExposurePanel,
  formatAuditAction,
} from "@/components/ecm/EcmDashboardSubpages";
import { EcmAuditTrailView } from "@/components/ecm/EcmAuditTrailView";
import { EcmIntegrationsView } from "@/components/ecm/EcmIntegrationsView";
import { downloadCustomerDefensePacket } from "@/lib/ecm/ecmDefensePacket";
import { EcmReportsView } from "@/components/ecm/EcmReportsView";
import { EcmCardTrialGate, EcmUnifiedSettings, SettingsTabKey, type CheckoutStatusNotice } from "@/components/ecm/EcmUnifiedSettings";
import {
  EcmMascotGuide,
  emitMascotEvent,
  type MascotAgentAction,
  type TryModeGuideConfig,
} from "@/components/ecm/EcmMascotGuide";
import type { MascotWorkspaceSummary } from "@/lib/ecm/ecmMascotTypes";
import {
  EcmTryConfettiBurst,
  EcmTryGovFormSignModal,
  EcmTryLiveScanOverlay,
  TRY_HANDWRITTEN_SAMPLE_PDF,
  type TryGovFormResult,
} from "@/components/ecm/EcmTryItOverlay";
import { EcmTrySignupFunnel } from "@/components/ecm/EcmTrySignupFunnel";
import { EcmTryBirdsEntrance } from "@/components/ecm/EcmTryBirdsEntrance";
import { useTryVoiceover } from "@/lib/shared/useTryVoiceover";
import {
  TRY_SAMPLE_CUSTOMER,
  buildTrySampleCertificateDataUrl,
} from "@/lib/ecm/ecmTryItData";

type SidebarView =
  | "dashboard"
  | "customers"
  | "certificates"
  | "forms"
  | "compliance"
  | "reports"
  | "alerts"
  | "audit"
  | "integrations"
  | "settings";

const STATUS_LABEL: Record<EcmCustomerStatus, string> = {
  valid: "Valid",
  pending_review: "Pending Review",
  expiring_soon: "Expiring Soon",
  needs_fix: "Fix Needed",
  expired: "Expired",
  missing: "Missing",
};

function fmtDisplayDate(dateStr?: string): string {
  if (!dateStr) return "No Expiration";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" });
}

/** Rows per page in the Customers table. Shared with the page-clamp effect. */
const TABLE_PAGE_SIZE = 50;

function SortHeader({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  active: boolean;
  dir: "asc" | "desc";
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="ecm2-sort-header"
      data-active={active ? "true" : "false"}
      onClick={onClick}
      title={`Sort by ${label.toLowerCase()}`}
    >
      <span>{label}</span>
      <span className="ecm2-sort-indicator" aria-hidden="true">
        {active ? (dir === "asc" ? "\u2191" : "\u2193") : "\u2195"}
      </span>
    </button>
  );
}

function fmtShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function playNotificationChime() {
  if (typeof window === "undefined") return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1318.5]; // Warm A5 -> E6 glass bell chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.3);
    });
    setTimeout(() => void ctx.close().catch(() => {}), 650);
  } catch {
    // Ignore browser autoplay restrictions
  }
}

export default function EcmDashboardPage() {
  const router = useRouter();
  const [ws, setWs] = useState<EcmWorkspaceState | null>(null);
  const [entities, setEntities] = useState<EcmUserAccount[]>([]);
  const [activeView, setActiveView] = useState<SidebarView>("dashboard");
  const [settingsTab, setSettingsTab] = useState<SettingsTabKey>("overview");
  const [qaMode, setQaMode] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const isLocalHost =
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (isLocalHost && new URLSearchParams(window.location.search).get("qa") === "1") {
      setQaMode(true);
    }
  }, []);

  const handleQaSwitchPlan = (tier: "starter" | "growth" | "firm") => {
    if (!ws) return;
    const nextOrg: EcmUserAccount = {
      ...ws.org,
      planTier: tier,
      subscriptionStatus: ws.org.subscriptionStatus === "pending_payment" ? "trialing" : ws.org.subscriptionStatus,
    };
    const nextWs: EcmWorkspaceState = { ...ws, org: nextOrg };
    saveOrgProfile(nextOrg);
    writeOrgWorkspace(nextWs);
    setWs(nextWs);
    setEntities(listEntitiesForUser(nextOrg.parentEmail || nextOrg.email));
    showToast(`QA Sandbox: Switched to ${ECM_PLAN_LIMITS[tier].label} (${ECM_PLAN_LIMITS[tier].maxCerts.toLocaleString()} certs, ${ECM_PLAN_LIMITS[tier].maxSeats >= 999 ? "Unlimited" : ECM_PLAN_LIMITS[tier].maxSeats} seats).`);
  };

  const handleQaSeedDemoCerts = (targetCount: number) => {
    if (!ws) return;
    const realCustomers = ws.customers.filter((c) => !c.id.startsWith("qa_demo_"));
    const needed = Math.max(0, targetCount - realCustomers.length);
    const states = ["CA", "TX", "NY", "FL", "CO", "WA", "IL", "PA"];
    const nowIso = new Date().toISOString();
    const demoRows: EcmCustomer[] = Array.from({ length: needed }, (_, idx) => {
      const st = states[idx % states.length];
      const num = idx + 1;
      const cid = `qa_demo_${Date.now()}_${num}`;
      return {
        id: cid,
        customerCode: `DEMO-${String(num).padStart(3, "0")}`,
        companyName: `Demo Buyer #${num} LLC`,
        contactName: `AP Contact ${num}`,
        contactEmail: `demo-buyer-${num}@example.com`,
        stateCode: st,
        exemptionType: "resale",
        expectedForm: `${st} Resale Certificate`,
        uploadToken: `qa_tok_${Date.now()}_${num}`,
        status: "valid",
        createdAt: nowIso,
        updatedAt: nowIso,
        certificate: {
          id: `qa_cert_${num}`,
          customerId: cid,
          fileName: `demo_${st}_${num}.pdf`,
          mimeType: "application/pdf",
          fileSizeBytes: 12400,
          formNumber: `${st} Resale`,
          buyerLegalName: `Demo Buyer #${num} LLC`,
          stateCode: st,
          taxId: `99-${String(1000000 + num)}`,
          hasSignature: true,
          signedDate: nowIso.slice(0, 10),
          expirationDate: "",
          validationScore: 98,
          validationIssues: [],
          reviewStatus: "approved",
          uploadedAt: nowIso,
        },
      };
    });
    const nextWs: EcmWorkspaceState = { ...ws, customers: [...realCustomers, ...demoRows] };
    writeOrgWorkspace(nextWs);
    setWs(nextWs);
    showToast(`QA Sandbox: Seeded to ${nextWs.customers.length.toLocaleString()} certificates — try adding more to test your plan limit!`);
  };

  const handleQaClearDemoCerts = () => {
    if (!ws) return;
    const realCustomers = ws.customers.filter((c) => !c.id.startsWith("qa_demo_"));
    const nextWs: EcmWorkspaceState = { ...ws, customers: realCustomers };
    writeOrgWorkspace(nextWs);
    setWs(nextWs);
    showToast(`QA Sandbox: Cleared demo rows (${realCustomers.length} real customers kept).`);
  };
  const [currentNow, setCurrentNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setCurrentNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const trialStatus = useMemo(() => computeTrialStatus(ws?.org, currentNow), [ws?.org, currentNow]);

  const hasRestoredViewRef = useRef(false);
  const isTryRouteActive = () =>
    typeof window !== "undefined" && window.location.pathname.startsWith("/try");
  const isLocalDemoOrg = (org: EcmUserAccount | null | undefined): boolean =>
    Boolean(org && (org.id === "demo_try_org" || org.authMode === "local"));
  const isTryMode = isTryRouteActive();
  type TryWalkthroughPhase =
    | "add_customer"
    | "modal_step_1"
    | "modal_step_2"
    | "modal_step_3"
    | "buyer_uploading"
    | "buyer_notified"
    | "cert_auto_checking"
    | "cert_ready_approve"
    | "customer_list_sign"
    | "signing_gov_form"
    | "review_checks"
    | "review_approve"
    | "celebrating"
    | "funnel_open"
    | "idle";
  const [tryPhase, setTryPhase] = useState<TryWalkthroughPhase>("add_customer");
  const [tryCustomerId, setTryCustomerId] = useState<string | null>(null);
  const tryCustomerIdRef = useRef<string | null>(null);
  const [tryCompleted, setTryCompleted] = useState(false);
  const [tryGuideHidden, setTryGuideHidden] = useState(false);
  const [showTryGovModal, setShowTryGovModal] = useState(false);
  const [tryBuyerNotice, setTryBuyerNotice] = useState<{
    customerId: string;
    companyName: string;
    contactName: string;
    formLabel: string;
  } | null>(null);
  const [pendingTryScan, setPendingTryScan] = useState<{
    buyerName: string;
    formNumber: string;
    stateCode: string;
    taxId: string;
    signerName: string;
    fileName: string;
    onDone: () => void;
  } | null>(null);
  const [showTryConfetti, setShowTryConfetti] = useState(false);
  const [showTrySignupFunnel, setShowTrySignupFunnel] = useState(false);
  const tryCelebrateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tryBuyerUploadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tryStep: string | null = isTryMode ? tryPhase : null;
  const effectiveTryVoicePhase = isTryMode
    ? tryPhase === "add_customer" && tryCustomerId
      ? "buyer_notified"
      : tryPhase
    : null;
  const { voiceMuted, toggleVoiceMute } = useTryVoiceover(isTryMode, effectiveTryVoicePhase);

  useEffect(() => {
    return () => {
      if (tryCelebrateTimerRef.current) clearTimeout(tryCelebrateTimerRef.current);
      if (tryBuyerUploadTimerRef.current) clearTimeout(tryBuyerUploadTimerRef.current);
    };
  }, []);
  const [checkoutStatus, setCheckoutStatus] = useState<CheckoutStatusNotice | null>(null);
  const [billingRefreshKey, setBillingRefreshKey] = useState(0);
  const [siteBannerStatus, setSiteBannerStatus] = useState<{
    announcement?: {
      id: string;
      enabled: boolean;
      tone: "info" | "success" | "warning" | "alert";
      title: string;
      message: string;
      ctaLabel?: string;
      ctaUrl?: string;
    };
    siteControls?: {
      maintenanceMode: boolean;
      maintenanceMessage: string;
    };
  } | null>(null);
  const [dismissedAnnouncementId, setDismissedAnnouncementId] = useState<string | null>(null);
  const [supportUnreadCount, setSupportUnreadCount] = useState(0);
  const prevSupportUnreadRef = useRef<number | null>(null);

  useEffect(() => {
    if (isTryMode) return;
    let cancelled = false;
    try {
      const savedDismissed = sessionStorage.getItem("stc_dismissed_announcement_id");
      if (savedDismissed) setDismissedAnnouncementId(savedDismissed);
    } catch {
      /* ignore storage errors */
    }
    fetch("/api/ecm/site-status/", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json?.ok) {
          setSiteBannerStatus(json);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isTryMode]);

  const isViewingSupportChat = activeView === "settings" && settingsTab === "contact";

  useEffect(() => {
    if (isTryMode || !ws?.org?.id) return;
    if (isViewingSupportChat) {
      setSupportUnreadCount(0);
      prevSupportUnreadRef.current = 0;
      return;
    }
    let cancelled = false;
    const pollCustomerSupportUnread = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/ecm/support/messages/", {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = await res.json().catch(() => null);
        if (cancelled || !json?.ok) return;
        const seen = new Set<string>();
        let unread = 0;
        const items = [
          ...(json.liveChat ? [json.liveChat] : []),
          ...(Array.isArray(json.tickets) ? json.tickets : []),
        ];
        for (const item of items) {
          if (!item?.ticketId || seen.has(item.ticketId)) continue;
          seen.add(item.ticketId);
          unread += Number(item.unreadByUser) || 0;
        }
        setSupportUnreadCount(unread);
        if (prevSupportUnreadRef.current !== null && unread > prevSupportUnreadRef.current) {
          const isSoundOn =
            typeof window === "undefined" ||
            window.localStorage.getItem("st_ecm_notif_sound") !== "off";
          if (isSoundOn) playSupportChime();
          showToast("New reply from SaaSTaxCalc Support — open Support to view.");
        }
        prevSupportUnreadRef.current = unread;
      } catch {
        /* ignore background poll errors */
      }
    };
    void pollCustomerSupportUnread();
    const timer = window.setInterval(() => void pollCustomerSupportUnread(), 5_000);
    const onVis = () => {
      if (!document.hidden) void pollCustomerSupportUnread();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [isTryMode, ws?.org?.id, isViewingSupportChat]);

  const preloadSidebarView = (_view: SidebarView) => {};
  const markCloudSaveFailed = () => {
    showToast("Cloud save failed — changes are stored on this device and retrying.");
  };
  const setGrowthUpgradeFeature = (feature: string | null) => {
    showToast(
      feature
        ? `${feature} requires the Growth or CPA / Firm plan.`
        : "Upgrade your plan in Settings."
    );
    setSettingsTab("billing");
    setActiveView("settings");
  };
  const setWsWithoutFullSync = (nextWs: EcmWorkspaceState) => setWs(nextWs);
  const fastDeleteCustomersInCloud = async (
    ids: string[],
    prevWs: EcmWorkspaceState
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const uploadTokens = prevWs.customers
        .filter((c) => ids.includes(c.id))
        .map((c) => c.uploadToken)
        .filter(Boolean);
      const res = await fetch("/api/ecm/validate-certificate/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "fast_delete_customers",
          org_id: prevWs.org.id,
          customer_ids: ids,
          upload_tokens: uploadTokens,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        return {
          ok: false,
          error: data?.error || "Could not delete customer(s) in the cloud.",
        };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: "Could not reach the server to delete customer(s)." };
    }
  };

  const PATH_TO_VIEW: Record<string, SidebarView> = {
    "/": "dashboard",
    "/dashboard": "dashboard",
    "/customers": "customers",
    "/certificates": "certificates",
    "/forms-library": "forms",
    "/compliance": "compliance",
    "/reports": "reports",
    "/alerts": "alerts",
    "/audit-trail": "audit",
    "/integrations": "integrations",
    "/settings": "settings",
  };

  const VIEW_TO_PATH: Record<SidebarView, string> = {
    dashboard: "/dashboard/",
    customers: "/customers/",
    certificates: "/certificates/",
    forms: "/forms-library/",
    compliance: "/compliance/",
    reports: "/reports/",
    alerts: "/alerts/",
    audit: "/audit-trail/",
    integrations: "/integrations/",
    settings: "/settings/",
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    const validViews: SidebarView[] = [
      "dashboard",
      "customers",
      "certificates",
      "forms",
      "compliance",
      "reports",
      "alerts",
      "audit",
      "integrations",
      "settings",
    ];

    const resolveFromLocation = () => {
      const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
      const params = new URLSearchParams(window.location.search);
      const urlView = params.get("view") as SidebarView | null;
      const urlTab = params.get("tab");
      if (urlTab === "integrations") {
        setActiveView("integrations");
        return;
      }

      // 1. Check dedicated clean URL paths (/customers/, /reports/, /audit-trail/, /settings/billing/, etc.)
      const validTabs = ["overview", "general", "branding", "billing", "team", "contact"];
      if (pathname.startsWith("/settings/")) {
        const sub = pathname.slice("/settings/".length);
        preloadSidebarView("settings");
        setActiveView("settings");
        if (validTabs.includes(sub)) {
          setSettingsTab(sub as SettingsTabKey);
        }
        return;
      }
      const pathView = PATH_TO_VIEW[pathname];
      if (pathView && pathname !== "/" && pathname !== "/dashboard") {
        preloadSidebarView(pathView);
        setActiveView(pathView);
        if (pathView === "settings" && urlTab && validTabs.includes(urlTab)) {
          setSettingsTab(urlTab as SettingsTabKey);
        }
        return;
      }

      // 2. Fallback to ?view= query param or saved session
      const savedView = window.sessionStorage.getItem("st_ecm_active_view") as SidebarView | null;
      const resolvedView =
        urlView && validViews.includes(urlView)
          ? urlView
          : pathname === "/dashboard" || pathname === "/" || isTryRouteActive()
            ? "dashboard"
            : savedView && validViews.includes(savedView)
              ? savedView
              : "dashboard";
      preloadSidebarView(resolvedView);
      setActiveView(resolvedView);

      const savedTab = window.sessionStorage.getItem("st_ecm_settings_tab");
      const resolvedTab = urlTab || savedTab;
      if (resolvedTab && validTabs.includes(resolvedTab)) {
        setSettingsTab(resolvedTab as SettingsTabKey);
      }
    };

    // Quietly pre-warm all sidebar tab chunks during browser idle time so switching tabs is instant
    const warmOrder: SidebarView[] = [
      "certificates",
      "compliance",
      "reports",
      "forms",
      "alerts",
      "audit",
      "settings",
    ];
    const win = window as Window & {
      requestIdleCallback?: (fn: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const scheduleIdle = (cb: () => void): number => {
      if (typeof win.requestIdleCallback === "function") {
        return win.requestIdleCallback(cb, { timeout: 1500 });
      }
      return window.setTimeout(cb, 450);
    };
    const cancelIdle = (id: number) => {
      if (typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(id);
      } else {
        window.clearTimeout(id);
      }
    };
    const warmTimers: number[] = [];
    const idleId = scheduleIdle(() => {
      warmOrder.forEach((v, idx) => {
        warmTimers.push(window.setTimeout(() => preloadSidebarView(v), idx * 180));
      });
    });

    resolveFromLocation();
    hasRestoredViewRef.current = true;

    const onPopState = () => {
      resolveFromLocation();
    };
    window.addEventListener("popstate", onPopState);
    const params = new URLSearchParams(window.location.search);
    const checkoutParam = (params.get("checkout") || params.get("status") || "").trim().toLowerCase();
    const upgradedPlan = params.get("plan") || undefined;
    if (checkoutParam === "cancelled" || checkoutParam === "canceled" || checkoutParam === "failed") {
      setActiveView("settings");
      setSettingsTab("billing");
      setCheckoutStatus({
        status: checkoutParam === "failed" ? "failed" : "cancelled",
        planTier: upgradedPlan,
      });
      if (typeof window !== "undefined" && window.history?.replaceState) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("checkout");
        cleanUrl.searchParams.delete("plan");
        cleanUrl.searchParams.delete("status");
        window.history.replaceState({}, "", cleanUrl.toString());
      }
    } else if (checkoutParam === "pending" || checkoutParam === "requires_action") {
      const pendingSessionIdInit =
        typeof window !== "undefined"
          ? window.sessionStorage.getItem("ecm_pending_checkout_session_id") || ""
          : "";
      setActiveView("settings");
      setSettingsTab("billing");
      setCheckoutStatus({
        status: "pending",
        planTier: upgradedPlan,
        sessionId: pendingSessionIdInit || undefined,
        checking: false,
        message:
          checkoutParam === "requires_action"
            ? "Your bank requires an extra verification step before activating your subscription. Click Refresh status once completed."
            : undefined,
      });
      if (typeof window !== "undefined" && window.history?.replaceState) {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete("checkout");
        cleanUrl.searchParams.delete("plan");
        cleanUrl.searchParams.delete("status");
        window.history.replaceState({}, "", cleanUrl.toString());
      }
    } else if (checkoutParam === "success") {
        const pendingSessionIdInit =
          typeof window !== "undefined"
            ? window.sessionStorage.getItem("ecm_pending_checkout_session_id") || ""
            : "";
        setActiveView("settings");
        setSettingsTab("billing");
        setCheckoutStatus({
          status: "processing",
          planTier: upgradedPlan,
          sessionId: pendingSessionIdInit || undefined,
          checking: true,
        });

        if (typeof window !== "undefined" && window.history?.replaceState) {
          const cleanUrl = new URL(window.location.href);
          cleanUrl.searchParams.delete("checkout");
          cleanUrl.searchParams.delete("plan");
          cleanUrl.searchParams.delete("status");
          window.history.replaceState({}, "", cleanUrl.toString());
        }

        const refreshSub = async () => {
          const org = getActiveOrg();
          if (!org) return false;
          try {
            const pendingSessionId =
              typeof window !== "undefined"
                ? window.sessionStorage.getItem("ecm_pending_checkout_session_id") || ""
                : "";
            const syncRes = await fetch("/api/ecm/dodo-checkout/", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({
                action: "sync",
                session_id: pendingSessionId || undefined,
              }),
            });
            const syncData = (await syncRes.json().catch(() => ({}))) as {
              synced?: boolean;
              paymentStatus?: string;
              planTier?: string;
              billingInterval?: "monthly" | "annual";
            };
            if (syncData.synced) {
              if (typeof window !== "undefined") {
                try {
                  window.sessionStorage.removeItem("ecm_pending_checkout_session_id");
                } catch {}
              }
              setCheckoutStatus((prev) => ({
                ...(prev || {}),
                status: "succeeded",
                planTier: syncData.planTier || upgradedPlan || prev?.planTier,
                billingInterval: syncData.billingInterval || prev?.billingInterval,
                checking: false,
              }));
              setBillingRefreshKey((k) => k + 1);
            } else if (syncData.paymentStatus === "failed") {
              setCheckoutStatus((prev) => ({
                ...(prev || {}),
                status: "failed",
                checking: false,
              }));
              return true;
            } else if (syncData.paymentStatus === "cancelled") {
              setCheckoutStatus((prev) => ({
                ...(prev || {}),
                status: "cancelled",
                checking: false,
              }));
              return true;
            }
          } catch {}

          const local = loadOrInitWorkspace(org);
          const { ws: synced } = await pullWorkspaceFromCloud(org, local, { includeLogs: false });
          saveOrgProfile(synced.org);
          setWs(synced);
          const isNowActive =
            synced.org.subscriptionStatus === "active" || synced.org.subscriptionStatus === "trialing";
          if (isNowActive) {
            setCheckoutStatus((prev) =>
              prev && prev.status === "processing"
                ? {
                    ...prev,
                    status: "succeeded",
                    planTier: synced.org.planTier || prev.planTier,
                    billingInterval: synced.org.billingInterval || prev.billingInterval,
                    checking: false,
                  }
                : prev
            );
            setBillingRefreshKey((k) => k + 1);
          }
          return isNowActive;
        };
        void refreshSub().then((active) => {
          if (active) return;
          setTimeout(() => {
            void refreshSub().then((active2) => {
              if (active2) return;
              setTimeout(() => void refreshSub(), 3500);
            });
          }, 2500);
        });
    }
    return () => {
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  // Keep the browser URL cleanly updated to each section's dedicated path (/customers/, /reports/, /audit-trail/, etc.)
  useEffect(() => {
    if (typeof window === "undefined" || !hasRestoredViewRef.current) return;
    try {
      if (!isTryRouteActive()) {
        window.sessionStorage.setItem("st_ecm_active_view", activeView);
        window.sessionStorage.setItem("st_ecm_settings_tab", settingsTab);
      }
      const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
      const url = new URL(window.location.href);

      if (activeView !== "reports") {
        url.searchParams.delete("rtab");
        url.searchParams.delete("range");
        url.searchParams.delete("compare");
        url.searchParams.delete("rstatus");
        url.searchParams.delete("rwindow");
        url.searchParams.delete("rnexus");
      }
      if (activeView !== "reports" && activeView !== "compliance") {
        url.searchParams.delete("state");
      }
      if (activeView !== "compliance") {
        url.searchParams.delete("zone");
        url.searchParams.delete("q");
        url.searchParams.delete("sort");
      }

      if (isAppHost) {
        const targetPath =
          activeView === "settings" && settingsTab !== "overview"
            ? `/settings/${settingsTab}/`
            : VIEW_TO_PATH[activeView] || "/dashboard/";
        url.searchParams.delete("view");
        url.searchParams.delete("tab");
        if (url.pathname !== targetPath) {
          url.pathname = targetPath;
          window.history.pushState({}, "", url.toString());
        }
      } else {
        if (activeView === "dashboard") {
          url.searchParams.delete("view");
          url.searchParams.delete("tab");
        } else {
          url.searchParams.set("view", activeView);
          if (activeView === "settings") {
            url.searchParams.set("tab", settingsTab);
          } else {
            url.searchParams.delete("tab");
          }
        }
        window.history.replaceState({}, "", url.toString());
      }
    } catch {
      // Ignore history/storage errors in restricted browsers
    }
  }, [activeView, settingsTab]);

  // Lazy-load email logs & audit events when user opens tabs that need them.
  // We gate ONLY on the ref flag (not on length) so a single locally-added
  // event never blocks the full cloud fetch.
  const logsLoadedRef = useRef(false);
  const auditLoadedRef = useRef(false);
  const lastLoadedOrgIdRef = useRef<string | null>(null);
  const [reportsLogsLoading, setReportsLogsLoading] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isTryRouteActive() || isLocalDemoOrg(ws?.org)) return;
    const needsLogs = activeView === "alerts" || activeView === "reports";
    const needsAudit =
      (activeView === "audit" || activeView === "reports" || activeView === "certificates") &&
      Boolean(ws && getActiveTeamMember(ws).perms.canExportAudit);
    const org = ws?.org;
    if (!org?.email || !ws) return;

    if (org.id !== lastLoadedOrgIdRef.current) {
      lastLoadedOrgIdRef.current = org.id;
      logsLoadedRef.current = false;
      auditLoadedRef.current = false;
    }

    if (needsLogs && !logsLoadedRef.current) {
      logsLoadedRef.current = true;
      const targetOrgId = org.id;
      if (activeView === "reports") setReportsLogsLoading(true);
      void fetchWorkspaceEmailLogs(org)
        .then((logs) => {
          if (logs === null) {
            if (lastLoadedOrgIdRef.current === targetOrgId) logsLoadedRef.current = false;
            return;
          }
          if (logs.length > 0) {
            setWs((prev) => {
              if (!prev || prev.org.id !== targetOrgId) return prev;
              // Merge: cloud is authoritative; dedupe by both id and providerMessageId
              const cloudIds = new Set(logs.map((l) => l.id));
              const cloudProviderIds = new Set(
                logs.map((l) => l.providerMessageId).filter((pid): pid is string => Boolean(pid))
              );
              const localOnly = (prev.emailLogs || []).filter(
                (l) => !cloudIds.has(l.id) && !(l.providerMessageId && cloudProviderIds.has(l.providerMessageId))
              );
              return { ...prev, emailLogs: [...logs, ...localOnly] };
            });
          }
        })
        .catch(() => {
          if (lastLoadedOrgIdRef.current === targetOrgId) logsLoadedRef.current = false;
        })
        .finally(() => {
          setReportsLogsLoading(false);
        });
    }

    if (needsAudit && !auditLoadedRef.current) {
      auditLoadedRef.current = true;
      const targetOrgId = org.id;
      void fetchWorkspaceAuditEvents(org)
        .then((events) => {
          if (events === null) {
            if (lastLoadedOrgIdRef.current === targetOrgId) auditLoadedRef.current = false;
            return;
          }
          if (events.length > 0) {
            setWs((prev) => {
              if (!prev || prev.org.id !== targetOrgId) return prev;
              return { ...prev, auditEvents: mergeAuditEvents(events, prev.auditEvents || []) };
            });
          }
        })
        .catch(() => {
          if (lastLoadedOrgIdRef.current === targetOrgId) auditLoadedRef.current = false;
        });
    }
  }, [activeView, ws?.org?.id]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [orgMenuOpen, setOrgMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.localStorage.getItem("st_ecm_notif_sound") !== "off";
  });
  const soundEnabledRef = useRef(soundEnabled);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const notifCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [timeRange, setTimeRange] = useState<"12m" | "6m" | "3m">("12m");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [stateFilter, setStateFilter] = useState<string>("ALL");
  const [formFilter, setFormFilter] = useState<string>("ALL");
  const [nexusFilter, setNexusFilter] = useState<"ALL" | "IN_NEXUS" | "OUT_OF_NEXUS">("ALL");
  const [search, setSearch] = useState("");
  const [formsSearch, setFormsSearch] = useState("");
  const [formsModeFilter, setFormsModeFilter] = useState<"ALL" | "NEXUS" | "UPLOAD_ONLY" | "SST" | "NO_TAX">("ALL");

  const [toast, setToast] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [showBulkOcrModal, setShowBulkOcrModal] = useState(false);
  const [auditExportState, setAuditExportState] = useState<string | null>(null);
  const [auditExportPeriod, setAuditExportPeriod] = useState<{ start?: string; end?: string }>({});
  const [showBulkEditModal, setShowBulkEditModal] = useState(false);
  const [showRemindModal, setShowRemindModal] = useState(false);
  const [remindPreselectIds, setRemindPreselectIds] = useState<string[] | undefined>(undefined);
  const [showAutoRemindersModal, setShowAutoRemindersModal] = useState(false);
  const [showNexusModal, setShowNexusModal] = useState(false);
  const [nexusModalFocusState, setNexusModalFocusState] = useState<string | null>(null);
  const [exportingZipScope, setExportingZipScope] = useState<string | null>(null);
  const [editCustomer, setEditCustomer] = useState<EcmCustomer | null>(null);
  const [reviewCustomer, setReviewCustomer] = useState<EcmCustomer | null>(null);
  const [sendEmailCustomer, setSendEmailCustomer] = useState<EcmCustomer | null>(null);
  const [previewEmail, setPreviewEmail] = useState<EcmEmailLog | null>(null);
  const [selectedCampaign, setSelectedCampaign] = useState<EcmCampaign | null>(null);
  const [campaignFilter, setCampaignFilter] = useState<"ALL" | "scheduled" | "succeeded" | "auto" | "ai_chat">("ALL");
  const [alertsActivityTab, setAlertsActivityTab] = useState<"campaigns" | "log">("campaigns");
  const [exportStateScope, setExportStateScope] = useState("ALL");
  const [showExportPicker, setShowExportPicker] = useState(false);
  const [showImportPicker, setShowImportPicker] = useState(false);
  const [exportAnchorEl, setExportAnchorEl] = useState<HTMLElement | null>(null);
  const [importAnchorEl, setImportAnchorEl] = useState<HTMLElement | null>(null);
  const [csvInitialShowPaste, setCsvInitialShowPaste] = useState(false);
  const [csvInitialText, setCsvInitialText] = useState("");
  const [csvInitialFileName, setCsvInitialFileName] = useState<string | null>(null);
  const [inspectCustomerId, setInspectCustomerId] = useState<string | null>(null);
  const [inspectInitialTab, setInspectInitialTab] = useState<CustomerDrawerTab>("details");
  const [customerTablePage, setCustomerTablePage] = useState(1);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const [customerSortKey, setCustomerSortKey] = useState<CustomerSortKey>("created");
  const [customerSortDir, setCustomerSortDir] = useState<CustomerSortDir>("desc");

  const openCustomerSidePanel = (customerId: string, tab: CustomerDrawerTab = "details") => {
    setInspectInitialTab(tab);
    setInspectCustomerId(customerId);
  };

  const handleSaveGoodFaithChecks = async (
    cust: EcmCustomer,
    cert: NonNullable<EcmCustomer["certificate"]>,
    checks: Record<string, boolean>
  ) => {
    if (!ws) return;
    const mergeChecklistMeta = (issues?: NonNullable<EcmCustomer["certificate"]>["validationIssues"]) => {
      const list = Array.isArray(issues) ? issues : [];
      let existingMeta: Record<string, unknown> = {};
      for (const iss of list) {
        if (iss.code === "__CHECKLIST_META__" && iss.message) {
          try {
            const parsed = JSON.parse(iss.message);
            if (parsed && typeof parsed === "object") existingMeta = parsed as Record<string, unknown>;
          } catch {
            // Ignore malformed metadata
          }
        }
      }
      const filtered = list.filter((i) => i.code !== "__CHECKLIST_META__");
      return [
        ...filtered,
        {
          code: "__CHECKLIST_META__",
          severity: "warning" as const,
          message: JSON.stringify({
            ...existingMeta,
            goodFaithChecks: checks,
            goodFaithUpdatedAt: new Date().toISOString(),
          }),
        },
      ];
    };
    const nextCustomers = ws.customers.map((c) => {
      if (c.id !== cust.id) return c;
      const patchCert = (item: NonNullable<EcmCustomer["certificate"]>) =>
        item.id === cert.id
          ? { ...item, validationIssues: mergeChecklistMeta(item.validationIssues) }
          : item;
      return {
        ...c,
        certificate: c.certificate ? patchCert(c.certificate) : c.certificate,
        certificates: c.certificates ? c.certificates.map(patchCert) : c.certificates,
        updatedAt: new Date().toISOString(),
      };
    });
    const nextWs: EcmWorkspaceState = { ...ws, customers: nextCustomers };
    writeOrgWorkspace(nextWs);
    setWs(nextWs);
    const saved = await syncWorkspaceToCloud(nextWs);
    if (!saved) {
      showSaveToast("Checklist updated.", false);
    }
  };
  const exportBtnRef = useRef<HTMLButtonElement | null>(null);
  const importBtnRef = useRef<HTMLButtonElement | null>(null);
  const directImportFileRef = useRef<HTMLInputElement | null>(null);
  const [cloudReady, setCloudReady] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };
  /**
   * Text for a save confirmation. When the cloud save that just ran failed, the message says so
   * instead of claiming success; the background autosave keeps retrying and reports back.
   */
  const withCloudSaveNote = (msg: string, savedToCloud: boolean): string => {
    if (savedToCloud) return msg;
    markCloudSaveFailed();
    return `${msg} Saved on this device only for now: the cloud save failed and is being retried. Please keep this tab open.`;
  };
  /**
   * After the server has confirmed a deletion: save the workspace copy (which carries the audit
   * entry) and report the result. The customers themselves are already gone at this point.
   */
  const reportConfirmedDelete = async (confirmedWs: EcmWorkspaceState, msg: string) => {
    const savedToCloud = await syncWorkspaceToCloud(confirmedWs);
    const text = savedToCloud
      ? msg
      : `${msg} The activity log entry could not be saved to the cloud just now and is being retried. Please keep this tab open.`;
    if (!savedToCloud) markCloudSaveFailed();
    setToast(text);
    setTimeout(() => setToast(null), savedToCloud ? 3200 : 7000);
  };
  const showSaveToast = (msg: string, savedToCloud: boolean) => {
    const text = withCloudSaveNote(msg, savedToCloud);
    setToast(text);
    setTimeout(() => setToast(null), savedToCloud ? 3200 : 7000);
  };

  const requestGrowthUpgrade = (featureName: string) => {
    setShowImportPicker(false);
    setGrowthUpgradeFeature(featureName);
  };

  const openAddCustomerIfAllowed = (mode: "single" | "csv") => {
    if (!ws) return;
    const planLimits = getEffectivePlanLimits(ws.org.planTier, ws.org);
    if (mode === "csv" && !isTryMode && !planLimits.bulkImport) {
      requestGrowthUpgrade("Bulk CSV & PDF Import");
      return;
    }
    if (trialStatus.isLocked) {
      showToast("Your 14-day free trial has ended. Choose a plan in Settings to add customers.");
      setSettingsTab("billing");
      setActiveView("settings");
      return;
    }
    if (ws.customers.length >= planLimits.maxCerts) {
      showToast(
        `You've reached your ${planLimits.label} plan limit of ${planLimits.maxCerts.toLocaleString()} certificates. Upgrade in Settings to add more.`
      );
      setSettingsTab("billing");
      setActiveView("settings");
      return;
    }
    if (mode === "csv") setShowCsvModal(true);
    else setShowAddModal(true);
  };

  useEffect(() => {
    const getCertSig = (c: EcmCustomer): string | null => {
      if (!c.certificate) return null;
      return `${c.id}::${c.certificate.id || ""}::${c.certificate.uploadedAt || ""}`;
    };

    const loadNotifiedSet = (orgId: string): Set<string> => {
      try {
        const raw = localStorage.getItem(`st_ecm_notified_certs_${orgId}`);
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        return new Set(Array.isArray(arr) ? arr.map(String) : []);
      } catch {
        return new Set();
      }
    };

    const saveNotifiedSet = (orgId: string, set: Set<string>) => {
      try {
        const capped = Array.from(set).slice(-500);
        localStorage.setItem(`st_ecm_notified_certs_${orgId}`, JSON.stringify(capped));
      } catch {
        // Ignore storage quota errors
      }
    };

    const seedKnownCerts = (orgId: string, workspace: EcmWorkspaceState) => {
      const known = loadNotifiedSet(orgId);
      let changed = false;
      for (const c of workspace.customers) {
        const sig = getCertSig(c);
        if (sig && !known.has(sig)) {
          known.add(sig);
          changed = true;
        }
      }
      if (changed) saveNotifiedSet(orgId, known);
      return known;
    };

    let isPolling = false;
    let unmounted = false;

    const runCloudSync = async (isInitial: boolean) => {
      if (isPolling || unmounted) return;
      const org = getActiveOrg();
      if (!org) {
        if (!isInitial && !isTryRouteActive()) {
          const status = await verifyServerSessionAlive();
          if (!unmounted && status === "logged_out") {
            clearWorkspaceCacheOnLogout();
            setWs(null);
            router.replace(getLoginRedirectUrl("session_expired"));
          }
        }
        return;
      }
      if (isLocalDemoOrg(org)) {
        if (isInitial) setCloudReady(true);
        return;
      }
      isPolling = true;
      try {
        const local = loadOrInitWorkspace(org);
        const knownBefore = isInitial ? seedKnownCerts(org.id, local) : loadNotifiedSet(org.id);

        const [sessRes, pullResult] = await Promise.all([
          isInitial
            ? fetch("/api/ecm/session/", {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store",
                signal: AbortSignal.timeout(8000),
              }).catch(() => null)
            : Promise.resolve(null),
          pullWorkspaceFromCloud(org, local, { includeLogs: false }),
        ]);

        if (unmounted) return;
        if (sessRes && sessRes.ok) {
          const sessData = await sessRes.json().catch(() => ({}));
          if (!sessData?.authenticated || sessData?.deleted) {
            clearActiveOrg();
            const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
            router.replace(isAppHost ? "/login/?reason=session_expired" : "/exemptions/login/?reason=session_expired");
            return;
          }
        }
        const { ws: syncedWs, accountDeleted } = pullResult;
        if (accountDeleted) {
          clearActiveOrg();
          const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
          router.replace(isAppHost ? "/login/?reason=session_expired" : "/exemptions/login/?reason=session_expired");
          return;
        }

        const finalWs = syncedWs;
        const demoSeededOnInit = false;

        if (!demoSeededOnInit) {
          const brandNewCustomers: EcmCustomer[] = [];
          for (const c of finalWs.customers) {
            const sig = getCertSig(c);
            if (sig && !knownBefore.has(sig)) {
              knownBefore.add(sig);
              brandNewCustomers.push(c);
            }
          }

          if (brandNewCustomers.length > 0) {
            saveNotifiedSet(org.id, knownBefore);
            setWs(finalWs);
            if (!isInitial) {
              if (soundEnabledRef.current) playNotificationChime();
              const label =
                brandNewCustomers.length === 1
                  ? `New certificate received from ${brandNewCustomers[0].companyName} (${brandNewCustomers[0].stateCode}).`
                  : `${brandNewCustomers.length} new buyer certificates received.`;
              setToast(label);
              setTimeout(() => setToast(null), 4500);
              const first = brandNewCustomers[0];
              emitMascotEvent("alert", 9500, {
                text:
                  brandNewCustomers.length === 1
                    ? `New ${first.stateCode} cert from ${first.companyName} — review now?`
                    : `${brandNewCustomers.length} new certificates uploaded — review now?`,
                action: { type: "open_review", customerName: first.companyName },
                actionLabel: "Review",
              });
            }
          } else if (isInitial) {
            setWs(finalWs);
          }
        }

        if (isInitial) {
          setCloudReady(true);
        }
      } finally {
        isPolling = false;
      }
    };

    const DEMO_FILLED_PDF_BY_ID: Record<string, string> = {
      demo_cust_1: "/forms/demo/demo_cust_1_ca_cdtfa230.pdf",
      demo_cust_2: "/forms/demo/demo_cust_2_co_mtc.pdf",
      demo_cust_3: "/forms/demo/demo_cust_3_tx_01339.pdf",
      demo_cust_4: "/forms/demo/demo_cust_4_ny_st120.pdf",
      demo_cust_5: "/forms/demo/demo_cust_5_fl_mtc.pdf",
      demo_cust_6: "/forms/demo/demo_cust_6_wa_sst.pdf",
      demo_cust_7: "/forms/demo/demo_cust_7_il_mtc.pdf",
      demo_cust_8: "/forms/demo/demo_cust_8_ma_mtc.pdf",
    };

    const getDemoOfficialPdfUrl = (st: string, customerId?: string): string => {
      if (customerId && DEMO_FILLED_PDF_BY_ID[customerId]) {
        return DEMO_FILLED_PDF_BY_ID[customerId];
      }
      switch (st.toUpperCase()) {
        case "CA":
          return "/forms/ca-cdtfa-230.pdf";
        case "TX":
          return "/forms/tx-01-339.pdf";
        case "NY":
          return "/forms/ny-st-120.pdf";
        case "WA":
        case "MI":
        case "MN":
        case "OH":
        case "GA":
        case "UT":
        case "NC":
        case "NJ":
          return "/forms/sst-f0003.pdf";
        default:
          return "/forms/mtc-uniform.pdf";
      }
    };

    const DEMO_NEXUS_STATES = ["CA", "CO", "TX", "NY", "FL", "WA", "IL", "MA"];

    const buildDemoCustomers = (contactEmailOverride?: string): EcmCustomer[] => {
      const demoCompanies = [
        "Northstar Cloud Inc.",
        "Summit Data Corp.",
        "LoneStar DevTools LLC",
        "Hudson FinTech Group",
        "Sunshine Analytics Co.",
        "Cascadia AI Systems",
        "Prairie Ops Software",
        "Beacon Security Labs",
      ];
      const demoStatuses: EcmCustomer["status"][] = [
        "valid",
        "pending_review",
        "expiring_soon",
        "missing",
        "valid",
        "needs_fix",
        "valid",
        "expired",
      ];
      const futureDate = new Date(Date.now() + 240 * 86400000).toISOString().slice(0, 10);
      const soonDate = new Date(Date.now() + 18 * 86400000).toISOString().slice(0, 10);
      const pastDate = new Date(Date.now() - 12 * 86400000).toISOString().slice(0, 10);
      return demoCompanies.map((name, i) => {
        const st = demoStatuses[i];
        const stateCode = DEMO_NEXUS_STATES[i];
        const cid = `demo_cust_${i + 1}`;
        const hasCert = st !== "missing";
        const exp = st === "expiring_soon" ? soonDate : st === "expired" ? pastDate : futureDate;
        const formNum =
          stateCode === "CA"
            ? "CDTFA-230"
            : stateCode === "CO"
              ? "DR 5002"
              : stateCode === "TX"
                ? "TX 01-339"
                : stateCode === "NY"
                  ? "NY ST-120"
                  : stateCode === "WA"
                    ? "SSTGB F0003"
                    : "MTC Uniform";
        return {
          id: cid,
          companyName: name,
          contactName: `Finance Team (${name.split(" ")[0]})`,
          contactEmail:
            contactEmailOverride ||
            `ap@${name.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`,
          stateCode,
          exemptionType: "resale",
          expectedForm: formNum,
          status: st,
          uploadToken: `demo_tok_${i + 1}`,
          createdAt: new Date(Date.now() - (i + 1) * 86400000 * 3).toISOString(),
          updatedAt: new Date().toISOString(),
          ...(hasCert
            ? {
                certificate: {
                  id: `demo_cert_${i + 1}`,
                  customerId: cid,
                  fileName: `${stateCode}_Exemption_${i + 1}.pdf`,
                  mimeType: "application/pdf",
                  fileSizeBytes: 142000,
                  fileDataUrl: getDemoOfficialPdfUrl(stateCode, cid),
                  formNumber: formNum,
                  stateCode,
                  exemptionType: "resale" as const,
                  buyerLegalName: name,
                  hasSignature: true,
                  validationScore: st === "needs_fix" ? 68 : 96,
                  validationIssues: [
                    {
                      code: "__CHECKLIST_META__",
                      severity: "warning" as const,
                      message: JSON.stringify({
                        aiExtracted: {
                          buyerLegalName: name,
                          stateCode,
                          exemptionType: "resale",
                          formNumber: formNum,
                          taxId: `94-38${1000 + i}`,
                          signedDate: "2026-01-15",
                          expirationDate: exp,
                          hasSignature: true,
                          isExemptionDocument: true,
                          isBlankForm: false,
                          confidence: st === "needs_fix" ? 72 : 97,
                          scannedAt: new Date(Date.now() - i * 86400000).toISOString(),
                        },
                        aiScannedAt: new Date(Date.now() - i * 86400000).toISOString(),
                      }),
                    },
                  ],
                  taxId: `94-38${1000 + i}`,
                  signedDate: "2026-01-15",
                  expirationDate: exp,
                  uploadedAt: new Date(Date.now() - i * 86400000).toISOString(),
                  reviewStatus:
                    st === "valid" || st === "expiring_soon" || st === "expired"
                      ? ("approved" as const)
                      : st === "needs_fix"
                      ? ("rejected" as const)
                      : ("pending_review" as const),
                },
              }
            : {}),
        };
      });
    };

    const seedDemoWorkspaceIfEmpty = (demoOrg: EcmUserAccount): EcmWorkspaceState => {
      let demoWs = loadOrInitWorkspace(demoOrg);
      const isTryDemo = demoOrg.id === "demo_try_org";
      if (demoWs.customers.length === 0) {
        demoWs = {
          ...demoWs,
          org: demoOrg,
          nexusStates: DEMO_NEXUS_STATES,
          customers: buildDemoCustomers(),
        };
        writeOrgWorkspace(demoWs);
      } else if (isTryDemo) {
        let needsMigration =
          demoWs.org.email !== demoOrg.email ||
          demoWs.org.replyToEmail !== demoOrg.replyToEmail ||
          demoWs.org.parentEmail !== demoOrg.parentEmail ||
          demoWs.org.memberEmail !== demoOrg.memberEmail;
        const migratedCustomers = demoWs.customers.map((c) => {
          let updated = c;
          if (updated.certificate && !updated.certificate.fileDataUrl) {
            updated = {
              ...updated,
              certificate: {
                ...updated.certificate,
                fileDataUrl: getDemoOfficialPdfUrl(updated.certificate.stateCode || updated.stateCode),
              },
            };
            needsMigration = true;
          }
          if (
            updated.id.startsWith("demo_cust_") &&
            updated.certificate &&
            !(updated.certificate.validationIssues || []).some((x) => x.code === "__CHECKLIST_META__")
          ) {
            const cert = updated.certificate;
            const scannedAt = cert.uploadedAt || new Date().toISOString();
            const metaEntry = {
              code: "__CHECKLIST_META__",
              severity: "warning" as const,
              message: JSON.stringify({
                aiExtracted: {
                  buyerLegalName: cert.buyerLegalName || updated.companyName,
                  stateCode: cert.stateCode || updated.stateCode,
                  exemptionType: cert.exemptionType || updated.exemptionType || "resale",
                  formNumber: cert.formNumber || updated.expectedForm || "MTC Uniform",
                  taxId: cert.taxId || "94-381000",
                  signedDate: cert.signedDate || "2026-01-15",
                  expirationDate: cert.expirationDate || "",
                  hasSignature: true,
                  isExemptionDocument: true,
                  isBlankForm: false,
                  confidence: updated.status === "needs_fix" ? 72 : 97,
                  scannedAt,
                },
                aiScannedAt: scannedAt,
              }),
            };
            updated = {
              ...updated,
              certificate: {
                ...cert,
                validationIssues: [...(cert.validationIssues || []), metaEntry],
              },
            };
            needsMigration = true;
          }
          return updated;
        });
        if (needsMigration) {
          demoWs = { ...demoWs, org: demoOrg, customers: migratedCustomers };
          writeOrgWorkspace(demoWs);
        }
      }
      return demoWs;
    };

    const loadActive = (resetFilters = false) => {
      if (isTryRouteActive()) {
        const demoOrg: EcmUserAccount = {
          id: "demo_try_org",
          companyName: "Acme Cloud SaaS (Demo)",
          fullName: "Demo Admin",
          email: "demo@saastaxcalc.com",
          replyToEmail: "demo@saastaxcalc.com",
          parentEmail: "demo@saastaxcalc.com",
          memberEmail: "demo@saastaxcalc.com",
          memberName: "Demo Admin",
          memberRole: "owner",
          planTier: "firm",
          subscriptionStatus: "active",
          authMode: "local",
          createdAt: new Date().toISOString(),
        };
        const demoWs = seedDemoWorkspaceIfEmpty(demoOrg);
        seedKnownCerts(demoOrg.id, demoWs);
        setWs(demoWs);
        setEntities([demoOrg]);
        setCloudReady(true);
        return;
      }
      const org = getActiveOrg();
      if (!org) {
        // If browser cache/localStorage was cleared while the HttpOnly session cookie is still valid,
        // automatically re-hydrate the workspace from Supabase instead of losing data or forcing login.
        void (async () => {
          try {
            const sessRes = await fetch("/api/ecm/session/", {
              method: "GET",
              credentials: "same-origin",
              cache: "no-store",
            });
            const sessData = sessRes.ok ? await sessRes.json().catch(() => ({})) : null;
            const sessionEmail = typeof sessData?.email === "string" ? sessData.email.trim().toLowerCase() : "";
            if (!sessData?.authenticated || !sessionEmail) {
              const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
              router.replace(isAppHost ? "/login/" : "/exemptions/login/");
              return;
            }
            const loadRes = await fetch("/api/ecm/validate-certificate/", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({ action: "list_user_workspaces", org_email: sessionEmail }),
            });
            const loadData = loadRes.ok ? await loadRes.json().catch(() => null) : null;
            const restored = Array.isArray(loadData?.workspaces) ? (loadData.workspaces[0] as EcmWorkspaceState | undefined) : undefined;
            if (!unmounted && restored?.org?.id) {
              const restoredOrg: EcmUserAccount = {
                ...restored.org,
                email: restored.org.email || sessionEmail,
                parentEmail: restored.org.parentEmail || sessionEmail,
                authMode: "supabase",
              };
              const baseRestoredWs: EcmWorkspaceState = { ...restored, org: restoredOrg };
              const restoredWs = baseRestoredWs;
              saveOrgProfile(restoredOrg);
              setActiveOrg(restoredOrg);
              writeOrgWorkspace(restoredWs);
              seedKnownCerts(restoredOrg.id, restoredWs);
              setWs(restoredWs);
              setEntities([restoredOrg]);
              setCloudReady(true);
              return;
            }
          } catch {
            // Fall through to login redirect
          }
          if (!unmounted) {
            const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
            router.replace(isAppHost ? "/login/" : "/exemptions/login/");
          }
        })();
        return;
      }
      if (isLocalDemoOrg(org)) {
        const demoWs = seedDemoWorkspaceIfEmpty(org);
        seedKnownCerts(org.id, demoWs);
        setWs(demoWs);
        setEntities([org]);
        setCloudReady(true);
        return;
      }
      const local = loadOrInitWorkspace(org);
      seedKnownCerts(org.id, local);
      setWs(local);
      const ownerEmail = org.parentEmail || org.email;
      const list = listEntitiesForUser(ownerEmail);
      setEntities(list.length > 0 ? list : [org]);

      if (resetFilters) {
        setSelectedIds([]);
        setStatusFilter("ALL");
        setStateFilter("ALL");
        setFormFilter("ALL");
        setNexusFilter("ALL");
        setExportStateScope("ALL");
        setSearch("");
      }
      void runCloudSync(true);
    };

    loadActive(false);
    const onOrgSwitch = () => loadActive(true);
    const onFocusOrVisible = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void runCloudSync(false);
    };

    window.addEventListener("ecm-org-updated", onOrgSwitch);
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);

    // Near-realtime 6-second background check while tab is visible (deduplicated per certificate ID)
    const pollTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      void runCloudSync(false);
    }, 6000);

    return () => {
      unmounted = true;
      window.removeEventListener("ecm-org-updated", onOrgSwitch);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
      clearInterval(pollTimer);
    };
  }, [router]);

  useEffect(() => {
    if (!ws || !cloudReady || isLocalDemoOrg(ws.org)) return;
    const timer = setTimeout(() => {
      void syncWorkspaceToCloud(ws);
    }, 450);
    return () => clearTimeout(timer);
  }, [ws, cloudReady]);

  // Instant session liveness guard: detects cleared browser history/cookies/site data
  // on click, tab focus, storage clear, or 1s local tick without spamming the server.
  useEffect(() => {
    if (!cloudReady || isTryRouteActive() || isLocalDemoOrg(ws?.org)) return;
    return startSessionLivenessGuard({
      isDemoOrLocal: () => isTryRouteActive() || isLocalDemoOrg(ws?.org),
      onForceLogout: () => {
        setWs(null);
        router.replace(getLoginRedirectUrl("session_expired"));
      },
    });
  }, [cloudReady, ws?.org?.id, ws?.org?.authMode, router]);

  const refreshFromStorage = async () => {
    const org = getActiveOrg();
    if (!org) return;
    // Guard the button: a second click used to fire a second cloud pull while
    // the first was still in flight, and both responses raced to setWs.
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    setIsRefreshing(true);
    try {
      if (isLocalDemoOrg(org)) {
        setWs(loadOrInitWorkspace(org));
        showToast("Workspace refreshed.");
        return;
      }
      const local = loadOrInitWorkspace(org);
      const { ws: syncedWs, newPortalCount } = await pullWorkspaceFromCloud(org, local, { includeLogs: true });
      lastLoadedOrgIdRef.current = org.id;
      logsLoadedRef.current = true;
      auditLoadedRef.current = true;
      setWs(syncedWs);
      if (newPortalCount > 0) {
        if (soundEnabledRef.current) playNotificationChime();
        showToast(`${newPortalCount} new buyer certificate(s) received.`);
      } else {
        showToast("Account up to date.");
      }
    } catch {
      // Keep whatever is on screen; a failed pull must not wipe the workspace.
      showToast("Couldn't refresh from the server. Showing the data already loaded.");
    } finally {
      refreshingRef.current = false;
      setIsRefreshing(false);
    }
  };

  const handleSwitchEntity = (targetId: string) => {
    const target = entities.find((e) => e.id === targetId);
    if (!target || target.id === ws?.org.id) return;
    setActiveOrg(target);
    loadOrInitWorkspace(target);
    setOrgMenuOpen(false);
    window.dispatchEvent(new Event("ecm-org-updated"));
  };

  const handleLogout = () => {
    void fetch("/api/ecm/session/", { method: "DELETE", credentials: "same-origin" }).catch(() => {});
    if (typeof document !== "undefined") {
      document.cookie = "st_ecm_local_demo=; path=/; max-age=0; SameSite=Lax";
    }
    clearWorkspaceCacheOnLogout();
    broadcastLogoutSignal();
    if (typeof window !== "undefined") {
      const host = window.location.hostname.toLowerCase();
      const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
      const isLocal = host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
      window.location.href = isLocal ? (isAppHost ? "/login/" : "/exemptions/login/") : "https://saastaxcalc.com/";
    } else {
      router.push("/exemptions/login/");
    }
  };

  const metrics = useMemo(() => {
    if (!ws) {
      return {
        total: 0,
        valid: 0,
        expiring30: 0,
        pendingReview: 0,
        actionNeeded: 0,
        expired: 0,
        missing: 0,
        needsFix: 0,
        readiness: 0,
      };
    }
    const total = ws.customers.length;
    let valid = 0;
    let expiring30 = 0;
    let pendingReview = 0;
    let expired = 0;
    let missing = 0;
    let needsFix = 0;

    for (const c of ws.customers) {
      const st = computeLiveCustomerStatus(c);
      if (st === "valid") valid++;
      else if (st === "expiring_soon") expiring30++;
      else if (st === "pending_review") pendingReview++;
      else if (st === "expired") expired++;
      else if (st === "needs_fix") needsFix++;
      else missing++;
    }
    const actionNeeded = expired + needsFix + missing;
    const readiness = total > 0 ? Math.round((valid / total) * 100) : 0;
    return {
      total,
      valid,
      expiring30,
      pendingReview,
      actionNeeded,
      expired,
      missing,
      needsFix,
      readiness,
    };
  }, [ws]);

  const upcomingExpirations = useMemo(() => {
    if (!ws) return [];
    const list: { customer: EcmCustomer; expDate: string; daysLeft: number }[] = [];
    for (const c of ws.customers) {
      const exp = c.certificate?.expirationDate;
      if (!exp) continue;
      const d = daysUntilDate(exp);
      if (d !== null && d <= 90) {
        list.push({ customer: c, expDate: exp, daysLeft: d });
      }
    }
    return list.sort((a, b) => a.daysLeft - b.daysLeft);
  }, [ws]);

  const lastScheduledRefreshRef = useRef(0);
  const pendingAssociatedUserSyncRef = useRef<Promise<unknown> | null>(null);
  const [scheduleTick, setScheduleTick] = useState<number>(() => Date.now());

  // Live 15-second ticker for countdowns and server-authoritative scheduled log polling
  useEffect(() => {
    const id = window.setInterval(() => setScheduleTick(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Poll authoritative server email logs when any scheduled reminder reaches or passes its send time
  useEffect(() => {
    if (!ws || isLocalDemoOrg(ws.org) || isTryRouteActive()) return;
    const nowMs = scheduleTick;
    const hasDueCampaign = (ws.campaigns || []).some((camp) => {
      if (camp.status !== "scheduled" || !camp.scheduledAt) return false;
      const schedMs = Date.parse(camp.scheduledAt);
      return Number.isFinite(schedMs) && schedMs <= nowMs;
    });
    const hasDueLog = (ws.emailLogs || []).some((log) => {
      if (log.deliveryStatus !== "scheduled") return false;
      const targetMs = Date.parse(log.scheduledAt || log.sentAt);
      return Number.isFinite(targetMs) && targetMs <= nowMs;
    });
    if (!hasDueCampaign && !hasDueLog) return;
    if (nowMs - lastScheduledRefreshRef.current < 30_000) return;
    lastScheduledRefreshRef.current = nowMs;
    void fetchWorkspaceEmailLogs(ws.org).then((logs) => {
      if (!logs || logs.length === 0) return;
      setWs((prev) => {
        if (!prev) return prev;
        const cloudIds = new Set(logs.map((l) => l.id));
        const cloudProviderIds = new Set(
          logs.map((l) => l.providerMessageId).filter((pid): pid is string => Boolean(pid))
        );
        const localOnly = (prev.emailLogs || []).filter(
          (l) => !cloudIds.has(l.id) && !(l.providerMessageId && cloudProviderIds.has(l.providerMessageId))
        );
        return { ...prev, emailLogs: [...logs, ...localOnly] };
      });
    });
  }, [ws, scheduleTick]);

  const remindCandidates = useMemo(() => {
    if (!ws) return [];
    const now = scheduleTick;
    const list: {
      customer: EcmCustomer;
      reason: string;
      daysSinceLastReminder: number | null;
      lastSentAt: string | null;
      nextScheduledAt: string | null;
    }[] = [];
    for (const c of ws.customers) {
      const nexusEval = evaluateCustomerNexus(c, ws.nexusStates);
      if (nexusEval.status !== "in_nexus") continue;
      const st = computeLiveCustomerStatus(c);
      if (st === "valid" || st === "pending_review") continue;
      const reason =
        st === "expired"
          ? "Expired certificate"
          : st === "expiring_soon"
            ? "Expiring soon"
            : st === "needs_fix"
              ? "Fix requested"
              : "Missing certificate";

      // Latest actually sent email (exclude future scheduled emails)
      const sentLogsForCust = ws.emailLogs.filter((l) => {
        if (l.customerId !== c.id) return false;
        if (l.deliveryStatus === "failed") return false;
        const ts = Date.parse(l.scheduledAt || l.sentAt);
        if (l.deliveryStatus === "scheduled" && Number.isFinite(ts) && ts > now) return false;
        return true;
      });
      const latestSentLog = sentLogsForCust[0];
      const candidateSentTs = [c.lastRemindedAt, latestSentLog?.scheduledAt || latestSentLog?.sentAt]
        .filter((v): v is string => Boolean(v))
        .filter((v) => {
          const ms = Date.parse(v);
          return Number.isFinite(ms) && ms <= now + 5000;
        })
        .sort((a, b) => Date.parse(b) - Date.parse(a))[0] || null;

      // Nearest upcoming scheduled reminder for this customer
      const upcomingTimes: string[] = [];
      for (const camp of ws.campaigns || []) {
        if (camp.status === "scheduled" && camp.scheduledAt && Date.parse(camp.scheduledAt) > now) {
          if (camp.recipients.some((r) => r.customerId === c.id && r.status !== "failed")) {
            upcomingTimes.push(camp.scheduledAt);
          }
        }
      }
      for (const l of ws.emailLogs) {
        if (l.customerId === c.id && l.deliveryStatus === "scheduled") {
          const t = l.scheduledAt || l.sentAt;
          if (t && Date.parse(t) > now) upcomingTimes.push(t);
        }
      }
      upcomingTimes.sort((a, b) => Date.parse(a) - Date.parse(b));
      const nextScheduledAt = upcomingTimes[0] || null;

      let daysSinceLastReminder: number | null = null;
      if (candidateSentTs) {
        const parsed = Date.parse(candidateSentTs);
        if (Number.isFinite(parsed)) {
          daysSinceLastReminder = Math.max(0, Math.floor((now - parsed) / 86400000));
        }
      }
      list.push({
        customer: c,
        reason,
        daysSinceLastReminder,
        lastSentAt: candidateSentTs,
        nextScheduledAt,
      });
    }
    return list;
  }, [ws, scheduleTick]);

  const allCampaigns = useMemo<EcmCampaign[]>(() => {
    if (!ws) return [];
    const nowMs = scheduleTick;
    const logById = new Map((ws.emailLogs || []).map((l) => [l.id, l]));
    const logByRecipientAndTime = new Map<string, EcmEmailLog>();
    for (const l of ws.emailLogs || []) {
      const key = `${(l.recipientEmail || "").toLowerCase()}|${l.scheduledAt || l.sentAt}`;
      if (!logByRecipientAndTime.has(key)) logByRecipientAndTime.set(key, l);
    }
    const list: EcmCampaign[] = (ws.campaigns || []).map((camp) => {
      if (camp.status === "scheduled" || camp.status === "running") {
        let changed = false;
        const recipients = camp.recipients.map((r) => {
          const matched =
            (r.logId ? logById.get(r.logId) : undefined) ||
            logByRecipientAndTime.get(`${(r.email || "").toLowerCase()}|${camp.scheduledAt || camp.createdAt}`);
          if (
            matched &&
            matched.deliveryStatus !== "scheduled" &&
            matched.deliveryStatus !== "queued" &&
            matched.deliveryStatus !== r.status
          ) {
            changed = true;
            return {
              ...r,
              logId: matched.id,
              status: matched.deliveryStatus,
              sentAt: matched.sentAt || r.sentAt,
              error: matched.deliveryError || r.error,
            };
          }
          return r;
        });
        if (changed) {
          const sentCount = recipients.filter(
            (r) => r.status === "sent" || r.status === "delivered" || r.status === "opened"
          ).length;
          const failedCount = recipients.filter((r) => r.status === "failed").length;
          const stillPending = recipients.some(
            (r) => r.status === "scheduled" || r.status === "queued"
          );
          const nextStatus: EcmCampaign["status"] =
            failedCount === recipients.length && recipients.length > 0
              ? "failed"
              : !stillPending && sentCount > 0
                ? "succeeded"
                : camp.status;
          return {
            ...camp,
            status: nextStatus,
            completedAt: nextStatus === "succeeded" ? camp.completedAt || new Date().toISOString() : camp.completedAt,
            sentCount,
            failedCount,
            recipients,
          };
        }
      }
      return camp;
    });

    if (ws.branding?.autoRemindersEnabled !== false && remindCandidates.length > 0) {
      const hour = Number(ws.branding?.autoReminderHour || "9");
      const minute = Number(ws.branding?.autoReminderMinute || "0");
      const meridiem = ws.branding?.autoReminderMeridiem === "PM" ? "PM" : "AM";
      const tz = ws.branding?.autoReminderTimeZone || "America/New_York";
      const now = new Date(nowMs);
      const targetHour24 = meridiem === "AM" ? (hour === 12 ? 0 : hour) : hour === 12 ? 12 : hour + 12;

      const resolveAutoCadence = (dayOffset: number) => {
        try {
          const ref = new Date(nowMs + dayOffset * 24 * 60 * 60 * 1000);
          const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: tz,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
          }).formatToParts(ref);
          const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || "0");
          const targetWall = Date.UTC(get("year"), get("month") - 1, get("day"), targetHour24, minute, 0, 0);
          let guess = targetWall;
          for (let i = 0; i < 2; i++) {
            const p2 = new Intl.DateTimeFormat("en-US", {
              timeZone: tz,
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
              hourCycle: "h23",
            }).formatToParts(new Date(guess));
            const g2 = (t: string) => Number(p2.find((p) => p.type === t)?.value || "0");
            const actualWall = Date.UTC(g2("year"), g2("month") - 1, g2("day"), g2("hour") === 24 ? 0 : g2("hour"), g2("minute"), g2("second"), 0);
            guess += targetWall - actualWall;
          }
          return guess;
        } catch {
          const fallback = new Date(nowMs + dayOffset * 24 * 60 * 60 * 1000);
          fallback.setHours(targetHour24, minute, 0, 0);
          return fallback.getTime();
        }
      };

      let nextMs = resolveAutoCadence(0);
      if (nextMs <= nowMs) nextMs = resolveAutoCadence(1);
      const nextCadenceDate = new Date(nextMs);

      list.unshift({
        id: "camp_auto_cadence",
        name: `Daily Renewal Reminders (${remindCandidates.length} ${remindCandidates.length === 1 ? "customer" : "customers"})`,
        type: "auto_cadence",
        status: "scheduled",
        source: "auto",
        createdAt: now.toISOString(),
        scheduledAt: nextCadenceDate.toISOString(),
        totalRecipients: remindCandidates.length,
        sentCount: 0,
        failedCount: 0,
        recipients: remindCandidates.map((rc) => ({
          customerId: rc.customer.id,
          customerName: rc.customer.companyName,
          email: rc.customer.contactEmail,
          stateCode: rc.customer.stateCode,
          status: "scheduled",
        })),
      });
    }

    if ((ws.campaigns || []).length === 0 && ws.emailLogs.length > 0) {
      const custMap = new Map(ws.customers.map((c) => [c.id, c]));
      const groups: Record<string, typeof ws.emailLogs> = {};
      for (const log of ws.emailLogs) {
        const key = log.sentAt ? log.sentAt.slice(0, 13) : "unknown";
        if (!groups[key]) groups[key] = [];
        groups[key].push(log);
      }
      for (const [key, groupLogs] of Object.entries(groups)) {
        const sent = groupLogs.filter((l) => l.deliveryStatus === "sent" || l.deliveryStatus === "delivered").length;
        const failed = groupLogs.filter((l) => l.deliveryStatus === "failed").length;
        const first = groupLogs[0];
        const firstName = first.recipientCompany || (first.customerId ? custMap.get(first.customerId)?.companyName : undefined) || first.recipientEmail;
        list.push({
          id: `camp_syn_${key}`,
          name: groupLogs.length === 1 ? `Email to ${firstName}` : `Reminders Sent (${groupLogs.length} customers)`,
          type: "bulk_reminder",
          status: failed === groupLogs.length ? "failed" : "succeeded",
          source: first.source || "manual",
          createdAt: first.sentAt || new Date().toISOString(),
          completedAt: first.sentAt || new Date().toISOString(),
          totalRecipients: groupLogs.length,
          sentCount: sent,
          failedCount: failed,
          recipients: groupLogs.map((l) => {
            const cust = l.customerId ? custMap.get(l.customerId) : undefined;
            return {
              customerId: l.customerId,
              customerName: l.recipientCompany || cust?.companyName || l.recipientEmail,
              email: l.recipientEmail,
              stateCode: cust?.stateCode,
              status: l.deliveryStatus,
              sentAt: l.sentAt,
              error: l.deliveryError,
              logId: l.id,
            };
          }),
        });
      }
    }

    return list;
  }, [ws, remindCandidates, scheduleTick]);

  const resolveCampaignSource = (camp: EcmCampaign): "auto" | "ai_chat" | "manual" => {
    if (camp.source) return camp.source;
    if (camp.type === "auto_cadence") return "auto";
    return "manual";
  };

  const filteredCampaigns = useMemo(() => {
    if (campaignFilter === "ALL") return allCampaigns;
    if (campaignFilter === "auto") return allCampaigns.filter((c) => resolveCampaignSource(c) === "auto");
    if (campaignFilter === "ai_chat") return allCampaigns.filter((c) => resolveCampaignSource(c) === "ai_chat");
    return allCampaigns.filter((c) => c.status === campaignFilter);
  }, [allCampaigns, campaignFilter]);

  const latestNotifications = useMemo(() => {
    if (!ws) return [];
    const items: {
      id: string;
      title: string;
      meta: string;
      tone: "amber" | "red" | "blue" | "slate";
      customer?: EcmCustomer;
    }[] = [];

    for (const c of ws.customers) {
      if (items.length >= 3) break;
      const live = computeLiveCustomerStatus(c);
      if (live === "pending_review") {
        items.push({
          id: `rev_${c.id}`,
          title: `Review upload: ${c.companyName}`,
          meta: `${c.stateCode} · ${c.certificate?.formNumber || c.expectedForm}`,
          tone: "blue",
          customer: c,
        });
      } else if (live === "expired" || live === "needs_fix") {
        items.push({
          id: `act_${c.id}`,
          title: `${live === "expired" ? "Expired" : "Fix needed"}: ${c.companyName}`,
          meta: `${c.stateCode} · Action required`,
          tone: "red",
          customer: c,
        });
      } else if (live === "expiring_soon") {
        items.push({
          id: `exp_${c.id}`,
          title: `Expiring soon: ${c.companyName}`,
          meta: `${c.stateCode} · ${fmtDisplayDate(c.certificate?.expirationDate)}`,
          tone: "amber",
          customer: c,
        });
      }
    }

    for (const ev of ws.auditEvents) {
      if (items.length >= 3) break;
      const meta = formatAuditAction(ev.action);
      items.push({
        id: ev.id,
        title: meta.label,
        meta: `${fmtShortTime(ev.createdAt)} · ${ev.details.slice(0, 48)}${ev.details.length > 48 ? "…" : ""}`,
        tone: meta.tone === "expired" ? "red" : meta.tone === "expiring_soon" ? "amber" : meta.tone === "pending_review" ? "blue" : "slate",
      });
    }
    return items.slice(0, 3);
  }, [ws]);

  const openNotifPopover = () => {
    if (notifCloseTimerRef.current) clearTimeout(notifCloseTimerRef.current);
    setOrgMenuOpen(false);
    setNotifOpen(true);
  };

  const scheduleCloseNotif = () => {
    if (notifCloseTimerRef.current) clearTimeout(notifCloseTimerRef.current);
    notifCloseTimerRef.current = setTimeout(() => setNotifOpen(false), 160);
  };

  const availableStates = useMemo(() => {
    if (!ws) return [];
    const set = new Set<string>();
    for (const c of ws.customers) {
      for (const st of getCustomerAllStates(c)) set.add(st);
    }
    return Array.from(set).sort();
  }, [ws]);

  const availableForms = useMemo(() => {
    if (!ws) return [];
    const set = new Set<string>();
    for (const c of ws.customers) {
      // Every form the customer actually holds, not just the legacy primary,
      // so a second (e.g. MTC multijurisdiction) certificate is findable.
      for (const f of customerFormNumbers(c)) set.add(f);
    }
    return Array.from(set).sort();
  }, [ws]);

  // The one search box belongs to the Exempt Customers table and narrows
  // nothing else. It used to filter every view from a shared input, so a query
  // typed on Customers silently shortened the Certificates list, the audit
  // trail, and the dashboard's own customer list with no visible trace of the
  // query. Scoping it to the one view that owns the input keeps a search from
  // changing numbers on a screen it was never typed on.
  const searchAppliesToView = activeView === "customers";

  const filteredCustomers = useMemo(() => {
    if (!ws) return [];
    return ws.customers.filter((c) => {
      const live = computeLiveCustomerStatus(c);
      const allStates = getCustomerAllStates(c);
      const nexusEval = evaluateCustomerNexus(c, ws.nexusStates);

      if (activeView === "certificates" && !c.certificate) return false;
      if (statusFilter === "ACTION_NEEDED") {
        if (live !== "missing" && live !== "expired" && live !== "needs_fix") return false;
      } else if (statusFilter !== "ALL" && live !== statusFilter) {
        return false;
      }
      if (stateFilter !== "ALL" && !allStates.includes(stateFilter)) return false;
      if (formFilter !== "ALL" && !customerMatchesAnyForm(c, [formFilter])) return false;
      if (nexusFilter === "IN_NEXUS" && nexusEval.status !== "in_nexus") return false;
      if (nexusFilter === "OUT_OF_NEXUS" && nexusEval.status === "in_nexus") return false;
      // It used to filter every view from one shared input, so a query typed
      // here silently narrowed the Certificates list and the audit views with
      // no visible trace of the query.
      if (searchAppliesToView && search.trim()) {
        const q = search.toLowerCase();
        const hay = `${c.customerCode || ""} ${c.companyName} ${c.contactEmail} ${allStates.join(" ")} ${customerFormNumbers(c).join(" ")} ${(c.labels || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [ws, activeView, searchAppliesToView, statusFilter, stateFilter, formFilter, nexusFilter, search]);

  // Scope selection to the rows this view can actually see. selectedIds is
  // shared with the dashboard queue, so a selection made there must never be
  // able to drive a bulk write from here (or vice versa).
  const visibleSelectedIds = useMemo(
    () => filteredCustomers.filter((c) => selectedIds.includes(c.id)).map((c) => c.id),
    [filteredCustomers, selectedIds]
  );
  const hiddenSelectionCount = selectedIds.length - visibleSelectedIds.length;

  // Keep the page number inside the valid range as filters change, otherwise a
  // filter that shortens the list leaves the table on a page that no longer
  // exists and the pager snaps back to the old page when the filter is cleared.
  const customersTotalPages = Math.max(1, Math.ceil(filteredCustomers.length / TABLE_PAGE_SIZE));
  useEffect(() => {
    setCustomerTablePage((p) => Math.min(p, customersTotalPages));
  }, [customersTotalPages]);

  const toggleCustomerSort = (key: CustomerSortKey) => {
    if (customerSortKey === key) {
      setCustomerSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setCustomerSortKey(key);
      // Dates read best newest-first, names read best A→Z.
      setCustomerSortDir(key === "created" || key === "expiration" ? "desc" : "asc");
    }
    setCustomerTablePage(1);
  };

  const allFilteredSelected =
    filteredCustomers.length > 0 && filteredCustomers.every((c) => selectedIds.includes(c.id));

  const toggleSelectAll = (ids: string[]) => {
    const targetSet = new Set(ids);
    const allTargeted = ids.length > 0 && ids.every((id) => selectedIds.includes(id));
    if (allTargeted) {
      setSelectedIds((prev) => prev.filter((id) => !targetSet.has(id)));
    } else {
      setSelectedIds(Array.from(new Set([...selectedIds, ...ids])));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkDelete = async () => {
    if (!ws || selectedIds.length === 0) return;
    const idsToDelete = [...selectedIds];
    const count = idsToDelete.length;
    if (!window.confirm(`Delete ${count} selected customer record(s)? This cannot be undone.`)) return;
    const prevWs = ws;
    const nextWs = deleteExemptCustomers(ws, idsToDelete, { deferCloudSave: true });
    setWsWithoutFullSync(nextWs);
    setSelectedIds([]);
    const fastRes = await fastDeleteCustomersInCloud(idsToDelete, prevWs);
    if (!fastRes.ok) {
      writeOrgWorkspace(prevWs);
      setWsWithoutFullSync(prevWs);
      showToast(fastRes.error || "Could not delete selected customer(s) in the cloud. Reverted.");
      return;
    }
    await reportConfirmedDelete(nextWs, `Deleted ${count} customer record(s).`);
  };

  const handleOpenPortalAndCopy = async (customer: EcmCustomer) => {
    const url = buildBuyerUploadLink(customer.uploadToken, customer, ws?.org, ws?.branding);
    try {
      await navigator.clipboard.writeText(url);
      showToast(`Copied portal link & opened for ${customer.companyName}.`);
    } catch {
      showToast(`Opened buyer portal for ${customer.companyName}.`);
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const deliverLogsLive = async (
    currentWs: EcmWorkspaceState,
    logsToDeliver: EcmEmailLog[],
    successFallback: string,
    senderFormatOverride?: "via_platform" | "direct",
    scheduledAtIso?: string,
    campaignId?: string
  ) => {
    let latest = currentWs;
    let liveSent = 0;
    let failedCount = 0;
    let lastError = "";
    const savedLocalFormat =
      typeof window !== "undefined"
        ? (window.localStorage.getItem("st_ecm_sender_format_pref") as "via_platform" | "direct")
        : null;
    const format =
      senderFormatOverride || savedLocalFormat || latest.branding?.senderDisplayFormat || "via_platform";

    if (senderFormatOverride && latest.branding?.senderDisplayFormat !== senderFormatOverride) {
      latest = {
        ...latest,
        branding: { ...latest.branding, senderDisplayFormat: senderFormatOverride },
      };
      writeOrgWorkspace(latest);
    }

    let scheduledCount = 0;
    const recipientResults: Record<string, { status: EcmDeliveryStatus; logId?: string; error?: string }> = {};
    for (const log of logsToDeliver) {
      const result = await dispatchLiveResendEmail(latest.org, log, format, scheduledAtIso);
      latest = applyEmailDeliveryResult(latest, log.id, result);
      recipientResults[log.id] = { status: result.status, logId: result.logId, error: result.error };
      if (result.status === "sent") liveSent++;
      else if (result.status === "scheduled") scheduledCount++;
      else if (result.status === "failed") {
        failedCount++;
        if (result.error) lastError = result.error;
      }
    }

    if (campaignId && latest.campaigns) {
      const isSched = Boolean(scheduledAtIso);
      const campStatus: EcmCampaign["status"] =
        failedCount === logsToDeliver.length && logsToDeliver.length > 0
          ? "failed"
          : isSched
            ? "scheduled"
            : "succeeded";
      const nowComplete = new Date().toISOString();
      latest = {
        ...latest,
        campaigns: latest.campaigns.map((c) => {
          if (c.id !== campaignId) return c;
          return {
            ...c,
            status: campStatus,
            completedAt: isSched ? undefined : nowComplete,
            sentCount: isSched ? 0 : liveSent,
            failedCount,
            recipients: c.recipients.map((r) => {
              const res = r.logId ? recipientResults[r.logId] : undefined;
              return {
                ...r,
                logId: res?.logId || r.logId,
                status: res?.status || r.status,
                error: res?.error || r.error,
                sentAt: isSched ? undefined : nowComplete,
              };
            }),
          };
        }),
      };
      writeOrgWorkspace(latest);
    }

    setWs(latest);
    const cloudSynced = await syncWorkspaceToCloud(latest);
    const syncSuffix = cloudSynced ? "" : " (Cloud sync failed — changes saved locally only.)";
    if (scheduledCount > 0) {
      showToast(
        (scheduledCount === 1
          ? "Reminder scheduled successfully."
          : `${scheduledCount} reminders scheduled.${failedCount > 0 ? ` (${failedCount} failed)` : ""}`) +
          syncSuffix
      );
    } else if (liveSent > 0) {
      showToast(
        (liveSent === 1
          ? "Email sent successfully."
          : `${liveSent} emails sent.${failedCount > 0 ? ` (${failedCount} failed)` : ""}`) +
          syncSuffix
      );
    } else if (failedCount > 0) {
      showToast((lastError ? `Email failed: ${lastError}` : "Email delivery failed.") + syncSuffix);
    } else {
      showToast(successFallback + syncSuffix);
    }
  };

  const handleUpdateAssociatedUsers = async (
    customerId: string,
    associatedUsers: EcmCustomerContact[],
    ccEmails: string[]
  ) => {
    if (!ws) return;
    const target = ws.customers.find((c) => c.id === customerId);
    if (!target) return;
    const nowIso = new Date().toISOString();
    const nextCustomers = ws.customers.map((c) =>
      c.id === customerId
        ? { ...c, associatedUsers, ccEmails, updatedAt: nowIso }
        : c
    );
    const nextWs: EcmWorkspaceState = {
      ...ws,
      customers: nextCustomers,
      auditEvents: [
        {
          id: `aud_${Date.now()}`,
          actor: ws.org.fullName || ws.org.email,
          action: "CUSTOMER_UPDATED",
          details: `Updated associated users for ${target.companyName} (${associatedUsers.length + 1} total contacts).`,
          createdAt: nowIso,
        },
        ...ws.auditEvents,
      ],
    };
    writeOrgWorkspace(nextWs);
    setWs(nextWs);
    const syncPromise = syncWorkspaceToCloud(nextWs);
    pendingAssociatedUserSyncRef.current = syncPromise;
    showToast(`Updated associated users for ${target.companyName}.`);
    try {
      await syncPromise;
    } finally {
      if (pendingAssociatedUserSyncRef.current === syncPromise) {
        pendingAssociatedUserSyncRef.current = null;
      }
    }
  };

  const handleSendRequest = async (
    customer: EcmCustomer,
    recipientsOverride?: {
      to: string;
      cc?: string[];
      deliveryMode?: "separate" | "cc_thread";
      senderFormat?: "via_platform" | "direct";
      customNote?: string;
    }
  ) => {
    if (trialStatus.isLocked) {
      showToast("Your 14-day free trial has ended. Upgrade your plan to send certificate requests.");
      return;
    }
    if (!ws) return;
    if (pendingAssociatedUserSyncRef.current) {
      await pendingAssociatedUserSyncRef.current.catch(() => {});
    }
    const targetCustomer = ws.customers.find((c) => c.id === customer.id) || customer;
    if (!recipientsOverride && targetCustomer.ccEmails && targetCustomer.ccEmails.length > 0) {
      setSendEmailCustomer(targetCustomer);
      return;
    }
    const live = computeLiveCustomerStatus(targetCustomer);
    const emailType =
      live === "expiring_soon" || live === "expired"
        ? "reminder_30d"
        : live === "needs_fix"
          ? "fix_requested"
          : "initial_request";

    if (
      recipientsOverride?.deliveryMode === "separate" &&
      recipientsOverride.cc &&
      recipientsOverride.cc.length > 0
    ) {
      const allRecipients = [recipientsOverride.to, ...recipientsOverride.cc];
      let currentWs = ws;
      const logs: EcmEmailLog[] = [];
      for (const addr of allRecipients) {
        const res = sendAutomatedEmail(currentWs, targetCustomer, emailType, undefined, {
          to: addr,
          cc: [],
          customNote: recipientsOverride.customNote,
        });
        currentWs = res.updatedWs;
        logs.push(res.log);
      }
      setWs(currentWs);
      await deliverLogsLive(currentWs, logs, `${logs.length} emails queued.`, recipientsOverride.senderFormat);
      return;
    }

    const { updatedWs, log } = sendAutomatedEmail(ws, targetCustomer, emailType, undefined, recipientsOverride);
    setWs(updatedWs);
    await deliverLogsLive(updatedWs, [log], "Email sent successfully.", recipientsOverride?.senderFormat);
  };

  const handleConfirmRemindCampaign = async (
    customerIds: string[],
    scheduledAtIso?: string,
    source: "auto" | "ai_chat" | "manual" = "manual",
    options?: EcmReminderCampaignOptions
  ) => {
    if (!ws || customerIds.length === 0) return;
    let currentWs = ws;
    const queuedLogs: EcmEmailLog[] = [];
    const eligibleCustomerIds: string[] = [];
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const COOLDOWN_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
    const enforceCooldown = Boolean(options?.skipRecentlyEmailed);
    let skippedCooldownCount = 0;

    for (const id of customerIds) {
      const cust = currentWs.customers.find((c) => c.id === id);
      if (!cust) continue;
      if (enforceCooldown && cust.lastRemindedAt) {
        const lastMs = Date.parse(cust.lastRemindedAt);
        if (Number.isFinite(lastMs) && nowMs - lastMs < COOLDOWN_WINDOW_MS) {
          skippedCooldownCount++;
          continue;
        }
      }
      eligibleCustomerIds.push(id);
      const live = computeLiveCustomerStatus(cust);
      const emailType =
        live === "expired" || live === "expiring_soon"
          ? "reminder_30d"
          : live === "needs_fix"
            ? "fix_requested"
            : "initial_request";
      const res = sendAutomatedEmail(currentWs, cust, emailType);
      const patchedLog: EcmEmailLog = scheduledAtIso
        ? { ...res.log, scheduledAt: scheduledAtIso, sentAt: scheduledAtIso, deliveryStatus: "scheduled", source }
        : { ...res.log, source };
      currentWs = {
        ...res.updatedWs,
        emailLogs: res.updatedWs.emailLogs.map((l) => (l.id === res.log.id ? patchedLog : l)),
        customers: scheduledAtIso
          ? res.updatedWs.customers
          : res.updatedWs.customers.map((c) => (c.id === id ? { ...c, lastRemindedAt: nowIso } : c)),
      };
      queuedLogs.push(patchedLog);
    }

    if (queuedLogs.length === 0) {
      if (skippedCooldownCount > 0) {
        showToast(
          `0 reminders sent — ${skippedCooldownCount} selected buyer${skippedCooldownCount === 1 ? " was" : "s were"} already reminded within the last 7 days.`
        );
      }
      return;
    }

    const campaignId = `camp_${nowMs}`;
    const isScheduled = Boolean(scheduledAtIso);
    const newCampaign: EcmCampaign = {
      id: campaignId,
      name: isScheduled
        ? `Scheduled Renewal Reminders (${queuedLogs.length})`
        : `Renewal Reminders (${queuedLogs.length})`,
      type: isScheduled ? "scheduled_campaign" : "bulk_reminder",
      status: isScheduled ? "scheduled" : "running",
      source,
      createdAt: nowIso,
      scheduledAt: scheduledAtIso,
      totalRecipients: queuedLogs.length,
      sentCount: 0,
      failedCount: 0,
      ...(options?.repeatMode ? { repeatMode: options.repeatMode } : {}),
      ...(options?.addFollowUp && options?.followUpDays ? { followUpDays: options.followUpDays } : {}),
      ...(options?.autoStopOnUpload !== undefined ? { autoStopOnUpload: options.autoStopOnUpload } : {}),
      ...(options?.skipRecentlyEmailed !== undefined ? { skipRecentlyEmailed: options.skipRecentlyEmailed } : {}),
      ...(skippedCooldownCount > 0 ? { skippedCooldownCount } : {}),
      recipients: queuedLogs.map((log) => {
        const cust = currentWs.customers.find((c) => c.id === log.customerId);
        return {
          customerId: log.customerId,
          customerName: log.recipientCompany || cust?.companyName || log.recipientEmail,
          email: log.recipientEmail,
          stateCode: cust?.stateCode,
          status: isScheduled ? "scheduled" : "queued",
          logId: log.id,
        };
      }),
    };

    // Persist real backend follow-up or weekly/monthly repeat rule in branding.followUpRules
    const anchorMs = scheduledAtIso && Number.isFinite(Date.parse(scheduledAtIso)) ? Date.parse(scheduledAtIso) : nowMs;
    const newFollowUpRules: EcmFollowUpRule[] = [];
    if (options?.repeatMode === "weekly" || options?.repeatMode === "monthly") {
      const delayDays = options.repeatMode === "monthly" ? 30 : 7;
      newFollowUpRules.push({
        id: `fup_${nowMs}_rep`,
        campaignId,
        customerIds: eligibleCustomerIds,
        mode: options.repeatMode,
        delayDays,
        nextRunAt: new Date(anchorMs + delayDays * 86400000).toISOString(),
        remainingRuns: 4,
        autoStopOnUpload: options.autoStopOnUpload !== false,
        skipRecentlyEmailed: options.skipRecentlyEmailed !== false,
        timeZone: options.timeZone,
        createdAt: nowIso,
      });
    } else if (options?.addFollowUp) {
      const delayDays = Math.max(1, Number(options.followUpDays) || 7);
      newFollowUpRules.push({
        id: `fup_${nowMs}_once`,
        campaignId,
        customerIds: eligibleCustomerIds,
        mode: "follow_up",
        delayDays,
        nextRunAt: new Date(anchorMs + delayDays * 86400000).toISOString(),
        remainingRuns: 1,
        autoStopOnUpload: options.autoStopOnUpload !== false,
        skipRecentlyEmailed: options.skipRecentlyEmailed !== false,
        timeZone: options.timeZone,
        createdAt: nowIso,
      });
    }

    const existingRules = Array.isArray(currentWs.branding?.followUpRules)
      ? currentWs.branding.followUpRules
      : [];
    const mergedFollowUpRules = [...newFollowUpRules, ...existingRules].slice(0, 50);

    currentWs = {
      ...currentWs,
      branding: {
        ...(currentWs.branding || {}),
        ...(newFollowUpRules.length > 0 ? { followUpRules: mergedFollowUpRules } : {}),
      },
      campaigns: [newCampaign, ...(currentWs.campaigns || [])],
      ...(newFollowUpRules.length > 0
        ? {
            auditEvents: [
              {
                id: `aud_${nowMs}_fup`,
                actor: currentWs.org.fullName || currentWs.org.email,
                action: "REMINDER_FOLLOWUP_SCHEDULED",
                details:
                  options?.repeatMode === "weekly" || options?.repeatMode === "monthly"
                    ? `Scheduled ${options.repeatMode} repeat reminders for ${eligibleCustomerIds.length} recipient${eligibleCustomerIds.length === 1 ? "" : "s"} (${options.autoStopOnUpload !== false ? "auto-stops on upload" : "manual stop"}).`
                    : `Scheduled ${newFollowUpRules[0].delayDays}-day automatic follow-up for ${eligibleCustomerIds.length} recipient${eligibleCustomerIds.length === 1 ? "" : "s"} (${options?.autoStopOnUpload !== false ? "auto-stops on upload" : "manual stop"}).`,
                createdAt: nowIso,
              },
              ...currentWs.auditEvents,
            ],
          }
        : {}),
    };

    writeOrgWorkspace(currentWs);
    setWs(currentWs);
    if (queuedLogs.length > 0) {
      const formattedWhen = scheduledAtIso
        ? new Date(scheduledAtIso).toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "2-digit",
          })
        : "";
      await deliverLogsLive(
        currentWs,
        queuedLogs,
        scheduledAtIso
          ? `Scheduled ${queuedLogs.length} reminder${queuedLogs.length === 1 ? "" : "s"} for ${formattedWhen}.`
          : queuedLogs.length === 1
            ? "Reminder email sent."
            : `${queuedLogs.length} reminder emails sent.`,
        undefined,
        scheduledAtIso,
        campaignId
      );
    }
  };

  const cancelCustomerScheduledReminders = async (customerIds: string[], reason: string) => {
    if (!ws || isTryMode) return;
    const uniqueIds = Array.from(new Set(customerIds.filter(Boolean)));
    if (uniqueIds.length === 0) return;

    const canceledLogIdsAll = new Set<string>();
    const canceledCustomerIds = new Set<string>();

    for (const cid of uniqueIds) {
      try {
        const res = await fetch("/api/ecm/reminders/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "cancel_customer_scheduled_reminders",
            org_id: ws.org.id,
            customer_id: cid,
            reason,
          }),
        });
        if (!res.ok) continue;
        const data = await res.json().catch(() => ({}));
        if (Array.isArray(data.canceled_log_ids)) {
          for (const lid of data.canceled_log_ids) canceledLogIdsAll.add(String(lid));
        }
        if ((data.canceled_email_count || 0) > 0 || (data.canceled_rule_count || 0) > 0) {
          canceledCustomerIds.add(cid);
        }
      } catch {
        // Non-fatal: certificate action already succeeded
      }
    }

    if (canceledLogIdsAll.size === 0 && canceledCustomerIds.size === 0) return;

    setWs((prev) => {
      if (!prev) return prev;
      const nextLogs = prev.emailLogs.map((l) =>
        canceledLogIdsAll.has(l.id) || (Boolean(l.customerId) && canceledCustomerIds.has(l.customerId!) && l.deliveryStatus === "scheduled")
          ? { ...l, deliveryStatus: "canceled" as const, deliveryError: reason }
          : l
      );
      const nextCampaigns = (prev.campaigns || []).map((camp) => {
        const hasMatch = camp.recipients.some(
          (r) =>
            (r.logId && canceledLogIdsAll.has(r.logId)) ||
            (Boolean(r.customerId) && canceledCustomerIds.has(r.customerId!) && r.status === "scheduled")
        );
        if (!hasMatch) return camp;
        const nextRecipients = camp.recipients.map((r) =>
          (r.logId && canceledLogIdsAll.has(r.logId)) ||
          (Boolean(r.customerId) && canceledCustomerIds.has(r.customerId!) && r.status === "scheduled")
            ? { ...r, status: "canceled" as const, error: reason }
            : r
        );
        const stillScheduled = nextRecipients.some((r) => r.status === "scheduled" || r.status === "queued");
        return {
          ...camp,
          status: !stillScheduled && camp.status === "scheduled" ? ("canceled" as const) : camp.status,
          recipients: nextRecipients,
        };
      });
      const nextRules = (prev.branding?.followUpRules || [])
        .map((rule) => {
          if (rule.autoStopOnUpload === false) return rule;
          const remainingIds = (rule.customerIds || []).filter((id) => !canceledCustomerIds.has(id));
          if (remainingIds.length === 0) return null;
          return remainingIds.length === rule.customerIds.length ? rule : { ...rule, customerIds: remainingIds };
        })
        .filter((rule): rule is NonNullable<typeof rule> => rule !== null);
      return {
        ...prev,
        emailLogs: nextLogs,
        campaigns: nextCampaigns,
        branding: { ...prev.branding, followUpRules: nextRules },
      };
    });
  };

  const handleCancelScheduledEmail = async (log: EcmEmailLog) => {
    if (!ws) return;
    if (isTryMode) {
      setWs((prev) =>
        prev
          ? {
              ...prev,
              emailLogs: prev.emailLogs.map((l) =>
                l.id === log.id ? { ...l, deliveryStatus: "canceled", deliveryError: "Canceled by user" } : l
              ),
            }
          : prev
      );
      setPreviewEmail((prev) => (prev && prev.id === log.id ? { ...prev, deliveryStatus: "canceled" } : prev));
      showToast("Scheduled email canceled.");
      return;
    }
    const res = await fetch("/api/ecm/reminders/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel_email", org_id: ws.org.id, log_id: log.id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Could not cancel scheduled email.");
    }
    setWs((prev) => {
      if (!prev) return prev;
      const nextLogs = prev.emailLogs.map((l) =>
        l.id === log.id ? { ...l, deliveryStatus: "canceled" as const, deliveryError: "Canceled by user" } : l
      );
      const nextCampaigns = (prev.campaigns || []).map((camp) => {
        if (!camp.recipients.some((r) => r.logId === log.id)) return camp;
        const nextRecipients = camp.recipients.map((r) =>
          r.logId === log.id ? { ...r, status: "canceled" as const, error: "Canceled by user" } : r
        );
        const stillScheduled = nextRecipients.some((r) => r.status === "scheduled" || r.status === "queued");
        return {
          ...camp,
          status: !stillScheduled && camp.status === "scheduled" ? ("canceled" as const) : camp.status,
          recipients: nextRecipients,
        };
      });
      return { ...prev, emailLogs: nextLogs, campaigns: nextCampaigns };
    });
    setPreviewEmail((prev) =>
      prev && prev.id === log.id ? { ...prev, deliveryStatus: "canceled", deliveryError: "Canceled by user" } : prev
    );
    showToast("Scheduled email canceled.");
  };

  const handleRescheduleScheduledEmail = async (log: EcmEmailLog, newIso: string) => {
    if (!ws) return;
    if (isTryMode) {
      setWs((prev) =>
        prev
          ? { ...prev, emailLogs: prev.emailLogs.map((l) => (l.id === log.id ? { ...l, scheduledAt: newIso } : l)) }
          : prev
      );
      setPreviewEmail((prev) => (prev && prev.id === log.id ? { ...prev, scheduledAt: newIso } : prev));
      showToast("Scheduled email updated.");
      return;
    }
    const res = await fetch("/api/ecm/reminders/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reschedule_email", org_id: ws.org.id, log_id: log.id, scheduled_at: newIso }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Could not reschedule email.");
    }
    const finalIso = data.scheduled_at || newIso;
    setWs((prev) => {
      if (!prev) return prev;
      const nextLogs = prev.emailLogs.map((l) => (l.id === log.id ? { ...l, scheduledAt: finalIso } : l));
      const nextCampaigns = (prev.campaigns || []).map((camp) => {
        if (!camp.recipients.some((r) => r.logId === log.id)) return camp;
        return camp.recipients.length === 1 ? { ...camp, scheduledAt: finalIso } : camp;
      });
      return { ...prev, emailLogs: nextLogs, campaigns: nextCampaigns };
    });
    setPreviewEmail((prev) => (prev && prev.id === log.id ? { ...prev, scheduledAt: finalIso } : prev));
    showToast("Scheduled email updated.");
  };

  const handleCancelCampaign = async (campaign: EcmCampaign) => {
    if (!ws) return;
    if (isTryMode) {
      setWs((prev) =>
        prev
          ? {
              ...prev,
              campaigns: (prev.campaigns || []).map((c) =>
                c.id === campaign.id
                  ? {
                      ...c,
                      status: "canceled",
                      recipients: c.recipients.map((r) =>
                        r.status === "scheduled" ? { ...r, status: "canceled" } : r
                      ),
                    }
                  : c
              ),
            }
          : prev
      );
      setSelectedCampaign((prev) => (prev && prev.id === campaign.id ? { ...prev, status: "canceled" } : prev));
      showToast("Scheduled batch canceled.");
      return;
    }
    const res = await fetch("/api/ecm/reminders/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel_campaign", org_id: ws.org.id, campaign_id: campaign.id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Could not cancel scheduled batch.");
    }
    const campLogIds = new Set(campaign.recipients.map((r) => r.logId).filter(Boolean) as string[]);
    setWs((prev) => {
      if (!prev) return prev;
      const nextLogs = prev.emailLogs.map((l) =>
        campLogIds.has(l.id) && l.deliveryStatus === "scheduled"
          ? { ...l, deliveryStatus: "canceled" as const, deliveryError: "Canceled by user" }
          : l
      );
      const nextCampaigns = (prev.campaigns || []).map((c) =>
        c.id === campaign.id
          ? {
              ...c,
              status: "canceled" as const,
              recipients: c.recipients.map((r) =>
                r.status === "scheduled" || r.status === "queued"
                  ? { ...r, status: "canceled" as const, error: "Canceled by user" }
                  : r
              ),
            }
          : c
      );
      return { ...prev, emailLogs: nextLogs, campaigns: nextCampaigns };
    });
    setSelectedCampaign((prev) =>
      prev && prev.id === campaign.id
        ? {
            ...prev,
            status: "canceled",
            recipients: prev.recipients.map((r) =>
              r.status === "scheduled" || r.status === "queued" ? { ...r, status: "canceled" } : r
            ),
          }
        : prev
    );
    showToast("Scheduled batch canceled.");
  };

  const handleRescheduleCampaign = async (campaign: EcmCampaign, newIso: string) => {
    if (!ws) return;
    if (isTryMode) {
      setWs((prev) =>
        prev
          ? {
              ...prev,
              campaigns: (prev.campaigns || []).map((c) =>
                c.id === campaign.id ? { ...c, scheduledAt: newIso } : c
              ),
            }
          : prev
      );
      setSelectedCampaign((prev) => (prev && prev.id === campaign.id ? { ...prev, scheduledAt: newIso } : prev));
      showToast("Scheduled batch rescheduled.");
      return;
    }
    const res = await fetch("/api/ecm/reminders/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "reschedule_campaign",
        org_id: ws.org.id,
        campaign_id: campaign.id,
        scheduled_at: newIso,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Could not reschedule batch.");
    }
    const finalIso = data.scheduled_at || newIso;
    const campLogIds = new Set(campaign.recipients.map((r) => r.logId).filter(Boolean) as string[]);
    setWs((prev) => {
      if (!prev) return prev;
      const nextLogs = prev.emailLogs.map((l) =>
        campLogIds.has(l.id) && l.deliveryStatus === "scheduled" ? { ...l, scheduledAt: finalIso } : l
      );
      const nextCampaigns = (prev.campaigns || []).map((c) =>
        c.id === campaign.id ? { ...c, scheduledAt: finalIso } : c
      );
      return { ...prev, emailLogs: nextLogs, campaigns: nextCampaigns };
    });
    setSelectedCampaign((prev) => (prev && prev.id === campaign.id ? { ...prev, scheduledAt: finalIso } : prev));
    showToast("Scheduled batch rescheduled.");
  };

  const handleDownloadAuditZip = async (scopeOverride?: string) => {
    if (!ws) return;
    if (exportingZipScope) return;
    const { actorLabel: activeActorLabel, perms: activePerms } = getActiveTeamMember(ws);
    if (!activePerms.canExportAudit) {
      showToast(`Your role (${activePerms.label}) cannot export audit packets.`);
      return;
    }
    const scope = (scopeOverride || exportStateScope || "ALL").toUpperCase();
    setExportingZipScope(scope);
    showToast(`Preparing ${scope === "ALL" ? "full" : scope} audit packet…`);
    try {
      let auditEventsForZip = ws.auditEvents || [];
      let emailLogsForZip = ws.emailLogs || [];

      // Ensure cloud audit trail & email logs are hydrated when exporting directly from /compliance
      if (!isLocalDemoOrg(ws.org) && !isTryMode && ws.org.email) {
        const [fetchedAudit, fetchedLogs] = await Promise.all([
          !auditLoadedRef.current ? fetchWorkspaceAuditEvents(ws.org).catch(() => null) : Promise.resolve(null),
          !logsLoadedRef.current ? fetchWorkspaceEmailLogs(ws.org).catch(() => null) : Promise.resolve(null),
        ]);
        if (fetchedAudit) {
          auditLoadedRef.current = true;
          auditEventsForZip = mergeAuditEvents(fetchedAudit, auditEventsForZip);
        }
        if (fetchedLogs) {
          logsLoadedRef.current = true;
          const cloudIds = new Set(fetchedLogs.map((l) => l.id));
          const cloudProviderIds = new Set(
            fetchedLogs.map((l) => l.providerMessageId).filter((pid): pid is string => Boolean(pid))
          );
          const localOnly = emailLogsForZip.filter(
            (l) => !cloudIds.has(l.id) && !(l.providerMessageId && cloudProviderIds.has(l.providerMessageId))
          );
          emailLogsForZip = [...fetchedLogs, ...localOnly];
        }
        if (fetchedAudit || fetchedLogs) {
          setWs((prev) =>
            prev
              ? {
                  ...prev,
                  auditEvents: auditEventsForZip,
                  emailLogs: emailLogsForZip,
                }
              : prev
          );
        }
      }

      const resolveStorageUrl =
        !isLocalDemoOrg(ws.org) && !isTryMode
          ? async (storagePath: string) => {
              try {
                const res = await fetch("/api/ecm/validate-certificate/", {
                  method: "POST",
                  credentials: "same-origin",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "get_certificate_file_url",
                    org_id: ws.org.id,
                    storage_path: storagePath,
                  }),
                });
                const data = await res.json().catch(() => null);
                return res.ok && data?.ok && typeof data.url === "string" ? data.url : null;
              } catch {
                return null;
              }
            }
          : undefined;
      const { blob, filename, fileCount, certCount, failedFiles } = await generateAuditZip(
        ws.org,
        ws.customers,
        scope,
        auditEventsForZip,
        emailLogsForZip,
        resolveStorageUrl
      );
      triggerBrowserDownload(blob, filename);

      // Log EXPORT_AUDIT_ZIP event to workspace timeline
      const exportAuditEvent = {
        id: `aud_zip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        actor: activeActorLabel || ws.org.fullName || ws.org.email || "Admin",
        action: "EXPORT_AUDIT_ZIP",
        details: `Exported ${scope === "ALL" ? "All States" : scope} audit ZIP (${certCount} certificate file${certCount === 1 ? "" : "s"}, ${fileCount} total archive item${fileCount === 1 ? "" : "s"}).`,
        createdAt: new Date().toISOString(),
      };
      setWs((prev) => {
        if (!prev) return prev;
        const updated = {
          ...prev,
          auditEvents: [exportAuditEvent, ...(prev.auditEvents || [])],
        };
        writeOrgWorkspace(updated);
        return updated;
      });
      if (!isLocalDemoOrg(ws.org) && !isTryMode) {
        void fetch("/api/ecm/validate-certificate/", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "log_audit_export",
            org_id: ws.org.id,
            export_scope: scope,
            cert_count: certCount,
            file_count: fileCount,
          }),
        }).catch(() => {});
      }

      if (failedFiles.length > 0) {
        showToast(
          `Exported ${filename} (${certCount} cert file${certCount === 1 ? "" : "s"}), but ${failedFiles.length} could not be downloaded — see 00_README_Summary.txt.`
        );
      } else if (certCount === 0) {
        showToast(
          `Exported ${filename} (summary workbook & CSVs only — 0 certificate files on file for ${scope === "ALL" ? "selected scope" : scope}).`
        );
      } else {
        showToast(`Exported ${filename} (${certCount} certificate file${certCount === 1 ? "" : "s"} + workbook & CSVs).`);
      }
    } finally {
      setExportingZipScope(null);
    }
  };

  if (!ws) {
    return (
      <div className="ecm2-shell" style={{ alignItems: "center", justifyContent: "center", padding: "40px" }}>
        <div style={{ fontSize: "14px", color: "#334155", fontWeight: 600 }}>Loading workspace…</div>
      </div>
    );
  }

  const { member: activeMember, perms, isPreviewingRole } = getActiveTeamMember(ws);
  const activePlanLimits = getEffectivePlanLimits(ws.org.planTier, ws.org);
  const canBulkImport = isTryMode || Boolean(activePlanLimits.bulkImport);
  const isRealOwner = isRealWorkspaceOwner(ws);
  const orgDisplayName = ws.org.companyName?.trim() || ws.org.fullName?.trim() || "Organization";
  const orgInitial = orgDisplayName.charAt(0).toUpperCase() || "M";
  const monthsCount = timeRange === "3m" ? 3 : timeRange === "6m" ? 6 : 12;

  const uploadedCertCount = ws.customers.filter((c) => Boolean(c.certificate)).length;
  const nexusStateCount = ws.nexusStates?.length ?? 0;

  type NavGroupItem = {
    id: SidebarView;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    badgeTone?: "neutral" | "alert";
    pendingDotTitle?: string;
  };

  const navGroups: { label: string; items: NavGroupItem[] }[] = [
    {
      label: "Overview",
      items: [
        { id: "dashboard", label: "Dashboard", icon: <LayoutDashboard size={16} /> },
        {
          id: "alerts",
          label: "Alerts & Reminders",
          icon: <Bell size={16} />,
          badge: remindCandidates.length,
          badgeTone: remindCandidates.length > 0 ? "alert" : "neutral",
        },
      ],
    },
    {
      label: "Exemptions",
      items: [
        { id: "customers", label: "Customers", icon: <Users size={16} />, badge: metrics.total },
        {
          id: "certificates",
          label: "Certificates",
          icon: <FileCheck2 size={16} />,
          badge: uploadedCertCount,
          pendingDotTitle:
            metrics.pendingReview > 0
              ? `${metrics.pendingReview} pending review`
              : undefined,
        },
        { id: "forms", label: "Forms Library", icon: <Layers size={16} /> },
      ],
    },
    {
      label: "Audit & Reports",
      items: [
        {
          id: "compliance",
          label: "Compliance",
          icon: <ShieldCheck size={16} />,
          badge: nexusStateCount > 0 ? nexusStateCount : undefined,
        },
        { id: "reports", label: "Reports & Analytics", icon: <BarChart3 size={16} /> },
        ...(perms.canExportAudit
          ? [{ id: "audit" as SidebarView, label: "Audit Trail", icon: <Clock size={16} /> }]
          : []),
        { id: "integrations", label: "Integrations & API", icon: <Plug size={16} /> },
      ],
    },
  ];

  const renderCustomersPanel = (
    title: string,
    options?: { maxRows?: number; onShowMore?: () => void }
  ) => {
    // The table previously rendered `filteredCustomers` in raw storage order on
    // this page while the compact dashboard variant sorted by newest — same
    // component, two different orderings, and no way for the user to choose.
    // Both now go through one explicit, user-chosen sort.
    const sortedCustomers = sortCustomers(filteredCustomers, customerSortKey, customerSortDir);
    const orderedCustomers =
      isTryMode && tryCustomerId
        ? [
            ...sortedCustomers.filter((c) => c.id === tryCustomerId),
            ...sortedCustomers.filter((c) => c.id !== tryCustomerId),
          ]
        : sortedCustomers;
    const totalTablePages = Math.max(1, Math.ceil(orderedCustomers.length / TABLE_PAGE_SIZE));
    const safeTablePage = Math.min(customerTablePage, totalTablePages);
    const pageOffset = options?.maxRows ? 0 : (safeTablePage - 1) * TABLE_PAGE_SIZE;
    const displayedCustomers = options?.maxRows
      ? orderedCustomers.slice(0, options.maxRows)
      : orderedCustomers.slice(pageOffset, pageOffset + TABLE_PAGE_SIZE);
    const hasMoreCustomers = Boolean(
      options?.onShowMore && options?.maxRows && orderedCustomers.length > options.maxRows
    );

    const hasCustomerFilters =
      statusFilter !== "ALL" ||
      stateFilter !== "ALL" ||
      formFilter !== "ALL" ||
      nexusFilter !== "ALL" ||
      Boolean(search.trim());

    // Counts are computed from the customers that survive every filter EXCEPT
    // the status filter itself, so each badge answers "how many will I see if
    // I click this?" instead of reporting a workspace-wide total that the
    // table beneath it contradicts.
    const tabBase = ws.customers.filter((c) => {
      const live = computeLiveCustomerStatus(c);
      const allStates = getCustomerAllStates(c);
      const nexusEval = evaluateCustomerNexus(c, ws.nexusStates);
      if (stateFilter !== "ALL" && !allStates.includes(stateFilter)) return false;
      if (formFilter !== "ALL" && !customerMatchesAnyForm(c, [formFilter])) return false;
      if (nexusFilter === "IN_NEXUS" && nexusEval.status !== "in_nexus") return false;
      if (nexusFilter === "OUT_OF_NEXUS" && nexusEval.status === "in_nexus") return false;
      // Same scoping as the table itself, so the badges never count matches
      // the user cannot see.
      if (searchAppliesToView && search.trim()) {
        const q = search.toLowerCase();
        const hay = `${c.customerCode || ""} ${c.companyName} ${c.contactEmail} ${allStates.join(" ")} ${customerFormNumbers(c).join(" ")} ${(c.labels || []).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return Boolean(live);
    });

    const tabCounts = { ALL: tabBase.length, ACTION_NEEDED: 0, pending_review: 0, valid: 0, expiring_soon: 0, missing: 0, expired: 0, needs_fix: 0 } as Record<string, number>;
    for (const c of tabBase) {
      const live = computeLiveCustomerStatus(c);
      tabCounts[live] = (tabCounts[live] || 0) + 1;
      if (live === "missing" || live === "expired" || live === "needs_fix") tabCounts.ACTION_NEEDED++;
    }

    const customerStatusTabs: Array<{ key: string; label: string; count: number }> = [
      { key: "ALL", label: title, count: tabCounts.ALL },
      { key: "ACTION_NEEDED", label: "Action Needed", count: tabCounts.ACTION_NEEDED },
      { key: "pending_review", label: "Pending Review", count: tabCounts.pending_review },
      { key: "valid", label: "Valid", count: tabCounts.valid },
      { key: "expiring_soon", label: "Expiring Soon", count: tabCounts.expiring_soon },
      { key: "missing", label: "Missing", count: tabCounts.missing },
      { key: "expired", label: "Expired", count: tabCounts.expired },
      // C8: 'Fix Needed' existed in the status dropdown but had no tab, which
      // left the whole strip unselected when that filter was chosen.
      { key: "needs_fix", label: "Fix Needed", count: tabCounts.needs_fix },
    ];

    return (
    <section className="ecm2-at-table-card">
      {/* Audit-Trail-matched status tab strip */}
      <div className="ecm2-at-tabs" role="tablist" aria-label="Customer status tabs">
        {customerStatusTabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={statusFilter === tab.key}
            className={`ecm2-at-tab ${statusFilter === tab.key ? "is-active" : ""}`}
            onClick={() => {
              setStatusFilter(tab.key);
              setCustomerTablePage(1);
            }}
          >
            <span>{tab.label}</span>
            <span className="ecm2-cust-tab-count">{tab.count}</span>
          </button>
        ))}
      </div>

      {/* Audit-Trail-matched filter dropdown bar */}
      <div className="ecm2-at-filter-bar">
        <select
          className="ecm2-at-filter-select"
          aria-label="Filter by state"
          value={stateFilter}
          onChange={(e) => {
            setStateFilter(e.target.value);
            setCustomerTablePage(1);
          }}
        >
          <option value="ALL">All States</option>
          {availableStates.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <select
          className="ecm2-at-filter-select"
          aria-label="Filter by form type"
          value={formFilter}
          onChange={(e) => {
            setFormFilter(e.target.value);
            setCustomerTablePage(1);
          }}
        >
          <option value="ALL">All Form Types</option>
          {availableForms.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>

        <select
          className="ecm2-at-filter-select"
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setCustomerTablePage(1);
          }}
        >
          <option value="ALL">All Statuses</option>
          <option value="valid">Valid</option>
          <option value="expiring_soon">Expiring Soon</option>
          <option value="pending_review">Pending Review</option>
          <option value="expired">Expired</option>
          <option value="needs_fix">Fix Needed</option>
          <option value="missing">Missing</option>
          <option value="ACTION_NEEDED">Action Needed</option>
        </select>

        <select
          className="ecm2-at-filter-select"
          aria-label="Filter by nexus exposure"
          value={nexusFilter}
          onChange={(e) => {
            setNexusFilter(e.target.value as "ALL" | "IN_NEXUS" | "OUT_OF_NEXUS");
            setCustomerTablePage(1);
          }}
        >
          <option value="ALL">All Exposure</option>
          <option value="IN_NEXUS">In-Nexus Only</option>
          <option value="OUT_OF_NEXUS">Out-of-Nexus</option>
        </select>

        {perms.canManageTeam && (
          <button type="button" className="ecm2-btn-outline" onClick={() => setShowNexusModal(true)}>
            <MapPin size={12} /> Nexus{ws.nexusStates && ws.nexusStates.length > 0 ? ` (${ws.nexusStates.length})` : ""}
          </button>
        )}

        <button
          type="button"
          className="ecm2-btn-outline"
          onClick={() => void refreshFromStorage()}
          disabled={isRefreshing}
          aria-busy={isRefreshing}
          title={isRefreshing ? "Refreshing…" : "Reload this workspace from the server"}
        >
          <RefreshCw size={12} className={isRefreshing ? "ecm2-spin" : undefined} />
          {isRefreshing ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {visibleSelectedIds.length > 0 && perms.canManageCustomers && (
        <div
          className="ecm2-bulk-bar"
          role="region"
          aria-label="Bulk actions for selected customers"
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "8px",
            padding: "9px 14px",
            background: "#eef2e4",
            borderBottom: "1px solid #dfe4d6",
          }}
        >
          <strong style={{ fontSize: "12.5px", color: "#111a16" }}>
            {visibleSelectedIds.length} selected
          </strong>
          {hiddenSelectionCount > 0 && (
            <span style={{ fontSize: "11.5px", color: "#92400e", fontWeight: 600 }}>
              ({hiddenSelectionCount} more selected outside this view)
            </span>
          )}
          <button
            type="button"
            className="ecm2-btn-outline"
            onClick={() => setShowBulkEditModal(true)}
          >
            <Pencil size={12} /> Bulk Edit
          </button>
          {perms.canDeleteCustomers && (
            <button
              type="button"
              className="ecm2-btn-outline"
              style={{ color: "#b91c1c" }}
              onClick={() => {
                // Never delete rows the operator cannot see.
                setSelectedIds(visibleSelectedIds);
                window.setTimeout(() => void handleBulkDelete(), 0);
              }}
            >
              <Trash2 size={12} /> Delete
            </button>
          )}
          <button
            type="button"
            className="ecm2-btn-outline"
            onClick={() => setSelectedIds([])}
          >
            <X size={12} /> Clear selection
          </button>
        </div>
      )}

      <div className="ecm2-table-wrap">
        {filteredCustomers.length === 0 ? (
          <div style={{ padding: "36px 20px", textAlign: "center", color: "#475569" }}>
            <div style={{ fontSize: "14px", fontWeight: 700, color: "#111a16", marginBottom: "6px" }}>
              {ws.customers.length === 0 ? "No exempt customers yet" : "No customers match these filters"}
            </div>
            <p style={{ margin: "0 0 14px", fontSize: "12.5px" }}>
              {ws.customers.length === 0
                ? "Add your first tax-exempt customer or import a CSV from Stripe, QuickBooks, or Shopify to start collecting certificates."
                : "Clear your search or status filter to see the rest of your customer list."}
            </p>
            {ws.customers.length > 0 && (
              <button
                type="button"
                className="ecm2-btn-outline"
                onClick={() => {
                  setSearch("");
                  setStateFilter("ALL");
                  setFormFilter("ALL");
                  setStatusFilter("ALL");
                  setNexusFilter("ALL");
                  setCustomerTablePage(1);
                }}
              >
                Clear All Filters
              </button>
            )}
            {ws.customers.length === 0 && perms.canManageCustomers && (
              <div style={{ display: "inline-flex", gap: "8px", flexWrap: "wrap", justifyContent: "center" }}>
                <button
                  type="button"
                  className="ecm2-act-review"
                  style={{ height: "32px", padding: "0 14px" }}
                  onClick={() => openAddCustomerIfAllowed("single")}
                >
                  <Plus size={13} /> Add Customer
                </button>
                <button
                  type="button"
                  className="ecm2-btn-outline"
                  aria-haspopup="dialog"
                  onClick={(e) => {
                    if (trialStatus.isLocked) {
                      showToast("Your 14-day free trial has ended. Choose a plan in Settings to import customers.");
                      setSettingsTab("billing");
                      setActiveView("settings");
                      return;
                    }
                    setShowExportPicker(false);
                    setImportAnchorEl(e.currentTarget);
                    setShowImportPicker((prev) => (importAnchorEl === e.currentTarget ? !prev : true));
                  }}
                >
                  <Upload size={13} /> Bulk Import
                </button>
                <button
                  type="button"
                  className="ecm2-btn-outline"
                  onClick={() => {
                    if (trialStatus.isLocked) {
                      showToast("Your 14-day free trial has ended. Choose a plan in Settings to upload certificates.");
                      setSettingsTab("billing");
                      setActiveView("settings");
                      return;
                    }
                    setShowBulkOcrModal(true);
                  }}
                >
                  <Sparkles size={13} /> Bulk PDFs
                </button>
              </div>
            )}
          </div>
        ) : (
          <table className="ecm2-table">
            <thead>
              <tr>
                <th style={{ width: "32px" }}>
                  <input
                    type="checkbox"
                    aria-label="Select all customers on this page"
                    title="Selects the rows currently on this page"
                    checked={
                      displayedCustomers.length > 0 &&
                      displayedCustomers.every((c) => selectedIds.includes(c.id))
                    }
                    onChange={() => toggleSelectAll(displayedCustomers.map((c) => c.id))}
                  />
                </th>
                <th style={{ width: "34px" }}>#</th>
                {(
                  [
                    { key: "company", label: "Customer" },
                    { key: "state", label: "State" },
                  ] as Array<{ key: CustomerSortKey; label: string }>
                ).map((col) => (
                  <th
                    key={col.key}
                    aria-sort={
                      customerSortKey === col.key
                        ? customerSortDir === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    <SortHeader
                      label={col.label}
                      active={customerSortKey === col.key}
                      dir={customerSortDir}
                      onClick={() => toggleCustomerSort(col.key)}
                    />
                  </th>
                ))}
                <th>Certificate No.</th>
                <th>Form Type</th>
                <th
                  aria-sort={
                    customerSortKey === "expiration"
                      ? customerSortDir === "asc"
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <SortHeader
                    label="Expiration Date"
                    active={customerSortKey === "expiration"}
                    dir={customerSortDir}
                    onClick={() => toggleCustomerSort("expiration")}
                  />
                </th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedCustomers.map((c, idx) => {
                const live = computeLiveCustomerStatus(c);
                const nx = evaluateCustomerNexus(c, ws.nexusStates);
                // The row must describe the certificate that actually covers
                // this customer, not the legacy primary pointer.
                const display = pickDisplayCertificate(c);
                const shownCert = display.certificate;
                // Colour the date by THAT date's own state, not the customer's.
                const isExpired = display.isExpired;
                return (
                  <tr
                    key={c.id}
                    data-customer-id={c.id}
                    className={`ecm2-clickable-row ${inspectCustomerId === c.id ? "is-inspected" : ""}`}
                    style={
                      isTryMode && c.id === tryCustomerId
                        ? {
                            background: "#eef6f0",
                            boxShadow: "inset 3px 0 0 #1e6b45",
                          }
                        : undefined
                    }
                    onClick={() => openCustomerSidePanel(c.id, "details")}
                  >
                    <td onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${c.companyName}`}
                        checked={selectedIds.includes(c.id)}
                        onChange={() => toggleSelectOne(c.id)}
                      />
                    </td>
                    <td style={{ color: "#64748b", fontWeight: 600 }}>{pageOffset + idx + 1}</td>
                    <td>
                      <div style={{ fontWeight: 700, color: "#111a16" }}>{c.companyName}</div>
                      <div style={{ fontSize: "11.5px", color: "#64748b", display: "flex", alignItems: "center", gap: "5px", flexWrap: "wrap" }}>
                        <span>{c.contactEmail}</span>
                        {(() => {
                          const extraCount = (c.associatedUsers?.length || 0) || (c.ccEmails?.length || 0);
                          return extraCount > 0 ? (
                            <span
                              title={`${extraCount + 1} total contacts on file`}
                              style={{
                                fontSize: "10px",
                                fontWeight: 600,
                                padding: "1px 5px",
                                borderRadius: "999px",
                                background: "#eef3ee",
                                color: "#2c5e3f",
                              }}
                            >
                              +{extraCount} {extraCount === 1 ? "contact" : "contacts"}
                            </span>
                          ) : null;
                        })()}
                      </div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 700 }}>{c.stateCode}</span>
                      {c.additionalStates && c.additionalStates.length > 0 && (
                        <span
                          style={{
                            marginLeft: "4px",
                            padding: "1px 4px",
                            borderRadius: "3px",
                            background: "#e8f0e8",
                            color: "#2c5e3f",
                            fontSize: "10px",
                            fontWeight: 700,
                          }}
                        >
                          +{c.additionalStates.length}
                        </span>
                      )}
                      {nx.status !== "in_nexus" && (
                        <div style={{ marginTop: "2px" }}>
                          <span
                            style={{
                              fontSize: "9.5px",
                              padding: "1px 5px",
                              borderRadius: "3px",
                              background: "#f1f5f9",
                              color: "#64748b",
                              border: "1px solid #cbd5e1",
                              fontWeight: 600,
                            }}
                          >
                            {nx.status === "no_sales_tax" ? "No Sales Tax" : "Out of Nexus"}
                          </span>
                        </div>
                      )}
                    </td>
                    <td style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: "12px" }}>
                      {shownCert?.taxId || "—"}
                    </td>
                    <td>
                      {shownCert?.formNumber || c.expectedForm}
                      {display.count > 1 && (
                        <span
                          title={`${display.count} certificates on file`}
                          style={{
                            marginLeft: "5px",
                            padding: "1px 5px",
                            borderRadius: "3px",
                            background: "#e8f0e8",
                            color: "#2c5e3f",
                            fontSize: "10px",
                            fontWeight: 700,
                          }}
                        >
                          +{display.count - 1}
                        </span>
                      )}
                    </td>
                    <td style={{ color: isExpired ? "#dc2626" : "#1e293b", fontWeight: isExpired ? 700 : 500 }}>
                      {shownCert ? (() => {
                        const v = formatCertificateValidity(shownCert.expirationDate, shownCert.stateCode || c.stateCode, c.exemptionType);
                        return (
                          <span title={v.note}>
                            {v.primary}
                          </span>
                        );
                      })() : "—"}
                    </td>
                    <td>
                      <span className={`ecm2-status-pill ${live}`}>{STATUS_LABEL[live]}</span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                        <button
                          type="button"
                          className="ecm2-act-review"
                          onClick={() => openCustomerSidePanel(c.id, "review")}
                          title="Inspect & verify certificate"
                        >
                          <Search size={11} /> Review
                        </button>
                        {perms.canSendEmails && (
                          <button
                            type="button"
                            className="ecm2-act-btn"
                            onClick={() => void handleSendRequest(c)}
                            title="Send certificate request email"
                          >
                            <Mail size={11} /> Email
                          </button>
                        )}
                        <button
                          type="button"
                          className="ecm2-act-btn"
                          onClick={() => void handleOpenPortalAndCopy(c)}
                          title="Copy link & open buyer upload portal"
                        >
                          <ExternalLink size={11} /> Portal
                        </button>
                        <EcmRowActionMenu
                          width={165}
                          ariaLabel={`Actions for ${c.companyName}`}
                          trigger={({ ref, onClick, ...aria }) => (
                            <button
                              ref={ref}
                              type="button"
                              className="ecm2-act-btn"
                              style={{ padding: "0 5px" }}
                              onClick={onClick}
                              aria-label="More actions"
                              {...aria}
                            >
                              <MoreHorizontal size={13} />
                            </button>
                          )}
                        >
                          {(closeMenu) => (
                          <>
                            {perms.canManageCustomers && (
                              <button
                                type="button"
                                className="ecm2-org-menu-item"
                                onClick={() => {
                                  setEditCustomer(c);
                                  closeMenu();
                                }}
                              >
                                <Pencil size={12} /> Edit Customer
                              </button>
                            )}
                            <button
                              type="button"
                              className="ecm2-org-menu-item"
                              onClick={async () => {
                                const url = buildBuyerUploadLink(c.uploadToken, c, ws.org, ws.branding);
                                await navigator.clipboard.writeText(url).catch(() => {});
                                showToast(`Copied portal link for ${c.companyName}.`);
                                closeMenu();
                              }}
                            >
                              <Copy size={12} /> Copy Portal Link
                            </button>
                            {perms.canDeleteCustomers && (
                              <button
                                type="button"
                                className="ecm2-org-menu-item"
                                style={{ color: "#b91c1c" }}
                                onClick={async () => {
                                  closeMenu();
                                  if (!window.confirm(`Delete ${c.companyName}?`)) return;
                                  const prevWs = ws;
                                  const nextWs = deleteExemptCustomers(ws, [c.id], { deferCloudSave: true });
                                  setWsWithoutFullSync(nextWs);
                                  const fastRes = await fastDeleteCustomersInCloud([c.id], prevWs);
                                  if (!fastRes.ok) {
                                    writeOrgWorkspace(prevWs);
                                    setWsWithoutFullSync(prevWs);
                                    showToast(fastRes.error || "Could not delete customer in the cloud. Reverted.");
                                    return;
                                  }
                                  await reportConfirmedDelete(nextWs, `Deleted ${c.companyName}.`);
                                }}
                              >
                                <Trash2 size={12} /> Delete Account
                              </button>
                            )}
                          </>
                          )}
                        </EcmRowActionMenu>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {options?.onShowMore && filteredCustomers.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            padding: "10px 14px",
            borderTop: "1px solid #dfe4d6",
            background: "#eef2e4",
            borderRadius: "0 0 5px 5px",
          }}
        >
          <span style={{ fontSize: "12px", color: "#465347", fontWeight: 600 }}>
            Showing {displayedCustomers.length} most recent of {filteredCustomers.length} customer
            {filteredCustomers.length === 1 ? "" : "s"} · Click any row to inspect details
          </span>
          <button
            type="button"
            className="ecm2-act-review"
            style={{ height: "30px", padding: "0 12px", fontSize: "12px" }}
            onClick={options.onShowMore}
          >
            {hasMoreCustomers
              ? `Show More (${filteredCustomers.length - displayedCustomers.length} more) →`
              : "Show More →"}
          </button>
        </div>
      )}
      {!options?.maxRows && orderedCustomers.length > 0 && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
            padding: "10px 14px",
            borderTop: "1px solid #dfe4d6",
            background: "#eef2e4",
          }}
        >
          <span style={{ fontSize: "12.5px", color: "#465347", fontWeight: 600 }}>
            {pageOffset + 1}–{Math.min(pageOffset + TABLE_PAGE_SIZE, orderedCustomers.length)} of{" "}
            {orderedCustomers.length} · Click any customer row to open details &amp; associated users
          </span>
          <label className="ecm2-sort-control">
            <span>Sort</span>
            <select
              aria-label="Sort customers"
              value={`${customerSortKey}:${customerSortDir}`}
              onChange={(e) => {
                const [key, dir] = e.target.value.split(":") as [CustomerSortKey, "asc" | "desc"];
                setCustomerSortKey(key);
                setCustomerSortDir(dir);
                setCustomerTablePage(1);
              }}
            >
              <option value="created:desc">Newest added</option>
              <option value="created:asc">Oldest added</option>
              <option value="company:asc">Company A → Z</option>
              <option value="company:desc">Company Z → A</option>
              <option value="expiration:asc">Expiration, soonest first</option>
              <option value="expiration:desc">Expiration, latest first</option>
              <option value="state:asc">State A → Z</option>
            </select>
          </label>
          <div className="ecm2-cust-page-btns">
            <button
              type="button"
              aria-label="Previous page"
              disabled={safeTablePage <= 1}
              onClick={() => setCustomerTablePage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              aria-label="Next page"
              disabled={safeTablePage >= totalTablePages}
              onClick={() => setCustomerTablePage((p) => Math.min(totalTablePages, p + 1))}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
  };

  const mascotPlanLimits = getEffectivePlanLimits(ws.org.planTier, ws.org);

  const mascotWorkspaceSummary: MascotWorkspaceSummary = {
    orgId: ws.org.id,
    companyName: orgDisplayName,
    planTier: ws.org.planTier || "starter",
    isDemo: isLocalDemoOrg(ws.org) || isTryMode,
    role: activeMember.role,
    totalCustomers: metrics.total,
    validCount: metrics.valid,
    pendingReviewCount: metrics.pendingReview,
    expiringSoonCount: metrics.expiring30,
    expiredCount: metrics.expired,
    missingCount: metrics.missing,
    needsFixCount: metrics.needsFix,
    nexusStates: ws.nexusStates || [],
    pendingReviewCustomers: ws.customers
      .filter((c) => computeLiveCustomerStatus(c) === "pending_review")
      .slice(0, 8)
      .map((c) => ({ companyName: c.companyName, stateCode: c.stateCode })),
    attentionCustomers: ws.customers
      .filter((c) => {
        const st = computeLiveCustomerStatus(c);
        return st === "expired" || st === "expiring_soon" || st === "needs_fix" || st === "missing";
      })
      .slice(0, 10)
      .map((c) => ({
        companyName: c.companyName,
        stateCode: c.stateCode,
        status: computeLiveCustomerStatus(c),
      })),
  };

  const handleExecuteMascotAction = async (action: MascotAgentAction): Promise<string> => {
    if ("customerName" in action && action.customerName && (!("customerId" in action) || !(action as any).customerId)) {
      const query = action.customerName.trim().toLocaleLowerCase();
      const exact = ws.customers.filter((customer) => customer.companyName.trim().toLocaleLowerCase() === query);
      const candidates = exact.length ? exact : ws.customers.filter((customer) => customer.companyName.toLocaleLowerCase().includes(query));
      if (candidates.length > 1) return `I found multiple customers matching “${action.customerName}”: ${candidates.slice(0, 5).map((customer) => customer.companyName).join(", ")}. Please use the full company name.`;
      if (candidates.length === 1 && "customerId" in action) (action as any).customerId = candidates[0].id;
    }
    if (action.type === "navigate_view") {
      if (action.view === "settings" && !perms.canManageTeam) {
        showToast(`Your role (${perms.label}) cannot open workspace settings.`);
        return "Owner permission required";
      }
      if (action.view === "settings" && action.settingsTab) {
        setSettingsTab(action.settingsTab);
      }
      setActiveView(action.view as SidebarView);
      return `Opened ${action.label || action.view}`;
    }
    if (action.type === "add_customer") {
      if (!perms.canManageCustomers) {
        showToast(`Your role (${perms.label}) cannot add customers.`);
        return "Permission required";
      }
      if (trialStatus.isLocked) {
        showToast("Your free trial has ended. Upgrade in Settings to add customers.");
        return "Trial ended";
      }
      if (ws.customers.length >= mascotPlanLimits.maxCerts) {
        showToast(`Plan limit reached (${mascotPlanLimits.maxCerts} certificates). Upgrade in Settings.`);
        if (perms.canManageTeam) {
          setSettingsTab("billing");
          setActiveView("settings");
        }
        return "Plan limit reached";
      }
      const allowedExemptionTypes = new Set(["resale", "nonprofit", "government", "industrial", "agricultural", "direct_pay", "rd_software", "buyer_select"]);
      const mappedType = action.exemptionType === "manufacturing" ? "industrial" : action.exemptionType;
      const safeExemptionType = (mappedType && allowedExemptionTypes.has(mappedType) ? mappedType : "resale") as EcmCustomer["exemptionType"];
      const { updatedWs, customer } = addExemptCustomer(ws, {
        companyName: action.companyName,
        contactName: action.contactName || action.companyName,
        contactEmail: action.contactEmail,
        stateCode: action.stateCode,
        exemptionType: safeExemptionType,
        skipCloudSync: true,
      });
      if (action.sendEmailNow && perms.canSendEmails) {
        const sent = sendAutomatedEmail(updatedWs, customer, "initial_request");
        setWs(sent.updatedWs);
        await deliverLogsLive(sent.updatedWs, [sent.log], `Added ${customer.companyName} & sent link.`);
        return `Added ${customer.companyName} & sent upload link`;
      }
      setWs(updatedWs);
      const savedToCloud = await syncWorkspaceToCloud(updatedWs);
      showSaveToast(`Added ${customer.companyName} (${customer.stateCode}).`, savedToCloud);
      return `Added ${customer.companyName} (${customer.stateCode})`;
    }

    if (action.type === "edit_customer") {
      if (!perms.canManageCustomers) return "Permission required";
      const target = action.customerId
        ? ws.customers.find((c) => c.id === action.customerId)
        : ws.customers.find((c) => c.companyName.toLowerCase().includes(action.customerName.toLowerCase()));
      if (!target) {
        showToast(`Could not find ${action.customerName}.`);
        return "Customer not found";
      }
      const allowedTypes = new Set([
        "resale",
        "nonprofit",
        "government",
        "industrial",
        "agricultural",
        "direct_pay",
        "rd_software",
        "buyer_select",
      ]);
      const mappedType = action.newExemptionType === "manufacturing" ? "industrial" : action.newExemptionType;
      const safeType =
        mappedType && allowedTypes.has(mappedType)
          ? (mappedType as EcmCustomer["exemptionType"])
          : target.exemptionType;
      const nextCc = action.addCcEmail
        ? Array.from(new Set([...(target.ccEmails || []), action.addCcEmail.toLowerCase()]))
        : target.ccEmails;
      const nextLabels = action.addLabel
        ? Array.from(new Set([...(target.labels || []), action.addLabel]))
        : target.labels;
      const nextWs = updateExemptCustomer(ws, target.id, {
        companyName: action.newCompanyName || target.companyName,
        contactName: target.contactName || target.companyName,
        contactEmail: action.newEmail || target.contactEmail,
        stateCode: action.newStateCode ? action.newStateCode.toUpperCase() : target.stateCode,
        exemptionType: safeType,
        ccEmails: nextCc,
        labels: nextLabels,
        ...(action.internalNotes !== undefined ? { internalNotes: action.internalNotes } : {}),
      });
      setWs(nextWs);
      const savedToCloud = await syncWorkspaceToCloud(nextWs);
      showSaveToast(`Updated ${action.newCompanyName || target.companyName}.`, savedToCloud);
      return `Updated ${action.newCompanyName || target.companyName}`;
    }

    if (action.type === "copy_portal_link") {
      const target = action.customerId
        ? ws.customers.find((c) => c.id === action.customerId)
        : ws.customers.find((c) => c.companyName.toLowerCase().includes(action.customerName.toLowerCase()));
      if (!target) {
        showToast(`Could not find ${action.customerName}.`);
        return "Customer not found";
      }
      const url = buildBuyerUploadLink(target.uploadToken, target, ws.org, ws.branding);
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url).catch(() => {});
      }
      showToast(`Copied upload link for ${target.companyName}.`);
      return `Link copied for ${target.companyName}`;
    }

    if (action.type === "approve_certificate") {
      if (!perms.canReviewCerts) return "Permission required";
      const target = action.customerId
        ? ws.customers.find((c) => c.id === action.customerId)
        : ws.customers.find((c) => c.companyName.toLowerCase().includes(action.customerName.toLowerCase()));
      if (!target || !target.certificate) {
        showToast(`No uploaded certificate found for ${action.customerName}.`);
        return "No uploaded certificate yet";
      }
      const nextWs = approveCertificate(ws, target.id, action.notes || "Approved via assistant.");
      const approvedLog = nextWs.emailLogs[0];
      setWs(nextWs);
      await syncWorkspaceToCloud(nextWs);
      void cancelCustomerScheduledReminders([target.id], "Certificate approved");
      emitMascotEvent("celebrate", 2400);
      if (approvedLog) {
        await deliverLogsLive(nextWs, [approvedLog], `Approved ${target.companyName} and sent confirmation.`);
      } else {
        showToast(`Approved ${target.companyName}.`);
      }
      return `Approved ${target.companyName}`;
    }

    if (action.type === "request_certificate_fix") {
      if (!perms.canReviewCerts) return "Permission required";
      const target = action.customerId
        ? ws.customers.find((c) => c.id === action.customerId)
        : ws.customers.find((c) => c.companyName.toLowerCase().includes(action.customerName.toLowerCase()));
      if (!target) {
        showToast(`Could not find ${action.customerName}.`);
        return "Customer not found";
      }
      const nextWs = requestCertificateFix(ws, target.id, action.reason);
      const fixLog = nextWs.emailLogs[0];
      setWs(nextWs);
      const savedToCloud = await syncWorkspaceToCloud(nextWs);
      if (fixLog) {
        await deliverLogsLive(nextWs, [fixLog], `Sent fix request to ${target.companyName}.`);
      } else {
        showSaveToast(`Requested fix for ${target.companyName}.`, savedToCloud);
      }
      return `Fix requested for ${target.companyName}`;
    }

    if (action.type === "run_auto_check") {
      if (!perms.canSendEmails) {
        showToast(`Your role (${perms.label}) cannot trigger renewal reminder emails.`);
        return "Permission required";
      }
      const res = await fetch("/api/ecm/cron-renewals/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ schedule_for_today: false }),
      }).catch(() => null);
      const data = res && res.ok ? await res.json().catch(() => null) : null;
      if (!data?.ok) {
        showToast(data?.error || "Could not run automatic reminder check.");
        return "Check failed";
      }
      if (data.paused) {
        showToast("Automatic reminders are Off — 0 emails sent.");
        return "Paused (0 sent)";
      }
      if (data.sent > 0) {
        showToast(`Sent ${data.sent} automatic reminder${data.sent === 1 ? "" : "s"}.`);
        return `Sent ${data.sent} reminder${data.sent === 1 ? "" : "s"}`;
      }
      if (data.skippedCooldown > 0) {
        showToast(`0 sent — ${data.skippedCooldown} already reminded within 7 days.`);
        return `0 sent (${data.skippedCooldown} in 7-day cooldown)`;
      }
      showToast("No accounts due for automatic reminders right now.");
      return "All up to date";
    }

    if (action.type === "delete_customer") {
      if (!perms.canDeleteCustomers) {
        showToast(`Your role (${perms.label}) cannot delete customers. Owner / Admin required.`);
        return "Owner permission required";
      }
      const target = action.customerId
        ? ws.customers.find((c) => c.id === action.customerId)
        : ws.customers.find((c) => c.companyName.toLowerCase().includes(action.customerName.toLowerCase()));
      if (!target) {
        showToast(`Could not find ${action.customerName}.`);
        return "Customer not found";
      }
      if (!window.confirm(`Delete ${target.companyName}? This cannot be undone.`)) {
        return "Cancelled";
      }
      const prevWs = ws;
      const nextWs = deleteExemptCustomers(ws, [target.id], { deferCloudSave: true });
      setWsWithoutFullSync(nextWs);
      const fastRes = await fastDeleteCustomersInCloud([target.id], prevWs);
      if (!fastRes.ok) {
        writeOrgWorkspace(prevWs);
        setWsWithoutFullSync(prevWs);
        showToast(fastRes.error || "Could not delete customer in the cloud. Reverted.");
        return "Could not delete customer";
      }
      await reportConfirmedDelete(nextWs, `Deleted ${target.companyName}.`);
      return `Deleted ${target.companyName}`;
    }

    if (action.type === "send_reminders") {
      if (!perms.canSendEmails) return "Permission required";
      if (trialStatus.isLocked) {
        showToast("Your free trial has ended. Upgrade to send reminders.");
        return "Trial ended";
      }
      let targets = remindCandidates;
      if (action.customerName) {
        const q = action.customerName.toLowerCase();
        targets = targets.filter((t) => t.customer.companyName.toLowerCase().includes(q));
      } else if (action.stateCode) {
        const st = action.stateCode.toUpperCase();
        targets = targets.filter((t) => t.customer.stateCode.toUpperCase() === st);
      }
      if (targets.length === 0) {
        showToast("No matching accounts need a reminder right now.");
        return "No accounts needed a reminder";
      }
      if (action.scheduledAtIso) {
        const parsedMs = Date.parse(action.scheduledAtIso);
        if (!Number.isFinite(parsedMs) || parsedMs <= Date.now() + 30 * 1000) {
          showToast("That scheduled time has already passed. Please pick a future time.");
          return "Scheduled time already passed — pick a future time";
        }
      }
      await handleConfirmRemindCampaign(
        targets.map((t) => t.customer.id),
        action.scheduledAtIso,
        "ai_chat"
      );
      return action.scheduledLabel
        ? `Scheduled for ${action.scheduledLabel}`
        : `Sent ${targets.length} reminder${targets.length === 1 ? "" : "s"}`;
    }

    if (action.type === "toggle_auto_reminders") {
      if (!perms.canManageTeam) {
        showToast(`Your role (${perms.label}) cannot change automatic reminder settings.`);
        return "Owner permission required";
      }
      const nextWs: EcmWorkspaceState = {
        ...ws,
        branding: {
          ...(ws.branding || {}),
          autoRemindersEnabled: action.enabled,
          ...(action.hour ? { autoReminderHour: action.hour } : {}),
          ...(action.minute ? { autoReminderMinute: action.minute } : {}),
          ...(action.meridiem ? { autoReminderMeridiem: action.meridiem } : {}),
          ...(action.timeZone ? { autoReminderTimeZone: action.timeZone } : {}),
        },
        auditEvents: [
          {
            id: `aud_${Date.now()}`,
            actor: ws.org.fullName || ws.org.email,
            action: "AUTO_REMINDERS_UPDATED",
            details: action.enabled ? "Enabled automatic renewal reminders via assistant." : "Paused automatic renewal reminders via assistant.",
            createdAt: new Date().toISOString(),
          },
          ...ws.auditEvents,
        ],
      };
      writeOrgWorkspace(nextWs);
      setWs(nextWs);
      const savedToCloud = await syncWorkspaceToCloud(nextWs);
      showSaveToast(action.enabled ? "Automatic reminders turned On." : "Automatic reminders paused.", savedToCloud);
      return action.enabled ? "Auto-reminders On" : "Auto-reminders Off";
    }

    if (action.type === "update_nexus_states") {
      if (!perms.canManageTeam) {
        showToast(`Your role (${perms.label}) cannot update Nexus states.`);
        return "Owner permission required";
      }
      const current = new Set(ws.nexusStates || []);
      let nextStates: string[];
      if (action.mode === "set") {
        nextStates = Array.from(new Set(action.states.map((s) => s.toUpperCase())));
      } else if (action.mode === "remove") {
        for (const s of action.states) current.delete(s.toUpperCase());
        nextStates = Array.from(current);
      } else {
        for (const s of action.states) current.add(s.toUpperCase());
        nextStates = Array.from(current);
      }
      const nextWs = updateNexusStates(ws, nextStates);
      setWs(nextWs);
      const savedToCloud = await syncWorkspaceToCloud(nextWs);
      showSaveToast(`Updated Nexus states (${nextStates.length} active).`, savedToCloud);
      return `${nextStates.length} active Nexus state${nextStates.length === 1 ? "" : "s"}`;
    }

    if (action.type === "filter_customers") {
      setActiveView("customers");
      setStatusFilter((action.status as EcmCustomerStatus | "ALL") || "ALL");
      setStateFilter(action.stateCode ? action.stateCode.toUpperCase() : "ALL");
      if (typeof action.search === "string") setSearch(action.search);
      return "Filter applied";
    }

    if (action.type === "open_modal") {
      if ((action.modal === "add_customer" || action.modal === "csv_import") && !perms.canManageCustomers) {
        return "Permission required";
      }
      if (action.modal === "remind_campaign" && !perms.canSendEmails) {
        return "Permission required";
      }
      if ((action.modal === "auto_reminders" || action.modal === "nexus_states") && !perms.canManageTeam) {
        return "Owner permission required";
      }
      if (action.modal === "add_customer") openAddCustomerIfAllowed("single");
      else if (action.modal === "csv_import") {
        if (!canBulkImport) {
          requestGrowthUpgrade("Bulk CSV & PDF Import");
          return "Requires Growth plan ($79/mo)";
        }
        openAddCustomerIfAllowed("csv");
      }
      else if (action.modal === "remind_campaign") setShowRemindModal(true);
      else if (action.modal === "auto_reminders") setShowAutoRemindersModal(true);
      else if (action.modal === "nexus_states") setShowNexusModal(true);
      return "Opened";
    }

    if (action.type === "open_review") {
      const target = action.customerName
        ? ws.customers.find((c) => c.companyName.toLowerCase().includes(action.customerName!.toLowerCase()) && c.certificate)
        : ws.customers.find((c) => computeLiveCustomerStatus(c) === "pending_review" && c.certificate);
      if (target) {
        openCustomerSidePanel(target.id, "review");
        return `Reviewing ${target.companyName}`;
      }
      setActiveView("certificates");
      return "Opened Certificates";
    }

    if (action.type === "export_audit_zip") {
      if (!perms.canExportAudit) {
        showToast(`Your role (${perms.label}) cannot export audit packets.`);
        return "Permission required";
      }
      void handleDownloadAuditZip(action.stateCode || "ALL");
      return action.stateCode ? `Downloading ${action.stateCode} Audit ZIP` : "Downloading Audit ZIP";
    }

    if (action.type === "export_customers_csv") {
      const { headers, rows, count } = buildCustomerExportRows(ws, "ALL");
      const csv = buildCleanCsv(headers, rows);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      triggerBrowserDownload(blob, `customers_exemptions_${new Date().toISOString().slice(0, 10)}.csv`);
      showToast(`Exported ${count} customer record${count === 1 ? "" : "s"} to clean CSV.`);
      return `Exported ${count} customer(s) CSV`;
    }

    if (action.type === "export_audit_csv") {
      if (!perms.canExportAudit) {
        showToast(`Your role (${perms.label}) cannot export audit trails.`);
        return "Permission required";
      }
      const { headers, rows, count } = buildAuditExportRows(ws.auditEvents || [], formatAuditAction);
      const csv = buildCleanCsv(headers, rows);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      triggerBrowserDownload(blob, `audit_trail_${new Date().toISOString().slice(0, 10)}.csv`);
      showToast(`Exported ${count} audit event${count === 1 ? "" : "s"} to clean CSV.`);
      return `Exported ${count} audit event(s) CSV`;
    }

    if (action.type === "open_forms_filter") {
      setActiveView("forms");
      if (action.mode) setFormsModeFilter(action.mode);
      if (typeof action.search === "string") setFormsSearch(action.search);
      return "Opened Forms Library";
    }

    if (action.type === "update_org_profile") {
      if (!perms.canManageTeam) {
        showToast("Only a Workspace Owner / Admin can edit organization profile settings.");
        return "Owner permission required";
      }
      const updatedOrg: EcmUserAccount = {
        ...ws.org,
        ...(action.companyName ? { companyName: action.companyName.trim() } : {}),
        ...(action.replyToEmail ? { replyToEmail: action.replyToEmail.trim().toLowerCase() } : {}),
      };
      const nextWs: EcmWorkspaceState = {
        ...ws,
        org: updatedOrg,
        auditEvents: [
          {
            id: `aud_${Date.now()}`,
            actor: updatedOrg.fullName || updatedOrg.email,
            action: "ORG_PROFILE_UPDATED",
            details: `Updated organization profile via assistant (${updatedOrg.companyName}).`,
            createdAt: new Date().toISOString(),
          },
          ...ws.auditEvents,
        ],
      };
      saveOrgProfile(updatedOrg);
      writeOrgWorkspace(nextWs);
      setWs(nextWs);
      setEntities(listEntitiesForUser(updatedOrg.parentEmail || updatedOrg.email));
      const savedToCloud = await syncWorkspaceToCloud(nextWs);
      showSaveToast(`Saved organization profile (${updatedOrg.companyName}).`, savedToCloud);
      return `Updated ${updatedOrg.companyName}`;
    }

    if (action.type === "update_branding") {
      if (!perms.canManageTeam) {
        showToast("Only a Workspace Owner / Admin can edit branding settings.");
        return "Owner permission required";
      }
      if (!mascotPlanLimits.customBranding) {
        showToast("Custom branding unlocks on Growth ($79/mo) & CPA / Firm. Opening Plan & Billing.");
        setSettingsTab("billing");
        setActiveView("settings");
        return "Requires Growth or CPA / Firm plan";
      }
      const nextWs: EcmWorkspaceState = {
        ...ws,
        branding: {
          ...(ws.branding || {}),
          ...(action.accentColor ? { accentColor: action.accentColor } : {}),
          ...(action.portalHeadline ? { portalHeadline: action.portalHeadline } : {}),
          ...(action.portalNote ? { portalNote: action.portalNote } : {}),
          ...(action.emailFooterSignature ? { emailFooterSignature: action.emailFooterSignature } : {}),
        },
        auditEvents: [
          {
            id: `aud_${Date.now()}`,
            actor: ws.org.fullName || ws.org.email,
            action: "BRANDING_UPDATED",
            details: "Updated portal & email branding via assistant.",
            createdAt: new Date().toISOString(),
          },
          ...ws.auditEvents,
        ],
      };
      writeOrgWorkspace(nextWs);
      setWs(nextWs);
      const savedToCloud = await syncWorkspaceToCloud(nextWs);
      showSaveToast("Updated portal & email branding.", savedToCloud);
      return "Branding saved";
    }

    if (action.type === "invite_team_member") {
      if (!perms.canManageTeam) return "Owner permission required";
      const curSeats = ws.teamMembers?.length || 1;
      if (curSeats >= mascotPlanLimits.maxSeats) {
        showToast(`Your ${mascotPlanLimits.label} plan includes up to ${mascotPlanLimits.maxSeats} seats. Upgrade in Settings.`);
        setSettingsTab("billing");
        setActiveView("settings");
        return "Seat limit reached";
      }
      const res = await inviteTeamMemberWithCloud(ws, {
        name: action.name,
        email: action.email,
        role: action.role,
      });
      if (!res.ok || !res.updatedWs) {
        showToast(res.error || "Could not invite team member.");
        return res.error || "Invite failed";
      }
      setWs(res.updatedWs);
      showToast(
        res.emailSent
          ? `Invitation emailed to ${action.name} (${action.email}).`
          : `Saved ${action.name} as invited.`
      );
      return `Invited ${action.name}`;
    }

    if (action.type === "remove_team_member") {
      if (!perms.canManageTeam) return "Owner permission required";
      const target = action.memberId
        ? (ws.teamMembers || []).find((m) => m.id === action.memberId)
        : (ws.teamMembers || []).find(
            (m) =>
              m.name.toLowerCase().includes(action.name.toLowerCase()) ||
              (action.email && m.email.toLowerCase() === action.email.toLowerCase())
          );
      if (!target) {
        showToast(`Could not find team member ${action.name}.`);
        return "Member not found";
      }
      if (!window.confirm(`Remove ${target.name} from your team?`)) {
        return "Cancelled";
      }
      const res = await removeTeamMemberWithCloud(ws, target.email);
      if (!res.ok || !res.updatedWs) {
        showToast(res.error || "Could not remove team member.");
        return res.error || "Remove failed";
      }
      setWs(res.updatedWs);
      showToast(`Removed ${target.name} from your team.`);
      return `Removed ${target.name}`;
    }

    if (action.type === "manage_entity") {
      if (!perms.canManageTeam) {
        showToast("Only a Workspace Owner / Admin can manage client workspaces.");
        return "Owner permission required";
      }
      if (action.mode === "create") {
        if (!mascotPlanLimits.multiEntity) {
          showToast("Multi-entity client workspaces require the CPA / Firm ($149/mo) plan.");
          setSettingsTab("billing");
          setActiveView("settings");
          return "Requires CPA / Firm plan";
        }
        const created = await createClientEntity(ws.org, { companyName: action.companyName });
        if (!created.ok || !created.entity || !created.ws) {
          showToast(created.error || "Could not create client workspace.");
          return created.error || "Creation failed";
        }
        setActiveOrg(created.entity);
        setWs(created.ws);
        setEntities(listEntitiesForUser(ws.org.parentEmail || ws.org.email));
        window.dispatchEvent(new Event("ecm-org-updated"));
        showToast(`Created & switched to ${created.entity.companyName}.`);
        return `Created ${created.entity.companyName}`;
      }
      const target = entities.find((e) =>
        e.companyName.toLowerCase().includes(action.companyName.toLowerCase())
      );
      if (!target) {
        showToast(`Could not find workspace "${action.companyName}".`);
        return "Workspace not found";
      }
      setActiveOrg(target);
      window.dispatchEvent(new Event("ecm-org-updated"));
      showToast(`Switched to ${target.companyName}.`);
      return `Switched to ${target.companyName}`;
    }

    return "Done";
  };

  const tryModeGuideConfig: TryModeGuideConfig | undefined = !isTryMode
    ? undefined
    : (() => {
        const effectivePhase =
          tryPhase === "add_customer" && tryCustomerId ? "buyer_notified" : tryPhase;

        const resumeOrOpenFunnel = () => {
          if (tryCompleted) {
            setShowTrySignupFunnel(true);
            setTryPhase("funnel_open");
            return;
          }
          setTryGuideHidden(false);
          if (
            effectivePhase === "buyer_notified" ||
            effectivePhase === "cert_auto_checking" ||
            effectivePhase === "cert_ready_approve" ||
            effectivePhase === "review_checks" ||
            effectivePhase === "review_approve"
          ) {
            setTryBuyerNotice(null);
            setActiveView("certificates");
            if (effectivePhase === "buyer_notified") {
              setTryPhase("cert_auto_checking");
            }
            return;
          }
          if (effectivePhase === "add_customer" && !tryCustomerId && activeView !== "dashboard") {
            setActiveView("dashboard");
          } else if (effectivePhase === "buyer_uploading" && activeView !== "customers") {
            setActiveView("customers");
          }
        };

        const hideGuide = () => {
          setTryGuideHidden(true);
        };

        if (showTrySignupFunnel || effectivePhase === "funnel_open") {
          return {
            active: true,
            stepNumber: 5,
            totalSteps: 5,
            targetAttr: null,
            title: "Start your 14-day free trial",
            instruction: "Complete your account setup to keep your workspace.",
            mood: "happy",
            guideHidden: true,
            showFunnelPulse: true,
            idleChipLabel: "Start 14-day free trial",
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (tryGuideHidden || effectivePhase === "idle") {
          return {
            active: true,
            stepNumber: tryCompleted ? 5 : 1,
            totalSteps: 5,
            targetAttr: null,
            title: tryCompleted ? "Ready for your free trial?" : "Interactive Sandbox Guide",
            instruction: tryCompleted
              ? "Tap to open your 14-day free trial setup."
              : "Tap to continue the interactive walkthrough.",
            mood: "happy",
            guideHidden: true,
            showFunnelPulse: tryCompleted,
            idleChipLabel: tryCompleted ? "Start 14-day free trial" : "Resume guided tour",
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (effectivePhase === "add_customer") {
          return {
            active: true,
            stepNumber: 1,
            totalSteps: 5,
            targetAttr: activeView === "dashboard" ? "try-add-customer" : null,
            title: "Add your first exempt customer",
            instruction: "Click Add Customer and we'll pre-fill a California buyer for you.",
            mood: "guiding",
            mobileDock: "bottom",
            ctaLabel: activeView !== "dashboard" ? "Go to Dashboard" : undefined,
            onCtaClick: activeView !== "dashboard" ? () => setActiveView("dashboard") : undefined,
            onDismissGuide: hideGuide,
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (effectivePhase === "modal_step_1") {
          return {
            active: true,
            stepNumber: 2,
            totalSteps: 5,
            targetAttr: "try-modal-next-1",
            title: "Buyer details filled in",
            instruction: "Apex Cloud Systems Inc. (CA) is ready. Click Next: Contact Info to continue.",
            mood: "happy",
            mobileDock: "top",
            onDismissGuide: hideGuide,
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (effectivePhase === "modal_step_2") {
          return {
            active: true,
            stepNumber: 2,
            totalSteps: 5,
            targetAttr: "try-modal-next-2",
            title: "Contact details ready",
            instruction: "Sarah Jenkins's tax email is filled in. Click Next: Exemption Rules.",
            mood: "happy",
            mobileDock: "top",
            onDismissGuide: hideGuide,
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (effectivePhase === "modal_step_3") {
          return {
            active: true,
            stepNumber: 2,
            totalSteps: 5,
            targetAttr: "try-save-customer",
            title: "Save & send upload link",
            instruction: "Click Save Customer to add Apex Cloud Systems Inc. and send their upload link.",
            mood: "guiding",
            mobileDock: "top",
            onDismissGuide: hideGuide,
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (effectivePhase === "buyer_uploading") {
          return {
            active: true,
            stepNumber: 3,
            totalSteps: 5,
            targetAttr: null,
            badge: "Step 3 of 5 · Waiting",
            title: "Upload link sent to Sarah Jenkins",
            instruction: "Waiting for Apex Cloud Systems Inc. to upload their California CDTFA-230.",
            mood: "working",
            mobileDock: "bottom",
            onDismissGuide: hideGuide,
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (effectivePhase === "buyer_notified" || effectivePhase === "customer_list_sign") {
          return {
            active: true,
            stepNumber: 3,
            totalSteps: 5,
            targetAttr: tryBuyerNotice ? "try-open-cert-hub" : null,
            badge: "Step 3 of 5 · Received",
            title: "New certificate received",
            instruction:
              "Sarah Jenkins uploaded a California CDTFA-230. Open the preview to review and validate it.",
            mood: "happy",
            mobileDock: "bottom",
            ctaLabel: !tryBuyerNotice ? "Review certificate" : undefined,
            onCtaClick: !tryBuyerNotice
              ? () => {
                  setActiveView("certificates");
                  setTryPhase("cert_auto_checking");
                }
              : undefined,
            onDismissGuide: hideGuide,
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (effectivePhase === "cert_auto_checking" || effectivePhase === "review_checks") {
          return {
            active: true,
            stepNumber: 4,
            totalSteps: 5,
            targetAttr: activeView === "certificates" ? "try-modal-active-check" : null,
            badge: "Step 4 of 5 · Checking",
            title: "Checking each field",
            instruction:
              activeView === "certificates"
                ? "Matching the California CDTFA-230 details and good-faith checklist one by one."
                : "Open Certificates to review the California CDTFA-230 and good-faith checklist.",
            mood: "working",
            mobileDock: "top",
            ctaLabel: activeView !== "certificates" ? "Open Certificates" : undefined,
            onCtaClick: activeView !== "certificates" ? () => setActiveView("certificates") : undefined,
            onDismissGuide: hideGuide,
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        if (effectivePhase === "cert_ready_approve" || effectivePhase === "review_approve") {
          return {
            active: true,
            stepNumber: 5,
            totalSteps: 5,
            targetAttr: activeView === "certificates" ? "try-cert-approve" : null,
            badge: "Step 5 of 5 · Ready",
            title: "All checks passed",
            instruction:
              activeView === "certificates"
                ? "Every detail and good-faith item is verified. Click Approve Certificate to mark Apex Cloud Systems Inc. valid."
                : "Return to Certificates to approve Apex Cloud Systems Inc.'s verified certificate.",
            mood: "happy",
            mobileDock: "top",
            ctaLabel: activeView !== "certificates" ? "Open Certificates" : undefined,
            onCtaClick: activeView !== "certificates" ? () => setActiveView("certificates") : undefined,
            onDismissGuide: hideGuide,
            onMascotTapWhenIdle: resumeOrOpenFunnel,
          };
        }

        return {
          active: true,
          stepNumber: 5,
          totalSteps: 5,
          targetAttr: null,
          badge: "Approved",
          title: "Certificate approved",
          instruction: "Apex Cloud Systems Inc. is now valid. Opening your free trial setup…",
          mood: "celebrate",
          mobileDock: "bottom",
          onDismissGuide: hideGuide,
          onMascotTapWhenIdle: resumeOrOpenFunnel,
        };
      })();

  return (
    <div className="ecm2-shell">
      <EcmTryBirdsEntrance active={isTryMode} />
      {!(activeView === "settings" && settingsTab === "contact") && (
        <EcmMascotGuide
          activeView={activeView}
          workspaceSummary={mascotWorkspaceSummary}
          onNavigateView={(v) => setActiveView(v as SidebarView)}
          onOpenSettingsTab={(tab) => {
            setSettingsTab(tab);
            setActiveView("settings");
          }}
          onExecuteAgentAction={handleExecuteMascotAction}
          tryMode={
            tryModeGuideConfig
              ? {
                  ...tryModeGuideConfig,
                  voiceMuted,
                  onToggleVoiceMute: toggleVoiceMute,
                }
              : undefined
          }
        />
      )}

      {toast && (() => {
        const isErr = /fail|error|cannot|invalid|unable/i.test(toast);
        return (
          <div className={`ecm2-toast${isErr ? " error" : ""}`} role="status">
            {isErr ? <AlertTriangle size={14} color="#dc2626" /> : <CheckCircle2 size={14} color="#15803d" />}
            <span>{toast}</span>
          </div>
        );
      })()}

      {isTryMode && tryBuyerNotice && (
        <div
          role="status"
          aria-live="polite"
          className="ecm2-mac-notif"
          style={{
            position: "fixed",
            top: "calc(16px + env(safe-area-inset-top, 0px))",
            right: "14px",
            left: "auto",
            zIndex: 10075,
            width: "min(372px, calc(100vw - 24px))",
            background: "rgba(250, 248, 243, 0.92)",
            backdropFilter: "blur(24px) saturate(185%)",
            WebkitBackdropFilter: "blur(24px) saturate(185%)",
            border: "1px solid rgba(25, 59, 37, 0.22)",
            borderRadius: "18px",
            boxShadow:
              "0 20px 48px rgba(15, 29, 21, 0.22), 0 2px 8px rgba(15, 29, 21, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.85)",
            padding: "13px 14px",
            boxSizing: "border-box",
            animation: "ecmMacNotifSlideIn 0.68s cubic-bezier(0.22, 1, 0.36, 1) both",
            transition: "transform 220ms ease, box-shadow 220ms ease",
          }}
        >
          {/* macOS Notification Header Row */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "8px" }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "7px", minWidth: 0 }}>
              <span
                aria-hidden="true"
                style={{
                  width: "22px",
                  height: "22px",
                  borderRadius: "6px",
                  background: "linear-gradient(135deg, #193b25 0%, #1e6b45 100%)",
                  color: "#ffffff",
                  fontSize: "11px",
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: "0 2px 6px rgba(25, 59, 37, 0.28)",
                  flexShrink: 0,
                }}
              >
                S
              </span>
              <span style={{ fontSize: "11.5px", fontWeight: 700, color: "#334155", letterSpacing: "0.01em" }}>
                SaaSTaxCalc · Buyer Portal
              </span>
            </div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
              <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 500 }}>now</span>
              <button
                type="button"
                onClick={() => setTryBuyerNotice(null)}
                aria-label="Dismiss notification"
                style={{
                  background: "rgba(15, 23, 42, 0.06)",
                  border: "none",
                  borderRadius: "50%",
                  width: "20px",
                  height: "20px",
                  color: "#64748b",
                  cursor: "pointer",
                  padding: 0,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={12} />
              </button>
            </div>
          </div>

          {/* Notification Content */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
            <div
              style={{
                width: "34px",
                height: "34px",
                borderRadius: "10px",
                background: "#eef2e4",
                border: "1px solid #cdd8c0",
                color: "#1e6b45",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                marginTop: "1px",
              }}
            >
              <CheckCircle2 size={17} />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#17231d", lineHeight: 1.3 }}>
                {tryBuyerNotice.companyName} uploaded {tryBuyerNotice.formLabel}
              </div>
              <div style={{ fontSize: "12px", color: "#475569", lineHeight: 1.4, marginTop: "2px" }}>
                {tryBuyerNotice.contactName} uploaded a signed certificate. Open it to review and validate.
              </div>
            </div>
          </div>

          {/* Action Pill */}
          <div style={{ marginTop: "11px" }}>
            <button
              type="button"
              data-try-target="try-open-cert-hub"
              onClick={() => {
                setTryBuyerNotice(null);
                setActiveView("certificates");
                setTryGuideHidden(false);
                setTryPhase("cert_auto_checking");
              }}
              style={{
                width: "100%",
                minHeight: "35px",
                borderRadius: "10px",
                border: "none",
                background: "#193b25",
                color: "#ffffff",
                fontSize: "12.5px",
                fontWeight: 700,
                cursor: "pointer",
                padding: "8px 12px",
                boxShadow: "0 4px 12px rgba(25, 59, 37, 0.2)",
              }}
            >
              Review certificate →
            </button>
          </div>
          <style>{`
            @keyframes ecmMacNotifSlideIn {
              0% { opacity: 0; transform: translate3d(28px, -10px, 0) scale(0.96); }
              100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
            }
            .ecm2-mac-notif:hover {
              transform: translateY(-2px);
              box-shadow: 0 24px 54px rgba(15, 29, 21, 0.28), 0 3px 10px rgba(15, 29, 21, 0.1), inset 0 1px 0 rgba(255, 255, 255, 0.92) !important;
            }
            @media (prefers-reduced-motion: reduce) {
              .ecm2-mac-notif { animation: none !important; }
            }
          `}</style>
        </div>
      )}

      <header className="ecm2-topbar">
        <div className="ecm2-brand-row">
          <button
            type="button"
            className="ecm2-menu-btn"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
          <a href="https://saastaxcalc.com/exemptions/" className="ecm2-brand-logo">
            <span>SaaS</span>
            <span className="ecm2-brand-accent">TaxCalc</span>
          </a>
        </div>

        <div className="ecm2-topbar-right">
          <div
            className="ecm2-global-search"
            // The placeholder tells you where the results will be, so a query
            // typed on another view is never a silent dead end.
            title={
              activeView === "customers"
                ? "Search exempt customers"
                : "Searching takes you to Exempt Customers"
            }
          >
            <Search size={14} className="ecm2-global-search-icon" />
            <input
              type="text"
              placeholder={
                activeView === "customers"
                  ? "Search customers, states, or forms..."
                  : "Search customers — press Enter to open Exempt Customers"
              }
              aria-label="Search exempt customers"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || !search.trim()) return;
                if (activeView !== "customers" && activeView !== "certificates") setActiveView("customers");
                setCustomerTablePage(1);
                e.currentTarget.blur();
              }}
            />
            {search.trim() && (
              <button
                type="button"
                className="ecm2-global-search-clear"
                aria-label="Clear search"
                title="Clear search"
                onClick={() => setSearch("")}
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div className="ecm2-topbar-actions">

          <div
            style={{ position: "relative" }}
            onMouseEnter={openNotifPopover}
            onMouseLeave={scheduleCloseNotif}
            onKeyDown={(e) => {
              if (e.key === "Escape") setNotifOpen(false);
            }}
          >
            <button
              type="button"
              className="ecm2-bell-btn"
              aria-label="Recent notifications"
              aria-expanded={notifOpen}
              onFocus={openNotifPopover}
              onClick={() => {
                setOrgMenuOpen(false);
                setNotifOpen((v) => !v);
              }}
            >
              <Bell size={15} />
              {(metrics.actionNeeded > 0 || metrics.pendingReview > 0 || supportUnreadCount > 0) && <span className="ecm2-bell-dot" />}
            </button>

            {notifOpen && (
              <div
                role="region"
                aria-label="Latest notifications"
                style={{
                  position: "absolute",
                  top: "calc(100% + 7px)",
                  right: 0,
                  width: "min(300px, calc(100vw - 24px))",
                  background: "rgba(250, 251, 247, 0.98)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  border: "1px solid #dfe4d6",
                  borderRadius: "8px",
                  boxShadow: "0 8px 22px rgba(15, 27, 36, 0.14)",
                  zIndex: 60,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "7px 11px",
                    borderBottom: "1px solid #e7ece0",
                    background: "#eef2e4",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#0b141c",
                  }}
                >
                  <span>Latest Notifications</span>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                    <span style={{ fontSize: "10.5px", fontWeight: 600, color: "#667367" }}>
                      {remindCandidates.length > 0 ? `${remindCandidates.length} pending` : "Up to date"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !soundEnabled;
                        setSoundEnabled(next);
                        if (typeof window !== "undefined") {
                          window.localStorage.setItem("st_ecm_notif_sound", next ? "on" : "off");
                        }
                        if (next) playNotificationChime();
                      }}
                      title={soundEnabled ? "Notification sound on (click to mute)" : "Notification sound muted (click to turn on)"}
                      style={{
                        background: "transparent",
                        border: "1px solid #cbd3bf",
                        borderRadius: "4px",
                        padding: "2px 4px",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        color: soundEnabled ? "#1e6b45" : "#8b998c",
                      }}
                    >
                      {soundEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
                    </button>
                  </div>
                </div>

                {supportUnreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      setSettingsTab("contact");
                      setActiveView("settings");
                    }}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      padding: "9px 11px",
                      background: "#edf4ea",
                      border: "none",
                      borderBottom: "1px solid #d5e2cf",
                      color: "#17231d",
                      fontSize: "11.5px",
                      fontWeight: 700,
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <span>New reply from SaaSTaxCalc Support ({supportUnreadCount})</span>
                    <span style={{ fontSize: "10.5px", color: "#1e6b45" }}>Open →</span>
                  </button>
                )}

                {latestNotifications.length === 0 ? (
                  <div style={{ padding: "14px 12px", fontSize: "11.5px", color: "#667367", textAlign: "center" }}>
                    All caught up — no recent alerts.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column" }}>
                    {latestNotifications.map((n, idx) => {
                      const dotColor =
                        n.tone === "red"
                          ? "#c96b4b"
                          : n.tone === "amber"
                            ? "#d97706"
                            : n.tone === "blue"
                              ? "#1e6b45"
                              : "#8b998c";
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            if (n.customer) {
                              openCustomerSidePanel(n.customer.id, "review");
                            } else {
                              setActiveView("alerts");
                            }
                          }}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "8px",
                            padding: "8px 11px",
                            textAlign: "left",
                            background: "transparent",
                            border: "none",
                            borderBottom: idx < latestNotifications.length - 1 ? "1px solid #e7ece0" : "none",
                            cursor: "pointer",
                            width: "100%",
                          }}
                        >
                          <span
                            style={{
                              width: "7px",
                              height: "7px",
                              borderRadius: "50%",
                              background: dotColor,
                              marginTop: "4px",
                              flexShrink: 0,
                            }}
                          />
                          <span style={{ minWidth: 0, flex: 1 }}>
                            <span
                              style={{
                                display: "block",
                                fontSize: "11.5px",
                                fontWeight: 700,
                                color: "#0b141c",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {n.title}
                            </span>
                            <span
                              style={{
                                display: "block",
                                fontSize: "10.5px",
                                color: "#667367",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                marginTop: "1px",
                              }}
                            >
                              {n.meta}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    setActiveView("alerts");
                  }}
                  style={{
                    width: "100%",
                    padding: "6px 11px",
                    border: "none",
                    borderTop: "1px solid #e7ece0",
                    background: "#eef2e4",
                    color: "#1e6b45",
                    fontSize: "11px",
                    fontWeight: 700,
                    cursor: "pointer",
                    textAlign: "center",
                  }}
                >
                  View all alerts &amp; reminders →
                </button>
              </div>
            )}
          </div>

          <div className="ecm2-org-wrap">
            <button
              type="button"
              className="ecm2-org-btn"
              onClick={() => {
                setNotifOpen(false);
                setOrgMenuOpen((v) => !v);
              }}
            >
              <span className="ecm2-org-avatar">{orgInitial}</span>
              <span style={{ maxWidth: "140px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {orgDisplayName}
              </span>
              <ChevronDown size={13} />
            </button>

            {orgMenuOpen && (
              <div className="ecm2-org-menu" onMouseLeave={() => setOrgMenuOpen(false)}>
                {entities.length > 1 && (
                  <>
                    <div style={{ padding: "4px 10px", fontSize: "10.5px", fontWeight: 700, color: "#556256" }}>
                      Switch Entity
                    </div>
                    {entities.map((ent) => (
                      <button
                        key={ent.id}
                        type="button"
                        className="ecm2-org-menu-item"
                        style={{ fontWeight: ent.id === ws.org.id ? 700 : 500 }}
                        onClick={() => handleSwitchEntity(ent.id)}
                      >
                        <Building2 size={13} /> {ent.companyName}
                      </button>
                    ))}
                    <div style={{ height: "1px", background: "#e2e8f0", margin: "4px 0" }} />
                  </>
                )}
                <button
                  type="button"
                  className="ecm2-org-menu-item"
                  onClick={() => {
                    setActiveView("settings");
                    setOrgMenuOpen(false);
                  }}
                >
                  <Settings size={13} /> Settings, Branding &amp; Billing
                </button>
                <button
                  type="button"
                  className="ecm2-org-menu-item"
                  onClick={() => {
                    setShowNexusModal(true);
                    setOrgMenuOpen(false);
                  }}
                >
                  <MapPin size={13} /> My Nexus States
                </button>
                <a
                  href="https://saastaxcalc.com/"
                  className="ecm2-org-menu-item"
                  style={{ textDecoration: "none", color: "#193b25" }}
                >
                  <ArrowLeft size={13} /> SaaSTaxCalc Homepage
                </a>
                <button
                  type="button"
                  className="ecm2-org-menu-item"
                  style={{ color: "#b91c1c" }}
                  onClick={handleLogout}
                >
                  <LogOut size={13} /> Log Out
                </button>
              </div>
            )}
          </div>
          </div>
        </div>
      </header>

      <div className="ecm2-body">
        {mobileMenuOpen && !(activeView === "settings" && Boolean(checkoutStatus)) && (
          <div className="ecm2-sidebar-backdrop" onClick={() => setMobileMenuOpen(false)} aria-hidden="true" />
        )}
        {!(activeView === "settings" && Boolean(checkoutStatus)) && (
        <aside className={`ecm2-sidebar ${mobileMenuOpen ? "open" : ""}`}>
          <nav className="ecm2-sidebar-nav" aria-label="Dashboard navigation">
            {navGroups.map((group) => (
              <div key={group.label} className="ecm2-nav-group">
                <div className="ecm2-nav-group-label">{group.label}</div>
                {group.items.map((item) => {
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`ecm2-nav-btn${isActive ? " active" : ""}`}
                      aria-current={isActive ? "page" : undefined}
                      onClick={() => {
                        setActiveView(item.id);
                        setMobileMenuOpen(false);
                      }}
                    >
                      <span className="ecm2-nav-icon" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span className="ecm2-nav-label">{item.label}</span>
                      {item.pendingDotTitle && (
                        <span
                          className="ecm2-nav-pending-dot"
                          title={item.pendingDotTitle}
                          aria-label={item.pendingDotTitle}
                        />
                      )}
                      {item.badge !== undefined && (
                        <span
                          className={`ecm2-nav-badge${item.badgeTone === "alert" ? " alert" : ""}`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="ecm2-sidebar-footer">
            <button
              type="button"
              className={`ecm2-side-readiness${activeView === "compliance" ? " active" : ""}`}
              onClick={() => {
                setActiveView("compliance");
                setMobileMenuOpen(false);
              }}
              title="Open Compliance & Audit Readiness"
            >
              <div className="ecm2-side-readiness-top">
                <span className="ecm2-side-readiness-label">Audit Readiness</span>
                <span className="ecm2-side-readiness-pct">{metrics.readiness}%</span>
              </div>
              <div className="ecm2-side-readiness-bar" aria-hidden="true">
                <div
                  className={`ecm2-side-readiness-fill${metrics.total > 0 && metrics.readiness < 50 ? " warn" : ""}`}
                  style={{ width: `${Math.max(0, Math.min(100, metrics.readiness))}%` }}
                />
              </div>
              <div className="ecm2-side-readiness-sub">
                {metrics.total === 0
                  ? "Add customers to track"
                  : metrics.actionNeeded > 0
                    ? `${metrics.valid} of ${metrics.total} valid · ${metrics.actionNeeded} need action`
                    : `${metrics.valid} of ${metrics.total} valid`}
              </div>
            </button>

            {perms.canManageTeam && (
              <button
                type="button"
                className={`ecm2-nav-btn${activeView === "settings" ? " active" : ""}`}
                aria-current={activeView === "settings" ? "page" : undefined}
                onClick={() => {
                  setActiveView("settings");
                  setMobileMenuOpen(false);
                }}
              >
                <span className="ecm2-nav-icon" aria-hidden="true">
                  <Settings size={16} />
                </span>
                <span className="ecm2-nav-label">Settings</span>
              </button>
            )}
          </div>
        </aside>
        )}

        <main className="ecm2-main">
          {isRealOwner && isPreviewingRole && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                padding: "9px 14px",
                borderRadius: "6px",
                border: "1.5px solid #d97706",
                background: "#fffbeb",
                fontSize: "12.5px",
                color: "#78350f",
                marginBottom: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <strong>Role Preview Active:</strong>
                <span>
                  Viewing workspace as <strong>{perms.label}</strong>. Dashboard controls reflect this role.
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                {(["reviewer", "operator", "viewer"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={`ecm2-act-btn ${activeMember.role === r ? "primary" : ""}`}
                    onClick={() => {
                      const nextWs = setOwnerPreviewRole(ws, r);
                      setWs(nextWs);
                      if (activeView === "settings") setActiveView("dashboard");
                    }}
                  >
                    {ECM_ROLE_META[r].shortLabel}
                  </button>
                ))}
                <button
                  type="button"
                  className="ecm2-act-btn primary"
                  onClick={() => {
                    const nextWs = setOwnerPreviewRole(ws, null);
                    setWs(nextWs);
                    showToast("Returned to Owner / Admin view.");
                  }}
                >
                  Exit Preview (Owner)
                </button>
              </div>
            </div>
          )}
          {qaMode && (
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                padding: "8px 12px",
                borderRadius: "5px",
                border: "1.5px dashed #2c5e3f",
                background: "#f5f6f0",
                fontSize: "12px",
                color: "#17231d",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                <strong>Plan QA Sandbox (?qa=1):</strong>
                <button type="button" className={`ecm2-act-btn ${ws.org.planTier === "starter" ? "primary" : ""}`} onClick={() => handleQaSwitchPlan("starter")}>
                  Starter (100 / 2 seats)
                </button>
                <button type="button" className={`ecm2-act-btn ${ws.org.planTier === "growth" ? "primary" : ""}`} onClick={() => handleQaSwitchPlan("growth")}>
                  Growth (500 / 5 seats / Branding)
                </button>
                <button type="button" className={`ecm2-act-btn ${ws.org.planTier === "firm" ? "primary" : ""}`} onClick={() => handleQaSwitchPlan("firm")}>
                  CPA Firm (2,000 / Unlim / Multi-Entity)
                </button>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                <button type="button" className="ecm2-act-btn" onClick={() => handleQaSeedDemoCerts(99)}>
                  Seed 99 Certs
                </button>
                <button type="button" className="ecm2-act-btn" onClick={() => handleQaSeedDemoCerts(499)}>
                  Seed 499 Certs
                </button>
                <button type="button" className="ecm2-act-btn" onClick={handleQaClearDemoCerts}>
                  Clear Demo Certs
                </button>
              </div>
            </div>
          )}
          {trialStatus.state === "pending_payment" ? (
            <EcmCardTrialGate
              ws={ws}
              onRefreshStatus={() => {
                void (async () => {
                  try {
                    const pendingSessionId =
                      typeof window !== "undefined"
                        ? window.sessionStorage.getItem("ecm_pending_checkout_session_id") ||
                          window.localStorage.getItem("ecm_pending_checkout_session_id") ||
                          ""
                        : "";
                    await fetch("/api/ecm/dodo-checkout/", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        action: "sync",
                        session_id: pendingSessionId || undefined,
                        force_refresh: true,
                      }),
                    });
                  } catch {}
                  const { ws: synced } = await pullWorkspaceFromCloud(ws.org, ws, { includeLogs: false });
                  setWs(synced);
                  if (synced.org.subscriptionStatus !== "pending_payment") {
                    showToast("Your 14-day free trial is now unlocked!");
                  } else {
                    showToast("Still waiting for Dodo Payments confirmation — try again in a few seconds.");
                  }
                })();
              }}
            />
          ) : (
            <>
          {!isTryMode && siteBannerStatus?.siteControls?.maintenanceMode && (
            <div
              role="status"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "11px 16px",
                marginBottom: "14px",
                borderRadius: "12px",
                background: "#fef3c7",
                border: "1px solid #f59e0b",
                color: "#78350f",
                fontSize: "13px",
                fontWeight: 500,
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0 }} />
              <span>{siteBannerStatus.siteControls.maintenanceMessage}</span>
            </div>
          )}

          {!isTryMode &&
            siteBannerStatus?.announcement?.enabled &&
            siteBannerStatus.announcement.title &&
            siteBannerStatus.announcement.id !== dismissedAnnouncementId && (() => {
              const ann = siteBannerStatus.announcement;
              const palette =
                ann.tone === "alert"
                  ? { bg: "#fef2f2", border: "#fca5a5", text: "#991b1b" }
                  : ann.tone === "warning"
                    ? { bg: "#fffbeb", border: "#fcd34d", text: "#92400e" }
                    : ann.tone === "success"
                      ? { bg: "#f0fdf4", border: "#86efac", text: "#166534" }
                      : { bg: "#f3f5ec", border: "#c5cfc0", text: "#17231d" };
              return (
                <div
                  role="status"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "10px",
                    padding: "12px 16px",
                    marginBottom: "14px",
                    borderRadius: "12px",
                    background: palette.bg,
                    border: `1px solid ${palette.border}`,
                    color: palette.text,
                    fontSize: "13px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0, flex: 1 }}>
                    <Megaphone size={16} style={{ flexShrink: 0 }} />
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "baseline" }}>
                      <strong style={{ fontWeight: 700 }}>{ann.title}</strong>
                      {ann.message && <span>{ann.message}</span>}
                    </div>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {ann.ctaLabel && ann.ctaUrl && (
                      <a
                        href={ann.ctaUrl}
                        target={ann.ctaUrl.startsWith("http") ? "_blank" : undefined}
                        rel={ann.ctaUrl.startsWith("http") ? "noopener noreferrer" : undefined}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "5px",
                          padding: "6px 12px",
                          borderRadius: "999px",
                          background: "#17231d",
                          color: "#ffffff",
                          fontSize: "12px",
                          fontWeight: 600,
                          textDecoration: "none",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {ann.ctaLabel}
                        <ArrowUpRight size={13} />
                      </a>
                    )}
                    <button
                      type="button"
                      aria-label="Dismiss announcement"
                      onClick={() => {
                        setDismissedAnnouncementId(ann.id);
                        try {
                          sessionStorage.setItem("stc_dismissed_announcement_id", ann.id);
                        } catch {
                          /* ignore */
                        }
                      }}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: "26px",
                        height: "26px",
                        borderRadius: "999px",
                        border: "none",
                        background: "transparent",
                        color: palette.text,
                        cursor: "pointer",
                      }}
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
              );
            })()}

          {(activeView === "dashboard" || trialStatus.state === "on_hold_grace" || trialStatus.state === "on_hold") &&
            trialStatus.state !== "active" &&
            !(
              !trialStatus.isLocked &&
              trialStatus.state !== "on_hold_grace" &&
              (ws.org.planTier === "firm" ||
                (ws.org.planTier === "growth" && trialStatus.hasAutoBilling))
            ) && (
            <div
              role="status"
              className="ecm2-trial-banner"
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                marginBottom: "14px",
                padding: "9px 14px",
                borderRadius: "8px",
                border: trialStatus.isLocked
                  ? "1px solid #f1c3b7"
                  : trialStatus.isUrgent
                    ? "1px solid #ebd08c"
                    : "1px solid #cbd3bf",
                background: trialStatus.isLocked
                  ? "linear-gradient(180deg, #fdf3f1 0%, #fcedea 100%)"
                  : trialStatus.isUrgent
                    ? "linear-gradient(180deg, #fdfaf0 0%, #fcf4df 100%)"
                    : "linear-gradient(180deg, #fafbf7 0%, #eef2e4 100%)",
                color: trialStatus.isLocked
                  ? "#b53f24"
                  : trialStatus.isUrgent
                    ? "#9a5b08"
                    : "#17231d",
                fontSize: "12.5px",
                boxShadow: "0 1px 2px rgba(15, 27, 36, 0.05)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0, flex: "1 1 auto" }}>
                <Clock size={14} style={{ flexShrink: 0 }} />
                {trialStatus.state === "on_hold_grace" ? (
                  <span>
                    <strong>Renewal payment failed</strong> ·{" "}
                    <strong>
                      {trialStatus.graceDaysRemaining} {trialStatus.graceDaysRemaining === 1 ? "day" : "days"} left in your 5-day grace period
                    </strong>{" "}
                    — update your payment method in Settings to keep uninterrupted access.
                  </span>
                ) : trialStatus.isLocked ? (
                  <span>
                    <strong>Your 14-day free trial has ended</strong>
                    {trialStatus.formattedEndDate ? ` (${trialStatus.formattedEndDate})` : ""}. Your existing certificates and audit exports remain safe — upgrade your plan to add customers or send new requests.
                  </span>
                ) : (
                  <span>
                    <strong>14-Day Free Trial</strong> ·{" "}
                    <strong>{trialStatus.detailedCountdown}</strong>
                    {trialStatus.formattedEndDate ? ` (ends ${trialStatus.formattedEndDate})` : ""}. Enjoy full access to all exemption tools.
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSettingsTab("billing");
                  setActiveView("settings");
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "5px 12px",
                  borderRadius: "6px",
                  background: trialStatus.isLocked
                    ? "#b53f24"
                    : "#0f1b24",
                  color: "#fafbf7",
                  fontWeight: 700,
                  fontSize: "12px",
                  border: "1px solid rgba(0,0,0,0.18)",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {trialStatus.isLocked
                  ? "Choose a Plan →"
                  : trialStatus.hasAutoBilling
                    ? "Manage Billing"
                    : "Upgrade Plan →"}
              </button>
            </div>
          )}
          {activeView === "dashboard" && (
            <EcmComplianceOverviewView
              ws={ws}
              timeRange={timeRange}
              onChangeTimeRange={setTimeRange}
              perms={perms}
              canBulkImport={canBulkImport}
              selectedIds={selectedIds}
              onToggleSelectOne={toggleSelectOne}
              onToggleSelectMany={(ids, select) => {
                if (select) {
                  setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
                } else {
                  const removeSet = new Set(ids);
                  setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
                }
              }}
              onOpenAddCustomer={() => openAddCustomerIfAllowed("single")}
              onToggleImportPopover={(el) => {
                if (trialStatus.isLocked) {
                  showToast("Your 14-day free trial has ended. Choose a plan in Settings to import customers.");
                  setSettingsTab("billing");
                  setActiveView("settings");
                  return;
                }
                setShowExportPicker(false);
                setImportAnchorEl(el);
                setShowImportPicker((prev) => (importAnchorEl === el ? !prev : true));
              }}
              onToggleExportPopover={(el) => {
                setShowImportPicker(false);
                setExportAnchorEl(el);
                setShowExportPicker((prev) => (exportAnchorEl === el ? !prev : true));
              }}
              importBtnRef={importBtnRef}
              exportBtnRef={exportBtnRef}
              showImportPicker={showImportPicker}
              showExportPicker={showExportPicker}
              onOpenRemindersModal={() => {
                if (trialStatus.isLocked) {
                  showToast("Your 14-day free trial has ended. Choose a plan in Settings to schedule reminders.");
                  setSettingsTab("billing");
                  setActiveView("settings");
                  return;
                }
                setShowImportPicker(false);
                setShowExportPicker(false);
                setShowRemindModal(true);
              }}
              onOpenBulkEdit={() => setShowBulkEditModal(true)}
              onBulkDelete={handleBulkDelete}
              onOpenNexusModal={() => setShowNexusModal(true)}
              onRefresh={() => void refreshFromStorage()}
              onNavigateView={(view) => setActiveView(view)}
              onOpenCustomerDrawer={(customerId, tab) => openCustomerSidePanel(customerId, tab || "details")}
              onSendRequest={(customer) => void handleSendRequest(customer)}
              onEditCustomer={(customer) => setEditCustomer(customer)}
              onOpenPortalAndCopy={(customer) => void handleOpenPortalAndCopy(customer)}
              onCopyPortalLink={async (customer) => {
                const url = buildBuyerUploadLink(customer.uploadToken, customer, ws.org, ws.branding);
                await navigator.clipboard.writeText(url).catch(() => {});
                showToast(`Copied portal link for ${customer.companyName}.`);
              }}
              onDeleteCustomer={async (customer) => {
                if (!perms.canManageCustomers) return;
                if (!window.confirm(`Delete ${customer.companyName}?`)) return;
                const prevWs = ws;
                const nextWs = deleteExemptCustomers(ws, [customer.id], { deferCloudSave: true });
                setWsWithoutFullSync(nextWs);
                const fastRes = await fastDeleteCustomersInCloud([customer.id], prevWs);
                if (!fastRes.ok) {
                  writeOrgWorkspace(prevWs);
                  setWsWithoutFullSync(prevWs);
                  showToast(fastRes.error || "Could not delete customer in the cloud. Reverted.");
                  return;
                }
                await reportConfirmedDelete(nextWs, `Deleted ${customer.companyName}.`);
              }}
              inspectCustomerId={inspectCustomerId}
            />
          )}

          {activeView === "customers" && (
            <>
              <div className="ecm2-page-head">
                <div className="ecm2-page-title-group">
                  <h1 className="ecm2-page-title">Exempt Customers</h1>
                  <span className="ecm2-page-subtitle">
                    Keep track of your tax-exempt accounts, billing contacts, upload links, and renewal follow-ups.
                  </span>
                </div>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {perms.canManageCustomers && (
                    <>
                      <button
                        type="button"
                        className="ecm2-btn-outline"
                        aria-haspopup="dialog"
                        onClick={(e) => {
                          if (trialStatus.isLocked) {
                            showToast("Your 14-day free trial has ended. Choose a plan in Settings to import customers.");
                            setSettingsTab("billing");
                            setActiveView("settings");
                            return;
                          }
                          setShowExportPicker(false);
                          setImportAnchorEl(e.currentTarget);
                          setShowImportPicker((prev) => (importAnchorEl === e.currentTarget ? !prev : true));
                        }}
                      >
                        <Upload size={13} /> Bulk Import <ChevronDown size={12} />
                      </button>
                      <button
                        type="button"
                        className="ecm2-btn-outline"
                        onClick={() => {
                          if (trialStatus.isLocked) {
                            showToast("Your 14-day free trial has ended. Choose a plan in Settings to upload certificates.");
                            setSettingsTab("billing");
                            setActiveView("settings");
                            return;
                          }
                          setShowBulkOcrModal(true);
                        }}
                      >
                        <Sparkles size={13} /> Bulk PDFs
                      </button>
                      <button
                        type="button"
                        className="ecm2-act-review"
                        style={{ height: "32px", padding: "0 12px" }}
                        onClick={() => openAddCustomerIfAllowed("single")}
                      >
                        <Plus size={13} /> Add Customer
                      </button>
                    </>
                  )}
                </div>
              </div>
              {renderCustomersPanel("All Customers")}
            </>
          )}

          {activeView === "certificates" && (
            <EcmCertificatesVaultView
              ws={ws}
              canReviewCerts={perms.canReviewCerts}
              canManageCustomers={perms.canManageCustomers}
              isTryReviewStep={isTryMode && (tryStep === "cert_auto_checking" || tryStep === "cert_ready_approve" || tryStep === "review_approve")}
              tryHighlightCustomerId={isTryMode ? tryCustomerId : null}
              onTryAutoCheckComplete={() => {
                if (isTryMode && tryPhase === "cert_auto_checking") {
                  setTryPhase("cert_ready_approve");
                  emitMascotEvent("happy", 2200);
                }
              }}
              globalSearch={search}
              onApproveCertificate={async (cust, cert) => {
                const nextWs = approveCertificate(ws, cust.id, "Approved from Certificates Hub.", cert.id);
                if (isTryMode) {
                  writeOrgWorkspace(nextWs);
                  setWs(nextWs);
                  emitMascotEvent("celebrate", 2600);
                  showToast(`Approved ${cust.companyName}. Certificate is now valid.`);
                  if (cust.id === tryCustomerId || !tryCompleted) {
                    setTryCompleted(true);
                    setShowTryConfetti(true);
                    setTryGuideHidden(false);
                    setTryPhase("celebrating");
                    if (tryCelebrateTimerRef.current) clearTimeout(tryCelebrateTimerRef.current);
                    tryCelebrateTimerRef.current = setTimeout(() => {
                      setShowTryConfetti(false);
                      setShowTrySignupFunnel(true);
                      setTryPhase("funnel_open");
                    }, 2800);
                  }
                  return;
                }
                const approvedLog = nextWs.emailLogs[0];
                setWs(nextWs);
                await syncWorkspaceToCloud(nextWs);
                void cancelCustomerScheduledReminders([cust.id], "Certificate approved");
                emitMascotEvent("celebrate", 2400);
                if (approvedLog) {
                  await deliverLogsLive(nextWs, [approvedLog], `Approved ${cust.companyName} and sent confirmation.`);
                } else {
                  showToast(`Approved ${cust.companyName}.`);
                }
              }}
              onBulkApproveCertificates={async (entries) => {
                if (entries.length === 0) return;
                let nextWs = ws;
                const collectedLogs: EcmEmailLog[] = [];
                for (const { customer, cert } of entries) {
                  const prevFirstLogId = nextWs.emailLogs[0]?.id;
                  nextWs = approveCertificate(nextWs, customer.id, "Approved in bulk from Certificates Hub.", cert.id);
                  const newestLog = nextWs.emailLogs[0];
                  if (newestLog && newestLog.id !== prevFirstLogId) {
                    collectedLogs.push(newestLog);
                  }
                }
                setWs(nextWs);
                const saved = await syncWorkspaceToCloud(nextWs);
                void cancelCustomerScheduledReminders(
                  entries.map((e) => e.customer.id),
                  "Certificate approved"
                );
                emitMascotEvent("celebrate", 2400);
                if (collectedLogs.length > 0) {
                  await deliverLogsLive(
                    nextWs,
                    collectedLogs,
                    `Approved ${entries.length} selected certificate${entries.length === 1 ? "" : "s"}.`
                  );
                } else {
                  showSaveToast(
                    `Approved ${entries.length} selected certificate${entries.length === 1 ? "" : "s"}.`,
                    saved
                  );
                }
              }}
              onRequestCorrection={async (cust, cert, reason) => {
                const nextWs = requestCertificateFix(ws, cust.id, reason, cert.id);
                const fixLog = nextWs.emailLogs[0];
                setWs(nextWs);
                await syncWorkspaceToCloud(nextWs);
                if (fixLog) {
                  await deliverLogsLive(nextWs, [fixLog], `Sent correction request to ${cust.companyName}.`);
                } else {
                  showToast(`Requested correction from ${cust.companyName}.`);
                }
              }}
              onOpenReviewModal={(cust) => openCustomerSidePanel(cust.id, "review")}
              onEditCustomer={(cust) => setEditCustomer(cust)}
              onOpenAddCustomer={() => openAddCustomerIfAllowed("single")}
              onOpenBulkPdf={() => {
                if (!canBulkImport) {
                  requestGrowthUpgrade("Bulk PDF Certificate Scanning");
                  return;
                }
                if (trialStatus.isLocked) {
                  showToast("Your 14-day free trial has ended. Choose a plan in Settings to upload certificates.");
                  setSettingsTab("billing");
                  setActiveView("settings");
                  return;
                }
                setShowBulkOcrModal(true);
              }}
              onOpenBulkImport={(anchorEl) => {
                if (trialStatus.isLocked) {
                  showToast("Your 14-day free trial has ended. Choose a plan in Settings to import customers.");
                  setSettingsTab("billing");
                  setActiveView("settings");
                  return;
                }
                setShowExportPicker(false);
                setImportAnchorEl(anchorEl);
                setShowImportPicker((prev) => (importAnchorEl === anchorEl ? !prev : true));
              }}
              onSaveNotes={async (cust, notes) => {
                const nextWs = updateExemptCustomer(ws, cust.id, {
                  customerCode: cust.customerCode,
                  companyName: cust.companyName,
                  contactName: cust.contactName,
                  contactEmail: cust.contactEmail,
                  ccEmails: cust.ccEmails,
                  stateCode: cust.stateCode,
                  additionalStates: cust.additionalStates,
                  exemptionType: cust.exemptionType,
                  expectedForm: cust.expectedForm,
                  labels: cust.labels,
                  internalNotes: notes,
                });
                setWs(nextWs);
                const saved = await syncWorkspaceToCloud(nextWs);
                showSaveToast(`Saved notes for ${cust.companyName}.`, saved);
              }}
              onSaveGoodFaithChecks={handleSaveGoodFaithChecks}
              onDownloadDefensePacket={async (cust) => {
                try {
                  const res = await downloadCustomerDefensePacket({
                    org: ws.org,
                    customer: cust,
                    auditEvents: ws.auditEvents || [],
                  });
                  showToast(`Defense Packet downloaded (${res.fileName}).`);
                } catch {
                  showToast("Could not generate Defense Packet.");
                }
              }}
              onToast={(msg) => showToast(msg)}
              isTryMode={isTryMode}
              onPromptTrySignup={() => {
                setShowTrySignupFunnel(true);
                setTryPhase("funnel_open");
              }}
              onUploadDemoCertificate={(payload: DemoCertificateUploadPayload) => {
                const resolvedState =
                  payload.extracted.stateCode || payload.customer.stateCode || "CA";
                const resolvedForm =
                  payload.extracted.formNumber || payload.customer.expectedForm || "Resale Certificate";
                let nextWs = addCertificateToCustomer(ws, payload.customer.id, {
                  stateCode: resolvedState,
                  coveredStates: [resolvedState],
                  exemptionType: payload.customer.exemptionType || "resale",
                  formNumber: resolvedForm,
                  taxId: payload.extracted.taxId || "",
                  signedDate: payload.extracted.signedDate || new Date().toISOString().slice(0, 10),
                  expirationDate: payload.extracted.expirationDate || "Blanket / No Expiration",
                  fileName: payload.fileName,
                  fileDataUrl: payload.fileDataUrl,
                  autoApprove: false,
                });
                const metaEntry = {
                  code: "__CHECKLIST_META__",
                  severity: "warning" as const,
                  message: JSON.stringify({
                    aiExtracted: payload.extracted,
                    aiScannedAt: payload.extracted.scannedAt,
                  }),
                };
                nextWs = {
                  ...nextWs,
                  customers: nextWs.customers.map((c) => {
                    if (c.id !== payload.customer.id || !c.certificate) return c;
                    const existingIssues = (c.certificate.validationIssues || []).filter(
                      (x) => x.code !== "__CHECKLIST_META__"
                    );
                    const updatedCert = {
                      ...c.certificate,
                      mimeType: payload.mimeType,
                      fileSizeBytes: payload.fileSizeBytes,
                      validationIssues: [...existingIssues, metaEntry],
                    };
                    return {
                      ...c,
                      certificate: updatedCert,
                      certificates: (c.certificates || []).map((cert) =>
                        cert.id === updatedCert.id ? updatedCert : cert
                      ),
                    };
                  }),
                };
                writeOrgWorkspace(nextWs);
                setWs(nextWs);
                emitMascotEvent("celebrate", 2000);
              }}
            />
          )}

          {activeView === "forms" && (
            <EcmFormsLibraryView
              ws={ws}
              formsSearch={formsSearch}
              onChangeFormsSearch={setFormsSearch}
              formsModeFilter={formsModeFilter}
              onChangeFormsModeFilter={setFormsModeFilter}
              onOpenNexusModal={() => setShowNexusModal(true)}
              canEditNexus={perms.canManageTeam}
            />
          )}

          {activeView === "compliance" && (
            <>
              <div className="ecm2-page-head">
                <div className="ecm2-page-title-group">
                  <h1 className="ecm2-page-title">Nexus &amp; Compliance Footprint</h1>
                  <span className="ecm2-page-subtitle">
                    Track your state sales tax permits, spot audit gaps, and check certificate coverage state by state.
                  </span>
                </div>
                {perms.canManageTeam && (
                  <button
                    type="button"
                    className="ecm2-act-review"
                    style={{ height: "34px", padding: "0 14px" }}
                    onClick={() => {
                      setNexusModalFocusState(null);
                      setShowNexusModal(true);
                    }}
                  >
                    <MapPin size={13} /> Edit Nexus States
                  </button>
                )}
              </div>

              <EcmStateExposurePanel
                ws={ws}
                onInspectState={(code) => {
                  setStateFilter(code);
                  setStatusFilter("ALL");
                  setSearch("");
                  setFormFilter("ALL");
                  setNexusFilter("ALL");
                  setCustomerTablePage(1);
                  setActiveView("customers");
                }}
                onInspectCustomer={(customerId, tab) => openCustomerSidePanel(customerId, tab || "details")}
                onExportStateZip={(code) => handleDownloadAuditZip(code)}
                exportingStateCode={exportingZipScope}
                canExportAudit={perms.canExportAudit}
                onEditNexus={(focusCode) => {
                  setNexusModalFocusState(focusCode || null);
                  setShowNexusModal(true);
                }}
                canEditNexus={perms.canManageTeam}
              />
            </>
          )}

          {activeView === "reports" && (
            <EcmReportsView
              ws={ws}
              availableStates={availableStates}
              exportStateScope={exportStateScope}
              onChangeExportStateScope={setExportStateScope}
              onDownloadAuditZip={handleDownloadAuditZip}
              onToast={showToast}
              onOpenCustomerDrawer={(customerId, tab) => openCustomerSidePanel(customerId, tab || "details")}
              onNavigateToAlerts={() => setActiveView("alerts")}
              isLoading={reportsLogsLoading}
              canExportAudit={perms.canExportAudit}
              canManageSettings={perms.canManageTeam}
              isAccountLocked={trialStatus.isLocked}
              onOpenBilling={() => {
                setSettingsTab("billing");
                setActiveView("settings");
              }}
              onSaveDigestSettings={async (cadence, recipientEmail) => {
                if (!perms.canManageTeam) {
                  showToast("Only workspace Owners and Admins can update scheduled digest settings.");
                  return false;
                }
                if (trialStatus.isLocked) {
                  showToast("Your account is paused. Upgrade your plan in Settings to change digest schedules.");
                  return false;
                }
                const trimmedEmail = recipientEmail.trim().toLowerCase();
                const fallbackEmail = (ws.org.replyToEmail || ws.org.email || "").trim().toLowerCase();
                const targetEmail = trimmedEmail || fallbackEmail;

                const applyLocalDigestUpdate = (
                  savedCadence: "off" | "weekly" | "monthly",
                  savedEmail: string
                ) => {
                  const nextWs: EcmWorkspaceState = {
                    ...ws,
                    branding: {
                      ...(ws.branding || {}),
                      digestCadence: savedCadence,
                      digestRecipientEmail: savedEmail,
                    },
                    auditEvents: [
                      {
                        id: `aud_${Date.now()}`,
                        actor: ws.org.fullName || ws.org.email,
                        action: "DIGEST_SETTINGS_UPDATED",
                        details:
                          savedCadence === "off"
                            ? "Paused scheduled compliance digest."
                            : `Scheduled ${savedCadence} compliance digest to ${savedEmail}.`,
                        createdAt: new Date().toISOString(),
                      },
                      ...ws.auditEvents,
                    ],
                  };
                  writeOrgWorkspace(nextWs);
                  setWs(nextWs);
                };

                if (isLocalDemoOrg(ws.org) || isTryMode) {
                  applyLocalDigestUpdate(cadence, targetEmail);
                  showToast(
                    cadence === "off"
                      ? "Scheduled compliance digest paused."
                      : `Saved ${cadence} compliance digest schedule.`
                  );
                  return true;
                }

                try {
                  const res = await fetch("/api/ecm/validate-certificate/", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({
                      action: "save_digest_settings",
                      org_id: ws.org.id,
                      digest_cadence: cadence,
                      digest_recipient_email: targetEmail,
                    }),
                  });
                  const data = await res.json().catch(() => null);
                  if (!res.ok || !data?.ok) {
                    showToast(
                      data?.error || "Could not save compliance digest settings. Please try again."
                    );
                    return false;
                  }
                  const savedCadence: "off" | "weekly" | "monthly" =
                    data.digest_cadence === "weekly" || data.digest_cadence === "monthly"
                      ? data.digest_cadence
                      : "off";
                  const savedEmail =
                    typeof data.digest_recipient_email === "string"
                      ? data.digest_recipient_email
                      : targetEmail;
                  applyLocalDigestUpdate(savedCadence, savedEmail);
                  showToast(
                    savedCadence === "off"
                      ? "Scheduled compliance digest paused."
                      : `Saved ${savedCadence} compliance digest schedule.`
                  );
                  return true;
                } catch {
                  showToast("Could not reach the server to save digest settings. Please try again.");
                  return false;
                }
              }}
              onSaveSavedReports={async (entries) => {
                if (!perms.canExportAudit || trialStatus.isLocked) return;
                const prevWs = ws;
                const nextWs: EcmWorkspaceState = {
                  ...ws,
                  branding: {
                    ...(ws.branding || {}),
                    savedReports: entries,
                  },
                };
                writeOrgWorkspace(nextWs);
                setWs(nextWs);
                if (isLocalDemoOrg(ws.org) || isTryMode) return;
                try {
                  const res = await fetch("/api/ecm/validate-certificate/", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({
                      action: "save_saved_reports",
                      org_id: ws.org.id,
                      saved_reports: entries,
                    }),
                  });
                  const data = await res.json().catch(() => null);
                  if (!res.ok || !data?.ok) {
                    writeOrgWorkspace(prevWs);
                    setWs(prevWs);
                    showToast(data?.error || "Could not save report history. Please try again.");
                    return;
                  }
                  if (Array.isArray(data.saved_reports)) {
                    const syncedWs: EcmWorkspaceState = {
                      ...nextWs,
                      branding: {
                        ...(nextWs.branding || {}),
                        savedReports: data.saved_reports,
                      },
                    };
                    writeOrgWorkspace(syncedWs);
                    setWs(syncedWs);
                  }
                } catch {
                  writeOrgWorkspace(prevWs);
                  setWs(prevWs);
                  showToast("Could not reach the server to save report history. Please try again.");
                }
              }}
            />
          )}

          {activeView === "alerts" && (
            <EcmAlertsRemindersView
              ws={ws}
              remindCandidates={remindCandidates}
              allCampaigns={allCampaigns}
              scheduleTick={scheduleTick}
              canManageCustomers={perms.canManageCustomers}
              canSendEmails={perms.canSendEmails}
              canManageTeam={perms.canManageTeam}
              onOpenScheduleModal={(ids) => {
                setRemindPreselectIds(ids);
                setShowRemindModal(true);
              }}
              onOpenAutoModal={() => {
                setRemindPreselectIds(undefined);
                setShowAutoRemindersModal(true);
              }}
              onSendReminder={(customer, override) => {
                void handleSendRequest(customer, override);
              }}
              onOpenCustomerDrawer={(customerId, tab) =>
                openCustomerSidePanel(customerId, tab || "details")
              }
              onEditCustomer={(c) => setEditCustomer(c)}
              onCopyPortalLink={(c) => void handleOpenPortalAndCopy(c)}
              onUpdateAssociatedUsers={handleUpdateAssociatedUsers}
              onSelectCampaign={(camp) => setSelectedCampaign(camp)}
              onPreviewEmail={(log) => setPreviewEmail(log)}
              fmtShortTime={fmtShortTime}
            />
          )}

          {activeView === "audit" && (
            perms.canExportAudit ? (
              <EcmAuditTrailView
                ws={ws}
                fmtShortTime={fmtShortTime}
                onToast={showToast}
                onOpenCustomerDrawer={(customerId, tab) =>
                  openCustomerSidePanel(customerId, tab || "details")
                }
                canExportAudit={perms.canExportAudit}
              />
            ) : (
              <div className="ecm2-panel" style={{ padding: 32, maxWidth: 520, margin: "32px auto" }}>
                <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Audit Trail Restricted</h2>
                <p style={{ color: "#4b5563", fontSize: 14, lineHeight: 1.5 }}>
                  Your current role ({ECM_ROLE_META[activeMember.role]?.label || "Member"}) does not have permission to view or export the organization audit trail. Contact your workspace owner or admin to request access.
                </p>
              </div>
            )
          )}

          {activeView === "integrations" && (
            <EcmIntegrationsView
              ws={ws}
              canManageTeam={perms.canManageTeam}
              canManageCustomers={perms.canManageCustomers}
              isTryMode={isTryMode}
              onOpenVault={() => setActiveView("certificates")}
              onToast={showToast}
            />
          )}

          {activeView === "settings" && (
            <EcmUnifiedSettings
              ws={ws}
              initialTab={settingsTab}
              onTabChange={(tab) => setSettingsTab(tab)}
              onUpdateWorkspace={(nextWs) => {
                setWs(nextWs);
                setEntities(listEntitiesForUser(nextWs.org.parentEmail || nextWs.org.email));
              }}
              onOpenNexusModal={() => setShowNexusModal(true)}
              onToast={showToast}
              canEditSettings={perms.canManageTeam}
              checkoutStatus={checkoutStatus}
              onCheckoutStatusChange={(next) => setCheckoutStatus(next)}
              onDismissCheckoutStatus={() => setCheckoutStatus(null)}
              onCheckPaymentStatus={async () => {
                try {
                  const res = await fetch("/api/ecm/dodo-checkout/", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({ action: "sync", force_refresh: true }),
                  });
                  const data = (await res.json().catch(() => ({}))) as {
                    synced?: boolean;
                    subscriptionStatus?: string;
                  };
                  const { ws: synced } = await pullWorkspaceFromCloud(ws.org, ws, { includeLogs: false });
                  saveOrgProfile(synced.org);
                  writeOrgWorkspace(synced);
                  setWs(synced);
                  setBillingRefreshKey((k) => k + 1);
                  if (
                    data.synced ||
                    synced.org.subscriptionStatus === "active" ||
                    synced.org.subscriptionStatus === "trialing"
                  ) {
                    showToast("Payment confirmed — your subscription is active.");
                  } else {
                    showToast("Still waiting on payment confirmation. Update your card in the billing portal if needed.");
                  }
                } catch {
                  showToast("Unable to check payment status right now. Please try again.");
                }
              }}
              onNavigateDashboard={() => setActiveView("dashboard")}
              billingRefreshKey={billingRefreshKey}
              isDemoMode={isTryMode}
              onExportAuditZip={() => handleDownloadAuditZip("ALL")}
              onWorkspaceDeleted={() => {
                clearWorkspaceCacheOnLogout();
                broadcastLogoutSignal();
                if (typeof window !== "undefined") {
                  const host = window.location.hostname.toLowerCase();
                  const isAppHost = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
                  const isLocal = host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
                  window.location.href = isLocal ? (isAppHost ? "/login/" : "/exemptions/login/") : "https://saastaxcalc.com/";
                } else {
                  router.push("/exemptions/login/");
                }
              }}
            />
          )}
            </>
          )}
        </main>
      </div>

      {showAddModal && (
        <AddCustomerModal
          tryAutoFill={isTryMode && !tryCompleted ? TRY_SAMPLE_CUSTOMER : undefined}
          onTryStepChange={(step) => {
            if (!isTryMode || tryCompleted) return;
            setTryPhase(step === 1 ? "modal_step_1" : step === 2 ? "modal_step_2" : "modal_step_3");
          }}
          onClose={() => {
            setShowAddModal(false);
            if (isTryMode && !tryCompleted && !tryCustomerIdRef.current) {
              setTryPhase("add_customer");
            }
          }}
          onAdd={async (data) => {
            const baseWs = isTryMode
              ? {
                  ...ws,
                  customers: ws.customers.filter(
                    (c) =>
                      c.companyName.trim().toLowerCase() !==
                      TRY_SAMPLE_CUSTOMER.companyName.trim().toLowerCase()
                  ),
                }
              : ws;
            const { updatedWs, customer } = addExemptCustomer(baseWs, { ...data, skipCloudSync: true });
            setShowAddModal(false);
            if (isTryMode) {
              writeOrgWorkspace(updatedWs);
              setWs(updatedWs);
              tryCustomerIdRef.current = customer.id;
              setTryCustomerId(customer.id);
              setTryBuyerNotice(null);
              setStatusFilter("ALL");
              setSearch("");
              setCustomerTablePage(1);
              setActiveView("customers");
              setTryGuideHidden(false);
              setTryPhase("buyer_uploading");
              showToast(`Upload link sent to ${customer.contactName} (${customer.companyName}).`);

              if (tryBuyerUploadTimerRef.current) {
                clearTimeout(tryBuyerUploadTimerRef.current);
              }
              tryBuyerUploadTimerRef.current = setTimeout(() => {
                const scannedAt = new Date().toISOString();
                let nextWs = addCertificateToCustomer(updatedWs, customer.id, {
                  stateCode: TRY_HANDWRITTEN_SAMPLE_PDF.stateCode,
                  coveredStates: [TRY_HANDWRITTEN_SAMPLE_PDF.stateCode],
                  exemptionType: customer.exemptionType || "resale",
                  formNumber: TRY_HANDWRITTEN_SAMPLE_PDF.formNumber,
                  taxId: TRY_HANDWRITTEN_SAMPLE_PDF.taxId,
                  signedDate: TRY_HANDWRITTEN_SAMPLE_PDF.signedDate,
                  expirationDate: TRY_HANDWRITTEN_SAMPLE_PDF.expirationDate,
                  fileName: TRY_HANDWRITTEN_SAMPLE_PDF.fileName,
                  fileDataUrl: TRY_HANDWRITTEN_SAMPLE_PDF.url,
                  autoApprove: false,
                });
                const metaEntry = {
                  code: "__CHECKLIST_META__",
                  severity: "warning" as const,
                  message: JSON.stringify({
                    aiExtracted: {
                      buyerLegalName: customer.companyName,
                      stateCode: TRY_HANDWRITTEN_SAMPLE_PDF.stateCode,
                      exemptionType: customer.exemptionType || "resale",
                      formNumber: TRY_HANDWRITTEN_SAMPLE_PDF.formNumber,
                      taxId: TRY_HANDWRITTEN_SAMPLE_PDF.taxId,
                      signedDate: TRY_HANDWRITTEN_SAMPLE_PDF.signedDate,
                      expirationDate: TRY_HANDWRITTEN_SAMPLE_PDF.expirationDate,
                      hasSignature: true,
                      isExemptionDocument: true,
                      isBlankForm: false,
                      confidence: TRY_HANDWRITTEN_SAMPLE_PDF.confidence,
                      scannedAt,
                    },
                    aiScannedAt: scannedAt,
                  }),
                };
                nextWs = {
                  ...nextWs,
                  customers: nextWs.customers.map((c) => {
                    if (c.id !== customer.id || !c.certificate) return c;
                    const existingIssues = (c.certificate.validationIssues || []).filter(
                      (x) => x.code !== "__CHECKLIST_META__"
                    );
                    const updatedCert = {
                      ...c.certificate,
                      mimeType: TRY_HANDWRITTEN_SAMPLE_PDF.mimeType,
                      fileSizeBytes: TRY_HANDWRITTEN_SAMPLE_PDF.fileSizeBytes,
                      validationIssues: [...existingIssues, metaEntry],
                    };
                    return {
                      ...c,
                      certificate: updatedCert,
                      certificates: (c.certificates || []).map((cert) =>
                        cert.id === updatedCert.id ? updatedCert : cert
                      ),
                    };
                  }),
                };
                writeOrgWorkspace(nextWs);
                setWs(nextWs);
                setTryBuyerNotice({
                  customerId: customer.id,
                  companyName: customer.companyName,
                  contactName: customer.contactName || TRY_HANDWRITTEN_SAMPLE_PDF.signerName,
                  formLabel: `${TRY_HANDWRITTEN_SAMPLE_PDF.stateCode} ${TRY_HANDWRITTEN_SAMPLE_PDF.formNumber}`,
                });
                setTryPhase("buyer_notified");
                emitMascotEvent("happy", 2600);
              }, 2800);
              return;
            }
            if (data.sendEmailNow) {
              const sent = sendAutomatedEmail(updatedWs, customer, "initial_request");
              setWs(sent.updatedWs);
              await deliverLogsLive(sent.updatedWs, [sent.log], `Added ${customer.companyName} & sent request.`);
            } else {
              setWs(updatedWs);
              const ok = await syncWorkspaceToCloud(updatedWs);
              showToast(ok ? `Added ${customer.companyName}.` : `Added ${customer.companyName} locally — cloud save failed, please check your connection.`);
            }
          }}
        />
      )}

      {auditExportState !== null && (
        <EcmAuditExportModal
          ws={ws}
          initialState={auditExportState}
          initialPeriodStart={auditExportPeriod.start}
          initialPeriodEnd={auditExportPeriod.end}
          onClose={() => {
            setAuditExportState(null);
            setAuditExportPeriod({});
          }}
          onExported={(filename, count, failedFileCount) => {
            showToast(
              failedFileCount > 0
                ? `Downloaded ${filename}, but ${failedFileCount} stored file${failedFileCount === 1 ? "" : "s"} could not be downloaded. Please run the export again before sharing it.`
                : `Downloaded ${filename} (${count} certificate${count === 1 ? "" : "s"}).`
            );
          }}
        />
      )}

      {showBulkOcrModal && (
        <EcmBulkOcrModal
          customers={ws.customers}
          isTryMode={isTryMode}
          onClose={() => setShowBulkOcrModal(false)}
          onCommit={async (items: BulkOcrCommitItem[]) => {
            let nextWs = ws;
            let addedCount = 0;
            for (const item of items) {
              let targetId = item.targetCustomerId;
              if (targetId === "__NEW__") {
                const created = addExemptCustomer(nextWs, { skipCloudSync: true, 
                  companyName: item.newCustomerName || "New Customer",
                  contactName: item.newCustomerName || "Billing Contact",
                  contactEmail: item.newCustomerEmail || "",
                  stateCode: item.stateCode,
                  additionalStates: item.coveredStates.filter((s) => s !== item.stateCode),
                  exemptionType: item.exemptionType,
                });
                nextWs = created.updatedWs;
                targetId = created.customer.id;
              }
              nextWs = addCertificateToCustomer(nextWs, targetId, {
                stateCode: item.stateCode,
                coveredStates: item.coveredStates,
                exemptionType: item.exemptionType,
                formNumber: item.formNumber,
                taxId: item.taxId,
                signedDate: item.signedDate,
                expirationDate: item.expirationDate,
                fileName: item.fileName,
                fileDataUrl: item.fileDataUrl,
                autoApprove: false,
              });
              addedCount++;
            }
            setWs(nextWs);
            await syncWorkspaceToCloud(nextWs);
            void cancelCustomerScheduledReminders(
              items.map((i) => i.targetCustomerId).filter((id) => id && id !== "__NEW__"),
              "Certificate uploaded"
            );
            showToast(
              `Imported ${addedCount} certificate${addedCount === 1 ? "" : "s"} into Pending Review.`
            );
          }}
        />
      )}

      {showCsvModal && (
        <CsvImportModal
          existingCustomers={ws.customers}
          initialShowPaste={csvInitialShowPaste}
          initialCsvText={csvInitialText}
          initialFileName={csvInitialFileName}
          onClose={() => {
            setShowCsvModal(false);
            setCsvInitialShowPaste(false);
            setCsvInitialText("");
            setCsvInitialFileName(null);
          }}
          onImport={async (rows, sendImmediately) => {
            const planLimits = getEffectivePlanLimits(ws.org.planTier, ws.org);
            const remainingSlots = Math.max(0, planLimits.maxCerts - ws.customers.length);
            if (ws.customers.length + rows.length > planLimits.maxCerts) {
              setShowCsvModal(false);
              showToast(
                `Import blocked: you have ${remainingSlots.toLocaleString()} slot(s) remaining on ${planLimits.label} (${ws.customers.length.toLocaleString()}/${planLimits.maxCerts.toLocaleString()}). Upgrade in Settings to import ${rows.length} accounts.`
              );
              setSettingsTab("billing");
              setActiveView("settings");
              return;
            }
            let currentWs = ws;
            const queuedLogs: EcmEmailLog[] = [];
            for (const row of rows) {
              const { updatedWs, customer } = addExemptCustomer(currentWs, {
                customerCode: row.customerCode,
                companyName: row.companyName,
                contactName: row.contactName,
                contactEmail: row.contactEmail,
                ccEmails: row.ccEmails,
                stateCode: row.stateCode,
                additionalStates: row.additionalStates,
                exemptionType: row.exemptionType,
                labels: row.labels,
                existingExpiryDate: row.existingExpiryDate,
                existingTaxId: row.existingTaxId,
                skipCloudSync: true,
              });
              currentWs = updatedWs;
              if (sendImmediately) {
                const sent = sendAutomatedEmail(currentWs, customer, "initial_request");
                currentWs = sent.updatedWs;
                queuedLogs.push(sent.log);
              }
            }
            setWs(currentWs);
            setShowCsvModal(false);
            await syncWorkspaceToCloud(currentWs);
            if (sendImmediately && queuedLogs.length > 0) {
              await deliverLogsLive(currentWs, queuedLogs, `Imported ${rows.length} accounts & queued emails.`);
            } else {
              showToast(`Imported ${rows.length} customer account(s).`);
            }
          }}
        />
      )}

      {editCustomer && (
        <EditCustomerModal
          customer={editCustomer}
          onClose={() => setEditCustomer(null)}
          onSave={async (customerId, updates) => {
            // Persist before reporting success. Updating only React state left
            // the edit in memory: a reload re-reads the workspace from storage
            // and the cloud, so the change vanished while the toast claimed it
            // had been saved.
            const nextWs = updateExemptCustomer(ws, customerId, updates);
            if (nextWs === ws) {
              showToast(`Could not find that customer — nothing was updated.`);
              return;
            }
            setWs(nextWs);
            writeOrgWorkspace(nextWs);
            setEditCustomer(null);
            const savedToCloud = await syncWorkspaceToCloud(nextWs);
            showSaveToast(`Updated ${updates.companyName}.`, savedToCloud);
          }}
        />
      )}

      {showBulkEditModal && (
        <BulkEditCustomersModal
          selectedCount={selectedIds.length}
          onClose={() => setShowBulkEditModal(false)}
          onApply={async (updates) => {
            // Only ever act on the customers currently on screen. selectedIds
            // can hold rows hidden by a filter, and this is an irreversible
            // bulk write.
            const targetIds = filteredCustomers
              .filter((c) => selectedIds.includes(c.id))
              .map((c) => c.id);
            if (targetIds.length === 0) {
              setShowBulkEditModal(false);
              setSelectedIds([]);
              showToast("None of the selected customers are visible right now — nothing was updated.");
              return;
            }
            const nextWs = bulkUpdateExemptCustomers(ws, targetIds, updates);
            if (nextWs === ws) {
              setShowBulkEditModal(false);
              showToast("That bulk update changed nothing. No records were modified.");
              return;
            }
            setWs(nextWs);
            writeOrgWorkspace(nextWs);
            setSelectedIds([]);
            setShowBulkEditModal(false);
            const savedToCloud = await syncWorkspaceToCloud(nextWs);
            showSaveToast(`Updated ${targetIds.length} selected account(s).`, savedToCloud);
          }}
        />
      )}

      {reviewCustomer && (
        <ReviewCertificateModal
          customer={reviewCustomer}
          canReview={perms.canReviewCerts}
          onClose={() => setReviewCustomer(null)}
          onSendRequest={
            perms.canSendEmails
              ? () => {
                  const target = reviewCustomer;
                  void handleSendRequest(target);
                }
              : undefined
          }
          onOpenPortal={() => {
            void handleOpenPortalAndCopy(reviewCustomer);
          }}
          onAddCertificate={async (customerId, payload) => {
            const nextWs = addCertificateToCustomer(ws, customerId, payload);
            setWs(nextWs);
            const refreshed = nextWs.customers.find((c) => c.id === customerId) || null;
            setReviewCustomer(refreshed);
            await syncWorkspaceToCloud(nextWs);
            void cancelCustomerScheduledReminders([customerId], "Certificate uploaded");
            showToast(`Added ${payload.formNumber} (${payload.coveredStates.join(", ")}) to ${reviewCustomer.companyName}.`);
          }}
          onApprove={async (customerId, notes, certificateId) => {
            const targetName = reviewCustomer.companyName;
            const nextWs = approveCertificate(ws, customerId, notes, certificateId);
            const approvedLog = nextWs.emailLogs[0];
            setWs(nextWs);
            setReviewCustomer(null);
            await syncWorkspaceToCloud(nextWs);
            void cancelCustomerScheduledReminders([customerId], "Certificate approved");
            emitMascotEvent("celebrate", 2400);
            if (approvedLog) {
              await deliverLogsLive(nextWs, [approvedLog], `Approved ${targetName} and sent confirmation.`);
            } else {
              showToast(`Approved ${targetName}.`);
            }
          }}
          onRequestFix={async (customerId, reason, certificateId) => {
            const nextWs = requestCertificateFix(ws, customerId, reason, certificateId);
            const fixLog = nextWs.emailLogs[0];
            setWs(nextWs);
            setReviewCustomer(null);
            await syncWorkspaceToCloud(nextWs);
            if (fixLog) {
              await deliverLogsLive(nextWs, [fixLog], `Sent revision request to ${reviewCustomer.companyName}.`);
            }
          }}
        />
      )}

      {sendEmailCustomer && (
        <SendEmailModal
          customer={sendEmailCustomer}
          senderCompany={ws.org.companyName}
          onClose={() => setSendEmailCustomer(null)}
          onSend={(recipients) => {
            const target = sendEmailCustomer;
            setSendEmailCustomer(null);
            void handleSendRequest(target, recipients);
          }}
        />
      )}

      {previewEmail && (
        <EmailPreviewModal
          log={previewEmail}
          onClose={() => setPreviewEmail(null)}
          canManage={perms.canSendEmails}
          onCancelScheduled={handleCancelScheduledEmail}
          onRescheduleScheduled={handleRescheduleScheduledEmail}
        />
      )}

      {(showRemindModal || showAutoRemindersModal) && (
        <EcmRemindersScheduleModal
          ws={ws}
          candidates={remindCandidates}
          preselectedCustomerIds={remindPreselectIds}
          canEdit={perms.canManageTeam}
          canSendEmails={perms.canSendEmails}
          initialMode={showAutoRemindersModal && !showRemindModal ? "auto" : "send"}
          onClose={() => {
            setShowRemindModal(false);
            setShowAutoRemindersModal(false);
            setRemindPreselectIds(undefined);
          }}
          onConfirmSend={(ids, scheduledAtIso, options) => {
            void handleConfirmRemindCampaign(ids, scheduledAtIso, "manual", options);
          }}
          onToast={showToast}
          onSaveAuto={async (cfg) => {
            const nextWs: EcmWorkspaceState = {
              ...ws,
              reminderDays: cfg.reminderDays,
              branding: {
                ...(ws.branding || {}),
                autoRemindersEnabled: cfg.enabled,
                autoReminderHour: cfg.hour,
                autoReminderMinute: cfg.minute,
                autoReminderMeridiem: cfg.meridiem,
                autoReminderTimeZone: cfg.timeZone,
              },
              auditEvents: [
                {
                  id: `aud_${Date.now()}`,
                  actor: ws.org.fullName || ws.org.email,
                  action: "AUTO_REMINDERS_UPDATED",
                  details: cfg.enabled
                    ? `Updated automatic reminders (${cfg.reminderDays.join("/")}d before expiry at ${cfg.hour}:${cfg.minute} ${cfg.meridiem} ${cfg.timeZone}).`
                    : "Paused automatic renewal reminders.",
                  createdAt: new Date().toISOString(),
                },
                ...ws.auditEvents,
              ],
            };
            writeOrgWorkspace(nextWs);
            setWs(nextWs);
            const ok = await syncWorkspaceToCloud(nextWs);
            showToast(
              ok
                ? cfg.enabled
                  ? "Automatic reminder schedule saved."
                  : "Automatic reminders paused."
                : "Saved locally — cloud sync failed."
            );
          }}
        />
      )}

      {showNexusModal && (
        <NexusStatesModal
          orgId={ws.org.id}
          currentStates={ws.nexusStates || []}
          currentDetails={ws.branding?.nexusDetails}
          initialFocusState={nexusModalFocusState}
          onClose={() => {
            setShowNexusModal(false);
            setNexusModalFocusState(null);
          }}
          onSave={async (states, details) => {
            const next = updateNexusStates(ws, states, details, { skipCloudSync: true });
            setWs(next);
            const ok = isLocalDemoOrg(next.org) || isTryMode ? true : await syncWorkspaceToCloud(next);
            showToast(
              ok
                ? states.length === 0
                  ? "Nexus footprint cleared — tracking all 45+ sales-tax states."
                  : `Saved ${states.length} Nexus State${states.length === 1 ? "" : "s"} (${states.slice(0, 5).join(", ")}${states.length > 5 ? "…" : ""}).`
                : "Saved locally — cloud sync failed. Please retry."
            );
          }}
        />
      )}

      {selectedCampaign && (
        <CampaignDetailsModal
          campaign={selectedCampaign}
          onClose={() => setSelectedCampaign(null)}
          canManage={perms.canSendEmails}
          onCancelCampaign={handleCancelCampaign}
          onRescheduleCampaign={handleRescheduleCampaign}
        />
      )}

      <input
        ref={directImportFileRef}
        type="file"
        accept=".csv,text/csv,.pdf,application/pdf"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          if (!canBulkImport) {
            requestGrowthUpgrade("Bulk CSV & PDF Import");
            return;
          }
          const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
          if (isPdf) {
            showToast(`Reading ${file.name}…`);
            void (async () => {
              const data = await extractPdfCustomersInCloud(file);
              if (!data.ok || !data.csvText) {
                showToast(data.error || "Could not extract customer rows from that PDF.");
                return;
              }
              setCsvInitialFileName(file.name);
              setCsvInitialText(data.csvText);
              setCsvInitialShowPaste(false);
              openAddCustomerIfAllowed("csv");
            })();
            return;
          }
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === "string" && reader.result.trim()) {
              setCsvInitialFileName(file.name);
              setCsvInitialText(reader.result);
              setCsvInitialShowPaste(false);
              openAddCustomerIfAllowed("csv");
            } else {
              showToast("That CSV file appears to be empty.");
            }
          };
          reader.readAsText(file);
        }}
      />

      <EcmImportPopover
        open={showImportPicker}
        anchorRef={importBtnRef}
        anchorEl={importAnchorEl}
        canBulkImport={canBulkImport}
        onRequireUpgrade={requestGrowthUpgrade}
        onClose={() => setShowImportPicker(false)}
        onUploadCsvOrPdf={() => {
          if (!canBulkImport) {
            requestGrowthUpgrade("Bulk CSV & PDF Import");
            return;
          }
          directImportFileRef.current?.click();
        }}
        onPasteCsv={() => {
          if (!canBulkImport) {
            requestGrowthUpgrade("Bulk CSV Import");
            return;
          }
          setCsvInitialText("");
          setCsvInitialFileName(null);
          setCsvInitialShowPaste(true);
          openAddCustomerIfAllowed("csv");
        }}
        onDownloadTemplate={() => {
          const sample = [
            "Company Name,Email,State,Customer ID,Tax Status",
            "Example Co,billing@example.com,CA,CUST-001,exempt",
          ].join("\n");
          const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
          triggerBrowserDownload(blob, "saastaxcalc-template.csv");
          showToast("Downloaded CSV import template.");
        }}
        onBulkOcrPdfs={() => {
          if (!canBulkImport) {
            requestGrowthUpgrade("Bulk PDF Certificate Scanning");
            return;
          }
          setShowBulkOcrModal(true);
        }}
      />

      <EcmExportPopover
        open={showExportPicker}
        anchorRef={exportBtnRef}
        anchorEl={exportAnchorEl}
        ws={ws}
        formatAuditAction={formatAuditAction}
        onClose={() => setShowExportPicker(false)}
        onOpenAuditZip={(dateRange) => {
          setAuditExportPeriod(dateRange || {});
          setAuditExportState("ALL");
        }}
        onToast={showToast}
      />

      <EcmCustomerDetailDrawer
        customer={ws.customers.find((c) => c.id === inspectCustomerId) || null}
        initialTab={inspectInitialTab}
        ws={ws}
        canManageCustomers={perms.canManageCustomers}
        canSendEmails={perms.canSendEmails}
        canReviewCerts={perms.canReviewCerts}
        onTryMandatoryReady={(ready) => {
          if (isTryMode && !tryCompleted && inspectCustomerId === tryCustomerId) {
            setTryPhase(ready ? "review_approve" : "review_checks");
          }
        }}
        onClose={() => setInspectCustomerId(null)}
        onEditCustomer={(c) => setEditCustomer(c)}
        onSendReminder={(c, override) => void handleSendRequest(c, override)}
        onCopyPortalLink={(c) => void handleOpenPortalAndCopy(c)}
        onPreviewEmail={(log) => setPreviewEmail(log)}
        onSaveGoodFaithChecks={handleSaveGoodFaithChecks}
        onAddCertificate={async (customerId, payload) => {
          const target = ws.customers.find((c) => c.id === customerId);
          const nextWs = addCertificateToCustomer(ws, customerId, payload);
          setWs(nextWs);
          await syncWorkspaceToCloud(nextWs);
          void cancelCustomerScheduledReminders([customerId], "Certificate uploaded");
          showToast(
            `Added ${payload.formNumber} (${payload.coveredStates.join(", ")}) to ${target?.companyName || "customer"}.`
          );
        }}
        onApproveCertificate={async (customerId, notes, certificateId) => {
          const target = ws.customers.find((c) => c.id === customerId);
          const targetName = target?.companyName || "customer";
          const nextWs = approveCertificate(ws, customerId, notes, certificateId);
          const approvedLog = nextWs.emailLogs[0];
          setWs(nextWs);
          if (isTryMode) {
            setInspectCustomerId(null);
            setTryCompleted(true);
            setShowTryConfetti(true);
            setTryGuideHidden(false);
            setTryPhase("celebrating");
            showToast(`Approved ${targetName} — status is now Valid!`);
            if (tryCelebrateTimerRef.current) clearTimeout(tryCelebrateTimerRef.current);
            tryCelebrateTimerRef.current = setTimeout(() => {
              setShowTryConfetti(false);
              setShowTrySignupFunnel(true);
              setTryPhase("funnel_open");
            }, 1900);
            return;
          }
          await syncWorkspaceToCloud(nextWs);
          void cancelCustomerScheduledReminders([customerId], "Certificate approved");
          emitMascotEvent("celebrate", 2400);
          if (approvedLog) {
            await deliverLogsLive(nextWs, [approvedLog], `Approved ${targetName} and sent confirmation.`);
          } else {
            showToast(`Approved ${targetName}.`);
          }
        }}
        onRequestCertificateFix={async (customerId, reason, certificateId) => {
          const target = ws.customers.find((c) => c.id === customerId);
          const nextWs = requestCertificateFix(ws, customerId, reason, certificateId);
          const fixLog = nextWs.emailLogs[0];
          setWs(nextWs);
          await syncWorkspaceToCloud(nextWs);
          if (fixLog) {
            await deliverLogsLive(
              nextWs,
              [fixLog],
              `Sent revision request to ${target?.companyName || "customer"}.`
            );
          } else {
            showToast(`Requested correction from ${target?.companyName || "customer"}.`);
          }
        }}
        onUpdateAssociatedUsers={handleUpdateAssociatedUsers}
      />

      {isTryMode && (
        <>
          <EcmTryGovFormSignModal
            open={showTryGovModal}
            buyerName={
              ws.customers.find((c) => c.id === tryCustomerId)?.companyName ||
              TRY_SAMPLE_CUSTOMER.companyName
            }
            signerName={
              ws.customers.find((c) => c.id === tryCustomerId)?.contactName ||
              TRY_SAMPLE_CUSTOMER.contactName
            }
            taxId={TRY_SAMPLE_CUSTOMER.taxId}
            stateCode={
              ws.customers.find((c) => c.id === tryCustomerId)?.stateCode ||
              TRY_SAMPLE_CUSTOMER.stateCode
            }
            formNumber={TRY_SAMPLE_CUSTOMER.formNumber}
            onClose={() => {
              setShowTryGovModal(false);
              if (!tryCompleted) {
                setTryPhase("customer_list_sign");
              }
            }}
            onPromptSignup={() => {
              setShowTryGovModal(false);
              setShowTrySignupFunnel(true);
              setTryPhase("funnel_open");
            }}
            onComplete={(result: TryGovFormResult) => {
              const target =
                ws.customers.find((c) => c.id === tryCustomerId) ||
                ws.customers[0];
              if (!target) {
                setShowTryGovModal(false);
                return;
              }
              const isUploadedCert = Boolean(result.uploadedFileDataUrl);
              const resolvedState = result.stateCode || target.stateCode || TRY_HANDWRITTEN_SAMPLE_PDF.stateCode;
              const resolvedForm = result.formNumber || TRY_HANDWRITTEN_SAMPLE_PDF.formNumber;
              const fileDataUrl = result.uploadedFileDataUrl || TRY_HANDWRITTEN_SAMPLE_PDF.url;
              const resolvedFileName = result.uploadedFileName || TRY_HANDWRITTEN_SAMPLE_PDF.fileName;
              const resolvedMimeType = result.uploadedMimeType || TRY_HANDWRITTEN_SAMPLE_PDF.mimeType;
              const resolvedFileSize = result.uploadedFileSizeBytes || TRY_HANDWRITTEN_SAMPLE_PDF.fileSizeBytes;
              let nextWs = addCertificateToCustomer(ws, target.id, {
                stateCode: resolvedState,
                coveredStates: [resolvedState],
                exemptionType: target.exemptionType || "resale",
                formNumber: resolvedForm,
                taxId: result.taxId || TRY_HANDWRITTEN_SAMPLE_PDF.taxId,
                signedDate: result.signedDate || TRY_HANDWRITTEN_SAMPLE_PDF.signedDate,
                expirationDate: result.expirationDate || TRY_HANDWRITTEN_SAMPLE_PDF.expirationDate,
                fileName: resolvedFileName,
                fileDataUrl,
                autoApprove: false,
              });
              const aiScannedAt = new Date().toISOString();
              const aiExtracted = result.extractedFields || {
                buyerLegalName: result.buyerName || TRY_HANDWRITTEN_SAMPLE_PDF.buyerName,
                stateCode: resolvedState,
                exemptionType: target.exemptionType || "resale",
                formNumber: resolvedForm,
                taxId: result.taxId || TRY_HANDWRITTEN_SAMPLE_PDF.taxId,
                signedDate: result.signedDate || TRY_HANDWRITTEN_SAMPLE_PDF.signedDate,
                expirationDate: result.expirationDate || "",
                hasSignature: true,
                isExemptionDocument: true,
                isBlankForm: false,
                confidence: TRY_HANDWRITTEN_SAMPLE_PDF.confidence,
                scannedAt: aiScannedAt,
              };
              const metaEntry = {
                code: "__CHECKLIST_META__",
                severity: "warning" as const,
                message: JSON.stringify({ aiExtracted, aiScannedAt }),
              };
              nextWs = {
                ...nextWs,
                customers: nextWs.customers.map((c) => {
                  if (c.id !== target.id || !c.certificate) return c;
                  const existingIssues = (c.certificate.validationIssues || []).filter(
                    (x) => x.code !== "__CHECKLIST_META__"
                  );
                  const updatedCert = {
                    ...c.certificate,
                    mimeType: resolvedMimeType,
                    fileSizeBytes: resolvedFileSize,
                    validationIssues: [...existingIssues, metaEntry],
                  };
                  return {
                    ...c,
                    certificate: updatedCert,
                    certificates: (c.certificates || []).map((cert) =>
                      cert.id === updatedCert.id ? updatedCert : cert
                    ),
                  };
                }),
              };
              writeOrgWorkspace(nextWs);
              setWs(nextWs);
              setShowTryGovModal(false);

              const openReviewStep = () => {
                setInspectInitialTab("review");
                setInspectCustomerId(target.id);
                setTryGuideHidden(false);
                setTryPhase("review_checks");
                showToast(
                  isUploadedCert
                    ? `Scanned uploaded ${resolvedForm} for ${result.buyerName}.`
                    : `Checked handwritten ${resolvedForm} for ${result.buyerName} (98% complete — review before approving).`
                );
              };

              if (isUploadedCert) {
                openReviewStep();
              } else {
                setPendingTryScan({
                  buyerName: result.buyerName || TRY_HANDWRITTEN_SAMPLE_PDF.buyerName,
                  formNumber: resolvedForm,
                  stateCode: resolvedState,
                  taxId: result.taxId || TRY_HANDWRITTEN_SAMPLE_PDF.taxId,
                  signerName: result.signerName || TRY_HANDWRITTEN_SAMPLE_PDF.signerName,
                  fileName: resolvedFileName,
                  onDone: openReviewStep,
                });
              }
            }}
          />

          <EcmTryLiveScanOverlay
            open={Boolean(pendingTryScan)}
            buyerName={pendingTryScan?.buyerName}
            formNumber={pendingTryScan?.formNumber}
            stateCode={pendingTryScan?.stateCode}
            taxId={pendingTryScan?.taxId}
            signerName={pendingTryScan?.signerName}
            fileName={pendingTryScan?.fileName}
            onComplete={() => {
              const fn = pendingTryScan?.onDone;
              setPendingTryScan(null);
              fn?.();
            }}
          />

          <EcmTryConfettiBurst active={showTryConfetti} />

          <EcmTrySignupFunnel
            open={showTrySignupFunnel}
            onClose={() => {
              setShowTrySignupFunnel(false);
              setTryPhase("idle");
              setTryGuideHidden(true);
            }}
          />
        </>
      )}
    </div>
  );
}
