"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Check,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Home,
  PlayCircle,
  ShieldCheck,
  Upload,
  Users,
} from "lucide-react";
import { UsNexusMap, UsStateCoverageDatum } from "@/components/ecm/UsNexusMap";

const HERO_MAP_DATA: Record<string, UsStateCoverageDatum> = {
  CA: { state: "CA", status: "compliant", total: 12, valid: 12, expiring: 0, missing: 0 },
  TX: { state: "TX", status: "compliant", total: 9, valid: 9, expiring: 0, missing: 0 },
  NY: { state: "NY", status: "compliant", total: 8, valid: 8, expiring: 0, missing: 0 },
  CO: { state: "CO", status: "compliant", total: 5, valid: 5, expiring: 0, missing: 0 },
  FL: { state: "FL", status: "expiring", total: 4, valid: 3, expiring: 1, missing: 0 },
  WA: { state: "WA", status: "compliant", total: 4, valid: 4, expiring: 0, missing: 0 },
};

const RIGHT_MAP_DATA: Record<string, UsStateCoverageDatum> = {
  CA: { state: "CA", status: "compliant", total: 12, valid: 12, expiring: 0, missing: 0 },
  TX: { state: "TX", status: "compliant", total: 9, valid: 9, expiring: 0, missing: 0 },
  NY: { state: "NY", status: "compliant", total: 8, valid: 8, expiring: 0, missing: 0 },
  FL: { state: "FL", status: "expiring", total: 4, valid: 3, expiring: 1, missing: 0 },
  IL: { state: "IL", status: "compliant", total: 6, valid: 6, expiring: 0, missing: 0 },
  PA: { state: "PA", status: "compliant", total: 3, valid: 3, expiring: 0, missing: 0 },
};

