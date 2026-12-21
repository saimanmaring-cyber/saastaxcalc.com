"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Layers,
  Mail,
  Menu,
  PlayCircle,
  Plus,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from "lucide-react";
import { EcmUsStatesMap } from "@/components/ecm/EcmUsStatesMap";

type OverviewRange = "12m" | "90d" | "ytd";

const OVERVIEW_RANGE_DATA: Record<
  OverviewRange,
  {
    label: string;
    totalCustomers: number;
    totalCertificates: number;
    missing: number;
    invalid: number;
    expiringSoon: number;
    valid: number;
    validPct: number;
    expired: number;
    expiredPct: number;
    pending: number;
    pendingPct: number;
    missingInvalid: number;
    missingInvalidPct: number;
  }
> = {
  "12m": {
    label: "Last 12 Months",
    totalCustomers: 155,
    totalCertificates: 49,
    missing: 106,
    invalid: 10,
    expiringSoon: 7,
    valid: 33,
    validPct: 21,
    expired: 6,
    expiredPct: 4,
    pending: 6,
    pendingPct: 4,
    missingInvalid: 110,
    missingInvalidPct: 71,
  },
  "90d": {
    label: "Last 90 Days",
    totalCustomers: 64,
    totalCertificates: 29,
    missing: 35,
    invalid: 4,
    expiringSoon: 5,
    valid: 21,
    validPct: 33,
    expired: 3,
    expiredPct: 5,
    pending: 5,
    pendingPct: 8,
    missingInvalid: 35,
    missingInvalidPct: 54,
  },
  ytd: {
    label: "Year to Date",
    totalCustomers: 132,
    totalCertificates: 44,
    missing: 88,
    invalid: 8,
    expiringSoon: 6,
    valid: 31,
    validPct: 23,
    expired: 5,
    expiredPct: 4,
    pending: 8,
    pendingPct: 6,
    missingInvalid: 88,
    missingInvalidPct: 67,
  },
};

const HIGH_EXPOSURE_STATES = new Set([
  "WA",
  "OR",
  "CA",
  "NV",
  "UT",
  "AZ",
  "TX",
  "IL",
  "OH",
  "PA",
  "NY",
  "MA",
  "NJ",
  "VA",
  "NC",
  "GA",
  "FL",
]);

const MEDIUM_EXPOSURE_STATES = new Set(["MN", "WI", "TN", "MI"]);

const ALL_ACTIVE_NEXUS_STATES = new Set([
  ...HIGH_EXPOSURE_STATES,
  ...MEDIUM_EXPOSURE_STATES,
]);

const FAQ_ITEMS = [
  {
    q: "Can't I just mark my customer as 'Tax-Exempt' in Stripe?",
    lead: "No — a billing toggle does not replace supporting exemption documentation.",
    a: "Marking a customer as tax-exempt in Stripe does not replace the need to retain supporting exemption documentation. Depending on the state and exemption claimed, you may need a properly completed certificate or other supporting records. Without sufficient documentation, your business may face additional tax, interest, or penalties following an audit.",
  },
  {
    q: "Why use SaaSTaxCalc instead of Avalara CertCapture?",
    lead: "Because you want to collect tax forms, not buy a $10,000 enterprise software contract.",
    a: "Legacy providers force you into 45-minute sales calls, mandatory onboarding fees, and annual commitments just to store PDF attachments. We built SaaSTaxCalc ECM for lean B2B software companies: transparent monthly pricing, zero setup calls, and a self-serve platform you can start using in 2 minutes.",
  },
  {
    q: "Our enterprise buyers hate creating logins just to upload a document. How do you fix that?",
    lead: "Zero passwords. One click. Done in 45 seconds.",
    a: "Whenever a customer asks for tax exemption, send them your custom, branded Magic Link. Your customer opens the link on their phone or desktop, uploads their signed PDF (or signs right on the screen), and submits. No account creation. No friction. No chasing procurement reps across 14 email threads.",
  },
  {
    q: "What happens if a customer sends a W-9 instead of a tax exemption form?",
    lead: "A W-9 is not a sales tax exemption certificate.",
    a: "A Form W-9 provides taxpayer identification information; it does not replace a sales tax exemption certificate. When available, our document scan can flag a potential wrong document for review. Review the uploaded certificate and the applicable state requirements before accepting it.",
  },
  {
    q: "Do exemption certificates expire? (And what happens if they do?)",
    lead: "It depends on the state and exemption type—and tracking the difference matters.",
    a: "Renewal rules vary by state, certificate type, and buyer facts. SaaSTaxCalc can track dates entered or extracted from records and send reminders. Your team should confirm whether a certificate remains valid and whether a renewal is required under current agency guidance.",
  },
  {
    q: "What happens when an auditor requests our exemption records?",
    lead: "You export an organized, state-filtered certificate package in seconds.",
    a: "Export Audit ZIP to gather available, state-filtered certificate records, customer details, and workflow activity for review. Check that the export contains the documents and evidence you need; it does not establish that the records are complete or legally sufficient.",
  },
  {
    q: "How do you handle the 2027 California (SB 122) and Colorado (HB 26-1223) rules?",
    lead: "Use our tools to help organize documentation and investigate state requirements.",
    a: "Rules for software and exemption documentation vary by state and transaction and can change. Review current guidance from the relevant state tax authority and consult your tax adviser to determine how the rules apply to your business.",
  },
  {
    q: "What if we sell through resellers, MSPs, or marketplaces?",
    lead: "Collect resale documentation from your channel partners in one place.",
    a: "Your channel partners and MSPs can submit a Multistate Tax Commission (MTC) Uniform Resale Certificate through your buyer link. Acceptance and requirements vary by state, transaction, and exemption type, so review each certificate and the applicable rules; a certificate does not automatically make every sale compliant.",
  },
];

