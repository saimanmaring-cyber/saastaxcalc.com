"use client";

import React from "react";
import Link from "next/link";
import { FileSearch, Award, Calculator } from "lucide-react";
import SiteShell from "@/components/layout/SiteShell";
import TaxCalculatorWidget from "@/components/tax/TaxCalculatorWidget";
import {
  OFFICIAL_SOURCES,
  formatPct,
  getFlagshipCities,
  slugifyCity,
} from "@/lib/tax/taxData";

function DocumentHandshakeIcon({ size = 24, color = "#042A68" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <path d="M12 18l1.5-1.5a1.2 1.2 0 0 1 1.7 0l.8.8a1.2 1.2 0 0 0 1.7 0l1.3-1.3" />
      <path d="M8 15l1.5 1.5a1.2 1.2 0 0 0 1.7 0l.8-.8" />
    </svg>
  );
}

const FAQS = [
  {
    q: "When does California start taxing SaaS under SB 122?",
    a: "California Senate Bill 122 takes effect January 1, 2027. It changes the treatment of covered prewritten software and remotely accessed SaaS. California's statewide base rate is 7.25%, with local district taxes varying by destination; the city rates shown here are examples, not address-level quotes.",
  },
  {
    q: "What is the economic nexus threshold for SaaS in California and Colorado?",
    a: "California's economic nexus threshold is $500,000 in annual California sales (current or prior calendar year). Colorado's economic nexus threshold is $100,000 in annual Colorado retail sales across all retail categories.",
  },
  {
    q: "How does California SB 122's $5M Direct-Pay shift work?",
    a: "If a SaaS vendor's California digital-product gross receipts to a single buyer exceed $5,000,000 in 2027, tax reporting shifts from the vendor to the buyer via a CDTFA Use Tax Direct Pay Permit.",
  },
  {
    q: "Are B2B SaaS contracts exempt in Colorado under HB 26-1223?",
    a: "Standard click-through Terms of Service for prewritten SaaS are taxable starting January 1, 2027. However, custom software built for a particular user or software governed by an individually negotiated, signed license agreement can qualify for exemption under Colorado HB 26-1223.",
  },
  {
    q: "Why do Colorado home-rule cities require extra attention?",
    a: "Roughly 70 Colorado municipalities (including Denver, Boulder, Colorado Springs, and Aurora) are self-collecting home-rule cities. Vendors with nexus should register via Colorado SUTS and confirm whether any local city applies separate rules.",
  },
];

