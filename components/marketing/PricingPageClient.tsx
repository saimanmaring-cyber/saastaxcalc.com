"use client";

import React, { useState, useSyncExternalStore } from "react";
import { PRICING_FAQS } from "@/lib/ecm/ecmPricingFaqs";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  Headphones,
  Infinity as InfinityIcon,
  Layers,
  Shield,
  Zap,
} from "lucide-react";
import "@/components/marketing/PricingPage.css";

type BillingInterval = "monthly" | "annual";

interface PlanItem {
  id: "starter" | "growth" | "firm";
  name: string;
  desc: string;
  monthlyPrice: number;
  annualPrice: number;
  annualMonthlyEq: number;
  popular?: boolean;
  features: string[];
}

const PLANS: PlanItem[] = [
  {
    id: "starter",
    name: "Starter",
    desc: "For growing B2B SaaS & wholesale teams.",
    monthlyPrice: 29,
    annualPrice: 279,
    annualMonthlyEq: 23,
    features: [
      "Up to 100 active exemption certificates",
      "50-state form library & official PDF e-sign",
      "Automatic 60/30/7-day renewal reminders",
      "2 team seats · Reports, AI chat & Audit ZIP",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    desc: "For scaling finance, SaaS & compliance teams.",
    monthlyPrice: 79,
    annualPrice: 749,
    annualMonthlyEq: 62,
    popular: true,
    features: [
      "Up to 500 active exemption certificates",
      "Custom buyer portal colors & email branding",
      "5 team seats with Owner / Reviewer / Staff roles",
      "Bulk CSV & PDF customer/certificate import",
    ],
  },
  {
    id: "firm",
    name: "CPA / Firm",
    desc: "For CPA firms & multi-entity organizations.",
    monthlyPrice: 149,
    annualPrice: 1429,
    annualMonthlyEq: 119,
    features: [
      "Unlimited active exemption certificates",
      "Unlimited team seats & multi-entity workspaces",
      "White-label buyer portal & custom email domain",
      "Priority state-filtered Audit ZIP & Sheets exports",
    ],
  },
];

interface CompareRow {
  label: string;
  starter: string | boolean;
  growth: string | boolean;
  firm: string | boolean;
}

const COMPARE_ROWS: CompareRow[] = [
  {
    label: "Active exemption certificates",
    starter: "Up to 100",
    growth: "Up to 500",
    firm: "Unlimited",
  },
  {
    label: "50-state form library & PDF e-sign",
    starter: true,
    growth: true,
    firm: true,
  },
  {
    label: "Automatic renewal reminders (60/30/7-day)",
    starter: true,
    growth: true,
    firm: true,
  },
  {
    label: "Team seats",
    starter: "2",
    growth: "5",
    firm: "Unlimited",
  },
  {
    label: "Custom buyer portal (branding, colors)",
    starter: false,
    growth: true,
    firm: true,
  },
  {
    label: "Bulk CSV & PDF customer/certificate import",
    starter: false,
    growth: true,
    firm: true,
  },
  {
    label: "AI compliance assistant chat",
    starter: true,
    growth: true,
    firm: true,
  },
  {
    label: "Reports & Analytics (state exposure & digests)",
    starter: true,
    growth: true,
    firm: true,
  },
  {
    label: "Multi-entity workspaces",
    starter: false,
    growth: false,
    firm: true,
  },
  {
    label: "White-label buyer portal & custom domain",
    starter: false,
    growth: false,
    firm: true,
  },
  {
    label: "Priority state-filtered Audit ZIP & Sheets exports",
    starter: true,
    growth: true,
    firm: true,
  },
];

function renderCompareCell(val: string | boolean) {
  if (val === true) {
    return (
      <CheckCircle2
        size={18}
        strokeWidth={2}
        className="stc-pr-check-icon"
        style={{ margin: "0 auto", display: "block" }}
        aria-label="Included"
      />
    );
  }
  if (val === false) {
    return (
      <span className="stc-pr-dash" aria-label="Not included">
        —
      </span>
    );
  }
  return <span className="stc-pr-cell-val">{val}</span>;
}

const emptySubscribe = () => () => {};

export function PricingPageClient() {
  const [billing, setBilling] = useState<BillingInterval>("monthly");
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(null);
  const [mobileCompareOpen, setMobileCompareOpen] = useState(false);
  const isLocalHost = useSyncExternalStore(
    emptySubscribe,
    () => window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1",
    () => false
  );

  const signupHref = (planId?: "starter" | "growth" | "firm") => {
    const base = isLocalHost
      ? "/exemptions/signup/"
      : "https://app.saastaxcalc.com/signup/";
    if (!planId) return `${base}?interval=${billing}`;
    return `${base}?plan=${planId}&interval=${billing}`;
  };

  return (
    <div className="stc-pr-root">

      <main className="stc-pr-container">
        <section className="stc-pr-hero">
          <span className="stc-pr-pill">Pricing</span>
          <h1 className="stc-pr-h1">Simple, Self-Serve Pricing</h1>
          <p className="stc-pr-subtitle">
            Collect, manage, and archive exemption certificates across all 50 states.{" "}
            <span className="stc-pr-subtitle-extra">
              Built for B2B SaaS teams, finance, and CPA firms.
            </span>
          </p>

          <div className="stc-pr-trust-row">
            <span className="stc-pr-trust-item">
              <CheckCircle2 size={18} strokeWidth={2} color="#294c3a" />
              <span>14-day free trial</span>
            </span>
            <span className="stc-pr-trust-divider" aria-hidden="true" />
            <span className="stc-pr-trust-item">
              <CheckCircle2 size={18} strokeWidth={2} color="#294c3a" />
              <span>$0 charged today</span>
            </span>
            <span className="stc-pr-trust-divider" aria-hidden="true" />
            <span className="stc-pr-trust-item">
              <CheckCircle2 size={18} strokeWidth={2} color="#294c3a" />
              <span>Cancel anytime</span>
            </span>
          </div>

          <div className="stc-pr-toggle-wrap">
            <div className="stc-pr-toggle" role="group" aria-label="Billing interval">
              <button
                type="button"
                className={`stc-pr-toggle-btn ${
                  billing === "monthly" ? "stc-pr-toggle-btn--active" : ""
                }`}
                onClick={() => setBilling("monthly")}
              >
                Monthly
              </button>
              <button
                type="button"
                className={`stc-pr-toggle-btn ${
                  billing === "annual" ? "stc-pr-toggle-btn--active" : ""
                }`}
                onClick={() => setBilling("annual")}
              >
                <span>Annual</span>
                <span className="stc-pr-save-pill">Save ~20%</span>
              </button>
            </div>
          </div>
        </section>

        <section className="stc-pr-cards" aria-label="Pricing plans">
          {PLANS.map((plan) => {
            const displayPrice =
              billing === "monthly" ? plan.monthlyPrice : plan.annualMonthlyEq;
            const subNote =
              billing === "monthly"
                ? `Or $${plan.annualPrice.toLocaleString()}/year when billed annually`
                : `Billed $${plan.annualPrice.toLocaleString()}/year (or $${plan.monthlyPrice}/mo monthly)`;

            return (
              <article
                key={plan.id}
                className={`stc-pr-card ${plan.popular ? "stc-pr-card--popular" : ""}`}
              >
                {plan.popular && (
                  <span className="stc-pr-popular-badge stc-pr-popular-badge--mobile">
                    Most Popular
                  </span>
                )}

                <div className="stc-pr-card-body">
                  <div className="stc-pr-card-top">
                    <div className="stc-pr-card-head">
                      <h2 className="stc-pr-plan-name">{plan.name}</h2>
                      {plan.popular && (
                        <span className="stc-pr-popular-badge stc-pr-popular-badge--desktop">
                          Most Popular
                        </span>
                      )}
                    </div>
                    <p className="stc-pr-plan-desc">{plan.desc}</p>
                    <div className="stc-pr-price-row">
                      <span className="stc-pr-price">${displayPrice}</span>
                      <span className="stc-pr-per">/ month</span>
                    </div>
                    <p className="stc-pr-annual-note">{subNote}</p>
                  </div>

                  <ul className="stc-pr-features">
                    {plan.features.map((feat) => (
                      <li key={feat} className="stc-pr-feature-item">
                        <CheckCircle2
                          size={17}
                          strokeWidth={2}
                          className="stc-pr-check-icon"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href={signupHref(plan.id)}
                  className={`stc-pr-card-cta ${
                    plan.popular ? "stc-pr-card-cta--solid" : "stc-pr-card-cta--outline"
                  }`}
                >
                  <span>Start 14-Day Free Trial</span>
                  <ArrowRight size={16} strokeWidth={2.2} />
                </a>
              </article>
            );
          })}
        </section>

        <section className="stc-pr-mobile-strip" aria-label="Platform highlights">
          <div className="stc-pr-mobile-strip-item">
            <Zap size={18} strokeWidth={2.2} />
            <span>Self-serve setup</span>
          </div>
          <div className="stc-pr-mobile-strip-item">
            <Shield size={18} strokeWidth={2.2} />
            <span>Audit ready</span>
          </div>
          <div className="stc-pr-mobile-strip-item">
            <InfinityIcon size={18} strokeWidth={2.2} />
            <span>No lock-in</span>
          </div>
          <div className="stc-pr-mobile-strip-item">
            <Headphones size={18} strokeWidth={2.2} />
            <span>Cancel anytime</span>
          </div>
        </section>

        <section className="stc-pr-compare" id="compare-plans">
          <div className="stc-pr-compare-header">
            <h2 className="stc-pr-section-h2">Compare Plans</h2>
            <p className="stc-pr-compare-sub">
              See what&apos;s included in each plan.
            </p>
          </div>

          <button
            type="button"
            className="stc-pr-compare-mobile-btn"
            aria-expanded={mobileCompareOpen}
            onClick={() => setMobileCompareOpen((v) => !v)}
          >
            <span>{mobileCompareOpen ? "Hide Full Comparison" : "View Full Comparison"}</span>
            {mobileCompareOpen ? <ArrowUp size={15} /> : <ArrowDown size={15} />}
          </button>

          <div
            className={`stc-pr-table-wrap ${
              mobileCompareOpen ? "" : "stc-pr-table-wrap--mobile-hidden"
            }`}
          >
            <div className="stc-pr-table-scroll">
              <table className="stc-pr-table">
                <thead>
                  <tr>
                    <th scope="col">Features</th>
                    <th scope="col">
                      <span className="stc-pr-th-plan">Starter</span>
                      <span className="stc-pr-th-price">
                        {billing === "monthly" ? "$29/mo" : "$279/yr"}
                      </span>
                    </th>
                    <th scope="col" className="stc-pr-col-growth">
                      <span className="stc-pr-th-plan">Growth</span>
                      <span className="stc-pr-th-price">
                        {billing === "monthly" ? "$79/mo" : "$749/yr"}
                      </span>
                    </th>
                    <th scope="col">
                      <span className="stc-pr-th-plan">CPA / Firm</span>
                      <span className="stc-pr-th-price">
                        {billing === "monthly" ? "$149/mo" : "$1,429/yr"}
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE_ROWS.map((row) => (
                    <tr key={row.label}>
                      <td>{row.label}</td>
                      <td>{renderCompareCell(row.starter)}</td>
                      <td className="stc-pr-col-growth">{renderCompareCell(row.growth)}</td>
                      <td>{renderCompareCell(row.firm)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section className="stc-pr-why">
          <h2 className="stc-pr-section-h2">Why choose SaaSTaxCalc?</h2>
          <div className="stc-pr-why-grid">
            <div className="stc-pr-why-item">
              <CheckCircle2 size={22} strokeWidth={1.9} className="stc-pr-why-icon" />
              <div>
                <h3 className="stc-pr-why-title">Self-serve &amp; fast</h3>
                <p className="stc-pr-why-desc">
                  Get started in minutes with no sales calls.
                </p>
              </div>
            </div>
            <div className="stc-pr-why-item">
              <Layers size={22} strokeWidth={1.9} className="stc-pr-why-icon" />
              <div>
                <h3 className="stc-pr-why-title">50-state coverage</h3>
                <p className="stc-pr-why-desc">
                  Official state forms and PDF e-sign.
                </p>
              </div>
            </div>
            <div className="stc-pr-why-item">
              <Shield size={22} strokeWidth={1.9} className="stc-pr-why-icon" />
              <div>
                <h3 className="stc-pr-why-title">Audit ready</h3>
                <p className="stc-pr-why-desc">
                  Export ZIP, CSV &amp; state reports anytime.
                </p>
              </div>
            </div>
            <div className="stc-pr-why-item">
              <InfinityIcon size={22} strokeWidth={1.9} className="stc-pr-why-icon" />
              <div>
                <h3 className="stc-pr-why-title">Built for growth</h3>
                <p className="stc-pr-why-desc">
                  From small teams to multi-entity organizations.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="faq" className="stc-pr-faq" aria-label="Frequently asked questions">
          <div className="stc-pr-faq-intro">
            <h2>Frequently asked questions</h2>
            <p>Quick answers to common pricing and trial questions.</p>
          </div>
          <div className="stc-pr-faq-list">
            {PRICING_FAQS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div key={item.q} className="stc-pr-faq-item">
                  <button
                    type="button"
                    className="stc-pr-faq-q"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx((prev) => (prev === idx ? null : idx))}
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={18}
                      strokeWidth={2}
                      className={`stc-pr-faq-chev ${isOpen ? "stc-pr-faq-chev--open" : ""}`}
                    />
                  </button>
                  {isOpen && <div className="stc-pr-faq-a">{item.a}</div>}
                </div>
              );
            })}
          </div>
        </section>

        <section className="stc-pr-bottom-cta">
          <div className="stc-pr-bottom-left">
            <h2 className="stc-pr-bottom-title">
              Start managing exemption certificates today.
            </h2>
            <span className="stc-pr-bottom-divider" aria-hidden="true" />
            <p className="stc-pr-bottom-sub">
              14-day free trial. $0 charged today.
              <br />
              Cancel anytime.
            </p>
          </div>
          <a href={signupHref()} className="stc-pr-bottom-btn">
            <span>Start Free Trial</span>
            <ArrowRight size={17} strokeWidth={2.3} />
          </a>
        </section>
      </main>

    </div>
  );
}
