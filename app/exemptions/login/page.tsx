"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import {
  clearActiveOrg,
  deleteOrgProfile,
  getActiveOrg,
  listStoredOrgs,
  saveOrgProfile,
  setActiveOrg,
} from "@/lib/ecm/ecmSession";
import { EcmUserAccount } from "@/lib/ecm/ecmTypes";
import {
  describeNewPasswordProblem,
  NEW_PASSWORD_MAX_LENGTH,
  NEW_PASSWORD_MIN_LENGTH,
} from "@/lib/ecm/ecmPasswordPolicy";
import { parseTeamInviteParams, stripInviteTokenFromUrl } from "@/lib/ecm/ecmInviteLink";
import { resolvePostLoginTarget } from "@/lib/shared/safeRedirect";
import { playBrandReveal } from "@/lib/shared/brandRevealStore";
import { acceptTeamInviteWithCloud, signInWorkspaceWithCloud } from "@/lib/ecm/ecmWorkflow";
import { LoginMiniUsMapIcon } from "@/components/ecm/AuthUsMapIllustration";
import { AuthTransitionLink, useAuthPageTransition } from "@/components/ecm/AuthTransitionLink";
import "@/components/ecm/AuthSoftBrand.css";

const subscribeNoop = () => () => {};
const getHomeHrefClient = () =>
  /^app\.saastaxcalc\.com$/i.test(window.location.hostname) ? "https://saastaxcalc.com/" : "/";
const getHomeHrefServer = () => "/";

const BRAND_REVEAL_MS = 3200;
const LOCAL_DEMO_EMAIL = "demo@saastaxcalc.com";
const LOCAL_DEMO_PASSWORD = "Demo1234!";

const getIsLocalDevHostClient = () => {
  const host = window.location.hostname.toLowerCase();
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost");
};

