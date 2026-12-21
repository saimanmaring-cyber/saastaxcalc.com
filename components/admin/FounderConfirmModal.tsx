"use client";

import React, { useEffect } from "react";
import { AlertTriangle, HelpCircle, X } from "lucide-react";

export interface FounderConfirmModalProps {
  open: boolean;
  tone?: "danger" | "warn" | "primary";
  title: string;
  description: string;
  confirmButtonLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
}

export function FounderConfirmModal({
  open,
  tone = "warn",
  title,
  description,
  confirmButtonLabel,
  busy = false,
  onCancel,
  onConfirm,
}: FounderConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, onCancel]);

  if (!open) return null;

  const isDanger = tone === "danger";
  const isPrimary = tone === "primary";
  const accentBg = isDanger ? "#fdf1ee" : isPrimary ? "#edf2e6" : "#fbf3e1";
  const accentBorder = isDanger ? "#ebbdb6" : isPrimary ? "#c5cfb8" : "#e7d19f";
  const accentText = isDanger ? "#9a291a" : isPrimary ? "#17231d" : "#8f361d";
  const btnClass = isDanger
    ? "stc-adm-btn-danger"
    : isPrimary
    ? "stc-adm-btn-primary"
    : "stc-adm-btn-warn";

  return (
    <div
      className="stc-adm-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stc-founder-confirm-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="stc-adm-modal"
        style={{ maxWidth: 430 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: "14px 16px",
            background: accentBg,
            borderBottom: `1px solid ${accentBorder}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div
            id="stc-founder-confirm-title"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              fontSize: 14,
              fontWeight: 800,
              color: accentText,
            }}
          >
            {isPrimary ? <HelpCircle size={16} /> : <AlertTriangle size={16} />}
            <span>{title}</span>
          </div>
          <button
            type="button"
            className="stc-adm-btn-ghost stc-adm-btn-sm"
            aria-label="Close confirmation dialog"
            disabled={busy}
            onClick={onCancel}
            style={{ padding: 4 }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            padding: "16px",
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: "#1e2d24" }}>
            {description}
          </p>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
              paddingTop: 2,
              flexWrap: "wrap",
            }}
          >
            <button
              type="button"
              className="stc-adm-btn-secondary"
              disabled={busy}
              onClick={onCancel}
            >
              Cancel
            </button>
            <button
              type="button"
              className={btnClass}
              disabled={busy}
              onClick={() => void onConfirm()}
            >
              {busy ? "Working…" : confirmButtonLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
