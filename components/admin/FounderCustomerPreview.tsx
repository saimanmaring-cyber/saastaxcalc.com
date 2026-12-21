"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileCheck2,
  Lock,
  Mail,
  MapPin,
  Search,
  ShieldAlert,
  Users,
} from "lucide-react";

interface PreviewOrg {
  id: string;
  companyName: string;
  replyToEmail: string;
  planTier: string;
  planLabel: string;
  subscriptionStatus: string;
  billingInterval: string;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  nexusStates: string[];
  autoRemindersEnabled: boolean;
  reminderDays: number[];
}

interface PreviewCustomer {
  id: string;
  customerCode: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  stateCode: string;
  status: string;
  createdAt: string;
  certificate: {
    id: string;
    formNumber: string;
    taxId: string;
    fileName: string;
    filePath: string;
    reviewStatus: string;
    expirationDate: string | null;
    uploadedAt: string;
  } | null;
}

interface PreviewTeamMember {
  id: string;
  name: string;
  email: string;
  role: string;
  status: string;
}

interface PreviewAuditEvent {
  id: string;
  actor: string;
  action: string;
  details: string;
  createdAt: string;
}

interface PreviewEmailLog {
  id: string;
  recipientEmail: string;
  recipientCompany: string;
  subject: string;
  deliveryStatus: string;
  sentAt: string;
}

interface PreviewPayload {
  org: PreviewOrg;
  customers: PreviewCustomer[];
  teamMembers: PreviewTeamMember[];
  auditEvents: PreviewAuditEvent[];
  emailLogs: PreviewEmailLog[];
}

const STATUS_META: Record<string, { tone: string; label: string }> = {
  valid: { tone: "tone-green", label: "Valid" },
  approved: { tone: "tone-green", label: "Approved" },
  expiring_soon: { tone: "tone-amber", label: "Expiring Soon" },
  pending_review: { tone: "tone-amber", label: "Pending Review" },
  expired: { tone: "tone-red", label: "Expired" },
  needs_fix: { tone: "tone-red", label: "Needs Fix" },
  missing: { tone: "tone-neutral", label: "Missing" },
  active: { tone: "tone-green", label: "Active" },
  trialing: { tone: "tone-sage", label: "Trialing" },
  on_hold: { tone: "tone-terra", label: "On Hold" },
  cancelled: { tone: "tone-red", label: "Cancelled" },
  delivered: { tone: "tone-green", label: "Delivered" },
  opened: { tone: "tone-sage", label: "Opened" },
  failed: { tone: "tone-red", label: "Failed" },
  sent: { tone: "tone-neutral", label: "Sent" },
};

