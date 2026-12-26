"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Database,
  FileKey2,
  History,
  Lock,
  ShieldCheck,
} from "lucide-react";
import "@/components/ecm/EcmSecurityShowcase.css";

interface SecurityCardItem {
  id: string;
  tabLabel: string;
  title: string;
  metaLine1: string;
  metaLine2: string;
  howItWorks: string;
  teamBenefit: string;
  icon: React.ReactNode;
}

const SECURITY_CARDS: SecurityCardItem[] = [
  {
    id: "encryption",
    tabLabel: "Encryption",
    title: "Encryption Everywhere",
    metaLine1: "AES-256 at rest · TLS 1.3 in transit",
    metaLine2: "HSTS, CSP & signed HTTP-only sessions",
    howItWorks:
      "Every buyer EIN, state tax ID, customer record, and uploaded resale certificate is encrypted at rest with AES-256 on Supabase and travels over TLS 1.3 with strict transport security.",
    teamBenefit:
      "Sensitive customer tax files stay unreadable in transit and in storage, and resetting a password automatically signs out other active devices.",
    icon: <Lock size={24} strokeWidth={2} />,
  },
  {
    id: "isolation",
    tabLabel: "Tenant Isolation",
    title: "Row-Level Isolation",
    metaLine1: "PostgreSQL Row-Level Security",
    metaLine2: "Zero direct browser database access",
    howItWorks:
      "Every workspace table enforces Row-Level Security with browser-facing database grants revoked. All reads and writes go through server routes that verify your session, company ID, and role.",
    teamBenefit:
      "Your company's buyer files are strictly separated from every other customer, and you can separate Finance Admins, Tax Reviewers, Sales/AR, and read-only CPAs.",
    icon: <Database size={24} strokeWidth={2} />,
  },
  {
    id: "private-links",
    tabLabel: "Private Files",
    title: "1-Hour Signed Links",
    metaLine1: "Private object storage bucket",
    metaLine2: "No permanent public certificate URLs",
    howItWorks:
      "Uploaded certificates sit in a private storage bucket. When an authorized team member opens or downloads a PDF, the server checks permissions and issues a signed link that expires after 60 minutes.",
    teamBenefit:
      "Even if someone copies a preview link, it stops working after an hour, and temporary customer-list PDFs uploaded for extraction are swept automatically within 24 hours.",
    icon: <FileKey2 size={24} strokeWidth={2} />,
  },
  {
    id: "audit-deletion",
    tabLabel: "Audit & Deletion",
    title: "Audit Trail & Deletion",
    metaLine1: "SHA-256 hash-chained activity logs",
    metaLine2: "Self-serve Audit ZIP & workspace wipe",
    howItWorks:
      "Approvals, rejections, uploads, and account changes write to an append-only SHA-256 hash-chained log. Workspace owners can download a full state-sorted Audit ZIP and delete their entire workspace directly in Settings.",
    teamBenefit:
      "You keep clean review proof for state sales tax audits while staying in full control of when customer files are exported or permanently erased.",
    icon: <History size={24} strokeWidth={2} />,
  },
  {
    id: "soc2-status",
    tabLabel: "SOC 2 Posture",
    title: "Transparent SOC 2 Status",
    metaLine1: "Built on SOC 2 Type II infrastructure",
    metaLine2: "Vercel & Supabase · Honest disclosure",
    howItWorks:
      "SaaSTaxCalc runs on Vercel and Supabase, which maintain independent SOC 2 Type II attestations for their infrastructure. SaaSTaxCalc as a company has not yet completed its own independent SOC 2 audit.",
    teamBenefit:
      "No guesswork during procurement: test the full workflow with sample records in the Live Sandbox before uploading real buyer files, or request a DPA and security review anytime.",
    icon: <ShieldCheck size={24} strokeWidth={2} />,
  },
];

