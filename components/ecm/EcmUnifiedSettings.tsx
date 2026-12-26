"use client";

import React, { useEffect, useMemo, useState } from "react";
import { openDodoOverlayCheckout, preloadDodoOverlaySdk } from "@/lib/billing/dodoOverlay";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Download,
  Eye,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Monitor,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { computeTrialStatus } from "@/lib/ecm/ecmTrial";
import {
  ALL_US_STATES_51,
  ECM_PLAN_LIMITS,
  ECM_ROLE_META,
  EcmTeamRole,
  EcmUserAccount,
  EcmWorkspaceState,
  getEffectivePlanLimits,
} from "@/lib/ecm/ecmTypes";
import { listEntitiesForUser, saveOrgProfile, writeOrgWorkspace } from "@/lib/ecm/ecmSession";
import { EcmWaitlistModal } from "@/components/ecm/EcmWaitlistModal";
import { EcmUsStatesMap } from "@/components/ecm/EcmUsStatesMap";
import { EcmBillingHistorySection } from "@/components/ecm/EcmBillingHistorySection";
import { EcmContactSupportTab } from "@/components/ecm/EcmContactSupportTab";
import { CheckoutStatusNotice, EcmPaymentStatusView } from "@/components/ecm/EcmPaymentStatusView";
import {
  createClientEntity,
  getActiveTeamMember,
  inviteTeamMemberWithCloud,
  isRealWorkspaceOwner,
  pullWorkspaceFromCloud,
  removeClientEntity,
  removeTeamMemberWithCloud,
  resendTeamInviteWithCloud,
  setOwnerPreviewRole,
  switchActiveEntity,
  syncWorkspaceToCloud,
  updateTeamRoleWithCloud,
} from "@/lib/ecm/ecmWorkflow";

export type { CheckoutStatusNotice };
export type SettingsTabKey = "overview" | "general" | "branding" | "billing" | "team" | "contact";

export interface UnifiedSettingsProps {
  ws: EcmWorkspaceState;
  initialTab?: SettingsTabKey;
  onTabChange?: (tab: SettingsTabKey) => void;
  onUpdateWorkspace: (nextWs: EcmWorkspaceState) => void;
  onOpenNexusModal: () => void;
  onToast: (msg: string) => void;
  canEditSettings: boolean;
  checkoutStatus?: CheckoutStatusNotice | null;
  onCheckoutStatusChange?: (next: CheckoutStatusNotice | null) => void;
  onDismissCheckoutStatus?: () => void;
  onCheckPaymentStatus?: () => void | Promise<void>;
  onNavigateDashboard?: () => void;
  billingRefreshKey?: number;
  onExportAuditZip?: () => void | Promise<void>;
  onWorkspaceDeleted?: () => void;
  isDemoMode?: boolean;
}

const PLAN_CARDS: Array<{
  tier: EcmUserAccount["planTier"];
  tagline: string;
  features: string[];
  highlighted?: boolean;
}> = [
  {
    tier: "starter",
    tagline: "For growing B2B SaaS & wholesale teams",
    features: [
      "Up to 100 active exemption certificates",
      "50-state form matrix & official PDFs",
      "Automated 60/30/7-day renewal alerts",
      "2 team seats · Reports, AI chat & Audit ZIP",
    ],
  },
  {
    tier: "growth",
    tagline: "For scaling finance & compliance teams",
    highlighted: true,
    features: [
      "Up to 500 active exemption certificates",
      "Custom buyer portal logo & brand colors",
      "Up to 5 team seats with role permissions",
      "Bulk CSV & PDF customer/certificate import",
    ],
  },
  {
    tier: "firm",
    tagline: "For CPA firms & multi-entity organizations",
    features: [
      "Unlimited exemption certificates",
      "Unlimited seats & multi-entity workspaces",
      "White-label buyer portal & custom sending domain",
      "Priority audit packet exports",
    ],
  },
];

const CANCEL_REASONS = [
  "Too expensive for our current volume",
  "Missing a feature we need",
  "Switching to another compliance tool",
  "Temporary pause / seasonal business",
  "No longer need exemption certificate tracking",
  "Other",
];

function getNowMs(): number {
  return Date.now();
}

