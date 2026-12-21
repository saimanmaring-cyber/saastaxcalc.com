"use client";

import React, { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { EcmCustomer, EcmExemptionType } from "@/lib/ecm/ecmTypes";
import {
  classifyOcrCertificate,
  matchCustomerByOcr,
  OcrCustomerMatchResult,
  OcrTriageBucket,
  OcrTriageResult,
} from "@/lib/ecm/ecmOcrMatcher";
import type { OcrExtractedCertificate } from "@/app/api/ecm/ocr-certificate/route";

export interface BulkOcrCommitItem {
  targetCustomerId: string | "__NEW__";
  newCustomerName?: string;
  newCustomerEmail?: string;
  stateCode: string;
  coveredStates: string[];
  exemptionType: EcmExemptionType;
  formNumber: string;
  taxId: string;
  signedDate: string;
  expirationDate: string;
  fileName: string;
  fileDataUrl: string;
  hasSignature?: boolean;
}

interface BulkOcrQueueRow {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileDataUrl: string;
  status: "queued" | "reading" | "done" | "error";
  errorMsg?: string;
  extracted?: OcrExtractedCertificate;
  match?: OcrCustomerMatchResult;
  triage?: OcrTriageResult;
  // Editable reviewer overrides before saving to Pending Review
  include: boolean;
  targetCustomerId: string | "__NEW__";
  newCustomerEmail: string;
  editedBuyerName: string;
  editedState: string;
  editedForm: string;
  editedTaxId: string;
  editedSignedDate: string;
  editedExpiration: string;
  editedExemptionType: EcmExemptionType;
}

interface EcmBulkOcrModalProps {
  customers: EcmCustomer[];
  isTryMode?: boolean;
  onClose: () => void;
  onCommit: (items: BulkOcrCommitItem[]) => Promise<void> | void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.readAsDataURL(file);
  });
}

