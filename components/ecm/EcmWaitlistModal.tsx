"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Mail, X } from "lucide-react";
import { ECM_PLAN_LIMITS, EcmUserAccount } from "@/lib/ecm/ecmTypes";

export interface EcmWaitlistModalProps {
  planTier?: EcmUserAccount["planTier"];
  billingInterval?: "monthly" | "annual";
  defaultEmail?: string;
  defaultName?: string;
  companyName?: string;
  source?: string;
  onClose: () => void;
  onSuccess?: (email: string) => void;
}

export function EcmWaitlistModal({
  planTier,
  billingInterval = "monthly",
  defaultEmail = "",
  defaultName = "",
  companyName = "",
  source = "website",
  onClose,
  onSuccess,
}: EcmWaitlistModalProps) {
  const [email, setEmail] = useState(defaultEmail);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);

  const resolvedTier: EcmUserAccount["planTier"] = planTier || "growth";
  const meta = ECM_PLAN_LIMITS[resolvedTier] || ECM_PLAN_LIMITS.growth;
  const titleText = planTier
    ? `Join ${meta.label} Waitlist`
    : "Join SaaSTaxCalc Waitlist";
  const subtitleText = planTier
    ? `Reserve ${meta.label} (${billingInterval === "annual" ? meta.priceAnnual : meta.priceMonthly}) and get early access when billing opens.`
    : "Enter your work email for early access and launch pricing when billing opens.";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError("Please enter a valid work email address.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ecm/waitlist/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: clean,
          fullName: defaultName,
          companyName,
          planTier: resolvedTier,
          billingInterval,
          source,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setError(data?.error || "Could not join the waitlist right now. Please try again.");
        return;
      }
      setJoined(true);
      onSuccess?.(clean);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titleText}
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 200,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
        background: "rgba(9, 18, 36, 0.48)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
      }}
    >
      {/* Frosted glass outer halo matching reference card */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: "388px",
          padding: "7px",
          borderRadius: "24px",
          background: "rgba(255, 255, 255, 0.28)",
          border: "1px solid rgba(255, 255, 255, 0.45)",
          boxShadow: "0 24px 64px rgba(7, 20, 48, 0.34)",
        }}
      >
        <div
          style={{
            position: "relative",
            background: "#ffffff",
            borderRadius: "18px",
            overflow: "hidden",
            fontFamily:
              'var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif)',
          }}
        >
          {/* Soft luminous top gradient banner */}
          <div
            style={{
              position: "relative",
              padding: "30px 22px 14px",
              background:
                "linear-gradient(180deg, #bfdbfe 0%, #dbeafe 42%, #eff6ff 72%, #ffffff 100%)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
            }}
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close waitlist popup"
              style={{
                position: "absolute",
                top: "12px",
                right: "12px",
                width: "28px",
                height: "28px",
                borderRadius: "999px",
                border: "1px solid rgba(11, 34, 71, 0.1)",
                background: "rgba(255, 255, 255, 0.78)",
                color: "#334155",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <X size={14} />
            </button>

            {/* Centered glossy rounded-square SaaSTaxCalc mascot logo badge */}
            <div
              style={{
                width: "60px",
                height: "60px",
                borderRadius: "16px",
                background: joined
                  ? "linear-gradient(145deg, #22c55e 0%, #15803d 100%)"
                  : "#0b2247",
                color: "#ffffff",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                border: "2px solid rgba(255, 255, 255, 0.85)",
                boxShadow: joined
                  ? "0 10px 22px -6px rgba(22, 163, 74, 0.5)"
                  : "0 10px 24px -6px rgba(11, 34, 71, 0.45)",
                marginBottom: "16px",
              }}
            >
              {joined ? (
                <CheckCircle2 size={28} />
              ) : (
                <img
                  src="/logo-waitlist.webp"
                  alt="SaaSTaxCalc Logo"
                  width={60}
                  height={60}
                  decoding="async"
                  fetchPriority="high"
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              )}
            </div>

            <h3
              style={{
                margin: "0 0 6px",
                fontSize: "18px",
                fontWeight: 800,
                letterSpacing: "-0.02em",
                color: "#0b2247",
                lineHeight: 1.2,
              }}
            >
              {joined ? "You're on the waitlist!" : titleText}
            </h3>

            <p
              style={{
                margin: 0,
                fontSize: "12.8px",
                color: "#475569",
                lineHeight: 1.45,
                maxWidth: "300px",
              }}
            >
              {joined
                ? `We've saved ${email.trim().toLowerCase()} and sent a confirmation to your inbox.`
                : subtitleText}
            </p>
          </div>

          {joined ? (
            <div
              style={{
                padding: "12px 22px 20px",
                borderTop: "1px solid #f1f5f9",
                display: "flex",
                justifyContent: "center",
              }}
            >
              <button
                type="button"
                onClick={onClose}
                style={{
                  width: "100%",
                  height: "40px",
                  borderRadius: "999px",
                  border: "1.5px solid #061530",
                  background: "#0b2247",
                  color: "#ffffff",
                  fontSize: "13.5px",
                  fontWeight: 700,
                  cursor: "pointer",
                  boxShadow: "0 2px 0 #061530",
                }}
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit}>
              <div style={{ padding: "8px 22px 16px" }}>
                <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
                  <Mail
                    size={15}
                    color="#64748b"
                    style={{ position: "absolute", left: "14px", pointerEvents: "none" }}
                  />
                  <input
                    type="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your work email..."
                    aria-label="Work email address"
                    style={{
                      width: "100%",
                      height: "42px",
                      padding: "0 14px 0 38px",
                      borderRadius: "999px",
                      border: "1.5px solid #cbd5e1",
                      background: "#ffffff",
                      fontSize: "13.5px",
                      color: "#0f172a",
                      outline: "none",
                      boxSizing: "border-box",
                    }}
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    style={{
                      marginTop: "8px",
                      fontSize: "11.8px",
                      fontWeight: 600,
                      color: "#b91c1c",
                      textAlign: "center",
                    }}
                  >
                    {error}
                  </div>
                )}
              </div>

              {/* Clean divider + 2 pill buttons */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "10px",
                  padding: "14px 22px 18px",
                  borderTop: "1px solid #f1f5f9",
                }}
              >
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    height: "40px",
                    borderRadius: "999px",
                    border: "1.5px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#0b2247",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Maybe later
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  style={{
                    height: "40px",
                    borderRadius: "999px",
                    border: "1.5px solid #061530",
                    background: "#0b2247",
                    color: "#ffffff",
                    fontSize: "13px",
                    fontWeight: 700,
                    cursor: busy ? "wait" : "pointer",
                    opacity: busy ? 0.78 : 1,
                    boxShadow: "0 2px 0 #061530",
                  }}
                >
                  {busy ? "Joining…" : "Join waitlist"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

/** Reusable button that opens the Join Waitlist popup from any Server or Client page */
export function WaitlistTriggerButton({
  children,
  className,
  style,
  planTier,
  billingInterval = "monthly",
  source = "website",
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  planTier?: EcmUserAccount["planTier"];
  billingInterval?: "monthly" | "annual";
  source?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={className}
        style={style}
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && (
        <EcmWaitlistModal
          planTier={planTier}
          billingInterval={billingInterval}
          source={source}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
