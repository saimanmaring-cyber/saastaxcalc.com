"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  formatPct,
  getFlagshipCities,
  slugifyCity,
} from "@/lib/tax/taxData";

interface SiteShellProps {
  children: React.ReactNode;
}

const AppHostContext = React.createContext(false);

function NavLink({
  href,
  className,
  style,
  onClick,
  children,
}: {
  href: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const isAppHost = React.useContext(AppHostContext);
  const isExternal = href.startsWith("http://") || href.startsWith("https://");

  if (isExternal) {
    return (
      <a href={href} className={className} style={style} onClick={onClick}>
        {children}
      </a>
    );
  }

  const finalHref = isAppHost
    ? `https://saastaxcalc.com${href.startsWith("/") ? href : `/${href}`}`
    : href;

  if (isAppHost) {
    return (
      <a href={finalHref} className={className} style={style} onClick={onClick}>
        {children}
      </a>
    );
  }

  return (
    <Link href={finalHref} prefetch={false} className={className} style={style} onClick={onClick}>
      {children}
    </Link>
  );
}

const emptySubscribe = () => () => {};

export default function SiteShell({ children }: SiteShellProps) {
  const pathname = usePathname() || "/";
  const [prevPathname, setPrevPathname] = useState(pathname);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const isAppHost = useSyncExternalStore(
    emptySubscribe,
    () => (typeof window !== "undefined" ? /^app\./i.test(window.location.host) : false),
    () => false
  );
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isCityRatesOpen, setIsCityRatesOpen] = useState(false);
  const [isGuidesOpen, setIsGuidesOpen] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);

  const caCities = getFlagshipCities("CA");
  const coCities = getFlagshipCities("CO");

  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setIsSidebarOpen(false);
    setOpenMenu(null);
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsSidebarOpen(false);
        setOpenMenu(null);
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    if (isSidebarOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = "";
    };
  }, [isSidebarOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isHome = pathname === "/";
  const isCa =
    pathname.startsWith("/california-saas-sales-tax-calculator") ||
    pathname.startsWith("/california/");
  const isCo =
    pathname.startsWith("/colorado-saas-sales-tax-calculator") ||
    pathname.startsWith("/colorado/");
  const isGuide =
    pathname.startsWith("/california-sb-122-5m-direct-pay") ||
    pathname.startsWith("/colorado-negotiated-license-exemption") ||
    pathname.startsWith("/best-saas-sales-tax-software");
  const isBlog = pathname.startsWith("/blog");
  const isEcm = pathname.startsWith("/exemptions");

  return (
    <AppHostContext.Provider value={isAppHost}>
      {/* Slim Top Readiness Assessment Announcement Banner */}
      {!pathname.startsWith("/readiness-check") && (
        <div className="st-top-promo-bar">
          <span className="st-top-promo-text">
            Are you ready for the Jan 1, 2027 CA &amp; CO SaaS Tax?
          </span>
          <NavLink href="/readiness-check/" className="st-top-promo-btn">
            Free Assessment →
          </NavLink>
        </div>
      )}

      {/* Mobile-Only Exact App Header (hidden on desktop >= 769px) */}
      <header className="mob-app-header">
        <div className="mob-app-header-top">
          <NavLink href="/" className="mob-app-brand" onClick={() => setIsSidebarOpen(false)}>
            <span className="mob-app-brand-text">SaaSTaxCalc.com</span>
          </NavLink>

          <div className="mob-app-header-actions">
            <Link href={isAppHost ? "/login/" : "/exemptions/login/"} className="mob-app-login-btn">
              Login
            </Link>
            <button
              type="button"
              className="mob-app-burger"
              aria-label="Open navigation menu"
              aria-expanded={isSidebarOpen}
              onClick={() => setIsSidebarOpen(true)}
            >
              <span />
              <span />
              <span />
            </button>
          </div>
        </div>

        <nav className="mob-app-subnav" aria-label="Quick tax links">
          <a
            href="https://cdtfa.ca.gov/taxes-and-fees/rates.aspx"
            target="_blank"
            rel="noopener noreferrer"
          >
            CDTFA ↗
          </a>
          <span className="mob-app-subnav-sep" aria-hidden="true">|</span>
          <a
            href="https://tax.colorado.gov/DR1002"
            target="_blank"
            rel="noopener noreferrer"
          >
            DR 1002 ↗
          </a>
          <span className="mob-app-subnav-sep" aria-hidden="true">|</span>
          <NavLink href="/blog/">Guides</NavLink>
          <span className="mob-app-subnav-sep" aria-hidden="true">|</span>
          <NavLink href="/best-saas-sales-tax-software/">Resources</NavLink>
        </nav>
      </header>

      <header className="site-header">
        <div className="st-container header-top">
          <div className="brand-group">
            <NavLink href="/" className="brand-name" onClick={() => setIsSidebarOpen(false)}>
              SaaSTaxCalc.com
            </NavLink>

            <span className="brand-sep" aria-hidden="true">
              |
            </span>
            <span className="brand-tag">
              50-State Exemption Certificate Manager &amp; 2027 SaaS Tax Calculators
            </span>
          </div>

          <nav className="top-utility-links" aria-label="Product navigation">
            <NavLink href="/exemptions/#pricing" style={{ fontWeight: 600 }}>
              Pricing
            </NavLink>
            <span aria-hidden="true">|</span>
            <Link href={isAppHost ? "/login/" : "/exemptions/login/"} style={{ fontWeight: 600 }}>
              ECM Login
            </Link>
            <Link
              href={isAppHost ? "/signup/" : "/exemptions/signup/"}
              style={{
                marginLeft: "8px",
                padding: "5px 11px",
                background: "#2C5C43",
                color: "#FFFFFF",
                borderRadius: "5px",
                fontWeight: 700,
                fontSize: "12px",
                textDecoration: "none",
                whiteSpace: "nowrap",
              }}
            >
              Start Free Trial
            </Link>
          </nav>
        </div>
      </header>

      <div className="nav-strip-wrap" ref={navRef}>
        <nav className="st-container nav-strip" aria-label="Main navigation">
          <NavLink
            href="/"
            className={`nav-btn ${isHome ? "active" : ""}`}
            style={{ textDecoration: "none" }}
          >
            Home
          </NavLink>

          <span className="nav-sep" aria-hidden="true">
            |
          </span>

          <NavLink
            href="/california-saas-sales-tax-calculator/"
            className={`nav-btn ${isCa ? "active" : ""}`}
            style={{ textDecoration: "none" }}
          >
            <span className="desk-txt">CA (SB 122)</span>
            <span className="mob-txt">CA</span>
          </NavLink>

          <span className="nav-sep" aria-hidden="true">
            |
          </span>

          <NavLink
            href="/colorado-saas-sales-tax-calculator/"
            className={`nav-btn ${isCo ? "active" : ""}`}
            style={{ textDecoration: "none" }}
          >
            <span className="desk-txt">CO (HB 26-1223)</span>
            <span className="mob-txt">CO</span>
          </NavLink>

          <span className="nav-sep" aria-hidden="true">
            |
          </span>

          <div className="nav-item-wrap">
            <button
              type="button"
              className="nav-btn"
              aria-expanded={openMenu === "cities"}
              onClick={() =>
                setOpenMenu(openMenu === "cities" ? null : "cities")
              }
            >
              City Rates ▾
            </button>
            {openMenu === "cities" && (
              <div className="dropdown-menu">
                <div
                  style={{
                    padding: "3px 11px",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#294C3A",
                    background: "#eff2ee",
                  }}
                >
                  California (SB 122)
                </div>
                {caCities.map((c) => (
                  <NavLink
                    key={c.city}
                    href={`/california/${slugifyCity(c.city)}/`}
                    onClick={() => setOpenMenu(null)}
                  >
                    {c.city} ({formatPct(c.totalRate)})
                  </NavLink>
                ))}
                <div
                  style={{
                    padding: "3px 11px",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: "#294C3A",
                    background: "#eff2ee",
                    marginTop: "3px",
                  }}
                >
                  Colorado (HB 26-1223)
                </div>
                {coCities.map((c) => (
                  <NavLink
                    key={c.city}
                    href={`/colorado/${slugifyCity(c.city)}/`}
                    onClick={() => setOpenMenu(null)}
                  >
                    {c.city} ({formatPct(c.totalRate)})
                  </NavLink>
                ))}
              </div>
            )}
          </div>

          <span className="nav-sep" aria-hidden="true">
            |
          </span>

          <div className="nav-item-wrap">
            <button
              type="button"
              className={`nav-btn ${isGuide ? "active" : ""}`}
              aria-expanded={openMenu === "guides"}
              onClick={() =>
                setOpenMenu(openMenu === "guides" ? null : "guides")
              }
            >
              Guides ▾
            </button>
            {openMenu === "guides" && (
              <div className="dropdown-menu align-right">
                <NavLink
                  href="/california-sb-122-5m-direct-pay/"
                  onClick={() => setOpenMenu(null)}
                >
                  SB 122 — $5M Direct-Pay Checker
                </NavLink>
                <NavLink
                  href="/colorado-negotiated-license-exemption/"
                  onClick={() => setOpenMenu(null)}
                >
                  CO Negotiated License Exemption Test
                </NavLink>
                <NavLink
                  href="/best-saas-sales-tax-software/"
                  onClick={() => setOpenMenu(null)}
                >
                  Best Sales Tax Software (CA &amp; CO)
                </NavLink>
              </div>
            )}
          </div>

          <span className="nav-sep" aria-hidden="true">
            |
          </span>

          <NavLink
            href="/blog/"
            className={`nav-btn ${isBlog ? "active" : ""}`}
            style={{ textDecoration: "none" }}
          >
            Blog
          </NavLink>

          <span className="nav-sep" aria-hidden="true">
            |
          </span>

          <NavLink
            href="/"
            className={`nav-btn ${isEcm ? "active" : ""}`}
            style={{ textDecoration: "none" }}
          >
            <span className="desk-txt">Exemption Certs</span>
            <span className="mob-txt">Certs</span>
          </NavLink>
        </nav>
      </div>

      <main className="st-container st-main">{children}</main>

      <footer className="site-footer">
        <div className="st-container" style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "10px", width: "100%" }}>
            <nav className="footer-links" aria-label="Footer legal links">
              <NavLink href="/about/">About</NavLink>
              <span aria-hidden="true">|</span>
              <NavLink href="/contact/">Contact</NavLink>
              <span aria-hidden="true">|</span>
              <NavLink href="/privacy-policy/">Privacy Policy</NavLink>
              <span aria-hidden="true">|</span>
              <NavLink href="/security/">Security</NavLink>
              <span aria-hidden="true">|</span>
              <NavLink href="/terms/">Terms</NavLink>
            <span aria-hidden="true">|</span>
            <NavLink href="/refund-policy/">Refund Policy</NavLink>
              <span aria-hidden="true">|</span>
              <NavLink href="/disclaimer/">Disclaimer</NavLink>
            </nav>

            <div style={{ display: "inline-flex", alignItems: "center", gap: "12px", fontSize: "12px" }}>
              <span style={{ color: "#68705f", fontSize: "11.5px" }}>Official Channels:</span>
              <a
                href="https://x.com/saastaxcalc"
                target="_blank"
                rel="noopener noreferrer me"
                aria-label="Follow SaaSTaxCalc on X (Twitter)"
                style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "#2C5C43", fontWeight: 600, textDecoration: "underline" }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
                <span>@saastaxcalc</span>
              </a>
              <span aria-hidden="true" style={{ color: "#96a08f" }}>|</span>
              <a
                href="https://www.linkedin.com/in/saastax-calculator-034750451/"
                target="_blank"
                rel="noopener noreferrer me"
                aria-label="Connect with SaaSTaxCalc on LinkedIn"
                style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "#2C5C43", fontWeight: 600, textDecoration: "underline" }}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 8.76a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2m1.39 9.74v-8.37H5.07v8.37h2.78z" />
                </svg>
                <span>LinkedIn</span>
              </a>
            </div>
          </div>

          <div style={{ color: "#68705f", fontSize: "11.5px", borderTop: "1px solid #CDD6C6", paddingTop: "8px", marginTop: "2px" }}>
            © 2026–2027 SaaSTaxCalc.com — 50-State B2B Exemption Certificate Manager (ECM) &amp; Free 2027 SaaS Sales Tax Calculators.
          </div>
        </div>
      </footer>

      {/* Mobile Navigation Drawer (Light Theme, Smooth Animated, Mobile Only) */}
      <div
        className={`mob-drawer-backdrop ${isSidebarOpen ? "open" : ""}`}
        onClick={() => setIsSidebarOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={`mob-drawer-panel ${isSidebarOpen ? "open" : ""}`}
        role="dialog"
        aria-label="Navigation Menu"
        aria-modal="true"
        aria-hidden={!isSidebarOpen}
        inert={!isSidebarOpen ? true : undefined}
      >
        <div className="mob-drawer-head">
          <div className="mob-drawer-head-left">
            <NavLink
              href="/"
              className="mob-drawer-brand"
              onClick={() => setIsSidebarOpen(false)}
            >
              SaaSTaxCalc.com
            </NavLink>
            <div className="mob-drawer-subtitle">Sales Tax Tools for SaaS Businesses</div>
          </div>
          <button
            type="button"
            className="mob-drawer-close"
            onClick={() => setIsSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </div>

        <nav className="mob-drawer-body" aria-label="Mobile Navigation Menu">
          {/* Group 1 */}
          <div className="mob-drawer-group">
            <NavLink
              href="/"
              className={`mob-drawer-link ${isHome ? "active" : ""}`}
              onClick={() => setIsSidebarOpen(false)}
            >
              <span>Home</span>
              <svg className="mob-drawer-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 6 15 12 9 18" />
              </svg>
            </NavLink>

            <NavLink
              href="/california-saas-sales-tax-calculator/"
              className={`mob-drawer-link ${isCa && pathname.includes("california-saas") ? "active" : ""}`}
              onClick={() => setIsSidebarOpen(false)}
            >
              <span>CA (SB 122 Calculator)</span>
              <svg className="mob-drawer-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 6 15 12 9 18" />
              </svg>
            </NavLink>

            <NavLink
              href="/colorado-saas-sales-tax-calculator/"
              className={`mob-drawer-link ${isCo && pathname.includes("colorado-saas") ? "active" : ""}`}
              onClick={() => setIsSidebarOpen(false)}
            >
              <span>CO (HB 26-1223 Calculator)</span>
              <svg className="mob-drawer-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 6 15 12 9 18" />
              </svg>
            </NavLink>
          </div>

          <div className="mob-drawer-divider" />

          {/* Group 2: Expandable Accordions */}
          <div className="mob-drawer-group">
            <div>
              <button
                type="button"
                className={`mob-drawer-accordion-btn ${isCityRatesOpen ? "expanded" : ""}`}
                onClick={() => setIsCityRatesOpen(!isCityRatesOpen)}
                aria-expanded={isCityRatesOpen}
              >
                <span>City Rates</span>
                <svg
                  className={`mob-drawer-chev ${isCityRatesOpen ? "rotated" : ""}`}
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {isCityRatesOpen && (
                <div className="mob-drawer-sublist">
                  <div className="mob-drawer-subhead">California Cities (SB 122)</div>
                  {caCities.map((c) => (
                    <NavLink
                      key={c.city}
                      href={`/california/${slugifyCity(c.city)}/`}
                      className="mob-drawer-subitem"
                      onClick={() => setIsSidebarOpen(false)}
                    >
                      <span>{c.city}</span>
                      <span className="mob-drawer-subrate">{formatPct(c.totalRate)}</span>
                    </NavLink>
                  ))}
                  <div className="mob-drawer-subhead" style={{ marginTop: "5px" }}>Colorado Cities (HB 26-1223)</div>
                  {coCities.map((c) => (
                    <NavLink
                      key={c.city}
                      href={`/colorado/${slugifyCity(c.city)}/`}
                      className="mob-drawer-subitem"
                      onClick={() => setIsSidebarOpen(false)}
                    >
                      <span>{c.city}</span>
                      <span className="mob-drawer-subrate">{formatPct(c.totalRate)}</span>
                    </NavLink>
                  ))}
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                className={`mob-drawer-accordion-btn ${isGuidesOpen ? "expanded" : ""}`}
                onClick={() => setIsGuidesOpen(!isGuidesOpen)}
                aria-expanded={isGuidesOpen}
              >
                <span>Compliance Guides</span>
                <svg
                  className={`mob-drawer-chev ${isGuidesOpen ? "rotated" : ""}`}
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
              {isGuidesOpen && (
                <div className="mob-drawer-sublist">
                  <NavLink
                    href="/best-saas-sales-tax-software/"
                    className="mob-drawer-subitem"
                    onClick={() => setIsSidebarOpen(false)}
                  >
                    <span>Best SaaS Tax Software (CA &amp; CO)</span>
                    <span aria-hidden="true">›</span>
                  </NavLink>
                  <NavLink
                    href="/california-sb-122-5m-direct-pay/"
                    className="mob-drawer-subitem"
                    onClick={() => setIsSidebarOpen(false)}
                  >
                    <span>CA SB 122 — $5M Direct-Pay Checker</span>
                    <span aria-hidden="true">›</span>
                  </NavLink>
                  <NavLink
                    href="/colorado-negotiated-license-exemption/"
                    className="mob-drawer-subitem"
                    onClick={() => setIsSidebarOpen(false)}
                  >
                    <span>CO Negotiated License Exemption Test</span>
                    <span aria-hidden="true">›</span>
                  </NavLink>
                </div>
              )}
            </div>
          </div>

          <div className="mob-drawer-divider" />

          {/* Group 3 */}
          <div className="mob-drawer-group">
            <NavLink
              href="/blog/"
              className={`mob-drawer-link ${isBlog ? "active" : ""}`}
              onClick={() => setIsSidebarOpen(false)}
            >
              <span>Blog &amp; State Matrix</span>
              <svg className="mob-drawer-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 6 15 12 9 18" />
              </svg>
            </NavLink>

            <NavLink
              href="/"
              className={`mob-drawer-link ${isEcm ? "active" : ""}`}
              onClick={() => setIsSidebarOpen(false)}
            >
              <span>Exemption Certs (ECM)</span>
              <svg className="mob-drawer-chev" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="9 6 15 12 9 18" />
              </svg>
            </NavLink>
          </div>

          {/* Bottom QUICK LINKS Card */}
          <div className="mob-drawer-quick-card">
            <div className="mob-drawer-quick-title">QUICK LINKS</div>
            <a
              href="https://cdtfa.ca.gov/taxes-and-fees/rates.aspx"
              target="_blank"
              rel="noopener noreferrer"
              className="mob-drawer-quick-link"
            >
              <span>Official CDTFA Rates</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="7" y1="17" x2="17" y2="7" />
                <polyline points="8 7 17 7 17 16" />
              </svg>
            </a>
            <a
              href="https://tax.colorado.gov/DR1002"
              target="_blank"
              rel="noopener noreferrer"
              className="mob-drawer-quick-link"
            >
              <span>Colorado DOR DR 1002 rates</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="7" y1="17" x2="17" y2="7" />
                <polyline points="8 7 17 7 17 16" />
              </svg>
            </a>
            <Link
              href={isAppHost ? "/login/" : "/exemptions/login/"}
              className="mob-drawer-quick-link"
              onClick={() => setIsSidebarOpen(false)}
            >
              <span>ECM Sign In / Portal</span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <line x1="7" y1="17" x2="17" y2="7" />
                <polyline points="8 7 17 7 17 16" />
              </svg>
            </Link>
          </div>
        </nav>
      </aside>
    </AppHostContext.Provider>
  );
}