function formatShortDate(iso?: string): string {
  if (!iso) return "Today";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function EcmUnifiedSettings({
  ws,
  initialTab = "overview",
  onTabChange,
  onUpdateWorkspace,
  onOpenNexusModal,
  onToast,
  canEditSettings,
  checkoutStatus,
  onCheckoutStatusChange,
  onDismissCheckoutStatus,
  onCheckPaymentStatus,
  onNavigateDashboard,
  billingRefreshKey = 0,
  onExportAuditZip,
  onWorkspaceDeleted,
  isDemoMode = false,
}: UnifiedSettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabKey>(initialTab);
  const [localBillingRefreshKey, setLocalBillingRefreshKey] = useState<number>(0);
  const handleSelectTab = (next: SettingsTabKey) => {
    setActiveTab(next);
    onTabChange?.(next);
  };


  useEffect(() => {
    if (activeTab === "billing") {
      preloadDodoOverlaySdk();
    }
  }, [activeTab]);

  // General & Branding
  const [companyName, setCompanyName] = useState(ws.org.companyName || "");
  const [fullName, setFullName] = useState(ws.org.fullName || "");
  const [replyToEmail, setReplyToEmail] = useState(ws.org.replyToEmail || ws.org.email || "");
  const [logoUrl, setLogoUrl] = useState(ws.branding?.logoUrl || "");
  const [logoStoragePath, setLogoStoragePath] = useState(ws.branding?.logoStoragePath || "");
  const [accentColor, setAccentColor] = useState(ws.branding?.accentColor || "#17231d");
  const [portalHeadline, setPortalHeadline] = useState(ws.branding?.portalHeadline || "");
  const [portalNote, setPortalNote] = useState(ws.branding?.portalNote || "");
  const [emailSubjectTemplate, setEmailSubjectTemplate] = useState(
    ws.branding?.emailSubjectTemplate || ""
  );
  const [emailIntroTemplate, setEmailIntroTemplate] = useState(
    ws.branding?.emailIntroTemplate || ""
  );
  const [emailFooterSignature, setEmailFooterSignature] = useState(
    ws.branding?.emailFooterSignature || ""
  );
  const [senderDisplayFormat, setSenderDisplayFormat] = useState<"via_platform" | "direct">(
    ws.branding?.senderDisplayFormat || "via_platform"
  );
  const [portalEnabled, setPortalEnabled] = useState<boolean>(
    ws.branding?.portalEnabled !== false
  );
  const [portalToggleBusy, setPortalToggleBusy] = useState(false);
  const [orgSaveBusy, setOrgSaveBusy] = useState(false);
  const [brandingSaveBusy, setBrandingSaveBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => getNowMs());
  const railNavRef = React.useRef<HTMLElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(getNowMs()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || window.innerWidth > 980) return;
    const activeEl = railNavRef.current?.querySelector(".ecm2-ws-rail-item.is-active");
    if (activeEl instanceof HTMLElement) {
      activeEl.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    }
  }, [activeTab]);

  // Custom Sending Domain (CPA / Firm exclusive)
  const [customFromInput, setCustomFromInput] = useState("");
  const [domainBusy, setDomainBusy] = useState(false);
  const [showDeleteDomainModal, setShowDeleteDomainModal] = useState(false);
  const [domainState, setDomainState] = useState<{
    domain: string;
    fromEmail: string;
    status: string;
    records: Array<{ type?: string; name?: string; value?: string; status?: string; priority?: number }>;
  }>({ domain: "", fromEmail: "", status: "not_configured", records: [] });

  // Billing & Subscription
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual">(
    ws.org.billingInterval === "annual" ? "annual" : "monthly"
  );
  const [checkoutBusy, setCheckoutBusy] = useState<EcmUserAccount["planTier"] | null>(null);
  const [waitlistTier, setWaitlistTier] = useState<EcmUserAccount["planTier"] | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [pendingPlanSwitch, setPendingPlanSwitch] = useState<{
    tier: EcmUserAccount["planTier"];
    interval: "monthly" | "annual";
  } | null>(null);

  const [portalBusy, setPortalBusy] = useState(false);
  const [statusCheckBusy, setStatusCheckBusy] = useState(false);

  // Cancel Subscription Modal State
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelMode, setCancelMode] = useState<"end_of_period" | "immediate">("end_of_period");
  const [cancelReason, setCancelReason] = useState(CANCEL_REASONS[0]);
  const [cancelBusy, setCancelBusy] = useState(false);

  // Delete Workspace Modal State
  const [showDeleteWorkspaceModal, setShowDeleteWorkspaceModal] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState("");
  const [deleteAuthUserChecked, setDeleteAuthUserChecked] = useState(true);
  const [deleteWorkspaceBusy, setDeleteWorkspaceBusy] = useState(false);
  const [deleteWorkspaceError, setDeleteWorkspaceError] = useState<string | null>(null);
  const [exportZipBusy, setExportZipBusy] = useState(false);

  // Team
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<EcmTeamRole>("operator");
  const [teamBusy, setTeamBusy] = useState(false);
  const [resendingEmail, setResendingEmail] = useState<string | null>(null);
  const [updatingEmail, setUpdatingEmail] = useState<string | null>(null);
  const [lastInviteLink, setLastInviteLink] = useState<{ email: string; url: string } | null>(null);
  const [memberToRemove, setMemberToRemove] = useState<{ email: string; name: string } | null>(null);

  // Multi-Entity (CPA / Firm exclusive)
  const [newEntityName, setNewEntityName] = useState("");
  const [newEntityCode, setNewEntityCode] = useState("");
  const [entityBusy, setEntityBusy] = useState(false);
  const [confirmDeleteEntityId, setConfirmDeleteEntityId] = useState<string | null>(null);
  const [entitiesList, setEntitiesList] = useState<EcmUserAccount[]>(() =>
    listEntitiesForUser(ws.org.parentEmail || ws.org.email)
  );


  useEffect(() => {
    if (activeTab !== "overview" && activeTab !== "general" && activeTab !== "branding") return;
    let cancelled = false;
    setDomainState({ domain: "", fromEmail: "", status: "not_configured", records: [] });
    setCustomFromInput("");
    fetch("/api/ecm/domains/", { credentials: "same-origin", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok || !data?.domainState) return;
        setDomainState(data.domainState);
        setCustomFromInput(data.domainState.fromEmail || "");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeTab, ws.org.id]);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    setEntitiesList(listEntitiesForUser(ws.org.parentEmail || ws.org.email));
    setCompanyName(ws.org.companyName || "");
    setFullName(ws.org.fullName || "");
    setReplyToEmail(ws.org.replyToEmail || ws.org.email || "");
    setBillingInterval(ws.org.billingInterval === "annual" ? "annual" : "monthly");
    setLogoUrl(ws.branding?.logoUrl || "");
    setLogoStoragePath(ws.branding?.logoStoragePath || "");
    setAccentColor(ws.branding?.accentColor || "#17231d");
    setPortalHeadline(ws.branding?.portalHeadline || "");
    setPortalNote(ws.branding?.portalNote || "");
    setEmailSubjectTemplate(ws.branding?.emailSubjectTemplate || "");
    setEmailIntroTemplate(ws.branding?.emailIntroTemplate || "");
    setEmailFooterSignature(ws.branding?.emailFooterSignature || "");
    setSenderDisplayFormat(ws.branding?.senderDisplayFormat || "via_platform");
    setPortalEnabled(ws.branding?.portalEnabled !== false);
  }, [
    ws.org.id,
    ws.org.companyName,
    ws.org.fullName,
    ws.org.replyToEmail,
    ws.org.email,
    ws.org.billingInterval,
    ws.branding,
    ws.reminderDays,
  ]);

  const planTier = ws.org.planTier || "starter";
  const planLimits = getEffectivePlanLimits(planTier, ws.org);
  const trial = computeTrialStatus(ws.org, nowMs);
  const certCount = ws.customers.length;
  const isUnlimitedCerts = !planLimits.customMaxCerts && planLimits.maxCerts >= 999999;
  const certPct = isUnlimitedCerts
    ? 15
    : Math.min(100, Math.round((certCount / Math.max(1, planLimits.maxCerts)) * 100));
  const isOverCertCap = !isUnlimitedCerts && certCount > planLimits.maxCerts;
  const certBarColor = isUnlimitedCerts
    ? "#193b25"
    : isOverCertCap || certPct >= 100
      ? "#dc2626"
      : certPct >= 80
        ? "#d97706"
        : "#193b25";
  const teamMembers = ws.teamMembers || [];
  const seatCount = Math.max(1, teamMembers.length);
  const pendingInviteCount = teamMembers.filter((m) => m.status === "invited").length;
  const isUnlimitedSeats = !planLimits.customMaxSeats && planLimits.maxSeats >= 999;
  const seatPct = isUnlimitedSeats
    ? 15
    : Math.min(100, Math.round((seatCount / Math.max(1, planLimits.maxSeats)) * 100));
  const isOverSeatCap = !isUnlimitedSeats && seatCount > planLimits.maxSeats;
  const seatBarColor = isUnlimitedSeats
    ? "#193b25"
    : isOverSeatCap || seatPct >= 100
      ? "#dc2626"
      : seatPct >= 80
        ? "#d97706"
        : "#193b25";
  const availableSeats = isUnlimitedSeats ? null : Math.max(0, planLimits.maxSeats - seatCount);
  const nexusList = ws.nexusStates || [];
  const nexusCount = nexusList.length;
  const configuredStateCount = nexusCount > 0 ? nexusCount : 50;

  const activeMapStates = useMemo(() => {
    if (nexusList.length > 0) {
      return new Set(nexusList.map((s) => s.trim().toUpperCase()));
    }
    return new Set(ALL_US_STATES_51.map((s) => s.code));
  }, [nexusList]);

  const brandingExtra = (ws.branding || {}) as Record<string, unknown>;
  const isCancelAtPeriodEnd = Boolean(ws.org.cancelAtPeriodEnd ?? brandingExtra._cancelAtPeriodEnd);
  const isCancelled = trial.state === "cancelled" || ws.org.subscriptionStatus === "cancelled";

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings || orgSaveBusy) return;
    const trimmedCompany = companyName.trim();
    const trimmedName = fullName.trim();
    const trimmedReply = replyToEmail.trim();
    if (!trimmedCompany) {
      onToast("Company name cannot be empty.");
      return;
    }
    if (trimmedReply && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedReply)) {
      onToast("Enter a valid reply-to email address.");
      return;
    }
    const prevWs = ws;
    const prevOrg = ws.org;
    const updatedOrg = {
      ...ws.org,
      companyName: trimmedCompany,
      fullName: trimmedName || ws.org.fullName,
      replyToEmail: trimmedReply || ws.org.email,
    };
    const nextWs: EcmWorkspaceState = {
      ...ws,
      org: updatedOrg,
      auditEvents: [
        {
          id: `aud_${Date.now()}`,
          actor: updatedOrg.fullName || updatedOrg.email,
          action: "ORG_PROFILE_UPDATED",
          details: `Updated organization profile (${updatedOrg.companyName}, reply-to: ${updatedOrg.replyToEmail}).`,
          createdAt: new Date().toISOString(),
        },
        ...ws.auditEvents,
      ],
    };
    setOrgSaveBusy(true);
    saveOrgProfile(updatedOrg);
    writeOrgWorkspace(nextWs);
    onUpdateWorkspace(nextWs);
    try {
      const synced = await syncWorkspaceToCloud(nextWs, { settingsSection: "profile" });
      if (!synced) {
        saveOrgProfile(prevOrg);
        writeOrgWorkspace(prevWs);
        onUpdateWorkspace(prevWs);
        onToast("Could not save organization profile to the cloud. Please check your connection and try again.");
        return;
      }
      setEntitiesList(listEntitiesForUser(updatedOrg.parentEmail || updatedOrg.email));
      onToast("Organization profile saved.");
    } finally {
      setOrgSaveBusy(false);
    }
  };

  const handleAddCustomDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings || !planLimits.multiEntity || domainBusy) return;
    const clean = customFromInput.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) {
      onToast("Enter a valid sender email (e.g. tax@yourcompany.com).");
      return;
    }
    setDomainBusy(true);
    try {
      const res = await fetch("/api/ecm/domains/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "create", from_email: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        onToast(data?.error || "Could not register domain.");
        return;
      }
      setDomainState(data.domainState);
      onToast("Domain registered — add the DNS records below, then click Verify DNS.");
    } catch {
      onToast("Network error while adding domain.");
    } finally {
      setDomainBusy(false);
    }
  };

  const handleVerifyCustomDomain = async () => {
    if (domainBusy) return;
    setDomainBusy(true);
    try {
      const res = await fetch("/api/ecm/domains/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "verify" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        onToast(data?.error || "Verification check failed.");
        return;
      }
      setDomainState(data.domainState);
      onToast(
        data.domainState?.status === "verified"
          ? `Verified! Outgoing emails now send from ${data.domainState.fromEmail}.`
          : `DNS status: ${data.domainState?.status || "pending"}. DNS changes can take 5–15 minutes.`
      );
    } catch {
      onToast("Network error while verifying domain.");
    } finally {
      setDomainBusy(false);
    }
  };

  const handleDeleteCustomDomain = async () => {
    if (domainBusy) return;
    setDomainBusy(true);
    try {
      const res = await fetch("/api/ecm/domains/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "delete" }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.ok) {
        setDomainState({ domain: "", fromEmail: "", status: "not_configured", records: [] });
        setCustomFromInput("");
        setShowDeleteDomainModal(false);
        onToast("Custom domain removed. Reverted to default sender.");
      } else {
        onToast(data?.error || "Could not remove domain.");
      }
    } catch {
      onToast("Network error while removing domain.");
    } finally {
      setDomainBusy(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const allowedTypes = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"]);
    const mime = (file.type || "").toLowerCase();
    if (!allowedTypes.has(mime)) {
      onToast("Please choose a PNG, JPG, GIF, or WebP logo image.");
      return;
    }
    if (file.size > 400 * 1024) {
      onToast("Please choose a logo image under 400 KB (PNG, JPG, GIF, or WebP).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setLogoUrl(reader.result);
    };
    reader.readAsDataURL(file);

    try {
      const res = await fetch("/api/ecm/validate-certificate/", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_storage_upload_url",
          org_id: ws.org.id,
          email: ws.org.email,
          upload_purpose: "org_logo",
          file_name: file.name,
          mime_type: mime,
          file_size_bytes: file.size,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        upload_url?: string;
        storage_path?: string;
      };
      if (res.ok && data.ok && data.upload_url && data.storage_path) {
        const putRes = await fetch(data.upload_url, {
          method: "PUT",
          headers: { "Content-Type": mime },
          body: file,
        });
        if (putRes.ok) {
          setLogoStoragePath(data.storage_path);
          return;
        }
      }
    } catch {
      // Fall back to inline data URL if storage upload is unavailable
    }
    setLogoStoragePath("");
  };

  const handleAddEntity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (entityBusy) return;
    if (!planLimits.multiEntity) {
      onToast("Multi-entity client workspaces require the CPA / Firm plan ($149/mo).");
      handleSelectTab("billing");
      return;
    }
    setEntityBusy(true);
    try {
      const res = await createClientEntity(ws.org, {
        companyName: newEntityName.trim(),
        entityCode: newEntityCode.trim() || undefined,
      });
      if (!res.ok || !res.entity) {
        onToast(res.error || "Could not create client entity.");
        return;
      }
      setEntitiesList(listEntitiesForUser(ws.org.parentEmail || ws.org.email));
      setNewEntityName("");
      setNewEntityCode("");
      onToast(`Created client workspace "${res.entity.companyName}".`);
    } finally {
      setEntityBusy(false);
    }
  };

  const handleSwitchEntityLocal = (targetOrg: EcmUserAccount) => {
    const nextWs = switchActiveEntity(targetOrg);
    onUpdateWorkspace(nextWs);
    onToast(`Switched workspace to ${targetOrg.companyName}.`);
    void pullWorkspaceFromCloud(targetOrg, nextWs, { includeLogs: false })
      .then(({ ws: synced, synced: ok }) => {
        if (!ok) return;
        saveOrgProfile(synced.org);
        writeOrgWorkspace(synced);
        onUpdateWorkspace(synced);
      })
      .catch(() => {});
  };

  const handleRemoveEntityLocal = async (targetOrgId: string) => {
    if (entityBusy) return;
    setEntityBusy(true);
    try {
      const res = await removeClientEntity(ws.org, targetOrgId);
      if (!res.ok || !res.nextWs) {
        onToast(res.error || "Could not remove entity.");
        return;
      }
      setConfirmDeleteEntityId(null);
      setEntitiesList(listEntitiesForUser(ws.org.parentEmail || ws.org.email));
      onUpdateWorkspace(res.nextWs);
      onToast("Client entity removed.");
    } finally {
      setEntityBusy(false);
    }
  };

  const handleTogglePortalEnabled = async (nextEnabled: boolean) => {
    if (!canEditSettings || portalToggleBusy) return;
    const prevEnabled = portalEnabled;
    setPortalToggleBusy(true);
    setPortalEnabled(nextEnabled);
    const actor = ws.org.fullName || ws.org.email;
    const nextWs: EcmWorkspaceState = {
      ...ws,
      branding: {
        ...ws.branding,
        portalEnabled: nextEnabled,
      },
      auditEvents: [
        {
          id: `aud_${Date.now()}`,
          actor,
          action: "CUSTOMER_PORTAL_TOGGLED",
          details: nextEnabled ? "Enabled customer upload portal." : "Disabled customer upload portal.",
          createdAt: new Date().toISOString(),
        },
        ...ws.auditEvents,
      ],
    };
    writeOrgWorkspace(nextWs);
    onUpdateWorkspace(nextWs);
    try {
      const synced = await syncWorkspaceToCloud(nextWs, { settingsSection: "branding" });
      if (!synced) {
        setPortalEnabled(prevEnabled);
        const rollbackWs: EcmWorkspaceState = {
          ...ws,
          branding: { ...ws.branding, portalEnabled: prevEnabled },
        };
        writeOrgWorkspace(rollbackWs);
        onUpdateWorkspace(rollbackWs);
        onToast("Could not update customer portal status. Please check your connection and try again.");
        return;
      }
      onToast(
        nextEnabled
          ? "Customer upload portal enabled."
          : "Customer upload portal disabled. Public upload links are now blocked."
      );
    } finally {
      setPortalToggleBusy(false);
    }
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings || brandingSaveBusy) return;
    if (!planLimits.customBranding) {
      onToast("Custom logo and buyer portal branding require the Growth ($79/mo) or CPA / Firm plan.");
      handleSelectTab("billing");
      return;
    }
    const prevWs = ws;
    const nextWs: EcmWorkspaceState = {
      ...ws,
      branding: {
        ...ws.branding,
        portalEnabled,
        logoUrl: logoStoragePath ? undefined : logoUrl || undefined,
        logoStoragePath: logoStoragePath || undefined,
        accentColor: accentColor === "#17231d" ? undefined : accentColor,
        portalHeadline: portalHeadline.trim() || undefined,
        portalNote: portalNote.trim() || undefined,
        emailSubjectTemplate: emailSubjectTemplate.trim() || undefined,
        emailIntroTemplate: emailIntroTemplate.trim() || undefined,
        emailFooterSignature: emailFooterSignature.trim() || undefined,
        senderDisplayFormat,
      },
      auditEvents: [
        {
          id: `aud_${Date.now()}`,
          actor: ws.org.fullName || ws.org.email,
          action: "BRANDING_UPDATED",
          details: `Updated buyer portal & email branding (sender format: ${senderDisplayFormat}).`,
          createdAt: new Date().toISOString(),
        },
        ...ws.auditEvents,
      ],
    };
    setBrandingSaveBusy(true);
    writeOrgWorkspace(nextWs);
    onUpdateWorkspace(nextWs);
    try {
      const synced = await syncWorkspaceToCloud(nextWs, { settingsSection: "branding" });
      if (!synced) {
        writeOrgWorkspace(prevWs);
        onUpdateWorkspace(prevWs);
        onToast("Could not save branding to the cloud. Please check your connection and try again.");
        return;
      }
      onToast("Buyer portal and email branding saved.");
    } finally {
      setBrandingSaveBusy(false);
    }
  };

  const hasActiveSubscriptionForSwitch =
    !isCancelled &&
    (trial.state === "active" || Boolean(ws.org.dodoSubscriptionId)) &&
    (ws.org.subscriptionStatus === "active" || ws.org.subscriptionStatus === "trialing");

  const handleStartCheckout = async (tier: EcmUserAccount["planTier"]) => {
    if (checkoutBusy !== null) return;
    setBillingError(null);
    setCheckoutBusy(tier);
    try {
      const startFreshCheckout = async () => {
        const res = await fetch("/api/ecm/dodo-checkout/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            action: "checkout",
            plan_tier: tier,
            billing_interval: billingInterval,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          checkout_url?: string;
          session_id?: string;
          error?: string;
        };
        if (res.ok && data.checkout_url) {
          if (data.session_id && typeof window !== "undefined") {
            try {
              window.sessionStorage.setItem("ecm_pending_checkout_session_id", data.session_id);
            } catch {}
          }
          window.location.href = data.checkout_url;
          return;
        }
        setBillingError(data.error || "Unable to start checkout right now. Please try again.");
      };

      if (hasActiveSubscriptionForSwitch) {
        const res = await fetch("/api/ecm/dodo-checkout/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            action: "change_plan",
            plan_tier: tier,
            billing_interval: billingInterval,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          code?: string;
          changed_in_place?: boolean;
          pending?: boolean;
          planTier?: EcmUserAccount["planTier"];
          billingInterval?: "monthly" | "annual";
          checkout_url?: string;
          error?: string;
        };

        if (data.code === "no_active_subscription") {
          await startFreshCheckout();
          return;
        }

        if (res.ok && data.checkout_url) {
          window.location.href = data.checkout_url;
          return;
        }

        if (res.ok && data.pending) {
          onToast(
            `Plan change to ${ECM_PLAN_LIMITS[tier].label} (${billingInterval}) requested — confirming payment now.`
          );
          setLocalBillingRefreshKey((k) => k + 1);
          void pullWorkspaceFromCloud(ws.org, ws, { includeLogs: false })
            .then(({ ws: synced }) => {
              saveOrgProfile(synced.org);
              writeOrgWorkspace(synced);
              onUpdateWorkspace(synced);
            })
            .catch(() => {});
          return;
        }

        if (res.ok && data.changed_in_place) {
          const nextTier = data.planTier || tier;
          const nextInterval = data.billingInterval || billingInterval;
          const cleanedBranding = { ...(ws.branding || {}) } as Record<string, unknown>;
          delete cleanedBranding._cancelAtPeriodEnd;
          delete cleanedBranding._cancelledAt;
          delete cleanedBranding._cancelReason;
          const nextOrg: EcmUserAccount = {
            ...ws.org,
            planTier: nextTier,
            billingInterval: nextInterval,
            cancelAtPeriodEnd: false,
            cancelledAt: undefined,
            cancelReason: undefined,
          };
          const nextWs: EcmWorkspaceState = {
            ...ws,
            org: nextOrg,
            branding: cleanedBranding as EcmWorkspaceState["branding"],
            auditEvents: [
              {
                id: `aud_${Date.now()}`,
                actor: ws.org.fullName || ws.org.email,
                action: "BILLING_PLAN_CHANGED",
                details: `Switched subscription plan to ${ECM_PLAN_LIMITS[nextTier].label} (${nextInterval}).`,
                createdAt: new Date().toISOString(),
              },
              ...ws.auditEvents,
            ],
          };
          saveOrgProfile(nextOrg);
          writeOrgWorkspace(nextWs);
          onUpdateWorkspace(nextWs);
          setLocalBillingRefreshKey((k) => k + 1);
          onToast(
            `Switched to ${ECM_PLAN_LIMITS[nextTier].label} (${nextInterval === "annual" ? "Annual" : "Monthly"}).`
          );
          void pullWorkspaceFromCloud(nextOrg, nextWs, { includeLogs: false })
            .then(({ ws: synced }) => {
              saveOrgProfile(synced.org);
              writeOrgWorkspace(synced);
              onUpdateWorkspace(synced);
            })
            .catch(() => {});
          return;
        }

        setBillingError(data.error || "Could not switch subscription plan right now. Please try again.");
        return;
      }

      await startFreshCheckout();
    } catch {
      setBillingError("Unable to reach checkout right now. Please try again.");
    } finally {
      setCheckoutBusy(null);
    }
  };

  const handleCheckPaymentStatus = async () => {
    if (!onCheckPaymentStatus || statusCheckBusy) return;
    setStatusCheckBusy(true);
    try {
      await onCheckPaymentStatus();
    } finally {
      setStatusCheckBusy(false);
    }
  };

  const savedPaymentMethodText = useMemo(() => {
    const pm = ws.org.paymentMethodSummary;
    if (!pm) return null;
    const brandRaw = (pm.brand || pm.type || "").trim();
    const brand = brandRaw
      ? brandRaw.charAt(0).toUpperCase() + brandRaw.slice(1).toLowerCase()
      : "Card";
    const last4 = (pm.last4 || "").trim();
    const exp =
      typeof pm.expMonth === "number" && typeof pm.expYear === "number"
        ? ` · Exp ${String(pm.expMonth).padStart(2, "0")}/${String(pm.expYear).slice(-2)}`
        : "";
    if (last4) return `${brand} •••• ${last4}${exp}`;
    if (brandRaw) return `${brand}${exp}`;
    return null;
  }, [ws.org.paymentMethodSummary]);

  const handleOpenCustomerPortal = async () => {
    if (!ws.org.dodoCustomerId || portalBusy) return;
    setPortalBusy(true);
    setBillingError(null);
    // Pre-open tab synchronously inside the click gesture so Safari/Chrome popup blockers don't suppress the portal
    let preopenedTab: Window | null = null;
    if (typeof window !== "undefined") {
      try {
        preopenedTab = window.open("", "_blank");
        if (preopenedTab) preopenedTab.opener = null;
      } catch {
        preopenedTab = null;
      }
    }
    const closePreopenedTab = () => {
      if (preopenedTab && !preopenedTab.closed) {
        try {
          preopenedTab.close();
        } catch {}
      }
      preopenedTab = null;
    };
    try {
      const res = await fetch("/api/ecm/dodo-checkout/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "portal" }),
      });
      const data = (await res.json().catch(() => ({}))) as { portal_url?: string; error?: string };
      if (res.ok && data?.portal_url) {
        if (preopenedTab && !preopenedTab.closed) {
          preopenedTab.location.href = data.portal_url;
        } else if (typeof window !== "undefined") {
          window.open(data.portal_url, "_blank", "noopener,noreferrer");
        }
        return;
      }
      closePreopenedTab();
      setBillingError(data?.error || "Unable to open the billing portal right now.");
    } catch {
      closePreopenedTab();
      setBillingError("Unable to reach the billing portal. Please try again.");
    } finally {
      setPortalBusy(false);
    }
  };

  const handleConfirmCancelSubscription = async () => {
    if (cancelBusy) return;
    setCancelBusy(true);
    setBillingError(null);
    try {
      const res = await fetch("/api/ecm/dodo-checkout/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "cancel",
          cancel_mode: ws.org.dodoSubscriptionId ? cancelMode : "immediate",
          reason: cancelReason,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        subscriptionStatus?: EcmUserAccount["subscriptionStatus"];
        cancelAtPeriodEnd?: boolean;
        error?: string;
      };
      if (!res.ok || !data?.ok) {
        setBillingError(data?.error || "Could not cancel subscription right now. Please try again.");
        setShowCancelModal(false);
        return;
      }

      const cancelledAtIso = new Date().toISOString();
      const nextOrg: EcmUserAccount = {
        ...ws.org,
        subscriptionStatus: data.subscriptionStatus || (data.cancelAtPeriodEnd ? ws.org.subscriptionStatus : "cancelled"),
        cancelAtPeriodEnd: Boolean(data.cancelAtPeriodEnd),
        cancelledAt: cancelledAtIso,
        cancelReason,
      };
      const nextBranding = {
        ...(ws.branding || {}),
        _cancelAtPeriodEnd: Boolean(data.cancelAtPeriodEnd),
        _cancelledAt: cancelledAtIso,
        _cancelReason: cancelReason,
      } as EcmWorkspaceState["branding"];
      const nextWs: EcmWorkspaceState = {
        ...ws,
        org: nextOrg,
        branding: nextBranding,
        auditEvents: [
          {
            id: `aud_${Date.now()}`,
            actor: ws.org.fullName || ws.org.email,
            action: "SUBSCRIPTION_CANCELLED",
            details: data.cancelAtPeriodEnd
              ? `Scheduled ${planLimits.label} subscription cancellation at end of billing period (${cancelReason}).`
              : `Cancelled ${planLimits.label} subscription (${cancelReason}).`,
            createdAt: new Date().toISOString(),
          },
          ...ws.auditEvents,
        ],
      };
      saveOrgProfile(nextOrg);
      writeOrgWorkspace(nextWs);
      onUpdateWorkspace(nextWs);
      setShowCancelModal(false);
      const cancelMsg = data.cancelAtPeriodEnd
        ? "Subscription set to cancel at the end of your current billing period."
        : "Your subscription has been cancelled.";
      onToast(cancelMsg);
    } catch {
      setBillingError("Network error while cancelling subscription. Please try again.");
      setShowCancelModal(false);
    } finally {
      setCancelBusy(false);
    }
  };

  const handleReactivateSubscription = async () => {
    if (cancelBusy) return;
    setCancelBusy(true);
    setBillingError(null);
    try {
      const res = await fetch("/api/ecm/dodo-checkout/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action: "reactivate" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        subscriptionStatus?: EcmUserAccount["subscriptionStatus"];
        error?: string;
      };
      if (!res.ok || !data?.ok) {
        setBillingError(data?.error || "Could not reactivate subscription right now.");
        return;
      }
      const nextOrg: EcmUserAccount = {
        ...ws.org,
        subscriptionStatus: data.subscriptionStatus || "active",
        cancelAtPeriodEnd: false,
        cancelledAt: undefined,
        cancelReason: undefined,
      };
      const cleanedBranding = { ...(ws.branding || {}) } as Record<string, unknown>;
      delete cleanedBranding._cancelAtPeriodEnd;
      delete cleanedBranding._cancelledAt;
      delete cleanedBranding._cancelReason;
      const nextWs: EcmWorkspaceState = {
        ...ws,
        org: nextOrg,
        branding: cleanedBranding as EcmWorkspaceState["branding"],
        auditEvents: [
          {
            id: `aud_${Date.now()}`,
            actor: ws.org.fullName || ws.org.email,
            action: "SUBSCRIPTION_REACTIVATED",
            details: `Reactivated ${planLimits.label} subscription renewal.`,
            createdAt: new Date().toISOString(),
          },
          ...ws.auditEvents,
        ],
      };
      saveOrgProfile(nextOrg);
      writeOrgWorkspace(nextWs);
      onUpdateWorkspace(nextWs);
      onToast("Your subscription renewal is active again.");
    } catch {
      setBillingError("Network error while reactivating subscription.");
    } finally {
      setCancelBusy(false);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings || teamBusy) return;
    if (!inviteName.trim() || !inviteEmail.trim()) {
      onToast("Enter both a name and work email to add a team member.");
      return;
    }
    if (seatCount >= planLimits.maxSeats) {
      onToast(
        `Your ${planLimits.label} plan includes up to ${planLimits.maxSeats} team seats. Upgrade in Plan & Billing to add more.`
      );
      handleSelectTab("billing");
      return;
    }
    setTeamBusy(true);
    setLastInviteLink(null);
    try {
      const cleanName = inviteName.trim();
      const cleanEmail = inviteEmail.trim().toLowerCase();
      const res = await inviteTeamMemberWithCloud(ws, {
        name: cleanName,
        email: cleanEmail,
        role: inviteRole,
      });
      if (!res.ok || !res.updatedWs) {
        onToast(res.error || "Could not add team member.");
        return;
      }
      onUpdateWorkspace(res.updatedWs);
      setInviteName("");
      setInviteEmail("");
      if (res.emailSent) {
        onToast(`Invitation emailed to ${cleanName} (${cleanEmail}).`);
      } else if (res.inviteUrl) {
        setLastInviteLink({ email: cleanEmail, url: res.inviteUrl });
        onToast(`Saved ${cleanName} — copy their invite link below.`);
      } else {
        onToast(
          `Saved ${cleanName}, but the invite email couldn't be delivered. Click Resend to try again.`
        );
      }
    } finally {
      setTeamBusy(false);
    }
  };

  const handleResendInvite = async (memberEmail: string, memberName: string) => {
    if (!canEditSettings || resendingEmail) return;
    setResendingEmail(memberEmail);
    setLastInviteLink(null);
    try {
      const res = await resendTeamInviteWithCloud(memberEmail);
      if (!res.ok) {
        onToast(res.error || "Could not resend invitation.");
        return;
      }
      if (res.emailSent) {
        onToast(`Resent invitation email to ${memberEmail}.`);
      } else if (res.inviteUrl) {
        setLastInviteLink({ email: memberEmail, url: res.inviteUrl });
        onToast(`Invite link refreshed for ${memberName} — copy it below.`);
      } else {
        onToast(
          `Couldn't deliver the invitation email to ${memberEmail}. Please try Resend again in a moment.`
        );
      }
    } finally {
      setResendingEmail(null);
    }
  };

  const handleRoleChange = async (memberEmail: string, role: EcmTeamRole) => {
    if (!canEditSettings || updatingEmail) return;
    setUpdatingEmail(memberEmail);
    try {
      const res = await updateTeamRoleWithCloud(ws, memberEmail, role);
      if (!res.ok || !res.updatedWs) {
        onToast(res.error || "Could not update role.");
        return;
      }
      onUpdateWorkspace(res.updatedWs);
      onToast(`Updated role to ${ECM_ROLE_META[role].label}.`);
    } finally {
      setUpdatingEmail(null);
    }
  };

  const handleRemoveMember = async (memberEmail: string, memberName: string) => {
    if (!canEditSettings || updatingEmail) return;
    setUpdatingEmail(memberEmail);
    try {
      const res = await removeTeamMemberWithCloud(ws, memberEmail);
      if (!res.ok || !res.updatedWs) {
        onToast(res.error || "Could not delete team member.");
        return;
      }
      if (lastInviteLink?.email.toLowerCase() === memberEmail.toLowerCase()) {
        setLastInviteLink(null);
      }
      onUpdateWorkspace(res.updatedWs);
      onToast(`Deleted ${memberName} from your workspace.`);
    } finally {
      setUpdatingEmail(null);
      setMemberToRemove(null);
    }
  };

  const realOwner = isRealWorkspaceOwner(ws);
  const { member: activeMemberInfo, isPreviewingRole } = getActiveTeamMember(ws);
  const activeRoleKey: EcmTeamRole = activeMemberInfo.role;

  const expectedDeleteName = (ws.org.companyName || "").trim() || "Unnamed Company";
  const confirmDeleteNameMatches =
    deleteConfirmInput.trim().replace(/\s+/g, " ").toLowerCase() ===
    expectedDeleteName.trim().replace(/\s+/g, " ").toLowerCase();
  const uploadedCertCount = ws.customers.filter((c) => Boolean(c.certificate)).length;
  const childEntityCount = entitiesList.filter((e) => !e.isPrimaryEntity && e.id !== ws.org.id).length;
  const isChildEntityWorkspace = ws.org.isPrimaryEntity === false;
  const isFounderComp = Boolean((ws.branding as Record<string, unknown> | undefined)?._founderComp);
  const hasActiveAutoRenewingSub =
    Boolean(ws.org.dodoSubscriptionId) &&
    !isFounderComp &&
    !isCancelAtPeriodEnd &&
    !isCancelled &&
    (ws.org.subscriptionStatus === "active" || ws.org.subscriptionStatus === "trialing");

  const handleExportAuditZipFromSettings = async () => {
    if (!onExportAuditZip || exportZipBusy) return;
    setExportZipBusy(true);
    try {
      await onExportAuditZip();
    } finally {
      setExportZipBusy(false);
    }
  };

  const handleConfirmDeleteWorkspace = async () => {
    if (deleteWorkspaceBusy || !confirmDeleteNameMatches || hasActiveAutoRenewingSub || childEntityCount > 0) {
      return;
    }
    setDeleteWorkspaceBusy(true);
    setDeleteWorkspaceError(null);
    try {
      const res = await fetch("/api/ecm/delete-workspace/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          confirmText: deleteConfirmInput,
          deleteAuthUser: deleteAuthUserChecked,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        code?: string;
        error?: string;
      };
      if (!res.ok || !data?.ok) {
        setDeleteWorkspaceError(
          data?.error || "Could not delete workspace right now. Please try again."
        );
        return;
      }
      setShowDeleteWorkspaceModal(false);
      onToast("Workspace permanently deleted.");
      onWorkspaceDeleted?.();
    } catch {
      setDeleteWorkspaceError("Network error while deleting workspace. Please try again.");
    } finally {
      setDeleteWorkspaceBusy(false);
    }
  };

  const handlePreviewRole = (targetRole: EcmTeamRole) => {
    if (!realOwner) return;
    const nextWs = setOwnerPreviewRole(ws, targetRole === "owner" ? null : targetRole);
    onUpdateWorkspace(nextWs);
    onToast(
      targetRole === "owner"
        ? "Returned to full Owner / Admin view."
        : `Previewing workspace as ${ECM_ROLE_META[targetRole].label}.`
    );
  };

  const primaryOwnerMember =
    teamMembers.find((m) => m.role === "owner") || teamMembers[0] || {
      id: "owner",
      name: ws.org.fullName || ws.org.companyName || "Workspace Owner",
      email: ws.org.parentEmail || ws.org.email,
      role: "owner" as EcmTeamRole,
      status: "active" as const,
      addedAt: ws.org.createdAt,
    };

  if (checkoutStatus) {
    return (
      <EcmPaymentStatusView
        statusNotice={checkoutStatus}
        org={ws.org}
        onStatusChange={(next) => onCheckoutStatusChange?.(next)}
        onViewBillingDetails={() => {
          onDismissCheckoutStatus?.();
          handleSelectTab("billing");
        }}
        onReturnToWorkspace={() => {
          onDismissCheckoutStatus?.();
          if (onNavigateDashboard) {
            onNavigateDashboard();
          } else {
            handleSelectTab("overview");
          }
        }}
        retryingCheckout={checkoutBusy !== null}
        onRetryCheckout={(retryTier) => {
          void handleStartCheckout(retryTier);
        }}
        onPaymentSucceededSync={() => {
          setLocalBillingRefreshKey((k) => k + 1);
          void (async () => {
            try {
              const { ws: synced } = await pullWorkspaceFromCloud(ws.org, ws, { includeLogs: false });
              saveOrgProfile(synced.org);
              writeOrgWorkspace(synced);
              onUpdateWorkspace(synced);
              setLocalBillingRefreshKey((k) => k + 1);
            } catch {
              const nextTier =
                checkoutStatus.planTier === "growth" || checkoutStatus.planTier === "firm" || checkoutStatus.planTier === "starter"
                  ? checkoutStatus.planTier
                  : ws.org.planTier || "starter";
              const nextOrg: EcmUserAccount = {
                ...ws.org,
                planTier: nextTier,
                billingInterval: checkoutStatus.billingInterval || billingInterval,
              };
              const nextWs: EcmWorkspaceState = { ...ws, org: nextOrg };
              saveOrgProfile(nextOrg);
              writeOrgWorkspace(nextWs);
              onUpdateWorkspace(nextWs);
            }
          })();
        }}
      />
    );
  }

  if (activeTab === "contact") {
    return (
      <EcmContactSupportTab
        ws={ws}
        onToast={onToast}
        onBackToSettings={() => {
          if (canEditSettings) {
            handleSelectTab("overview");
          } else if (onNavigateDashboard) {
            onNavigateDashboard();
          }
        }}
      />
    );
  }

  if (!canEditSettings) {
    return (
      <div className="ecm2-set-wrap">
        <section className="ecm2-card" style={{ maxWidth: "560px", margin: "24px auto" }}>
          <div className="ecm2-card-head">
            <h2 className="ecm2-card-title">
              <Lock size={13} style={{ display: "inline", marginRight: "6px", verticalAlign: "-2px" }} />
              Owner / Admin Access Required
            </h2>
          </div>
          <div className="ecm2-card-body" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <p style={{ margin: 0, fontSize: "13px", color: "#2d3a31", lineHeight: 1.5 }}>
              Only a Workspace <strong>Owner / Admin</strong> can view or edit Settings, Branding, Billing, and Team access.
              Your current role is <strong>{ECM_ROLE_META[activeRoleKey]?.label || activeRoleKey}</strong>.
            </p>
            {realOwner && isPreviewingRole && (
              <div>
                <button
                  type="button"
                  className="ecm2-act-btn primary"
                  onClick={() => handlePreviewRole("owner")}
                >
                  Return to Owner / Admin View
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    );
  }

  const navItems: Array<{ id: SettingsTabKey; label: string; icon: React.ReactNode }> = [
    { id: "overview", label: "Overview", icon: <LayoutGrid size={15} /> },
    { id: "general", label: "Organization", icon: <Building2 size={15} /> },
    { id: "branding", label: "Branding & Email", icon: <Mail size={15} /> },
    { id: "billing", label: "Plan & Billing", icon: <CreditCard size={15} /> },
    { id: "team", label: "Team & Roles", icon: <Users size={15} /> },
    { id: "contact", label: "Contact & Support", icon: <MessageSquare size={15} /> },
  ];

  const currentPlanFeatureList =
    PLAN_CARDS.find((c) => c.tier === planTier)?.features || PLAN_CARDS[0].features;

  return (
    <div className="ecm2-ws-page">
      {/* Left Settings Sub-Navigation */}
      <aside className="ecm2-ws-rail" aria-label="Settings sections">
        <div className="ecm2-ws-rail-title">Settings</div>
        <nav ref={railNavRef} className="ecm2-ws-rail-nav" role="tablist">
          {navItems.map((item) => {
            const isAct = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={isAct}
                className={`ecm2-ws-rail-item ${isAct ? "is-active" : ""}`}
                onClick={() => handleSelectTab(item.id)}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Settings Canvas */}
      <div className="ecm2-ws-main">
        {/* ============================================================
            TAB 1: OVERVIEW (Matches Uploaded Design + Faded-White Theme)
            ============================================================ */}
        {activeTab === "overview" && (
          <div className="ecm2-ws-stack">
            <div className="ecm2-ws-header">
              <div className="ecm2-ws-header-row">
                <h1 className="ecm2-page-title ecm2-ws-title">Workspace Settings</h1>
                <div className="ecm2-ws-header-meta">
                  <span className="ecm2-ws-env-pill">
                    {ws.org.companyName || "Workspace"}
                  </span>
                  <span className="ecm2-ws-env-pill">
                    <span className="ecm2-ws-env-dot" aria-hidden="true" />
                    {ws.org.dodoSubscriptionId ? "Active Billing" : trial.state === "trialing" ? "Free Trial" : "Billing Ready"}
                  </span>
                </div>
              </div>
              <p className="ecm2-ws-subtitle">
                Update company details, nexus states, buyer portal branding, billing, and team access for{" "}
                {ws.org.companyName || "your workspace"}.
              </p>
            </div>

            {/* Single Unified Workspace & Usage Strip (replaces redundant hero + 4-KPI rows) */}
            <div className="ecm2-set-billing-strip">
              <div className="ecm2-set-strip-cell">
                <span className="ecm2-set-strip-label">Workspace</span>
                <div className="ecm2-set-strip-val">
                  <span>{ws.org.companyName || "Organization"}</span>
                  <span className="ecm2-ws-plan-pill">{planLimits.label}</span>
                </div>
                <span className="ecm2-set-strip-sub">
                  {ws.org.entityCode ? `${ws.org.entityCode} · ` : ""}
                  {isCancelled
                    ? "Cancelled"
                    : isCancelAtPeriodEnd
                      ? "Cancels at Period End"
                      : trial.state === "active"
                        ? "Active Subscription"
                        : trial.badgeLabel}
                </span>
              </div>

              <div className="ecm2-set-strip-div" aria-hidden="true" />

              <div className="ecm2-set-strip-cell">
                <span className="ecm2-set-strip-label">Compliance Setup</span>
                <div className="ecm2-set-strip-val">
                  <span>{configuredStateCount} states</span>
                  {portalEnabled ? (
                    <span className="ecm2-ws-soft-green-pill">Portal On</span>
                  ) : (
                    <span className="ecm2-ws-amber-pill">Portal Off</span>
                  )}
                </div>
                <span className="ecm2-set-strip-sub">
                  {nexusCount > 0 ? "Custom nexus active" : "All 50 US states"}
                </span>
              </div>

              <div className="ecm2-set-strip-div" aria-hidden="true" />

              <div className="ecm2-set-strip-meters">
                <div className="ecm2-set-meter-row">
                  <div className="ecm2-set-meter-meta">
                    <span>Certificates</span>
                    <strong style={isOverCertCap ? { color: "#b91c1c" } : undefined}>
                      {certCount} / {isUnlimitedCerts ? "Unlimited" : planLimits.maxCerts.toLocaleString()}
                      {isOverCertCap ? " · Over limit" : !isUnlimitedCerts && certCount === planLimits.maxCerts ? " · Full" : ""}
                    </strong>
                  </div>
                  <div className="ecm2-set-progress">
                    <div
                      style={{
                        width: `${certPct}%`,
                        height: "100%",
                        background: certBarColor,
                      }}
                    />
                  </div>
                </div>
                <div className="ecm2-set-meter-row">
                  <div className="ecm2-set-meter-meta">
                    <span>Team Seats</span>
                    <strong style={isOverSeatCap ? { color: "#b91c1c" } : undefined}>
                      {seatCount} / {isUnlimitedSeats ? "Unlimited" : planLimits.maxSeats}
                      {isOverSeatCap ? " · Over limit" : ""}
                    </strong>
                  </div>
                  <div className="ecm2-set-progress">
                    <div
                      style={{
                        width: `${seatPct}%`,
                        height: "100%",
                        background: seatBarColor,
                      }}
                    />
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="ecm2-ws-primary-btn is-sm"
                onClick={() => handleSelectTab("billing")}
              >
                Manage Plan
              </button>
            </div>

            {/* 2x2 Section Overview Grid */}
            <div className="ecm2-ws-cards-grid">
              {/* Organization Card */}
              <section className="ecm2-ws-card">
                <button
                  type="button"
                  className="ecm2-ws-card-head"
                  onClick={() => handleSelectTab("general")}
                >
                  <div className="ecm2-ws-card-head-left">
                    <span className="ecm2-ws-card-icon">
                      <Building2 size={18} />
                    </span>
                    <div>
                      <h2>Organization</h2>
                      <p>Business and compliance information</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="ecm2-ws-chev" />
                </button>
                <div className="ecm2-ws-card-body">
                  <dl className="ecm2-ws-kv">
                    <div className="ecm2-ws-kv-row">
                      <dt>Legal name</dt>
                      <dd>{ws.org.companyName || "Not set"}</dd>
                    </div>
                    <div className="ecm2-ws-kv-row">
                      <dt>Primary contact</dt>
                      <dd>{ws.org.fullName || "Not set"}</dd>
                    </div>
                    <div className="ecm2-ws-kv-row">
                      <dt>Compliance email</dt>
                      <dd>{ws.org.replyToEmail || ws.org.email}</dd>
                    </div>
                  </dl>
                </div>
              </section>

              {/* Tax Nexus Card with Real US Map */}
              <section className="ecm2-ws-card">
                <button
                  type="button"
                  className="ecm2-ws-card-head"
                  onClick={onOpenNexusModal}
                >
                  <div className="ecm2-ws-card-head-left">
                    <span className="ecm2-ws-card-icon">
                      <MapPin size={18} />
                    </span>
                    <div>
                      <h2>Tax Nexus</h2>
                      <p>Manage the states where your business has tax nexus</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="ecm2-ws-chev" />
                </button>
                <div className="ecm2-ws-card-body ecm2-ws-nexus-body">
                  <div className="ecm2-ws-mini-map">
                    <EcmUsStatesMap
                      activeStates={activeMapStates}
                      selectedState={null}
                      onSelectState={() => onOpenNexusModal()}
                      getTooltip={(code) =>
                        activeMapStates.has(code) ? `${code} — Active Nexus` : `${code} — Outside Nexus`
                      }
                    />
                  </div>
                  <div className="ecm2-ws-nexus-div" aria-hidden="true" />
                  <div className="ecm2-ws-nexus-copy">
                    <div className="ecm2-ws-nexus-status">
                      <CheckCircle2 size={16} color="#16a34a" />
                      <strong>{configuredStateCount} states configured</strong>
                    </div>
                    <p>
                      {nexusCount > 0
                        ? `You have selected ${nexusCount} US state${nexusCount === 1 ? "" : "s"} for certificate management.`
                        : "You have selected all 50 US states for certificate management."}
                    </p>
                    <button
                      type="button"
                      className="ecm2-ws-outline-btn is-sm"
                      onClick={onOpenNexusModal}
                    >
                      Manage states
                    </button>
                  </div>
                </div>
              </section>

              {/* Team & Roles Card */}
              <section className="ecm2-ws-card">
                <button
                  type="button"
                  className="ecm2-ws-card-head"
                  onClick={() => handleSelectTab("team")}
                >
                  <div className="ecm2-ws-card-head-left">
                    <span className="ecm2-ws-card-icon">
                      <Users size={18} />
                    </span>
                    <div>
                      <h2>Team &amp; Roles</h2>
                      <p>Manage users, roles, and access to this workspace</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="ecm2-ws-chev" />
                </button>
                <div className="ecm2-ws-card-body ecm2-ws-team-preview">
                  <div className="ecm2-ws-member-row">
                    <div className="ecm2-ws-member-left">
                      <span className="ecm2-ws-avatar">
                        {(primaryOwnerMember.name || "O").charAt(0).toUpperCase()}
                      </span>
                      <strong>{primaryOwnerMember.name}</strong>
                      <span className="ecm2-ws-role-pill">
                        {ECM_ROLE_META[primaryOwnerMember.role]?.shortLabel || "Owner"}
                      </span>
                    </div>
                    <span className="ecm2-ws-member-meta">
                      Added: {formatShortDate(primaryOwnerMember.addedAt)}
                    </span>
                  </div>

                  <div className="ecm2-ws-member-row is-seat-row">
                    <div className="ecm2-ws-member-left">
                      <span className="ecm2-ws-avatar is-dashed">
                        <UserPlus size={14} />
                      </span>
                      <span className="ecm2-ws-seat-text">
                        {availableSeats === null
                          ? "Unlimited seats available"
                          : availableSeats > 0
                            ? `${availableSeats} available seat${availableSeats === 1 ? "" : "s"}`
                            : "Seat limit reached"}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="ecm2-ws-outline-btn is-sm"
                      onClick={() => handleSelectTab(availableSeats === 0 ? "billing" : "team")}
                    >
                      {availableSeats === 0 ? "Upgrade plan" : "Invite member"}
                    </button>
                  </div>
                </div>
              </section>

              {/* Branding & Email Card */}
              <section className="ecm2-ws-card">
                <button
                  type="button"
                  className="ecm2-ws-card-head"
                  onClick={() => handleSelectTab("branding")}
                >
                  <div className="ecm2-ws-card-head-left">
                    <span className="ecm2-ws-card-icon">
                      <Mail size={18} />
                    </span>
                    <div>
                      <h2>Branding &amp; Email</h2>
                      <p>Customize your customer portal and email communication</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="ecm2-ws-chev" />
                </button>
                <div className="ecm2-ws-card-body">
                  <dl className="ecm2-ws-kv">
                    <div className="ecm2-ws-kv-row">
                      <dt>
                        <Monitor size={14} /> Customer portal
                      </dt>
                      <dd>
                        {portalEnabled ? (
                          <span className="ecm2-ws-soft-green-pill">Enabled</span>
                        ) : (
                          <span className="ecm2-ws-amber-pill">Disabled</span>
                        )}
                      </dd>
                    </div>
                    <div className="ecm2-ws-kv-row">
                      <dt>
                        <ImageIcon size={14} /> Company logo
                      </dt>
                      <dd>
                        {logoUrl ? (
                          <span className="ecm2-ws-soft-green-pill">Uploaded</span>
                        ) : planLimits.customBranding ? (
                          <span className="ecm2-ws-muted">Not uploaded</span>
                        ) : (
                          <span className="ecm2-ws-amber-pill">Growth &amp; Firm</span>
                        )}
                      </dd>
                    </div>
                    <div className="ecm2-ws-kv-row">
                      <dt>
                        <Globe size={14} /> Custom domain
                      </dt>
                      <dd>
                        {domainState.status === "verified" ? (
                          <span className="ecm2-ws-soft-green-pill">{domainState.domain}</span>
                        ) : domainState.domain ? (
                          <span className="ecm2-ws-plan-pill">{domainState.domain}</span>
                        ) : planLimits.multiEntity ? (
                          <span className="ecm2-ws-muted">Not configured</span>
                        ) : (
                          <span className="ecm2-ws-amber-pill">CPA / Firm</span>
                        )}
                      </dd>
                    </div>
                  </dl>
                </div>
              </section>
            </div>

            {/* Bottom Plan-Aware Multi-Entity Banner */}
            <section
              className={`ecm2-ws-promo-banner ${planLimits.multiEntity ? "is-unlocked" : ""}`}
            >
              <div className="ecm2-ws-promo-left">
                <span className="ecm2-ws-promo-icon">
                  <Layers size={20} />
                </span>
                <div>
                  <strong>Multi-entity &amp; Client Workspaces</strong>
                  <p>
                    {planLimits.multiEntity
                      ? `Active on your CPA / Firm plan — managing ${entitiesList.length} ${entitiesList.length === 1 ? "workspace" : "workspaces"} from one login.`
                      : "Manage unlimited client companies or legal subsidiaries from one login."}
                  </p>
                </div>
              </div>
              <div className="ecm2-ws-promo-right">
                {!planLimits.multiEntity ? (
                  <>
                    <span className="ecm2-ws-amber-pill is-lg">Available on CPA / Firm plan</span>
                    <button
                      type="button"
                      className="ecm2-ws-primary-btn"
                      onClick={() => handleSelectTab("billing")}
                    >
                      Upgrade to CPA / Firm →
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="ecm2-ws-primary-btn"
                    onClick={() => handleSelectTab("general")}
                  >
                    Manage Workspaces ({entitiesList.length}) →
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ============================================================
            TAB 2: ORGANIZATION, TAX NEXUS & MULTI-ENTITY
            ============================================================ */}
        {activeTab === "general" && (
          <div className="ecm2-ws-stack">
            <div className="ecm2-ws-header">
              <h1 className="ecm2-page-title ecm2-ws-title">Organization &amp; Tax Nexus</h1>
              <p className="ecm2-ws-subtitle">
                Keep your company info, reply-to email, nexus states, and client workspaces up to date.
              </p>
            </div>

            <section className="ecm2-ws-card">
              <div className="ecm2-ws-card-head is-static">
                <div className="ecm2-ws-card-head-left">
                  <span className="ecm2-ws-card-icon">
                    <Building2 size={17} />
                  </span>
                  <div>
                    <h2>Organization Profile</h2>
                    <p>Shown on buyer upload portals, request emails, and audit exports</p>
                  </div>
                </div>
              </div>
              <div className="ecm2-ws-card-body">
                <form className="ecm2-set-form" onSubmit={handleSaveOrg}>
                  <div className="ecm2-set-field-row">
                    <div>
                      <label className="ecm2-field-label" htmlFor="set-org-name">
                        Company / Legal Entity Name
                      </label>
                      <input
                        id="set-org-name"
                        className="ecm2-input"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        disabled={!canEditSettings}
                      />
                    </div>
                    <div>
                      <label className="ecm2-field-label" htmlFor="set-full-name">
                        Primary Contact / Owner
                      </label>
                      <input
                        id="set-full-name"
                        className="ecm2-input"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        disabled={!canEditSettings}
                      />
                    </div>
                  </div>

                  <div className="ecm2-set-field-row">
                    <div>
                      <label className="ecm2-field-label" htmlFor="set-reply-to">
                        Reply-To Compliance Email
                      </label>
                      <input
                        id="set-reply-to"
                        type="email"
                        className="ecm2-input"
                        value={replyToEmail}
                        onChange={(e) => setReplyToEmail(e.target.value)}
                        disabled={!canEditSettings}
                      />
                      <p style={{ margin: "4px 0 0", fontSize: "11.5px", color: "#556256", lineHeight: 1.4 }}>
                        Customer replies go here. Changing this won&apos;t affect your sign-in email.
                      </p>
                    </div>
                    <div>
                      <label className="ecm2-field-label">Active Tax Nexus States</label>
                      <button
                        type="button"
                        className="ecm2-act-btn ecm2-set-nexus-btn"
                        onClick={onOpenNexusModal}
                      >
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                          <MapPin size={12} />{" "}
                          {nexusCount > 0 ? `${nexusCount} states selected` : "All 50 states"}
                        </span>
                        <span style={{ fontSize: "11px", color: "#193b25", fontWeight: 700 }}>
                          Edit →
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="ecm2-set-card-footer end">
                    <button
                      type="submit"
                      className="ecm2-ws-primary-btn is-sm"
                      disabled={!canEditSettings || orgSaveBusy}
                    >
                      <Save size={13} /> {orgSaveBusy ? "Saving…" : "Save Profile"}
                    </button>
                  </div>
                </form>
              </div>
            </section>

            <section className="ecm2-ws-card">
              <div className="ecm2-ws-card-head is-static">
                <div className="ecm2-ws-card-head-left">
                  <span className="ecm2-ws-card-icon">
                    <Layers size={17} />
                  </span>
                  <div>
                    <h2>Multi-Entity &amp; Client Workspaces</h2>
                    <p>Switch cleanly between separate legal subsidiaries or CPA client accounts</p>
                  </div>
                </div>
                <span className={planLimits.multiEntity ? "ecm2-ws-soft-green-pill" : "ecm2-ws-amber-pill"}>
                  {planLimits.multiEntity
                    ? `${entitiesList.length} ${entitiesList.length === 1 ? "entity" : "entities"}`
                    : "CPA / Firm Plan"}
                </span>
              </div>
              <div className="ecm2-ws-card-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                {!planLimits.multiEntity ? (
                  <div className="ecm2-set-upgrade-bar">
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        fontWeight: 600,
                        flex: "1 1 200px",
                      }}
                    >
                      <Lock size={13} style={{ flexShrink: 0 }} /> Manage unlimited client companies
                      or legal subsidiaries from one login on the CPA / Firm plan ($149/mo).
                    </span>
                    <button
                      type="button"
                      className="ecm2-ws-primary-btn is-sm"
                      onClick={() => handleSelectTab("billing")}
                    >
                      Upgrade to CPA / Firm →
                    </button>
                  </div>
                ) : (
                  <>
                    <form
                      className="ecm2-set-invite-grid"
                      onSubmit={handleAddEntity}
                      style={{ gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 0.7fr) auto" }}
                    >
                      <div>
                        <label className="ecm2-field-label" htmlFor="ent-name">
                          Client / Subsidiary Name
                        </label>
                        <input
                          id="ent-name"
                          className="ecm2-input"
                          placeholder="e.g. Pacific Cloud Holdings LLC"
                          value={newEntityName}
                          onChange={(e) => setNewEntityName(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="ecm2-field-label" htmlFor="ent-code">
                          Code
                        </label>
                        <input
                          id="ent-code"
                          className="ecm2-input"
                          placeholder="CLI-02"
                          value={newEntityCode}
                          onChange={(e) => setNewEntityCode(e.target.value)}
                        />
                      </div>
                      <button
                        type="submit"
                        className="ecm2-ws-primary-btn is-sm"
                        style={{ height: "31px" }}
                        disabled={entityBusy || !newEntityName.trim()}
                      >
                        <Plus size={13} /> {entityBusy ? "Adding…" : "Add"}
                      </button>
                    </form>

                    <div className="ecm2-table-wrap">
                      <table className="ecm2-table">
                        <thead>
                          <tr>
                            <th>Entity Name</th>
                            <th>Code</th>
                            <th>Status</th>
                            <th style={{ width: "120px" }}>Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {entitiesList.map((ent) => {
                            const isCurrent = ent.id === ws.org.id;
                            return (
                              <tr key={ent.id}>
                                <td style={{ fontWeight: 700 }}>{ent.companyName}</td>
                                <td>{ent.entityCode || (ent.isPrimaryEntity ? "PRIMARY" : "—")}</td>
                                <td>
                                  <span
                                    className={`ecm2-status-pill ${
                                      isCurrent ? "valid" : "pending_review"
                                    }`}
                                  >
                                    {isCurrent ? "Active" : "Client"}
                                  </span>
                                </td>
                                <td>
                                  <div style={{ display: "inline-flex", gap: "5px" }}>
                                    {!isCurrent && (
                                      <button
                                        type="button"
                                        className="ecm2-act-btn primary"
                                        onClick={() => handleSwitchEntityLocal(ent)}
                                      >
                                        Switch
                                      </button>
                                    )}
                                    {!ent.isPrimaryEntity && (
                                      confirmDeleteEntityId === ent.id ? (
                                        <>
                                          <button
                                            type="button"
                                            className="ecm2-act-btn"
                                            disabled={entityBusy}
                                            onClick={() => void handleRemoveEntityLocal(ent.id)}
                                            style={{ color: "#b91c1c", fontWeight: 700 }}
                                            title="Confirm delete client entity"
                                          >
                                            Confirm
                                          </button>
                                          <button
                                            type="button"
                                            className="ecm2-act-btn"
                                            disabled={entityBusy}
                                            onClick={() => setConfirmDeleteEntityId(null)}
                                            title="Cancel delete"
                                          >
                                            Cancel
                                          </button>
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          className="ecm2-act-btn"
                                          disabled={entityBusy}
                                          onClick={() => setConfirmDeleteEntityId(ent.id)}
                                          title="Remove client entity"
                                        >
                                          <Trash2 size={12} />
                                        </button>
                                      )
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </section>

            {realOwner && !isChildEntityWorkspace && (
              <section className="ecm2-ws-cancel-card">
                <div className="ecm2-ws-cancel-left">
                  <span className="ecm2-ws-cancel-icon">
                    <AlertTriangle size={18} />
                  </span>
                  <div>
                    <h3>Export &amp; Delete Workspace</h3>
                    <p>
                      Download your complete state-sorted Audit ZIP anytime, or permanently delete{" "}
                      <strong>{ws.org.companyName || "this workspace"}</strong> along with all{" "}
                      customer records, buyer tax IDs, uploaded certificate files, and audit logs.
                    </p>
                  </div>
                </div>
                <div className="ecm2-ws-cancel-actions" style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {onExportAuditZip && (
                    <button
                      type="button"
                      className="ecm2-ws-outline-btn is-sm"
                      disabled={exportZipBusy}
                      onClick={() => void handleExportAuditZipFromSettings()}
                    >
                      <Download size={13} />{" "}
                      {exportZipBusy ? "Preparing ZIP…" : "Download Audit ZIP"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="ecm2-ws-danger-outline-btn"
                    disabled={isDemoMode || isPreviewingRole}
                    title={
                      isDemoMode
                        ? "Workspace deletion is disabled in the interactive sandbox."
                        : isPreviewingRole
                          ? "Return to Owner view to delete this workspace."
                          : "Permanently delete this workspace and all files"
                    }
                    onClick={() => {
                      setDeleteConfirmInput("");
                      setDeleteWorkspaceError(null);
                      setDeleteAuthUserChecked(true);
                      setShowDeleteWorkspaceModal(true);
                    }}
                  >
                    <Trash2 size={13} /> Delete Workspace
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 3: BRANDING & EMAIL (Plan-Aware for Starter / Growth / Firm)
            ============================================================ */}
        {activeTab === "branding" && (
          <div className="ecm2-ws-stack">
            <div className="ecm2-ws-header">
              <h1 className="ecm2-page-title ecm2-ws-title">Branding &amp; Email</h1>
              <p className="ecm2-ws-subtitle">
                Set how your buyer upload link looks, which email address sends requests, and your custom domain.
              </p>
            </div>

            <section className="ecm2-ws-card">
              <div
                className="ecm2-ws-card-head is-static"
                style={{ justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}
              >
                <div className="ecm2-ws-card-head-left">
                  <span className="ecm2-ws-card-icon">
                    <Monitor size={17} />
                  </span>
                  <div>
                    <h2>Customer Upload Portal</h2>
                    <p>Control whether buyers can open upload links and submit exemption certificates</p>
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  {portalEnabled ? (
                    <span className="ecm2-ws-soft-green-pill">Enabled</span>
                  ) : (
                    <span className="ecm2-ws-amber-pill">Disabled</span>
                  )}
                  <button
                    type="button"
                    className="ecm2-ws-outline-btn is-sm"
                    disabled={!canEditSettings || portalToggleBusy}
                    onClick={() => void handleTogglePortalEnabled(!portalEnabled)}
                  >
                    {portalToggleBusy
                      ? "Saving…"
                      : portalEnabled
                        ? "Disable Portal"
                        : "Enable Portal"}
                  </button>
                </div>
              </div>
            </section>

            <div className="ecm2-set-two-col">
              {/* Left: Branding Form */}
              <section className="ecm2-ws-card">
                <div className="ecm2-ws-card-head is-static">
                  <div className="ecm2-ws-card-head-left">
                    <span className="ecm2-ws-card-icon">
                      <ImageIcon size={17} />
                    </span>
                    <div>
                      <h2>Buyer Portal &amp; Email Branding</h2>
                      <p>Logo, accent color, portal headline, and footer signature</p>
                    </div>
                  </div>
                  {!planLimits.customBranding && (
                    <span className="ecm2-ws-amber-pill">Growth &amp; Firm</span>
                  )}
                </div>
                <div className="ecm2-ws-card-body">
                  {!planLimits.customBranding && (
                    <div className="ecm2-set-upgrade-bar" style={{ marginBottom: "12px" }}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          fontWeight: 600,
                          flex: "1 1 200px",
                        }}
                      >
                        <Lock size={13} style={{ flexShrink: 0 }} /> Custom logo and buyer portal
                        branding unlock on Growth ($79/mo) and CPA / Firm.
                      </span>
                      <button
                        type="button"
                        className="ecm2-ws-primary-btn is-sm"
                        onClick={() => handleSelectTab("billing")}
                      >
                        Upgrade →
                      </button>
                    </div>
                  )}

                  <form
                    className="ecm2-set-form"
                    onSubmit={handleSaveBranding}
                    style={!planLimits.customBranding ? { opacity: 0.65 } : undefined}
                  >
                    <div className="ecm2-set-brand-row">
                      <div>
                        <label className="ecm2-field-label" htmlFor="set-logo-file">
                          Company Logo (PNG, JPG, WebP · max 400 KB)
                        </label>
                        <input
                          id="set-logo-file"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="ecm2-input"
                          style={{ padding: "4px 8px" }}
                          onChange={handleLogoUpload}
                          disabled={!canEditSettings || !planLimits.customBranding}
                        />
                      </div>
                      <div>
                        <label className="ecm2-field-label" htmlFor="set-accent">
                          Brand Color
                        </label>
                        <input
                          id="set-accent"
                          type="color"
                          value={accentColor}
                          onChange={(e) => setAccentColor(e.target.value)}
                          disabled={!canEditSettings || !planLimits.customBranding}
                          style={{
                            width: "100%",
                            height: "31px",
                            border: "1px solid #9ab0ce",
                            borderRadius: "4px",
                            cursor: "pointer",
                            background: "#fafbf7",
                            padding: "2px",
                          }}
                        />
                      </div>
                    </div>

                    {logoUrl && (
                      <div className="ecm2-set-logo-preview">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={logoUrl}
                          alt="Company logo preview"
                          style={{ maxHeight: "24px", maxWidth: "140px", objectFit: "contain" }}
                        />
                        {canEditSettings && (
                          <button
                            type="button"
                            className="ecm2-act-btn"
                            onClick={() => {
                              setLogoUrl("");
                              setLogoStoragePath("");
                            }}
                          >
                            Remove Logo
                          </button>
                        )}
                      </div>
                    )}

                    <div className="ecm2-set-field-row">
                      <div>
                        <label className="ecm2-field-label" htmlFor="set-sender-fmt">
                          Email Sender Format
                        </label>
                        <select
                          id="set-sender-fmt"
                          className="ecm2-input"
                          value={senderDisplayFormat}
                          onChange={(e) =>
                            setSenderDisplayFormat(e.target.value as "via_platform" | "direct")
                          }
                          disabled={!canEditSettings || !planLimits.customBranding}
                        >
                          <option value="via_platform">
                            {companyName || "Your Company"} via SaaSTaxCalc
                          </option>
                          <option value="direct">{companyName || "Your Company"} (Direct)</option>
                        </select>
                      </div>
                      <div>
                        <label className="ecm2-field-label" htmlFor="set-sig">
                          Email Footer Signature
                        </label>
                        <input
                          id="set-sig"
                          className="ecm2-input"
                          placeholder={`${companyName || "Accounts Receivable"} · Tax Compliance`}
                          value={emailFooterSignature}
                          onChange={(e) => setEmailFooterSignature(e.target.value)}
                          disabled={!canEditSettings || !planLimits.customBranding}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="ecm2-field-label" htmlFor="set-email-subject">
                        Request Email Subject Template
                      </label>
                      <input
                        id="set-email-subject"
                        className="ecm2-input"
                        placeholder="Action Required: Tax Exemption Certificate for {{customer_company}}"
                        value={emailSubjectTemplate}
                        onChange={(e) => setEmailSubjectTemplate(e.target.value)}
                        disabled={!canEditSettings || !planLimits.customBranding}
                      />
                    </div>

                    <div>
                      <label className="ecm2-field-label" htmlFor="set-email-intro">
                        Request Email Intro Template
                      </label>
                      <textarea
                        id="set-email-intro"
                        className="ecm2-set-textarea"
                        rows={2}
                        placeholder="Please upload your state tax exemption certificate using the secure portal link below."
                        value={emailIntroTemplate}
                        onChange={(e) => setEmailIntroTemplate(e.target.value)}
                        disabled={!canEditSettings || !planLimits.customBranding}
                      />
                    </div>

                    <div>
                      <label className="ecm2-field-label" htmlFor="set-headline">
                        Buyer Portal Headline
                      </label>
                      <input
                        id="set-headline"
                        className="ecm2-input"
                        placeholder={`Submit your tax exemption certificate for ${companyName || "our team"}`}
                        value={portalHeadline}
                        onChange={(e) => setPortalHeadline(e.target.value)}
                        disabled={!canEditSettings || !planLimits.customBranding}
                      />
                    </div>

                    <div>
                      <label className="ecm2-field-label" htmlFor="set-note">
                        Buyer Portal Instructions
                      </label>
                      <textarea
                        id="set-note"
                        className="ecm2-set-textarea"
                        rows={2}
                        placeholder="Upload or e-sign your state resale certificate to keep your account tax-exempt."
                        value={portalNote}
                        onChange={(e) => setPortalNote(e.target.value)}
                        disabled={!canEditSettings || !planLimits.customBranding}
                      />
                    </div>

                    <div className="ecm2-set-card-footer">
                      <button
                        type="button"
                        className="ecm2-ws-outline-btn is-sm"
                        disabled={!planLimits.customBranding || brandingSaveBusy}
                        onClick={() => {
                          setAccentColor("#17231d");
                          setPortalHeadline("");
                          setPortalNote("");
                          setEmailSubjectTemplate("");
                          setEmailIntroTemplate("");
                          setEmailFooterSignature("");
                          setSenderDisplayFormat("via_platform");
                        }}
                      >
                        Reset Default
                      </button>
                      <button
                        type="submit"
                        className="ecm2-ws-primary-btn is-sm"
                        disabled={!canEditSettings || brandingSaveBusy}
                      >
                        <Save size={13} /> {brandingSaveBusy ? "Saving…" : "Save Branding"}
                      </button>
                    </div>
                  </form>
                </div>
              </section>

              {/* Right: Live Preview + Custom Sending Domain */}
              <div className="ecm2-set-col-stack">
                <section className="ecm2-ws-card">
                  <div className="ecm2-ws-card-head is-static">
                    <div className="ecm2-ws-card-head-left">
                      <span className="ecm2-ws-card-icon">
                        <Eye size={17} />
                      </span>
                      <div>
                        <h2>Live Email &amp; Portal Preview</h2>
                        <p>What your customers see when uploading certificates</p>
                      </div>
                    </div>
                  </div>
                  <div className="ecm2-ws-card-body">
                    <div className="ecm2-set-preview-frame">
                      <div
                        style={{
                          background: /^#[0-9a-fA-F]{6}$/.test(accentColor) ? accentColor : "#17231d",
                          color: "#ffffff",
                          padding: "9px 12px",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                        }}
                      >
                        {logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={logoUrl}
                            alt="Brand logo preview"
                            style={{
                              maxHeight: "22px",
                              maxWidth: "90px",
                              objectFit: "contain",
                              background: "#fcfcf9",
                              padding: "2px 4px",
                              borderRadius: "3px",
                            }}
                          />
                        ) : (
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: "22px",
                              height: "22px",
                              borderRadius: "4px",
                              background: "rgba(255,255,255,0.18)",
                              fontSize: "11px",
                              fontWeight: 700,
                            }}
                          >
                            {(companyName || "Y").charAt(0).toUpperCase()}
                          </span>
                        )}
                        <span style={{ fontSize: "13px", fontWeight: 700 }}>
                          {portalHeadline.trim() || companyName || "Your Company Name"}
                        </span>
                      </div>
                      <div
                        style={{
                          padding: "11px 12px",
                          fontSize: "12px",
                          color: "#111a16",
                          lineHeight: 1.45,
                          background: "#fcfcf9",
                        }}
                      >
                        <p style={{ margin: "0 0 10px" }}>
                          {portalNote.trim() ||
                            "Upload or e-sign your state resale certificate to keep your account tax-exempt."}
                        </p>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: "8px",
                          }}
                        >
                          <span
                            style={{
                              display: "inline-block",
                              background: /^#[0-9a-fA-F]{6}$/.test(accentColor)
                                ? accentColor
                                : "#17231d",
                              color: "#ffffff",
                              fontSize: "11px",
                              fontWeight: 700,
                              padding: "5px 11px",
                              borderRadius: "5px",
                            }}
                          >
                            Upload or E-Sign Certificate
                          </span>
                          <span style={{ fontSize: "10.5px", color: "#556256", fontWeight: 600 }}>
                            {emailFooterSignature.trim() ||
                              `${companyName || "Your Company"} · Tax Compliance`}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="ecm2-ws-card">
                  <div className="ecm2-ws-card-head is-static">
                    <div className="ecm2-ws-card-head-left">
                      <span className="ecm2-ws-card-icon">
                        <Globe size={17} />
                      </span>
                      <div>
                        <h2>Custom Sending Domain</h2>
                        <p>Send exemption requests from your own company domain</p>
                      </div>
                    </div>
                    {domainState.domain ? (
                      <span
                        className={
                          domainState.status === "verified"
                            ? "ecm2-ws-soft-green-pill"
                            : "ecm2-ws-plan-pill"
                        }
                      >
                        {domainState.status === "verified" ? "Verified" : domainState.status}
                      </span>
                    ) : (
                      <span className={planLimits.multiEntity ? "ecm2-ws-soft-green-pill" : "ecm2-ws-amber-pill"}>
                        {planLimits.multiEntity ? "Ready" : "CPA / Firm"}
                      </span>
                    )}
                  </div>
                  <div className="ecm2-ws-card-body">
                    {!planLimits.multiEntity ? (
                      <div className="ecm2-set-upgrade-bar">
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            fontWeight: 600,
                            flex: "1 1 200px",
                          }}
                        >
                          <Lock size={13} style={{ flexShrink: 0 }} /> Send from your own domain
                          (e.g. tax@yourcompany.com) on CPA / Firm ($149/mo).
                        </span>
                        <button
                          type="button"
                          className="ecm2-ws-primary-btn is-sm"
                          onClick={() => handleSelectTab("billing")}
                        >
                          Upgrade →
                        </button>
                      </div>
                    ) : !domainState.domain ? (
                      <form
                        onSubmit={handleAddCustomDomain}
                        style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "flex-end" }}
                      >
                        <div style={{ flex: "1 1 180px" }}>
                          <label className="ecm2-field-label" htmlFor="set-custom-from">
                            Sender Email Address
                          </label>
                          <input
                            id="set-custom-from"
                            type="email"
                            className="ecm2-input"
                            placeholder="tax@yourcompany.com"
                            value={customFromInput}
                            onChange={(e) => setCustomFromInput(e.target.value)}
                            disabled={!canEditSettings || domainBusy}
                            required
                          />
                        </div>
                        <button
                          type="submit"
                          className="ecm2-ws-primary-btn is-sm"
                          style={{ height: "31px" }}
                          disabled={!canEditSettings || domainBusy}
                        >
                          {domainBusy ? "Adding…" : "Add Domain"}
                        </button>
                      </form>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            flexWrap: "wrap",
                            gap: "8px",
                            fontSize: "12.5px",
                            color: "#0b2247",
                          }}
                        >
                          <div>
                            <strong>{domainState.fromEmail}</strong>{" "}
                            <span style={{ color: "#556256", fontSize: "11.5px" }}>
                              ({domainState.domain})
                            </span>
                          </div>
                          <div style={{ display: "inline-flex", gap: "6px", flexWrap: "wrap" }}>
                            {domainState.status !== "verified" && (
                              <button
                                type="button"
                                className="ecm2-ws-primary-btn is-sm"
                                disabled={!canEditSettings || domainBusy}
                                onClick={handleVerifyCustomDomain}
                              >
                                <CheckCircle2 size={12} /> {domainBusy ? "Checking…" : "Verify DNS"}
                              </button>
                            )}
                            <button
                              type="button"
                              className="ecm2-ws-danger-outline-btn is-sm"
                              disabled={!canEditSettings || domainBusy}
                              onClick={() => setShowDeleteDomainModal(true)}
                            >
                              <Trash2 size={12} /> Remove
                            </button>
                          </div>
                        </div>

                        {domainState.status === "verified" ? (
                          <div
                            style={{
                              padding: "8px 10px",
                              borderRadius: "6px",
                              border: "1px solid #86efac",
                              background: "#f0fdf4",
                              color: "#166534",
                              fontSize: "12px",
                              fontWeight: 600,
                            }}
                          >
                            Verified — outgoing requests and reminders now send from{" "}
                            {domainState.fromEmail}.
                          </div>
                        ) : (
                          domainState.records.length > 0 && (
                            <div
                              className="ecm2-table-wrap"
                              style={{ border: "1px solid #d8dbd0", borderRadius: "6px" }}
                            >
                              <table className="ecm2-table">
                                <thead>
                                  <tr>
                                    <th>Type</th>
                                    <th>Host</th>
                                    <th>Value</th>
                                    <th>Status</th>
                                    <th style={{ textAlign: "right" }}>Copy</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {domainState.records.map((rec, idx) => (
                                    <tr key={`${rec.type}-${rec.name}-${idx}`}>
                                      <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                                        {rec.type || "TXT"}
                                      </td>
                                      <td
                                        style={{
                                          fontFamily: "monospace",
                                          fontSize: "11px",
                                          wordBreak: "break-all",
                                        }}
                                      >
                                        {rec.name || "@"}
                                      </td>
                                      <td
                                        style={{
                                          fontFamily: "monospace",
                                          fontSize: "11px",
                                          wordBreak: "break-all",
                                          maxWidth: "180px",
                                        }}
                                      >
                                        {rec.value || ""}
                                      </td>
                                      <td>
                                        <span
                                          className={`ecm2-status-pill ${
                                            rec.status === "verified" ? "valid" : "pending_review"
                                          }`}
                                        >
                                          {rec.status || "pending"}
                                        </span>
                                      </td>
                                      <td style={{ textAlign: "right" }}>
                                        <button
                                          type="button"
                                          className="ecm2-act-btn"
                                          onClick={() => {
                                            if (rec.value && typeof navigator !== "undefined") {
                                              void navigator.clipboard.writeText(rec.value);
                                              onToast(`Copied ${rec.type || "DNS"} value.`);
                                            }
                                          }}
                                        >
                                          Copy
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 4: PLAN & BILLING (With Separate Cancel Subscription Section)
            ============================================================ */}
        {activeTab === "billing" && (
          <div className="ecm2-ws-stack">
            <div className="ecm2-ws-header">
              <div className="ecm2-ws-header-row">
                <h1 className="ecm2-page-title ecm2-ws-title">Plan &amp; Billing</h1>
                <div className="ecm2-ws-header-meta">
                  <span className="ecm2-ws-env-pill">
                    {ws.org.companyName || "Workspace"}
                  </span>
                  <span className="ecm2-ws-env-pill">
                    <span className="ecm2-ws-env-dot" aria-hidden="true" />
                    {ws.org.dodoSubscriptionId ? "Active Billing" : trial.state === "trialing" ? "Free Trial" : "Billing Ready"}
                  </span>
                </div>
              </div>
              <p className="ecm2-ws-subtitle">
                Check your {planLimits.label} plan usage, download invoices, switch plans, or cancel anytime.
              </p>
            </div>

            {/* Persistent Renewal Payment Failure / Past-Due Recovery Card */}
            {ws.org.subscriptionStatus === "on_hold" && (
              <div className="ecm2-pay-card is-failed" role="alert">
                <div className="ecm2-pay-card-left">
                  <div className="ecm2-pay-card-ico is-failed">
                    <AlertTriangle size={20} />
                  </div>
                  <div className="ecm2-pay-card-body">
                    <div className="ecm2-pay-card-head">
                      <h2 className="ecm2-pay-card-title">
                        {trial.state === "on_hold_grace"
                          ? "Action needed: Renewal payment failed"
                          : "Workspace paused: Renewal payment overdue"}
                      </h2>
                      <span className="ecm2-pay-badge is-failed">
                        {trial.state === "on_hold_grace"
                          ? `Past Due · ${trial.graceDaysRemaining} ${trial.graceDaysRemaining === 1 ? "day" : "days"} grace`
                          : "Workspace Paused"}
                      </span>
                    </div>
                    <p className="ecm2-pay-card-desc">
                      {trial.state === "on_hold_grace"
                        ? `Your latest renewal charge didn't go through. You have ${trial.graceDaysRemaining} ${trial.graceDaysRemaining === 1 ? "day" : "days"} left in your 5-day grace period${trial.formattedEndDate ? ` (ends ${trial.formattedEndDate})` : ""} — update your payment method now to avoid any interruption.`
                        : "Your 5-day payment grace period has ended and new certificate requests are paused. All of your existing certificates and audit records remain safely stored — update your payment method to restore access immediately."}
                    </p>
                    <div className="ecm2-pay-card-acts">
                      <button
                        type="button"
                        className="ecm2-at-export-btn"
                        disabled={portalBusy}
                        onClick={() => void handleOpenCustomerPortal()}
                      >
                        <CreditCard size={14} />
                        <span>{portalBusy ? "Opening portal…" : "Update Payment Method"}</span>
                      </button>
                      {onCheckPaymentStatus && (
                        <button
                          type="button"
                          className="ecm2-at-outline-btn"
                          disabled={statusCheckBusy}
                          onClick={() => void handleCheckPaymentStatus()}
                        >
                          <RefreshCw size={13} className={statusCheckBusy ? "ecm2-bh-spin" : ""} />
                          <span>{statusCheckBusy ? "Checking…" : "I've Updated My Card"}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Over-Quota Banner (e.g. after downgrading to a lower tier) */}
            {(isOverCertCap || isOverSeatCap) && (
              <div
                role="status"
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  padding: "11px 14px",
                  borderRadius: "8px",
                  background: "#fffbeb",
                  border: "1px solid #f59e0b",
                  color: "#78350f",
                  fontSize: "12.8px",
                  lineHeight: 1.5,
                }}
              >
                <AlertTriangle size={16} color="#b45309" style={{ flexShrink: 0, marginTop: "2px" }} />
                <div>
                  <strong>Your workspace is above your {planLimits.label} plan limit.</strong>{" "}
                  All of your existing records and team members remain safely saved.{" "}
                  {isOverCertCap
                    ? `You currently have ${certCount.toLocaleString()} certificates (limit ${planLimits.maxCerts.toLocaleString()}), so adding new customers is paused until you upgrade or remove unused records. `
                    : ""}
                  {isOverSeatCap
                    ? `You currently have ${seatCount} team seats (limit ${planLimits.maxSeats}, including ${pendingInviteCount} pending ${pendingInviteCount === 1 ? "invite" : "invites"}), so new invitations are paused until you upgrade or free a seat.`
                    : ""}
                </div>
              </div>
            )}

            {/* Compact Subscription & Usage Status Strip */}
            <div className="ecm2-set-billing-strip">
              <div className="ecm2-set-strip-cell">
                <span className="ecm2-set-strip-label">Current Plan</span>
                <div className="ecm2-set-strip-val">
                  <span>
                    {planLimits.label} ({ws.org.billingInterval === "annual" ? planLimits.priceAnnual : planLimits.priceMonthly})
                  </span>
                  <span
                    className={`ecm2-status-pill ${
                      isCancelled
                        ? "expired"
                        : isCancelAtPeriodEnd
                          ? "expiring_soon"
                          : trial.state === "active"
                            ? "valid"
                            : trial.isLocked
                              ? "expired"
                              : "pending_review"
                    }`}
                  >
                    {isCancelled
                      ? "Cancelled"
                      : isCancelAtPeriodEnd
                        ? "Cancels at Period End"
                        : trial.state === "active"
                          ? "Active"
                          : trial.state === "trialing"
                            ? `Trial · ${trial.daysRemaining}d left`
                            : trial.badgeLabel}
                  </span>
                </div>
              </div>

              <div className="ecm2-set-strip-div" aria-hidden="true" />

              <div className="ecm2-set-strip-cell">
                <span className="ecm2-set-strip-label">
                  {trial.state === "trialing"
                    ? "Trial Ends"
                    : isCancelAtPeriodEnd
                      ? "Access Ends"
                      : isCancelled
                        ? "Status"
                        : "Next Billing"}
                </span>
                <div className="ecm2-set-strip-val">
                  {ws.org.currentPeriodEnd && !isCancelled
                    ? formatShortDate(ws.org.currentPeriodEnd)
                    : isCancelled
                      ? "Cancelled"
                      : "—"}
                </div>
                <span className="ecm2-set-strip-sub">
                  {savedPaymentMethodText
                    ? savedPaymentMethodText
                    : ws.org.dodoSubscriptionId
                      ? "Subscription connected"
                      : trial.state === "trialing"
                        ? "No card on file"
                        : "Ready to subscribe"}
                </span>
              </div>

              <div className="ecm2-set-strip-div" aria-hidden="true" />

              <div className="ecm2-set-strip-meters">
                <div className="ecm2-set-meter-row">
                  <div className="ecm2-set-meter-meta">
                    <span>Certificates</span>
                    <strong style={isOverCertCap ? { color: "#b91c1c" } : undefined}>
                      {certCount} / {isUnlimitedCerts ? "Unlimited" : planLimits.maxCerts.toLocaleString()}
                      {isOverCertCap ? " · Over limit" : !isUnlimitedCerts && certCount === planLimits.maxCerts ? " · Full" : ""}
                    </strong>
                  </div>
                  <div className="ecm2-set-progress">
                    <div
                      style={{
                        width: `${certPct}%`,
                        height: "100%",
                        background: certBarColor,
                      }}
                    />
                  </div>
                </div>
                <div className="ecm2-set-meter-row">
                  <div className="ecm2-set-meter-meta">
                    <span>Team Seats</span>
                    <strong style={isOverSeatCap ? { color: "#b91c1c" } : undefined}>
                      {seatCount} / {isUnlimitedSeats ? "Unlimited" : planLimits.maxSeats}
                      {isOverSeatCap ? " · Over limit" : ""}
                    </strong>
                  </div>
                  <div className="ecm2-set-progress">
                    <div
                      style={{
                        width: `${seatPct}%`,
                        height: "100%",
                        background: seatBarColor,
                      }}
                    />
                  </div>
                </div>
              </div>

              {(ws.org.dodoCustomerId || onCheckPaymentStatus) && (
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  {ws.org.dodoCustomerId && (
                    <button
                      type="button"
                      className="ecm2-ws-outline-btn is-sm"
                      disabled={portalBusy}
                      onClick={() => void handleOpenCustomerPortal()}
                    >
                      <CreditCard size={13} />
                      <span>{portalBusy ? "Opening portal…" : "Manage Portal"}</span>
                    </button>
                  )}
                  {onCheckPaymentStatus && (
                    <button
                      type="button"
                      className="ecm2-ws-outline-btn is-sm"
                      disabled={statusCheckBusy}
                      onClick={() => void handleCheckPaymentStatus()}
                    >
                      <RefreshCw size={13} className={statusCheckBusy ? "ecm2-bh-spin" : ""} />
                      <span>{statusCheckBusy ? "Checking…" : "Refresh Status"}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Included in Your Plan Summary */}
            <section className="ecm2-ws-card">
              <div className="ecm2-ws-card-head is-static">
                <div className="ecm2-ws-card-head-left">
                  <span className="ecm2-ws-card-icon">
                    <CheckCircle2 size={17} />
                  </span>
                  <div>
                    <h2>Included in Your {planLimits.label} Plan</h2>
                    <p>Features currently unlocked for {ws.org.companyName || "this workspace"}</p>
                  </div>
                </div>
                {ws.org.dodoCustomerId && (
                  <button
                    type="button"
                    className="ecm2-ws-outline-btn is-sm"
                    disabled={portalBusy}
                    onClick={() => void handleOpenCustomerPortal()}
                  >
                    {portalBusy ? "Opening portal…" : "Manage Billing & Invoices"}
                  </button>
                )}
              </div>
              <div className="ecm2-ws-card-body">
                <div className="ecm2-ws-entitlements-grid">
                  {currentPlanFeatureList.map((feat) => (
                    <div key={feat} className="ecm2-ws-entitlement-item">
                      <Check size={14} color="#16a34a" />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Compare & Switch Plans */}
            <section className="ecm2-ws-card">
              <div className="ecm2-ws-card-head is-static">
                <div className="ecm2-ws-card-head-left">
                  <span className="ecm2-ws-card-icon">
                    <ShieldCheck size={15} />
                  </span>
                  <div>
                    <h2>Subscription Plans</h2>
                    <p>Switch tiers or billing interval anytime</p>
                  </div>
                </div>
                <div className="ecm2-set-interval-pill is-light">
                  <button
                    type="button"
                    className={`ecm2-set-interval-btn ${billingInterval === "monthly" ? "active" : ""}`}
                    onClick={() => setBillingInterval("monthly")}
                  >
                    Monthly
                  </button>
                  <button
                    type="button"
                    className={`ecm2-set-interval-btn ${billingInterval === "annual" ? "active" : ""}`}
                    onClick={() => setBillingInterval("annual")}
                  >
                    Annual (Save 20%)
                  </button>
                </div>
              </div>

              <div className="ecm2-ws-card-body">
                {billingError && (
                  <div
                    style={{
                      marginBottom: "11px",
                      padding: "9px 12px",
                      borderRadius: "6px",
                      background: "#fef2f2",
                      border: "1px solid #dc2626",
                      color: "#991b1b",
                      fontSize: "12.5px",
                      fontWeight: 600,
                    }}
                  >
                    {billingError}
                  </div>
                )}

                <div className="ecm2-set-plans-grid">
                  {PLAN_CARDS.map((card) => {
                    const meta = ECM_PLAN_LIMITS[card.tier];
                    const currentInterval = ws.org.billingInterval === "annual" ? "annual" : "monthly";
                    const isSameTierDifferentInterval =
                      !isCancelled &&
                      trial.state === "active" &&
                      planTier === card.tier &&
                      currentInterval !== billingInterval;
                    const isCurrentActive =
                      !isCancelled &&
                      trial.state === "active" &&
                      planTier === card.tier &&
                      currentInterval === billingInterval;
                    const priceLabel =
                      billingInterval === "annual" ? meta.priceAnnual : meta.priceMonthly;

                    return (
                      <div
                        key={card.tier}
                        className={`ecm2-set-plan-card ${
                          isCurrentActive || card.highlighted ? "highlighted" : ""
                        }`}
                      >
                        <div>
                          <div className="ecm2-set-plan-head">
                            <strong className="ecm2-set-plan-title">{meta.label}</strong>
                            {isCurrentActive ? (
                              <span className="ecm2-ws-soft-green-pill">Current Plan</span>
                            ) : card.highlighted ? (
                              <span className="ecm2-ws-plan-pill">Most Popular</span>
                            ) : null}
                          </div>
                          <div className="ecm2-set-plan-price">{priceLabel}</div>
                          <div className="ecm2-set-plan-tagline">{card.tagline}</div>
                          <ul className="ecm2-set-plan-features">
                            {card.features.map((f) => (
                              <li key={f}>
                                <Check
                                  size={13}
                                  color="#193b25"
                                  style={{ flexShrink: 0, marginTop: "2px" }}
                                />
                                <span>{f}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <button
                          type="button"
                          className={
                            isCurrentActive ? "ecm2-ws-outline-btn is-full" : "ecm2-ws-primary-btn is-full"
                          }
                          disabled={isCurrentActive || checkoutBusy !== null}
                          onClick={() => {
                            const tierRank = { starter: 0, growth: 1, firm: 2 } as const;
                            const isDowngrade = tierRank[card.tier] < tierRank[planTier];
                            const isMidTrialSubscribe =
                              trial.state === "trialing" && !ws.org.dodoSubscriptionId;
                            if (hasActiveSubscriptionForSwitch || isDowngrade || isMidTrialSubscribe) {
                              setPendingPlanSwitch({ tier: card.tier, interval: billingInterval });
                            } else {
                              void handleStartCheckout(card.tier);
                            }
                          }}
                        >
                          {isCurrentActive ? (
                            <>
                              <CheckCircle2 size={13} /> Current Active Plan
                            </>
                          ) : checkoutBusy === card.tier ? (
                            hasActiveSubscriptionForSwitch ? "Updating plan…" : "Opening checkout…"
                          ) : isSameTierDifferentInterval ? (
                            `Switch to ${billingInterval === "annual" ? "Annual" : "Monthly"} →`
                          ) : trial.state === "active" && !isCancelled ? (
                            `Switch to ${meta.label} →`
                          ) : (
                            `Subscribe to ${meta.label} →`
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                <div
                  style={{
                    marginTop: "11px",
                    textAlign: "center",
                    fontSize: "11.5px",
                    color: "#556256",
                  }}
                >
                  Instant activation · Cancel anytime ·{" "}
                  <a
                    href="/refund-policy/"
                    style={{ color: "#17231d", fontWeight: 700, textDecoration: "underline" }}
                  >
                    7-Day Refund &amp; Cancellation Policy
                  </a>
                </div>
              </div>
            </section>

            {/* LIVE AUTHENTICATED BILLING & TRANSACTION HISTORY */}
            <div id="ecm-billing-history-anchor">
              <EcmBillingHistorySection
                key={billingRefreshKey + localBillingRefreshKey}
                orgId={ws.org.id}
                hasDodoCustomer={Boolean(ws.org.dodoCustomerId)}
                onOpenPortal={() => void handleOpenCustomerPortal()}
                portalBusy={portalBusy}
                onToast={onToast}
              />
            </div>

            {/* SEPARATE SECTION: Cancel Subscription */}
            <section className="ecm2-ws-cancel-card">
              <div className="ecm2-ws-cancel-left">
                <span className="ecm2-ws-cancel-icon">
                  <AlertTriangle size={18} />
                </span>
                <div>
                  <h3>Cancel Subscription</h3>
                  {isCancelled ? (
                    <p>
                      Your <strong>{planLimits.label}</strong> subscription is currently cancelled.
                      All of your existing certificates and audit records remain safely saved — you
                      can resubscribe to any plan above whenever you&apos;re ready.
                    </p>
                  ) : isCancelAtPeriodEnd ? (
                    <p>
                      Your <strong>{planLimits.label}</strong> subscription is scheduled to cancel
                      at the end of your current billing cycle
                      {ws.org.currentPeriodEnd
                        ? ` (${formatShortDate(ws.org.currentPeriodEnd)})`
                        : ""}
                      . You won&apos;t be charged again, and you can undo this anytime before that date.
                    </p>
                  ) : (
                    <p>
                      Cancel your <strong>{planLimits.label}</strong> plan at any time with no
                      cancellation fees. Your existing certificates and audit exports remain safe
                      and downloadable.
                    </p>
                  )}
                </div>
              </div>

              <div className="ecm2-ws-cancel-actions">
                {isCancelled ? (
                  <button
                    type="button"
                    className="ecm2-ws-primary-btn is-sm"
                    onClick={() => void handleStartCheckout(planTier)}
                    disabled={checkoutBusy !== null}
                  >
                    Resubscribe to {planLimits.label}
                  </button>
                ) : isCancelAtPeriodEnd ? (
                  <button
                    type="button"
                    className="ecm2-ws-primary-btn is-sm"
                    disabled={cancelBusy}
                    onClick={() => void handleReactivateSubscription()}
                  >
                    {cancelBusy ? "Updating…" : "Keep My Subscription"}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="ecm2-ws-danger-outline-btn"
                    onClick={() => {
                      setCancelMode(ws.org.dodoSubscriptionId ? "end_of_period" : "immediate");
                      setShowCancelModal(true);
                    }}
                  >
                    Cancel Subscription
                  </button>
                )}
              </div>
            </section>
          </div>
        )}

        {/* ============================================================
            TAB 5: TEAM & ROLES
            ============================================================ */}
        {activeTab === "team" && (
          <div className="ecm2-ws-stack">
            <div className="ecm2-ws-header">
              <h1 className="ecm2-page-title ecm2-ws-title">Team &amp; Roles</h1>
              <p className="ecm2-ws-subtitle">
                Invite teammates or your CPA, set who can edit or approve certificates, and manage your{" "}
                {planLimits.label} seats.
              </p>
            </div>

            <div className="ecm2-set-team-top">
              <div className="ecm2-ws-card ecm2-ws-metric-pad">
                <div className="ecm2-set-metric-label">
                  <span>{planLimits.label} Plan Seats</span>
                  <span style={{ color: isOverSeatCap ? "#b91c1c" : "#111a16", fontWeight: 800 }}>
                    {seatCount} / {isUnlimitedSeats ? "Unlimited" : planLimits.maxSeats}
                    {isOverSeatCap ? " · Over limit" : ""}
                  </span>
                </div>
                <div className="ecm2-set-progress">
                  <div
                    style={{
                      width: `${seatPct}%`,
                      height: "100%",
                      background: seatBarColor,
                    }}
                  />
                </div>
                {!isUnlimitedSeats && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginTop: "6px",
                      gap: "6px",
                    }}
                  >
                    <span style={{ fontSize: "11.5px", color: isOverSeatCap ? "#b91c1c" : "#556256" }}>
                      {isOverSeatCap
                        ? `Over limit by ${seatCount - planLimits.maxSeats} ${seatCount - planLimits.maxSeats === 1 ? "seat" : "seats"}${pendingInviteCount > 0 ? ` (includes ${pendingInviteCount} pending)` : ""}.`
                        : availableSeats === 0
                          ? `All seats used${pendingInviteCount > 0 ? ` (includes ${pendingInviteCount} pending)` : ""}.`
                          : `${availableSeats} seat${availableSeats === 1 ? "" : "s"} available${pendingInviteCount > 0 ? ` (${pendingInviteCount} pending)` : ""}.`}
                    </span>
                    <button
                      type="button"
                      className="ecm2-ws-outline-btn is-xs"
                      onClick={() => handleSelectTab("billing")}
                    >
                      Upgrade Plan →
                    </button>
                  </div>
                )}
              </div>

              {realOwner && (
                <div className="ecm2-ws-card ecm2-ws-metric-pad">
                  <div className="ecm2-set-metric-label">
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        color: "#111a16",
                      }}
                    >
                      <Eye size={12} color="#193b25" /> Preview Dashboard as Role
                    </span>
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" }}>
                    {(["owner", "reviewer", "operator", "viewer"] as EcmTeamRole[]).map((r) => {
                      const isActive = activeRoleKey === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          className={`ecm2-act-btn ${isActive ? "primary" : ""}`}
                          style={{ height: "27px", padding: "0 10px", fontSize: "11.5px" }}
                          onClick={() => handlePreviewRole(r)}
                        >
                          {ECM_ROLE_META[r].shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <section className="ecm2-ws-card">
              <div className="ecm2-ws-card-head is-static">
                <div className="ecm2-ws-card-head-left">
                  <span className="ecm2-ws-card-icon">
                    <Users size={17} />
                  </span>
                  <div>
                    <h2>Team Members &amp; Invitations</h2>
                    <p>
                      {seatCount} of {isUnlimitedSeats ? "Unlimited" : planLimits.maxSeats}{" "}
                      seats used
                    </p>
                  </div>
                </div>
              </div>
              <div
                className="ecm2-ws-card-body"
                style={{ display: "flex", flexDirection: "column", gap: "12px" }}
              >
                {canEditSettings && (
                  <form className="ecm2-set-invite-grid" onSubmit={handleInviteMember}>
                    <div>
                      <label className="ecm2-field-label" htmlFor="team-name">
                        Full Name
                      </label>
                      <input
                        id="team-name"
                        className="ecm2-input"
                        placeholder="e.g. Jordan Lee"
                        value={inviteName}
                        onChange={(e) => setInviteName(e.target.value)}
                        disabled={teamBusy}
                      />
                    </div>
                    <div>
                      <label className="ecm2-field-label" htmlFor="team-email">
                        Work Email
                      </label>
                      <input
                        id="team-email"
                        type="email"
                        className="ecm2-input"
                        placeholder="jordan@company.com"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        disabled={teamBusy}
                      />
                    </div>
                    <div>
                      <label className="ecm2-field-label" htmlFor="team-role">
                        Role
                      </label>
                      <select
                        id="team-role"
                        className="ecm2-input"
                        value={inviteRole}
                        onChange={(e) => setInviteRole(e.target.value as EcmTeamRole)}
                        disabled={teamBusy}
                      >
                        <option value="operator">Sales / AR Staff</option>
                        <option value="reviewer">Tax Reviewer</option>
                        <option value="viewer">CPA / Auditor</option>
                        <option value="owner">Owner / Admin</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="ecm2-ws-primary-btn is-sm"
                      style={{ height: "31px" }}
                      disabled={teamBusy}
                    >
                      <Plus size={13} /> {teamBusy ? "Sending…" : "Send Invite"}
                    </button>
                  </form>
                )}

                {lastInviteLink && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      padding: "8px 10px",
                      borderRadius: "6px",
                      background: "#fef3c7",
                      border: "1px solid #d9b56c",
                      fontSize: "12px",
                      color: "#78350f",
                    }}
                  >
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <strong>Invite link for {lastInviteLink.email}:</strong> {lastInviteLink.url}
                    </span>
                    <button
                      type="button"
                      className="ecm2-act-btn"
                      onClick={() => {
                        void navigator.clipboard?.writeText(lastInviteLink.url);
                        onToast("Copied invitation link to clipboard.");
                      }}
                    >
                      Copy Link
                    </button>
                  </div>
                )}

                <div className="ecm2-table-wrap">
                  <table className="ecm2-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Role</th>
                        <th>Status</th>
                        {canEditSettings && <th style={{ width: "138px" }}>Action</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {teamMembers.map((m) => {
                        const isPrimaryOwner =
                          m.email.trim().toLowerCase() ===
                          (ws.org.parentEmail || ws.org.email || "")
                            .trim()
                            .toLowerCase();
                        const isRowBusy = updatingEmail === m.email || resendingEmail === m.email;
                        return (
                          <tr key={m.id}>
                            <td style={{ fontWeight: 700 }}>{m.name}</td>
                            <td>{m.email}</td>
                            <td>
                              {canEditSettings && !isPrimaryOwner ? (
                                <select
                                  className="ecm2-input"
                                  style={{
                                    height: "26px",
                                    padding: "0 6px",
                                    fontSize: "12px",
                                    width: "auto",
                                  }}
                                  value={m.role}
                                  disabled={isRowBusy}
                                  onChange={(e) =>
                                    handleRoleChange(m.email, e.target.value as EcmTeamRole)
                                  }
                                >
                                  <option value="operator">Sales / AR Staff</option>
                                  <option value="reviewer">Tax Reviewer</option>
                                  <option value="viewer">CPA / Auditor</option>
                                  <option value="owner">Owner / Admin</option>
                                </select>
                              ) : (
                                <span className="ecm2-ws-role-pill">
                                  {ECM_ROLE_META[m.role]?.shortLabel || m.role}
                                </span>
                              )}
                            </td>
                            <td>
                              <span
                                className={`ecm2-status-pill ${
                                  m.status === "active" ? "valid" : "pending_review"
                                }`}
                                style={{ textTransform: "capitalize" }}
                              >
                                {m.status === "active" ? "Active" : "Invited"}
                              </span>
                            </td>
                            {canEditSettings && (
                              <td>
                                {!isPrimaryOwner ? (
                                  <div
                                    style={{ display: "flex", alignItems: "center", gap: "4px" }}
                                  >
                                    {m.status === "invited" && (
                                      <button
                                        type="button"
                                        className="ecm2-act-btn"
                                        style={{ padding: "0 7px", fontSize: "11px" }}
                                        disabled={isRowBusy}
                                        onClick={() => handleResendInvite(m.email, m.name)}
                                        title="Resend invitation email"
                                      >
                                        <RefreshCw size={11} />{" "}
                                        {resendingEmail === m.email ? "…" : "Resend"}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="ecm2-act-btn"
                                      style={{
                                        padding: "0 8px",
                                        fontSize: "11px",
                                        color: "#b91c1c",
                                        borderColor: "#df9e9e",
                                        background: "#fef2f2",
                                      }}
                                      disabled={isRowBusy}
                                      onClick={() => setMemberToRemove({ email: m.email, name: m.name })}
                                      title="Delete team member permanently"
                                    >
                                      <Trash2 size={11} />{" "}
                                      {updatingEmail === m.email ? "Deleting…" : "Delete"}
                                    </button>
                                  </div>
                                ) : (
                                  <span style={{ fontSize: "11px", color: "#556256" }}>Primary</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            <section className="ecm2-ws-card">
              <div className="ecm2-ws-card-head is-static">
                <div className="ecm2-ws-card-head-left">
                  <span className="ecm2-ws-card-icon">
                    <ShieldCheck size={17} />
                  </span>
                  <div>
                    <h2>Role Permissions Reference</h2>
                    <p>What each workspace role can access and manage</p>
                  </div>
                </div>
              </div>
              <div className="ecm2-ws-card-body">
                <div className="ecm2-set-role-grid">
                  <div className="ecm2-set-role-item">
                    <div className="ecm2-set-role-title">Owner / Admin</div>
                    <div className="ecm2-set-role-desc">
                      Full access to everything, including Billing, Branding, Team management, and
                      deleting customers.
                    </div>
                  </div>
                  <div className="ecm2-set-role-item">
                    <div className="ecm2-set-role-title">Tax Reviewer</div>
                    <div className="ecm2-set-role-desc">
                      Add/edit customers, send emails, approve or request fixes on certificates, and
                      export audit packets (no deletes or Settings).
                    </div>
                  </div>
                  <div className="ecm2-set-role-item">
                    <div className="ecm2-set-role-title">Sales / AR Staff (Operator)</div>
                    <div className="ecm2-set-role-desc">
                      Add/edit customers and send reminder emails (no certificate approvals,
                      deletes, audit exports, or Settings).
                    </div>
                  </div>
                  <div className="ecm2-set-role-item">
                    <div className="ecm2-set-role-title">CPA / Auditor (Viewer)</div>
                    <div className="ecm2-set-role-desc">
                      Read-only access to customer records, certificates, and audit trail plus audit
                      packet exports.
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>

      {showDeleteDomainModal && (
        <div
          className="ecm2-rem-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-domain-title"
          onClick={() => !domainBusy && setShowDeleteDomainModal(false)}
        >
          <div className="ecm2-ws-cancel-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ecm2-ws-cancel-modal-head">
              <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={17} color="#b91c1c" />
                <h3 id="remove-domain-title">Remove custom email domain?</h3>
              </div>
              <button
                type="button"
                className="ecm2-ws-modal-close"
                aria-label="Close"
                disabled={domainBusy}
                onClick={() => setShowDeleteDomainModal(false)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="ecm2-ws-cancel-modal-body">
              <p>
                Outgoing emails will return to the default sender instead of {domainState.fromEmail}.
                You can set up this domain again later.
              </p>
            </div>
            <div className="ecm2-ws-cancel-modal-foot">
              <button
                type="button"
                className="ecm2-ws-outline-btn"
                disabled={domainBusy}
                onClick={() => setShowDeleteDomainModal(false)}
              >
                Keep domain
              </button>
              <button
                type="button"
                className="ecm2-ws-danger-btn"
                disabled={domainBusy}
                onClick={() => void handleDeleteCustomDomain()}
              >
                {domainBusy ? "Removing…" : "Remove domain"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove Team Member Confirmation Modal */}
      {memberToRemove && (
        <div
          className="ecm2-rem-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="remove-member-title"
          onClick={() => !updatingEmail && setMemberToRemove(null)}
        >
          <div className="ecm2-ws-cancel-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ecm2-ws-cancel-modal-head">
              <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={17} color="#b91c1c" />
                <h3 id="remove-member-title">Remove team member?</h3>
              </div>
              <button
                type="button"
                className="ecm2-ws-modal-close"
                aria-label="Close"
                disabled={Boolean(updatingEmail)}
                onClick={() => setMemberToRemove(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div className="ecm2-ws-cancel-modal-body">
              <p>
                Remove <strong>{memberToRemove.name}</strong> ({memberToRemove.email}) from your
                workspace? They will immediately lose access.
              </p>
            </div>
            <div className="ecm2-ws-cancel-modal-foot">
              <button
                type="button"
                className="ecm2-ws-outline-btn"
                disabled={Boolean(updatingEmail)}
                onClick={() => setMemberToRemove(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ecm2-ws-danger-btn"
                disabled={Boolean(updatingEmail)}
                onClick={() => void handleRemoveMember(memberToRemove.email, memberToRemove.name)}
              >
                {updatingEmail ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Plan Switch / Downgrade / Mid-Trial Confirmation Modal */}
      {pendingPlanSwitch && (() => {
        const targetMeta = ECM_PLAN_LIMITS[pendingPlanSwitch.tier];
        const tierRank = { starter: 0, growth: 1, firm: 2 } as const;
        const isDowngrade = tierRank[pendingPlanSwitch.tier] < tierRank[planTier];
        const isMidTrialSubscribe =
          trial.state === "trialing" && !ws.org.dodoSubscriptionId;
        const overCertCap = certCount > targetMeta.maxCerts;
        const overSeatCap = seatCount > targetMeta.maxSeats;
        const losesBranding = planLimits.customBranding && !targetMeta.customBranding;
        const losesMultiEntity = planLimits.multiEntity && !targetMeta.multiEntity;
        const targetPrice =
          pendingPlanSwitch.interval === "annual"
            ? targetMeta.priceAnnual
            : targetMeta.priceMonthly;
        return (
          <div
            className="ecm2-rem-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="plan-switch-confirm-title"
            onClick={() => checkoutBusy === null && setPendingPlanSwitch(null)}
          >
            <div className="ecm2-ws-cancel-modal" onClick={(e) => e.stopPropagation()}>
              <div className="ecm2-ws-cancel-modal-head">
                <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  {isDowngrade ? (
                    <AlertTriangle size={17} color="#b45309" />
                  ) : (
                    <ShieldCheck size={17} color="#193b25" />
                  )}
                  <h3 id="plan-switch-confirm-title">
                    {isDowngrade
                      ? `Switch to ${targetMeta.label}?`
                      : isMidTrialSubscribe
                        ? `Subscribe to ${targetMeta.label} now?`
                        : `Confirm switch to ${targetMeta.label}`}
                  </h3>
                </div>
                <button
                  type="button"
                  className="ecm2-ws-modal-close"
                  aria-label="Close"
                  disabled={checkoutBusy !== null}
                  onClick={() => setPendingPlanSwitch(null)}
                >
                  <X size={16} />
                </button>
              </div>
              <div className="ecm2-ws-cancel-modal-body">
                <p className="ecm2-ws-cancel-intro">
                  {hasActiveSubscriptionForSwitch
                    ? `Your subscription will switch to ${targetMeta.label} (${targetPrice}) right away with immediate proration applied to your saved payment method.`
                    : isMidTrialSubscribe
                      ? `Subscribing to ${targetMeta.label} (${targetPrice}) today starts paid billing immediately and replaces the remaining ${trial.daysRemaining} ${trial.daysRemaining === 1 ? "day" : "days"} of your free trial.`
                      : `You're switching to ${targetMeta.label} (${targetPrice}).`}
                </p>
                {isDowngrade && (overCertCap || overSeatCap || losesBranding || losesMultiEntity) && (
                  <div
                    style={{
                      padding: "10px 12px",
                      borderRadius: "6px",
                      background: "#fffbeb",
                      border: "1px solid #f59e0b",
                      color: "#78350f",
                      fontSize: "12.5px",
                      lineHeight: 1.5,
                    }}
                  >
                    <strong>What happens to your existing data:</strong> None of your certificates,
                    customers, or audit records will be deleted.
                    <ul style={{ margin: "6px 0 0 18px", padding: 0 }}>
                      {overCertCap && (
                        <li>
                          You currently have <strong>{certCount}</strong> certificates, which is
                          above {targetMeta.label}&apos;s limit of{" "}
                          <strong>{targetMeta.maxCerts.toLocaleString()}</strong>. Existing records
                          stay readable and downloadable, but adding new customers will pause until
                          you&apos;re under the limit.
                        </li>
                      )}
                      {overSeatCap && (
                        <li>
                          You currently have <strong>{seatCount}</strong> team seats, which is above{" "}
                          {targetMeta.label}&apos;s limit of <strong>{targetMeta.maxSeats}</strong>.
                          Inviting new members will pause until you&apos;re within the seat limit.
                        </li>
                      )}
                      {losesBranding && (
                        <li>Custom buyer portal logo and brand colors will revert to default.</li>
                      )}
                      {losesMultiEntity && (
                        <li>
                          Custom sending domain and multi-entity client switching require CPA / Firm.
                        </li>
                      )}
                    </ul>
                  </div>
                )}
              </div>
              <div className="ecm2-ws-cancel-modal-foot">
                <button
                  type="button"
                  className="ecm2-ws-outline-btn"
                  disabled={checkoutBusy !== null}
                  onClick={() => setPendingPlanSwitch(null)}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ecm2-ws-primary-btn"
                  disabled={checkoutBusy !== null}
                  onClick={() => {
                    const target = pendingPlanSwitch.tier;
                    setPendingPlanSwitch(null);
                    void handleStartCheckout(target);
                  }}
                >
                  {hasActiveSubscriptionForSwitch
                    ? `Confirm Switch to ${targetMeta.label}`
                    : `Continue to Checkout →`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Cancel Subscription Confirmation Modal */}
      {showCancelModal && (
        <div
          className="ecm2-rem-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel subscription"
          onClick={() => !cancelBusy && setShowCancelModal(false)}
        >
          <div className="ecm2-ws-cancel-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ecm2-ws-cancel-modal-head">
              <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={17} color="#b91c1c" />
                <h3>Cancel {planLimits.label} Subscription</h3>
              </div>
              <button
                type="button"
                className="ecm2-ws-modal-close"
                aria-label="Close"
                disabled={cancelBusy}
                onClick={() => setShowCancelModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="ecm2-ws-cancel-modal-body">
              <p className="ecm2-ws-cancel-intro">
                Before you go, your existing certificates, customer records, and audit trail will
                stay safely stored so you can still access them if you return.
              </p>

              <div>
                <label className="ecm2-field-label" htmlFor="cancel-reason-select">
                  Why are you cancelling? (Optional)
                </label>
                <select
                  id="cancel-reason-select"
                  className="ecm2-input"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  disabled={cancelBusy}
                >
                  {CANCEL_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              {ws.org.dodoSubscriptionId && (
                <div className="ecm2-ws-cancel-timing">
                  <label className="ecm2-field-label">When should cancellation take effect?</label>
                  <label
                    className={`ecm2-ws-cancel-opt ${cancelMode === "end_of_period" ? "is-selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="cancelMode"
                      checked={cancelMode === "end_of_period"}
                      onChange={() => setCancelMode("end_of_period")}
                      disabled={cancelBusy}
                    />
                    <div>
                      <strong>At the end of my current billing period (Recommended)</strong>
                      <span>
                        Keep full {planLimits.label} access until{" "}
                        {ws.org.currentPeriodEnd
                          ? formatShortDate(ws.org.currentPeriodEnd)
                          : "the end of your paid cycle"}
                        , then stop renewing.
                      </span>
                    </div>
                  </label>
                  <label
                    className={`ecm2-ws-cancel-opt ${cancelMode === "immediate" ? "is-selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="cancelMode"
                      checked={cancelMode === "immediate"}
                      onChange={() => setCancelMode("immediate")}
                      disabled={cancelBusy}
                    />
                    <div>
                      <strong>Cancel immediately</strong>
                      <span>Stop subscription right away and lock new certificate requests.</span>
                    </div>
                  </label>
                </div>
              )}
            </div>

            <div className="ecm2-ws-cancel-modal-foot">
              <button
                type="button"
                className="ecm2-ws-outline-btn"
                disabled={cancelBusy}
                onClick={() => setShowCancelModal(false)}
              >
                Keep My Plan
              </button>
              <button
                type="button"
                className="ecm2-ws-danger-btn"
                disabled={cancelBusy}
                onClick={() => void handleConfirmCancelSubscription()}
              >
                {cancelBusy ? "Cancelling…" : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Workspace Confirmation Modal */}
      {showDeleteWorkspaceModal && (
        <div
          className="ecm2-rem-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-workspace-modal-title"
          onClick={() => !deleteWorkspaceBusy && setShowDeleteWorkspaceModal(false)}
        >
          <div className="ecm2-ws-cancel-modal" onClick={(e) => e.stopPropagation()}>
            <div className="ecm2-ws-cancel-modal-head">
              <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <AlertTriangle size={17} color="#b91c1c" />
                <h3 id="delete-workspace-modal-title">Permanently Delete Workspace</h3>
              </div>
              <button
                type="button"
                className="ecm2-ws-modal-close"
                aria-label="Close"
                disabled={deleteWorkspaceBusy}
                onClick={() => setShowDeleteWorkspaceModal(false)}
              >
                <X size={16} />
              </button>
            </div>

            <div className="ecm2-ws-cancel-modal-body">
              <p className="ecm2-ws-cancel-intro">
                This permanently erases <strong>{expectedDeleteName}</strong>, including{" "}
                <strong>{ws.customers.length}</strong>{" "}
                {ws.customers.length === 1 ? "customer" : "customers"},{" "}
                <strong>{uploadedCertCount}</strong> uploaded{" "}
                {uploadedCertCount === 1 ? "certificate file" : "certificate files"}, team access,
                and the workspace audit log. This cannot be undone.
              </p>

              {hasActiveAutoRenewingSub ? (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "6px",
                    background: "#fffbeb",
                    border: "1px solid #f59e0b",
                    color: "#78350f",
                    fontSize: "12.5px",
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Active subscription detected.</strong> Cancel your auto-renewing{" "}
                  {planLimits.label} subscription in Plan &amp; Billing first so you are not billed
                  again after deleting your workspace.
                </div>
              ) : childEntityCount > 0 ? (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "6px",
                    background: "#fffbeb",
                    border: "1px solid #f59e0b",
                    color: "#78350f",
                    fontSize: "12.5px",
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Remove client entities first.</strong> You still have{" "}
                  {childEntityCount} client {childEntityCount === 1 ? "entity" : "entities"} under
                  this firm workspace. Export and remove each client entity above before deleting
                  the primary workspace.
                </div>
              ) : (
                <>
                  {onExportAuditZip && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        flexWrap: "wrap",
                        padding: "9px 11px",
                        borderRadius: "6px",
                        background: "#f4f6f0",
                        border: "1px solid #d8dbd0",
                        fontSize: "12px",
                        color: "#1f2d25",
                      }}
                    >
                      <span>Need a copy for state tax audits? Export your ZIP before deleting.</span>
                      <button
                        type="button"
                        className="ecm2-ws-outline-btn is-xs"
                        disabled={exportZipBusy || deleteWorkspaceBusy}
                        onClick={() => void handleExportAuditZipFromSettings()}
                      >
                        <Download size={12} />{" "}
                        {exportZipBusy ? "Preparing ZIP…" : "Download Audit ZIP"}
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="ecm2-field-label" htmlFor="delete-workspace-confirm-input">
                      Type <strong>{expectedDeleteName}</strong> to confirm
                    </label>
                    <input
                      id="delete-workspace-confirm-input"
                      className="ecm2-input"
                      placeholder={expectedDeleteName}
                      value={deleteConfirmInput}
                      onChange={(e) => setDeleteConfirmInput(e.target.value)}
                      disabled={deleteWorkspaceBusy}
                      autoComplete="off"
                    />
                  </div>

                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "8px",
                      fontSize: "12px",
                      color: "#2d3a31",
                      cursor: "pointer",
                      lineHeight: 1.45,
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={deleteAuthUserChecked}
                      onChange={(e) => setDeleteAuthUserChecked(e.target.checked)}
                      disabled={deleteWorkspaceBusy}
                      style={{ marginTop: "2px" }}
                    />
                    <span>
                      Also delete my sign-in account if it is not linked to any other workspace or
                      team seat.
                    </span>
                  </label>
                </>
              )}

              {deleteWorkspaceError && (
                <div
                  role="alert"
                  style={{
                    padding: "9px 11px",
                    borderRadius: "6px",
                    background: "#fef2f2",
                    border: "1px solid #dc2626",
                    color: "#991b1b",
                    fontSize: "12.5px",
                    fontWeight: 600,
                  }}
                >
                  {deleteWorkspaceError}
                </div>
              )}
            </div>

            <div className="ecm2-ws-cancel-modal-foot">
              <button
                type="button"
                className="ecm2-ws-outline-btn"
                disabled={deleteWorkspaceBusy}
                onClick={() => setShowDeleteWorkspaceModal(false)}
              >
                Cancel
              </button>
              {hasActiveAutoRenewingSub ? (
                <button
                  type="button"
                  className="ecm2-ws-primary-btn"
                  onClick={() => {
                    setShowDeleteWorkspaceModal(false);
                    handleSelectTab("billing");
                  }}
                >
                  Go to Plan &amp; Billing →
                </button>
              ) : (
                <button
                  type="button"
                  className="ecm2-ws-danger-btn"
                  disabled={
                    deleteWorkspaceBusy ||
                    !confirmDeleteNameMatches ||
                    childEntityCount > 0
                  }
                  onClick={() => void handleConfirmDeleteWorkspace()}
                >
                  {deleteWorkspaceBusy ? "Deleting…" : "Permanently Delete Workspace"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {waitlistTier && (
        <EcmWaitlistModal
          planTier={waitlistTier}
          billingInterval={billingInterval}
          defaultEmail={ws.org.email || ""}
          defaultName={ws.org.fullName || ""}
          companyName={ws.org.companyName || ""}
          onClose={() => setWaitlistTier(null)}
          onSuccess={(savedEmail) =>
            onToast(`Added ${savedEmail} to the ${ECM_PLAN_LIMITS[waitlistTier].label} waitlist.`)
          }
        />
      )}
    </div>
  );
}

export function EcmCardTrialGate({
  ws,
  onRefreshStatus,
}: {
  ws: EcmWorkspaceState;
  onRefreshStatus: () => void;
}) {
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual">(
    ws.org.billingInterval === "annual" ? "annual" : "monthly"
  );
  const [busyTier, setBusyTier] = useState<EcmUserAccount["planTier"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checkingReturn, setCheckingReturn] = useState<boolean>(false);

  useEffect(() => {
    preloadDodoOverlaySdk();
  }, []);

  useEffect(() => {
    if (!checkingReturn) return;
    const t = setTimeout(() => setCheckingReturn(false), 7500);
    return () => clearTimeout(t);
  }, [checkingReturn]);

  const startSubscriptionCheckout = async (tier: EcmUserAccount["planTier"]) => {
    setError(null);
    setBusyTier(tier);
    try {
      const res = await fetch("/api/ecm/dodo-checkout/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "checkout",
          plan_tier: tier,
          billing_interval: billingInterval,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        checkout_url?: string;
        session_id?: string;
        error?: string;
      };
      if (res.ok && data.checkout_url) {
        if (data.session_id && typeof window !== "undefined") {
          try {
            window.sessionStorage.setItem("ecm_pending_checkout_session_id", data.session_id);
          } catch {}
        }
        window.location.href = data.checkout_url;
        return;
      }
      setError(data.error || "Unable to open checkout right now. Please try again.");
    } catch {
      setError("Unable to reach checkout right now. Please try again.");
    } finally {
      setBusyTier(null);
    }
  };

  return (
    <div className="ecm2-set-wrap" style={{ maxWidth: "960px", margin: "8px auto" }}>
      <section className="ecm2-card">
        <div className="ecm2-card-head">
          <h1 className="ecm2-card-title" style={{ fontSize: "15px" }}>
            <ShieldCheck
              size={15}
              style={{ display: "inline", marginRight: "6px", verticalAlign: "-2px" }}
            />
            Activate Your Subscription
          </h1>
          <div className="ecm2-set-interval-pill">
            <button
              type="button"
              className={`ecm2-set-interval-btn ${billingInterval === "monthly" ? "active" : ""}`}
              onClick={() => setBillingInterval("monthly")}
            >
              Monthly
            </button>
            <button
              type="button"
              className={`ecm2-set-interval-btn ${billingInterval === "annual" ? "active" : ""}`}
              onClick={() => setBillingInterval("annual")}
            >
              Annual (-20%)
            </button>
          </div>
        </div>

        <div className="ecm2-card-body" style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {checkingReturn ? (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: "5px",
                border: "1px solid #c8d1bd",
                background: "#edf3ed",
                color: "#193b25",
                fontSize: "13px",
                fontWeight: 600,
              }}
            >
              Confirming your payment and activating your workspace…
            </div>
          ) : (
            <div className="ecm2-set-portal-row">
              <span style={{ fontSize: "12.8px", color: "#111a16", flex: 1 }}>
                Your workspace for <strong>{ws.org.companyName}</strong> is ready. Choose a plan
                below to activate instant access — cancel anytime.
              </span>
              <button
                type="button"
                className="ecm2-act-btn"
                style={{ height: "31px", padding: "0 12px" }}
                onClick={() => {
                  setCheckingReturn(true);
                  onRefreshStatus();
                }}
              >
                Already paid? Refresh Status
              </button>
            </div>
          )}

          {error && (
            <div
              style={{
                padding: "8px 11px",
                borderRadius: "4px",
                background: "#fef2f2",
                border: "1px solid #dc2626",
                color: "#991b1b",
                fontSize: "12.5px",
                fontWeight: 600,
              }}
            >
              {error}
            </div>
          )}

          <div className="ecm2-set-plans-grid">
            {PLAN_CARDS.map((card) => {
              const meta = ECM_PLAN_LIMITS[card.tier];
              const isSelectedDefault = ws.org.planTier === card.tier;
              const priceLabel =
                billingInterval === "annual" ? meta.priceAnnual : meta.priceMonthly;

              return (
                <div
                  key={card.tier}
                  className={`ecm2-set-plan-card ${
                    isSelectedDefault || card.highlighted ? "highlighted" : ""
                  }`}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "6px",
                      }}
                    >
                      <strong
                        style={{
                          fontSize: "15.5px",
                          color: "#111a16",
                          fontFamily: "Georgia, serif",
                        }}
                      >
                        {meta.label}
                      </strong>
                      {isSelectedDefault && (
                        <span className="ecm2-status-pill pending_review" style={{ fontSize: "10px" }}>
                          Selected
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: "21px",
                        fontWeight: 800,
                        color: "#17231d",
                        margin: "6px 0 2px",
                      }}
                    >
                      {priceLabel}
                    </div>
                    <div style={{ fontSize: "12px", color: "#556256", marginBottom: "10px" }}>
                      {card.tagline}
                    </div>
                    <ul
                      style={{
                        listStyle: "none",
                        margin: 0,
                        padding: 0,
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                        fontSize: "12px",
                        color: "#2d3a31",
                      }}
                    >
                      {card.features.map((f) => (
                        <li
                          key={f}
                          style={{ display: "flex", alignItems: "flex-start", gap: "6px" }}
                        >
                          <Check
                            size={13}
                            color="#15803d"
                            style={{ flexShrink: 0, marginTop: "2px" }}
                          />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    className="ecm2-act-btn primary"
                    style={{ width: "100%", justifyContent: "center", height: "34px", fontSize: "12px" }}
                    disabled={busyTier !== null}
                    onClick={() => void startSubscriptionCheckout(card.tier)}
                  >
                    {busyTier === card.tier ? "Opening checkout…" : `Subscribe to ${meta.label} →`}
                  </button>
                </div>
              );
            })}
          </div>

          <div style={{ textAlign: "center", fontSize: "11.5px", color: "#556256" }}>
            Secure checkout powered by Dodo Payments · Instant activation · Cancel anytime.
          </div>
        </div>
      </section>
    </div>
  );
}
