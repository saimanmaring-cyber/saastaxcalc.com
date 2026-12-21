"use client";

import { computeTrialStatus } from "@/lib/ecm/ecmTrial";

import React, { useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Building2,
  ChevronDown,
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Mail,
  MapPin,
  Save,
  Search,
  ShieldCheck,
  Users,
  Clock,
  CheckCircle2,
  ExternalLink,
  X,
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
import {
  ALL_US_STATES_51,
  ECM_PLAN_LIMITS,
  ECM_ROLE_META,
  EcmWorkspaceState,
  NOMAD_NO_TAX_STATES,
  evaluateCustomerNexus,
  getCustomerAllStates,
} from "@/lib/ecm/ecmTypes";
import { saveOrgProfile, writeOrgWorkspace } from "@/lib/ecm/ecmSession";
import { syncWorkspaceToCloud } from "@/lib/ecm/ecmWorkflow";
import { computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";
import {
  computeCustomerStateCoverage,
  getStateComplianceRule,
  type CustomerStateCoverageRow,
} from "@/lib/ecm/ecmStateRules";
import { EcmUsStatesMap, type EcmStateHoverInfo } from "@/components/ecm/EcmUsStatesMap";

interface EcmSettingsViewProps {
  ws: EcmWorkspaceState;
  onUpdateWorkspace: (nextWs: EcmWorkspaceState) => void;
  onOpenNexusModal: () => void;
  onToast: (msg: string) => void;
  canEditSettings: boolean;
}

export function EcmSettingsView({
  ws,
  onUpdateWorkspace,
  onOpenNexusModal,
  onToast,
  canEditSettings,
}: EcmSettingsViewProps) {
  const [companyName, setCompanyName] = useState(ws.org.companyName || "");
  const [fullName, setFullName] = useState(ws.org.fullName || "");
  const [replyToEmail, setReplyToEmail] = useState(ws.org.replyToEmail || ws.org.email || "");

  const [portalHeadline, setPortalHeadline] = useState(ws.branding?.portalHeadline || "");
  const [portalNote, setPortalNote] = useState(ws.branding?.portalNote || "");
  const [emailFooterSignature, setEmailFooterSignature] = useState(
    ws.branding?.emailFooterSignature || ""
  );
  const [senderDisplayFormat, setSenderDisplayFormat] = useState<"via_platform" | "direct">(
    ws.branding?.senderDisplayFormat || "via_platform"
  );

  useEffect(() => {
    setCompanyName(ws.org.companyName || "");
    setFullName(ws.org.fullName || "");
    setReplyToEmail(ws.org.replyToEmail || ws.org.email || "");
    setPortalHeadline(ws.branding?.portalHeadline || "");
    setPortalNote(ws.branding?.portalNote || "");
    setEmailFooterSignature(ws.branding?.emailFooterSignature || "");
    setSenderDisplayFormat(ws.branding?.senderDisplayFormat || "via_platform");
  }, [ws.org.id, ws.org.companyName, ws.org.fullName, ws.org.replyToEmail, ws.org.email, ws.branding]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const planTier = ws.org.planTier || "starter";
  const planLimits = ECM_PLAN_LIMITS[planTier] || ECM_PLAN_LIMITS.starter;
  const trial = computeTrialStatus(ws.org, nowMs);
  const certCount = ws.customers.length;
  const certPct = Math.min(100, Math.round((certCount / Math.max(1, planLimits.maxCerts)) * 100));
  const seatCount = ws.teamMembers?.length || 1;
  const nexusCount = ws.nexusStates?.length || 0;

  const handleSaveOrg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) return;
    const trimmedCompany = companyName.trim();
    const trimmedName = fullName.trim();
    const trimmedReply = replyToEmail.trim();
    if (!trimmedCompany) {
      onToast("Company name cannot be empty.");
      return;
    }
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
    saveOrgProfile(updatedOrg);
    writeOrgWorkspace(nextWs);
    onUpdateWorkspace(nextWs);
    void syncWorkspaceToCloud(nextWs);
    onToast("Organization profile saved.");
  };

  const handleSaveBranding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) return;
    const nextWs: EcmWorkspaceState = {
      ...ws,
      branding: {
        ...ws.branding,
        portalHeadline: portalHeadline.trim() || undefined,
        portalNote: portalNote.trim() || undefined,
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
    if (typeof window !== "undefined") {
      window.localStorage.setItem("st_ecm_sender_format_pref", senderDisplayFormat);
    }
    writeOrgWorkspace(nextWs);
    onUpdateWorkspace(nextWs);
    void syncWorkspaceToCloud(nextWs);
    onToast("Portal & email branding saved.");
  };

  return (
    <>
      <div className="ecm2-page-head">
        <div className="ecm2-page-title-group">
          <h1 className="ecm2-page-title">Settings</h1>
          <span className="ecm2-page-subtitle">
            Manage organization details, buyer portal branding, nexus rules, team roles, and billing.
          </span>
        </div>
        <Link
          href="/profile/#billing"
          className="ecm2-btn-outline"
          style={{ textDecoration: "none" }}
        >
          <CreditCard size={13} /> Manage Billing &amp; Entities
        </Link>
      </div>

      <div className="ecm2-mid-grid">
        {/* Organization Profile */}
        <section className="ecm2-card">
          <div className="ecm2-card-head">
            <h2 className="ecm2-card-title">
              <Building2 size={13} style={{ display: "inline", marginRight: "6px", verticalAlign: "-2px" }} />
              Organization Profile
            </h2>
          </div>
          <form className="ecm2-card-body" onSubmit={handleSaveOrg} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e3a5f" }}>
                Company / Legal Entity Name
              </label>
              <input
                type="text"
                className="ecm2-input"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                disabled={!canEditSettings}
                placeholder="e.g., Acme Wholesale Supply LLC"
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e3a5f" }}>
                  Account Owner Name
                </label>
                <input
                  type="text"
                  className="ecm2-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={!canEditSettings}
                />
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e3a5f" }}>
                  Reply-To Compliance Email
                </label>
                <input
                  type="email"
                  className="ecm2-input"
                  value={replyToEmail}
                  onChange={(e) => setReplyToEmail(e.target.value)}
                  disabled={!canEditSettings}
                />
              </div>
            </div>

            <div style={{ fontSize: "11px", color: "#475569" }}>
              Login Account: <strong>{ws.org.email}</strong>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: "4px" }}>
              <button
                type="submit"
                className="ecm2-act-review"
                style={{ height: "30px", padding: "0 14px" }}
                disabled={!canEditSettings}
              >
                <Save size={12} /> Save Organization
              </button>
            </div>
          </form>
        </section>

        {/* Portal & Email Branding */}
        <section className="ecm2-card">
          <div className="ecm2-card-head">
            <h2 className="ecm2-card-title">
              <Mail size={13} style={{ display: "inline", marginRight: "6px", verticalAlign: "-2px" }} />
              Buyer Portal &amp; Email Branding
            </h2>
          </div>
          <form className="ecm2-card-body" onSubmit={handleSaveBranding} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e3a5f" }}>
                  Buyer Portal Headline
                </label>
                <input
                  type="text"
                  className="ecm2-input"
                  value={portalHeadline}
                  onChange={(e) => setPortalHeadline(e.target.value)}
                  disabled={!canEditSettings}
                  placeholder="Submit Your Tax Exemption Certificate"
                />
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e3a5f" }}>
                  Email Sender Display Format
                </label>
                <select
                  className="ecm2-input"
                  value={senderDisplayFormat}
                  onChange={(e) => setSenderDisplayFormat(e.target.value as "via_platform" | "direct")}
                  disabled={!canEditSettings}
                >
                  <option value="via_platform">Company via SaaSTaxCalc (Recommended)</option>
                  <option value="direct">Company Name Direct</option>
                </select>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e3a5f" }}>
                Buyer Portal Instructions Note
              </label>
              <input
                type="text"
                className="ecm2-input"
                value={portalNote}
                onChange={(e) => setPortalNote(e.target.value)}
                disabled={!canEditSettings}
                placeholder="Please upload your signed resale or exemption form so we can keep your account tax-exempt."
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#1e3a5f" }}>
                Email Footer Signature
              </label>
              <input
                type="text"
                className="ecm2-input"
                value={emailFooterSignature}
                onChange={(e) => setEmailFooterSignature(e.target.value)}
                disabled={!canEditSettings}
                placeholder={`Tax Compliance Team — ${ws.org.companyName}`}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", paddingTop: "4px" }}>
              <button
                type="submit"
                className="ecm2-act-review"
                style={{ height: "30px", padding: "0 14px" }}
                disabled={!canEditSettings}
              >
                <Save size={12} /> Save Branding
              </button>
            </div>
          </form>
        </section>
      </div>

      <div className="ecm2-mid-grid">
        {/* Nexus & Automated Renewals */}
        <section className="ecm2-card">
          <div className="ecm2-card-head">
            <h2 className="ecm2-card-title">
              <ShieldCheck size={13} style={{ display: "inline", marginRight: "6px", verticalAlign: "-2px" }} />
              Nexus Footprint &amp; Automated Renewals
            </h2>
          </div>
          <div className="ecm2-card-body" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
              <div>
                <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#091d42" }}>
                  Active Nexus States: {nexusCount > 0 ? `${nexusCount} selected` : "All 45+ sales-tax states"}
                </div>
                <div style={{ fontSize: "11.5px", color: "#475569" }}>
                  Out-of-nexus states and NOMAD no-sales-tax states (DE, MT, NH, OR) are skipped automatically.
                </div>
              </div>
              <button
                type="button"
                className="ecm2-btn-outline"
                onClick={onOpenNexusModal}
                style={{ flexShrink: 0 }}
              >
                <MapPin size={12} /> Configure Nexus
              </button>
            </div>

            <div
              style={{
                background: "#f1f6fc",
                border: "1px solid #d8dbd0",
                borderRadius: "4px",
                padding: "9px 11px",
                fontSize: "11.5px",
                color: "#1e3a5f",
                display: "flex",
                flexDirection: "column",
                gap: "4px",
              }}
            >
              <div style={{ fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}>
                <Clock size={12} color="#2c5e3f" /> Automatic Daily Renewals Active (9:00 AM ET)
              </div>
              <div>
                Automated reminders trigger at <strong>{(ws.reminderDays || [60, 30, 7]).join(", ")} days</strong> before expiration with a <strong>7-day anti-spam cooldown</strong> per customer.
              </div>
            </div>
          </div>
        </section>

        {/* Subscription & Usage */}
        <section className="ecm2-card">
          <div className="ecm2-card-head">
            <h2 className="ecm2-card-title">
              <CreditCard size={13} style={{ display: "inline", marginRight: "6px", verticalAlign: "-2px" }} />
              Subscription &amp; Plan Usage
            </h2>
          </div>
          <div className="ecm2-card-body" style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ fontSize: "13px", fontWeight: 800, color: "#091d42" }}>
                  {planLimits.label} Plan — {planLimits.priceMonthly}
                </div>
                <div style={{ fontSize: "11.5px", color: "#475569" }}>
                  {planLimits.maxCerts >= 9999 ? "Unlimited certificates" : `Up to ${planLimits.maxCerts.toLocaleString()} certificates`} · {planLimits.maxSeats >= 999 ? "Unlimited" : planLimits.maxSeats} seats · {planLimits.maxEntities >= 999 ? "Unlimited" : planLimits.maxEntities} legal {planLimits.maxEntities === 1 ? "entity" : "entities"}
                </div>
              </div>
              <span
                className={`ecm2-status-pill ${
                  trial.state === "active"
                    ? "valid"
                    : trial.isLocked
                      ? "expired"
                      : trial.isUrgent
                        ? "expiring"
                        : "pending"
                }`}
              >
                {trial.state === "active"
                  ? "Active"
                  : trial.state === "trialing"
                    ? `Free Trial · ${trial.daysRemaining}d left`
                    : trial.badgeLabel}
              </span>
            </div>

            {trial.state !== "active" && (
              <div
                style={{
                  padding: "8px 10px",
                  borderRadius: "4px",
                  border: trial.isLocked
                    ? "1px solid #dc2626"
                    : trial.isUrgent
                      ? "1px solid #d97706"
                      : "1px solid #9ab3d6",
                  background: trial.isLocked
                    ? "#fef2f2"
                    : trial.isUrgent
                      ? "#fef9ec"
                      : "#eff5fd",
                  fontSize: "11.5px",
                  color: trial.isLocked
                    ? "#991b1b"
                    : trial.isUrgent
                      ? "#7c4a03"
                      : "#17231d",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, marginBottom: "4px" }}>
                  <span>
                    {trial.isLocked
                      ? "14-Day Free Trial Ended"
                      : `14-Day Free Trial (${trial.daysRemaining} ${trial.daysRemaining === 1 ? "day" : "days"} remaining)`}
                  </span>
                  {trial.formattedEndDate && (
                    <span>{trial.isLocked ? `Ended ${trial.formattedEndDate}` : `Ends ${trial.formattedEndDate}`}</span>
                  )}
                </div>
                <div style={{ height: "6px", background: "rgba(15, 43, 99, 0.12)", borderRadius: "3px", overflow: "hidden" }}>
                  <div
                    style={{
                      width: `${trial.progressPct}%`,
                      height: "100%",
                      background: trial.isLocked ? "#dc2626" : trial.isUrgent ? "#d97706" : "#2c5e3f",
                    }}
                  />
                </div>
              </div>
            )}

            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11.5px", fontWeight: 700, color: "#1e3a5f", marginBottom: "4px" }}>
                <span>Certificates Tracked</span>
                <span>
                  {planLimits.maxCerts >= 9999
                    ? `${certCount} (Unlimited)`
                    : `${certCount} / ${planLimits.maxCerts.toLocaleString()} (${certPct}%)`}
                </span>
              </div>
              <div style={{ height: "8px", background: "#e2e8f0", borderRadius: "4px", overflow: "hidden", border: "1px solid #cbd5e1" }}>
                <div
                  style={{
                    width: `${certPct}%`,
                    height: "100%",
                    background: certPct >= 90 ? "#dc2626" : "linear-gradient(180deg, #4e7a5b 0%, #2c5e3f 100%)",
                  }}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "2px" }}>
              <span style={{ fontSize: "11.5px", color: "#475569" }}>
                Seats used: <strong>{seatCount}</strong> / {planLimits.maxSeats >= 999 ? "Unlimited" : planLimits.maxSeats}
              </span>
              <Link
                href="/profile/#billing"
                className="ecm2-act-btn"
                style={{ textDecoration: "none", color: "#2c5e3f" }}
              >
                <ExternalLink size={11} /> Upgrade / Billing Portal
              </Link>
            </div>
          </div>
        </section>
      </div>

      {/* Team & Roles */}
      <section className="ecm2-card">
        <div className="ecm2-card-head">
          <h2 className="ecm2-card-title">
            <Users size={13} style={{ display: "inline", marginRight: "6px", verticalAlign: "-2px" }} />
            Team Members &amp; Role Permissions ({ws.teamMembers?.length || 1})
          </h2>
          <Link
            href="/profile/#team"
            className="ecm2-head-btn"
            style={{ textDecoration: "none" }}
          >
            Manage Team
          </Link>
        </div>
        <div className="ecm2-table-wrap">
          <table className="ecm2-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Email</th>
                <th>Role</th>
                <th>Permissions</th>
              </tr>
            </thead>
            <tbody>
              {(ws.teamMembers && ws.teamMembers.length > 0
                ? ws.teamMembers
                : [
                    {
                      id: "owner_default",
                      name: ws.org.fullName || ws.org.companyName,
                      email: ws.org.email,
                      role: "owner" as const,
                      addedAt: ws.org.createdAt,
                    },
                  ]
              ).map((m) => {
                const meta = ECM_ROLE_META[m.role] || ECM_ROLE_META.viewer;
                return (
                  <tr key={m.id}>
                    <td style={{ fontWeight: 700, color: "#091d42" }}>{m.name}</td>
                    <td>{m.email}</td>
                    <td>
                      <span className="ecm2-status-pill pending_review">{meta.label}</span>
                    </td>
                    <td style={{ fontSize: "11.5px", color: "#475569" }}>{meta.summary}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

type ComplianceZoneFilter = "all" | "in_nexus" | "at_risk" | "out_of_nexus";
type ComplianceHealthFilter = "all" | "valid" | "expiring" | "conditional" | "pending" | "risk";
type ComplianceSortKey = "risk" | "expiring" | "compliance" | "total" | "alpha" | "alpha_desc";

interface StateAccountCoverageItem {
  customerId: string;
  companyName: string;
  contactEmail: string;
  coverage: CustomerStateCoverageRow;
}

interface StateExposureRow {
  state: string;
  name: string;
  total: number;
  valid: number;
  expiring: number;
  conditional: number;
  pending: number;
  risk: number;
  inNexus: boolean;
  noTax: boolean;
  compliancePct: number | null;
  accounts: StateAccountCoverageItem[];
}

function getStateHealthColor(row?: Pick<StateExposureRow, "risk" | "expiring" | "conditional" | "pending" | "total" | "inNexus">): string {
  if (!row || !row.inNexus) return "#eef0e8";
  if (row.risk > 0) return "#c95438";
  if (row.expiring > 0) return "#b4690e";
  if (row.conditional > 0) return "#8a6d3b";
  if (row.pending > 0) return "#6b786c";
  if (row.total === 0) return "#4e7a5b";
  return "#2c5e3f";
}

export function EcmStateExposurePanel({
  ws,
  onInspectState,
  onInspectCustomer,
  onExportStateZip,
  exportingStateCode = null,
  canExportAudit = true,
  onEditNexus,
  canEditNexus = true,
}: {
  ws: EcmWorkspaceState;
  onInspectState?: (stateCode: string) => void;
  onInspectCustomer?: (customerId: string, tab?: "details" | "review" | "activity") => void;
  onExportStateZip?: (stateCode: string) => void;
  exportingStateCode?: string | null;
  canExportAudit?: boolean;
  onEditNexus?: (focusStateCode?: string) => void;
  canEditNexus?: boolean;
}) {
  const [zoneFilter, setZoneFilter] = useState<ComplianceZoneFilter>(() => {
    if (typeof window === "undefined") return "all";
    const p = new URLSearchParams(window.location.search).get("zone");
    return p === "in_nexus" || p === "at_risk" || p === "out_of_nexus" ? p : "all";
  });
  const [healthFilter, setHealthFilter] = useState<ComplianceHealthFilter>("all");
  const [selectedChip, setSelectedChip] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const s = new URLSearchParams(window.location.search).get("state")?.trim().toUpperCase();
    return s && /^[A-Z]{2}$/.test(s) ? s : null;
  });
  const [stateSearch, setStateSearch] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("q") || "";
  });
  const deferredSearch = useDeferredValue(stateSearch);
  const [sortBy, setSortBy] = useState<ComplianceSortKey>(() => {
    if (typeof window === "undefined") return "risk";
    const s = new URLSearchParams(window.location.search).get("sort");
    return s === "expiring" || s === "compliance" || s === "total" || s === "alpha" || s === "alpha_desc" ? s : "risk";
  });
  const [showAllZones, setShowAllZones] = useState(false);
  const [inspectedState, setInspectedState] = useState<string | null>(null);

  // Sync filter/sort/state selection to URL query without creating history noise
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      if (zoneFilter !== "all") url.searchParams.set("zone", zoneFilter);
      else url.searchParams.delete("zone");
      if (selectedChip) url.searchParams.set("state", selectedChip);
      else url.searchParams.delete("state");
      const trimmedQ = deferredSearch.trim();
      if (trimmedQ) url.searchParams.set("q", trimmedQ);
      else url.searchParams.delete("q");
      if (sortBy !== "risk") url.searchParams.set("sort", sortBy);
      else url.searchParams.delete("sort");
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore restricted history API errors
    }
  }, [zoneFilter, selectedChip, deferredSearch, sortBy]);

  // Close inspection drawer on Escape
  useEffect(() => {
    if (!inspectedState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInspectedState(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [inspectedState]);

  // Clear state drawer and selected chip when switching CPA/Firm entities
  useEffect(() => {
    setInspectedState(null);
    setSelectedChip(null);
  }, [ws.org.id]);

  const stateNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of ALL_US_STATES_51) m.set(s.code, s.name);
    return m;
  }, []);

  const nexusSet = useMemo(
    () => new Set((ws.nexusStates || []).map((s) => s.toUpperCase())),
    [ws.nexusStates]
  );
  const hasCustomNexus = nexusSet.size > 0;
  const expiringThresholdDays = useMemo(() => {
    if (ws.reminderDays && ws.reminderDays.length > 0) {
      const maxDays = Math.max(...ws.reminderDays.map(Number).filter(Number.isFinite));
      if (maxDays >= 1) return maxDays;
    }
    return 60;
  }, [ws.reminderDays]);

  const allRows = useMemo(() => {
    const map = new Map<string, StateExposureRow>();

    // Seed all configured active nexus states so 0-account nexus states still appear in the audit table
    for (const code of nexusSet) {
      const noTax = NOMAD_NO_TAX_STATES.includes(code) && code !== "AK";
      if (noTax) continue;
      map.set(code, {
        state: code,
        name: stateNameMap.get(code) || code,
        total: 0,
        valid: 0,
        expiring: 0,
        conditional: 0,
        pending: 0,
        risk: 0,
        inNexus: true,
        noTax: false,
        compliancePct: null,
        accounts: [],
      });
    }

    for (const c of ws.customers) {
      const coverageRows = computeCustomerStateCoverage(c, expiringThresholdDays);
      for (const cov of coverageRows) {
        const code = cov.stateCode;
        const noTax = cov.status === "no_tax_state" || (NOMAD_NO_TAX_STATES.includes(code) && code !== "AK");
        const inNexus = !noTax && (!hasCustomNexus || nexusSet.has(code));
        const entry = map.get(code) || {
          state: code,
          name: stateNameMap.get(code) || code,
          total: 0,
          valid: 0,
          expiring: 0,
          conditional: 0,
          pending: 0,
          risk: 0,
          inNexus,
          noTax,
          compliancePct: null,
          accounts: [],
        };
        entry.total++;
        if (cov.status === "valid" || cov.status === "no_tax_state") entry.valid++;
        else if (cov.status === "expiring_soon") entry.expiring++;
        else if (cov.status === "conditional") entry.conditional++;
        else if (cov.status === "pending_review") entry.pending++;
        else entry.risk++;
        entry.accounts.push({
          customerId: c.id,
          companyName: c.companyName,
          contactEmail: c.contactEmail,
          coverage: cov,
        });
        map.set(code, entry);
      }
    }

    for (const row of map.values()) {
      // Certificates expiring soon are still legally valid today; conditional/pending/risk are not
      row.compliancePct =
        row.total > 0 ? Math.round(((row.valid + row.expiring) / row.total) * 100) : null;
    }

    return Array.from(map.values());
  }, [ws.customers, hasCustomNexus, nexusSet, stateNameMap, expiringThresholdDays]);

  const rowByState = useMemo(() => {
    const m = new Map<string, StateExposureRow>();
    for (const r of allRows) m.set(r.state, r);
    return m;
  }, [allRows]);

  const summary = useMemo(() => {
    let inNexusTotal = 0;
    let inNexusCompliant = 0;
    let inNexusRisk = 0;
    let inNexusExpiring = 0;
    let inNexusConditional = 0;
    let outOfNexusTotal = 0;
    let statesWithRisk = 0;
    let inNexusStateCount = 0;
    let outOfNexusStateCount = 0;

    for (const r of allRows) {
      if (r.inNexus) {
        inNexusStateCount++;
        inNexusTotal += r.total;
        inNexusCompliant += r.valid + r.expiring;
        inNexusRisk += r.risk;
        inNexusExpiring += r.expiring;
        inNexusConditional += r.conditional;
        if (r.risk > 0) statesWithRisk++;
      } else {
        outOfNexusStateCount++;
        outOfNexusTotal += r.total;
      }
    }

    const complianceRate = inNexusTotal > 0 ? Math.round((inNexusCompliant / inNexusTotal) * 100) : 100;
    return {
      inNexusTotal,
      inNexusCompliant,
      inNexusRisk,
      inNexusExpiring,
      inNexusConditional,
      outOfNexusTotal,
      statesWithRisk,
      inNexusStateCount,
      outOfNexusStateCount,
      complianceRate,
    };
  }, [allRows]);

  const activeNexusList = useMemo(() => {
    const codes =
      ws.nexusStates && ws.nexusStates.length > 0
        ? ws.nexusStates.map((s) => s.toUpperCase())
        : allRows.filter((r) => r.inNexus).map((r) => r.state);
    return codes.map((code) => {
      const row = rowByState.get(code);
      return {
        code,
        row,
        total: row?.total || 0,
        dotColor: getStateHealthColor(row || { risk: 0, expiring: 0, conditional: 0, pending: 0, total: 0, inNexus: true }),
      };
    });
  }, [ws.nexusStates, allRows, rowByState]);

  const activeMapStateSet = useMemo(() => {
    return new Set(activeNexusList.map((z) => z.code));
  }, [activeNexusList]);

  const handleSelectState = (code: string) => {
    const nextCode = selectedChip === code ? null : code;
    setSelectedChip(nextCode);
    if (nextCode) {
      const targetRow = rowByState.get(nextCode);
      if (
        (zoneFilter === "in_nexus" && (!targetRow || !targetRow.inNexus)) ||
        (zoneFilter === "at_risk" && (!targetRow || !targetRow.inNexus || targetRow.risk === 0)) ||
        (zoneFilter === "out_of_nexus" && (!targetRow || targetRow.inNexus))
      ) {
        setZoneFilter("all");
      }
    }
  };

  const visibleRows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    let list = allRows.filter((r) => {
      if (selectedChip && r.state !== selectedChip) return false;
      if (zoneFilter === "in_nexus" && !r.inNexus) return false;
      if (zoneFilter === "at_risk" && (!r.inNexus || r.risk === 0)) return false;
      if (zoneFilter === "out_of_nexus" && r.inNexus) return false;
      if (healthFilter === "valid" && r.valid === 0) return false;
      if (healthFilter === "expiring" && r.expiring === 0) return false;
      if (healthFilter === "conditional" && r.conditional === 0) return false;
      if (healthFilter === "pending" && r.pending === 0) return false;
      if (healthFilter === "risk" && r.risk === 0) return false;
      if (q && !r.state.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === "expiring") {
        return b.expiring - a.expiring || b.risk - a.risk || a.name.localeCompare(b.name);
      }
      if (sortBy === "compliance") {
        const aPct = a.compliancePct ?? 101;
        const bPct = b.compliancePct ?? 101;
        return aPct - bPct || b.risk - a.risk || a.name.localeCompare(b.name);
      }
      if (sortBy === "total") {
        return b.total - a.total || b.risk - a.risk || a.name.localeCompare(b.name);
      }
      if (sortBy === "alpha") return a.name.localeCompare(b.name);
      if (sortBy === "alpha_desc") return b.name.localeCompare(a.name);
      return (
        b.risk - a.risk ||
        b.expiring - a.expiring ||
        b.conditional - a.conditional ||
        b.pending - a.pending ||
        b.total - a.total ||
        a.name.localeCompare(b.name)
      );
    });
    return list;
  }, [allRows, zoneFilter, healthFilter, selectedChip, deferredSearch, sortBy]);

  const nexusDetailsMap = ws.branding?.nexusDetails || {};
  const renderPermitBadge = (code: string, inNexus: boolean) => {
    if (!inNexus) return null;
    const det = nexusDetailsMap[code];
    const reg =
      det?.registration === "permit_active" || det?.registration === "in_progress" || det?.registration === "not_registered"
        ? det.registration
        : det?.registered === false
          ? "not_registered"
          : det
            ? "permit_active"
            : null;
    if (!reg) return null;
    const taxHint = det?.taxId ? ` • Permit #${det.taxId}` : "";
    if (reg === "permit_active") {
      return (
        <span className="ecm2-comp-permit-pill is-active" title={`Sales tax permit active${taxHint}`}>
          Permit Active
        </span>
      );
    }
    if (reg === "in_progress") {
      return (
        <span className="ecm2-comp-permit-pill is-progress" title={`Permit registration in progress${taxHint}`}>
          Permit Pending
        </span>
      );
    }
    return (
      <span className="ecm2-comp-permit-pill is-unreg" title="Nexus active — not yet registered for a sales tax permit">
        Unregistered
      </span>
    );
  };

  const MAX_COLLAPSED_ZONES = 16;
  const displayedZones =
    showAllZones || activeNexusList.length <= MAX_COLLAPSED_ZONES
      ? activeNexusList
      : activeNexusList.slice(0, MAX_COLLAPSED_ZONES);

  const inspectedRow = inspectedState ? rowByState.get(inspectedState) || null : null;
  const inspectedDetail = inspectedState ? nexusDetailsMap[inspectedState] : undefined;
  const inspectedRule = inspectedState ? getStateComplianceRule(inspectedState, "resale") : null;

  return (
    <div className="ecm2-comp-page">
      {/* Top 4 Executive KPI Cards */}
      <div className="ecm2-comp-kpi-grid">
        <div className="ecm2-comp-kpi-card">
          <div className="ecm2-comp-kpi-label">IN-NEXUS COMPLIANCE</div>
          <div className="ecm2-comp-kpi-inline">
            <span className="ecm2-comp-kpi-num">{summary.complianceRate}%</span>
            <div className="ecm2-comp-kpi-bar-col">
              <div className="ecm2-comp-mini-track" aria-hidden="true">
                <div
                  className="ecm2-comp-mini-fill"
                  style={{
                    width: `${summary.complianceRate}%`,
                    minWidth: summary.complianceRate > 0 ? "2px" : "0px",
                  }}
                />
              </div>
              <span className="ecm2-comp-kpi-sub">
                {summary.inNexusCompliant} of {summary.inNexusTotal} valid
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className={`ecm2-comp-kpi-card is-risk is-interactive ${zoneFilter === "at_risk" ? "is-active-filter" : ""}`}
          onClick={() => {
            setSelectedChip(null);
            setZoneFilter((prev) => (prev === "at_risk" ? "all" : "at_risk"));
          }}
          aria-pressed={zoneFilter === "at_risk"}
          title="Filter table to At-Risk In-Nexus states"
        >
          <div className="ecm2-comp-kpi-label is-risk">AT-RISK NEXUS ACCOUNTS</div>
          <div className="ecm2-comp-kpi-inline">
            <span className="ecm2-comp-kpi-num is-risk">{summary.inNexusRisk}</span>
            <span className="ecm2-comp-kpi-pipe is-risk" aria-hidden="true" />
            <span className="ecm2-comp-kpi-sub is-risk">
              across {summary.statesWithRisk} state{summary.statesWithRisk === 1 ? "" : "s"}
            </span>
          </div>
        </button>

        <div className="ecm2-comp-kpi-card">
          <div className="ecm2-comp-kpi-label">ACTIVE NEXUS FOOTPRINT</div>
          <div className="ecm2-comp-kpi-inline">
            <span className="ecm2-comp-kpi-num">
              {ws.nexusStates && ws.nexusStates.length > 0 ? ws.nexusStates.length : "All 45+"}
            </span>
            <span className="ecm2-comp-kpi-pipe" aria-hidden="true" />
            <span className="ecm2-comp-kpi-sub">
              {summary.inNexusExpiring} expiring soon
              {summary.inNexusConditional > 0 ? ` · ${summary.inNexusConditional} conditional` : ""}
            </span>
          </div>
        </div>

        <button
          type="button"
          className={`ecm2-comp-kpi-card is-interactive ${zoneFilter === "out_of_nexus" ? "is-active-filter" : ""}`}
          onClick={() => {
            setSelectedChip(null);
            setZoneFilter((prev) => (prev === "out_of_nexus" ? "all" : "out_of_nexus"));
          }}
          aria-pressed={zoneFilter === "out_of_nexus"}
          title="Filter table to Out-of-Nexus & No-Tax jurisdictions"
        >
          <div className="ecm2-comp-kpi-label">OUT-OF-NEXUS / NO TAX</div>
          <div className="ecm2-comp-kpi-inline">
            <span className="ecm2-comp-kpi-num">{summary.outOfNexusTotal}</span>
            <span className="ecm2-comp-kpi-pipe" aria-hidden="true" />
            <span className="ecm2-comp-kpi-sub">isolated from audit alerts</span>
          </div>
        </button>
      </div>

      {/* Middle Card: US Map Silhouette + Active Nexus Exposure Zones */}
      <section className="ecm2-comp-card ecm2-comp-map-card">
        <div className="ecm2-comp-map-left">
          <EcmUsStatesMap
            activeStates={activeMapStateSet}
            selectedState={selectedChip}
            onSelectState={handleSelectState}
            getStateColor={(code, isSelected) => {
              if (isSelected) return "#17231d";
              const row = rowByState.get(code);
              if (row) return getStateHealthColor(row);
              if (activeMapStateSet.has(code)) return "#4e7a5b";
              return "#eef0e8";
            }}
            getStateInfo={(code): EcmStateHoverInfo => {
              const row = rowByState.get(code);
              const name = stateNameMap.get(code) || code;
              const noTax = NOMAD_NO_TAX_STATES.includes(code) && code !== "AK";
              if (row) {
                return {
                  code,
                  name,
                  inNexus: row.inNexus,
                  noTax: row.noTax,
                  total: row.total,
                  valid: row.valid,
                  expiring: row.expiring,
                  pending: row.pending + row.conditional,
                  risk: row.risk,
                  compliancePct: row.compliancePct ?? 100,
                };
              }
              return {
                code,
                name,
                inNexus: activeMapStateSet.has(code),
                noTax,
                total: 0,
                valid: 0,
                expiring: 0,
                pending: 0,
                risk: 0,
                compliancePct: 100,
              };
            }}
            getTooltip={(code) => {
              const row = rowByState.get(code);
              const name = stateNameMap.get(code) || code;
              if (row) {
                const pctLabel = row.compliancePct === null ? "No accounts" : `${row.compliancePct}% compliant`;
                return `${name} (${code}) — ${row.valid} valid, ${row.expiring} expiring, ${row.risk} at risk (${pctLabel})`;
              }
              if (NOMAD_NO_TAX_STATES.includes(code) && code !== "AK") return `${name} (${code}) — No statewide sales tax`;
              return `${name} (${code}) — ${activeMapStateSet.has(code) ? "Active Nexus (0 accounts)" : "Out-of-Nexus"}`;
            }}
          />
        </div>

        <div className="ecm2-comp-map-divider" aria-hidden="true" />

        <div className="ecm2-comp-map-right">
          <div className="ecm2-comp-zones-head">
            <h2 className="ecm2-comp-section-title">
              Active Nexus Exposure Zones ({ws.nexusStates && ws.nexusStates.length > 0 ? ws.nexusStates.length : activeNexusList.length})
            </h2>
            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              {selectedChip && (
                <button
                  type="button"
                  className="ecm2-comp-outline-btn"
                  onClick={() => setSelectedChip(null)}
                >
                  Clear ({selectedChip})
                </button>
              )}
              {canEditNexus && onEditNexus && (
                <button
                  type="button"
                  className="ecm2-comp-outline-btn"
                  onClick={() => onEditNexus(selectedChip || undefined)}
                >
                  Manage Permits
                </button>
              )}
            </div>
          </div>

          {activeNexusList.length > 0 ? (
            <>
              <div className="ecm2-comp-zone-chips">
                {displayedZones.map((z) => {
                  const isSelected = selectedChip === z.code;
                  return (
                    <button
                      key={z.code}
                      type="button"
                      className={`ecm2-comp-zone-chip ${isSelected ? "is-selected" : ""}`}
                      onClick={() => handleSelectState(z.code)}
                      aria-pressed={isSelected}
                      title={`Filter table to ${stateNameMap.get(z.code) || z.code}`}
                    >
                      <span className="ecm2-comp-dot" style={{ background: z.dotColor }} />
                      <strong>{z.code}</strong>
                      <span className="ecm2-comp-zone-cnt">{z.total}</span>
                    </button>
                  );
                })}
              </div>
              {activeNexusList.length > MAX_COLLAPSED_ZONES && (
                <button
                  type="button"
                  className="ecm2-comp-outline-btn"
                  style={{ marginTop: "10px" }}
                  onClick={() => setShowAllZones((prev) => !prev)}
                >
                  {showAllZones
                    ? "Show fewer zones"
                    : `Show all ${activeNexusList.length} zones (+${activeNexusList.length - MAX_COLLAPSED_ZONES} more)`}
                </button>
              )}
            </>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "10px", alignItems: "flex-start" }}>
              <p style={{ margin: 0, fontSize: "13px", color: "#556256" }}>
                No custom Nexus States configured yet — currently monitoring all 45+ sales-tax states.
              </p>
              {canEditNexus && onEditNexus && (
                <button
                  type="button"
                  className="ecm2-comp-outline-btn"
                  onClick={() => onEditNexus()}
                >
                  Set Up Nexus States
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Bottom Card: State-by-State Audit Exposure Table */}
      <section className="ecm2-comp-card ecm2-comp-table-card">
        <div className="ecm2-comp-table-head-row">
          <h2 className="ecm2-comp-section-title">
            State-by-State Audit Exposure ({visibleRows.length} {visibleRows.length === 1 ? "state" : "states"})
          </h2>
          <div className="ecm2-comp-legend" role="group" aria-label="Filter by certificate health status">
            {(
              [
                { id: "valid", label: "Valid", color: "#2c5e3f" },
                { id: "expiring", label: "Expiring", color: "#b4690e" },
                { id: "conditional", label: "Conditional", color: "#8a6d3b" },
                { id: "pending", label: "Pending", color: "#6b786c" },
                { id: "risk", label: "At Risk", color: "#c95438" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`ecm2-comp-legend-btn ${healthFilter === item.id ? "is-active" : ""}`}
                onClick={() => setHealthFilter((prev) => (prev === item.id ? "all" : item.id))}
                aria-pressed={healthFilter === item.id}
                title={`Filter states with ${item.label.toLowerCase()} certificates`}
              >
                <i style={{ background: item.color }} /> {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="ecm2-comp-filter-row">
          <div className="ecm2-comp-filter-tabs">
            {(
              [
                { id: "all", label: `All (${allRows.length})` },
                { id: "in_nexus", label: `In-Nexus (${summary.inNexusStateCount})` },
                { id: "at_risk", label: `At-Risk (${summary.statesWithRisk})` },
                { id: "out_of_nexus", label: `Out-of-Nexus (${summary.outOfNexusStateCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`ecm2-comp-tab-btn ${zoneFilter === tab.id ? "is-active" : ""}`}
                onClick={() => setZoneFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="ecm2-comp-filter-right">
            <div className="ecm2-comp-search-wrap">
              <Search size={14} color="#6b786c" />
              <input
                type="text"
                aria-label="Filter states by name or code"
                placeholder="Filter state..."
                value={stateSearch}
                onChange={(e) => setStateSearch(e.target.value)}
              />
              {stateSearch && (
                <button
                  type="button"
                  className="ecm2-comp-search-clear"
                  onClick={() => setStateSearch("")}
                  aria-label="Clear state search"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <select
              className="ecm2-comp-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ComplianceSortKey)}
              aria-label="Sort states"
            >
              <option value="risk">Sort: Highest Risk</option>
              <option value="expiring">Sort: Expiring Soon</option>
              <option value="compliance">Sort: Lowest Compliance %</option>
              <option value="total">Sort: Most Accounts</option>
              <option value="alpha">Sort: State A–Z</option>
              <option value="alpha_desc">Sort: State Z–A</option>
            </select>
          </div>
        </div>

        <div className="ecm2-table-wrap">
          {visibleRows.length === 0 ? (
            <div style={{ padding: "28px", textAlign: "center", fontSize: "13px", color: "#6b786c", display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
              <span>
                {selectedChip
                  ? `${stateNameMap.get(selectedChip) || selectedChip} (${selectedChip}) has no customer accounts on file yet.`
                  : zoneFilter === "out_of_nexus"
                    ? "No out-of-nexus or no-sales-tax customer accounts found — all tracked accounts are inside your active nexus footprint."
                    : "No states match your current filters."}
              </span>
              <div style={{ display: "inline-flex", gap: "8px", flexWrap: "wrap" }}>
                {(selectedChip || zoneFilter !== "all" || healthFilter !== "all" || stateSearch) && (
                  <button
                    type="button"
                    className="ecm2-comp-outline-btn"
                    onClick={() => {
                      setSelectedChip(null);
                      setZoneFilter("all");
                      setHealthFilter("all");
                      setStateSearch("");
                    }}
                  >
                    Reset Filters
                  </button>
                )}
                {selectedChip && canEditNexus && onEditNexus && !activeMapStateSet.has(selectedChip) && (
                  <button
                    type="button"
                    className="ecm2-comp-outline-btn"
                    onClick={() => onEditNexus(selectedChip)}
                  >
                    Add {selectedChip} to Nexus
                  </button>
                )}
              </div>
            </div>
          ) : (
            <table className="ecm2-comp-table">
              <thead>
                <tr>
                  <th>Jurisdiction</th>
                  <th style={{ width: "92px", textAlign: "center" }}>Accounts</th>
                  <th style={{ width: "290px" }}>Certificate Health</th>
                  <th style={{ width: "120px", textAlign: "center" }}>Compliance</th>
                  <th style={{ width: "185px", textAlign: "center" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((r) => {
                  const validPct = r.total > 0 ? (r.valid / r.total) * 100 : 0;
                  const expPct = r.total > 0 ? (r.expiring / r.total) * 100 : 0;
                  const condPct = r.total > 0 ? (r.conditional / r.total) * 100 : 0;
                  const pendPct = r.total > 0 ? (r.pending / r.total) * 100 : 0;
                  const riskPct = r.total > 0 ? (r.risk / r.total) * 100 : 0;
                  const pillBg =
                    r.compliancePct === null
                      ? "#f1f3ee"
                      : r.compliancePct >= 80
                        ? "#e8f1e8"
                        : r.compliancePct >= 50
                          ? "#fbf2dc"
                          : "#fcebe7";
                  const pillColor =
                    r.compliancePct === null
                      ? "#556256"
                      : r.compliancePct >= 80
                        ? "#193b25"
                        : r.compliancePct >= 50
                          ? "#9a5809"
                          : "#b43d23";
                  const healthSummaryText =
                    r.total === 0
                      ? "No customer accounts in this state"
                      : `${r.valid} valid, ${r.expiring} expiring, ${r.conditional} conditional, ${r.pending} pending, ${r.risk} at risk`;
                  const isExportingThisState = exportingStateCode === r.state;

                  return (
                    <tr key={r.state}>
                      <td>
                        <div className="ecm2-comp-jur-cell">
                          <span className={`ecm2-comp-st-badge ${r.inNexus ? "is-nexus" : ""}`}>
                            {r.state}
                          </span>
                          <strong className="ecm2-comp-st-name">{r.name}</strong>
                          <span className={`ecm2-comp-nx-pill ${r.inNexus ? "is-nexus" : ""}`}>
                            {r.noTax ? "No Sales Tax" : r.inNexus ? "In-Nexus" : "Out-of-Nexus"}
                          </span>
                          {renderPermitBadge(r.state, r.inNexus)}
                        </div>
                      </td>
                      <td style={{ textAlign: "center", fontWeight: 800, color: "#111a16", fontSize: "14px" }}>
                        {r.total}
                      </td>
                      <td>
                        <div className="ecm2-comp-health-cell">
                          <div
                            className="ecm2-comp-health-bar"
                            role="img"
                            aria-label={`${r.name} certificate health: ${healthSummaryText}`}
                            title={healthSummaryText}
                          >
                            {validPct > 0 && <div style={{ width: `${validPct}%`, background: "#2c5e3f" }} />}
                            {expPct > 0 && <div style={{ width: `${expPct}%`, background: "#b4690e" }} />}
                            {condPct > 0 && <div style={{ width: `${condPct}%`, background: "#8a6d3b" }} />}
                            {pendPct > 0 && <div style={{ width: `${pendPct}%`, background: "#6b786c" }} />}
                            {riskPct > 0 && <div style={{ width: `${riskPct}%`, background: "#c95438" }} />}
                          </div>
                          <div className="ecm2-comp-health-labels">
                            {r.total === 0 ? (
                              <span style={{ color: "#6b786c" }}>No accounts yet</span>
                            ) : (
                              <>
                                <span style={{ color: "#2c5e3f" }}>{r.valid} valid</span>
                                {r.expiring > 0 && <span style={{ color: "#b4690e" }}>{r.expiring} exp</span>}
                                {r.conditional > 0 && <span style={{ color: "#8a6d3b" }}>{r.conditional} cond</span>}
                                {r.pending > 0 && <span style={{ color: "#556256" }}>{r.pending} pend</span>}
                                {r.risk > 0 && <span style={{ color: "#c95438" }}>{r.risk} risk</span>}
                              </>
                            )}
                          </div>
                        </div>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <span
                          className="ecm2-comp-pct-pill"
                          style={{ background: pillBg, color: pillColor }}
                        >
                          {r.compliancePct === null ? "—" : `${r.compliancePct}%`}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div className="ecm2-comp-row-acts">
                          <button
                            type="button"
                            className="ecm2-comp-row-btn"
                            onClick={() => setInspectedState(r.state)}
                          >
                            Inspect →
                          </button>
                          {canExportAudit && onExportStateZip && (
                            <button
                              type="button"
                              className="ecm2-comp-row-btn"
                              disabled={Boolean(exportingStateCode)}
                              onClick={() => onExportStateZip(r.state)}
                              title={`Download ${r.state} Audit ZIP`}
                            >
                              {isExportingThisState ? (
                                <>
                                  <Loader2 size={12} className="ecm2-spin" /> ZIP
                                </>
                              ) : (
                                <>
                                  <Download size={12} /> ZIP
                                </>
                              )}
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
      </section>

      {/* In-Place State Inspection & Sales Tax Permit Drawer */}
      {inspectedState && inspectedRow && (
        <div
          className="ecm2-comp-drawer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ecm2-state-drawer-title"
          onClick={() => setInspectedState(null)}
        >
          <aside className="ecm2-comp-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ecm2-comp-drawer-head">
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <span className={`ecm2-comp-st-badge ${inspectedRow.inNexus ? "is-nexus" : ""}`}>
                    {inspectedRow.state}
                  </span>
                  <h2 id="ecm2-state-drawer-title" style={{ margin: 0, fontSize: "17px", color: "#111a16" }}>
                    {inspectedRow.name}
                  </h2>
                  <span className={`ecm2-comp-nx-pill ${inspectedRow.inNexus ? "is-nexus" : ""}`}>
                    {inspectedRow.noTax ? "No Sales Tax" : inspectedRow.inNexus ? "In-Nexus" : "Out-of-Nexus"}
                  </span>
                </div>
                <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "#556256" }}>
                  {inspectedRow.total} exempt account{inspectedRow.total === 1 ? "" : "s"} •{" "}
                  {inspectedRow.compliancePct === null ? "No filings yet" : `${inspectedRow.compliancePct}% compliant today`}
                </p>
              </div>
              <button
                type="button"
                className="ecm2-comp-outline-btn"
                onClick={() => setInspectedState(null)}
                aria-label="Close state inspection drawer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="ecm2-comp-drawer-body">
              {/* Sales Tax Permit & Nexus Registration Card */}
              <div className="ecm2-comp-drawer-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                  <strong style={{ fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.04em", color: "#556256" }}>
                    Sales Tax Permit &amp; Nexus Basis
                  </strong>
                  {canEditNexus && onEditNexus && (
                    <button
                      type="button"
                      className="ecm2-comp-outline-btn"
                      onClick={() => {
                        const target = inspectedRow.state;
                        setInspectedState(null);
                        onEditNexus(target);
                      }}
                    >
                      Edit Permit
                    </button>
                  )}
                </div>
                <div className="ecm2-comp-drawer-meta-grid">
                  <div>
                    <span>Registration</span>
                    <strong>
                      {inspectedDetail?.registration === "in_progress"
                        ? "Registration in progress"
                        : inspectedDetail?.registration === "not_registered" || inspectedDetail?.registered === false
                          ? "Not registered"
                          : inspectedRow.inNexus
                            ? "Permit active"
                            : "Out-of-Nexus"}
                    </strong>
                  </div>
                  <div>
                    <span>Nexus Basis</span>
                    <strong>
                      {!inspectedRow.inNexus
                        ? "None"
                        : inspectedDetail?.physical && inspectedDetail?.economic
                          ? "Physical + Economic"
                          : inspectedDetail?.physical
                            ? "Physical"
                            : "Economic"}
                    </strong>
                  </div>
                  <div>
                    <span>State Tax ID / Permit #</span>
                    <strong>{inspectedDetail?.taxId || "Not recorded"}</strong>
                  </div>
                  <div>
                    <span>Effective Date</span>
                    <strong>{inspectedDetail?.effectiveDate || "Not recorded"}</strong>
                  </div>
                </div>
              </div>

              {/* State Rule Reference */}
              {inspectedRule && (
                <div className="ecm2-comp-drawer-card">
                  <strong style={{ display: "block", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.04em", color: "#556256", marginBottom: "6px" }}>
                    Jurisdiction Certificate Rule
                  </strong>
                  <div style={{ fontSize: "13px", color: "#111a16", fontWeight: 600 }}>
                    {inspectedRule.officialFormName}
                  </div>
                  {inspectedRule.issuerNote && (
                    <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#556256", lineHeight: 1.45 }}>
                      {inspectedRule.issuerNote}
                    </p>
                  )}
                </div>
              )}

              {/* Accounts & Certificate Breakdown */}
              <div className="ecm2-comp-drawer-card">
                <strong style={{ display: "block", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.04em", color: "#556256", marginBottom: "8px" }}>
                  Exempt Accounts ({inspectedRow.accounts.length})
                </strong>
                {inspectedRow.accounts.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#6b786c" }}>
                    No customer accounts are currently assigned to {inspectedRow.name}.
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                    {inspectedRow.accounts.map((acc) => {
                      const st = acc.coverage.status;
                      const badgeBg =
                        st === "valid" || st === "no_tax_state"
                          ? "#e8f1e8"
                          : st === "expiring_soon"
                            ? "#fbf2dc"
                            : st === "conditional"
                              ? "#f4efe4"
                              : st === "pending_review"
                                ? "#eef1ee"
                                : "#fcebe7";
                      const badgeFg =
                        st === "valid" || st === "no_tax_state"
                          ? "#193b25"
                          : st === "expiring_soon"
                            ? "#9a5809"
                            : st === "conditional"
                              ? "#6e5429"
                              : st === "pending_review"
                                ? "#485449"
                                : "#b43d23";
                      const badgeLabel =
                        st === "valid"
                          ? "Valid"
                          : st === "no_tax_state"
                            ? "No Tax"
                            : st === "expiring_soon"
                              ? "Expiring Soon"
                              : st === "conditional"
                                ? "Conditional"
                                : st === "pending_review"
                                  ? "Pending Review"
                                  : st === "not_accepted"
                                    ? "Form Not Accepted"
                                    : st === "expired"
                                      ? "Expired"
                                      : "Missing";
                      return (
                        <div key={`${acc.customerId}-${acc.coverage.stateCode}`} className="ecm2-comp-drawer-acc-row">
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                              <strong style={{ fontSize: "13px", color: "#111a16" }}>{acc.companyName}</strong>
                              <span
                                style={{
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  padding: "2px 7px",
                                  borderRadius: "999px",
                                  background: badgeBg,
                                  color: badgeFg,
                                }}
                              >
                                {badgeLabel}
                              </span>
                            </div>
                            <div style={{ fontSize: "12px", color: "#556256", marginTop: "2px" }}>
                              {acc.coverage.formNumber ? `${acc.coverage.formNumber} • ` : ""}
                              {acc.coverage.reason}
                            </div>
                          </div>
                          {onInspectCustomer && (
                            <button
                              type="button"
                              className="ecm2-comp-row-btn"
                              onClick={() => {
                                setInspectedState(null);
                                onInspectCustomer(acc.customerId, st === "pending_review" ? "review" : "details");
                              }}
                            >
                              Open
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="ecm2-comp-drawer-foot">
              {canExportAudit && onExportStateZip && (
                <button
                  type="button"
                  className="ecm2-comp-outline-btn"
                  disabled={Boolean(exportingStateCode)}
                  onClick={() => onExportStateZip(inspectedRow.state)}
                >
                  <Download size={13} /> {exportingStateCode === inspectedRow.state ? "Preparing ZIP…" : `Download ${inspectedRow.state} ZIP`}
                </button>
              )}
              {onInspectState && (
                <button
                  type="button"
                  className="ecm2-act-review"
                  style={{ height: "32px", padding: "0 12px" }}
                  onClick={() => {
                    const code = inspectedRow.state;
                    setInspectedState(null);
                    onInspectState(code);
                  }}
                >
                  View in Customers <ExternalLink size={12} />
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export function EcmAlertsCronBanner({
  reminderDays,
  nexusCount,
  candidateCount,
}: {
  reminderDays?: number[];
  nexusCount: number;
  candidateCount: number;
}) {
  const days = reminderDays && reminderDays.length > 0 ? reminderDays : [60, 30, 7];
  return (
    <section className="ecm2-card">
      <div className="ecm2-card-head">
        <h2 className="ecm2-card-title">Automated Renewal Engine Status</h2>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            fontSize: "11px",
            fontWeight: 700,
            color: "#bbf7d0",
          }}
        >
          <CheckCircle2 size={12} /> Automatic Reminders On
        </span>
      </div>
      <div
        className="ecm2-card-body"
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
          gap: "10px",
          fontSize: "12px",
        }}
      >
        <div style={{ background: "#f1f6fc", border: "1px solid #d8dbd0", borderRadius: "4px", padding: "8px 10px" }}>
          <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", textTransform: "uppercase" }}>Schedule</div>
          <div style={{ fontWeight: 700, color: "#091d42", marginTop: "2px" }}>Every day at 9:00 AM ET</div>
        </div>
        <div style={{ background: "#f1f6fc", border: "1px solid #d8dbd0", borderRadius: "4px", padding: "8px 10px" }}>
          <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", textTransform: "uppercase" }}>Trigger Windows</div>
          <div style={{ fontWeight: 700, color: "#091d42", marginTop: "2px" }}>{days.join(" / ")} days before expiry</div>
        </div>
        <div style={{ background: "#f1f6fc", border: "1px solid #d8dbd0", borderRadius: "4px", padding: "8px 10px" }}>
          <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#475569", textTransform: "uppercase" }}>Spam Protection</div>
          <div style={{ fontWeight: 700, color: "#091d42", marginTop: "2px" }}>7-day cooldown · Skips out-of-nexus</div>
        </div>
        <div style={{ background: "#fef6e3", border: "1px solid #e2c58a", borderRadius: "4px", padding: "8px 10px" }}>
          <div style={{ fontSize: "10.5px", fontWeight: 700, color: "#78350f", textTransform: "uppercase" }}>Eligible Now</div>
          <div style={{ fontWeight: 700, color: "#92400e", marginTop: "2px" }}>
            {candidateCount} in-nexus account{candidateCount === 1 ? "" : "s"} ({nexusCount > 0 ? `${nexusCount} states` : "All 45+ states"})
          </div>
        </div>
      </div>
    </section>
  );
}

export function formatAuditAction(rawAction: string): {
  label: string;
  tone: "valid" | "expiring_soon" | "pending_review" | "expired" | "missing";
  category: "reviews" | "emails" | "customers" | "settings";
} {
  const code = (rawAction || "").toUpperCase();
  if (code === "CERTIFICATE_AUTO_VERIFIED") return { label: "Certificate Auto-Verified", tone: "pending_review", category: "reviews" };
  if (code.includes("APPROV")) return { label: "Certificate Approved", tone: "valid", category: "reviews" };
  if (code === "CERTIFICATE_REJECTED" || code.includes("REJECT")) return { label: "Certificate Rejected", tone: "expired", category: "reviews" };
  if (code === "FIX_REQUESTED") return { label: "Fix Requested", tone: "expiring_soon", category: "reviews" };
  if (code === "CERTIFICATE_ADDED") return { label: "Certificate Added", tone: "pending_review", category: "reviews" };
  if (code.includes("UPLOAD") || code.includes("PORTAL_SUBMISSION")) return { label: "Certificate Uploaded", tone: "pending_review", category: "reviews" };
  if (code === "EMAIL_BOUNCED") return { label: "Email Bounced", tone: "expired", category: "emails" };
  if (code === "EMAIL_FIX_REQUESTED") return { label: "Revision Email Sent", tone: "expiring_soon", category: "emails" };
  if (code === "EMAIL_INITIAL_REQUEST") return { label: "Request Email Sent", tone: "pending_review", category: "emails" };
  if (code === "EMAIL_SCHEDULED") return { label: "Email Scheduled", tone: "pending_review", category: "emails" };
  if (code === "CAMPAIGN_SENT") return { label: "Campaign Sent", tone: "valid", category: "emails" };
  if (code === "BULK_REMINDER_SENT") return { label: "Bulk Reminders Sent", tone: "pending_review", category: "emails" };
  if (code === "REMINDER_CANCELED" || code === "CAMPAIGN_CANCELED") return { label: code === "CAMPAIGN_CANCELED" ? "Campaign Canceled" : "Reminder Canceled", tone: "expiring_soon", category: "emails" };
  if (code === "REMINDER_RESCHEDULED" || code === "CAMPAIGN_RESCHEDULED") return { label: code === "CAMPAIGN_RESCHEDULED" ? "Campaign Rescheduled" : "Reminder Rescheduled", tone: "pending_review", category: "emails" };
  if (code === "SCHEDULED_REMINDERS_AUTO_CANCELED") return { label: "Reminders Auto-Canceled", tone: "pending_review", category: "emails" };
  if (code.includes("REMIND") || code.includes("CRON") || code === "REMINDER_FOLLOWUP_SCHEDULED") return { label: "Renewal Reminder Sent", tone: "pending_review", category: "emails" };
  if (code.startsWith("EMAIL_")) return { label: "Compliance Email Sent", tone: "pending_review", category: "emails" };
  if (code === "CUSTOMER_ADDED") return { label: "Customer Added", tone: "missing", category: "customers" };
  if (code === "CUSTOMER_IMPORTED") return { label: "Customers Imported", tone: "valid", category: "customers" };
  if (code === "CUSTOMER_UPDATED" || code === "BULK_UPDATED" || code === "CUSTOMERS_BULK_UPDATED") return { label: "Customer Updated", tone: "missing", category: "customers" };
  if (code === "CUSTOMER_DELETED" || code === "CUSTOMERS_DELETED") return { label: "Customer Deleted", tone: "expired", category: "customers" };
  if (code === "AUDITOR_LINK_CREATED") return { label: "Auditor Link Created", tone: "pending_review", category: "settings" };
  if (code === "AUDITOR_LINK_REVOKED") return { label: "Auditor Link Revoked", tone: "expiring_soon", category: "settings" };
  if (code === "AUDITOR_LINK_ACCESSED") return { label: "Auditor Link Accessed", tone: "valid", category: "settings" };
  if (code === "CUSTOMER_PORTAL_TOGGLED") return { label: "Customer Portal Updated", tone: "missing", category: "settings" };
  if (code === "TEAM_MEMBER_ADDED") return { label: "Team Member Added", tone: "missing", category: "settings" };
  if (code === "TEAM_INVITE_ACCEPTED") return { label: "Team Invite Accepted", tone: "valid", category: "settings" };
  if (code === "TEAM_ROLE_UPDATED") return { label: "Team Role Updated", tone: "missing", category: "settings" };
  if (code === "TEAM_MEMBER_REMOVED") return { label: "Team Member Removed", tone: "expiring_soon", category: "settings" };
  if (code === "WORKSPACE_REGISTERED_TRIAL_STARTED") return { label: "Workspace Created", tone: "valid", category: "settings" };
  if (code === "WORKSPACE_SYNCED") return { label: "Workspace Synced", tone: "valid", category: "settings" };
  if (code === "AUDIT_EXPORTED") return { label: "Audit Log Exported", tone: "pending_review", category: "settings" };
  if (code === "EXPORT_AUDIT_ZIP") return { label: "Audit ZIP Exported", tone: "pending_review", category: "settings" };
  if (code === "NEXUS_PERMITS_UPDATED") return { label: "Nexus Permits Updated", tone: "valid", category: "settings" };
  if (code === "PASSWORD_RESET") return { label: "Password Reset", tone: "missing", category: "settings" };
  if (code === "BILLING_REFUND_SUCCEEDED") return { label: "Billing Refund Processed", tone: "missing", category: "settings" };
  if (code === "FOUNDER_LOGIN") return { label: "Admin Login", tone: "valid", category: "settings" };
  if (code === "FOUNDER_LOGOUT") return { label: "Admin Logout", tone: "missing", category: "settings" };
  if (code === "FOUNDER_PLAN_UPDATED") return { label: "Admin Plan Updated", tone: "pending_review", category: "settings" };
  if (code === "FOUNDER_ORG_DELETED") return { label: "Admin Org Deleted", tone: "expired", category: "settings" };
  if (code === "FOUNDER_IMPERSONATE") return { label: "Admin Impersonation", tone: "expiring_soon", category: "settings" };
  if (code.startsWith("FOUNDER_")) return { label: "Admin Action", tone: "pending_review", category: "settings" };
  if (code.includes("NEXUS")) return { label: "Nexus Footprint Updated", tone: "pending_review", category: "settings" };
  if (code === "CHILD_ENTITY_CREATED") return { label: "Client Entity Created", tone: "missing", category: "settings" };
  if (code === "CHILD_ENTITY_DELETED") return { label: "Client Entity Deleted", tone: "expired", category: "settings" };
  if (code.includes("BRANDING") || code.includes("ORG_PROFILE") || code === "DIGEST_SETTINGS_UPDATED" || code === "AUTO_REMINDERS_UPDATED") return { label: "Settings Updated", tone: "missing", category: "settings" };
  if (code === "WORKSPACE_CREATED") return { label: "Workspace Created", tone: "missing", category: "settings" };
  const pretty = code
    .toLowerCase()
    .split("_")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
    .join(" ");
  return { label: pretty || "Activity Logged", tone: "missing", category: "settings" };
}

export function EcmAuditTrailView({
  ws,
  fmtShortTime,
  onToast,
}: {
  ws: EcmWorkspaceState;
  fmtShortTime: (iso: string) => string;
  onToast: (msg: string) => void;
}) {
  const [auditSearch, setAuditSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | "reviews" | "emails" | "customers" | "settings">("ALL");
  const [dateRange, setDateRange] = useState<"all" | "today" | "7d" | "30d">("all");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const counts = useMemo(() => {
    let reviews = 0;
    let emails = 0;
    let customers = 0;
    let settings = 0;
    for (const ev of ws.auditEvents) {
      const cat = formatAuditAction(ev.action).category;
      if (cat === "reviews") reviews++;
      else if (cat === "emails") emails++;
      else if (cat === "customers") customers++;
      else settings++;
    }
    return { total: ws.auditEvents.length, reviews, emails, customers, settings };
  }, [ws.auditEvents]);

  const filteredEvents = useMemo(() => {
    const nowMs = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todayMs = startOfToday.getTime();

    return ws.auditEvents.filter((ev) => {
      const meta = formatAuditAction(ev.action);
      if (categoryFilter !== "ALL" && meta.category !== categoryFilter) return false;
      if (dateRange !== "all") {
        const ts = Date.parse(ev.createdAt);
        if (Number.isFinite(ts)) {
          if (dateRange === "today" && ts < todayMs) return false;
          if (dateRange === "7d" && nowMs - ts > 7 * 86400000) return false;
          if (dateRange === "30d" && nowMs - ts > 30 * 86400000) return false;
        }
      }
      if (!auditSearch.trim()) return true;
      const q = auditSearch.toLowerCase();
      const plainDetails = formatAuditDetails(ev.action, ev.details);
      const plainActor = formatAuditActor(ev.actor);
      return `${plainActor} ${meta.label} ${plainDetails}`.toLowerCase().includes(q);
    });
  }, [ws.auditEvents, auditSearch, categoryFilter, dateRange]);

  const handleExportAuditCsv = () => {
    const { headers, rows, count } = buildAuditExportRows(filteredEvents, formatAuditAction);
    const csv = buildCleanCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    triggerBrowserDownload(blob, `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`);
    setExportMenuOpen(false);
    onToast(`Exported ${count} audit event${count === 1 ? "" : "s"} to clean CSV.`);
  };

  const handleExportAuditGoogleSheets = () => {
    const { headers, rows, count } = buildAuditExportRows(filteredEvents, formatAuditAction);
    const summaryRows: (string | number)[][] = [
      ["Organization", ws.org.companyName || ws.org.fullName || "Organization"],
      ["Exported On", formatFriendlyDateTime(new Date().toISOString())],
      ["Filter Applied", categoryFilter === "ALL" ? "All Categories" : categoryFilter],
      ["Date Range", dateRange === "all" ? "All Time" : dateRange === "today" ? "Today" : dateRange === "7d" ? "Last 7 Days" : "Last 30 Days"],
      ["Exported Events", count],
      ["Reviews & Approvals", counts.reviews],
      ["Emails & Reminders", counts.emails],
      ["Customer Records", counts.customers],
      ["Settings & Billing", counts.settings],
    ];
    const blob = buildXlsxBlob([
      { name: "Summary", headers: ["Report Field", "Value"], rows: summaryRows },
      { name: "Audit Trail", headers, rows },
    ]);
    triggerBrowserDownload(blob, `audit-trail-${new Date().toISOString().slice(0, 10)}-google-sheets.xlsx`);
    setExportMenuOpen(false);
    onToast(`Exported ${count} audit event${count === 1 ? "" : "s"} to Google Sheets (.xlsx).`);
  };

  const categoryBadgeStyle = (cat: "reviews" | "emails" | "customers" | "settings") => {
    if (cat === "reviews") return { bg: "#ecfdf5", fg: "#065f46", bd: "#a7f3d0", label: "Reviews" };
    if (cat === "emails") return { bg: "#e0f2fe", fg: "#075985", bd: "#7dd3fc", label: "Emails" };
    if (cat === "customers") return { bg: "#f3e8ff", fg: "#6b21a8", bd: "#d8b4fe", label: "Customers" };
    return { bg: "#f1f5f9", fg: "#334155", bd: "#cbd5e1", label: "Settings" };
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
      <div className="ecm2-page-head" style={{ marginBottom: 0 }}>
        <div className="ecm2-page-title-group">
          <h1 className="ecm2-page-title">Audit Trail</h1>
          <span className="ecm2-page-subtitle">
            Complete compliance log of certificate requests, uploads, reviews, approvals, and account updates.
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <div className="ecm2-range-pill">
            <Clock size={13} color="#475569" />
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as "all" | "today" | "7d" | "30d")}
              aria-label="Date range filter"
            >
              <option value="all">All Time</option>
              <option value="today">Today</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>
          </div>
          <div style={{ position: "relative" }}>
            <button
              type="button"
              className="ecm2-act-review"
              style={{
                height: "34px",
                padding: "0 14px",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                background: "#0B2247",
                color: "#ffffff",
                borderRadius: "6px",
                fontWeight: 700,
                fontSize: "13px",
              }}
              onClick={() => setExportMenuOpen((prev) => !prev)}
            >
              Export <ChevronDown size={14} />
            </button>
            {exportMenuOpen && (
              <div
                style={{
                  position: "absolute",
                  right: 0,
                  top: "calc(100% + 6px)",
                  width: "215px",
                  background: "#ffffff",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  boxShadow: "0 12px 28px rgba(11, 34, 71, 0.16)",
                  padding: "6px",
                  zIndex: 40,
                  display: "flex",
                  flexDirection: "column",
                  gap: "2px",
                }}
              >
                <button
                  type="button"
                  onClick={handleExportAuditGoogleSheets}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    width: "100%",
                    padding: "8px 10px",
                    border: "none",
                    borderRadius: "6px",
                    background: "transparent",
                    textAlign: "left",
                    fontSize: "12.5px",
                    fontWeight: 600,
                    color: "#0B2247",
                    cursor: "pointer",
                  }}
                >
                  <FileSpreadsheet size={14} color="#15803d" />
                  <span>Google Sheets (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportAuditCsv}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    width: "100%",
                    padding: "8px 10px",
                    border: "none",
                    borderRadius: "6px",
                    background: "transparent",
                    textAlign: "left",
                    fontSize: "12.5px",
                    fontWeight: 600,
                    color: "#0B2247",
                    cursor: "pointer",
                  }}
                >
                  <FileText size={14} color="#2c5e3f" />
                  <span>Clean CSV Log</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4 Executive KPI Cards matching Reports & Analytics */}
      <div
        className="ecm2-kpi-row"
        style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", marginBottom: 0 }}
      >
        <button
          type="button"
          className={`ecm2-kpi-card ${categoryFilter === "ALL" ? "active" : ""}`}
          onClick={() => setCategoryFilter("ALL")}
          style={{ textAlign: "left", cursor: "pointer" }}
        >
          <div className="ecm2-kpi-icon">
            <ShieldCheck size={18} />
          </div>
          <div>
            <div className="ecm2-kpi-label">Total Events</div>
            <div className="ecm2-kpi-val-line">
              <span className="ecm2-kpi-num">{counts.total}</span>
              <span className="ecm2-trend-pill" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 700 }}>
                All activity
              </span>
            </div>
          </div>
        </button>
        <button
          type="button"
          className={`ecm2-kpi-card ${categoryFilter === "reviews" ? "active" : ""}`}
          onClick={() => setCategoryFilter("reviews")}
          style={{ textAlign: "left", cursor: "pointer" }}
        >
          <div className="ecm2-kpi-icon">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="ecm2-kpi-label">Reviews &amp; Approvals</div>
            <div className="ecm2-kpi-val-line">
              <span className="ecm2-kpi-num">{counts.reviews}</span>
              <span className="ecm2-trend-pill" style={{ background: "#dcfce7", color: "#15803d", fontWeight: 700 }}>
                Certificates
              </span>
            </div>
          </div>
        </button>
        <button
          type="button"
          className={`ecm2-kpi-card ${categoryFilter === "emails" ? "active" : ""}`}
          onClick={() => setCategoryFilter("emails")}
          style={{ textAlign: "left", cursor: "pointer", background: "#fffbeb", borderColor: "#fde68a" }}
        >
          <div className="ecm2-kpi-icon" style={{ background: "#fef3c7", color: "#b45309", borderColor: "#fcd34d" }}>
            <Mail size={18} />
          </div>
          <div>
            <div className="ecm2-kpi-label" style={{ color: "#78350f" }}>Emails &amp; Reminders</div>
            <div className="ecm2-kpi-val-line">
              <span className="ecm2-kpi-num" style={{ color: "#78350f" }}>{counts.emails}</span>
              <span className="ecm2-trend-pill" style={{ background: "#fef3c7", color: "#92400e", fontWeight: 700 }}>
                Sent &amp; scheduled
              </span>
            </div>
          </div>
        </button>
        <button
          type="button"
          className={`ecm2-kpi-card ${categoryFilter === "customers" || categoryFilter === "settings" ? "active" : ""}`}
          onClick={() => setCategoryFilter(categoryFilter === "customers" ? "settings" : "customers")}
          style={{ textAlign: "left", cursor: "pointer" }}
        >
          <div className="ecm2-kpi-icon">
            <Users size={18} />
          </div>
          <div>
            <div className="ecm2-kpi-label">Customers &amp; Settings</div>
            <div className="ecm2-kpi-val-line">
              <span className="ecm2-kpi-num">{counts.customers + counts.settings}</span>
              <span className="ecm2-trend-pill" style={{ background: "#e8f0e8", color: "#2c5e3f", fontWeight: 700 }}>
                {counts.customers} customers · {counts.settings} settings
              </span>
            </div>
          </div>
        </button>
      </div>

      <section className="ecm2-card" style={{ overflow: "hidden" }}>
        <div
          style={{
            background: "#0B2247",
            color: "#ffffff",
            padding: "9px 14px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <h2 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#ffffff" }}>
            Activity History ({filteredEvents.length}
            {filteredEvents.length !== ws.auditEvents.length ? ` of ${ws.auditEvents.length}` : ""})
          </h2>
          <div className="ecm2-set-interval-pill">
            {(
              [
                { id: "ALL", label: "All" },
                { id: "reviews", label: "Reviews" },
                { id: "emails", label: "Emails" },
                { id: "customers", label: "Customers" },
                { id: "settings", label: "Settings" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`ecm2-set-interval-btn ${categoryFilter === tab.id ? "active" : ""}`}
                onClick={() => setCategoryFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
        <div className="ecm2-table-toolbar">
          <div className="ecm2-table-search">
            <Search
              size={13}
              style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#64748b" }}
            />
            <input
              type="text"
              placeholder="Search by team member, action, customer, or details..."
              value={auditSearch}
              onChange={(e) => setAuditSearch(e.target.value)}
            />
          </div>
        </div>
        <div className="ecm2-table-wrap">
          {filteredEvents.length === 0 ? (
            <div style={{ padding: "28px", textAlign: "center", color: "#64748b", fontSize: "13px" }}>
              {ws.auditEvents.length === 0
                ? "No audit events recorded yet."
                : "No audit events match your current filters."}
            </div>
          ) : (
            <table className="ecm2-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Category</th>
                  <th>Action</th>
                  <th>Team Member</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {filteredEvents.map((ev) => {
                  const meta = formatAuditAction(ev.action);
                  const catBadge = categoryBadgeStyle(meta.category);
                  const cleanActor = formatAuditActor(ev.actor);
                  const cleanDetails = formatAuditDetails(ev.action, ev.details);
                  return (
                    <tr key={ev.id}>
                      <td style={{ whiteSpace: "nowrap", color: "#475569", fontSize: "12px" }}>
                        {formatFriendlyDateTime(ev.createdAt) || fmtShortTime(ev.createdAt)}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span
                          style={{
                            display: "inline-block",
                            padding: "2px 8px",
                            borderRadius: "999px",
                            fontSize: "11px",
                            fontWeight: 700,
                            background: catBadge.bg,
                            color: catBadge.fg,
                            border: `1px solid ${catBadge.bd}`,
                          }}
                        >
                          {catBadge.label}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <span className={`ecm2-status-pill ${meta.tone}`}>{meta.label}</span>
                      </td>
                      <td style={{ fontWeight: 700, color: "#091d42", whiteSpace: "nowrap" }}>{cleanActor}</td>
                      <td style={{ color: "#1e293b", lineHeight: 1.45 }}>{cleanDetails}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