const PLANS = [
  {
    id: "starter",
    name: "Starter",
    monthly: 29,
    annual: 23,
    annualTotal: 279,
    desc: "For growing B2B SaaS & wholesale teams.",
    features: [
      "Up to 100 active exemption certificates",
      "50-state form library & guided e-sign",
      "Automatic 60/30/7-day renewal reminders",
      "2 team seats · Reports, AI chat & Audit ZIP",
    ],
    popular: false,
  },
  {
    id: "growth",
    name: "Growth",
    monthly: 79,
    annual: 62,
    annualTotal: 749,
    desc: "For scaling finance, SaaS & compliance teams.",
    features: [
      "Up to 500 active exemption certificates",
      "Custom buyer portal colors & email branding",
      "5 team seats with Owner / Reviewer / Staff roles",
      "Bulk CSV & PDF customer/certificate import",
    ],
    popular: true,
  },
  {
    id: "firm",
    name: "CPA / Firm",
    monthly: 149,
    annual: 119,
    annualTotal: 1429,
    desc: "For CPA firms & multi-entity organizations.",
    features: [
      "Unlimited active exemption certificates",
      "Unlimited team seats & multi-entity workspaces",
      "White-label buyer portal & custom email domain",
      "Priority state-filtered Audit ZIP & Sheets exports",
    ],
    popular: false,
  },
] as const;

const emptySubscribe = () => () => {};