export function EcmSecurityShowcase() {
  const [activeIndex, setActiveIndex] = useState(0);
  const total = SECURITY_CARDS.length;

  const prevIndex = (activeIndex - 1 + total) % total;
  const nextIndex = (activeIndex + 1) % total;

  const goPrev = () => setActiveIndex((i) => (i - 1 + total) % total);
  const goNext = () => setActiveIndex((i) => (i + 1) % total);

  const visibleSlots: Array<{ card: SecurityCardItem; index: number; position: "left" | "center" | "right" }> = [
    { card: SECURITY_CARDS[prevIndex], index: prevIndex, position: "left" },
    { card: SECURITY_CARDS[activeIndex], index: activeIndex, position: "center" },
    { card: SECURITY_CARDS[nextIndex], index: nextIndex, position: "right" },
  ];

  return (
    <section className="stc-secdeck-section" id="security" aria-labelledby="stc-secdeck-heading">
      <div className="stc-container">
        <div className="stc-secdeck-canvas">
          <div className="stc-secdeck-grain" aria-hidden="true" />

          <div className="stc-secdeck-inner">
            <header className="stc-secdeck-head">
              <span className="stc-secdeck-kicker">Security &amp; Data Controls</span>
              <h2 id="stc-secdeck-heading" className="stc-secdeck-h2">
                Built to protect buyer EINs and resale certificates
              </h2>
              <p className="stc-secdeck-lead">
                Inspect every safeguard we run today — from AES-256 encryption and row-level
                isolation to 1-hour private links and self-serve workspace deletion.
              </p>
            </header>

            {/* Interactive 3-Card Perspective Stage */}
            <div
              className="stc-secdeck-stage"
              role="region"
              aria-roledescription="carousel"
              aria-label="Security architecture cards"
            >
              {visibleSlots.map(({ card, index, position }) => {
                const isCenter = position === "center";
                return (
                  <article
                    key={`${card.id}-${position}`}
                    className={`stc-secdeck-card is-${position}`}
                    aria-hidden={!isCenter}
                    onClick={!isCenter ? () => setActiveIndex(index) : undefined}
                  >
                    <div className="stc-secdeck-card-top">
                      <div className="stc-secdeck-card-badge" aria-hidden="true">
                        {card.icon}
                      </div>
                      <div className="stc-secdeck-card-titlewrap">
                        <h3>{card.title}</h3>
                        <p className="stc-secdeck-meta">{card.metaLine1}</p>
                        <p className="stc-secdeck-meta is-sub">{card.metaLine2}</p>
                      </div>
                    </div>

                    <div className="stc-secdeck-block">
                      <span className="stc-secdeck-label">How it works</span>
                      <p>{card.howItWorks}</p>
                    </div>

                    <div className="stc-secdeck-block">
                      <span className="stc-secdeck-label">What it means for your team</span>
                      <p>{card.teamBenefit}</p>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Navigation Controls & Pillar Selector */}
            <div className="stc-secdeck-controls">
              <button
                type="button"
                className="stc-secdeck-arrow"
                aria-label="Previous security control"
                onClick={goPrev}
              >
                <ChevronLeft size={16} />
              </button>

              <div className="stc-secdeck-tabs" role="tablist" aria-label="Choose security topic">
                {SECURITY_CARDS.map((card, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      className={`stc-secdeck-tab ${selected ? "is-active" : ""}`}
                      onClick={() => setActiveIndex(idx)}
                    >
                      {card.tabLabel}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                className="stc-secdeck-arrow"
                aria-label="Next security control"
                onClick={goNext}
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {/* Direct Links to Full Security Page & Sandbox */}
            <div className="stc-secdeck-foot">
              <Link href="/security/" className="stc-secdeck-cta-primary">
                Read full Security &amp; Data Retention <ArrowRight size={14} />
              </Link>
              <Link href="/try/" className="stc-secdeck-cta-secondary">
                Test in Live Sandbox first <ArrowRight size={14} />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
