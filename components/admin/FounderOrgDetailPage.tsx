"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileCheck2,
  Globe,
  KeyRound,
  Mail,
  MessageSquare,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react";
import { FounderDangerConfirmModal } from "@/components/admin/FounderDangerConfirmModal";
import { FounderConfirmModal } from "@/components/admin/FounderConfirmModal";
import { FounderPaginationBar } from "@/components/admin/FounderPaginationBar";
import { clampPageIndex } from "@/lib/admin/founderPagination";
import {
  resolveCustomerConfirmTarget,
  resolveOrgConfirmTarget,
} from "@/lib/admin/founderConfirmGuard";

export type PlanTier = "starter" | "growth" | "firm";
export type SubStatus =
  | "active"
  | "trialing"
  | "pending_payment"
  | "on_hold"
  | "cancelled"
  | "expired";

export interface FounderOrgTeamMember {
  id: string;
  name: string;
  email: string;
  role: "owner" | "reviewer" | "operator" | "viewer";
  status: "active" | "invited";
  addedAt: string;
}

export interface FounderOrgCustomer {
  id: string;
  customerCode: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  stateCode: string;
  status: string;
  createdAt: string;
}

export interface FounderOrg {
  id: string;
  ownerUserId: string | null;
  companyName: string;
  replyToEmail: string;
  planTier: PlanTier;
  planLabel: string;
  maxCerts: number;
  maxSeats: number;
  customMaxCerts?: number | null;
  customMaxSeats?: number | null;
  healthScore?: number;
  healthBand?: "healthy" | "watch" | "at_risk";
  upgradeReady?: boolean;
  healthReasons?: string[];
  subscriptionStatus: SubStatus;
  billingInterval: "monthly" | "annual";
  isComp: boolean;
  mrr: number;
  dodoCustomerId: string | null;
  dodoSubscriptionId: string | null;
  currentPeriodEnd: string | null;
  trialEndsAt?: string | null;
  onHoldSince?: string | null;
  cancelAtPeriodEnd?: boolean;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  paymentMethodSummary?: string | null;
  reminderDays: number[];
  autoRemindersEnabled: boolean;
  nexusStates: string[];
  customDomain: { domain?: string; status?: string; fromAddress?: string } | null;
  founderNote: string;
  createdAt: string;
  lastSignInAt: string | null;
  emailConfirmedAt: string | null;
  customerCount: number;
  certificateCount: number;
  storageBytes: number;
  statusCounts: {
    valid: number;
    pending_review: number;
    expiring_soon: number;
    expired: number;
    needs_fix: number;
    missing: number;
  };
  teamCount: number;
  emailCount: number;
  teamMembers: FounderOrgTeamMember[];
  customers: FounderOrgCustomer[];
}

export interface FounderCertItem {
  id: string;
  orgId: string;
  orgName: string;
  customerId: string;
  buyerLegalName: string;
  stateCode: string;
  formNumber: string;
  fileName: string;
  filePath: string;
  fileSizeBytes: number;
  taxId: string;
  reviewStatus: string;
  validationScore: number;
  expirationDate: string | null;
  uploadedAt: string;
}

export interface FounderEmailLogItem {
  id: string;
  orgId: string;
  orgName: string;
  recipientEmail: string;
  recipientCompany: string;
  emailType: string;
  subject: string;
  deliveryStatus: string;
  sentAt: string;
}

