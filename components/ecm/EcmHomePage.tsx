"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronDown,
  FileSignature,
  FolderClock,
  Link2,
  Lock,
  MapPin,
  Menu,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import usStatesMapRaw from "@/data/us_states_map.json";
import { MobileNavDrawer } from "@/components/layout/MobileNavDrawer";
import "@/components/ecm/EcmHomePage.css";

interface StateShape {
  code: string;
  name: string;
  d: string;
}

const US_STATE_SHAPES: StateShape[] = usStatesMapRaw as StateShape[];

const MAP_PINS = [
  { x: 178, y: 245, label: "California" },
  { x: 358, y: 248, label: "Colorado" },
  { x: 525, y: 145, label: "Minnesota" },
  { x: 545, y: 235, label: "Illinois" },
  { x: 465, y: 375, label: "Texas" },
  { x: 675, y: 235, label: "Ohio" },
  { x: 755, y: 175, label: "New York" },
  { x: 735, y: 420, label: "Florida" },
];

const HOME_FAQS = [
  {
    q: "What does exemption certificate software do for B2B SaaS teams?",
    a: "It gives your team one place to collect, organize, review, and renew buyer resale and exemption records. SaaSTaxCalc handles the buyer upload link, state-specific review prompts, renewal reminders, and audit exports. Your team still decides whether each document supports the exemption claimed.",
  },
  {
    q: "Does Stripe Tax collect or verify exemption certificates on its own?",
    a: "Stripe Tax calculates tax and includes certificate tools in some products, and third-party apps in the Stripe App Marketplace offer different levels of coverage. SaaSTaxCalc gives you a separate workflow to request forms from buyers, pull out key fields, and review each record before you mark a customer tax-exempt.",
  },
  {
    q: "Which state resale and 2027 SaaS tax forms can I track in SaaSTaxCalc?",
    a: "SaaSTaxCalc includes certificate workflows and state form references across all 50 US states. Some forms can be filled out directly in the workspace, while others are uploaded as PDFs. You can store California, Colorado, SST, MTC, and other state forms, though you should always confirm the current form version and rules with the state tax agency.",
  },
  {
    q: "How does the buyer upload link work without a login?",
    a: "You email your buyer a direct link during onboarding or billing setup. They open it on a phone or computer, fill in the required state tax ID and exemption reason on the official form, and sign in under two minutes without creating an account or password.",
  },
  {
    q: "How does SaaSTaxCalc pricing compare to Avalara CertCapture?",
    a: "Enterprise tools like Avalara CertCapture and Vertex usually require a sales quote and annual contracts starting around $3,000 to $15,000+ a year. SaaSTaxCalc has flat monthly plans: $29/month for up to 100 certificates, $79/month for up to 500 certificates, and $149/month for unlimited certificates and team seats. Every plan includes a 14-day free trial.",
  },
  {
    q: "How does SaaSTaxCalc help if a state audits us?",
    a: "The workspace pulls details from uploaded certificates, shows state review prompts, and logs every action your team takes. Renewal reminders, read-only sharing, and state-sorted ZIP exports help keep your records organized, though your team decides whether a document meets state rules and no software can guarantee an audit outcome.",
  },
];

type NavDropdownKey = "product" | "solutions" | "resources" | null;

