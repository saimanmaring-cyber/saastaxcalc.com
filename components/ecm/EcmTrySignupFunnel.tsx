"use client";

import React, { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  X,
} from "lucide-react";
import { ECM_PLAN_LIMITS, type EcmUserAccount } from "@/lib/ecm/ecmTypes";
import { registerWorkspaceWithCloud, sendSignupVerificationOtp } from "@/lib/ecm/ecmWorkflow";
import { describeNewPasswordProblem, NEW_PASSWORD_MIN_LENGTH } from "@/lib/ecm/ecmPasswordPolicy";

type EcmPlanTier = EcmUserAccount["planTier"];

function allowDesktopAutoFocus(): boolean {
  if (typeof window === "undefined") return false;
  if (window.innerWidth <= 1024) return false;
  if (window.matchMedia?.("(pointer: coarse)").matches) return false;
  if (typeof navigator !== "undefined" && navigator.maxTouchPoints > 0) return false;
  return true;
}

interface EcmTrySignupFunnelProps {
  open: boolean;
  onClose: () => void;
  defaultPlanTier?: EcmPlanTier;
}

const FUNNEL_PLANS: {
  tier: EcmPlanTier;
  name: string;
  monthlyPrice: number;
  annualMonthlyEquiv: number;
  highlight?: string;
  summary: string;
}[] = [
  {
    tier: "starter",
    name: "Starter",
    monthlyPrice: 29,
    annualMonthlyEquiv: 23,
    summary: `${ECM_PLAN_LIMITS.starter.maxCerts} certificates · ${ECM_PLAN_LIMITS.starter.maxSeats} seats`,
  },
  {
    tier: "growth",
    name: "Growth",
    monthlyPrice: 79,
    annualMonthlyEquiv: 62,
    highlight: "Popular",
    summary: `${ECM_PLAN_LIMITS.growth.maxCerts} certificates · ${ECM_PLAN_LIMITS.growth.maxSeats} seats · Bulk import`,
  },
  {
    tier: "firm",
    name: "CPA & Firm",
    monthlyPrice: 149,
    annualMonthlyEquiv: 119,
    summary: `${ECM_PLAN_LIMITS.firm.maxCerts.toLocaleString()} certificates · Unlimited seats`,
  },
];

type FunnelStep = 1 | 2 | 3 | 4 | 5;

const STEP_META: Record<FunnelStep, { title: string; subtitle: string }> = {
  1: {
    title: "Create your account",
    subtitle: "Start with your work email and name. No card needed.",
  },
  2: {
    title: "Your company",
    subtitle: "We'll set up your workspace and buyer upload portal with this name.",
  },
  3: {
    title: "Choose a plan",
    subtitle: "Every plan starts with a 14-day free trial. Switch or cancel anytime.",
  },
  4: {
    title: "Set a password",
    subtitle: "Keep your exemption certificates and audit history secure.",
  },
  5: {
    title: "Check your inbox",
    subtitle: "Enter the 6-digit code sent to your email.",
  },
};