export default function SaasTaxHome() {
  const caCities = getFlagshipCities("CA");
  const coCities = getFlagshipCities("CO");

  return (
    <SiteShell>
      <h1 className="hero-title desk-only">
        2027 SaaS Sales Tax Calculator (CA SB 122 &amp; CO HB 26-1223)
      </h1>
      <p className="hero-sub desk-only">
        Free 2027 SaaS sales tax &amp; nexus calculator for California SB 122 and Colorado HB 26-1223. Check city rates, $5M direct-pay rules, and B2B exemptions before January 1, 2027.
      </p>

      {/* Above-the-fold E-E-A-T Trust Badge (Compact) */}
      <div
        className="trust-badge-strip"
        style={{
          display: "inline-flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "4px 8px",
          padding: "3px 8px",
          background: "#F0F4FA",
          border: "1px solid #CBDCEE",
          borderRadius: "3px",
          fontSize: "11px",
          color: "#0F2B63",
          marginBottom: "8px",
          fontWeight: 500,
          lineHeight: 1.35,
        }}
      >
        <span aria-hidden="true" style={{ fontSize: "11px" }}>✨</span>
        <span>
          Continuously updated for 2027: vetted against latest California CDTFA district changes &amp; Colorado DOR Form DR 1002.
        </span>
        <span aria-hidden="true" style={{ color: "#94A3B8" }}>
          |
        </span>
        <Link
          href="/about/"
          style={{ color: "#1D4ED8", textDecoration: "underline", fontWeight: 600 }}
        >
          Data methodology &rarr;
        </Link>
      </div>

      <div id="calculator">
        <TaxCalculatorWidget initialState="CA" initialCity="San Francisco" />
      </div>

      {/* Bottom 3-Column Cards */}
      <section className="bottom-grid" aria-label="Quick tools and thresholds">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Quick Links</h2>
          </div>
          <ul className="link-list">
            <li>
              <Link href="/california-saas-sales-tax-calculator/">
                California SaaS Sales Tax Calculator
              </Link>
            </li>
            <li>
              <Link href="/colorado-saas-sales-tax-calculator/">
                Colorado SaaS Sales Tax Calculator
              </Link>
            </li>
            <li>
              <Link href="/california-sb-122-5m-direct-pay/">
                SB 122 – $5M Direct-Pay Checker
              </Link>
            </li>
            <li>
              <Link href="/colorado-negotiated-license-exemption/">
                CO Negotiated License Exemption Test
              </Link>
            </li>
            <li>
              <Link href="/best-saas-sales-tax-software/">
                Best Sales Tax Software (CA &amp; CO)
              </Link>
            </li>
            <li>
              <Link href="/">
                Exemption Certificate Manager
              </Link>
            </li>
          </ul>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Popular City Calculators</h2>
          </div>
          <div className="city-cols">
            <div className="city-col-left">
              <h3 style={{ fontSize: "13px", margin: "0 0 6px", color: "var(--navy-mid)", fontWeight: 700 }}>
                California
              </h3>
              <ul>
                {caCities.map((c) => (
                  <li key={c.city}>
                    <Link href={`/california/${slugifyCity(c.city)}/`}>
                      {c.city}
                    </Link>{" "}
                    <span>({formatPct(c.totalRate)})</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="city-col-right">
              <h3 style={{ fontSize: "13px", margin: "0 0 6px", color: "var(--navy-mid)", fontWeight: 700 }}>
                Colorado
              </h3>
              <ul>
                {coCities.map((c) => (
                  <li key={c.city}>
                    <Link href={`/colorado/${slugifyCity(c.city)}/`}>
                      {c.city}
                    </Link>{" "}
                    <span>({formatPct(c.totalRate)})</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Key Thresholds (2027)</h2>
          </div>
          <div className="thresh-wrap">
            <table className="thresh-table">
              <tbody>
                <tr>
                  <td>CA Economic Nexus</td>
                  <td>$500,000 / year</td>
                </tr>
                <tr>
                  <td>CA Direct-Pay (CDTFA)</td>
                  <td>&gt; $5,000,000 (single buyer)</td>
                </tr>
                <tr>
                  <td>CO Economic Nexus</td>
                  <td>$100,000 / year</td>
                </tr>
                <tr>
                  <td>CO Negotiated License</td>
                  <td>Individually negotiated (exempt)</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Semantic Table: What's Taxable vs. Exempt in 2027 */}
      <section className="panel" aria-label="Taxable vs Exempt Software & SaaS in 2027">
        <div className="panel-header">
          <h2 className="panel-title">
            What&apos;s Taxable vs. Exempt in 2027 (California SB 122 &amp; Colorado HB 26-1223)
          </h2>
        </div>
        <div className="guide-body">
          <p>
            Effective <strong>January 1, 2027</strong>, both states extend sales tax to software and hosted digital services, but establish distinct statutory exemptions. Review this quick-scan matrix before invoicing:
          </p>

          <table className="compare-table" style={{ width: "100%", borderCollapse: "collapse", margin: "12px 0 16px" }}>
            <thead>
              <tr style={{ background: "#F1F5F9" }}>
                <th style={{ width: "22%", padding: "8px", textAlign: "left" }}>Jurisdiction</th>
                <th style={{ width: "39%", padding: "8px", textAlign: "left" }}>Taxable in 2027</th>
                <th style={{ width: "39%", padding: "8px", textAlign: "left" }}>Exempt / Non-Taxable</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>California<br />(SB 122)</strong>
                </td>
                <td>
                  <ul style={{ margin: "0", paddingLeft: "16px", fontSize: "12.5px" }}>
                    <li>Prewritten, off-the-shelf software (downloaded or SaaS)</li>
                    <li>Hosted cloud software access rights &amp; recurring subscriptions</li>
                    <li>Mandatory software maintenance &amp; automated update agreements</li>
                  </ul>
                </td>
                <td>
                  <ul style={{ margin: "0", paddingLeft: "16px", fontSize: "12.5px" }}>
                    <li>100% custom-developed software built for a single client</li>
                    <li>Digital audio, video (movies, music), and digital books</li>
                    <li>Video games and virtual digital assets / cryptocurrency</li>
                    <li>Direct-Pay amounts exceeding $5M to a single buyer (<Link href="/california-sb-122-5m-direct-pay/" style={{ color: "#1D4ED8", textDecoration: "underline" }}>Direct-Pay rules</Link>)</li>
                  </ul>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Colorado<br />(HB 26-1223)</strong>
                </td>
                <td>
                  <ul style={{ margin: "0", paddingLeft: "16px", fontSize: "12.5px" }}>
                    <li>Downloaded canned software &amp; digital code</li>
                    <li>Standard click-through / browse-wrap SaaS terms of service</li>
                    <li>Prewritten software used by retail consumers or small businesses</li>
                  </ul>
                </td>
                <td>
                  <ul style={{ margin: "0", paddingLeft: "16px", fontSize: "12.5px" }}>
                    <li>Custom software written specifically for the purchaser</li>
                    <li>Individually negotiated, mutually signed written license agreements (<Link href="/colorado-negotiated-license-exemption/" style={{ color: "#1D4ED8", textDecoration: "underline" }}>Negotiated test</Link>)</li>
                    <li>Separately stated data processing &amp; professional consulting</li>
                  </ul>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Worked Invoice Examples (Snippets & Long-Tail Optimization) */}
      <section style={{ margin: "24px 0" }} aria-label="Worked Invoice Tax Examples">
        <h2 style={{ fontFamily: "var(--font-source-serif), Georgia, serif", fontSize: "24px", fontWeight: 700, color: "#042A68", margin: "0 0 8px", lineHeight: "1.25" }}>
          Worked Invoice Examples: SaaS Tax Math Under 2027 Laws
        </h2>
        <p style={{ fontSize: "13.5px", color: "#1E293B", margin: "0 0 16px", lineHeight: "1.5" }}>
          Understanding how California SB 122 and Colorado HB 26-1223 apply in practice helps finance teams avoid under-collecting or overpaying sales tax. Here are three representative enterprise scenarios:
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))", gap: "14px" }}>
          {/* Card 1 */}
          <div style={{ background: "#FFFFFF", border: "1.5px solid #042A68", borderRadius: "8px", padding: "12px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div style={{ background: "#042A68", color: "#FFFFFF", borderRadius: "4px", padding: "6px 12px", fontSize: "13px", fontWeight: 700, marginBottom: "12px", fontFamily: "var(--font-source-serif), Georgia, serif" }}>
                Example 1: CA Standard B2B
              </div>
              <h3 style={{ fontFamily: "var(--font-source-serif), Georgia, serif", fontSize: "16px", fontWeight: 700, color: "#042A68", margin: "0 0 8px", lineHeight: "1.3" }}>
                $50,000/yr B2B SaaS in San Francisco
              </h3>
              <p style={{ fontSize: "12.5px", color: "#1E293B", margin: "0 0 12px", lineHeight: "1.45" }}>
                A vendor sells an annual software subscription to a customer in San Francisco. Taxability, sourcing, and rate depend on the sale and purchaser facts; the city name alone does not establish the result.
              </p>
              <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #CBD5E1", borderRadius: "4px", overflow: "hidden", marginBottom: "12px", fontSize: "12.5px" }}>
                <tbody>
                  <tr>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #E2E8F0", fontWeight: 600, color: "#0F172A" }}>Example invoice</td>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #E2E8F0", fontWeight: 700, color: "#0F172A", textAlign: "right" }}>$50,000</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #CBD5E1", fontWeight: 600, color: "#0F172A" }}>Tax treatment and rate</td>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #CBD5E1", fontWeight: 700, color: "#0F172A", textAlign: "right" }}>Verify for the transaction and address</td>
                  </tr>
                  <tr style={{ background: "#CCE3FF" }}>
                    <td style={{ padding: "6px 10px", fontWeight: 700, color: "#042A68" }}>Invoice total</td>
                    <td style={{ padding: "6px 10px", fontWeight: 700, color: "#042A68", textAlign: "right" }}>Calculate after verification</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: "12px", color: "#334155", margin: 0, lineHeight: "1.45" }}>
              Do not use this example as a tax determination. Confirm the applicable rule, sourcing, rate, permit, and filing schedule with CDTFA.
            </p>
          </div>

          {/* Card 2 */}
          <div style={{ background: "#FFFFFF", border: "1.5px solid #042A68", borderRadius: "8px", padding: "12px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div style={{ background: "#042A68", color: "#FFFFFF", borderRadius: "4px", padding: "6px 12px", fontSize: "13px", fontWeight: 700, marginBottom: "12px", fontFamily: "var(--font-source-serif), Georgia, serif" }}>
                Example 2: CA Enterprise Shift
              </div>
              <h3 style={{ fontFamily: "var(--font-source-serif), Georgia, serif", fontSize: "16px", fontWeight: 700, color: "#042A68", margin: "0 0 8px", lineHeight: "1.3" }}>
                $6,000,000/yr Contract &amp; $5M Direct-Pay
              </h3>
              <p style={{ fontSize: "12.5px", color: "#1E293B", margin: "0 0 12px", lineHeight: "1.45" }}>
                An enterprise software vendor executes a $6,000,000 annual digital software contract for a single California corporate buyer.
              </p>
              <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #CBD5E1", borderRadius: "4px", overflow: "hidden", marginBottom: "12px", fontSize: "12.5px" }}>
                <tbody>
                  <tr>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #E2E8F0", fontWeight: 600, color: "#0F172A" }}>Before the threshold is crossed</td>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #E2E8F0", fontWeight: 600, color: "#0F172A", textAlign: "right" }}>Ordinary retailer rules apply</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #CBD5E1", fontWeight: 600, color: "#0F172A" }}>Transaction that crosses $5M</td>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #CBD5E1", fontWeight: 700, color: "#0F172A", textAlign: "right" }}>Potential purchaser liability</td>
                  </tr>
                  <tr style={{ background: "#CCE3FF" }}>
                    <td style={{ padding: "6px 10px", fontWeight: 700, color: "#042A68" }}>Conditions</td>
                    <td style={{ padding: "6px 10px", fontWeight: 700, color: "#042A68", textAlign: "right" }}>Review permit, certificate, and insurer rules</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: "12px", color: "#334155", margin: 0, lineHeight: "1.45" }}>
              SB 122 relief applies to the transaction that crosses the threshold when statutory conditions are met. Do not assume only the amount above $5M is affected or that the shift applies without review.
            </p>
          </div>

          {/* Card 3 */}
          <div style={{ background: "#FFFFFF", border: "1.5px solid #042A68", borderRadius: "8px", padding: "12px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div style={{ background: "#042A68", color: "#FFFFFF", borderRadius: "4px", padding: "6px 12px", fontSize: "13px", fontWeight: 700, marginBottom: "12px", fontFamily: "var(--font-source-serif), Georgia, serif" }}>
                Example 3: CO Click-Through vs. Negotiated
              </div>
              <h3 style={{ fontFamily: "var(--font-source-serif), Georgia, serif", fontSize: "16px", fontWeight: 700, color: "#042A68", margin: "0 0 8px", lineHeight: "1.3" }}>
                $25,000/yr SaaS License in Denver
              </h3>
              <p style={{ fontSize: "12.5px", color: "#1E293B", margin: "0 0 12px", lineHeight: "1.45" }}>
                A business in Denver purchases software. Product facts, agreement requirements, and applicable local rules all matter:
              </p>
              <table style={{ width: "100%", borderCollapse: "collapse", border: "1px solid #CBD5E1", borderRadius: "4px", overflow: "hidden", marginBottom: "12px", fontSize: "12.5px" }}>
                <tbody>
                  <tr>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #E2E8F0", fontWeight: 600, color: "#0F172A" }}>Click-through agreement</td>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #E2E8F0", fontWeight: 700, color: "#0F172A", textAlign: "right" }}>Does not meet the negotiated-license test by itself</td>
                  </tr>
                  <tr>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #CBD5E1", fontWeight: 600, color: "#0F172A" }}>Qualifying negotiated license</td>
                    <td style={{ padding: "6px 10px", borderBottom: "1px solid #CBD5E1", fontWeight: 700, color: "#0F172A", textAlign: "right" }}>State exemption may apply; review local tax separately</td>
                  </tr>
                  <tr style={{ background: "#CCE3FF" }}>
                    <td style={{ padding: "6px 10px", fontWeight: 700, color: "#042A68" }}>Result</td>
                    <td style={{ padding: "6px 10px", fontWeight: 700, color: "#042A68", textAlign: "right" }}>Check agreement and municipality</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: "12px", color: "#334155", margin: 0, lineHeight: "1.45" }}>
              Colorado DOR guidance covers state-administered taxes; the department's software guidance excludes home-rule cities it does not administer.
            </p>
          </div>
        </div>
      </section>

      {/* Sourcing & Seat Allocation Section */}
      <section className="panel" aria-label="SaaS Sourcing and Seat Allocation Rules">
        <div className="panel-header">
          <h2 className="panel-title">
            Sourcing &amp; User Seat Allocation: Billing Address vs. User Locations
          </h2>
        </div>
        <div className="guide-body">
          <p style={{ lineHeight: "1.6" }}>
            A common challenge for SaaS finance leaders is determining whether sales tax is determined by the customer&apos;s corporate headquarters or where employee users log in. Both California and Colorado apply <strong>destination-based sourcing principles</strong>:
          </p>
          <ul style={{ paddingLeft: "20px", fontSize: "13px", lineHeight: "1.6", color: "#334155" }}>
            <li>
              <strong>Single-Location Contracts:</strong> When software is accessed exclusively from one office or delivered to a single purchaser location, tax is sourced to that physical benefit address.
            </li>
            <li>
              <strong>Multi-State / Multi-Seat Enterprise Licenses:</strong> If an enterprise buys 500 user seats distributed across California, Colorado, and other states, tax should be apportioned based on user seat locations. Vendors can request an <em>allocation schedule</em> or <em>Multiple Points of Use (MPU)</em> certificate from the buyer to support multi-jurisdiction apportionment.
            </li>
            <li>
              <strong>Colorado Home-Rule Self-Collecting Cities:</strong> Approximately 70 Colorado home-rule cities (such as Denver, Boulder, Colorado Springs, and Fort Collins) administer their own local sales taxes independently of the state. Vendors must verify whether the customer&apos;s seat locations fall within these specific city boundaries through the Colorado SUTS system.
            </li>
          </ul>
        </div>
      </section>

      {/* Before Jan 1, 2027 Compliance Checklist */}
      <section
        style={{
          border: "1.5px solid #042A68",
          borderRadius: "8px",
          overflow: "hidden",
          background: "#FFFFFF",
          margin: "24px 0",
        }}
        aria-label="2027 SaaS Sales Tax Compliance Checklist"
      >
        <div
          style={{
            background: "#042A68",
            color: "#FFFFFF",
            padding: "8px 14px",
            fontFamily: "var(--font-source-serif), Georgia, serif",
            fontSize: "16px",
            fontWeight: 700,
          }}
        >
          Before January 1, 2027: 4-Step SaaS Tax Compliance Checklist
        </div>

        <div style={{ padding: "8px", background: "#FFFFFF" }}>
          <div className="checklist-4col-grid">
            {/* Step 1 */}
            <div className="checklist-4col-item">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingRight: "8px",
                  borderRight: "1px solid #E2E8F0",
                  minWidth: "32px",
                  flexShrink: 0,
                }}
              >
                <FileSearch size={22} color="#042A68" strokeWidth={1.8} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-source-serif), Georgia, serif",
                    fontWeight: 700,
                    fontSize: "12.5px",
                    color: "#042A68",
                    marginBottom: "2px",
                    lineHeight: "1.2",
                  }}
                >
                  1. Check Economic Nexus
                </div>
                <p style={{ fontSize: "11px", color: "#1E293B", margin: 0, lineHeight: "1.35" }}>
                  Track sales against CA ($500K) &amp; CO ($100K) with our{" "}
                  <Link
                    href="#calculator"
                    style={{ color: "#042A68", fontWeight: 700, textDecoration: "underline" }}
                    onClick={(e) => {
                      const deskCalc = document.getElementById("calculator");
                      if (deskCalc && deskCalc.offsetParent === null) {
                        e.preventDefault();
                        document.getElementById("mob-calculator")?.scrollIntoView({ behavior: "smooth" });
                      }
                    }}
                  >
                    Nexus Calculator &rarr;
                  </Link>
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="checklist-4col-item">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingRight: "8px",
                  borderRight: "1px solid #E2E8F0",
                  minWidth: "32px",
                  flexShrink: 0,
                }}
              >
                <Award size={22} color="#042A68" strokeWidth={1.8} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-source-serif), Georgia, serif",
                    fontWeight: 700,
                    fontSize: "12.5px",
                    color: "#042A68",
                    marginBottom: "2px",
                    lineHeight: "1.2",
                  }}
                >
                  2. Audit Exemption Certificates
                </div>
                <p style={{ fontSize: "11px", color: "#1E293B", margin: 0, lineHeight: "1.35" }}>
                  Collect &amp; validate resale certificates with our{" "}
                  <Link href="/" style={{ color: "#042A68", fontWeight: 700, textDecoration: "underline" }}>
                    Exemption Manager &rarr;
                  </Link>
                </p>
              </div>
            </div>

            {/* Step 3 */}
            <div className="checklist-4col-item">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingRight: "8px",
                  borderRight: "1px solid #E2E8F0",
                  minWidth: "32px",
                  flexShrink: 0,
                }}
              >
                <DocumentHandshakeIcon size={22} color="#042A68" />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-source-serif), Georgia, serif",
                    fontWeight: 700,
                    fontSize: "12.5px",
                    color: "#042A68",
                    marginBottom: "2px",
                    lineHeight: "1.2",
                  }}
                >
                  3. Review Enterprise Contracts
                </div>
                <p style={{ fontSize: "11px", color: "#1E293B", margin: 0, lineHeight: "1.35" }}>
                  Identify accounts for the{" "}
                  <Link href="/california-sb-122-5m-direct-pay/" style={{ color: "#042A68", fontWeight: 700, textDecoration: "underline" }}>
                    CA Direct-Pay
                  </Link>{" "}
                  &amp;{" "}
                  <Link href="/colorado-negotiated-license-exemption/" style={{ color: "#042A68", fontWeight: 700, textDecoration: "underline" }}>
                    CO Exemption
                  </Link>.
                </p>
              </div>
            </div>

            {/* Step 4 */}
            <div className="checklist-4col-item">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  paddingRight: "8px",
                  borderRight: "1px solid #E2E8F0",
                  minWidth: "32px",
                  flexShrink: 0,
                }}
              >
                <Calculator size={22} color="#042A68" strokeWidth={1.8} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontFamily: "var(--font-source-serif), Georgia, serif",
                    fontWeight: 700,
                    fontSize: "12.5px",
                    color: "#042A68",
                    marginBottom: "2px",
                    lineHeight: "1.2",
                  }}
                >
                  4. Connect Tax Engine &amp; Billing
                </div>
                <p style={{ fontSize: "11px", color: "#1E293B", margin: 0, lineHeight: "1.35" }}>
                  Automate calculation and return filing with{" "}
                  <Link href="/best-saas-sales-tax-software/" style={{ color: "#042A68", fontWeight: 700, textDecoration: "underline" }}>
                    Best Tax Software &rarr;
                  </Link>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Editorial Guide & FAQs */}
      <section className="panel guide-panel" aria-label="2027 SaaS Tax Guide">
        <div className="panel-header">
          <h2 className="panel-title">
            2027 SaaS Sales Tax Guide: California SB 122 vs. Colorado HB 26-1223
          </h2>
        </div>
        <div className="guide-body">
          <p>
            Starting <strong>January 1, 2027</strong>, both California (SB 122)
            and Colorado (HB 26-1223) begin taxing prewritten computer software
            and remotely accessed SaaS. Use the comparison table below to verify
            state base rates, nexus thresholds, and key B2B exemptions.
          </p>

          <table className="compare-table">
            <thead>
              <tr>
                <th>Compliance Rule</th>
                <th>California (SB 122)</th>
                <th>Colorado (HB 26-1223)</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <strong>Effective Date</strong>
                </td>
                <td>January 1, 2027 (signed June 29, 2026)</td>
                <td>January 1, 2027 (signed June 4, 2026)</td>
              </tr>
              <tr>
                <td>
                  <strong>State Base &amp; Combined Range</strong>
                </td>
                <td>7.25% base; local district taxes vary by destination</td>
                <td>2.90% state base; local and home-rule taxes vary by address</td>
              </tr>
              <tr>
                <td>
                  <strong>Economic Nexus</strong>
                </td>
                <td>&gt; $500,000 annual California sales</td>
                <td>&gt; $100,000 annual Colorado retail sales</td>
              </tr>
              <tr>
                <td>
                  <strong>Key Enterprise Rule</strong>
                </td>
                <td>
                  &gt; $5M single-buyer digital sales shift reporting to buyer
                  via CDTFA Direct Pay Permit
                </td>
                <td>
                  Individually negotiated, signed license agreements exempt
                  (click-through ToS taxable)
                </td>
              </tr>
            </tbody>
          </table>

          <h3>Frequently Asked Questions</h3>
          <div className="faq-wrap">
            {FAQS.map((item, idx) => (
              <details className="faq-item" key={item.q} open={idx === 0}>
                <summary className="faq-q">
                  <span>{item.q}</span>
                  <span className="faq-icon" aria-hidden="true">
                    +
                  </span>
                </summary>
                <div className="faq-a">
                  <p>{item.a}</p>
                </div>
              </details>
            ))}
          </div>

          <p className="sources-note">
            Verified sources:{" "}
            <a
              href={OFFICIAL_SOURCES.cdtfaRates}
              target="_blank"
              rel="noopener noreferrer"
            >
              CDTFA Tax Rates
            </a>{" "}
            |{" "}
            <a
              href={OFFICIAL_SOURCES.coDr1002}
              target="_blank"
              rel="noopener noreferrer"
            >
              Colorado DOR DR 1002 rates
            </a>{" "}
            |{" "}
            <a
              href={OFFICIAL_SOURCES.pwcCa}
              target="_blank"
              rel="noopener noreferrer"
            >
              PwC SB 122 Alert
            </a>{" "}
            |{" "}
            <a
              href={OFFICIAL_SOURCES.hcvtCa}
              target="_blank"
              rel="noopener noreferrer"
            >
              HCVT CDTFA Guidance
            </a>{" "}
            |{" "}
            <a
              href={OFFICIAL_SOURCES.rskCo}
              target="_blank"
              rel="noopener noreferrer"
            >
              RSK Advisors HB 26-1223
            </a>
            . Sourced by the{" "}
            <Link href="/about/" style={{ color: "#1D4ED8", textDecoration: "underline" }}>
              SaaSTaxCalc.com Editorial Team
            </Link>
            .
          </p>
        </div>
      </section>
    </SiteShell>
  );
}