export default function EcmHomePage() {
  const [openMenu, setOpenMenu] = useState<NavDropdownKey>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");

  return (
    <div className="stc-topo-page" onClick={() => openMenu && setOpenMenu(null)}>
      <a href="#main-content" className="stc-skip-link">Skip to main content</a>
      {/* Top Announcement Bar */}
      <div className="st-top-promo-bar">
        <span className="st-top-promo-text">
          Preparing for the Jan 1, 2027 CA SB 122 &amp; CO HB 26-1223 SaaS tax rules?
        </span>
        <Link href="/readiness-check/" className="st-top-promo-btn">
          Check Your 2027 Readiness →
        </Link>
      </div>

      {/* Section A: Full-Bleed Topographic Hero */}
      <section id="main-content" className="stc-topo-hero-section">
        <div className="stc-topo-bg" aria-hidden="true">
          <picture>
            <source media="(max-width: 768px)" srcSet="/images/hero-topo-bg-mobile.webp" type="image/webp" />
            <source media="(max-width: 768px)" srcSet="/images/hero-topo-bg-mobile.avif" type="image/avif" />
            <source srcSet="/images/hero-topo-bg.webp" type="image/webp" />
            <source srcSet="/images/hero-topo-bg.avif" type="image/avif" />
            <img
              src="/images/hero-topo-bg.webp"
              alt=""
              width={1600}
              height={1109}
              className="stc-topo-bg-img"
              fetchPriority="high"
              loading="eager"
              decoding="sync"
            />
          </picture>
        </div>

        {/* Top Navigation Bar */}
        <header className="stc-topo-nav">
          <div className="stc-topo-nav-inner">
            <Link href="/" className="stc-topo-logo">
              SaaSTaxCalc
            </Link>

            <nav className="stc-topo-links" aria-label="Main Navigation">
              <div className="stc-topo-nav-item" onClick={(e) => e.stopPropagation()}>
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
                    <Link href="/try/">Interactive Demo</Link>
                    <Link href="/california-saas-sales-tax-calculator/">California Tax Calculator</Link>
                    <Link href="/colorado-saas-sales-tax-calculator/">Colorado Tax Calculator</Link>
                  </div>
                )}
              </div>

              <div className="stc-topo-nav-item" onClick={(e) => e.stopPropagation()}>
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
                    <Link href="/california-sb-122-5m-direct-pay/">CA SB 122 Readiness</Link>
                    <Link href="/colorado-negotiated-license-exemption/">CO HB 26-1223 Readiness</Link>
                    <Link href="/avalara-certcapture-alternative/">Avalara Alternative</Link>
                    <Link href="/readiness-check/">2027 Readiness Check</Link>
                  </div>
                )}
              </div>

              <div className="stc-topo-nav-item" onClick={(e) => e.stopPropagation()}>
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
                    <Link href="/learn/">State Tax Guides</Link>
                    <Link href="/blog/">Compliance Blog</Link>
                    <Link href="/best-saas-sales-tax-software/">Software Comparison</Link>
                  </div>
                )}
              </div>

              <Link href="/learn/" className="stc-topo-nav-link">
                Learn
              </Link>
              <Link href="/pricing/" className="stc-topo-nav-link">
                Pricing
              </Link>
            </nav>

            <div className="stc-topo-nav-right">
              <Link href="https://app.saastaxcalc.com/login/" className="stc-topo-login stc-desk-only">
                Log in
              </Link>
              <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-dark stc-desk-only">
                Start free trial <ArrowRight size={14} />
              </Link>
              <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-dark stc-mob-only-pill">
                Start free
              </Link>
              <button
                type="button"
                className="stc-topo-mob-btn"
                aria-label="Toggle menu"
                onClick={() => setMobileOpen((prev) => !prev)}
              >
                {mobileOpen ? <X size={19} /> : <Menu size={19} />}
              </button>
            </div>
          </div>

          <MobileNavDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} />
        </header>

        {/* Hero Canvas */}
        <div className="stc-topo-main">
          <div className="stc-mob-hero-scenic" aria-hidden="true">
            <svg className="stc-mob-arc-svg" viewBox="0 0 320 90">
              <defs>
                <path id="stcMobArcPath" d="M 32 76 A 128 92 0 0 1 268 58" />
              </defs>
              <text className="stc-mob-arc-txt">
                <textPath href="#stcMobArcPath" startOffset="46%" textAnchor="middle">
                  SALES TAX EXEMPTIONS
                </textPath>
              </text>
              <text x="148" y="64" textAnchor="middle" className="stc-mob-arc-sub">
                FOR B2B SAAS
              </text>
            </svg>
          </div>

          <div className="stc-topo-hero">
            <p className="stc-hero-eyebrow">EXEMPTION CERTIFICATES FOR B2B SAAS</p>

            <h1 className="stc-topo-h1">
              50-State Exemption Certificate Tracking Without the Paper Chase
            </h1>

            <p className="stc-topo-sub">
              Collect, review, and renew buyer resale certificates across all 50 states.
              No buyer logins, works alongside Stripe Tax, and plans start at $29/mo.
            </p>

            <div className="stc-topo-ctas">
              <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-dark stc-cta-btn">
                Start Free Trial <ArrowRight size={15} />
              </Link>
              <Link href="/try/" className="stc-topo-pill-light stc-cta-btn">
                Try Live Sandbox <ArrowRight size={15} />
              </Link>
            </div>

            <ul className="stc-topo-trust">
              <li>
                <Check size={13} strokeWidth={2.5} />
                <span>50 States + SST &amp; MTC</span>
              </li>
              <li>
                <Check size={13} strokeWidth={2.5} />
                <span>No Buyer Logins</span>
              </li>
              <li>
                <Check size={13} strokeWidth={2.5} />
                <span>Works with Stripe Tax</span>
              </li>
              <li>
                <Check size={13} strokeWidth={2.5} />
                <span>Encrypted Storage</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Section B: How It Works — Winding Trail Compliance Journey */}
      <section className="stc-journey-section" id="how-it-works">
        <div className="stc-container">
          <div className="stc-center-head">
            <span className="stc-pill-tag">HOW IT WORKS</span>
            <h2 className="stc-h2">Collect, review, and renew certificates in four steps</h2>
            <p className="stc-lead">
              Keep every buyer resale form in one place instead of digging through email threads and
              shared drives.
            </p>
          </div>

          <div className="stc-trail-stage">
            <svg
              className="stc-winding-svg"
              viewBox="0 0 240 620"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="trailFade" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#c96b4b" stopOpacity="0" />
                  <stop offset="12%" stopColor="#c96b4b" stopOpacity="1" />
                  <stop offset="88%" stopColor="#c96b4b" stopOpacity="1" />
                  <stop offset="100%" stopColor="#c96b4b" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M120 0 C 120 55, 68 75, 68 115 C 68 165, 178 180, 178 235 C 178 295, 62 315, 62 370 C 62 430, 178 445, 178 505 C 178 555, 120 580, 120 620"
                fill="none"
                stroke="url(#trailFade)"
                strokeWidth="2.5"
              />
            </svg>

            {/* Step 1 */}
            <div className="stc-journey-row left">
              <article className="stc-jcard">
                <div className="stc-jcard-top">
                  <span className="stc-jcard-sub-pill">No-login buyer link</span>
                  <Link2 size={17} className="stc-jcard-ico" />
                </div>
                <h3>1. Send a direct upload link</h3>
                <p>
                  Email a private link when you onboard a customer. Your buyer opens it right away
                  without creating an account or password.
                </p>
              </article>
              <div className="stc-trail-node" data-step="01" aria-hidden="true" />
              <div className="stc-journey-spacer" />
            </div>

            {/* Step 2 */}
            <div className="stc-journey-row right">
              <div className="stc-journey-spacer" />
              <div className="stc-trail-node" data-step="02" aria-hidden="true" />
              <article className="stc-jcard">
                <div className="stc-jcard-top">
                  <span className="stc-jcard-sub-pill">Official state forms</span>
                  <FileSignature size={17} className="stc-jcard-ico" />
                </div>
                <h3>2. Guided state forms and eSign</h3>
                <p>
                  Buyers fill out the right state or multi-state SST/MTC form on any device, with
                  required tax IDs checked before they sign.
                </p>
              </article>
            </div>

            {/* Step 3 */}
            <div className="stc-journey-row left">
              <article className="stc-jcard">
                <div className="stc-jcard-top">
                  <span className="stc-jcard-sub-pill">Good Faith review</span>
                  <ShieldCheck size={17} className="stc-jcard-ico" />
                </div>
                <h3>3. Review before you approve</h3>
                <p>
                  Side-by-side prompts flag missing fields or older form versions so your team can
                  check each document against current state rules.
                </p>
              </article>
              <div className="stc-trail-node" data-step="03" aria-hidden="true" />
              <div className="stc-journey-spacer" />
            </div>

            {/* Step 4 */}
            <div className="stc-journey-row right">
              <div className="stc-journey-spacer" />
              <div className="stc-trail-node" data-step="04" aria-hidden="true" />
              <article className="stc-jcard">
                <div className="stc-jcard-top">
                  <span className="stc-jcard-sub-pill">Renewals and exports</span>
                  <FolderClock size={17} className="stc-jcard-ico" />
                </div>
                <h3>4. Renewal alerts and Audit ZIPs</h3>
                <p>
                  Automatic reminders go out 60, 30, and 7 days before a certificate expires. Export
                  a state-sorted Audit ZIP or give your CPA read-only access.
                </p>
              </article>
            </div>
          </div>
        </div>
      </section>

      {/* Section C: The Stripe Tax & Billing Stack Wedge */}
      <section className="stc-band-section" id="stripe-tax">
        <div className="stc-container">
          <div className="stc-center-head stc-center-head--wide">
            <span className="stc-pill-tag">BILLING STACK FIT</span>
            <h2 className="stc-h2">
              Works alongside Stripe Tax, Chargebee, and your existing billing stack
            </h2>
            <p className="stc-lead">
              Most B2B SaaS finance teams already calculate sales tax in Stripe Tax, Chargebee,
              Paddle, or QuickBooks. You don&apos;t need to rip out your billing setup just to
              track resale certificates. Stripe Tax lets you mark a customer &ldquo;tax-exempt&rdquo;
              and attach raw files by API, but it doesn&apos;t chase buyers for signed forms, check
              state Good Faith fields, or remind you before certificates expire.
            </p>
          </div>

          <div className="stc-cap-grid">
            <article className="stc-cap-card">
              <h3>Collect before you mark exempt</h3>
              <p>
                Send a buyer link during enterprise deal desk or self-serve signup before turning
                off tax.
              </p>
            </article>
            <article className="stc-cap-card">
              <h3>Check the required fields</h3>
              <p>
                Review every required state tax ID, signature date, and SaaS exemption code in one
                place.
              </p>
            </article>
            <article className="stc-cap-card">
              <h3>Keep audit records together</h3>
              <p>
                Store each signed certificate next to the customer ID from your billing system so
                you can pull it up in seconds.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Section D: 50-State Form Coverage & 2027 SaaS Tax Readiness */}
      <section className="stc-usmap-section" id="state-coverage">
        <div className="stc-container">
          <div className="stc-center-head stc-center-head--wide">
            <span className="stc-pill-tag">STATE FORM WORKFLOWS</span>
            <h2 className="stc-h2">50-state certificate workflows built for SaaS</h2>
            <p className="stc-lead">
              Get state form references, collection steps, and review prompts in one workspace.
              Some forms can be filled out online and others are uploaded as PDFs. Always confirm
              current agency guidance before relying on a form or tax rule, including California
              and Colorado rules taking effect in 2027.
            </p>
          </div>

          <div className="stc-usmap-wrap">
            <svg
              className="stc-usmap-svg"
              viewBox="0 0 960 600"
              role="img"
              aria-label="50-State US Compliance Coverage Map"
            >
              <defs>
                <pattern
                  id="usTopoPattern"
                  width="220"
                  height="220"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M-20 40 C 40 15, 95 65, 155 40 S 210 25, 240 50"
                    fill="none"
                    stroke="#cfd8c8"
                    strokeWidth="0.9"
                  />
                  <path
                    d="M-20 90 C 45 65, 100 115, 160 90 S 215 75, 240 100"
                    fill="none"
                    stroke="#cfd8c8"
                    strokeWidth="0.9"
                  />
                  <path
                    d="M-20 145 C 50 120, 105 170, 165 145 S 215 130, 240 155"
                    fill="none"
                    stroke="#cfd8c8"
                    strokeWidth="0.9"
                  />
                  <path
                    d="M-20 195 C 55 170, 110 215, 170 195 S 215 180, 240 205"
                    fill="none"
                    stroke="#cfd8c8"
                    strokeWidth="0.9"
                  />
                </pattern>
              </defs>

              <g>
                {US_STATE_SHAPES.map((st) => (
                  <path
                    key={st.code}
                    d={st.d}
                    fill="url(#usTopoPattern)"
                    stroke="#8d9b8e"
                    strokeWidth="1.05"
                    strokeLinejoin="round"
                  />
                ))}
              </g>

              <g opacity="0.28" pointerEvents="none">
                {US_STATE_SHAPES.map((st) => (
                  <path key={`${st.code}-tint`} d={st.d} fill="#dce4d4" />
                ))}
              </g>

              {MAP_PINS.map((pin) => (
                <g key={pin.label} transform={`translate(${pin.x}, ${pin.y})`}>
                  <circle cx="0" cy="0" r="11" fill="#ffffff" stroke="#859486" strokeWidth="1.2" />
                  <MapPin x="-6.5" y="-6.5" width="13" height="13" color="#3d4d42" />
                </g>
              ))}
            </svg>
          </div>

          <div className="stc-coverage-grid">
            <article className="stc-cap-card">
              <h3>Multi-state uniform certificates</h3>
              <p>
                Streamlined Sales Tax (SST Form F0003) covering 23 full member states (plus
                associate-member Tennessee) and the Multistate Tax Commission (MTC Uniform Sales
                &amp; Use Tax Exemption Certificate).
              </p>
            </article>
            <article className="stc-cap-card">
              <h3>California SB 122 (Effective Jan 1, 2027)</h3>
              <p>
                Collect and track CA CDTFA-230 resale certificates and $5M Qualified Purchaser Direct
                Payment Permits (CDTFA-400-DP).
              </p>
            </article>
            <article className="stc-cap-card">
              <h3>Colorado HB 26-1223 (Effective Jan 1, 2027)</h3>
              <p>
                Track Colorado Form DR 5002 resale exemptions alongside signed Negotiated Master
                Services Agreements (MSAs) and enterprise software license records.
              </p>
            </article>
            <article className="stc-cap-card">
              <h3>High-volume SaaS states</h3>
              <p>
                Built-in eSign templates and review rules for Texas Form 01-339, New York Form
                ST-120, Washington Reseller Permits, Massachusetts Form ST-5, Florida Form DR-13,
                North Carolina Form E-595E, and Arizona Form 5000.
              </p>
            </article>
          </div>

          <div className="stc-inline-links">
            <Link href="/learn/" className="stc-inline-link">
              Browse 50-State Exemption Guides <ArrowRight size={14} />
            </Link>
            <span className="stc-inline-dot" aria-hidden="true">
              ·
            </span>
            <Link href="/try/" className="stc-inline-link">
              Test Official Forms in the Live Sandbox <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* Section E: Structured Comparison Table */}
      <section className="stc-band-section" id="comparison">
        <div className="stc-container">
          <div className="stc-center-head stc-center-head--wide">
            <span className="stc-pill-tag">SIDE-BY-SIDE COMPARISON</span>
            <h2 className="stc-h2">
              How SaaSTaxCalc compares to legacy enterprise ECM tools
            </h2>
          </div>

          <div className="stc-table-card">
            <div className="stc-table-scroll">
              <table className="stc-compare-table">
                <thead>
                  <tr>
                    <th scope="col">Capability</th>
                    <th scope="col" className="stc-col-brand">
                      SaaSTaxCalc
                    </th>
                    <th scope="col">Legacy Enterprise ECM (Avalara / Vertex)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td data-label="Capability">Starting Price</td>
                    <td className="stc-col-brand" data-label="SaaSTaxCalc">
                      <strong>$29/month</strong> (flat, month-to-month)
                    </td>
                    <td data-label="Legacy Enterprise ECM">
                      $3,000–$15,000+/year (custom sales quote)
                    </td>
                  </tr>
                  <tr>
                    <td data-label="Capability">Setup Time</td>
                    <td className="stc-col-brand" data-label="SaaSTaxCalc">
                      Under 5 minutes (self-serve + live sandbox)
                    </td>
                    <td data-label="Legacy Enterprise ECM">
                      Weeks of onboarding &amp; setup fees
                    </td>
                  </tr>
                  <tr>
                    <td data-label="Capability">Buyer Experience</td>
                    <td className="stc-col-brand" data-label="SaaSTaxCalc">
                      Direct link with no login &amp; fast eSign
                    </td>
                    <td data-label="Legacy Enterprise ECM">
                      Account portals or print-and-scan PDFs
                    </td>
                  </tr>
                  <tr>
                    <td data-label="Capability">Billing Setup</td>
                    <td className="stc-col-brand" data-label="SaaSTaxCalc">
                      Standalone — pairs with Stripe Tax, Chargebee, CSV
                    </td>
                    <td data-label="Legacy Enterprise ECM">
                      Pushes full-suite tax engine lock-in
                    </td>
                  </tr>
                  <tr>
                    <td data-label="Capability">2027 SaaS Tax Rules</td>
                    <td className="stc-col-brand" data-label="SaaSTaxCalc">
                      Built-in CA SB 122 &amp; CO HB 26-1223 workflows
                    </td>
                    <td data-label="Legacy Enterprise ECM">
                      Generic retail and manufacturing flows
                    </td>
                  </tr>
                  <tr>
                    <td data-label="Capability">Audit Export &amp; CPA Access</td>
                    <td className="stc-col-brand" data-label="SaaSTaxCalc">
                      1-click state-sorted Audit ZIP + free read-only CPA access
                    </td>
                    <td data-label="Legacy Enterprise ECM">
                      Paid seats or complex enterprise exports
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="stc-inline-links">
            <Link href="/avalara-certcapture-alternative/" className="stc-inline-link">
              Compare SaaSTaxCalc vs. Avalara CertCapture <ArrowRight size={14} />
            </Link>
          </div>
        </div>
      </section>

      {/* Section F: Transparent Pricing Strip + Security & Governance */}
      <section className="stc-band-section" id="pricing">
        <div className="stc-container">
          <div className="stc-center-head stc-center-head--wide">
            <span className="stc-pill-tag">CLEAR PRICING</span>
            <h2 className="stc-h2">Simple monthly pricing, no annual lock-in</h2>
            <p className="stc-lead stc-mob-pricing-sub">
              14-day free trial ($0 today) · No sales calls.
            </p>
            <div className="stc-billing-toggle" role="group" aria-label="Billing frequency">
              <button
                type="button"
                className={billing === "monthly" ? "is-active" : ""}
                onClick={() => setBilling("monthly")}
              >
                Monthly
              </button>
              <button
                type="button"
                className={billing === "annual" ? "is-active" : ""}
                onClick={() => setBilling("annual")}
              >
                Annual · Save 20%
              </button>
            </div>
          </div>

          <div className="stc-pricing-grid">
            <article className="stc-price-card">
              <div className="stc-price-head">
                <h3>Starter</h3>
                <div className="stc-price-num">
                  {billing === "annual" ? "$23" : "$29"}
                  <span>/mo</span>
                </div>
                <div className="stc-price-annual-note">Or $279/yr billed annually</div>
              </div>
              <p className="stc-price-copy">
                Up to 100 active certificates, all 50 states, no-login buyer eSign, renewal
                alerts, and 1-click Audit ZIPs.
              </p>
              <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-light stc-price-cta">
                Start 14-day free trial <ArrowRight size={14} />
              </Link>
            </article>

            <article className="stc-price-card stc-price-card--featured">
              <div className="stc-price-head">
                <div className="stc-price-title-row">
                  <h3>Growth</h3>
                  <span className="stc-price-badge">Most Popular</span>
                </div>
                <div className="stc-price-num">
                  {billing === "annual" ? "$62" : "$79"}
                  <span>/mo</span>
                </div>
                <div className="stc-price-annual-note">Or $749/yr billed annually</div>
              </div>
              <p className="stc-price-copy">
                Up to 500 active certificates, priority review workflows, multi-user finance &amp;
                AR roles, and bulk CSV import.
              </p>
              <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-dark stc-price-cta">
                Start 14-day free trial <ArrowRight size={14} />
              </Link>
            </article>

            <article className="stc-price-card">
              <div className="stc-price-head">
                <h3>CPA &amp; Firm</h3>
                <div className="stc-price-num">
                  {billing === "annual" ? "$119" : "$149"}
                  <span>/mo</span>
                </div>
                <div className="stc-price-annual-note">Or $1,429/yr billed annually</div>
              </div>
              <p className="stc-price-copy">
                Unlimited active certificates, unlimited team &amp; read-only external CPA seats,
                and multi-entity workspace support.
              </p>
              <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-light stc-price-cta">
                Start 14-day free trial <ArrowRight size={14} />
              </Link>
            </article>
          </div>

          <p className="stc-pricing-subnote">
            14-day free trial on every plan · Save 20% with annual billing · Cancel anytime.{" "}
            <Link href="/pricing/" className="stc-inline-link-plain">
              Compare all plans →
            </Link>
          </p>

          {/* Done-for-You Managed Service Option */}
          <div
            style={{
              marginTop: "28px",
              padding: "26px 28px",
              borderRadius: "16px",
              background: "#f6f8f3",
              border: "1px solid #d5ddd0",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "20px",
            }}
          >
            <div style={{ flex: "1 1 320px", minWidth: 0 }}>
              <span
                style={{
                  display: "inline-block",
                  fontSize: "11px",
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  color: "#9a4a2e",
                  background: "#f9ebe5",
                  border: "1px solid #e6c6b8",
                  borderRadius: "999px",
                  padding: "3px 10px",
                  marginBottom: "10px",
                }}
              >
                DONE-FOR-YOU OPTION
              </span>
              <h3
                style={{
                  margin: "0 0 8px",
                  fontSize: "21px",
                  lineHeight: 1.25,
                  color: "#1c2d23",
                  fontWeight: 700,
                }}
              >
                Want your certificate backlog cleared for you?
              </h3>
              <p
                style={{
                  margin: 0,
                  fontSize: "14.5px",
                  lineHeight: 1.55,
                  color: "#46554b",
                  maxWidth: "620px",
                }}
              >
                Skip setting up software yourself. Start with a{" "}
                <strong>$299 Audit-Risk Scan</strong> (one-time gap report on your exempt
                customer list) or hand off chasing, checks, and renewals with our{" "}
                <strong>$399/mo Managed Service</strong>.
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
              <Link href="/managed-intake/?service=managed" className="stc-topo-pill-dark stc-cta-btn">
                Request Managed Cleanup <ArrowRight size={14} />
              </Link>
              <Link href="/pricing/#managed" className="stc-topo-pill-light stc-cta-btn">
                See Managed Details
              </Link>
            </div>
          </div>

          {/* Security & Governance Block */}
          <div className="stc-security-block">
            <div className="stc-center-head stc-center-head--wide">
              <span className="stc-pill-tag">SECURITY &amp; ACCESS</span>
              <h2 className="stc-h2 stc-h2--sm">
                Access controls built for finance teams
              </h2>
            </div>

            <div className="stc-cap-grid">
              <article className="stc-cap-card">
                <div className="stc-sec-ico">
                  <Lock size={16} />
                </div>
                <h3>Encrypted storage</h3>
                <p>
                  Your certificates and company records are encrypted in transit and stored in
                  private cloud storage with a full activity log.
                </p>
              </article>
              <article className="stc-cap-card">
                <div className="stc-sec-ico">
                  <Users size={16} />
                </div>
                <h3>Team roles &amp; permissions</h3>
                <p>
                  Set clear access levels for Finance Admins, Tax Reviewers, Sales/AR Reps, and
                  read-only CPAs or auditors.
                </p>
              </article>
              <article className="stc-cap-card">
                <div className="stc-sec-ico">
                  <ShieldCheck size={16} />
                </div>
                <h3>Current state rules</h3>
                <p>
                  State rules and Good Faith review checklists maintained for US B2B software and
                  SaaS sales tax (updated December 2026).
                </p>
              </article>
            </div>
          </div>
        </div>
      </section>

      {/* Section G: Compact Collapsible FAQ Section */}
      <section className="stc-faq-section" id="faq">
        <div className="stc-container">
          <div className="stc-faq-shell">
            <div className="stc-faq-head">
              <span className="stc-pill-tag">FAQ</span>
              <h2 className="stc-faq-h2">Frequently Asked Questions</h2>
            </div>

            <div className="stc-faq-list">
              {HOME_FAQS.map((item) => (
                <details key={item.q} className="stc-faq-item">
                  <summary className="stc-faq-summary">
                    <h3>{item.q}</h3>
                    <ChevronDown size={14} className="stc-faq-chevron" aria-hidden="true" />
                  </summary>
                  <p className="stc-faq-answer">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Dark Forest Topographic CTA Banner */}
      <section className="stc-darkcta-section">
        <div className="stc-container">
          <div className="stc-darkcta-card">
            <div className="stc-darkcta-contours" aria-hidden="true" />
            <div className="stc-darkcta-inner">
              <h2>
                Ready to get your resale
                <br />
                certificates in order?
              </h2>
              <p>
                Track exemption certificates across all 50 states.
                <br />
                No buyer logins required.
              </p>
              <div className="stc-darkcta-btns">
                <Link href="https://app.saastaxcalc.com/signup/" className="stc-darkcta-primary">
                  Start 14-Day Free Trial <ArrowRight size={15} />
                </Link>
                <Link href="/try/" className="stc-darkcta-secondary">
                  Try Live Sandbox <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Clean Sage-Cream Footer */}
      <footer className="stc-light-footer">
        <div className="stc-container">
          <div className="stc-lfooter-top">
            <div className="stc-lfooter-brand">
              <Link href="/" className="stc-lfooter-logo">
                SaaSTaxCalc
              </Link>
              <p>Exemption certificate tracking for B2B SaaS teams.</p>
            </div>

            <div className="stc-lfooter-cols">
              <div className="stc-lfooter-col">
                <h3>PRODUCT</h3>
                <ul>
                  <li>
                    <Link href="/try/">Features</Link>
                  </li>
                  <li>
                    <Link href="/learn/">State Forms</Link>
                  </li>
                  <li>
                    <Link href="/readiness-check/">Compliance</Link>
                  </li>
                  <li>
                    <Link href="/security/">Security</Link>
                  </li>
                  <li>
                    <Link href="/pricing/">Pricing</Link>
                  </li>
                </ul>
              </div>

              <div className="stc-lfooter-col">
                <h3>SOLUTIONS</h3>
                <ul>
                  <li>
                    <Link href="/try/">B2B SaaS</Link>
                  </li>
                  <li>
                    <Link href="/california-sb-122-5m-direct-pay/">CA SB 122</Link>
                  </li>
                  <li>
                    <Link href="/colorado-negotiated-license-exemption/">CO HB 26-1223</Link>
                  </li>
                  <li>
                    <Link href="/avalara-certcapture-alternative/">Avalara Alternative</Link>
                  </li>
                </ul>
              </div>

              <div className="stc-lfooter-col">
                <h3>RESOURCES</h3>
                <ul>
                  <li>
                    <Link href="/learn/">Exemption Guides</Link>
                  </li>
                  <li>
                    <Link href="/california-saas-sales-tax-calculator/">CA Calculator</Link>
                  </li>
                  <li>
                    <Link href="/blog/">Blog</Link>
                  </li>
                  <li>
                    <Link href="/blog/florida-dr-13-annual-resale-certificate-2027/">
                      Florida 2027 DR-13 Guide
                    </Link>
                  </li>
                  <li>
                    <Link href="/best-saas-sales-tax-software/">Software Comparison</Link>
                  </li>
                  <li>
                    <Link href="/contact/">Support</Link>
                  </li>
                </ul>
              </div>

              <div className="stc-lfooter-col">
                <h3>COMPANY</h3>
                <ul>
                  <li>
                    <Link href="/about/">About</Link>
                  </li>
                  <li>
                    <Link href="/contact/">Contact</Link>
                  </li>
                  <li>
                    <Link href="/refund-policy/">Refund Policy</Link>
                  </li>
                  <li>
                    <Link href="/privacy-policy/">Privacy Policy</Link>
                  </li>
                  <li>
                    <Link href="/terms/">Terms of Service</Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="stc-lfooter-bottom">
            <p>© {new Date().getFullYear()} SaaSTaxCalc. All rights reserved.</p>
            <div className="stc-lfooter-legal">
              <Link href="/privacy-policy/">Privacy Policy</Link>
              <Link href="/terms/">Terms of Service</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
