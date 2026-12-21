"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calendar, ChevronDown, RotateCcw, X } from "lucide-react";
import { EcmWorkspaceState } from "@/lib/ecm/ecmTypes";
import {
  ExportDateRange,
  buildAuditExportRows,
  buildCleanCsv,
  buildComplianceWorkbookSheets,
  buildCustomerExportRows,
  buildXlsxBlob,
  formatExportDateRangeLabel,
  triggerBrowserDownload,
} from "@/lib/ecm/ecmExport";

type DatePreset = "all" | "30d" | "quarter" | "year" | "custom";

interface EcmExportPopoverProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  anchorEl?: HTMLElement | null;
  ws: EcmWorkspaceState;
  canExportAudit?: boolean;
  formatAuditAction: (raw: string) => { label: string; category: string };
  onClose: () => void;
  onOpenAuditZip: (dateRange?: ExportDateRange) => void;
  onToast: (msg: string) => void;
}

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function getPresetRange(preset: DatePreset): ExportDateRange {
  const today = new Date();
  if (preset === "30d") {
    const start = new Date(today);
    start.setDate(start.getDate() - 30);
    return { start: toYmd(start), end: toYmd(today) };
  }
  if (preset === "quarter") {
    const qStartMonth = Math.floor(today.getMonth() / 3) * 3;
    const start = new Date(today.getFullYear(), qStartMonth, 1);
    return { start: toYmd(start), end: toYmd(today) };
  }
  if (preset === "year") {
    const start = new Date(today.getFullYear(), 0, 1);
    const end = new Date(today.getFullYear(), 11, 31);
    return { start: toYmd(start), end: toYmd(end) };
  }
  return {};
}

