"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ClipboardList, Download, FileUp, Lock, Sparkles } from "lucide-react";

interface EcmImportPopoverProps {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  anchorEl?: HTMLElement | null;
  onClose: () => void;
  onUploadCsvOrPdf: () => void;
  onPasteCsv: () => void;
  onDownloadTemplate: () => void;
  onBulkOcrPdfs: () => void;
  canBulkImport?: boolean;
  onRequireUpgrade?: (featureName: string) => void;
}

export function EcmImportPopover({
  open,
  anchorRef,
  anchorEl,
  onClose,
  onUploadCsvOrPdf,
  onPasteCsv,
  onDownloadTemplate,
  onBulkOcrPdfs,
  canBulkImport = true,
  onRequireUpgrade,
}: EcmImportPopoverProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [rendered, setRendered] = useState(open);
  if (open && !rendered) setRendered(true);
  const [visible, setVisible] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    arrowLeft: number;
    placement: "top" | "bottom";
  }>({ top: 120, left: 16, arrowLeft: 80, placement: "bottom" });

  const updatePosition = useCallback(() => {
    const anchor = anchorEl || anchorRef?.current || null;
    if (!anchor || typeof window === "undefined") return;

    const rect = anchor.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 12;
    const popWidth = Math.min(340, viewportW - margin * 2);
    const popHeight = popoverRef.current?.offsetHeight || 256;
    const gap = 12;

    const anchorCenterX = rect.left + rect.width / 2;

    let left = viewportW <= 520 ? (viewportW - popWidth) / 2 : rect.left - 8;
    left = Math.max(margin, Math.min(left, viewportW - popWidth - margin));

    const spaceBelow = viewportH - rect.bottom - gap - margin;
    const spaceAbove = rect.top - gap - margin;
    let placement: "top" | "bottom" = "bottom";
    let top = rect.bottom + gap;

    if (spaceBelow < popHeight && spaceAbove > spaceBelow) {
      placement = "top";
      top = Math.max(margin, rect.top - popHeight - gap);
    } else if (top + popHeight > viewportH - margin) {
      top = Math.max(margin, viewportH - popHeight - margin);
    }

    const arrowLeft = Math.max(26, Math.min(popWidth - 26, anchorCenterX - left));
    setCoords({ top, left, arrowLeft, placement });
  }, [anchorEl, anchorRef]);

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

  if (!rendered) return null;

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label="Bulk Import Options"
      className={`ecm2-import-popover ${visible ? "is-open" : ""} placement-${coords.placement}`}
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
      }}
    >
      <div
        className="ecm2-import-popover-arrow"
        style={{ left: `${coords.arrowLeft}px` }}
        aria-hidden="true"
      />

      <div className="ecm2-import-popover-list">
        <button
          type="button"
          className="ecm2-import-popover-item is-primary"
          onClick={() => {
            onClose();
            if (!canBulkImport) {
              onRequireUpgrade?.("Bulk CSV & PDF Import");
              return;
            }
            onUploadCsvOrPdf();
          }}
        >
          <span className="ecm2-import-item-left">
            <span className="ecm2-import-item-icon">
              <FileUp size={20} strokeWidth={2} />
            </span>
            <span className="ecm2-import-item-label">Upload CSV or PDF</span>
          </span>
          {!canBulkImport ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "2px 7px",
                borderRadius: "999px",
                background: "#fef3c7",
                color: "#92400e",
                fontSize: "10.5px",
                fontWeight: 700,
              }}
            >
              <Lock size={11} />
              Growth
            </span>
          ) : (
            <ArrowRight size={17} strokeWidth={2.2} className="ecm2-import-item-arrow" />
          )}
        </button>

        <div className="ecm2-import-popover-divider" />

        <button
          type="button"
          className="ecm2-import-popover-item"
          onClick={() => {
            onClose();
            if (!canBulkImport) {
              onRequireUpgrade?.("Bulk CSV Import");
              return;
            }
            onPasteCsv();
          }}
        >
          <span className="ecm2-import-item-left">
            <span className="ecm2-import-item-icon">
              <ClipboardList size={20} strokeWidth={2} />
            </span>
            <span className="ecm2-import-item-label">Paste CSV data</span>
          </span>
          {!canBulkImport ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "2px 7px",
                borderRadius: "999px",
                background: "#fef3c7",
                color: "#92400e",
                fontSize: "10.5px",
                fontWeight: 700,
              }}
            >
              <Lock size={11} />
              Growth
            </span>
          ) : (
            <ArrowRight size={17} strokeWidth={2.2} className="ecm2-import-item-arrow" />
          )}
        </button>

        <div className="ecm2-import-popover-divider" />

        <button
          type="button"
          className="ecm2-import-popover-item"
          onClick={() => {
            onClose();
            onDownloadTemplate();
          }}
        >
          <span className="ecm2-import-item-left">
            <span className="ecm2-import-item-icon">
              <Download size={20} strokeWidth={2} />
            </span>
            <span className="ecm2-import-item-label">Download CSV template</span>
          </span>
          <ArrowRight size={17} strokeWidth={2.2} className="ecm2-import-item-arrow" />
        </button>

        <div className="ecm2-import-popover-divider" />

        <button
          type="button"
          className="ecm2-import-popover-item"
          onClick={() => {
            onClose();
            if (!canBulkImport) {
              onRequireUpgrade?.("Bulk PDF Certificate Scanning");
              return;
            }
            onBulkOcrPdfs();
          }}
        >
          <span className="ecm2-import-item-left">
            <span className="ecm2-import-item-icon">
              <Sparkles size={19} strokeWidth={2} />
            </span>
            <span className="ecm2-import-item-label">Scan Certificate PDFs</span>
          </span>
          {!canBulkImport ? (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "2px 7px",
                borderRadius: "999px",
                background: "#fef3c7",
                color: "#92400e",
                fontSize: "10.5px",
                fontWeight: 700,
              }}
            >
              <Lock size={11} />
              Growth
            </span>
          ) : (
            <ArrowRight size={17} strokeWidth={2.2} className="ecm2-import-item-arrow" />
          )}
        </button>
      </div>
    </div>
  );
}
