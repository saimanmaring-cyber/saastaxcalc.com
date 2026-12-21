"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";
import { matchesConfirmTarget } from "@/lib/admin/founderConfirmGuard";

export interface FounderDangerConfirmModalProps {
  open: boolean;
  tone?: "danger" | "warn";
  title: string;
  description: string;
  consequences?: string[];
  targetLabel: string;
  expectedText: string;
  confirmButtonLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (typedText: string) => Promise<void> | void;
}

export function FounderDangerConfirmModal({
  open,
  tone = "danger",
  title,
  description,
  consequences,
  targetLabel,
  expectedText,
  confirmButtonLabel,
  busy = false,
  onCancel,
  onConfirm,
}: FounderDangerConfirmModalProps) {
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (open) {
      setTyped("");
    }
  }, [open, expectedText, title]);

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

  const isMatch = matchesConfirmTarget(typed, expectedText);
  const isDanger = tone === "danger";
  const accentBg = isDanger ? "#fdf1ee" : "#fbf3e1";
  const accentBorder = isDanger ? "#ebbdb6" : "#e7d19f";
  const accentText = isDanger ? "#9a291a" : "#8f361d";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMatch || busy) return;
    void onConfirm(typed.trim());
  };

  return (
    <div
      className="stc-adm-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stc-danger-confirm-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="stc-adm-modal"
        style={{ maxWidth: 460 }}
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
            id="stc-danger-confirm-title"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 8,
              fontSize: 14,
              fontWeight: 800,
              color: accentText,
            }}
          >
            <AlertTriangle size={16} />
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

        <form
          onSubmit={handleSubmit}
          style={{
            padding: "16px",
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: "#1e2d24" }}>
            {description}
          </p>

          {consequences && consequences.length > 0 && (
            <ul
              style={{
                margin: 0,
                padding: "9px 12px 9px 26px",
                borderRadius: 10,
                background: "#f3f5ec",
                border: "1px solid #dfe4d6",
                fontSize: 12,
                lineHeight: 1.55,
                color: "#3f4d43",
              }}
            >
              {consequences.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}

          <div className="stc-adm-field" style={{ gap: 6 }}>
            <label className="stc-adm-label" htmlFor="stc-danger-confirm-input">
              {targetLabel}:{" "}
              <span
                className="stc-adm-mono"
                style={{
                  display: "inline-block",
                  padding: "2px 7px",
                  borderRadius: 6,
                  background: accentBg,
                  border: `1px solid ${accentBorder}`,
                  color: accentText,
                  userSelect: "all",
                  wordBreak: "break-word",
                }}
              >
                {expectedText}
              </span>
            </label>
            <input
              id="stc-danger-confirm-input"
              type="text"
              className="stc-adm-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={expectedText}
              autoFocus
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              disabled={busy}
            />
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
              paddingTop: 4,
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
              type="submit"
              className={isDanger ? "stc-adm-btn-danger" : "stc-adm-btn-warn"}
              disabled={!isMatch || busy}
            >
              {busy ? "Working…" : confirmButtonLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
