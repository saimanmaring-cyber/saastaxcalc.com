"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Download, FileArchive, FileSpreadsheet, FolderOpen, Search, X } from "lucide-react";
import { ALL_US_STATES_51, EcmWorkspaceState, getCustomerAllStates } from "@/lib/ecm/ecmTypes";
import {
  AuditExportStatusFilter,
  buildFilteredAuditZip,
  previewFilteredAuditExport,
} from "@/lib/ecm/ecmZip";
import { triggerBrowserDownload } from "@/lib/ecm/ecmExport";
import {
  fetchAllWorkspaceAuditEvents,
  fetchWorkspaceAuditEvents,
  fetchWorkspaceEmailLogs,
} from "@/lib/ecm/ecmWorkflow";

interface EcmAuditExportModalProps {
  ws: EcmWorkspaceState;
  initialState?: string;
  initialPeriodStart?: string;
  initialPeriodEnd?: string;
  onClose: () => void;
  onExported?: (filename: string, certificateCount: number, failedFileCount: number) => void;
}

export function EcmAuditExportModal({
  ws,
  initialState = "ALL",
  initialPeriodStart,
  initialPeriodEnd,
  onClose,
  onExported,
}: EcmAuditExportModalProps) {
  const currentYear = new Date().getFullYear();
  const [stateFilter, setStateFilter] = useState<string>(initialState || "ALL");
  const [periodStart, setPeriodStart] = useState<string>(initialPeriodStart || `${currentYear}-01-01`);
  const [periodEnd, setPeriodEnd] = useState<string>(initialPeriodEnd || `${currentYear}-12-31`);
  const [statusFilter, setStatusFilter] = useState<AuditExportStatusFilter>("approved_only");
  const [customerMode, setCustomerMode] = useState<"all" | "selected">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [customerSearch, setCustomerSearch] = useState<string>("");
  const [includeWorkbook, setIncludeWorkbook] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const isDateRangeInvalid = Boolean(periodStart && periodEnd && periodStart > periodEnd);

  // States that actually appear in this workspace (plus full 50-state dropdown)
  const workspaceStateSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of ws.customers) {
      for (const st of getCustomerAllStates(c)) s.add(st);
    }
    return s;
  }, [ws.customers]);

  const stateScopedCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return ws.customers.filter((c) => {
      if (stateFilter !== "ALL" && !getCustomerAllStates(c).includes(stateFilter)) return false;
      if (q && !c.companyName.toLowerCase().includes(q) && !c.contactEmail.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [ws.customers, stateFilter, customerSearch]);

  const preview = useMemo(
    () =>
      previewFilteredAuditExport({
        org: ws.org,
        customers: ws.customers,
        auditEvents: ws.auditEvents,
        emailLogs: ws.emailLogs,
        stateFilter,
        periodStart: periodStart || undefined,
        periodEnd: periodEnd || undefined,
        selectedCustomerIds: customerMode === "selected" ? selectedIds : undefined,
        statusFilter,
        includeWorkbook,
      }),
    [
      ws.org,
      ws.customers,
      ws.auditEvents,
      ws.emailLogs,
      stateFilter,
      periodStart,
      periodEnd,
      customerMode,
      selectedIds,
      statusFilter,
      includeWorkbook,
    ]
  );

  function toggleCustomer(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function handleDownload() {
    if (exporting || isDateRangeInvalid) return;
    if (customerMode === "selected" && selectedIds.length === 0) return;
    setExporting(true);
    setExportError(null);
    try {
      let hydratedAudit = ws.auditEvents || [];
      let hydratedEmailLogs = ws.emailLogs || [];
      if (ws.org.authMode === "supabase") {
        // Pull the COMPLETE server audit archive so the export is never silently truncated
        // to the ~300-event dashboard window. Device-local annotations from the workspace
        // are kept and clearly labelled in the "Record Source" column.
        const [fullAudit, cloudEmails] = await Promise.all([
          fetchAllWorkspaceAuditEvents(ws.org).catch(() => null),
          hydratedEmailLogs.length === 0
            ? fetchWorkspaceEmailLogs(ws.org).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (Array.isArray(fullAudit) && fullAudit.length > 0) {
          const serverIds = new Set(fullAudit.map((e) => e.id));
          const localOnly = hydratedAudit.filter((e) => e && !serverIds.has(e.id));
          hydratedAudit = [...fullAudit, ...localOnly];
        } else if (hydratedAudit.length === 0) {
          const cloudAudit = await fetchWorkspaceAuditEvents(ws.org).catch(() => null);
          if (Array.isArray(cloudAudit) && cloudAudit.length > 0) {
            hydratedAudit = cloudAudit;
          }
        }
        if (Array.isArray(cloudEmails) && cloudEmails.length > 0) {
          hydratedEmailLogs = cloudEmails;
        }
      }
      const resolveStorageUrl =
        ws.org.authMode === "supabase"
          ? async (storagePath: string): Promise<string | null> => {
              try {
                const r = await fetch("/api/ecm/validate-certificate/", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "get_certificate_file_url",
                    org_id: ws.org.id,
                    storage_path: storagePath,
                  }),
                });
                const d = await r.json().catch(() => ({}));
                return r.ok && d?.ok && typeof d.url === "string" ? d.url : null;
              } catch {
                return null;
              }
            }
          : undefined;
      const res = await buildFilteredAuditZip({
        org: ws.org,
        customers: ws.customers,
        auditEvents: hydratedAudit,
        emailLogs: hydratedEmailLogs,
        stateFilter,
        periodStart: periodStart || undefined,
        periodEnd: periodEnd || undefined,
        selectedCustomerIds: customerMode === "selected" ? selectedIds : undefined,
        statusFilter,
        includeWorkbook,
        resolveStorageUrl,
      });
      triggerBrowserDownload(res.blob, res.filename);
      onExported?.(res.filename, res.certificateCount, res.failedFileCount);
      onClose();
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to build audit ZIP. Please try again."
      );
    } finally {
      setExporting(false);
    }
  }

  const stateLabel =
    stateFilter === "ALL"
      ? "All States"
      : ALL_US_STATES_51.find((s) => s.code === stateFilter)?.name || stateFilter;

  const canDownload =
    !exporting &&
    !isDateRangeInvalid &&
    !(customerMode === "selected" && selectedIds.length === 0) &&
    preview.rows.length > 0;

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div
        className="ecm-modal"
        style={{ maxWidth: "780px", width: "94vw", maxHeight: "90vh", display: "flex", flexDirection: "column" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <h3 className="panel-title" style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
            <FileArchive size={15} color="#2c5e3f" /> Filtered Audit Export Builder
          </h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="panel-body" style={{ padding: "14px 16px", overflowY: "auto", flex: 1 }}>
          {/* Row 1: State, Status, Audit Period */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))", gap: "10px", marginBottom: "12px" }}>
            <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#0B2247" }}>
              State / Jurisdiction
              <select
                value={stateFilter}
                onChange={(e) => {
                  setStateFilter(e.target.value);
                  setSelectedIds([]);
                }}
                className="field-select"
                style={{ marginTop: "4px", width: "100%" }}
              >
                <option value="ALL">All States ({ws.customers.length} accounts)</option>
                {ALL_US_STATES_51.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.name} ({st.code}){workspaceStateSet.has(st.code) ? " • Active" : ""}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#0B2247" }}>
              Certificate Status
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as AuditExportStatusFilter)}
                className="field-select"
                style={{ marginTop: "4px", width: "100%" }}
              >
                <option value="approved_only">Approved Certificates Only (Recommended)</option>
                <option value="all_with_cert">All Uploaded Certificates (incl. Pending)</option>
                <option value="all_including_missing">All Accounts (incl. Missing)</option>
              </select>
            </label>

            <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#0B2247" }}>
              Audit Period Start
              <input
                type="date"
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="field-input"
                style={{ marginTop: "4px", width: "100%" }}
              />
            </label>

            <label style={{ fontSize: "11.5px", fontWeight: 700, color: "#0B2247" }}>
              Audit Period End
              <input
                type="date"
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="field-input"
                style={{ marginTop: "4px", width: "100%" }}
              />
            </label>
          </div>

          {isDateRangeInvalid && (
            <div
              role="alert"
              style={{
                marginBottom: "10px",
                padding: "7px 10px",
                borderRadius: "6px",
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                color: "#B91C1C",
                fontSize: "11.5px",
                fontWeight: 600,
              }}
            >
              Audit Period Start cannot be after Audit Period End.
            </div>
          )}

          {/* Quick Period Presets */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "14px", alignItems: "center" }}>
            <span style={{ fontSize: "11px", color: "#475569", fontWeight: 700 }}>Quick Periods:</span>
            {[
              { label: `Full Year ${currentYear}`, start: `${currentYear}-01-01`, end: `${currentYear}-12-31` },
              { label: `Full Year ${currentYear - 1}`, start: `${currentYear - 1}-01-01`, end: `${currentYear - 1}-12-31` },
              { label: "All Dates", start: "", end: "" },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                className="ecm-btn-sm"
                style={{ fontSize: "11px", padding: "3px 8px" }}
                onClick={() => {
                  setPeriodStart(preset.start);
                  setPeriodEnd(preset.end);
                }}
              >
                {preset.label}
              </button>
            ))}
            <span style={{ fontSize: "10.5px", color: "#64748B" }}>
              (Includes active blanket certificates signed before the period end.)
            </span>
          </div>

          {/* Customer Scope Picker */}
          <div
            style={{
              border: "1px solid #CBD5E1",
              borderRadius: "8px",
              padding: "10px 12px",
              marginBottom: "12px",
              background: "#F8FAFC",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: customerMode === "selected" ? "8px" : 0 }}>
              <strong style={{ fontSize: "12px", color: "#0B2247" }}>Customer Scope</strong>
              <div style={{ display: "inline-flex", gap: "12px", fontSize: "12px" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="audit-cust-mode"
                    checked={customerMode === "all"}
                    onChange={() => setCustomerMode("all")}
                  />
                  All matching customers
                </label>
                <label style={{ display: "inline-flex", alignItems: "center", gap: "5px", cursor: "pointer" }}>
                  <input
                    type="radio"
                    name="audit-cust-mode"
                    checked={customerMode === "selected"}
                    onChange={() => setCustomerMode("selected")}
                  />
                  Selected customers only ({selectedIds.length})
                </label>
              </div>
            </div>

            {customerMode === "selected" && (
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                  <div style={{ position: "relative", flex: 1 }}>
                    <Search size={12} color="#64748B" style={{ position: "absolute", left: "8px", top: "50%", transform: "translateY(-50%)" }} />
                    <input
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Filter customers by name or email…"
                      className="field-input"
                      style={{ width: "100%", paddingLeft: "26px", fontSize: "11.5px" }}
                    />
                  </div>
                  <button
                    type="button"
                    className="ecm-btn-sm"
                    style={{ fontSize: "11px" }}
                    onClick={() => setSelectedIds(stateScopedCustomers.map((c) => c.id))}
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    className="ecm-btn-sm"
                    style={{ fontSize: "11px" }}
                    onClick={() => setSelectedIds([])}
                  >
                    Clear
                  </button>
                </div>
                <div
                  style={{
                    maxHeight: "130px",
                    overflowY: "auto",
                    background: "#FFFFFF",
                    border: "1px solid #E2E8F0",
                    borderRadius: "6px",
                    padding: "6px 8px",
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: "5px",
                  }}
                >
                  {stateScopedCustomers.length === 0 ? (
                    <span style={{ fontSize: "11.5px", color: "#64748B" }}>
                      No customers match this state/search filter.
                    </span>
                  ) : (
                    stateScopedCustomers.map((c) => (
                      <label
                        key={c.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "6px",
                          fontSize: "11.5px",
                          color: "#1E293B",
                          cursor: "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(c.id)}
                          onChange={() => toggleCustomer(c.id)}
                        />
                        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {c.companyName} ({stateFilter === "ALL" ? c.stateCode : stateFilter})
                        </span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Optional Excel / Google Sheets Workbook Toggle */}
          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 11px",
              borderRadius: "7px",
              border: "1px solid #DBE4F0",
              background: "#FFFFFF",
              fontSize: "12px",
              color: "#0B2247",
              cursor: "pointer",
              marginBottom: "12px",
            }}
          >
            <input
              type="checkbox"
              checked={includeWorkbook}
              onChange={(e) => setIncludeWorkbook(e.target.checked)}
            />
            <FileSpreadsheet size={14} color="#166534" />
            <span>
              Also include multi-tab <strong>Excel / Google Sheets workbook</strong> (.xlsx) alongside{" "}
              <code>audit_index.csv</code> and <code>activity_history.csv</code>
            </span>
          </label>

          {/* Live Preview Summary & ZIP Package Structure */}
          <div
            style={{
              border: "1px solid #BFDBFE",
              background: "#EFF6FF",
              borderRadius: "8px",
              padding: "11px 13px",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "8px" }}>
              <strong style={{ fontSize: "12.5px", color: "#0B2247", display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <FolderOpen size={14} /> Live Package Preview — {preview.suggestedFilename}
              </strong>
              <span
                style={{
                  padding: "2px 9px",
                  borderRadius: "999px",
                  background: preview.certificateCount > 0 ? "#DCFCE7" : "#FEF3C7",
                  color: preview.certificateCount > 0 ? "#166534" : "#92400E",
                  fontSize: "11px",
                  fontWeight: 700,
                }}
              >
                {preview.certificateCount} {statusFilter === "approved_only" ? "approved " : ""}
                {stateLabel} certificate{preview.certificateCount === 1 ? "" : "s"} · {preview.activityCount} activity event{preview.activityCount === 1 ? "" : "s"}
              </span>
            </div>

            <div style={{ fontSize: "11.5px", color: "#1E293B", lineHeight: 1.55, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}>
              <div>{preview.suggestedFilename}</div>
              <div style={{ paddingLeft: "14px" }}>├── Certificates/ ({preview.certificateCount} file{preview.certificateCount === 1 ? "" : "s"})</div>
              {preview.rows
                .filter((r) => Boolean(r.cert))
                .slice(0, 4)
                .map((r) => (
                  <div key={r.archiveFilePath} style={{ paddingLeft: "30px", color: "#334155" }}>
                    • {r.archiveFilePath.replace(/^Certificates\//, "")}
                  </div>
                ))}
              {preview.certificateCount > 4 && (
                <div style={{ paddingLeft: "30px", color: "#64748B" }}>
                  … and {preview.certificateCount - 4} more certificate file{preview.certificateCount - 4 === 1 ? "" : "s"}
                </div>
              )}
              <div style={{ paddingLeft: "14px" }}>├── audit_index.csv ({preview.rows.length} row{preview.rows.length === 1 ? "" : "s"})</div>
              <div style={{ paddingLeft: "14px" }}>├── activity_history.csv ({preview.activityCount} event{preview.activityCount === 1 ? "" : "s"})</div>
              {includeWorkbook && (
                <div style={{ paddingLeft: "14px" }}>├── Audit_Workbook_GoogleSheets.xlsx</div>
              )}
              <div style={{ paddingLeft: "14px" }}>└── README_Audit_Scope.txt</div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "10px 16px",
            borderTop: "1px solid #E2E8F0",
            background: "#F8FAFC",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <span style={{ fontSize: "11px", color: exportError ? "#B91C1C" : "#64748B" }}>
            {exportError || "Activity history is scoped strictly to the selected customers — no unrelated accounts included."}
          </span>
          <div style={{ display: "inline-flex", gap: "8px" }}>
            <button type="button" className="ecm-btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="ecm-btn-sm ecm-btn-primary-sm"
              disabled={!canDownload}
              style={!canDownload ? { opacity: 0.5, cursor: "not-allowed" } : undefined}
              onClick={() => void handleDownload()}
            >
              <Download size={13} /> {exporting ? "Building ZIP…" : "Download Audit ZIP"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
