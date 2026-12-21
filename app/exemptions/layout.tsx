"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Building2, LogOut, Settings } from "lucide-react";
import SiteShell from "@/components/layout/SiteShell";
import { clearWorkspaceCacheOnLogout, getActiveOrg, listEntitiesForUser, setActiveOrg } from "@/lib/ecm/ecmSession";
import { broadcastLogoutSignal, getLoginRedirectUrl, startSessionLivenessGuard } from "@/lib/ecm/ecmSessionGuard";
import { EcmTeamMember, EcmUserAccount, ECM_ROLE_META } from "@/lib/ecm/ecmTypes";
import { getActiveTeamMember, loadOrInitWorkspace } from "@/lib/ecm/ecmWorkflow";

export default function ExemptionsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const isDashboard =
    pathname === "/" ||
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/exemptions/dashboard") ||
    pathname.startsWith("/customers") ||
    pathname.startsWith("/certificates") ||
    pathname.startsWith("/forms-library") ||
    pathname.startsWith("/compliance") ||
    pathname.startsWith("/reports") ||
    pathname.startsWith("/alerts") ||
    pathname.startsWith("/audit-trail") ||
    pathname.startsWith("/integrations") ||
    pathname.startsWith("/settings");
  const isLandingPage =
    pathname === "/exemptions" || pathname === "/exemptions/";
  const isUploadPortal =
    pathname.startsWith("/upload") ||
    pathname.startsWith("/exemptions/upload");
  const isLoginRoute =
    pathname.startsWith("/login") ||
    pathname.startsWith("/exemptions/login");
  const [hasInviteQuery, setHasInviteQuery] = useState<boolean>(() =>
    typeof window !== "undefined" ? new URLSearchParams(window.location.search).has("invite") : false
  );
  const isInvitePage = isLoginRoute && hasInviteQuery;
  const isProfile =
    pathname.startsWith("/profile") ||
    pathname.startsWith("/exemptions/profile");
  const isAppArea = isProfile;
  const [org, setOrg] = useState<EcmUserAccount | null>(null);
  const [entities, setEntities] = useState<EcmUserAccount[]>([]);
  const [activeMember, setActiveMember] = useState<EcmTeamMember | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHasInviteQuery(new URLSearchParams(window.location.search).has("invite"));
    }
  }, [pathname]);

  useEffect(() => {
    if (!isAppArea) return;
    const sync = () => {
      const currentOrg = getActiveOrg();
      setOrg(currentOrg);
      if (currentOrg) {
        const ws = loadOrInitWorkspace(currentOrg);
        setActiveMember(getActiveTeamMember(ws).member);
        const ownerEmail = currentOrg.parentEmail || currentOrg.email;
        const list = listEntitiesForUser(ownerEmail);
        setEntities(list.length > 0 ? list : [currentOrg]);
      } else {
        setActiveMember(null);
        setEntities([]);
      }
    };
    sync();
    window.addEventListener("ecm-org-updated", sync);
    window.addEventListener("storage", sync);
    const stopGuard = startSessionLivenessGuard({
      isDemoOrLocal: () => {
        const cur = getActiveOrg();
        return Boolean(cur && (cur.id === "demo_try_org" || cur.authMode === "local"));
      },
      onForceLogout: () => {
        setOrg(null);
        setEntities([]);
        setActiveMember(null);
        router.replace(getLoginRedirectUrl("session_expired"));
      },
    });
    return () => {
      window.removeEventListener("ecm-org-updated", sync);
      window.removeEventListener("storage", sync);
      stopGuard();
    };
  }, [isAppArea, pathname, router]);

  const handleSwitchEntity = (targetId: string) => {
    const target = entities.find((e) => e.id === targetId);
    if (!target || target.id === org?.id) return;
    setActiveOrg(target);
    loadOrInitWorkspace(target);
    window.dispatchEvent(new Event("ecm-org-updated"));
  };

  const handleLogout = () => {
    void fetch("/api/ecm/session/", { method: "DELETE", credentials: "same-origin" }).catch(() => {});
    if (typeof document !== "undefined") {
      document.cookie = "st_ecm_local_demo=; path=/; max-age=0; SameSite=Lax";
    }
    clearWorkspaceCacheOnLogout();
    broadcastLogoutSignal();
    setOrg(null);
    setEntities([]);
    setActiveMember(null);
    if (typeof window !== "undefined") {
      const isLocal = /^(localhost|127\.0\.0\.1|app\.localhost)$/i.test(window.location.hostname);
      const isAppSub = /^app\.(saastaxcalc\.com|localhost(?::\d+)?)$/i.test(window.location.host);
      window.location.href = isLocal ? (isAppSub ? "/login/" : "/exemptions/login/") : "https://saastaxcalc.com/";
    } else {
      router.push("/exemptions/login/");
    }
  };

  const isAuthPage =
    pathname.startsWith("/login") ||
    pathname.startsWith("/exemptions/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/exemptions/signup") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/exemptions/forgot-password");

  if (isDashboard || isUploadPortal || isLandingPage || (isAuthPage && !isInvitePage)) {
    return <>{children}</>;
  }

  if (isInvitePage) {
    return (
      <div
        style={{
          minHeight: "100vh",
          width: "100%",
          background: "#f8fafc",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px 16px",
        }}
      >
        {children}
      </div>
    );
  }

  if (isAppArea) {
    const displayName =
      activeMember?.name?.trim() ||
      org?.fullName?.trim() ||
      org?.companyName?.trim() ||
      "Account";
    const roleLabel = activeMember ? ECM_ROLE_META[activeMember.role]?.shortLabel : null;
    const initial = displayName.charAt(0).toUpperCase() || "A";

    return (
      <div className="ecm-shell">
        <header className="ecm-topbar">
          <div className="ecm-container ecm-topbar-inner">
            <div className="brand-group">
              <a href="https://saastaxcalc.com/exemptions/" className="brand-name">
                SaaSTaxCalc.com
              </a>
              <span className="brand-sep" aria-hidden="true">
                |
              </span>
              <span className="brand-tag">
                Exemption Certificate Manager
              </span>
            </div>

            <div className="ecm-topbar-right">
              {org && org.planTier === "firm" && entities.length > 1 ? (
                <label
                  className="ecm-entity-pill"
                  title="Switch active client entity / workspace"
                >
                  <Building2 size={12} style={{ opacity: 0.9, flexShrink: 0 }} />
                  <select
                    aria-label="Active workspace entity"
                    value={org.id}
                    onChange={(e) => handleSwitchEntity(e.target.value)}
                    style={{
                      background: "transparent",
                      color: "#FFFFFF",
                      border: "none",
                      outline: "none",
                      fontSize: "12.5px",
                      fontWeight: 700,
                      fontFamily: "var(--font-serif)",
                      cursor: "pointer",
                      maxWidth: "165px",
                    }}
                  >
                    {entities.map((ent) => (
                      <option key={ent.id} value={ent.id} style={{ color: "#0F2B63", background: "#FFFFFF" }}>
                        {ent.entityCode ? `[${ent.entityCode}] ` : ""}
                        {ent.companyName}
                      </option>
                    ))}
                  </select>
                </label>
              ) : org && org.planTier === "firm" ? (
                <Link
                  href="/exemptions/dashboard/?view=settings&tab=general"
                  className="ecm-entity-pill"
                  title="Manage multi-entity / CPA client workspaces"
                >
                  <Building2 size={12} style={{ opacity: 0.9 }} />
                  <span style={{ maxWidth: "135px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {org.companyName}
                  </span>
                </Link>
              ) : null}

              {org && (
                <Link
                  href="/exemptions/dashboard/?view=settings"
                  className={`ecm-user-chip ${isProfile ? "active" : ""}`}
                  title="Open Profile, Team & Settings"
                >
                  <span className="ecm-user-avatar" aria-hidden="true">
                    {initial}
                  </span>
                  <span>{displayName}</span>
                  {roleLabel && (
                    <span className="ecm-user-meta desk-only">· {roleLabel}</span>
                  )}
                  <Settings size={11} style={{ opacity: 0.78 }} />
                </Link>
              )}
              <a href="https://saastaxcalc.com/" className="ecm-topbar-logout" style={{ textDecoration: "none" }} title="Return to SaaSTaxCalc Homepage & Calculators">
                Homepage ↗
              </a>
              <button type="button" onClick={handleLogout} className="ecm-topbar-logout">
                <LogOut size={11} /> Log Out
              </button>
            </div>
          </div>
        </header>

        <main className="ecm-container ecm-main">
          {children}
        </main>

        <footer className="ecm-footer">
          <div className="ecm-container ecm-footer-inner">
            <div>© 2026 SaaSTaxCalc.com — Exemption Certificate Manager</div>
            <nav className="ecm-footer-links" aria-label="Footer legal links">
              <Link href="/privacy-policy/">Privacy Policy</Link>
              <span aria-hidden="true">|</span>
              <Link href="/refund-policy/">Refund Policy</Link>
              <span aria-hidden="true">|</span>
              <Link href="/disclaimer/">Disclaimer</Link>
              <span aria-hidden="true">|</span>
              <Link href="/contact/">Support</Link>
            </nav>
          </div>
        </footer>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <SiteShell>{children}</SiteShell>
    </div>
  );
}