export interface FounderAuditItem {
  id: string;
  orgId: string;
  orgName: string;
  actor: string;
  action: string;
  details: string;
  createdAt: string;
}

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function fmtBytes(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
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

function Pill({ status, extra }: { status: string; extra?: string }) {
  const m = STATUS_META[status] || { tone: "tone-neutral", label: status };
  return (
    <span className={`stc-adm-pill ${m.tone}`}>
      {m.label}
      {extra ? ` (${extra})` : ""}
    </span>
  );
}

export function FounderOrgDetailPage({
  org,
  certificates,
  emailLogs,
  auditEvents,
  busyAction,
  onBack,
  onRunAction,
  onViewCertPdf,
  onOpenEmailModal,
  onOpenSupport,
  onViewAsCustomer,
  onLoadMoreCustomers,
  loadingMoreCustomers = false,
  onDeleted,
}: {
  org: FounderOrg;
  certificates: FounderCertItem[];
  emailLogs: FounderEmailLogItem[];
  auditEvents: FounderAuditItem[];
  busyAction: boolean;
  onBack: () => void;
  onRunAction: (payload: Record<string, unknown>, successMsg: string) => Promise<boolean>;
  onViewCertPdf: (filePath: string) => Promise<void>;
  onOpenEmailModal: (recipients: Array<{ email: string; name?: string }>) => void;
  onOpenSupport: () => void;
  onViewAsCustomer?: () => void;
  onLoadMoreCustomers?: (orgId: string) => Promise<void>;
  loadingMoreCustomers?: boolean;
  onDeleted: () => void;
}) {
  const [tab, setTab] = useState<
    "plan" | "customers" | "team" | "emails" | "audit" | "company"
  >("plan");
  const [customerSearch, setCustomerSearch] = useState("");
  const [customersPage, setCustomersPage] = useState(1);
  const [pendingConfirm, setPendingConfirm] = useState<{
    tone: "danger" | "warn" | "primary";
    title: string;
    description: string;
    confirmButtonLabel: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [pendingDanger, setPendingDanger] = useState<
    | null
    | { kind: "clear_org_data" }
    | { kind: "delete_org" }
    | { kind: "delete_customer"; customer: FounderOrgCustomer }
  >(null);

  // Plan & Limits form state
  const [editPlan, setEditPlan] = useState<PlanTier>(org.planTier);
  const [editStatus, setEditStatus] = useState<SubStatus>(org.subscriptionStatus);
  const [editInterval, setEditInterval] = useState<"monthly" | "annual">(org.billingInterval);
  const [editPeriodEnd, setEditPeriodEnd] = useState(
    org.currentPeriodEnd ? org.currentPeriodEnd.slice(0, 10) : ""
  );
  const [editIsComp, setEditIsComp] = useState(org.isComp);
  const [editFounderNote, setEditFounderNote] = useState(org.founderNote || "");
  const [editCustomCerts, setEditCustomCerts] = useState(
    org.customMaxCerts ? String(org.customMaxCerts) : ""
  );
  const [editCustomSeats, setEditCustomSeats] = useState(
    org.customMaxSeats ? String(org.customMaxSeats) : ""
  );

  // Company profile state
  const [editCompanyName, setEditCompanyName] = useState(org.companyName);
  const [editAutoReminders, setEditAutoReminders] = useState(org.autoRemindersEnabled);
  const [editNexusText, setEditNexusText] = useState((org.nexusStates || []).join(", "));

  const orgFormSnapshotKey = useMemo(
    () =>
      JSON.stringify([
        org.id,
        org.planTier,
        org.subscriptionStatus,
        org.billingInterval,
        org.currentPeriodEnd ? org.currentPeriodEnd.slice(0, 10) : "",
        org.isComp,
        org.founderNote || "",
        org.customMaxCerts ?? null,
        org.customMaxSeats ?? null,
        org.companyName,
        org.autoRemindersEnabled,
        org.nexusStates || [],
      ]),
    [
      org.id,
      org.planTier,
      org.subscriptionStatus,
      org.billingInterval,
      org.currentPeriodEnd,
      org.isComp,
      org.founderNote,
      org.customMaxCerts,
      org.customMaxSeats,
      org.companyName,
      org.autoRemindersEnabled,
      org.nexusStates,
    ]
  );
  const lastSyncedSnapshotRef = useRef<string>(orgFormSnapshotKey);

  useEffect(() => {
    if (lastSyncedSnapshotRef.current === orgFormSnapshotKey) return;
    lastSyncedSnapshotRef.current = orgFormSnapshotKey;
    setEditPlan(org.planTier);
    setEditStatus(org.subscriptionStatus);
    setEditInterval(org.billingInterval);
    setEditPeriodEnd(org.currentPeriodEnd ? org.currentPeriodEnd.slice(0, 10) : "");
    setEditIsComp(org.isComp);
    setEditFounderNote(org.founderNote || "");
    setEditCustomCerts(org.customMaxCerts ? String(org.customMaxCerts) : "");
    setEditCustomSeats(org.customMaxSeats ? String(org.customMaxSeats) : "");
    setEditCompanyName(org.companyName);
    setEditAutoReminders(org.autoRemindersEnabled);
    setEditNexusText((org.nexusStates || []).join(", "));
  }, [org, orgFormSnapshotKey]);

  const orgCerts = useMemo(
    () => certificates.filter((c) => c.orgId === org.id),
    [certificates, org.id]
  );
  const orgEmails = useMemo(
    () => emailLogs.filter((e) => e.orgId === org.id),
    [emailLogs, org.id]
  );
  const orgAudits = useMemo(
    () => auditEvents.filter((a) => a.orgId === org.id),
    [auditEvents, org.id]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return org.customers;
    return org.customers.filter(
      (c) =>
        c.companyName.toLowerCase().includes(q) ||
        c.contactEmail.toLowerCase().includes(q) ||
        c.stateCode.toLowerCase().includes(q)
    );
  }, [org.customers, customerSearch]);

  const CUSTOMERS_PAGE_SIZE = 50;
  const safeCustomersPage = clampPageIndex(customersPage, filteredCustomers.length, CUSTOMERS_PAGE_SIZE);
  const pagedCustomers = useMemo(() => {
    const start = (safeCustomersPage - 1) * CUSTOMERS_PAGE_SIZE;
    return filteredCustomers.slice(start, start + CUSTOMERS_PAGE_SIZE);
  }, [filteredCustomers, safeCustomersPage]);

  const isUnlimitedCerts = !org.customMaxCerts && org.maxCerts >= 999999;
  const isUnlimitedSeats = !org.customMaxSeats && org.maxSeats >= 999;
  const certUsagePct = isUnlimitedCerts
    ? 12
    : Math.min(100, Math.round((org.customerCount / Math.max(1, org.maxCerts)) * 100));
  const seatUsagePct = isUnlimitedSeats
    ? 12
    : Math.min(100, Math.round((org.teamCount / Math.max(1, org.maxSeats)) * 100));

  const healthScore = org.healthScore ?? 70;
  const healthBand = org.healthBand ?? "healthy";
  const healthTone =
    healthBand === "healthy" ? "tone-green" : healthBand === "watch" ? "tone-amber" : "tone-red";
  const healthLabel =
    healthBand === "healthy" ? "Healthy" : healthBand === "watch" ? "Needs Attention" : "At Risk";

  return (
    <div className="stc-c360-wrap">
      {/* Top Breadcrumb + Action Bar */}
      <div className="stc-c360-head">
        <div className="stc-c360-head-left">
          <button type="button" className="stc-adm-btn-secondary stc-adm-btn-sm" onClick={onBack}>
            <ArrowLeft size={13} /> All Accounts
          </button>

          <div className="stc-c360-title-row">
            <h1 className="stc-adm-h1">{org.companyName}</h1>
            <Pill status={org.subscriptionStatus} extra={org.isComp ? "Comp" : undefined} />
            <span className={`stc-adm-pill ${healthTone}`}>
              {healthLabel} · {healthScore}/100
            </span>
            {org.upgradeReady && (
              <span className="stc-adm-pill tone-terra">
                <TrendingUp size={11} /> Upgrade Ready
              </span>
            )}
          </div>
          <div className="stc-adm-sub">
            {org.replyToEmail} · Joined {fmtDate(org.createdAt)} · Last sign-in{" "}
            {fmtDate(org.lastSignInAt)}
          </div>
        </div>

        <div className="stc-c360-head-actions">
          <button
            type="button"
            className="stc-adm-btn-secondary"
            onClick={() =>
              onOpenEmailModal([{ email: org.replyToEmail, name: org.companyName }])
            }
          >
            <Mail size={13} /> Email Owner
          </button>
          <button type="button" className="stc-adm-btn-secondary" onClick={onOpenSupport}>
            <MessageSquare size={13} /> Support Desk
          </button>
          {onViewAsCustomer && (
            <button type="button" className="stc-adm-btn-secondary" onClick={onViewAsCustomer}>
              <Eye size={13} /> View as Customer
            </button>
          )}
          <button
            type="button"
            disabled={busyAction}
            className="stc-adm-btn-primary"
            onClick={() => {
              const dt = new Date(Date.now() + 14 * 86400000).toISOString();
              void onRunAction(
                {
                  action: "update_subscription",
                  orgId: org.id,
                  subscriptionStatus: "trialing",
                  currentPeriodEnd: dt,
                },
                `Extended ${org.companyName}'s trial by 14 days.`
              );
            }}
          >
            +14d Trial
          </button>
        </div>
      </div>

      {/* Health Signals Strip (only if there are actionable notes) */}
      {org.healthReasons && org.healthReasons.length > 0 && (
        <div className="stc-c360-signals">
          <strong>Health signals:</strong>
          {org.healthReasons.map((r) => (
            <span key={r} className="stc-adm-pill tone-sage">
              {r}
            </span>
          ))}
        </div>
      )}

      {/* 4-Card Live Metric Strip */}
      <div className="stc-c360-kpi-row">
        <div className="stc-adm-kpi-tile">
          <div className="stc-adm-kpi-top">
            <span>Plan &amp; Monthly Value</span>
            <Building2 size={14} color="#5b685c" />
          </div>
          <div className="stc-adm-kpi-val">
            {org.isComp ? "$0" : `$${org.mrr}`}
            <span style={{ fontSize: 12, fontWeight: 600, color: "#5b685c", marginLeft: 5 }}>
              /mo
            </span>
          </div>
          <div className="stc-adm-kpi-sub">
            {org.planLabel} ({org.billingInterval}) · Renews {fmtDate(org.currentPeriodEnd)}
          </div>
        </div>

        <div className="stc-adm-kpi-tile">
          <div className="stc-adm-kpi-top">
            <span>Customer &amp; Cert Limit</span>
            <FileCheck2 size={14} color="#5b685c" />
          </div>
          <div className="stc-adm-kpi-val">
            {org.customerCount}
            <span style={{ fontSize: 13, fontWeight: 600, color: "#5b685c", marginLeft: 4 }}>
              / {isUnlimitedCerts ? "Unlimited" : org.maxCerts.toLocaleString()}
            </span>
          </div>
          <div className="stc-adm-progress-track">
            <div
              className="stc-adm-progress-fill"
              style={{
                width: `${certUsagePct}%`,
                background: certUsagePct >= 80 ? "#c96b4b" : "#17231d",
              }}
            />
          </div>
          <div className="stc-adm-kpi-sub">
            {org.certificateCount} PDFs · {fmtBytes(org.storageBytes)}
            {org.customMaxCerts ? " · Custom limit" : ""}
          </div>
        </div>

        <div className="stc-adm-kpi-tile">
          <div className="stc-adm-kpi-top">
            <span>Team Seats</span>
            <Users size={14} color="#5b685c" />
          </div>
          <div className="stc-adm-kpi-val">
            {org.teamCount}
            <span style={{ fontSize: 13, fontWeight: 600, color: "#5b685c", marginLeft: 4 }}>
              / {isUnlimitedSeats ? "Unlimited" : org.maxSeats.toLocaleString()}
            </span>
          </div>
          <div className="stc-adm-progress-track">
            <div
              className="stc-adm-progress-fill"
              style={{ width: `${seatUsagePct}%`, background: "#17231d" }}
            />
          </div>
          <div className="stc-adm-kpi-sub">
            Email {org.emailConfirmedAt ? "confirmed" : "not confirmed yet"}
            {org.customMaxSeats ? " · Custom limit" : ""}
          </div>
        </div>

        <div className="stc-adm-kpi-tile">
          <div className="stc-adm-kpi-top">
            <span>Compliance Health</span>
            <ShieldCheck size={14} color="#5b685c" />
          </div>
          <div className="stc-adm-kpi-val">{org.statusCounts.valid} valid</div>
          <div className="stc-adm-kpi-sub">
            {org.statusCounts.pending_review} pending · {org.statusCounts.expiring_soon} expiring ·{" "}
            {org.statusCounts.missing} missing
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div className="stc-c360-tabs">
        {(
          [
            { id: "plan", label: "Plan & Custom Limits", icon: Sliders },
            {
              id: "customers",
              label: `Customers & Certs (${org.customerCount})`,
              icon: FileCheck2,
            },
            { id: "team", label: `Team & Logins (${org.teamMembers.length})`, icon: Users },
            { id: "emails", label: `Emails Sent (${orgEmails.length})`, icon: Mail },
            { id: "audit", label: `Activity Log (${orgAudits.length})`, icon: Activity },
            { id: "company", label: "Company & Danger Zone", icon: Building2 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`stc-c360-tab ${tab === t.id ? "active" : ""}`}
            >
              <Icon size={13} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLAN, BILLING & CUSTOM LIMITS */}
      {tab === "plan" && (
        <div className="stc-c360-2col">
          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">Subscription &amp; Billing Controls</span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-approve"
                  onClick={() => {
                    const dt = new Date(Date.now() + 365 * 86400000).toISOString();
                    void onRunAction(
                      {
                        action: "update_subscription",
                        orgId: org.id,
                        planTier: "firm",
                        subscriptionStatus: "active",
                        billingInterval: "annual",
                        currentPeriodEnd: dt,
                        isComp: true,
                      },
                      `Granted 1-year free CPA/Firm comp access to ${org.companyName}.`
                    );
                  }}
                >
                  Grant 1yr Free Comp
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-danger-soft"
                  onClick={() =>
                    void onRunAction(
                      {
                        action: "update_subscription",
                        orgId: org.id,
                        subscriptionStatus: "on_hold",
                      },
                      `Placed ${org.companyName} on hold.`
                    )
                  }
                >
                  Put on Hold
                </button>
              </div>
            </div>

            <div className="stc-adm-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {org.dodoSubscriptionId && (
                <div className="stc-adm-alert-warn">
                  <strong>Linked to Dodo Payments:</strong> Subscription{" "}
                  <span className="stc-adm-mono">{org.dodoSubscriptionId}</span>. Changes saved here
                  update your database right away; update Dodo Payments as well if you change billing
                  permanently.
                </div>
              )}

              <div className="stc-adm-form-2col">
                <div className="stc-adm-field">
                  <label className="stc-adm-label">Plan tier</label>
                  <select
                    className="stc-adm-select"
                    value={editPlan}
                    onChange={(e) => setEditPlan(e.target.value as PlanTier)}
                  >
                    <option value="starter">Starter ($29/mo · 100 certs)</option>
                    <option value="growth">Growth ($79/mo · 500 certs)</option>
                    <option value="firm">CPA / Firm ($149/mo · Unlimited)</option>
                  </select>
                </div>

                <div className="stc-adm-field">
                  <label className="stc-adm-label">Subscription status</label>
                  <select
                    className="stc-adm-select"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as SubStatus)}
                  >
                    <option value="active">Active</option>
                    <option value="trialing">Trialing</option>
                    <option value="pending_payment">Pending payment</option>
                    <option value="on_hold">On hold (Suspended)</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>

                <div className="stc-adm-field">
                  <label className="stc-adm-label">Billing cycle</label>
                  <select
                    className="stc-adm-select"
                    value={editInterval}
                    onChange={(e) => setEditInterval(e.target.value as "monthly" | "annual")}
                  >
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual</option>
                  </select>
                </div>

                <div className="stc-adm-field">
                  <label className="stc-adm-label">Renewal / trial end date</label>
                  <input
                    type="date"
                    className="stc-adm-input"
                    value={editPeriodEnd}
                    onChange={(e) => setEditPeriodEnd(e.target.value)}
                  />
                </div>
              </div>

              <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={editIsComp}
                  onChange={(e) => setEditIsComp(e.target.checked)}
                />
                Free / comp account (exclude from monthly revenue)
              </label>

              <div className="stc-adm-field">
                <label className="stc-adm-label">Private founder note</label>
                <textarea
                  rows={3}
                  className="stc-adm-textarea"
                  value={editFounderNote}
                  onChange={(e) => setEditFounderNote(e.target.value)}
                  placeholder="Internal notes about this customer, custom deal, or follow-ups…"
                />
              </div>

              <div>
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-primary"
                  onClick={() =>
                    void onRunAction(
                      {
                        action: "update_subscription",
                        orgId: org.id,
                        planTier: editPlan,
                        subscriptionStatus: editStatus,
                        billingInterval: editInterval,
                        currentPeriodEnd: editPeriodEnd
                          ? new Date(`${editPeriodEnd}T23:59:59Z`).toISOString()
                          : null,
                        isComp: editIsComp,
                        founderNote: editFounderNote,
                      },
                      `Saved subscription changes for ${org.companyName}.`
                    )
                  }
                >
                  <CheckCircle2 size={14} /> Save subscription changes
                </button>
              </div>
            </div>
          </div>

          {/* Right Card: Custom Limit Overrides */}
          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">
                <Sliders size={14} /> Custom Plan Limit Overrides
              </span>
            </div>
            <div className="stc-adm-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <p style={{ margin: 0, fontSize: 12.5, color: "#5b685c", lineHeight: 1.5 }}>
                Give this company extra certificate or team seat capacity without changing their
                billing tier. Leave blank to use the standard {org.planLabel} plan limits.
              </p>

              <div className="stc-adm-field">
                <label className="stc-adm-label">Custom max certificates / customers</label>
                <input
                  type="number"
                  min={1}
                  max={100000}
                  className="stc-adm-input"
                  value={editCustomCerts}
                  onChange={(e) => setEditCustomCerts(e.target.value)}
                  placeholder="Leave blank for plan default"
                />
              </div>

              <div className="stc-adm-field">
                <label className="stc-adm-label">Custom max team seats</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  className="stc-adm-input"
                  value={editCustomSeats}
                  onChange={(e) => setEditCustomSeats(e.target.value)}
                  placeholder="Leave blank for plan default"
                />
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-primary"
                  onClick={() =>
                    void onRunAction(
                      {
                        action: "update_custom_limits",
                        orgId: org.id,
                        customMaxCerts: editCustomCerts.trim() ? Number(editCustomCerts) : null,
                        customMaxSeats: editCustomSeats.trim() ? Number(editCustomSeats) : null,
                      },
                      `Saved custom limits for ${org.companyName}.`
                    )
                  }
                >
                  Save custom limits
                </button>
                {(org.customMaxCerts || org.customMaxSeats) && (
                  <button
                    type="button"
                    disabled={busyAction}
                    className="stc-adm-btn-secondary"
                    onClick={() => {
                      setEditCustomCerts("");
                      setEditCustomSeats("");
                      void onRunAction(
                        {
                          action: "update_custom_limits",
                          orgId: org.id,
                          customMaxCerts: null,
                          customMaxSeats: null,
                        },
                        `Reset ${org.companyName} back to standard plan limits.`
                      );
                    }}
                  >
                    Reset to plan defaults
                  </button>
                )}
              </div>

              {org.customDomain?.domain && (
                <div className="stc-adm-list-row" style={{ marginTop: 6 }}>
                  <div>
                    <div style={{ fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Globe size={13} /> Custom Sending Domain
                    </div>
                    <div className="stc-adm-mono" style={{ color: "#5b685c", marginTop: 2 }}>
                      {org.customDomain.domain}
                    </div>
                  </div>
                  <Pill status={org.customDomain.status || "pending"} />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOMERS & CERTIFICATES */}
      {tab === "customers" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">
                Buyers / Customers ({filteredCustomers.length})
              </span>
              <div className="stc-adm-search-wrap" style={{ maxWidth: 260 }}>
                <Search size={13} className="stc-adm-search-ico" />
                <input
                  value={customerSearch}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    setCustomersPage(1);
                  }}
                  placeholder="Search buyer, email, or state…"
                  className="stc-adm-search-input"
                />
              </div>
            </div>
            <div className="stc-adm-table-wrap">
              <table className="stc-adm-table">
                <thead>
                  <tr>
                    <th>Buyer Company</th>
                    <th>Contact</th>
                    <th>State</th>
                    <th>Status</th>
                    <th>Added</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedCustomers.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: 20, color: "#5b685c" }}>
                        No customers in this account yet.
                      </td>
                    </tr>
                  ) : (
                    pagedCustomers.map((c) => (
                      <tr key={c.id}>
                        <td style={{ fontWeight: 700 }}>{c.companyName}</td>
                        <td>
                          <div>{c.contactName || "—"}</div>
                          <div style={{ fontSize: 11.5, color: "#5b685c" }}>{c.contactEmail}</div>
                        </td>
                        <td>
                          <strong>{c.stateCode}</strong>
                        </td>
                        <td>
                          <Pill status={c.status} />
                        </td>
                        <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                          {fmtDate(c.createdAt)}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            disabled={busyAction}
                            className="stc-adm-btn-danger-soft"
                            onClick={() => setPendingDanger({ kind: "delete_customer", customer: c })}
                          >
                            <Trash2 size={12} /> Remove
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <FounderPaginationBar
              page={safeCustomersPage}
              pageSize={CUSTOMERS_PAGE_SIZE}
              totalFiltered={filteredCustomers.length}
              loadedCount={org.customers.length}
              serverTotal={org.customerCount}
              itemLabel="buyers"
              loadingMore={loadingMoreCustomers}
              onPageChange={setCustomersPage}
              onLoadMore={onLoadMoreCustomers ? () => void onLoadMoreCustomers(org.id) : undefined}
            />
          </div>

          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">
                Uploaded Certificates ({orgCerts.length})
              </span>
            </div>
            <div className="stc-adm-table-wrap">
              <table className="stc-adm-table">
                <thead>
                  <tr>
                    <th>Buyer &amp; File</th>
                    <th>State &amp; Form</th>
                    <th>Tax ID</th>
                    <th>Status</th>
                    <th>Uploaded</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {orgCerts.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: 20, color: "#5b685c" }}>
                        No certificates uploaded by this company yet.
                      </td>
                    </tr>
                  ) : (
                    orgCerts.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <div style={{ fontWeight: 700 }}>{c.buyerLegalName || c.fileName}</div>
                          <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                            {fmtBytes(c.fileSizeBytes)}
                          </div>
                        </td>
                        <td>
                          <strong>{c.stateCode}</strong> {c.formNumber || "Certificate"}
                        </td>
                        <td className="stc-adm-mono">{c.taxId || "—"}</td>
                        <td>
                          <Pill status={c.reviewStatus} />
                        </td>
                        <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                          {fmtDate(c.uploadedAt)}
                        </td>
                        <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                          <div style={{ display: "inline-flex", gap: 5 }}>
                            <button
                              type="button"
                              className="stc-adm-btn-secondary stc-adm-btn-sm"
                              onClick={() => void onViewCertPdf(c.filePath)}
                            >
                              <ExternalLink size={11} /> PDF
                            </button>
                            {c.reviewStatus !== "approved" && (
                              <button
                                type="button"
                                disabled={busyAction}
                                className="stc-adm-btn-approve"
                                onClick={() =>
                                  void onRunAction(
                                    {
                                      action: "review_certificate",
                                      certId: c.id,
                                      customerId: c.customerId,
                                      orgId: org.id,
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
                                  void onRunAction(
                                    {
                                      action: "review_certificate",
                                      certId: c.id,
                                      customerId: c.customerId,
                                      orgId: org.id,
                                      decision: "rejected",
                                    },
                                    "Flagged certificate as needing revision."
                                  )
                                }
                              >
                                Reject
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TEAM & LOGINS */}
      {tab === "team" && (
        <div className="stc-c360-2col">
          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">
                <KeyRound size={14} /> Primary Owner Login
              </span>
              <Pill status={org.emailConfirmedAt ? "verified" : "pending"} />
            </div>
            <div className="stc-adm-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="stc-adm-list-row">
                <div>
                  <div style={{ fontWeight: 700 }}>{org.replyToEmail}</div>
                  <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                    Last sign-in: {fmtDate(org.lastSignInAt)} · Email confirmed:{" "}
                    {fmtDate(org.emailConfirmedAt)}
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {!org.emailConfirmedAt && org.ownerUserId && (
                  <button
                    type="button"
                    disabled={busyAction}
                    className="stc-adm-btn-approve"
                    onClick={() =>
                      void onRunAction(
                        {
                          action: "confirm_user_email",
                          userId: org.ownerUserId,
                          orgId: org.id,
                        },
                        `Confirmed login email for ${org.replyToEmail}.`
                      )
                    }
                  >
                    <CheckCircle2 size={13} /> Confirm Email Now
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-secondary"
                  onClick={() => {
                    setPendingConfirm({
                      tone: "primary",
                      title: "Send password reset",
                      description: `Send a password reset code and link to ${org.replyToEmail}?`,
                      confirmButtonLabel: "Send Reset Email",
                      onConfirm: async () => {
                        await onRunAction(
                          {
                            action: "send_password_reset",
                            email: org.replyToEmail,
                            orgId: org.id,
                          },
                          `Sent password reset email to ${org.replyToEmail}.`
                        );
                        setPendingConfirm(null);
                      },
                    });
                  }}
                >
                  <KeyRound size={13} /> Send Password Reset
                </button>
              </div>
            </div>
          </div>

          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">
                <Users size={14} /> Team Seats ({org.teamMembers.length})
              </span>
            </div>
            <div className="stc-adm-card-pad" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {org.teamMembers.length === 0 ? (
                <div style={{ color: "#5b685c" }}>Only the primary owner is on this account.</div>
              ) : (
                org.teamMembers.map((m) => (
                  <div key={m.id} className="stc-adm-list-row">
                    <div>
                      <div style={{ fontWeight: 700 }}>{m.name}</div>
                      <div style={{ fontSize: 11.5, color: "#5b685c" }}>{m.email}</div>
                    </div>
                    <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                      <select
                        value={m.role}
                        disabled={busyAction}
                        className="stc-adm-filter-select"
                        style={{ padding: "4px 8px", fontSize: 11.5 }}
                        onChange={(e) =>
                          void onRunAction(
                            {
                              action: "update_team_role",
                              orgId: org.id,
                              memberId: m.id,
                              role: e.target.value,
                            },
                            `Updated role for ${m.email}.`
                          )
                        }
                      >
                        <option value="owner">Owner</option>
                        <option value="reviewer">Reviewer</option>
                        <option value="operator">Operator</option>
                        <option value="viewer">Viewer</option>
                      </select>
                      <button
                        type="button"
                        className="stc-adm-btn-ghost stc-adm-btn-sm"
                        style={{ color: "#9e2f1e" }}
                        onClick={() => {
                          setPendingConfirm({
                            tone: "danger",
                            title: "Remove team member",
                            description: `Remove ${m.email} from ${org.companyName}? They will lose access to this workspace right away.`,
                            confirmButtonLabel: "Remove Member",
                            onConfirm: async () => {
                              await onRunAction(
                                {
                                  action: "remove_team_member",
                                  orgId: org.id,
                                  memberId: m.id,
                                },
                                `Removed ${m.email}.`
                              );
                              setPendingConfirm(null);
                            },
                          });
                        }}
                      >
                        <XCircle size={15} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: EMAILS SENT */}
      {tab === "emails" && (
        <div className="stc-adm-card">
          <div className="stc-adm-card-head">
            <span className="stc-adm-card-title">Outgoing Emails ({orgEmails.length})</span>
            <button
              type="button"
              className="stc-adm-btn-secondary stc-adm-btn-sm"
              onClick={() =>
                onOpenEmailModal([{ email: org.replyToEmail, name: org.companyName }])
              }
            >
              <Mail size={12} /> Email Owner
            </button>
          </div>
          <div className="stc-adm-table-wrap">
            <table className="stc-adm-table">
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Sent</th>
                </tr>
              </thead>
              <tbody>
                {orgEmails.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: "center", padding: 20, color: "#5b685c" }}>
                      No outgoing certificate emails logged for this company yet.
                    </td>
                  </tr>
                ) : (
                  orgEmails.map((e) => (
                    <tr key={e.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{e.recipientCompany}</div>
                        <div style={{ fontSize: 11.5, color: "#5b685c" }}>{e.recipientEmail}</div>
                      </td>
                      <td>{e.subject}</td>
                      <td>
                        <Pill status={e.deliveryStatus} />
                      </td>
                      <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                        {fmtDate(e.sentAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: ACTIVITY LOG */}
      {tab === "audit" && (
        <div className="stc-adm-card">
          <div className="stc-adm-card-head">
            <span className="stc-adm-card-title">Account Activity Log ({orgAudits.length})</span>
          </div>
          <div className="stc-adm-table-wrap">
            <table className="stc-adm-table">
              <tbody>
                {orgAudits.length === 0 ? (
                  <tr>
                    <td style={{ textAlign: "center", padding: 20, color: "#5b685c" }}>
                      No activity logged for this account yet.
                    </td>
                  </tr>
                ) : (
                  orgAudits.map((a) => (
                    <tr key={a.id}>
                      <td
                        className="stc-adm-num"
                        style={{ whiteSpace: "nowrap", color: "#5b685c", width: 120 }}
                      >
                        {fmtDate(a.createdAt)}
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: "#17231d" }}>{a.action}</div>
                        <div style={{ fontSize: 12, color: "#2b3a30" }}>{a.details}</div>
                        <div style={{ fontSize: 11, color: "#5b685c" }}>{a.actor}</div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: COMPANY PROFILE & DANGER ZONE */}
      {tab === "company" && (
        <div className="stc-c360-2col">
          <div className="stc-adm-card">
            <div className="stc-adm-card-head">
              <span className="stc-adm-card-title">Company Profile Settings</span>
            </div>
            <div className="stc-adm-card-pad" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="stc-adm-field">
                <label className="stc-adm-label">Company name</label>
                <input
                  className="stc-adm-input"
                  value={editCompanyName}
                  onChange={(e) => setEditCompanyName(e.target.value)}
                />
              </div>
              <div className="stc-adm-field">
                <label className="stc-adm-label">
                  Active nexus states (comma-separated, e.g. CA, CO, TX, NY)
                </label>
                <input
                  className="stc-adm-input"
                  value={editNexusText}
                  onChange={(e) => setEditNexusText(e.target.value)}
                />
              </div>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={editAutoReminders}
                  onChange={(e) => setEditAutoReminders(e.target.checked)}
                />
                Auto-renewal reminders enabled
              </label>
              <div>
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-primary"
                  onClick={() =>
                    void onRunAction(
                      {
                        action: "update_org_profile",
                        orgId: org.id,
                        companyName: editCompanyName,
                        autoRemindersEnabled: editAutoReminders,
                        nexusStates: editNexusText
                          .split(",")
                          .map((s) => s.trim().toUpperCase())
                          .filter(Boolean),
                      },
                      `Saved company profile for ${editCompanyName}.`
                    )
                  }
                >
                  Save company profile
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="stc-adm-danger-box">
              <div style={{ fontWeight: 700, color: "#8f361d" }}>
                Clear all customers, certificates, and logs
              </div>
              <div style={{ fontSize: 12, color: "#5b4238", lineHeight: 1.45 }}>
                Keeps the user&apos;s login and subscription active, but removes all buyers, uploaded
                PDFs, and email logs.
              </div>
              <div>
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-warn"
                  onClick={() => setPendingDanger({ kind: "clear_org_data" })}
                >
                  Clear account data
                </button>
              </div>
            </div>

            <div
              className="stc-adm-danger-box"
              style={{ background: "#fdf1ee", borderColor: "#ebbdb6" }}
            >
              <div style={{ fontWeight: 700, color: "#9a291a" }}>
                Delete organization permanently
              </div>
              <div style={{ fontSize: 12, color: "#683029", lineHeight: 1.45 }}>
                Permanently deletes this company, all of its data, and its sign-in login. This cannot
                be undone.
              </div>
              <div>
                <button
                  type="button"
                  disabled={busyAction}
                  className="stc-adm-btn-danger"
                  onClick={() => setPendingDanger({ kind: "delete_org" })}
                >
                  Delete organization &amp; login
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <FounderDangerConfirmModal
        open={pendingDanger?.kind === "clear_org_data"}
        tone="warn"
        title="Clear all account data?"
        description={`This permanently wipes all buyers, uploaded certificates, PDFs, and email logs for ${org.companyName}. Their login and subscription stay active.`}
        consequences={[
          `${org.customerCount} buyer record${org.customerCount === 1 ? "" : "s"} will be erased`,
          `${org.certificateCount} uploaded certificate PDF${org.certificateCount === 1 ? "" : "s"} will be removed from storage`,
          "All outgoing certificate email logs for this company will be deleted",
        ]}
        targetLabel="Type the company name to unlock"
        expectedText={resolveOrgConfirmTarget(org.companyName)}
        confirmButtonLabel="Clear account data"
        busy={busyAction}
        onCancel={() => setPendingDanger(null)}
        onConfirm={async (typedText) => {
          const ok = await onRunAction(
            { action: "clear_org_data", orgId: org.id, confirmText: typedText },
            `Cleared all data for ${org.companyName}.`
          );
          if (ok) setPendingDanger(null);
        }}
      />

      <FounderDangerConfirmModal
        open={pendingDanger?.kind === "delete_org"}
        tone="danger"
        title="Delete organization permanently?"
        description={`This permanently removes ${org.companyName} (${org.replyToEmail}), all stored data, and its sign-in login. This cannot be undone.`}
        consequences={[
          "The company profile and subscription record will be permanently deleted",
          `${org.customerCount} buyer${org.customerCount === 1 ? "" : "s"} and ${org.certificateCount} certificate PDF${org.certificateCount === 1 ? "" : "s"} will be destroyed`,
          `The owner login (${org.replyToEmail}) will be permanently deleted`,
        ]}
        targetLabel="Type the company name to unlock"
        expectedText={resolveOrgConfirmTarget(org.companyName)}
        confirmButtonLabel="Delete organization & login"
        busy={busyAction}
        onCancel={() => setPendingDanger(null)}
        onConfirm={async (typedText) => {
          const ok = await onRunAction(
            {
              action: "delete_org",
              orgId: org.id,
              deleteAuthUser: true,
              confirmText: typedText,
            },
            `Deleted ${org.companyName}.`
          );
          if (ok) {
            setPendingDanger(null);
            onDeleted();
          }
        }}
      />

      <FounderDangerConfirmModal
        open={pendingDanger?.kind === "delete_customer"}
        tone="danger"
        title="Remove buyer permanently?"
        description={
          pendingDanger?.kind === "delete_customer"
            ? `This permanently deletes buyer ${pendingDanger.customer.companyName || pendingDanger.customer.contactEmail} and any uploaded exemption certificates attached to them.`
            : ""
        }
        targetLabel="Type the buyer name to unlock"
        expectedText={
          pendingDanger?.kind === "delete_customer"
            ? resolveCustomerConfirmTarget(
                pendingDanger.customer.companyName,
                pendingDanger.customer.contactEmail,
                pendingDanger.customer.customerCode
              )
            : ""
        }
        confirmButtonLabel="Remove buyer"
        busy={busyAction}
        onCancel={() => setPendingDanger(null)}
        onConfirm={async (typedText) => {
          if (pendingDanger?.kind !== "delete_customer") return;
          const target = pendingDanger.customer;
          const ok = await onRunAction(
            {
              action: "delete_customer",
              orgId: org.id,
              customerId: target.id,
              confirmText: typedText,
            },
            `Deleted buyer ${target.companyName || target.contactEmail}.`
          );
          if (ok) setPendingDanger(null);
        }}
      />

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