export function EcmBulkOcrModal({ customers, isTryMode = false, onClose, onCommit }: EcmBulkOcrModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<BulkOcrQueueRow[]>([]);
  const [bucketFilter, setBucketFilter] = useState<"all" | OcrTriageBucket>("all");
  const [processing, setProcessing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  async function processFiles(fileList: FileList | File[]) {
    const maxFiles = isTryMode ? 2 : 20;
    const maxBytes = isTryMode ? 2 * 1024 * 1024 : 4 * 1024 * 1024;
    const incoming = Array.from(fileList)
      .filter((f) => /\.(pdf|png|jpe?g|webp)$/i.test(f.name) || f.type === "application/pdf" || f.type.startsWith("image/"))
      .slice(0, maxFiles);
    if (incoming.length === 0) return;

    setProcessing(true);
    const initialRows: BulkOcrQueueRow[] = [];
    for (const file of incoming) {
      const dataUrl = file.size <= maxBytes ? await readFileAsDataUrl(file).catch(() => "") : "";
      initialRows.push({
        id: `ocr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        fileName: file.name,
        mimeType: file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/png"),
        fileSizeBytes: file.size,
        fileDataUrl: dataUrl,
        status: file.size > maxBytes ? "error" : "queued",
        errorMsg:
          file.size > maxBytes
            ? isTryMode
              ? "Demo uploads are limited to 2 MB per file."
              : "File exceeds the 4 MB direct upload limit."
            : undefined,
        include: false,
        targetCustomerId: "__NEW__",
        newCustomerEmail: "",
        editedBuyerName: "",
        editedState: "CA",
        editedForm: "State Certificate",
        editedTaxId: "",
        editedSignedDate: new Date().toISOString().slice(0, 10),
        editedExpiration: "",
        editedExemptionType: "resale",
      });
    }

    setRows((prev) => [...prev, ...initialRows]);

    // Process 3 documents at a time so even 50 PDFs stay fast and responsive
    const queuedRows = initialRows.filter((r) => r.status === "queued");
    const concurrency = isTryMode ? 1 : 3;
    let cursor = 0;

    async function worker() {
      while (cursor < queuedRows.length) {
        const current = queuedRows[cursor++];
        setRows((prev) =>
          prev.map((r) => (r.id === current.id ? { ...r, status: "reading" } : r))
        );
        try {
          const res = await fetch("/api/ecm/ocr-certificate/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fileName: current.fileName,
              mimeType: current.mimeType,
              fileBase64: current.fileDataUrl,
              ...(isTryMode ? { demoMode: true } : {}),
            }),
          });
          const json = (await res.json()) as {
            ok?: boolean;
            code?: string;
            extracted?: OcrExtractedCertificate;
            error?: string;
          };
          if (!res.ok || !json.ok || !json.extracted) {
            throw new Error(json.error || "Could not read certificate.");
          }
          const ext = json.extracted;
          const match = matchCustomerByOcr(ext, customers);
          const triage = classifyOcrCertificate(ext, match, customers);
          const autoInclude = triage.bucket === "ready_to_review" || triage.bucket === "needs_review";
          setRows((prev) =>
            prev.map((r) =>
              r.id === current.id
                ? {
                    ...r,
                    status: "done",
                    extracted: ext,
                    match,
                    triage,
                    include: autoInclude,
                    targetCustomerId: match.matchedCustomerId || "__NEW__",
                    editedBuyerName: ext.buyerLegalName || current.fileName.replace(/\.[^.]+$/, ""),
                    editedState: ext.stateCode || "CA",
                    editedForm: ext.formNumber || "State Certificate",
                    editedTaxId: ext.taxId || "",
                    editedSignedDate: ext.signedDate || new Date().toISOString().slice(0, 10),
                    editedExpiration: ext.expirationDate || "",
                    editedExemptionType: ext.exemptionType || "resale",
                  }
                : r
            )
          );
        } catch (err) {
          setRows((prev) =>
            prev.map((r) =>
              r.id === current.id
                ? {
                    ...r,
                    status: "error",
                    errorMsg: (err as Error).message || "Failed to read file.",
                    include: false,
                  }
                : r
            )
          );
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, initialRows.length) }, () => worker()));
    setProcessing(false);
  }

  const counts = useMemo(() => {
    const out = {
      total: rows.length,
      done: 0,
      ready_to_review: 0,
      needs_review: 0,
      suggested_reject: 0,
      duplicate: 0,
      unsupported: 0,
      selected: 0,
    };
    for (const r of rows) {
      if (r.status === "done") out.done++;
      if (r.triage) out[r.triage.bucket]++;
      if (r.include && r.status === "done") out.selected++;
    }
    return out;
  }, [rows]);

  const visibleRows = useMemo(() => {
    if (bucketFilter === "all") return rows;
    return rows.filter((r) => r.triage?.bucket === bucketFilter);
  }, [rows, bucketFilter]);

  async function handleCommitSelected() {
    // Never import Suggested Reject rows (e.g., W-9s or expired/invalid documents)
    const selected = rows.filter(
      (r) => r.include && r.status === "done" && r.triage?.bucket !== "suggested_reject"
    );
    if (selected.length === 0 || committing) return;
    setCommitting(true);
    try {
      const payload: BulkOcrCommitItem[] = selected.map((r) => {
        const primary = (r.editedState || "CA").trim().toUpperCase().slice(0, 2);
        const covered =
          r.extracted?.coveredStates && r.extracted.coveredStates.length > 0
            ? Array.from(new Set([primary, ...r.extracted.coveredStates]))
            : [primary];
        return {
          targetCustomerId: r.targetCustomerId,
          newCustomerName: r.editedBuyerName.trim() || "New Customer",
          newCustomerEmail: r.newCustomerEmail.trim(),
          stateCode: primary,
          coveredStates: covered,
          exemptionType: r.editedExemptionType,
          formNumber: r.editedForm.trim() || "State Certificate",
          taxId: r.editedTaxId.trim(),
          signedDate: r.editedSignedDate,
          expirationDate: r.editedExpiration,
          fileName: r.fileName,
          fileDataUrl: r.fileDataUrl,
          hasSignature: r.extracted?.hasSignature ?? false,
        };
      });
      await onCommit(payload);
      onClose();
    } finally {
      setCommitting(false);
    }
  }

  const bucketStyle = (bucket?: OcrTriageBucket) => {
    if (bucket === "ready_to_review") return { bg: "#DCFCE7", fg: "#166534" };
    if (bucket === "needs_review") return { bg: "#FEF3C7", fg: "#92400E" };
    if (bucket === "suggested_reject") return { bg: "#FEE2E2", fg: "#991B1B" };
    if (bucket === "duplicate") return { bg: "#EDE9FE", fg: "#5B21B6" };
    return { bg: "#F1F5F9", fg: "#475569" };
  };

  return (
    <div className="ecm-modal-backdrop" onClick={onClose}>
      <div
        className="ecm-modal"
        style={{ maxWidth: "980px", width: "95vw", maxHeight: "90vh", display: "flex", flexDirection: "column" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header" style={{ padding: "10px 14px" }}>
          <h3 className="panel-title" style={{ display: "inline-flex", alignItems: "center", gap: "7px" }}>
            <Sparkles size={15} /> Bulk PDF &amp; Image Upload (Auto-Read OCR)
          </h3>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", border: "none", color: "#FFFFFF", cursor: "pointer" }}
            aria-label="Close modal"
          >
            <X size={16} />
          </button>
        </div>

        <div className="panel-body" style={{ padding: "14px 16px", overflowY: "auto", flex: 1 }}>
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.length) void processFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInputRef.current?.click()}
            style={{
              border: dragActive ? "2px dashed #2c5e3f" : "1.5px dashed #94A3B8",
              background: dragActive ? "#EFF6FF" : "#F8FAFC",
              borderRadius: "10px",
              padding: rows.length > 0 ? "12px 16px" : "26px 18px",
              textAlign: "center",
              cursor: "pointer",
              marginBottom: "12px",
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/*"
              style={{ display: "none" }}
              onChange={(e) => {
                if (e.target.files?.length) void processFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <Upload size={rows.length > 0 ? 18 : 26} color="#0B2247" style={{ margin: "0 auto 6px" }} />
            <div style={{ fontWeight: 700, fontSize: "13px", color: "#0B2247" }}>
              {processing
                ? `Reading ${counts.done} of ${counts.total} uploaded certificates…`
                : isTryMode
                ? "Drop up to 2 sample PDFs or photos (max 2 MB each) — or click to browse"
                : "Drop up to 20 scanned PDFs or photos here — or click to browse"}
            </div>
            <div style={{ fontSize: "11.5px", color: "#475569", marginTop: "3px" }}>
              Reads buyer name, state, form number, Tax ID, signature &amp; dates automatically, matches existing customers, flags W-9s &amp; duplicates, and saves to Pending Review.
            </div>
          </div>

          {/* 5-Bucket Summary Filter Tabs */}
          {rows.length > 0 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "12px", alignItems: "center" }}>
              {(
                [
                  { id: "all", label: `All (${counts.total})` },
                  { id: "ready_to_review", label: `Ready to Review (${counts.ready_to_review})` },
                  { id: "needs_review", label: `Needs Review (${counts.needs_review})` },
                  { id: "suggested_reject", label: `Suggested Reject (${counts.suggested_reject})` },
                  { id: "duplicate", label: `Duplicate (${counts.duplicate})` },
                  { id: "unsupported", label: `Unsupported (${counts.unsupported})` },
                ] as const
              ).map((tab) => {
                const active = bucketFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setBucketFilter(tab.id)}
                    style={{
                      padding: "4px 10px",
                      borderRadius: "999px",
                      fontSize: "11px",
                      fontWeight: 700,
                      cursor: "pointer",
                      border: active ? "1.5px solid #0B2247" : "1px solid #CBD5E1",
                      background: active ? "#0B2247" : "#FFFFFF",
                      color: active ? "#FFFFFF" : "#334155",
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Queue Rows */}
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            {visibleRows.map((row) => {
              const bs = bucketStyle(row.triage?.bucket);
              const matchConf = row.match?.confidence || "none";
              return (
                <div
                  key={row.id}
                  style={{
                    border: "1px solid #CBD5E1",
                    borderRadius: "8px",
                    padding: "10px 12px",
                    background: row.include ? "#FFFFFF" : "#F8FAFC",
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "8px" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "12.5px", color: "#0B2247", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={row.include}
                        disabled={row.status !== "done"}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) => (r.id === row.id ? { ...r, include: e.target.checked } : r))
                          )
                        }
                      />
                      <FileText size={14} color="#0B2247" />
                      <span>{row.fileName}</span>
                    </label>

                    <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                      {row.status === "reading" || row.status === "queued" ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "11px", color: "#2c5e3f", fontWeight: 700 }}>
                          <Loader2 size={12} /> {row.status === "reading" ? "Reading PDF…" : "Queued"}
                        </span>
                      ) : row.status === "error" ? (
                        <span style={{ fontSize: "11px", color: "#991B1B", fontWeight: 700 }}>
                          Error: {row.errorMsg}
                        </span>
                      ) : (
                        <>
                          {row.extracted?.hasSignature ? (
                            <span style={{ padding: "2px 7px", borderRadius: "999px", background: "#DCFCE7", color: "#166534", fontSize: "10.5px", fontWeight: 700 }}>
                              Signature Detected ✓
                            </span>
                          ) : (
                            <span style={{ padding: "2px 7px", borderRadius: "999px", background: "#FEE2E2", color: "#991B1B", fontSize: "10.5px", fontWeight: 700 }}>
                              No Signature ⚠
                            </span>
                          )}
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: "999px",
                              background: bs.bg,
                              color: bs.fg,
                              fontSize: "10.5px",
                              fontWeight: 700,
                            }}
                          >
                            {row.triage?.bucketLabel || "Reviewed"}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  {row.status === "done" && (
                    <>
                      {row.triage && row.triage.reasons.length > 0 && (
                        <div
                          style={{
                            fontSize: "11px",
                            color: bs.fg,
                            background: bs.bg,
                            padding: "5px 8px",
                            borderRadius: "5px",
                            marginBottom: "8px",
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "6px",
                          }}
                        >
                          {row.triage.bucket === "ready_to_review" ? (
                            <CheckCircle2 size={13} style={{ flexShrink: 0, marginTop: "1px" }} />
                          ) : (
                            <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: "1px" }} />
                          )}
                          <span>{row.triage.reasons.join(" · ")}</span>
                        </div>
                      )}

                      {/* Editable Extracted Fields + Customer Match Selector */}
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))", gap: "7px" }}>
                        <label style={{ fontSize: "10.5px", color: "#475569" }}>
                          Match to Customer{" "}
                          <strong style={{ color: matchConf === "high" ? "#166534" : matchConf === "medium" ? "#92400E" : "#475569" }}>
                            ({matchConf === "high" ? "High Match" : matchConf === "medium" ? "Medium Match" : matchConf === "low" ? "Low Match" : "New"})
                          </strong>
                          <select
                            value={row.targetCustomerId}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, targetCustomerId: e.target.value } : r
                                )
                              )
                            }
                            className="field-select"
                            style={{ marginTop: "3px", width: "100%", fontSize: "11.5px" }}
                          >
                            <option value="__NEW__">+ Create New Customer ({row.editedBuyerName || "Unnamed"})</option>
                            {customers.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.companyName} ({c.stateCode})
                              </option>
                            ))}
                          </select>
                        </label>

                        {row.targetCustomerId === "__NEW__" && (
                          <label style={{ fontSize: "10.5px", color: "#475569" }}>
                            New Customer Email (optional)
                            <input
                              type="email"
                              value={row.newCustomerEmail}
                              placeholder="ap@company.com"
                              onChange={(e) =>
                                setRows((prev) =>
                                  prev.map((r) =>
                                    r.id === row.id ? { ...r, newCustomerEmail: e.target.value } : r
                                  )
                                )
                              }
                              className="field-input"
                              style={{ marginTop: "3px", width: "100%", fontSize: "11.5px" }}
                            />
                          </label>
                        )}

                        <label style={{ fontSize: "10.5px", color: "#475569" }}>
                          State
                          <input
                            value={row.editedState}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id
                                    ? { ...r, editedState: e.target.value.toUpperCase().slice(0, 2) }
                                    : r
                                )
                              )
                            }
                            className="field-input"
                            style={{ marginTop: "3px", width: "100%", fontSize: "11.5px" }}
                          />
                        </label>

                        <label style={{ fontSize: "10.5px", color: "#475569" }}>
                          Form Number
                          <input
                            value={row.editedForm}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, editedForm: e.target.value } : r
                                )
                              )
                            }
                            className="field-input"
                            style={{ marginTop: "3px", width: "100%", fontSize: "11.5px" }}
                          />
                        </label>

                        <label style={{ fontSize: "10.5px", color: "#475569" }}>
                          Permit / Tax ID
                          <input
                            value={row.editedTaxId}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, editedTaxId: e.target.value } : r
                                )
                              )
                            }
                            className="field-input"
                            style={{ marginTop: "3px", width: "100%", fontSize: "11.5px" }}
                          />
                        </label>

                        <label style={{ fontSize: "10.5px", color: "#475569" }}>
                          Expiration (blank = blanket)
                          <input
                            type="date"
                            value={row.editedExpiration}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, editedExpiration: e.target.value } : r
                                )
                              )
                            }
                            className="field-input"
                            style={{ marginTop: "3px", width: "100%", fontSize: "11.5px" }}
                          />
                        </label>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Action Bar */}
        <div
          style={{
            padding: "10px 16px",
            borderTop: "1px solid #E2E8F0",
            background: "#F8FAFC",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <span style={{ fontSize: "11.5px", color: "#475569" }}>
            All imported certificates enter <strong>Pending Review</strong> so a reviewer verifies each PDF with the State Audit Checklist.
          </span>
          <div style={{ display: "inline-flex", gap: "8px" }}>
            <button type="button" className="ecm-btn-sm" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="ecm-btn-sm ecm-btn-primary-sm"
              disabled={counts.selected === 0 || processing || committing}
              style={counts.selected === 0 || processing || committing ? { opacity: 0.5, cursor: "not-allowed" } : undefined}
              onClick={() => void handleCommitSelected()}
            >
              {committing
                ? "Saving to Library…"
                : `Import ${counts.selected} Certificate${counts.selected === 1 ? "" : "s"} to Pending Review`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