export function ExemptionsLandingView() {
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [overviewRange, setOverviewRange] = useState<OverviewRange>("12m");
  const [selectedState, setSelectedState] = useState<string | null>(null);

  const isLocalHost = useSyncExternalStore(
    emptySubscribe,
    () => window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1",
    () => false
  );

  const appBaseUrl = isLocalHost ? "/exemptions" : "https://app.saastaxcalc.com";
  const overview = OVERVIEW_RANGE_DATA[overviewRange];

  const getStateColor = useMemo(
    () => (code: string, isSelected: boolean) => {
      if (isSelected) return "#0b2247";
      if (HIGH_EXPOSURE_STATES.has(code)) return "#f87171";
      if (MEDIUM_EXPOSURE_STATES.has(code)) return "#fbbf24";
      return "#93c5fd";
    },
    []
  );

  const getStateTooltip = useMemo(
    () => (code: string) => {
      if (HIGH_EXPOSURE_STATES.has(code)) return `${code} — High Exposure`;
      if (MEDIUM_EXPOSURE_STATES.has(code)) return `${code} — Medium Exposure`;
      return `${code} — Low Exposure`;
    },
    []
  );

  return (
    <div className="ecmlp-page">
      {/* Full-Width Compact Top Navigation */}
      <header className="ecmlp-nav">
        <div className="ecmlp-nav-inner">
          <div className="ecmlp-brand">
            <Link href="/" className="ecmlp-brand-name">
              SaaSTaxCalc.com
            </Link>
            <span className="ecmlp-brand-sep" aria-hidden="true">|</span>
            <span className="ecmlp-brand-tag">
              50-State Exemption Certificate Manager &amp; 2027 SaaS Tax Calculators
            </span>
          </div>

          <nav className="ecmlp-links" aria-label="Main navigation">
            <Link href="/">Calculators</Link>
            <a href="#how-it-works">How It Works</a>
            <Link href="/pricing/">Pricing</Link>
            <a href="#faq">FAQ</a>
            <Link href="/learn/">Learn</Link>
            <Link href="/blog/">Blog</Link>
          </nav>

          <div className="ecmlp-nav-actions">
            <a href={`${appBaseUrl}/login/`} className="ecmlp-btn-2d-outline ecmlp-nav-btn">
              Login
            </a>
            <a href={`${appBaseUrl}/signup/`} className="ecmlp-btn-2d-primary ecmlp-nav-btn">
              <span className="ecmlp-desktop-only">Start Free Trial</span>
              <span className="ecmlp-mobile-only">Start Trial</span>
            </a>
            <button
              type="button"
              className="ecmlp-hamburger"
              aria-label="Toggle menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <nav className="ecmlp-mobile-drawer" aria-label="Mobile navigation">
            <Link href="/" onClick={() => setMobileMenuOpen(false)}>Calculators</Link>
            <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>How It Works</a>
            <Link href="/pricing/" onClick={() => setMobileMenuOpen(false)}>Pricing</Link>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)}>FAQ</a>
            <Link href="/learn/" onClick={() => setMobileMenuOpen(false)}>Learn</Link>
            <Link href="/blog/" onClick={() => setMobileMenuOpen(false)}>Blog</Link>
          </nav>
        )}
      </header>

      <main>
        {/* SECTION 1: 2-Column Split Hero with Compliance Overview Preview */}
        <section className="ecmlp-hero">
          <div className="ecmlp-container ecmlp-hero-grid">
            <div className="ecmlp-hero-left">
              <div className="ecmlp-eyebrow-line">
                <span className="ecmlp-eyebrow-dash" aria-hidden="true" />
                <span>SALES TAX COMPLIANCE FOR B2B SAAS</span>
              </div>

              <h1 className="ecmlp-h1">
                The Exemption Certificate Manager for B2B SaaS
              </h1>

              <p className="ecmlp-lead">
                Manage certificate records and nexus information across state workflows. Your team reviews tax treatment and current state requirements.
              </p>

              <div className="ecmlp-hero-ctas">
                <a href={`${appBaseUrl}/signup/`} className="ecmlp-btn-2d-primary ecmlp-btn-lg">
                  Start Free Trial <ArrowRight size={15} />
                </a>
                <a href="#how-it-works" className="ecmlp-btn-2d-outline ecmlp-btn-lg">
                  <PlayCircle size={15} /> See How It Works
                </a>
              </div>

              <div className="ecmlp-trust-row">
                <span><Check size={14} color="#1d4ed8" strokeWidth={3} /> $0 today</span>
                <span><Check size={14} color="#1d4ed8" strokeWidth={3} /> Cancel anytime</span>
                <span>
                  <Check size={14} color="#1d4ed8" strokeWidth={3} />{" "}
                  <Link href="/refund-policy/">7-Day Refund Policy</Link>
                </span>
              </div>
            </div>

            {/* Right: Compliance Overview Interactive Preview Card */}
            <div className="ecmlp-overview-card" aria-label="Compliance Overview Dashboard Preview">
              <div className="ecmlp-ov-header">
                <span className="ecmlp-ov-title">Compliance Overview</span>
                <label className="ecmlp-ov-range-wrap">
                  <Calendar size={13} aria-hidden="true" />
                  <select
                    value={overviewRange}
                    onChange={(e) => setOverviewRange(e.target.value as OverviewRange)}
                    aria-label="Select compliance overview time range"
                  >
                    <option value="12m">Last 12 Months</option>
                    <option value="90d">Last 90 Days</option>
                    <option value="ytd">Year to Date</option>
                  </select>
                  <ChevronDown size={13} className="ecmlp-ov-chevron" aria-hidden="true" />
                </label>
              </div>

              <div className="ecmlp-ov-body">
                {/* 5 KPI Mini Cards */}
                <div className="ecmlp-ov-kpis">
                  <div className="ecmlp-ov-kpi">
                    <span className="ecmlp-ov-kpi-ico blue">
                      <Users size={15} />
                    </span>
                    <div>
                      <div className="ecmlp-ov-kpi-lbl">Total Customers</div>
                      <div className="ecmlp-ov-kpi-val">{overview.totalCustomers}</div>
                    </div>
                  </div>

                  <div className="ecmlp-ov-kpi">
                    <span className="ecmlp-ov-kpi-ico blue">
                      <FileText size={15} />
                    </span>
                    <div>
                      <div className="ecmlp-ov-kpi-lbl">Total Certificates</div>
                      <div className="ecmlp-ov-kpi-val">{overview.totalCertificates}</div>
                    </div>
                  </div>

                  <div className="ecmlp-ov-kpi">
                    <span className="ecmlp-ov-kpi-ico red">
                      <AlertTriangle size={15} />
                    </span>
                    <div>
                      <div className="ecmlp-ov-kpi-lbl">Missing</div>
                      <div className="ecmlp-ov-kpi-val">{overview.missing}</div>
                    </div>
                  </div>

                  <div className="ecmlp-ov-kpi">
                    <span className="ecmlp-ov-kpi-ico red">
                      <XCircle size={15} />
                    </span>
                    <div>
                      <div className="ecmlp-ov-kpi-lbl">Invalid</div>
                      <div className="ecmlp-ov-kpi-val">{overview.invalid}</div>
                    </div>
                  </div>

                  <div className="ecmlp-ov-kpi">
                    <span className="ecmlp-ov-kpi-ico amber">
                      <Clock size={15} />
                    </span>
                    <div>
                      <div className="ecmlp-ov-kpi-lbl">Expiring Soon</div>
                      <div className="ecmlp-ov-kpi-val">{overview.expiringSoon}</div>
                    </div>
                  </div>
                </div>

                {/* Bottom 2-Column Section: Certificate Health + State Nexus Map */}
                <div className="ecmlp-ov-panels">
                  <div className="ecmlp-ov-subcard">
                    <div className="ecmlp-ov-subhead">
                      <span className="ecmlp-ov-subhead-title">Certificate Health</span>
                      <span className="ecmlp-ov-total">
                        Total: <strong>{overview.totalCustomers}</strong>
                      </span>
                    </div>

                    <div className="ecmlp-health-bar" role="img" aria-label={`Certificate health: ${overview.validPct}% valid, ${overview.missingInvalidPct}% missing or invalid`}>
                      <div
                        className="ecmlp-hb-seg green"
                        style={{ width: `${overview.validPct}%` }}
                      >
                        {overview.validPct}%
                      </div>
                      <div
                        className="ecmlp-hb-seg red"
                        style={{ width: `${overview.expiredPct}%` }}
                      />
                      <div
                        className="ecmlp-hb-seg blue"
                        style={{ width: `${overview.pendingPct}%` }}
                      />
                      <div
                        className="ecmlp-hb-seg coral"
                        style={{ width: `${overview.missingInvalidPct}%` }}
                      >
                        {overview.missingInvalidPct}%
                      </div>
                    </div>

                    <div className="ecmlp-health-list">
                      <div className="ecmlp-health-row">
                        <span className="ecmlp-health-label">
                          <i className="ecmlp-dot green" /> Valid
                        </span>
                        <span className="ecmlp-health-val">
                          <strong>{overview.valid}</strong> ({overview.validPct}%)
                        </span>
                      </div>
                      <div className="ecmlp-health-row">
                        <span className="ecmlp-health-label">
                          <i className="ecmlp-dot red" /> Expired
                        </span>
                        <span className="ecmlp-health-val">
                          <strong>{overview.expired}</strong> ({overview.expiredPct}%)
                        </span>
                      </div>
                      <div className="ecmlp-health-row">
                        <span className="ecmlp-health-label">
                          <i className="ecmlp-dot blue" /> Pending
                        </span>
                        <span className="ecmlp-health-val">
                          <strong>{overview.pending}</strong> ({overview.pendingPct}%)
                        </span>
                      </div>
                      <div className="ecmlp-health-row">
                        <span className="ecmlp-health-label">
                          <i className="ecmlp-dot coral" /> Missing / Invalid
                        </span>
                        <span className="ecmlp-health-val">
                          <strong>{overview.missingInvalid}</strong> ({overview.missingInvalidPct}%)
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="ecmlp-ov-subcard">
                    <div className="ecmlp-ov-subhead">
                      <div>
                        <span className="ecmlp-ov-subhead-title">State Nexus</span>
                        <span className="ecmlp-ov-sub-muted"> (All U.S. States)</span>
                      </div>
                      <Link href="/try/" className="ecmlp-ov-link">
                        View by jurisdiction <ArrowRight size={12} />
                      </Link>
                    </div>

                    <div className="ecmlp-ov-map-wrap">
                      <EcmUsStatesMap
                        activeStates={ALL_ACTIVE_NEXUS_STATES}
                        selectedState={selectedState}
                        onSelectState={(code) =>
                          setSelectedState((prev) => (prev === code ? null : code))
                        }
                        getStateColor={getStateColor}
                        getTooltip={getStateTooltip}
                      />
                    </div>

                    <div className="ecmlp-map-legend">
                      <span><i className="ecmlp-dot coral" /> High Exposure</span>
                      <span><i className="ecmlp-dot amber" /> Medium Exposure</span>
                      <span><i className="ecmlp-dot sky" /> Low Exposure</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 2: How It Works — Solve the Real Problems (4 Compact Cards) */}
        <section className="ecmlp-section" id="how-it-works">
          <div className="ecmlp-container">
            <div className="ecmlp-sec-head">
              <h2 className="ecmlp-h2">How It Works — Solve the Real Problems</h2>
              <p className="ecmlp-sec-sub">
                A simple workflow that eliminates certificate headaches and reduces sales tax risk.
              </p>
            </div>

            <div className="ecmlp-steps-row">
              {[
                {
                  num: 1,
                  icon: <Mail size={19} color="#0B2247" />,
                  title: "End the Email Chase",
                  desc: "Collect certificates with 1-click, passwordless upload & e-sign links.",
                  problem: "Buyers ignore repeated certificate requests.",
                },
                {
                  num: 2,
                  icon: <ShieldCheck size={19} color="#0B2247" />,
                  title: "Catch Incomplete Certificates",
                  desc: "Check Tax ID formats, required fields, signatures, and certificate completeness.",
                  problem: "Missing fields or wrong forms create audit risk.",
                },
                {
                  num: 3,
                  icon: <Calendar size={19} color="#0B2247" />,
                  title: "Track State Validity Rules",
                  desc: "Distinguish periodic renewals from valid-until-revoked forms with 60/30/7-day reminders.",
                  problem: "Missed state renewals can expose invoices to back taxes.",
                },
                {
                  num: 4,
                  icon: <Layers size={19} color="#0B2247" />,
                  title: "Faster Audit Preparation",
                  desc: "Prepare organized, state-filtered certificate records, Sheets (.xlsx), and activity logs.",
                  problem: "Gathering records from scattered folders takes days or weeks.",
                },
              ].map((step, idx) => (
                <React.Fragment key={step.num}>
                  <div className="ecmlp-step-card">
                    <span className="ecmlp-step-num">{step.num}</span>
                    <div className="ecmlp-step-icon">{step.icon}</div>
                    <div className="ecmlp-step-content">
                      <h3 className="ecmlp-step-title">{step.title}</h3>
                      <p className="ecmlp-step-desc">{step.desc}</p>
                      <div className="ecmlp-problem-box">
                        <strong>Problem:</strong> {step.problem}
                      </div>
                    </div>
                  </div>
                  {idx < 3 && (
                    <div className="ecmlp-step-arrow" aria-hidden="true">
                      →
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
        </section>

        {/* SECTION 3: Compact Self-Serve Pricing with 2D Brand Navy Buttons */}
        <section className="ecmlp-section ecmlp-section-tinted" id="pricing">
          <div className="ecmlp-container">
            <div className="ecmlp-sec-head">
              <h2 className="ecmlp-h2">Simple, Self-Serve Pricing</h2>
              <p className="ecmlp-sec-sub">
                Every plan includes a 14-day free trial ($0 today) — no sales calls or tax-engine lock-in.
              </p>
              <div className="ecmlp-billing-toggle" role="group" aria-label="Billing period">
                <button
                  type="button"
                  className={billing === "monthly" ? "active" : ""}
                  onClick={() => setBilling("monthly")}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  className={billing === "annual" ? "active" : ""}
                  onClick={() => setBilling("annual")}
                >
                  Annual <span className="ecmlp-save-pill">Save ~20%</span>
                </button>
              </div>
            </div>

            <div className="ecmlp-pricing-grid">
              {PLANS.map((plan) => (
                <div
                  key={plan.id}
                  className={`ecmlp-price-card ${plan.popular ? "popular" : ""}`}
                >
                  <div className="ecmlp-price-top">
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                      <h3 className="ecmlp-price-name">{plan.name}</h3>
                      {plan.popular && <span className="ecmlp-pop-badge">Most Popular</span>}
                    </div>
                    <p className="ecmlp-price-desc">{plan.desc}</p>
                    <div className="ecmlp-price-amount">
                      <strong>${billing === "monthly" ? plan.monthly : plan.annual}</strong>
                      <span>/ month</span>
                    </div>
                    <div className="ecmlp-price-sub">
                      {billing === "annual"
                        ? `Billed $${plan.annualTotal}/year (approximately 20% off)`
                        : `Or $${plan.annualTotal}/year when billed annually`}
                    </div>
                  </div>

                  <ul className="ecmlp-price-list">
                    {plan.features.map((feat) => (
                      <li key={feat}>
                        <CheckCircle2 size={13} color="#16a34a" style={{ flexShrink: 0, marginTop: "2px" }} />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <a
                    href={`${appBaseUrl}/signup/?plan=${plan.id}&interval=${billing}`}
                    className={
                      plan.popular
                        ? "ecmlp-btn-2d-primary ecmlp-btn-full"
                        : "ecmlp-btn-2d-outline ecmlp-btn-full"
                    }
                  >
                    Start 14-Day Free Trial <ArrowRight size={13} />
                  </a>
                </div>
              ))}
            </div>

            <div className="ecmlp-guarantee">
              <ShieldCheck size={14} color="#0B2247" />
              <span>
                <strong>No credit card required · $0 charged today.</strong> Moves safely to read-only mode after Day 14 if you don&apos;t upgrade, or
                review our{" "}
                <Link href="/refund-policy/">7-Day Refund &amp; Cancellation Policy</Link>.{" "}
                <Link href="/avalara-certcapture-alternative/">
                  Looking for an Avalara CertCapture alternative? →
                </Link>
              </span>
            </div>
          </div>
        </section>

        {/* SECTION 4: Clean Centered FAQ Accordion */}
        <section className="ecmlp-section" id="faq">
          <div className="ecmlp-container ecmlp-faq-wrap">
            <div className="ecmlp-sec-head">
              <span className="ecmlp-faq-pill">FAQ</span>
              <h2 className="ecmlp-h2">Frequently Asked Questions</h2>
              <p className="ecmlp-sec-sub">
                What to know about SaaSTaxCalc ECM, certificate verification, billing, and getting started.
              </p>
            </div>

            <div className="ecmlp-faq-list">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.q} className={`ecmlp-faq-item ${isOpen ? "open" : ""}`}>
                    <button
                      type="button"
                      className="ecmlp-faq-btn"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    >
                      <span>{item.q}</span>
                      <span className="ecmlp-faq-icon" aria-hidden="true">
                        {isOpen ? <X size={15} /> : <Plus size={15} />}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="ecmlp-faq-ans">
                        <p style={{ margin: "0 0 6px", fontWeight: 700, color: "#0b2247" }}>
                          {item.lead}
                        </p>
                        <p style={{ margin: 0 }}>{item.a}</p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Compact Full-Width Footer */}
      <footer className="ecmlp-footer">
        <div className="ecmlp-container ecmlp-footer-inner">
          <span>© 2026–2027 SaaSTaxCalc.com — 50-State B2B Exemption Certificate Manager (ECM) &amp; Free 2027 SaaS Sales Tax Calculators.</span>
          <div className="ecmlp-footer-links">
            <Link href="/">Calculators</Link>
            <Link href="/learn/">Learning Center</Link>
            <Link href="/avalara-certcapture-alternative/">Avalara Alternative</Link>
            <Link href="/about/">About</Link>
            <Link href="/privacy-policy/">Privacy</Link>
            <Link href="/refund-policy/">Refund Policy</Link>
            <Link href="/terms/">Terms</Link>
            <Link href="/disclaimer/">Disclaimer</Link>
            <Link href="/contact/">Contact</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
