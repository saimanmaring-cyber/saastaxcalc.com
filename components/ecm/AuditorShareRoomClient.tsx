"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Lock,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

interface AuditRecord {
  id: string;
  companyName: string;
  stateCode: string;
  exemptionType: string;
  formNumber: string;
  taxId: string;
  signedDate: string | null;
  expirationDate: string | null;
  completenessScore: number | null;
  reviewStatus: string | null;
  hasFile: boolean;
  fileName: string;
  mimeType: string;
  fileUrl: string | null;
}

interface RoomResponse {
  ok: boolean;
  error?: string;
  requiresPasscode?: boolean;
  orgName?: string;
  label?: string;
  states?: string[];
  expiresAt?: string;
  generatedAt?: string;
  records?: AuditRecord[];
}

function escapeCsvCell(val: unknown): string {
  let s = String(val ?? "");
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export default function AuditorShareRoomClient({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requiresPasscode, setRequiresPasscode] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [submittingPasscode, setSubmittingPasscode] = useState(false);

  const [orgName, setOrgName] = useState("");
  const [label, setLabel] = useState("");
  const [states, setStates] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState("");
  const [records, setRecords] = useState<AuditRecord[]>([]);

  const [searchQuery, setSearchQuery] = useState("");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [previewRecord, setPreviewRecord] = useState<AuditRecord | null>(null);

  const loadRoom = async (passcode?: string) => {
    try {
      const res = await fetch("/api/ecm/auditor-links/view/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ...(passcode ? { passcode } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as RoomResponse;
      if (!res.ok || !data.ok) {
        if (passcode) {
          setPasscodeError(data.error || "Incorrect passcode.");
        } else {
          setError(data.error || "This auditor link is invalid or has expired.");
        }
        return;
      }
      setOrgName(data.orgName || "Organization");
      setLabel(data.label || "Compliance Audit Room");
      setStates(Array.isArray(data.states) ? data.states : []);
      setExpiresAt(data.expiresAt || "");
      if (data.requiresPasscode) {
        setRequiresPasscode(true);
      } else {
        setRequiresPasscode(false);
        setPasscodeError(null);
        setRecords(Array.isArray(data.records) ? data.records : []);
      }
    } catch {
      if (passcode) {
        setPasscodeError("Could not reach the audit room. Please check your connection and retry.");
      } else {
        setError("Could not reach the audit room. Please check your connection and retry.");
      }
    } finally {
      setLoading(false);
      setSubmittingPasscode(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void loadRoom();
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!previewRecord) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewRecord(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewRecord]);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    setSubmittingPasscode(true);
    setPasscodeError(null);
    await loadRoom(passcodeInput.trim());
  };

  const uniqueStates = useMemo(
    () => Array.from(new Set(records.map((r) => r.stateCode))).sort(),
    [records]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      if (stateFilter !== "ALL" && r.stateCode !== stateFilter) return false;
      if (!q) return true;
      return (
        r.companyName.toLowerCase().includes(q) ||
        r.taxId.toLowerCase().includes(q) ||
        r.formNumber.toLowerCase().includes(q) ||
        r.stateCode.toLowerCase().includes(q)
      );
    });
  }, [records, searchQuery, stateFilter]);

  const handleDownloadCsv = () => {
    const headers = [
      "Buyer Legal Name",
      "State",
      "Exemption Type",
      "Form Number",
      "Tax ID / Permit",
      "Signed Date",
      "Expiration Date",
      "Status",
    ];
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...filteredRecords.map((r) =>
        [
          r.companyName,
          r.stateCode,
          r.exemptionType,
          r.formNumber,
          r.taxId,
          r.signedDate || "On File",
          r.expirationDate || "Blanket / Valid Until Revoked",
          r.reviewStatus && r.reviewStatus !== "approved" ? "In Review" : "Approved / Valid",
        ]
          .map(escapeCsvCell)
          .join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${orgName.replace(/[^a-zA-Z0-9_-]/g, "_")}_audit_certificates.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formattedExpiry = expiresAt
    ? new Date(expiresAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "";

  return (
    <div className="ecm-audit-room">
      <header className="ecm-audit-room-header">
        <div
          style={{
            maxWidth: "1120px",
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <ShieldCheck size={22} color="#1D4ED8" />
            <div>
              <div style={{ fontWeight: 700, fontSize: "15px", color: "#0B224D" }}>
                SaaSTaxCalc — Read-Only Compliance Audit Room
              </div>
              <div style={{ fontSize: "12px", color: "#64748B" }}>
                Approved Sales Tax Exemption Certificates &amp; ESIGN Records
              </div>
            </div>
          </div>
          {formattedExpiry && !error && (
            <span
              style={{
                fontSize: "12px",
                fontWeight: 600,
                color: "#334155",
                background: "#F1F5F9",
                border: "1px solid #CBD5E1",
                borderRadius: "999px",
                padding: "4px 12px",
              }}
            >
              Link Expires: {formattedExpiry}
            </span>
          )}
        </div>
      </header>

      <main className="ecm-audit-room-main">
        {loading ? (
          <div
            style={{
              background: "#FFFFFF",
              border: "1px solid #E2E8F0",
              borderRadius: "10px",
              padding: "48px 24px",
              textAlign: "center",
              color: "#475569",
              fontSize: "14px",
            }}
          >
            Loading secure audit room...
          </div>
        ) : error ? (
          <div
            style={{
              maxWidth: "520px",
              margin: "40px auto",
              background: "#FFFFFF",
              border: "1px solid #FECACA",
              borderRadius: "10px",
              padding: "28px",
              textAlign: "center",
            }}
          >
            <Lock size={28} color="#DC2626" style={{ margin: "0 auto 10px" }} />
            <h1 style={{ fontSize: "18px", fontWeight: 700, color: "#0F172A", margin: "0 0 8px" }}>
              Audit Link Unavailable
            </h1>
            <p style={{ fontSize: "14px", color: "#475569", margin: 0, lineHeight: 1.5 }}>
              {error}
            </p>
          </div>
        ) : requiresPasscode ? (
          <div
            style={{
              maxWidth: "440px",
              margin: "40px auto",
              background: "#FFFFFF",
              border: "1px solid #CBD5E1",
              borderRadius: "10px",
              padding: "28px",
              boxShadow: "0 6px 20px rgba(15, 23, 42, 0.05)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
              <Lock size={20} color="#1D4ED8" />
              <h1 style={{ fontSize: "18px", fontWeight: 700, margin: 0, color: "#0B224D" }}>
                Passcode Required
              </h1>
            </div>
            <p style={{ fontSize: "13.5px", color: "#475569", margin: "0 0 16px", lineHeight: 1.5 }}>
              <strong>{orgName}</strong> protected <strong>{label}</strong> with a passcode.
              Enter it to view the approved certificates in scope.
            </p>
            <form onSubmit={handlePasscodeSubmit} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <input
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter audit room passcode"
                autoFocus
                style={{
                  padding: "10px 12px",
                  border: "1px solid #CBD5E1",
                  borderRadius: "6px",
                  fontSize: "14px",
                }}
              />
              {passcodeError && (
                <div style={{ fontSize: "12.5px", color: "#DC2626", fontWeight: 600 }}>
                  {passcodeError}
                </div>
              )}
              <button
                type="submit"
                className="ecm-audit-room-unlock-btn"
                disabled={submittingPasscode || !passcodeInput.trim()}
                style={{
                  padding: "10px 16px",
                  background: "#193b25",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: 700,
                  fontSize: "14px",
                  cursor: "pointer",
                }}
              >
                {submittingPasscode ? "Verifying..." : "Unlock Read-Only Audit Room"}
              </button>
            </form>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #CBD5E1",
                borderRadius: "10px",
                padding: "20px 22px",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "14px",
              }}
            >
              <div>
                <div style={{ fontSize: "12px", fontWeight: 700, color: "#1D4ED8", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  {orgName}
                </div>
                <h1 style={{ fontSize: "20px", fontWeight: 700, color: "#0B224D", margin: "4px 0" }}>
                  {label}
                </h1>
                <div style={{ fontSize: "13px", color: "#475569" }}>
                  Scope: <strong>{states.length > 0 ? states.join(", ") : "All States"}</strong> &middot;{" "}
                  <strong>{records.length}</strong> approved exemption {records.length === 1 ? "certificate" : "certificates"} &middot; Document links expire after 30 minutes
                </div>
              </div>
              <button
                type="button"
                className="ecm-audit-room-summary-btn"
                onClick={handleDownloadCsv}
                disabled={filteredRecords.length === 0}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "9px 15px",
                  background: "#193b25",
                  color: "#FFFFFF",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: 700,
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                <Download size={14} /> Download Summary CSV
              </button>
            </div>

            <div
              style={{
                background: "#FFFFFF",
                border: "1px solid #E2E8F0",
                borderRadius: "10px",
                padding: "16px",
              }}
            >
              <div className="ecm-audit-room-controls" style={{ display: "flex", flexWrap: "wrap", gap: "10px", marginBottom: "14px" }}>
                <div style={{ position: "relative", flex: "1 1 240px" }}>
                  <Search
                    size={14}
                    color="#64748B"
                    style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)" }}
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search buyer name, Tax ID, or form number..."
                    style={{
                      width: "100%",
                      padding: "8px 10px 8px 32px",
                      border: "1px solid #CBD5E1",
                      borderRadius: "6px",
                      fontSize: "13px",
                    }}
                  />
                </div>
                <select
                  value={stateFilter}
                  onChange={(e) => setStateFilter(e.target.value)}
                  aria-label="Filter by state"
                  style={{
                    padding: "8px 12px",
                    border: "1px solid #CBD5E1",
                    borderRadius: "6px",
                    fontSize: "13px",
                    background: "#FFFFFF",
                  }}
                >
                  <option value="ALL">All Shown States ({uniqueStates.length})</option>
                  {uniqueStates.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              {filteredRecords.length === 0 ? (
                <div style={{ padding: "36px 16px", textAlign: "center", color: "#64748B", fontSize: "13.5px" }}>
                  No approved certificates match this filter.
                </div>
              ) : (
                <div className="ecm-audit-room-table-wrap">
                  <table className="ecm-audit-room-table">
                    <thead>
                      <tr style={{ background: "#F8FAFC", borderBottom: "1px solid #CBD5E1", textAlign: "left" }}>
                        <th style={{ padding: "10px 12px", color: "#334155" }}>Buyer Legal Name</th>
                        <th style={{ padding: "10px 12px", color: "#334155" }}>State</th>
                        <th style={{ padding: "10px 12px", color: "#334155" }}>Form</th>
                        <th style={{ padding: "10px 12px", color: "#334155" }}>Tax ID / Permit</th>
                        <th style={{ padding: "10px 12px", color: "#334155" }}>Signed</th>
                        <th style={{ padding: "10px 12px", color: "#334155" }}>Expiration</th>
                        <th style={{ padding: "10px 12px", color: "#334155", textAlign: "right" }}>Document</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecords.map((rec) => (
                        <tr key={rec.id} style={{ borderBottom: "1px solid #E2E8F0" }}>
                          <td style={{ padding: "11px 12px", fontWeight: 600, color: "#0F172A" }}>
                            <div>{rec.companyName}</div>
                            <div style={{ fontSize: "11.5px", color: "#15803D", display: "inline-flex", alignItems: "center", gap: "4px", marginTop: "2px" }}>
                              <CheckCircle2 size={12} />{" "}
                              {rec.reviewStatus && rec.reviewStatus !== "approved"
                                ? "In Review"
                                : "Approved & Valid"}
                            </div>
                          </td>
                          <td style={{ padding: "11px 12px", fontWeight: 700 }}>{rec.stateCode}</td>
                          <td style={{ padding: "11px 12px", color: "#334155" }}>{rec.formNumber}</td>
                          <td style={{ padding: "11px 12px", fontFamily: "ui-monospace, monospace", color: "#0F172A" }}>
                            {rec.taxId}
                          </td>
                          <td style={{ padding: "11px 12px", color: "#475569" }}>{rec.signedDate || "On File"}</td>
                          <td style={{ padding: "11px 12px", color: "#475569" }}>
                            {rec.expirationDate || "Valid Until Revoked"}
                          </td>
                          <td style={{ padding: "11px 12px", textAlign: "right", whiteSpace: "nowrap" }}>
                            {rec.fileUrl ? (
                              <div style={{ display: "inline-flex", gap: "6px" }}>
                                <button
                                  type="button"
                                  onClick={() => setPreviewRecord(rec)}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    padding: "5px 10px",
                                    background: "#EFF6FF",
                                    color: "#1D4ED8",
                                    border: "1px solid #BFDBFE",
                                    borderRadius: "5px",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    cursor: "pointer",
                                  }}
                                >
                                  <Eye size={13} /> Preview
                                </button>
                                <a
                                  href={rec.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={rec.fileName}
                                  onClick={async (e) => {
                                    if (!rec.fileUrl?.startsWith("data:")) return;
                                    e.preventDefault();
                                    try {
                                      const resp = await fetch(rec.fileUrl);
                                      const blob = await resp.blob();
                                      const blobUrl = URL.createObjectURL(blob);
                                      const link = document.createElement("a");
                                      link.href = blobUrl;
                                      link.download = rec.fileName || "certificate.pdf";
                                      document.body.appendChild(link);
                                      link.click();
                                      document.body.removeChild(link);
                                      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
                                    } catch {
                                      setPreviewRecord(rec);
                                    }
                                  }}
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    padding: "5px 10px",
                                    background: "#FFFFFF",
                                    color: "#0F172A",
                                    border: "1px solid #CBD5E1",
                                    borderRadius: "5px",
                                    fontSize: "12px",
                                    fontWeight: 600,
                                    textDecoration: "none",
                                  }}
                                >
                                  <Download size={13} /> Open
                                </a>
                              </div>
                            ) : (
                              <span style={{ fontSize: "12px", color: "#94A3B8" }}>
                                {rec.hasFile ? "Document unavailable" : "No certificate on file"}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {previewRecord && previewRecord.fileUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Certificate preview for ${previewRecord.companyName}`}
          className="ecm-audit-room-preview-backdrop"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
          }}
          onClick={() => setPreviewRecord(null)}
        >
          <div
            className="ecm-audit-room-preview-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              style={{
                padding: "12px 16px",
                borderBottom: "1px solid #E2E8F0",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "14px" }}>
                <FileText size={16} color="#1D4ED8" />
                {previewRecord.companyName} — {previewRecord.stateCode} ({previewRecord.formNumber})
              </div>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                aria-label="Close preview"
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  padding: "4px",
                  color: "#475569",
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{ flex: 1, background: "#F1F5F9" }}>
              {previewRecord.mimeType.startsWith("image/") ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewRecord.fileUrl}
                  alt={previewRecord.fileName}
                  referrerPolicy="no-referrer"
                  style={{ width: "100%", height: "100%", objectFit: "contain" }}
                />
              ) : (
                <iframe
                  src={previewRecord.fileUrl}
                  title={previewRecord.fileName}
                  referrerPolicy="no-referrer"
                  style={{ width: "100%", height: "100%", border: "none" }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
