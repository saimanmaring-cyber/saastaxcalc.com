"use client";

import React from "react";
import Link from "next/link";
import "@/components/ecm/EcmSecurityShowcase.css";

interface SecurityControl {
  title: string;
  detail: string;
}

const SECURITY_CONTROLS: SecurityControl[] = [
  {
    title: "Encryption",
    detail: "AES-256 at rest on Supabase, TLS 1.3 in transit, and signed HTTP-only sessions.",
  },
  {
    title: "Row-level isolation",
    detail: "PostgreSQL Row-Level Security separates every company with zero direct browser database access.",
  },
  {
    title: "1-hour private links",
    detail: "Certificates stay in private storage and open only through signed links that expire in 60 minutes.",
  },
  {
    title: "Audit log & deletion",
    detail: "SHA-256 hash-chained history, 1-click Audit ZIP export, and permanent workspace deletion in Settings.",
  },
  {
    title: "Honest SOC 2 status",
    detail: "Hosted on SOC 2 Type II infrastructure (Vercel and Supabase). SaaSTaxCalc does not yet hold its own SOC 2 report.",
  },
];

export function EcmSecurityShowcase() {
  return (
    <section className="stc-sec-compact" id="security" aria-labelledby="stc-sec-compact-heading">
      <div className="stc-container">
        <div className="stc-sec-box">
          <div className="stc-sec-head">
            <div>
              <h2 id="stc-sec-compact-heading" className="stc-sec-title">
                Security and data controls
              </h2>
              <p className="stc-sec-sub">
                Built to keep buyer EINs and resale certificates private. Every control below is active today.
              </p>
            </div>
            <div className="stc-sec-links">
              <Link href="/security/" className="stc-sec-link-primary">
                Full security details
              </Link>
              <Link href="/try/" className="stc-sec-link-secondary">
                Try sandbox first
              </Link>
            </div>
          </div>

          <dl className="stc-sec-grid">
            {SECURITY_CONTROLS.map((item) => (
              <div key={item.title} className="stc-sec-cell">
                <dt>{item.title}</dt>
                <dd>{item.detail}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
