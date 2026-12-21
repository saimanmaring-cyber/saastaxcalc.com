"use client";

import React, { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
} from "lucide-react";
import { NEW_PASSWORD_MIN_LENGTH, describeNewPasswordProblem } from "@/lib/ecm/ecmPasswordPolicy";
import { ECM_PLAN_LIMITS } from "@/lib/ecm/ecmTypes";
import { trackAnalyticsEvent } from "@/lib/shared/analytics";
import { playBrandReveal } from "@/lib/shared/brandRevealStore";
import { registerWorkspaceWithCloud, sendSignupVerificationOtp } from "@/lib/ecm/ecmWorkflow";
import { AuthTransitionLink, useAuthPageTransition } from "@/components/ecm/AuthTransitionLink";
import "@/components/ecm/AuthSoftBrand.css";

const subscribeNoop = () => () => {};
const getHomeHrefClient = () =>
  /^app\.saastaxcalc\.com$/i.test(window.location.hostname) ? "https://saastaxcalc.com/" : "/";
const getHomeHrefServer = () => "/";

const BRAND_REVEAL_MS = 3200;

const PLAN_OPTIONS: Array<{
  id: "starter" | "growth" | "firm";
  name: string;
  monthly: string;
  annual: string;
  cap: string;
}> = [
  { id: "starter", name: "Starter", monthly: "$29/mo", annual: "$279/yr", cap: "100 certs" },
  { id: "growth", name: "Growth", monthly: "$79/mo", annual: "$749/yr", cap: "500 certs" },
  { id: "firm", name: "CPA & Firm", monthly: "$149/mo", annual: "$1,429/yr", cap: "Unlimited" },
];

