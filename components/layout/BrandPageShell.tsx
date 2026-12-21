"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Menu, X } from "lucide-react";
import { MobileNavDrawer } from "@/components/layout/MobileNavDrawer";
import "@/components/ecm/EcmHomePage.css";
import "@/components/layout/BrandPageShell.css";

type MenuName = "product" | "solutions" | "resources" | null;

export default function BrandPageShell({
  children,
  eyebrow = "SAASTAXCALC / TAX GUIDES & SUPPORT",
  wide = false,
  hideKicker = false,
  compactMain = false,
}: {
  children: React.ReactNode;
  eyebrow?: string;
  wide?: boolean;
  hideKicker?: boolean;
  compactMain?: boolean;
}) {
  const [openMenu, setOpenMenu] = useState<MenuName>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const closeNavigation = () => {
    setOpenMenu(null);
    setMobileOpen(false);
  };

  return (
    <div className="stc-topo-page brand-page-shell" onClick={() => setOpenMenu(null)}>
      <div className="st-top-promo-bar">
        <span className="st-top-promo-text">Are you ready for the Jan 1, 2027 CA &amp; CO SaaS Tax?</span>
        <Link href="/readiness-check/" className="st-top-promo-btn">
          Free Assessment <ArrowRight size={13} />
        </Link>
      </div>

      <header className="stc-topo-nav">
        <div className="stc-topo-nav-inner">
          <Link href="/" className="stc-topo-logo" onClick={closeNavigation}>SaaSTaxCalc</Link>

          <nav className="stc-topo-links" aria-label="Main navigation">
            <div className="stc-topo-nav-item" onClick={(event) => event.stopPropagation()}>
              <button
                type="button"
                className="stc-topo-nav-link"
                aria-expanded={openMenu === "product"}
                onClick={() => setOpenMenu(openMenu === "product" ? null : "product")}
              >
                Product <ChevronDown size={14} />
              </button>
              {openMenu === "product" && (
                <div className="stc-topo-dropdown">
                  <Link href="/try/" onClick={closeNavigation}>Interactive Demo</Link>
                  <Link href="/california-saas-sales-tax-calculator/" onClick={closeNavigation}>California Tax Calculator</Link>
                  <Link href="/colorado-saas-sales-tax-calculator/" onClick={closeNavigation}>Colorado Tax Calculator</Link>
                  <Link href="/pricing/" onClick={closeNavigation}>Plans &amp; Pricing</Link>
                  <Link href="/security/" onClick={closeNavigation}>Security</Link>
                </div>
              )}
            </div>
            <div className="stc-topo-nav-item" onClick={(event) => event.stopPropagation()}>
              <button
                type="button"
                className="stc-topo-nav-link"
                aria-expanded={openMenu === "solutions"}
                onClick={() => setOpenMenu(openMenu === "solutions" ? null : "solutions")}
              >
                Solutions <ChevronDown size={14} />
              </button>
              {openMenu === "solutions" && (
                <div className="stc-topo-dropdown">
                  <Link href="/california-sb-122-5m-direct-pay/" onClick={closeNavigation}>California SB 122</Link>
                  <Link href="/colorado-negotiated-license-exemption/" onClick={closeNavigation}>Colorado HB 26-1223</Link>
                  <Link href="/readiness-check/" onClick={closeNavigation}>2027 Readiness Check</Link>
                </div>
              )}
            </div>
            <div className="stc-topo-nav-item" onClick={(event) => event.stopPropagation()}>
              <button
                type="button"
                className="stc-topo-nav-link"
                aria-expanded={openMenu === "resources"}
                onClick={() => setOpenMenu(openMenu === "resources" ? null : "resources")}
              >
                Resources <ChevronDown size={14} />
              </button>
              {openMenu === "resources" && (
                <div className="stc-topo-dropdown">
                  <Link href="/learn/" onClick={closeNavigation}>Learning Center</Link>
                  <Link href="/blog/" onClick={closeNavigation}>Compliance Blog</Link>
                  <Link href="/contact/" onClick={closeNavigation}>Contact Support</Link>
                </div>
              )}
            </div>
            <Link href="/learn/" className="stc-topo-nav-link">Learn</Link>
            <Link href="/pricing/" className="stc-topo-nav-link">Pricing</Link>
          </nav>

          <div className="stc-topo-nav-right">
            <Link href="https://app.saastaxcalc.com/login/" className="stc-topo-login stc-desk-only">Log in</Link>
            <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-dark stc-desk-only">
              Start free trial <ArrowRight size={14} />
            </Link>
            <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-dark stc-mob-only-pill" onClick={closeNavigation}>
              Start free trial
            </Link>
            <button
              type="button"
              className="stc-topo-mob-btn"
              aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((open) => !open)}
            >
              {mobileOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>

        <MobileNavDrawer open={mobileOpen} onClose={closeNavigation} />
      </header>

      <main className={`brand-page-main${compactMain ? " brand-page-main--blog" : ""}`}>
        <div className={`brand-page-content${wide ? " brand-page-content--wide" : ""}`}>
          {!hideKicker && eyebrow ? <div className="brand-page-kicker">{eyebrow}</div> : null}
          {children}
        </div>
      </main>

      <footer className="stc-light-footer brand-page-footer">
        <div className="stc-container">
          <div className="stc-lfooter-top">
            <div className="stc-lfooter-brand">
              <Link href="/" className="stc-lfooter-logo">SaaSTaxCalc</Link>
              <p>Sales tax exemption compliance for B2B SaaS.</p>
            </div>
            <div className="stc-lfooter-cols">
              <div className="stc-lfooter-col">
                <h3>PRODUCT</h3>
                <ul>
                  <li><Link href="/try/">Features</Link></li>
                  <li><Link href="/pricing/">Pricing</Link></li>
                  <li><Link href="/security/">Security</Link></li>
                </ul>
              </div>
              <div className="stc-lfooter-col">
                <h3>RESOURCES</h3>
                <ul>
                  <li><Link href="/learn/">Learning Center</Link></li>
                  <li><Link href="/blog/">Compliance Blog</Link></li>
                  <li><Link href="/readiness-check/">Readiness Check</Link></li>
                </ul>
              </div>
              <div className="stc-lfooter-col">
                <h3>COMPANY</h3>
                <ul>
                  <li><Link href="/about/">About</Link></li>
                  <li><Link href="/contact/">Contact</Link></li>
                  <li><Link href="/pricing/">Plans</Link></li>
                </ul>
              </div>
              <div className="stc-lfooter-col">
                <h3>POLICIES</h3>
                <ul>
                  <li><Link href="/privacy-policy/">Privacy</Link></li>
                  <li><Link href="/terms/">Terms</Link></li>
                  <li><Link href="/refund-policy/">Refunds</Link></li>
                </ul>
              </div>
            </div>
          </div>
          <div className="stc-lfooter-bottom">
            <p>© {new Date().getFullYear()} SaaSTaxCalc Inc. All rights reserved.</p>
            <div className="stc-lfooter-legal">
              <Link href="/privacy-policy/">Privacy Policy</Link>
              <Link href="/terms/">Terms of Service</Link>
              <Link href="/refund-policy/">Refund Policy</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
