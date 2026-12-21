"use client";

import {
  NEW_PASSWORD_MAX_LENGTH,
  NEW_PASSWORD_MIN_LENGTH,
  describeNewPasswordProblem,
} from "@/lib/ecm/ecmPasswordPolicy";
import React, { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
} from "lucide-react";
import {
  confirmPasswordReset,
  requestPasswordResetCode,
  signInWorkspaceWithCloud,
} from "@/lib/ecm/ecmWorkflow";
import "@/components/ecm/EcmAuthStyles.css";

const subscribeNoop = () => () => {};
const getIsAppHostClient = () => /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
const getIsAppHostServer = () => true;

function ForgotPasswordInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialEmail = searchParams.get("email") || "";
  const preSentCode = searchParams.get("code_sent") === "1" && Boolean(initialEmail.trim());

  const [step, setStep] = useState<"request" | "confirm">(preSentCode ? "confirm" : "request");
  const [email, setEmail] = useState(() => initialEmail);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(
    preSentCode
      ? `Enter the 6-digit reset code sent to ${initialEmail.trim().toLowerCase()} and choose your new password.`
      : null
  );
  const isAppHost = useSyncExternalStore(subscribeNoop, getIsAppHostClient, getIsAppHostServer);

  const authBasePath = isAppHost ? "" : "/exemptions";
  const dashboardPath = `${authBasePath}/dashboard/`;
  const loginPath = `${authBasePath}/login/`;
  const newPasswordProblem = describeNewPasswordProblem(newPassword, email);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const sendCode = async () => {
    setError(null);
    setInfo(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Enter the work email address linked to your workspace.");
      return;
    }

    setBusy(true);
    try {
      const res = await requestPasswordResetCode(cleanEmail);
      if (!res.ok) {
        setError(res.error || "Could not send password reset code.");
        return;
      }
      setStep("confirm");
      setResendCooldown(30);
      setInfo(
        process.env.NODE_ENV !== "production" && res.status === "simulated" && res.devCode
          ? `Offline preview mode — enter reset code ${res.devCode} to continue.`
          : `A 6-digit password reset code was sent from auth@saastaxcalc.com to ${cleanEmail}.`
      );
    } catch {
      setError("Network error while requesting reset code. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendCode();
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanCode = code.replace(/\s+/g, "").trim();
    if (cleanCode.length !== 6) {
      setError("Enter the 6-digit reset code from your email.");
      return;
    }
    const passwordProblem = describeNewPasswordProblem(newPassword, email);
    if (passwordProblem) {
      setError(passwordProblem);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match. Please re-enter your new password.");
      return;
    }

    setBusy(true);
    try {
      const res = await confirmPasswordReset({
        email: email.trim().toLowerCase(),
        code: cleanCode,
        newPassword,
      });
      if (!res.ok) {
        setError(res.error || "Could not update password.");
        return;
      }

      const signIn = await signInWorkspaceWithCloud(email.trim().toLowerCase(), newPassword, rememberMe);
      if (signIn.ok) {
        router.push(dashboardPath);
        return;
      }
      router.push(`${loginPath}?reset=success&email=${encodeURIComponent(email.trim().toLowerCase())}`);
    } catch {
      setError("Network error while updating your password. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ecm-auth-page">
      <section className="ecm-auth-card" aria-label="Reset your password">
        <div className="ecm-auth-banner">
          <h1 className="ecm-auth-banner-title">Reset Your Password</h1>
          <p className="ecm-auth-banner-sub">
            {step === "request"
              ? "We will email a 6-digit security code to verify your workspace."
              : "Enter your 6-digit reset code and choose a new password."}
          </p>
        </div>

        <div className="ecm-auth-grid">
          <aside className="ecm-auth-left">
            <div className="ecm-auth-info-box">
              <div className="ecm-auth-info-top">
                <KeyRound size={36} strokeWidth={1.7} className="ecm-auth-info-icon" aria-hidden="true" />
                <div>
                  <h2 className="ecm-auth-info-title">Account Recovery</h2>
                  <p className="ecm-auth-info-desc">
                    Resetting your password keeps all your certificates, buyer records, and audit history intact.
                  </p>
                </div>
              </div>

              <ul className="ecm-auth-checklist">
                <li>
                  <Check size={16} strokeWidth={2.5} className="ecm-auth-check-icon" aria-hidden="true" />
                  <span>6-digit one-time email verification</span>
                </li>
                <li>
                  <Check size={16} strokeWidth={2.5} className="ecm-auth-check-icon" aria-hidden="true" />
                  <span>Reset codes expire automatically in 15 minutes</span>
                </li>
                <li>
                  <Check size={16} strokeWidth={2.5} className="ecm-auth-check-icon" aria-hidden="true" />
                  <span>Logged automatically to your audit trail</span>
                </li>
              </ul>
            </div>
          </aside>

          <div className="ecm-auth-right">
            {info && (
              <div className="ecm-auth-alert ecm-auth-alert--success" role="status">
                <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: "1px" }} />
                <span>{info}</span>
              </div>
            )}

            {error && (
              <div className="ecm-auth-alert ecm-auth-alert--error" role="alert">
                <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: "1px" }} />
                <span>{error}</span>
              </div>
            )}

            {step === "request" ? (
              <form onSubmit={handleRequestSubmit}>
                <div className="ecm-auth-field">
                  <label htmlFor="reset-email" className="ecm-auth-label">
                    Work Email
                  </label>
                  <div className="ecm-auth-input-wrap">
                    <span className="ecm-auth-input-icon" aria-hidden="true">
                      <Mail size={16} />
                    </span>
                    <input
                      id="reset-email"
                      type="email"
                      autoComplete="email"
                      required
                      className="ecm-auth-input ecm-auth-input--with-left"
                      placeholder="controller@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <button type="submit" className="ecm-auth-btn-primary" disabled={busy}>
                  {busy ? "Sending Reset Code…" : "Send Reset Code →"}
                </button>

                <div className="ecm-auth-footer-switch">
                  Remember your password?{" "}
                  <Link href={loginPath} className="ecm-auth-link">
                    Back to Log In
                  </Link>
                </div>
              </form>
            ) : (
              <form onSubmit={handleConfirmSubmit}>
                <div className="ecm-auth-field">
                  <label htmlFor="reset-code" className="ecm-auth-label">
                    6-Digit Reset Code
                  </label>
                  <input
                    id="reset-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    className="ecm-auth-otp-input"
                    placeholder="000000"
                    value={code}
                    onPaste={(e) => {
                      const pasted = e.clipboardData?.getData("text") || "";
                      const digits = pasted.replace(/\D/g, "").slice(0, 6);
                      if (digits) {
                        e.preventDefault();
                        setCode(digits);
                      }
                    }}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </div>

                <div className="ecm-auth-field">
                  <label htmlFor="reset-new-pw" className="ecm-auth-label">
                    New Password
                  </label>
                  <div className="ecm-auth-input-wrap">
                    <span className="ecm-auth-input-icon" aria-hidden="true">
                      <Lock size={16} />
                    </span>
                    <input
                      id="reset-new-pw"
                      type={showNew ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={NEW_PASSWORD_MIN_LENGTH}
                      maxLength={NEW_PASSWORD_MAX_LENGTH}
                      className="ecm-auth-input ecm-auth-input--with-left ecm-auth-input--with-right"
                      placeholder={`At least ${NEW_PASSWORD_MIN_LENGTH} characters`}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="ecm-auth-eye-btn"
                      onClick={() => setShowNew((v) => !v)}
                      aria-label={showNew ? "Hide password" : "Show password"}
                    >
                      {showNew ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <p
                    style={{
                      margin: "6px 0 0",
                      fontSize: "12px",
                      color: newPassword.length > 0 && !newPasswordProblem ? "#2d6a4f" : "#516058",
                    }}
                  >
                    {newPassword.length === 0
                      ? `Use at least ${NEW_PASSWORD_MIN_LENGTH} characters. Avoid common words or your email.`
                      : newPasswordProblem
                        ? newPasswordProblem
                        : "Password meets all requirements."}
                  </p>
                </div>

                <div className="ecm-auth-field">
                  <label htmlFor="reset-confirm-pw" className="ecm-auth-label">
                    Confirm New Password
                  </label>
                  <div className="ecm-auth-input-wrap">
                    <span className="ecm-auth-input-icon" aria-hidden="true">
                      <Lock size={16} />
                    </span>
                    <input
                      id="reset-confirm-pw"
                      type={showConfirm ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={NEW_PASSWORD_MIN_LENGTH}
                      className="ecm-auth-input ecm-auth-input--with-left ecm-auth-input--with-right"
                      placeholder="Re-enter your new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="ecm-auth-eye-btn"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                    >
                      {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="ecm-auth-meta-row" style={{ marginTop: "4px", marginBottom: "14px" }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "#334155", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                    />
                    <span>Keep me signed in on this device (30 days)</span>
                  </label>
                </div>

                <button type="submit" className="ecm-auth-btn-primary" disabled={busy}>
                  {busy ? "Updating Password…" : "Update Password & Log In →"}
                </button>

                <div className="ecm-auth-meta-row" style={{ marginTop: "14px", marginBottom: 0 }}>
                  <button
                    type="button"
                    className="ecm-auth-link"
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", font: "inherit" }}
                    onClick={() => {
                      setStep("request");
                      setError(null);
                      setInfo(null);
                    }}
                  >
                    ← Change email
                  </button>
                  <button
                    type="button"
                    className="ecm-auth-link"
                    disabled={resendCooldown > 0 || busy}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      cursor: resendCooldown > 0 ? "not-allowed" : "pointer",
                      opacity: resendCooldown > 0 ? 0.55 : 1,
                      font: "inherit",
                    }}
                    onClick={() => void sendCode()}
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

export default function EcmForgotPasswordPage() {
  return (
    <Suspense fallback={<div className="ecm-auth-page">Loading password recovery…</div>}>
      <ForgotPasswordInner />
    </Suspense>
  );
}