function SignUpFormInner() {
  const homeHref = useSyncExternalStore(subscribeNoop, getHomeHrefClient, getHomeHrefServer);
  const searchParams = useSearchParams();
  const { transitionClass, setExitingDir } = useAuthPageTransition();

  const rawPlan = (searchParams.get("plan") as "starter" | "growth" | "firm") || "starter";
  const initialPlan: "starter" | "growth" | "firm" = ["starter", "growth", "firm"].includes(rawPlan)
    ? rawPlan
    : "starter";

  const rawInterval = searchParams.get("interval") || searchParams.get("billing");
  const initialInterval: "monthly" | "annual" = rawInterval === "annual" ? "annual" : "monthly";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileSubStep, setMobileSubStep] = useState<1 | 2>(1);

  const [selectedPlan, setSelectedPlan] = useState<"starter" | "growth" | "firm">(initialPlan);
  const [billingInterval, setBillingInterval] = useState<"monthly" | "annual">(initialInterval);
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);

  const [otpExpiresAt, setOtpExpiresAt] = useState(0);
  const [otpInput, setOtpInput] = useState("");
  const [sending, setSending] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const authBasePath = "";
  const dashboardPath = "/dashboard/";

  useEffect(() => {
    const mql = window.matchMedia("(max-width: 640px)");
    const sync = () => setIsMobile(mql.matches);
    sync();
    mql.addEventListener("change", sync);
    return () => mql.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handleMobileContinue = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!fullName.trim()) {
      setError("Enter your full name.");
      return;
    }
    if (!companyName.trim()) {
      setError("Enter your company or firm name.");
      return;
    }
    setMobileSubStep(2);
  };

  const dispatchOtp = async () => {
    setError(null);
    setInfo(null);
    const cleanEmail = email.trim().toLowerCase();

    if (!fullName.trim()) {
      setError("Enter your full name.");
      if (isMobile) setMobileSubStep(1);
      return;
    }
    if (!companyName.trim()) {
      setError("Enter your company or firm name.");
      if (isMobile) setMobileSubStep(1);
      return;
    }
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Enter a valid work email address.");
      return;
    }
    const passwordProblem = describeNewPasswordProblem(password, cleanEmail);
    if (passwordProblem) {
      setError(passwordProblem);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!agreedTerms) {
      setError("Please agree to the Terms, Privacy Policy, and Refund Policy.");
      return;
    }

    setSending(true);
    let result: Awaited<ReturnType<typeof sendSignupVerificationOtp>>;
    try {
      result = await sendSignupVerificationOtp({
        email: cleanEmail,
        fullName: fullName.trim(),
        companyName: companyName.trim(),
      });
    } catch {
      setError("Network error while sending verification email. Please try again.");
      return;
    } finally {
      setSending(false);
    }

    if (result.status === "failed") {
      setError(
        `Could not send verification email (${result.error || "delivery error"}). Please try again.`
      );
      return;
    }

    setOtpExpiresAt(Date.now() + 10 * 60 * 1000);
    setOtpInput("");
    setResendCooldown(30);
    setStep(2);
    setInfo(`We sent a 6-digit code to ${cleanEmail}.`);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchOtp();
  };

  const handleStep3Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleaned = otpInput.replace(/\s+/g, "").trim();
    if (cleaned.length !== 6) {
      setError("Enter the 6-digit verification code from your email.");
      return;
    }
    if (Date.now() > otpExpiresAt) {
      setError("Code expired. Click Resend code for a fresh one.");
      return;
    }

    setCreating(true);
    let navigating = false;
    try {
      const cleanEmail = email.trim().toLowerCase();
      const res = await registerWorkspaceWithCloud({
        companyName: companyName.trim(),
        fullName: fullName.trim(),
        email: cleanEmail,
        password,
        planTier: selectedPlan,
        billingInterval,
        otpCode: cleaned,
      });
      if (!res.ok || !res.account) {
        setError(res.error || "Could not create workspace.");
        return;
      }

      void trackAnalyticsEvent("sign_up");

      navigating = true;
      setStep(3);

      const firstName = fullName.trim().split(/\s+/)[0];
      playBrandReveal({
        title: firstName ? `Welcome aboard, ${firstName}!` : "Welcome aboard!",
        subtitle: "Setting up your workspace",
        durationMs: BRAND_REVEAL_MS,
      });
      window.location.replace(dashboardPath);
      return;
    } catch {
      setError("Network error while creating your workspace. Please try again.");
    } finally {
      if (!navigating) setCreating(false);
    }
  };

  const planMeta = ECM_PLAN_LIMITS[selectedPlan];
  const recurringPrice =
    billingInterval === "annual" ? planMeta.priceAnnual : planMeta.priceMonthly;

  const showWorkspaceFields = !isMobile || mobileSubStep === 1;
  const showCredentialFields = !isMobile || mobileSubStep === 2;
  const mobileProgressWidth =
    step >= 2 ? "100%" : mobileSubStep === 2 ? "68%" : "34%";

  return (
    <div className={`stc-su-page ${transitionClass}`}>
      {/* Subtle topographic background lines matching the light sage-cream brand theme */}
      <svg
        className="stc-su-bg-svg"
        viewBox="0 0 1440 900"
        fill="none"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path
          d="M-80 180 C 240 110, 560 270, 920 190 C 1180 130, 1340 210, 1520 165"
          stroke="#dfe5d8"
          strokeWidth="1.2"
        />
        <path
          d="M-60 440 C 300 360, 620 510, 980 420 C 1220 360, 1360 430, 1520 390"
          stroke="#e3e8dc"
          strokeWidth="1.1"
        />
        <path
          d="M-100 720 C 260 640, 660 790, 1040 690 C 1260 635, 1380 700, 1520 660"
          stroke="#dfe5d8"
          strokeWidth="1.2"
        />
      </svg>

      <header className="stc-su-topbar">
        <a href={homeHref} className="stc-su-logo">
          SaaSTaxCalc
        </a>
        <div className="stc-su-topbar-right">
          <span className="stc-su-topbar-hint">Already have an account?</span>
          <AuthTransitionLink
            href={`${authBasePath}/login/`}
            direction="to-login"
            className="stc-su-topbar-login"
            onBeginExit={setExitingDir}
          >
            Log in
          </AuthTransitionLink>
        </div>
      </header>

      <main className="stc-su-stage">
        <section className="stc-su-card" aria-label="Create your workspace">
          {/* Hairline progress bar shown on mobile multi-step only (no 1, 2, 3 numbers) */}
          <div className="stc-su-mob-progress" aria-hidden="true">
            <div
              className="stc-su-mob-progress-fill"
              style={{ width: mobileProgressWidth }}
            />
          </div>

          {error && (
            <div className="stc-sb-alert stc-sb-alert--error" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>{error}</span>
            </div>
          )}

          {info && (
            <div className="stc-sb-alert stc-sb-alert--success" role="status">
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>{info}</span>
            </div>
          )}

          {step === 1 && (
            <div
              key={isMobile ? `mob-${mobileSubStep}` : "desktop-form"}
              className="stc-su-step-pane"
            >
              {isMobile && mobileSubStep === 2 && (
                <button
                  type="button"
                  className="stc-su-back-btn"
                  onClick={() => {
                    setError(null);
                    setInfo(null);
                    setMobileSubStep(1);
                  }}
                >
                  <ArrowLeft size={14} />
                  <span>Back</span>
                </button>
              )}

              <div className="stc-su-head">
                <h1 className="stc-su-title">
                  {isMobile && mobileSubStep === 2
                    ? "Set up your login"
                    : "Create your workspace"}
                </h1>
                <p className="stc-su-sub">
                  {isMobile && mobileSubStep === 2
                    ? "We'll send a 6-digit code to verify your work email."
                    : "Start your 14-day free trial. No credit card required."}
                </p>
              </div>

              <form
                onSubmit={
                  isMobile && mobileSubStep === 1 ? handleMobileContinue : handleFormSubmit
                }
              >
                {showWorkspaceFields && (
                  <>
                    <div className="stc-su-plan-block">
                      <div className="stc-su-plan-bar">
                        <span className="stc-su-label stc-su-label--inline">Plan</span>
                        <div
                          className="stc-su-interval-toggle"
                          role="group"
                          aria-label="Billing cycle"
                        >
                          <button
                            type="button"
                            className={billingInterval === "monthly" ? "is-active" : ""}
                            onClick={() => setBillingInterval("monthly")}
                          >
                            Monthly
                          </button>
                          <button
                            type="button"
                            className={billingInterval === "annual" ? "is-active" : ""}
                            onClick={() => setBillingInterval("annual")}
                          >
                            Annual -20%
                          </button>
                        </div>
                      </div>

                      <div className="stc-su-plan-grid" role="radiogroup" aria-label="Select plan">
                        {PLAN_OPTIONS.map((plan) => {
                          const active = selectedPlan === plan.id;
                          return (
                            <button
                              key={plan.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              className={`stc-su-plan-opt ${active ? "is-active" : ""}`}
                              onClick={() => setSelectedPlan(plan.id)}
                            >
                              <span className="stc-su-plan-name">{plan.name}</span>
                              <span className="stc-su-plan-price">
                                {billingInterval === "annual" ? plan.annual : plan.monthly}
                              </span>
                              <span className="stc-su-plan-cap">{plan.cap}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="stc-su-grid-2">
                      <div className="stc-su-field">
                        <label htmlFor="signup-name" className="stc-su-label">
                          Full name
                        </label>
                        <input
                          id="signup-name"
                          type="text"
                          autoComplete="name"
                          required
                          className="stc-su-input"
                          placeholder="Jordan Taylor"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                        />
                      </div>

                      <div className="stc-su-field">
                        <label htmlFor="signup-company" className="stc-su-label">
                          Company or firm
                        </label>
                        <input
                          id="signup-company"
                          type="text"
                          autoComplete="organization"
                          required
                          className="stc-su-input"
                          placeholder="Acme Software Inc."
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                        />
                      </div>
                    </div>
                  </>
                )}

                {showCredentialFields && (
                  <>
                    <div className="stc-su-field">
                      <label htmlFor="signup-email" className="stc-su-label">
                        Work email
                      </label>
                      <input
                        id="signup-email"
                        type="email"
                        autoComplete="email"
                        required
                        className="stc-su-input"
                        placeholder="finance@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>

                    <div className="stc-su-grid-2">
                      <div className="stc-su-field">
                        <label htmlFor="signup-pw" className="stc-su-label">
                          Password
                        </label>
                        <div className="stc-su-input-wrap">
                          <input
                            id="signup-pw"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            required
                            minLength={NEW_PASSWORD_MIN_LENGTH}
                            className="stc-su-input stc-su-input--eye"
                            placeholder={`Min ${NEW_PASSWORD_MIN_LENGTH} chars`}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            className="stc-su-eye"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={showPassword ? "Hide password" : "Show password"}
                          >
                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>

                      <div className="stc-su-field">
                        <label htmlFor="signup-confirm" className="stc-su-label">
                          Confirm password
                        </label>
                        <div className="stc-su-input-wrap">
                          <input
                            id="signup-confirm"
                            type={showConfirm ? "text" : "password"}
                            autoComplete="new-password"
                            required
                            minLength={NEW_PASSWORD_MIN_LENGTH}
                            className="stc-su-input stc-su-input--eye"
                            placeholder="Re-enter"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                          />
                          <button
                            type="button"
                            className="stc-su-eye"
                            onClick={() => setShowConfirm((v) => !v)}
                            aria-label={
                              showConfirm ? "Hide confirm password" : "Show confirm password"
                            }
                          >
                            {showConfirm ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                      </div>
                    </div>

                    <label className="stc-su-terms">
                      <input
                        type="checkbox"
                        checked={agreedTerms}
                        onChange={(e) => setAgreedTerms(e.target.checked)}
                      />
                      <span>
                        I agree to the{" "}
                        <Link href="/terms/" target="_blank">
                          Terms
                        </Link>
                        ,{" "}
                        <Link href="/privacy-policy/" target="_blank">
                          Privacy Policy
                        </Link>
                        , and{" "}
                        <Link href="/refund-policy/" target="_blank">
                          Refund Policy
                        </Link>
                        .
                      </span>
                    </label>
                  </>
                )}

                <button
                  type="submit"
                  className="stc-sb-btn-primary"
                  disabled={showCredentialFields && sending}
                >
                  <span>
                    {showCredentialFields && sending
                      ? "Sending verification code…"
                      : "Continue"}
                  </span>
                  {!(showCredentialFields && sending) && <ArrowRight size={16} />}
                </button>

                {(!isMobile || mobileSubStep === 1) && (
                  <div className="stc-su-switch-row">
                    Already have an account?{" "}
                    <AuthTransitionLink
                      href={`${authBasePath}/login/`}
                      direction="to-login"
                      onBeginExit={setExitingDir}
                    >
                      Log in
                    </AuthTransitionLink>
                  </div>
                )}
              </form>
            </div>
          )}

          {step === 2 && (
            <div key="otp-step" className="stc-su-step-pane">
              <div className="stc-su-head">
                <h1 className="stc-su-title">Check your email</h1>
                <p className="stc-su-sub">
                  Enter the 6-digit code sent to{" "}
                  <strong>{email.trim().toLowerCase()}</strong> ({planMeta.label} ·{" "}
                  {recurringPrice} after your 14-day trial).
                </p>
              </div>

              <form onSubmit={handleStep3Submit}>
                <div className="stc-su-field">
                  <label htmlFor="signup-otp" className="stc-su-label">
                    Verification code
                  </label>
                  <input
                    id="signup-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    className="stc-su-otp-input"
                    placeholder="000000"
                    value={otpInput}
                    onPaste={(e) => {
                      const pasted = e.clipboardData?.getData("text") || "";
                      const digits = pasted.replace(/\D/g, "").slice(0, 6);
                      if (digits) {
                        e.preventDefault();
                        setOtpInput(digits);
                      }
                    }}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  />
                </div>

                <button type="submit" className="stc-sb-btn-primary" disabled={creating}>
                  <span>{creating ? "Creating your workspace…" : "Verify & launch"}</span>
                  {!creating && <ArrowRight size={16} />}
                </button>

                <div className="stc-su-step-links">
                  <button
                    type="button"
                    className="stc-su-text-btn"
                    onClick={() => {
                      setStep(1);
                      if (isMobile) setMobileSubStep(2);
                      setError(null);
                      setInfo(null);
                    }}
                  >
                    <ArrowLeft size={13} style={{ display: "inline", marginRight: 4 }} />
                    Edit details
                  </button>
                  <button
                    type="button"
                    className="stc-su-text-btn"
                    disabled={resendCooldown > 0 || sending}
                    onClick={() => void dispatchOtp()}
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend code"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {step === 3 && (
            <div className="stc-lg-launch-box">
              <div className="stc-lg-launch-icon">
                <ShieldCheck size={28} />
              </div>
              <h1 className="stc-su-title">You&apos;re all set</h1>
              <p className="stc-su-sub" style={{ marginBottom: 0 }}>
                Your workspace for <strong>{companyName}</strong> is ready. Opening your
                dashboard…
              </p>
            </div>
          )}
        </section>

        <p className="stc-su-quiet-note">
          14-day free trial · No credit card needed · Cancel anytime
        </p>
      </main>
    </div>
  );
}

export default function EcmSignUpPage() {
  return (
    <Suspense fallback={<div className="stc-su-page" />}>
      <SignUpFormInner />
    </Suspense>
  );
}