export function ExemptionsLandingHero() {
  return (
    <section className="ecm-hero-stage" aria-label="Exemption Certificate Manager Overview">
      {/* Subtle floating authentic app cards (desktop/tablet) — zero doodles, zero macOS traffic lights */}
      <div className="ecm-hero-canvas">
        {/* TOP-LEFT CARD: U.S. Nexus & Coverage */}
        <div className="ecm-float-card ecm-fc-tl" aria-hidden="true">
          <div className="ecm-fc-head">
            <span>U.S. Nexus Coverage</span>
            <span className="ecm-fc-head-meta">Live Map</span>
          </div>
          <div className="ecm-fc-body" style={{ padding: "6px 8px" }}>
            <UsNexusMap stateData={HERO_MAP_DATA} disableHover />
          </div>
        </div>

        {/* TOP-CENTER CARD: Submitted Certificates */}
        <div className="ecm-float-card ecm-fc-tc" aria-hidden="true">
          <div className="ecm-fc-head">
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <FileCheck2 size={12} /> Submitted Certificates
            </span>
            <span className="ecm-fc-head-meta">3 Active</span>
          </div>
          <div className="ecm-fc-body" style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <div className="ecm-fc-row">
              <span className="ecm-fc-name">Acme Corp</span>
              <span className="ecm-fc-state">CA</span>
              <span className="ecm-fc-pill valid">Valid</span>
            </div>
            <div className="ecm-fc-row">
              <span className="ecm-fc-name">Wellbos LLC</span>
              <span className="ecm-fc-state">CO</span>
              <span className="ecm-fc-pill valid">Valid</span>
            </div>
            <div className="ecm-fc-row">
              <span className="ecm-fc-name">Maheshpati Ltd</span>
              <span className="ecm-fc-state">FL</span>
              <span className="ecm-fc-pill pending">Review</span>
            </div>
          </div>
        </div>

        {/* TOP-RIGHT CARD: States Covered + Checklist */}
        <div className="ecm-float-card ecm-fc-tr" aria-hidden="true">
          <div className="ecm-fc-head">
            <span>States Covered</span>
            <span className="ecm-fc-head-meta">All 50</span>
          </div>
          <div className="ecm-fc-body" style={{ padding: "8px 10px" }}>
            <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "10px" }}>
              <div>
                <div style={{ fontSize: "22px", fontWeight: 800, color: "#0B2247", lineHeight: 1 }}>50</div>
                <div style={{ fontSize: "10.5px", color: "#475569", marginTop: "2px" }}>+ D.C. Rules</div>
              </div>
              <div style={{ display: "flex", alignItems: "flex-end", gap: "4px", height: "38px" }}>
                {[14, 18, 22, 27, 32, 38].map((h, i) => (
                  <span
                    key={i}
                    style={{
                      width: "8px",
                      height: `${h}px`,
                      borderRadius: "2px 2px 0 0",
                      background: i >= 4 ? "#2563eb" : "#93c5fd",
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* FAR TOP-RIGHT CHECKLIST CARD */}
        <div className="ecm-float-card ecm-fc-note" aria-hidden="true">
          <div className="ecm-fc-head">
            <span>Compliance Flow</span>
          </div>
          <div className="ecm-fc-body" style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: "5px" }}>
            {["Collect", "Verify Tax ID", "Auto-Renew", "Audit Ready"].map((step) => (
              <div key={step} style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11.5px", fontWeight: 700, color: "#0B2247" }}>
                <span
                  style={{
                    width: "14px",
                    height: "14px",
                    borderRadius: "3px",
                    background: "#dcfce7",
                    color: "#15803d",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                >
                  <Check size={10} strokeWidth={3} />
                </span>
                <span>{step}</span>
              </div>
            ))}
          </div>
        </div>

        {/* MIDDLE-LEFT CARD: 1-Click Customer Portal */}
        <div className="ecm-float-card ecm-fc-ml" aria-hidden="true">
          <div className="ecm-fc-head">
            <span>Customer Portal</span>
            <span className="ecm-fc-head-meta">No Login</span>
          </div>
          <div className="ecm-fc-body" style={{ padding: "9px 10px" }}>
            <div
              style={{
                border: "1.5px dashed #93c5fd",
                background: "#eff6ff",
                borderRadius: "6px",
                padding: "10px 8px",
                textAlign: "center",
                color: "#0B2247",
              }}
            >
              <Upload size={16} color="#1d4ed8" style={{ margin: "0 auto 4px" }} />
              <div style={{ fontSize: "11.5px", fontWeight: 700 }}>Upload or E-Sign Form</div>
              <div style={{ fontSize: "10px", color: "#475569", marginTop: "2px" }}>PDF, PNG · Official Forms</div>
            </div>
          </div>
        </div>

        {/* BOTTOM-LEFT CARD: Alerts & Reminders */}
        <div className="ecm-float-card ecm-fc-bl" aria-hidden="true">
          <div className="ecm-fc-head">
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <Bell size={12} /> Alerts &amp; Reminders
            </span>
          </div>
          <div className="ecm-fc-body" style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: "6px" }}>
            <div className="ecm-fc-row">
              <span className="ecm-fc-name">Daily Renewal</span>
              <span className="ecm-fc-tag auto">Auto</span>
              <span className="ecm-fc-pill pending">Scheduled</span>
            </div>
            <div className="ecm-fc-row">
              <span className="ecm-fc-name">Missing Certs</span>
              <span className="ecm-fc-tag ai">AI Chat</span>
              <span className="ecm-fc-pill valid">Sent</span>
            </div>
          </div>
        </div>

        {/* MIDDLE-RIGHT CARD: Jurisdiction Coverage */}
        <div className="ecm-float-card ecm-fc-mr" aria-hidden="true">
          <div className="ecm-fc-head">
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <ShieldCheck size={12} /> Compliance Coverage
            </span>
          </div>
          <div className="ecm-fc-body" style={{ padding: "6px 8px", position: "relative" }}>
            <UsNexusMap stateData={RIGHT_MAP_DATA} disableHover />
            <div
              style={{
                position: "absolute",
                right: "8px",
                bottom: "8px",
                background: "#0B2247",
                color: "#ffffff",
                fontSize: "10.5px",
                fontWeight: 700,
                padding: "2px 8px",
                borderRadius: "999px",
              }}
            >
              50 States
            </div>
          </div>
        </div>

        {/* BOTTOM-RIGHT CARD: Reports & Exports */}
        <div className="ecm-float-card ecm-fc-br" aria-hidden="true">
          <div className="ecm-fc-head">
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
              <BarChart3 size={12} /> Reports &amp; Exports
            </span>
          </div>
          <div className="ecm-fc-body" style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: "5px" }}>
            <div className="ecm-fc-export-item">
              <FileSpreadsheet size={12} color="#15803d" />
              <span>Google Sheets (.xlsx)</span>
            </div>
            <div className="ecm-fc-export-item">
              <FileText size={12} color="#1d4ed8" />
              <span>Audit ZIP &amp; Clean CSV</span>
            </div>
          </div>
        </div>

        {/* CENTER HERO COPY */}
        <div className="ecm-hero-center">
          <h1 className="ecm-hero-brand">
            SaaS<span className="ecm-hero-brand-mark">TaxCalc.com</span>
          </h1>
          <p className="ecm-hero-tagline">
            Sales Tax &amp; Exemption Compliance Tools
          </p>

          <div className="ecm-hero-pill">
            <CheckCircle2 size={16} color="#16a34a" />
            <span>Exemption Certificate Manager</span>
          </div>

          <p className="ecm-hero-desc">
            Collect, verify, and renew sales tax exemption certificates for your B2B business across
            all 50 U.S. states — without enterprise software lock-in.
          </p>

          <div className="ecm-hero-ctas">
            <Link
              href="https://app.saastaxcalc.com/signup/"
              className="ecm-hero-btn-primary"
            >
              Get Started <ArrowRight size={15} />
            </Link>
            <Link href="/try/" className="ecm-hero-btn-secondary">
              <PlayCircle size={15} /> Try It Yourself
            </Link>
          </div>

          <div className="ecm-hero-subnote">
            $0 charged today · Cancel anytime before Day 14 ·{" "}
            <a href="https://app.saastaxcalc.com/login/">Log In to Dashboard</a>
          </div>
        </div>
      </div>

      {/* Bottom Real App Dashboard Preview (Exact SaaSTaxCalc Dashboard Chrome — Zero Mac Dots) */}
      <div className="ecm-hero-preview-wrap" aria-label="Live Dashboard Preview">
        <div className="ecm-hero-preview-shell">
          <div className="ecm-hp-topbar">
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <strong style={{ fontSize: "13px", color: "#ffffff" }}>SaaSTaxCalc.com</strong>
              <span style={{ color: "rgba(255,255,255,0.35)" }}>|</span>
              <span style={{ fontSize: "11.5px", color: "#cbd5e1" }}>
                Sales Tax Exemption Certificate Manager
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span className="ecm-hp-search">Search customers, certificates, forms…</span>
              <span className="ecm-hp-org">Acme SaaS Inc.</span>
            </div>
          </div>

          <div className="ecm-hp-body">
            <aside className="ecm-hp-sidebar" aria-hidden="true">
              <div className="ecm-hp-nav active">
                <Home size={12} /> Dashboard
              </div>
              <div className="ecm-hp-nav">
                <Users size={12} /> Customers
              </div>
              <div className="ecm-hp-nav">
                <FileCheck2 size={12} /> Certificates
              </div>
              <div className="ecm-hp-nav">
                <BarChart3 size={12} /> Reports &amp; Analytics
              </div>
              <div className="ecm-hp-nav">
                <Bell size={12} /> Alerts &amp; Reminders
              </div>
              <div className="ecm-hp-nav">
                <ShieldCheck size={12} /> Audit Trail
              </div>
            </aside>

            <div className="ecm-hp-main">
              <div className="ecm-hp-kpis">
                <div className="ecm-hp-kpi">
                  <div className="ecm-hp-kpi-lbl">Total Customers</div>
                  <div className="ecm-hp-kpi-val">
                    48 <span className="ecm-fc-pill valid">Active</span>
                  </div>
                </div>
                <div className="ecm-hp-kpi">
                  <div className="ecm-hp-kpi-lbl">Valid Certificates</div>
                  <div className="ecm-hp-kpi-val">
                    44 <span className="ecm-fc-pill valid">92%</span>
                  </div>
                </div>
                <div className="ecm-hp-kpi">
                  <div className="ecm-hp-kpi-lbl">Expiring (30 Days)</div>
                  <div className="ecm-hp-kpi-val">
                    2 <span className="ecm-fc-pill amber">Auto-Remind</span>
                  </div>
                </div>
                <div className="ecm-hp-kpi">
                  <div className="ecm-hp-kpi-lbl">Pending Review</div>
                  <div className="ecm-hp-kpi-val">
                    2 <span className="ecm-fc-pill pending">Verify</span>
                  </div>
                </div>
              </div>

              <div className="ecm-hp-table-card">
                <div className="ecm-fc-head">
                  <span>Exempt Customers — Live Compliance Status</span>
                  <span className="ecm-fc-head-meta">Google Sheets · CSV · Audit ZIP</span>
                </div>
                <div className="ecm-hp-table-rows">
                  <div className="ecm-hp-trow">
                    <strong>Northstar Cloud Inc.</strong>
                    <span className="ecm-fc-state">CA</span>
                    <span>CDTFA-230 Resale Certificate</span>
                    <span className="ecm-fc-pill valid">Valid</span>
                  </div>
                  <div className="ecm-hp-trow">
                    <strong>Summit Logistics LLC</strong>
                    <span className="ecm-fc-state">CO</span>
                    <span>CO DR 5002 / Negotiated MSA</span>
                    <span className="ecm-fc-pill valid">Valid</span>
                  </div>
                  <div className="ecm-hp-trow">
                    <strong>Maheshpati Limited</strong>
                    <span className="ecm-fc-state">FL</span>
                    <span>Florida Annual Resale (DR-13)</span>
                    <span className="ecm-fc-pill pending">Pending Review</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