export default function EcmLoginPage() {
  const homeHref = useSyncExternalStore(subscribeNoop, getHomeHrefClient, getHomeHrefServer);
  const { transitionClass, setExitingDir } = useAuthPageTransition();
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [inviteMissingToken, setInviteMissingToken] = useState(false);
  const [inviteEmailLocked, setInviteEmailLocked] = useState(false);
  const [inviteNeedsExistingPassword, setInviteNeedsExistingPassword] = useState(false);
  const capturedInviteTokenRef = useRef<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const authBasePath = "";
  const dashboardPath = "/dashboard/";
  const marketingBase = homeHref.endsWith("/") ? homeHref.slice(0, -1) : homeHref;
  const invitePasswordProblem =
    inviteToken && !inviteNeedsExistingPassword ? describeNewPasswordProblem(password, email) : null;

  useEffect(() => {
    let cancelled = false;
    let hasInvite = false;
    let isSessionExpired = false;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const parsedInvite = parseTeamInviteParams(window.location.search);
      // Preserve the captured token across React StrictMode dev remounts after we strip it from the URL.
      const resolvedToken = parsedInvite.token || capturedInviteTokenRef.current;
      if (parsedInvite.token) {
        capturedInviteTokenRef.current = parsedInvite.token;
        const cleanedUrl = stripInviteTokenFromUrl(window.location.href);
        if (cleanedUrl) {
          try {
            window.history.replaceState(null, "", cleanedUrl);
          } catch {
            // Ignore history restrictions
          }
        }
      }
      const resetSuccess = params.get("reset") === "success";
      const sessionExpired = params.get("reason") === "session_expired";
      const prefill = parsedInvite.email;
      const missingToken = !resolvedToken && parsedInvite.missingToken;
      if (resolvedToken || missingToken) hasInvite = true;
      if (sessionExpired) isSessionExpired = true;

      if (resolvedToken || missingToken || resetSuccess || sessionExpired || prefill) {
        queueMicrotask(() => {
          if (cancelled) return;
          if (resolvedToken) {
            setInviteToken(resolvedToken);
            setInviteMissingToken(false);
            setNotice(
              "Your team invited you to SaaSTaxCalc. Set a password below to activate your seat."
            );
          } else if (missingToken) {
            setInviteToken(null);
            setInviteMissingToken(true);
            setError(
              "This invitation link is incomplete or missing its security token. Ask your workspace owner to resend the invite."
            );
          } else if (resetSuccess) {
            setNotice("Password updated. Sign in below.");
          }
          if (sessionExpired) {
            setError("Your session ended or your account was removed. Please sign in again.");
          }
          if (prefill) {
            setEmail(prefill);
            if (resolvedToken) setInviteEmailLocked(true);
          }
        });
      }
    }

    if (hasInvite || isSessionExpired) {
      return () => {
        cancelled = true;
      };
    }

    const active = getActiveOrg();
    if (!active) {
      return () => {
        cancelled = true;
      };
    }

    const redirectGuardKey = "st_ecm_login_autoredirect_ts";
    const canAutoRedirect = () => {
      try {
        const lastTs = Number(window.sessionStorage.getItem(redirectGuardKey) || "0");
        if (Number.isFinite(lastTs) && Date.now() - lastTs < 8000) {
          return false;
        }
        window.sessionStorage.setItem(redirectGuardKey, String(Date.now()));
        return true;
      } catch {
        return true;
      }
    };

    if (
      typeof window !== "undefined" &&
      getIsLocalDevHostClient() &&
      (active.id === "demo_try_org" || active.authMode === "local") &&
      document.cookie.includes("st_ecm_local_demo=1")
    ) {
      if (canAutoRedirect()) {
        window.location.replace(dashboardPath);
      }
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      try {
        const res = await fetch("/api/ecm/session/", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        const sessionEmailLower = String(data?.email || "").toLowerCase();
        const activeUserEmailLower = String(active.memberEmail || active.email || "").toLowerCase();
        if (
          res.ok &&
          data?.authenticated &&
          sessionEmailLower &&
          sessionEmailLower === activeUserEmailLower
        ) {
          if (canAutoRedirect()) {
            window.location.replace(dashboardPath);
          }
          return;
        }
        clearActiveOrg();
        for (const org of listStoredOrgs()) {
          if (org.email.toLowerCase() === active.email.toLowerCase()) {
            deleteOrgProfile(org.id);
          }
        }
      } catch {
        // Stay on login page if unable to verify
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const computeTarget = () => {
    let target = dashboardPath;
    try {
      const params = new URLSearchParams(window.location.search);
      target = resolvePostLoginTarget({
        dashboardPath,
        next: params.get("next"),
        view: params.get("view"),
      });
    } catch {}
    return target;
  };

  const exitInviteMode = () => {
    capturedInviteTokenRef.current = null;
    setInviteToken(null);
    setInviteMissingToken(false);
    setInviteEmailLocked(false);
    setInviteNeedsExistingPassword(false);
    setNotice(null);
    setError(null);
    if (typeof window !== "undefined") {
      try {
        window.history.replaceState(null, "", "/login/");
      } catch {
        // Ignore history restrictions
      }
    }
  };

  const handleStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (inviteMissingToken) {
      setError(
        "This invitation link is incomplete or missing its security token. Ask your workspace owner to resend the invite."
      );
      return;
    }

    if (inviteToken && !inviteNeedsExistingPassword) {
      const pwProblem = describeNewPasswordProblem(password, email);
      if (pwProblem) {
        setError(pwProblem);
        return;
      }
    } else if (password.length < 6) {
      setError("Enter your password (at least 6 characters).");
      return;
    }

    setBusy(true);
    try {
      if (
        !inviteToken &&
        typeof window !== "undefined" &&
        getIsLocalDevHostClient() &&
        email.trim().toLowerCase() === LOCAL_DEMO_EMAIL &&
        password === LOCAL_DEMO_PASSWORD
      ) {
        const demoOrg: EcmUserAccount = {
          id: "demo_try_org",
          companyName: "Acme Cloud SaaS (Demo)",
          fullName: "Demo Admin",
          email: LOCAL_DEMO_EMAIL,
          replyToEmail: LOCAL_DEMO_EMAIL,
          parentEmail: LOCAL_DEMO_EMAIL,
          planTier: "firm",
          subscriptionStatus: "active",
          authMode: "local",
          createdAt: new Date().toISOString(),
        };
        document.cookie = "st_ecm_local_demo=1; path=/; max-age=86400; SameSite=Lax";
        saveOrgProfile(demoOrg);
        setActiveOrg(demoOrg);
        const target = computeTarget();
        setStep(2);
        playBrandReveal({
          title: "Welcome back!",
          subtitle: "Opening your workspace",
          durationMs: BRAND_REVEAL_MS,
        });
        window.location.replace(target);
        return;
      }

      const res = inviteToken
        ? await acceptTeamInviteWithCloud(email, inviteToken, password, rememberMe)
        : await signInWorkspaceWithCloud(email, password, rememberMe);

      if (!res.ok) {
        if (inviteToken && "code" in res && res.code === "existing_account_password_required") {
          setInviteNeedsExistingPassword(true);
        }
        setError(
          res.error ||
            (inviteToken ? "Could not activate your invitation." : "Incorrect email or password.")
        );
        return;
      }

      const target = computeTarget();
      setStep(2);
      playBrandReveal({
        title: inviteToken ? "Seat activated!" : "Welcome back!",
        subtitle: "Opening your workspace",
        durationMs: BRAND_REVEAL_MS,
      });
      window.location.replace(target);
    } catch {
      setError("Network error while signing in. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`stc-lg-page ${transitionClass}`}>
      {/* Subtle Geometric & Topographic Soft Sage Curves */}
      <svg
        className="stc-lg-bg-svg"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <g fill="none" stroke="#dbe4d8" strokeWidth="1.2">
          <line x1="572" y1="0" x2="572" y2="900" />
          <line x1="0" y1="806" x2="1440" y2="806" />
          <path d="M 465 250 L 720 0" />
          <circle cx="830" cy="700" r="400" />
          <circle cx="290" cy="840" r="340" />
        </g>
      </svg>
      <div className="stc-lg-corner-blob" aria-hidden="true" />

      {/* Top Navigation */}
      <header className="stc-lg-header">
        <a href={homeHref} className="stc-lg-brand">
          SaaSTaxCalc.com
        </a>
        <nav className="stc-lg-nav" aria-label="Primary">
          <a href={`${marketingBase}/#pricing`} className="stc-lg-nav-link">
            Pricing
          </a>
          <a href={`${marketingBase}/learn/`} className="stc-lg-nav-link">
            Guides
          </a>
          <a href={`${marketingBase}/blog/`} className="stc-lg-nav-link">
            Blog
          </a>
          <AuthTransitionLink
            href={`${authBasePath}/signup/`}
            direction="to-signup"
            className="stc-lg-nav-cta"
            onBeginExit={setExitingDir}
          >
            Create Account
          </AuthTransitionLink>
        </nav>
      </header>

      {/* Main Two-Column Center Stage */}
      <main className="stc-lg-main">
        {/* Left Editorial Column + Curved 3-Badge Arc */}
        <section className="stc-lg-left">
          <span className="stc-lg-eyebrow">Sales Tax Compliance</span>
          <h1 className="stc-lg-headline">Simplify Sales Tax for Your SaaS</h1>
          <p className="stc-lg-subcopy">
            Manage exemption records and nexus details across state workflows. Review tax treatment against current requirements.
          </p>

          <div className="stc-lg-arc-stage" aria-hidden="true">
            <svg className="stc-lg-arc-svg" viewBox="0 0 460 120" fill="none">
              <path
                d="M 10 105 Q 210 -20 450 96"
                stroke="#c5d4c8"
                strokeWidth="1.5"
              />
            </svg>

            <div className="stc-lg-badges">
              <div className="stc-lg-badge stc-lg-badge--1">
                <span className="stc-lg-badge-dot" />
                <div className="stc-lg-badge-box">
                  <FileText size={22} strokeWidth={1.8} />
                </div>
                <span className="stc-lg-badge-label">
                  Exemption
                  <br />
                  Certificates
                </span>
              </div>

              <div className="stc-lg-badge stc-lg-badge--2">
                <span className="stc-lg-badge-dot" />
                <div className="stc-lg-badge-box">
                  <LoginMiniUsMapIcon />
                </div>
                <span className="stc-lg-badge-label">
                  Nexus
                  <br />
                  Tracking
                </span>
              </div>

              <div className="stc-lg-badge stc-lg-badge--3">
                <span className="stc-lg-badge-dot" />
                <div className="stc-lg-badge-box">
                  <ShieldCheck size={22} strokeWidth={1.8} />
                </div>
                <span className="stc-lg-badge-label">
                  Sales Tax
                  <br />
                  Compliance
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Right Floating Login Card */}
        <section className="stc-lg-card" aria-label="Sign in">
          {notice && (
            <div className="stc-sb-alert stc-sb-alert--success" role="status">
              <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>{notice}</span>
            </div>
          )}

          {error && (
            <div className="stc-sb-alert stc-sb-alert--error" role="alert">
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>{error}</span>
            </div>
          )}

          {step === 1 ? (
            <>
              <h2 className="stc-lg-card-title">
                {inviteToken || inviteMissingToken ? "Accept Team Invite" : "Welcome Back"}
              </h2>
              <p className="stc-lg-card-sub">
                {inviteMissingToken
                  ? "Ask your workspace owner for a fresh invitation link, or sign in to an existing account."
                  : inviteToken && inviteNeedsExistingPassword
                    ? "Sign in with your existing SaaSTaxCalc password to join this team."
                    : inviteToken
                      ? "Create a password to join your team's workspace."
                      : "Log in to your SaaSTaxCalc workspace."}
              </p>

              <form onSubmit={handleStep1Submit}>
                <div className="stc-su-field">
                  <label htmlFor="login-email" className="stc-su-label">
                    Work Email
                  </label>
                  <div className="stc-lg-input-icon-wrap">
                    <span className="stc-lg-input-icon" aria-hidden="true">
                      <Mail size={16} />
                    </span>
                    <input
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      required
                      className={`stc-lg-input${inviteToken && inviteEmailLocked ? " stc-lg-input--locked" : ""}`}
                      placeholder="controller@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      readOnly={Boolean(inviteToken && inviteEmailLocked)}
                    />
                    {inviteToken && inviteEmailLocked && (
                      <span className="stc-lg-locked-pill">Invited</span>
                    )}
                  </div>
                </div>

                <div className="stc-su-field">
                  <label htmlFor="login-pw" className="stc-su-label">
                    {inviteToken && inviteNeedsExistingPassword
                      ? "Existing Account Password"
                      : inviteToken
                        ? "Choose a Password"
                        : "Password"}
                  </label>
                  <div className="stc-lg-input-icon-wrap">
                    <span className="stc-lg-input-icon" aria-hidden="true">
                      <Lock size={16} />
                    </span>
                    <input
                      id="login-pw"
                      type={showPassword ? "text" : "password"}
                      autoComplete={
                        inviteToken && !inviteNeedsExistingPassword
                          ? "new-password"
                          : "current-password"
                      }
                      required
                      minLength={
                        inviteToken && !inviteNeedsExistingPassword ? NEW_PASSWORD_MIN_LENGTH : 6
                      }
                      maxLength={
                        inviteToken && !inviteNeedsExistingPassword
                          ? NEW_PASSWORD_MAX_LENGTH
                          : undefined
                      }
                      className="stc-lg-input stc-lg-input--eye"
                      placeholder={
                        inviteToken && !inviteNeedsExistingPassword
                          ? "At least 10 characters"
                          : "••••••••••••"
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={inviteMissingToken}
                    />
                    <button
                      type="button"
                      className="stc-su-eye"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  {inviteToken && !inviteNeedsExistingPassword && (
                    <p
                      className={`stc-lg-pw-hint${password.length > 0 && !invitePasswordProblem ? " stc-lg-pw-hint--ok" : ""}`}
                    >
                      {password.length === 0
                        ? `Use at least ${NEW_PASSWORD_MIN_LENGTH} characters. Avoid common words or your email.`
                        : invitePasswordProblem
                          ? invitePasswordProblem
                          : "Password meets all requirements."}
                    </p>
                  )}
                </div>

                <div className="stc-lg-remember-row">
                  <label className="stc-lg-remember-chk">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      disabled={inviteMissingToken}
                    />
                    <span>Remember me</span>
                  </label>

                  {(!inviteToken || inviteNeedsExistingPassword) && !inviteMissingToken && (
                    <Link
                      href={`${authBasePath}/forgot-password/${
                        email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""
                      }`}
                      className="stc-lg-forgot"
                    >
                      Forgot password?
                    </Link>
                  )}
                </div>

                <button
                  type="submit"
                  className="stc-sb-btn-primary"
                  disabled={busy || inviteMissingToken}
                >
                  <span>
                    {busy
                      ? inviteToken
                        ? "Activating seat…"
                        : "Logging in…"
                      : inviteToken
                        ? "Activate Seat & Log In"
                        : "Log in"}
                  </span>
                  {!busy && <ArrowRight size={16} />}
                </button>

                {inviteToken || inviteMissingToken ? (
                  <div className="stc-su-switch-row">
                    Already have a workspace account?{" "}
                    <button
                      type="button"
                      className="stc-lg-switch-btn"
                      onClick={exitInviteMode}
                    >
                      Sign in normally
                    </button>
                  </div>
                ) : (
                  <div className="stc-su-switch-row">
                    Don&apos;t have an account?{" "}
                    <AuthTransitionLink
                      href={`${authBasePath}/signup/`}
                      direction="to-signup"
                      onBeginExit={setExitingDir}
                    >
                      Create Account
                    </AuthTransitionLink>
                  </div>
                )}
              </form>
            </>
          ) : (
            <div className="stc-lg-launch-box">
              <div className="stc-lg-launch-icon">
                <ShieldCheck size={28} />
              </div>
              <h2 className="stc-lg-card-title">
                {inviteToken ? "Seat Activated" : "Welcome Back!"}
              </h2>
              <p className="stc-lg-card-sub" style={{ marginBottom: 0 }}>
                Opening your 50-state compliance workspace…
              </p>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