function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function FounderCustomerPreview({
  orgId,
  onExit,
  onOpenOrg360,
  onViewCertPdf,
}: {
  orgId: string;
  onExit: () => void;
  onOpenOrg360: (orgId: string) => void;
  onViewCertPdf: (filePath: string) => Promise<void>;
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewPayload | null>(null);
  const [tab, setTab] = useState<"customers" | "team" | "emails" | "audit">("customers");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/admin/?scope=preview_org&orgId=${encodeURIComponent(orgId)}`, {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((j) => {
        if (!active) return;
        if (!j?.ok || !j.preview) {
          setError(j?.error || "Could not load customer workspace preview.");
        } else {
          setPreview(j.preview as PreviewPayload);
        }
      })
      .catch(() => {
        if (active) setError("Could not reach the server to load this customer view.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orgId]);

  const metrics = useMemo(() => {
    const list = preview?.customers || [];
    let valid = 0;
    let expiring = 0;
    let pending = 0;
    let actionNeeded = 0;
    for (const c of list) {
      if (c.status === "valid") valid++;
      else if (c.status === "expiring_soon") expiring++;
      else if (c.status === "pending_review") pending++;
      else actionNeeded++;
    }
    const readinessPct = list.length > 0 ? Math.round((valid / list.length) * 100) : 100;
    return { total: list.length, valid, expiring, pending, actionNeeded, readinessPct };
  }, [preview]);

  const filteredCustomers = useMemo(() => {
    const list = preview?.customers || [];
    const q = search.trim().toLowerCase();
    return list.filter((c) => {
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.companyName.toLowerCase().includes(q) ||
        c.contactEmail.toLowerCase().includes(q) ||
        c.stateCode.toLowerCase().includes(q) ||
        (c.certificate?.taxId || "").toLowerCase().includes(q)
      );
    });
  }, [preview, search, statusFilter]);

  return (
    <div className="stc-c360-wrap">
      {/* Prominent Read-Only Support Mode Banner */}
      <div className="stc-adm-preview-banner" role="status">
        <div className="stc-adm-preview-banner-left">
          <span className="stc-adm-preview-badge">
            <Lock size={12} /> Read-Only Support View
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 13.5, color: "#fafbf7" }}>
              Viewing workspace as {preview?.org.companyName || "Customer"}
            </div>
            <div style={{ fontSize: 11.5, color: "rgba(250, 251, 247, 0.78)" }}>
              Mirroring their live dashboard safely · No edits allowed and your session stays separate
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="stc-adm-bulk-btn"
            onClick={() => onOpenOrg360(orgId)}
          >
            <Building2 size={13} /> Open Company 360
          </button>
          <button
            type="button"
            className="stc-adm-bulk-btn accent"
            onClick={onExit}
          >
            <ArrowLeft size={13} /> Exit Customer View
          </button>
        </div>
      </div>

      {loading ? (
        <div className="stc-adm-card">
          <div className="stc-adm-card-pad" style={{ textAlign: "center", padding: 36, color: "#5b685c" }}>
            Loading customer workspace mirror…
          </div>
        </div>
      ) : error || !preview ? (
        <div className="stc-adm-alert-err">{error || "Customer preview unavailable."}</div>
      ) : (
        <>
          {/* Customer Header Strip */}
          <div className="stc-adm-page-head">
            <div>
              <div className="stc-c360-title-row">
                <h1 className="stc-adm-h1">{preview.org.companyName}</h1>
                <span
                  className={`stc-adm-pill ${
                    (STATUS_META[preview.org.subscriptionStatus] || { tone: "tone-neutral" }).tone
                  }`}
                >
                  {(STATUS_META[preview.org.subscriptionStatus] || { label: preview.org.subscriptionStatus }).label}
                </span>
                <span className="stc-adm-pill tone-sage">
                  {preview.org.planLabel} ({preview.org.billingInterval})
                </span>
              </div>
              <p className="stc-adm-sub">
                Owner: {preview.org.replyToEmail} · Auto-reminders{" "}
                {preview.org.autoRemindersEnabled ? "On" : "Off"} (
                {(preview.org.reminderDays || [60, 30, 7]).join(", ")} days)
              </p>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              {preview.org.nexusStates.length > 0 && (
                <span className="stc-adm-pill tone-neutral">
                  <MapPin size={11} /> Nexus: {preview.org.nexusStates.join(", ")}
                </span>
              )}
            </div>
          </div>

          {/* Customer Dashboard Overview KPIs */}
          <div className="stc-adm-stat-strip">
            <div className="stc-adm-stat-mini">
              <div style={{ fontSize: 11.5, fontWeight: 600, color: "#5b685c" }}>Audit Readiness</div>
              <div className="stc-adm-num" style={{ fontSize: 23, fontWeight: 800, color: "#17231d", marginTop: 2 }}>
                {metrics.readinessPct}%
              </div>
              <div style={{ fontSize: 11, color: "#5b685c" }}>{metrics.total} total buyers</div>
            </div>
            <div className="stc-adm-stat-mini">
              <div style={{ fontSize: 11.5, fontWeight: 600, color: "#5b685c", display: "flex", alignItems: "center", gap: 4 }}>
                <CheckCircle2 size={12} color="#1c5c39" /> Valid
              </div>
              <div className="stc-adm-num" style={{ fontSize: 23, fontWeight: 800, color: "#175c34", marginTop: 2 }}>
                {metrics.valid}
              </div>
            </div>
            <div className="stc-adm-stat-mini">
              <div style={{ fontSize: 11.5, fontWeight: 600, color: "#5b685c", display: "flex", alignItems: "center", gap: 4 }}>
                <Clock size={12} color="#825210" /> Expiring Soon
              </div>
              <div className="stc-adm-num" style={{ fontSize: 23, fontWeight: 800, color: "#825210", marginTop: 2 }}>
                {metrics.expiring}
              </div>
            </div>
            <div className="stc-adm-stat-mini">
              <div style={{ fontSize: 11.5, fontWeight: 600, color: "#5b685c", display: "flex", alignItems: "center", gap: 4 }}>
                <Eye size={12} color="#5b685c" /> Pending Review
              </div>
              <div className="stc-adm-num" style={{ fontSize: 23, fontWeight: 800, color: "#111a16", marginTop: 2 }}>
                {metrics.pending}
              </div>
            </div>
            <div className="stc-adm-stat-mini">
              <div style={{ fontSize: 11.5, fontWeight: 600, color: "#5b685c", display: "flex", alignItems: "center", gap: 4 }}>
                <ShieldAlert size={12} color="#9a291a" /> Action Needed
              </div>
              <div className="stc-adm-num" style={{ fontSize: 23, fontWeight: 800, color: metrics.actionNeeded > 0 ? "#9a291a" : "#111a16", marginTop: 2 }}>
                {metrics.actionNeeded}
              </div>
            </div>
          </div>

          {/* Mirror View Tabs */}
          <div className="stc-c360-tabs">
            {(
              [
                { id: "customers", label: `Customers & Certificates (${preview.customers.length})`, icon: FileCheck2 },
                { id: "team", label: `Team Seats (${preview.teamMembers.length})`, icon: Users },
                { id: "emails", label: `Sent Emails (${preview.emailLogs.length})`, icon: Mail },
                { id: "audit", label: `Activity Log (${preview.auditEvents.length})`, icon: Activity },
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

          {tab === "customers" && (
            <>
              <div className="stc-adm-filter-bar">
                <div className="stc-adm-search-wrap">
                  <Search size={14} className="stc-adm-search-ico" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search buyer, email, state, or Tax ID…"
                    className="stc-adm-search-input"
                  />
                </div>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="stc-adm-filter-select"
                >
                  <option value="all">All statuses</option>
                  <option value="valid">Valid</option>
                  <option value="pending_review">Pending review</option>
                  <option value="expiring_soon">Expiring soon</option>
                  <option value="expired">Expired</option>
                  <option value="needs_fix">Needs fix</option>
                  <option value="missing">Missing</option>
                </select>
              </div>

              <div className="stc-adm-card">
                <div className="stc-adm-table-wrap">
                  <table className="stc-adm-table">
                    <thead>
                      <tr>
                        <th>Buyer Company</th>
                        <th>State</th>
                        <th>Status</th>
                        <th>Certificate &amp; Tax ID</th>
                        <th>Expiration</th>
                        <th style={{ textAlign: "right" }}>Document</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredCustomers.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: "center", padding: 24, color: "#5b685c" }}>
                            No matching buyers in this workspace.
                          </td>
                        </tr>
                      ) : (
                        filteredCustomers.map((c) => {
                          const meta = STATUS_META[c.status] || { tone: "tone-neutral", label: c.status };
                          return (
                            <tr key={c.id}>
                              <td>
                                <div style={{ fontWeight: 700, color: "#111a16" }}>{c.companyName}</div>
                                <div style={{ fontSize: 11.5, color: "#5b685c" }}>
                                  {c.contactName ? `${c.contactName} · ` : ""}
                                  {c.contactEmail || "No email"}
                                </div>
                              </td>
                              <td>
                                <strong>{c.stateCode || "—"}</strong>
                              </td>
                              <td>
                                <span className={`stc-adm-pill ${meta.tone}`}>{meta.label}</span>
                              </td>
                              <td>
                                {c.certificate ? (
                                  <div>
                                    <div style={{ fontWeight: 600 }}>
                                      {c.certificate.formNumber || c.certificate.fileName || "Certificate"}
                                    </div>
                                    <div className="stc-adm-mono" style={{ fontSize: 11, color: "#5b685c" }}>
                                      Tax ID: {c.certificate.taxId || "—"}
                                    </div>
                                  </div>
                                ) : (
                                  <span style={{ color: "#5b685c" }}>Not uploaded</span>
                                )}
                              </td>
                              <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                                {fmtDate(c.certificate?.expirationDate)}
                              </td>
                              <td style={{ textAlign: "right" }}>
                                {c.certificate?.filePath ? (
                                  <button
                                    type="button"
                                    className="stc-adm-btn-secondary stc-adm-btn-sm"
                                    onClick={() => void onViewCertPdf(c.certificate!.filePath)}
                                  >
                                    <ExternalLink size={11} /> View PDF
                                  </button>
                                ) : (
                                  <span style={{ fontSize: 11.5, color: "#8c968d" }}>—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {tab === "team" && (
            <div className="stc-adm-card">
              <div className="stc-adm-table-wrap">
                <table className="stc-adm-table">
                  <thead>
                    <tr>
                      <th>Member</th>
                      <th>Role</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.teamMembers.length === 0 ? (
                      <tr>
                        <td colSpan={3} style={{ textAlign: "center", padding: 20, color: "#5b685c" }}>
                          Only the workspace owner is on this account.
                        </td>
                      </tr>
                    ) : (
                      preview.teamMembers.map((m) => (
                        <tr key={m.id}>
                          <td>
                            <div style={{ fontWeight: 700 }}>{m.name}</div>
                            <div style={{ fontSize: 11.5, color: "#5b685c" }}>{m.email}</div>
                          </td>
                          <td style={{ textTransform: "capitalize", fontWeight: 600 }}>{m.role}</td>
                          <td>
                            <span
                              className={`stc-adm-pill ${
                                m.status === "active" ? "tone-green" : "tone-sage"
                              }`}
                            >
                              {m.status === "active" ? "Active" : "Invited"}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "emails" && (
            <div className="stc-adm-card">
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
                    {preview.emailLogs.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ textAlign: "center", padding: 20, color: "#5b685c" }}>
                          No emails sent from this workspace yet.
                        </td>
                      </tr>
                    ) : (
                      preview.emailLogs.map((e) => {
                        const meta = STATUS_META[e.deliveryStatus] || {
                          tone: "tone-neutral",
                          label: e.deliveryStatus,
                        };
                        return (
                          <tr key={e.id}>
                            <td>
                              <div style={{ fontWeight: 600 }}>{e.recipientCompany}</div>
                              <div style={{ fontSize: 11.5, color: "#5b685c" }}>{e.recipientEmail}</div>
                            </td>
                            <td>{e.subject}</td>
                            <td>
                              <span className={`stc-adm-pill ${meta.tone}`}>{meta.label}</span>
                            </td>
                            <td className="stc-adm-num" style={{ color: "#5b685c" }}>
                              {fmtDate(e.sentAt)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "audit" && (
            <div className="stc-adm-card">
              <div className="stc-adm-table-wrap">
                <table className="stc-adm-table">
                  <tbody>
                    {preview.auditEvents.length === 0 ? (
                      <tr>
                        <td style={{ textAlign: "center", padding: 20, color: "#5b685c" }}>
                          No activity recorded yet.
                        </td>
                      </tr>
                    ) : (
                      preview.auditEvents.map((a) => (
                        <tr key={a.id}>
                          <td className="stc-adm-num" style={{ width: 120, color: "#5b685c" }}>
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
        </>
      )}
    </div>
  );
}