function XlsxTileIcon() {
  return (
    <svg width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="ecmXlsxBg" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22c55e" />
          <stop offset="55%" stopColor="#16a34a" />
          <stop offset="100%" stopColor="#15803d" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="32" height="32" rx="7" fill="url(#ecmXlsxBg)" />
      <path d="M4 20H20V36H11C7.134 36 4 32.866 4 29V20Z" fill="#0f6b32" fillOpacity="0.35" />
      <path d="M20 4H29C32.866 4 36 7.134 36 11V20H20V4Z" fill="#4ade80" fillOpacity="0.22" />
      <path
        d="M14.2 13.5L20 20.6L25.8 13.5M14.2 26.5L20 19.4L25.8 26.5"
        stroke="#ffffff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CsvTileIcon() {
  return (
    <svg width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <path
        d="M10 6.5C10 5.672 10.672 5 11.5 5H24.2L31 11.8V33.5C31 34.328 30.328 35 29.5 35H11.5C10.672 35 10 34.328 10 33.5V6.5Z"
        fill="#ffffff"
        stroke="#0b1633"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path d="M23.5 5.2V12.2H30.5" stroke="#0b1633" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <text
        x="20.5"
        y="25.5"
        textAnchor="middle"
        fill="#0b1633"
        fontSize="8.8"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.3"
      >
        CSV
      </text>
    </svg>
  );
}

function ZipTileIcon() {
  return (
    <svg width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="ecmZipBg" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#facc15" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <path
        d="M6 10C6 7.79 7.79 6 10 6H25.5L34 14.5V30C34 32.21 32.21 34 30 34H10C7.79 34 6 32.21 6 30V10Z"
        fill="url(#ecmZipBg)"
      />
      <path d="M25.2 6.2V13.8C25.2 14.35 25.65 14.8 26.2 14.8H33.8L25.2 6.2Z" fill="#d97706" fillOpacity="0.32" />
      <rect x="9.5" y="9.5" width="3.5" height="2" rx="0.6" fill="#ffffff" fillOpacity="0.65" />
      <rect x="14" y="9.5" width="3.5" height="2" rx="0.6" fill="#ffffff" fillOpacity="0.65" />
      <rect x="9.5" y="12.5" width="6.5" height="1.8" rx="0.6" fill="#ffffff" fillOpacity="0.45" />
      <text
        x="20"
        y="26.5"
        textAnchor="middle"
        fill="#ffffff"
        fontSize="11"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
        letterSpacing="0.4"
      >
        ZIP
      </text>
    </svg>
  );
}

export function EcmExportPopover({
  open,
  anchorRef,
  anchorEl,
  ws,
  canExportAudit = true,
  formatAuditAction,
  onClose,
  onOpenAuditZip,
  onToast,
}: EcmExportPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [rendered, setRendered] = useState(open);
  if (open && !rendered) setRendered(true);
  const [visible, setVisible] = useState(false);
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [preset, setPreset] = useState<DatePreset>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    arrowLeft: number;
    placement: "top" | "bottom";
  }>({ top: 120, left: 24, arrowLeft: 190, placement: "top" });

  const activeRange: ExportDateRange | undefined = useMemo(() => {
    if (!startDate && !endDate) return undefined;
    return { start: startDate || undefined, end: endDate || undefined };
  }, [startDate, endDate]);

  const previewCounts = useMemo(() => {
    if (!rendered || !showDateFilter) return { customerRows: 0, auditEvents: 0 };
    const cust = buildCustomerExportRows(ws, "ALL", activeRange);
    const audit = buildAuditExportRows(ws.auditEvents || [], formatAuditAction, activeRange);
    return { customerRows: cust.rows.length, auditEvents: audit.count };
  }, [rendered, showDateFilter, ws, activeRange, formatAuditAction]);

  const updatePosition = useCallback(() => {
    const anchor = anchorEl || anchorRef?.current || null;
    if (!anchor || typeof window === "undefined") return;
    const rect = anchor.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 12;
    const popWidth = Math.min(392, viewportW - margin * 2);
    const popHeight = popoverRef.current?.offsetHeight || (showDateFilter ? 315 : 215);
    const gap = 14;

    const anchorCenterX = rect.left + rect.width / 2;
    let left = viewportW <= 520 ? (viewportW - popWidth) / 2 : anchorCenterX - popWidth / 2;
    left = Math.max(margin, Math.min(left, viewportW - popWidth - margin));

    const spaceAbove = rect.top - gap - margin;
    const spaceBelow = viewportH - rect.bottom - gap - margin;
    let placement: "top" | "bottom" = "top";
    let top = rect.top - popHeight - gap;
    if (spaceAbove < popHeight && spaceBelow > spaceAbove) {
      placement = "bottom";
      top = Math.min(rect.bottom + gap, Math.max(margin, viewportH - popHeight - margin));
    } else if (top < margin) {
      top = margin;
    }

    const arrowLeft = Math.max(28, Math.min(popWidth - 28, anchorCenterX - left));
    setCoords({ top, left, arrowLeft, placement });
  }, [anchorEl, anchorRef, showDateFilter]);

  useEffect(() => {
    if (open) {
      const raf1 = requestAnimationFrame(() => {
        updatePosition();
        requestAnimationFrame(() => {
          updatePosition();
          setVisible(true);
        });
      });
      return () => cancelAnimationFrame(raf1);
    } else {
      const raf0 = requestAnimationFrame(() => setVisible(false));
      const timer = window.setTimeout(() => setRendered(false), 320);
      return () => {
        cancelAnimationFrame(raf0);
        window.clearTimeout(timer);
      };
    }
  }, [open, updatePosition]);

  useEffect(() => {
    if (!rendered) return;
    updatePosition();
    const handleReposition = () => updatePosition();
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const activeAnchor = anchorEl || anchorRef?.current || null;
      if (popoverRef.current?.contains(target)) return;
      if (activeAnchor?.contains(target)) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [rendered, updatePosition, onClose, anchorEl, anchorRef]);

  useEffect(() => {
    if (rendered) {
      const raf = requestAnimationFrame(() => updatePosition());
      return () => cancelAnimationFrame(raf);
    }
  }, [showDateFilter, preset, rendered, updatePosition]);

  if (!rendered) return null;

  const fileSuffix = activeRange
    ? `${activeRange.start || "start"}_to_${activeRange.end || "today"}`
    : new Date().toISOString().slice(0, 10);

  const handleSelectPreset = (next: DatePreset) => {
    setPreset(next);
    if (next === "all") {
      setStartDate("");
      setEndDate("");
    } else if (next === "custom") {
      if (!startDate && !endDate) {
        const y = new Date().getFullYear();
        setStartDate(`${y}-01-01`);
        setEndDate(toYmd(new Date()));
      }
    } else {
      const r = getPresetRange(next);
      setStartDate(r.start || "");
      setEndDate(r.end || "");
    }
  };

  const guardExportPerm = (): boolean => {
    if (!canExportAudit) {
      onToast("Your role does not have permission to export audit logs, email logs, or Tax IDs.");
      onClose();
      return false;
    }
    return true;
  };

  const handleExportXlsx = () => {
    if (!guardExportPerm()) return;
    const sheets = buildComplianceWorkbookSheets(ws, "ALL", formatAuditAction, activeRange);
    const blob = buildXlsxBlob(sheets);
    triggerBrowserDownload(blob, `compliance_report_${fileSuffix}.xlsx`);
    onToast(
      activeRange
        ? `Exported Excel workbook (${formatExportDateRangeLabel(activeRange)}).`
        : "Exported Excel / Google Sheets workbook (.xlsx)."
    );
    onClose();
  };

  const handleExportCsv = () => {
    if (!guardExportPerm()) return;
    const { headers, rows } = buildCustomerExportRows(ws, "ALL", activeRange);
    const csv = buildCleanCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    triggerBrowserDownload(blob, `customers_exemptions_${fileSuffix}.csv`);
    onToast(
      activeRange
        ? `Exported ${rows.length} customer row${rows.length === 1 ? "" : "s"} (${formatExportDateRangeLabel(activeRange)}).`
        : `Exported Customers & Certificates CSV (${rows.length} rows).`
    );
    onClose();
  };

  const handleExportZip = () => {
    if (!guardExportPerm()) return;
    onClose();
    onOpenAuditZip(activeRange);
  };

  const handleExportAudit = () => {
    if (!guardExportPerm()) return;
    const { headers, rows, count } = buildAuditExportRows(
      ws.auditEvents || [],
      formatAuditAction,
      activeRange
    );
    const csv = buildCleanCsv(headers, rows);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    triggerBrowserDownload(blob, `audit_trail_${fileSuffix}.csv`);
    onToast(
      activeRange
        ? `Exported ${count} audit event${count === 1 ? "" : "s"} (${formatExportDateRangeLabel(activeRange)}).`
        : `Exported Audit Trail CSV (${count} events).`
    );
    onClose();
  };

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Export Data"
      className={`ecm2-export-popover ${visible ? "is-open" : ""} placement-${coords.placement}`}
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
      }}
    >
      <div
        className="ecm2-export-popover-arrow"
        style={{ left: `${coords.arrowLeft}px` }}
        aria-hidden="true"
      />

      <div className="ecm2-export-popover-head">
        <h3 className="ecm2-export-popover-title">Export Data</h3>
        <button
          type="button"
          className="ecm2-export-popover-close"
          aria-label="Close export menu"
          onClick={onClose}
        >
          <X size={20} strokeWidth={2.2} />
        </button>
      </div>

      <div className="ecm2-export-tile-grid">
        <button
          type="button"
          className="ecm2-export-tile"
          onClick={handleExportXlsx}
          title="Multi-tab Excel / Google Sheets compliance workbook"
        >
          <span className="ecm2-export-tile-icon">
            <XlsxTileIcon />
          </span>
          <span className="ecm2-export-tile-label">XLSX</span>
        </button>

        <button
          type="button"
          className="ecm2-export-tile"
          onClick={handleExportCsv}
          title="Customers & exemption certificates spreadsheet (.csv)"
        >
          <span className="ecm2-export-tile-icon">
            <CsvTileIcon />
          </span>
          <span className="ecm2-export-tile-label">CSV</span>
        </button>

        <button
          type="button"
          className="ecm2-export-tile"
          onClick={handleExportZip}
          title="Filtered Audit Package (.zip) with PDFs, index & history"
        >
          <span className="ecm2-export-tile-icon">
            <ZipTileIcon />
          </span>
          <span className="ecm2-export-tile-label">ZIP</span>
        </button>

        <button
          type="button"
          className="ecm2-export-tile"
          onClick={handleExportAudit}
          title="Audit Trail history log (.csv)"
        >
          <span className="ecm2-export-tile-icon">
            <CsvTileIcon />
          </span>
          <span className="ecm2-export-tile-label">Audit</span>
        </button>
      </div>

      {/* Discreet Date-Wise Filter Bar */}
      <div className="ecm2-export-date-bar">
        <button
          type="button"
          className="ecm2-export-date-toggle"
          onClick={() => setShowDateFilter((prev) => !prev)}
          aria-expanded={showDateFilter}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Calendar size={13} color="#2c5e3f" />
            <span>Filter by date</span>
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <span className={`ecm2-export-date-pill ${activeRange ? "active" : ""}`}>
              {formatExportDateRangeLabel(activeRange)}
            </span>
            <ChevronDown
              size={14}
              color="#64748b"
              style={{
                transform: showDateFilter ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 280ms ease",
              }}
            />
          </span>
        </button>

        {showDateFilter && (
          <div className="ecm2-export-date-panel">
            <div className="ecm2-export-preset-row">
              {(
                [
                  { id: "all", label: "All Dates" },
                  { id: "30d", label: "Last 30d" },
                  { id: "quarter", label: "This Quarter" },
                  { id: "year", label: "This Year" },
                  { id: "custom", label: "Custom" },
                ] as { id: DatePreset; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`ecm2-export-preset-btn ${preset === item.id ? "active" : ""}`}
                  onClick={() => handleSelectPreset(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="ecm2-export-date-inputs">
              <label>
                <span>From</span>
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPreset("custom");
                  }}
                />
              </label>
              <label>
                <span>To</span>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPreset("custom");
                  }}
                />
              </label>
            </div>
            {startDate && endDate && startDate > endDate && (
              <div style={{ fontSize: "11px", color: "#b91c1c", marginTop: "4px" }}>
                &ldquo;From&rdquo; date must be on or before &ldquo;To&rdquo; date.
              </div>
            )}

            <div className="ecm2-export-date-meta">
              <span>
                {previewCounts.customerRows} record{previewCounts.customerRows === 1 ? "" : "s"} ·{" "}
                {previewCounts.auditEvents} audit event{previewCounts.auditEvents === 1 ? "" : "s"}
              </span>
              {activeRange && (
                <button
                  type="button"
                  className="ecm2-export-date-reset"
                  onClick={() => handleSelectPreset("all")}
                >
                  <RotateCcw size={11} /> Reset
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