export function EcmTrySignupFunnel({
  open,
  onClose,
  defaultPlanTier = "growth",
}: EcmTrySignupFunnelProps) {
  const [step, setStep] = useState<FunnelStep>(1);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [planTier, setPlanTier] = useState<EcmPlanTier>(defaultPlanTier);
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual">("annual");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const isLocalHost =
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname === "app.localhost");

  const getDashboardRedirectUrl = () => {
    if (typeof window === "undefined") return "/exemptions/dashboard/";
    const host = window.location.hostname.toLowerCase();
    if (host === "app.saastaxcalc.com" || host === "app.localhost") return "/dashboard/";
    if (host === "saastaxcalc.com" || host === "www.saastaxcalc.com") {
      return "https://app.saastaxcalc.com/dashboard/";
    }
    return "/exemptions/dashboard/";
  };

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid work email address.");
      return;
    }
    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    setStep(2);
  };

  const handleStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (companyName.trim().length < 2) {
      setError("Please enter your company name.");
      return;
    }
    setStep(3);
  };

  const handleStep3Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setStep(4);
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError("");
    setNotice("");
    const cleanEmail = email.trim().toLowerCase();
    const passwordIssue = describeNewPasswordProblem(password, cleanEmail);
    if (passwordIssue) {
      setError(passwordIssue);
      return;
    }
    if (!acceptedTerms) {
      setError("Please agree to the Terms of Service, Privacy Policy, and Refund Policy to continue.");
      return;
    }

    setBusy(true);
    try {
      const otpRes = await sendSignupVerificationOtp({
        email: cleanEmail,
        fullName: fullName.trim(),
        companyName: companyName.trim(),
      });
      if (otpRes.status === "failed") {
        setError(otpRes.error || "Could not send verification code. Please try again.");
        setBusy(false);
        return;
      }
      setNotice(`Verification code sent to ${cleanEmail}.`);
      setStep(5);
    } catch {
      setError("Network error while sending verification code. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cleanOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError("Please enter the 6-digit code sent to your email.");
      return;
    }
    setBusy(true);
    try {
      const res = await registerWorkspaceWithCloud({
        companyName: companyName.trim(),
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        planTier,
        billingInterval,
        otpCode: cleanOtp,
      });
      if (!res.ok) {
        setError(res.error || "Verification failed. Please check the 6-digit code and try again.");
        setBusy(false);
        return;
      }
      window.location.href = getDashboardRedirectUrl();
    } catch {
      setError("Network error creating your workspace. Please try again.");
      setBusy(false);
    }
  };

  const selectedPlan = FUNNEL_PLANS.find((p) => p.tier === planTier) || FUNNEL_PLANS[1];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create your SaaSTaxCalc account"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10050,
        background: "rgba(17, 29, 22, 0.52)",
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "14px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="ecm-signup-card"
        style={{
          width: "100%",
          maxWidth: "456px",
          maxHeight: "92dvh",
          display: "flex",
          flexDirection: "column",
          borderRadius: "20px",
          background: "#faf8f3",
          border: "1px solid #d8dfd0",
          boxShadow: "0 28px 72px rgba(15, 29, 21, 0.28), 0 2px 10px rgba(15, 29, 21, 0.06)",
          overflow: "hidden",
        }}
      >
        {/* Clean Light Editorial Header */}
        <div
          style={{
            padding: "20px 24px 16px",
            background: "#ffffff",
            borderBottom: "1px solid #e7ece0",
            flexShrink: 0,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "12px",
              marginBottom: "16px",
            }}
          >
            <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
              <span
                aria-hidden="true"
                style={{
                  width: "24px",
                  height: "24px",
                  borderRadius: "7px",
                  background: "#193b25",
                  color: "#ffffff",
                  fontSize: "12.5px",
                  fontWeight: 800,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  letterSpacing: "-0.02em",
                }}
              >
                S
              </span>
              <span style={{ fontSize: "13.5px", fontWeight: 800, color: "#17231d", letterSpacing: "-0.015em" }}>
                SaaSTaxCalc
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close registration popup"
              style={{
                width: "30px",
                height: "30px",
                borderRadius: "8px",
                border: "1px solid #e2e7da",
                background: "#faf8f3",
                color: "#516058",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
              }}
            >
              <X size={15} />
            </button>
          </div>

          {/* Slim 5-segment progress indicator */}
          <div
            aria-label={`Progress: ${step} of 5`}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5, 1fr)",
              gap: "6px",
              marginBottom: "16px",
            }}
          >
            {[1, 2, 3, 4, 5].map((idx) => (
              <span
                key={idx}
                style={{
                  height: "3px",
                  borderRadius: "999px",
                  background: idx <= step ? "#193b25" : "#dfe4d6",
                  transition: "background 240ms ease",
                }}
              />
            ))}
          </div>

          <h2
            style={{
              margin: 0,
              fontSize: "21px",
              fontWeight: 800,
              lineHeight: 1.2,
              letterSpacing: "-0.02em",
              color: "#17231d",
            }}
          >
            {STEP_META[step].title}
          </h2>
          <p
            style={{
              margin: "5px 0 0",
              fontSize: "13px",
              color: "#516058",
              lineHeight: 1.45,
            }}
          >
            {STEP_META[step].subtitle}
          </p>
        </div>

        {/* Scrollable Step Body */}
        <div
          style={{
            padding: "20px 24px 22px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "14px",
          }}
        >
          {error && (
            <div
              role="alert"
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                fontSize: "12.5px",
                fontWeight: 600,
                lineHeight: 1.4,
              }}
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                background: "#edf7f0",
                border: "1px solid #b7dfc4",
                color: "#193b25",
                fontSize: "12.5px",
                fontWeight: 600,
                lineHeight: 1.4,
              }}
            >
              {notice}
            </div>
          )}

          {/* STEP 1: Work Email + Full Name */}
          {step === 1 && (
            <form
              onSubmit={handleStep1Next}
              style={{ display: "flex", flexDirection: "column", gap: "13px", animation: "ecmFunnelSlide 220ms ease-out" }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#17231d" }}>Work Email</span>
                <div style={{ position: "relative" }}>
                  <Mail
                    size={15}
                    style={{ position: "absolute", left: "13px", top: "50%", transform: "translateY(-50%)", color: "#76857a" }}
                  />
                  <input
                    className="ecm-signup-input"
                    type="email"
                    required
                    autoFocus={allowDesktopAutoFocus()}
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError("");
                    }}
                  />
                </div>
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#17231d" }}>Full Name</span>
                <div style={{ position: "relative" }}>
                  <User
                    size={15}
                    style={{ position: "absolute", left: "13px", top: "50%", transform: "translateY(-50%)", color: "#76857a" }}
                  />
                  <input
                    className="ecm-signup-input"
                    type="text"
                    required
                    placeholder="Alex Rivera"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (error) setError("");
                    }}
                  />
                </div>
              </label>

              <button type="submit" className="ecm-signup-primary-btn" style={{ marginTop: "4px" }}>
                <span>Continue</span>
                <ArrowRight size={15} />
              </button>

              <p
                style={{
                  margin: "2px 0 0",
                  textAlign: "center",
                  fontSize: "12px",
                  color: "#5b6a60",
                }}
              >
                $0 due today · No card required · All 50 states
              </p>
            </form>
          )}

          {/* STEP 2: Company Name */}
          {step === 2 && (
            <form
              onSubmit={handleStep2Next}
              style={{ display: "flex", flexDirection: "column", gap: "13px", animation: "ecmFunnelSlide 220ms ease-out" }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#17231d" }}>
                  Company Name
                </span>
                <div style={{ position: "relative" }}>
                  <Building2
                    size={15}
                    style={{ position: "absolute", left: "13px", top: "50%", transform: "translateY(-50%)", color: "#76857a" }}
                  />
                  <input
                    className="ecm-signup-input"
                    type="text"
                    required
                    autoFocus={allowDesktopAutoFocus()}
                    placeholder="Acme Cloud Inc."
                    value={companyName}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      if (error) setError("");
                    }}
                  />
                </div>
              </label>

              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "#eef2e4",
                  border: "1px solid #dfe4d6",
                  fontSize: "12px",
                  color: "#384a3e",
                  lineHeight: 1.45,
                }}
              >
                Account for <strong>{fullName}</strong> ({email.trim().toLowerCase()})
              </div>

              <div style={{ display: "flex", gap: "8px", marginTop: "2px" }}>
                <button
                  type="button"
                  className="ecm-signup-back-btn"
                  onClick={() => {
                    setError("");
                    setStep(1);
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <button type="submit" className="ecm-signup-primary-btn" style={{ flex: 1 }}>
                  <span>Choose plan</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </form>
          )}

          {/* STEP 3: Plans & Billing */}
          {step === 3 && (
            <form
              onSubmit={handleStep3Next}
              style={{ display: "flex", flexDirection: "column", gap: "12px", animation: "ecmFunnelSlide 220ms ease-out" }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "#17231d" }}>
                  Billing after free trial
                </span>
                <div
                  style={{
                    display: "inline-flex",
                    background: "#eef2e4",
                    borderRadius: "999px",
                    padding: "3px",
                    border: "1px solid #dfe4d6",
                  }}
                >
                  {(["monthly", "annual"] as const).map((interval) => (
                    <button
                      key={interval}
                      type="button"
                      onClick={() => setBillingInterval(interval)}
                      style={{
                        border: "none",
                        borderRadius: "999px",
                        padding: "5px 11px",
                        fontSize: "11.5px",
                        fontWeight: 700,
                        cursor: "pointer",
                        background: billingInterval === interval ? "#193b25" : "transparent",
                        color: billingInterval === interval ? "#ffffff" : "#465347",
                      }}
                    >
                      {interval === "annual" ? "Annual · Save 20%" : "Monthly"}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {FUNNEL_PLANS.map((p) => {
                  const selected = planTier === p.tier;
                  const price = billingInterval === "annual" ? p.annualMonthlyEquiv : p.monthlyPrice;
                  return (
                    <button
                      key={p.tier}
                      type="button"
                      onClick={() => setPlanTier(p.tier)}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        padding: "12px 14px",
                        borderRadius: "12px",
                        border: selected ? "1.5px solid #193b25" : "1px solid #d8dfd0",
                        background: selected ? "#edf4ea" : "#ffffff",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        transition: "border-color 150ms ease, background 150ms ease",
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "7px", flexWrap: "wrap" }}>
                          <span style={{ fontSize: "14px", fontWeight: 800, color: "#17231d" }}>
                            {p.name}
                          </span>
                          {p.highlight && (
                            <span
                              style={{
                                fontSize: "10px",
                                fontWeight: 700,
                                color: "#193b25",
                                background: "#dcead8",
                                padding: "2px 7px",
                                borderRadius: "999px",
                              }}
                            >
                              {p.highlight}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#516058", marginTop: "2px" }}>
                          {p.summary}
                        </div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div style={{ fontSize: "16px", fontWeight: 800, color: "#193b25" }}>
                          ${price}
                          <span style={{ fontSize: "11px", fontWeight: 600, color: "#516058" }}>/mo</span>
                        </div>
                        <div style={{ fontSize: "10.5px", color: "#1e6b45", fontWeight: 700 }}>
                          14 days free
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", gap: "8px", marginTop: "2px" }}>
                <button
                  type="button"
                  className="ecm-signup-back-btn"
                  onClick={() => {
                    setError("");
                    setStep(2);
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <button type="submit" className="ecm-signup-primary-btn" style={{ flex: 1 }}>
                  <span>Continue with {selectedPlan.name}</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </form>
          )}

          {/* STEP 4: Password + Terms */}
          {step === 4 && (
            <form
              onSubmit={handleSendOtp}
              style={{ display: "flex", flexDirection: "column", gap: "13px", animation: "ecmFunnelSlide 220ms ease-out" }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#17231d" }}>
                  Password (at least {NEW_PASSWORD_MIN_LENGTH} characters)
                </span>
                <div style={{ position: "relative" }}>
                  <Lock
                    size={15}
                    style={{ position: "absolute", left: "13px", top: "50%", transform: "translateY(-50%)", color: "#76857a" }}
                  />
                  <input
                    className="ecm-signup-input"
                    type={showPassword ? "text" : "password"}
                    required
                    autoFocus={allowDesktopAutoFocus()}
                    minLength={NEW_PASSWORD_MIN_LENGTH}
                    placeholder="Use letters and numbers"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError("");
                    }}
                    style={{ paddingRight: "42px" }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    style={{
                      position: "absolute",
                      right: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "transparent",
                      border: "none",
                      color: "#667367",
                      cursor: "pointer",
                      padding: "4px",
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              <label
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "9px",
                  padding: "10px 12px",
                  borderRadius: "10px",
                  background: "#eef2e4",
                  border: "1px solid #dfe4d6",
                  fontSize: "12px",
                  color: "#384a3e",
                  lineHeight: 1.45,
                  cursor: "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => {
                    setAcceptedTerms(e.target.checked);
                    if (error) setError("");
                  }}
                  style={{ marginTop: "2px", accentColor: "#193b25" }}
                />
                <span>
                  I agree to the{" "}
                  <a href="/terms/" target="_blank" rel="noopener noreferrer" style={{ color: "#193b25", fontWeight: 700 }}>
                    Terms of Service
                  </a>
                  ,{" "}
                  <a href="/privacy/" target="_blank" rel="noopener noreferrer" style={{ color: "#193b25", fontWeight: 700 }}>
                    Privacy Policy
                  </a>
                  , and{" "}
                  <a href="/refund-policy/" target="_blank" rel="noopener noreferrer" style={{ color: "#193b25", fontWeight: 700 }}>
                    Refund Policy
                  </a>
                  .
                </span>
              </label>

              <div style={{ display: "flex", gap: "8px", marginTop: "2px" }}>
                <button
                  type="button"
                  disabled={busy}
                  className="ecm-signup-back-btn"
                  onClick={() => {
                    setError("");
                    setStep(3);
                  }}
                >
                  <ArrowLeft size={14} /> Back
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="ecm-signup-primary-btn"
                  style={{ flex: 1, cursor: busy ? "wait" : "pointer" }}
                >
                  <span>{busy ? "Sending code…" : "Send verification code"}</span>
                  {!busy && <ArrowRight size={15} />}
                </button>
              </div>
            </form>
          )}

          {/* STEP 5: 6-Digit Email Verification Code */}
          {step === 5 && (
            <form
              onSubmit={handleCompleteSignup}
              style={{ display: "flex", flexDirection: "column", gap: "13px", animation: "ecmFunnelSlide 220ms ease-out" }}
            >
              <label style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                <span style={{ fontSize: "12.5px", fontWeight: 700, color: "#17231d" }}>
                  6-Digit Code
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus={allowDesktopAutoFocus()}
                  required
                  placeholder="000000"
                  value={otpCode}
                  onChange={(e) => {
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                    if (error) setError("");
                  }}
                  style={{
                    width: "100%",
                    height: "52px",
                    textAlign: "center",
                    letterSpacing: "0.38em",
                    fontSize: "22px",
                    fontWeight: 800,
                    fontFamily: "monospace",
                    borderRadius: "11px",
                    border: "1.5px solid #193b25",
                    background: "#ffffff",
                    color: "#17231d",
                    outline: "none",
                    boxSizing: "border-box",
                  }}
                />
              </label>

              <button
                type="submit"
                disabled={busy}
                className="ecm-signup-primary-btn"
                style={{ cursor: busy ? "wait" : "pointer" }}
              >
                <Check size={16} />
                <span>{busy ? "Creating workspace…" : "Verify & start free trial"}</span>
              </button>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "12px" }}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setStep(4);
                  }}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#465347",
                    fontWeight: 700,
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  ← Edit details
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSendOtp()}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#193b25",
                    fontWeight: 700,
                    textDecoration: "underline",
                    cursor: "pointer",
                    padding: 0,
                  }}
                >
                  Resend code
                </button>
              </div>
            </form>
          )}

          {/* Sign in footer */}
          <div
            style={{
              textAlign: "center",
              fontSize: "12.5px",
              color: "#5c6c61",
              paddingTop: "10px",
              borderTop: "1px solid #e7ebdf",
            }}
          >
            Already have an account?{" "}
            <a
              href={isLocalHost ? "/exemptions/login/" : "https://app.saastaxcalc.com/login/"}
              style={{ color: "#193b25", fontWeight: 700, textDecoration: "none" }}
            >
              Sign in
            </a>
          </div>
        </div>
      </div>

      <style jsx>{`
        .ecm-signup-input {
          width: 100%;
          height: 44px;
          padding: 0 13px 0 38px;
          border-radius: 11px;
          border: 1.2px solid #cbd3bf;
          background: #ffffff;
          font-size: 15px;
          color: #17231d;
          box-sizing: border-box;
          transition: border-color 160ms ease, box-shadow 160ms ease;
        }
        .ecm-signup-input:focus {
          border-color: #193b25;
          box-shadow: 0 0 0 3px rgba(25, 59, 37, 0.12);
        }
        .ecm-signup-input:focus-visible {
          outline: 2px solid #193b26;
          outline-offset: 1px;
        }
        .ecm-signup-primary-btn {
          height: 44px;
          padding: 0 18px;
          border-radius: 11px;
          border: none;
          background: #193b25;
          color: #ffffff;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          box-shadow: 0 6px 18px rgba(25, 59, 37, 0.2);
          transition: background 150ms ease, transform 150ms ease;
        }
        .ecm-signup-primary-btn:hover:not(:disabled) {
          background: #14301e;
        }
        .ecm-signup-back-btn {
          height: 44px;
          padding: 0 14px;
          border-radius: 11px;
          border: 1px solid #cbd3bf;
          background: #ffffff;
          color: #35453b;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 5px;
        }
        @keyframes ecmFunnelSlide {
          0% {
            opacity: 0;
            transform: translateX(8px);
          }
          100% {
            opacity: 1;
            transform: translateX(0);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .ecm-signup-card * {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}
