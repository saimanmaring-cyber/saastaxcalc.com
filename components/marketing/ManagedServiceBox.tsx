import React from "react";
import Link from "next/link";
import "@/components/marketing/ManagedServiceBox.css";

interface ManagedServiceBoxProps {
  /** Short page-specific lead sentence explaining why a hands-off review helps here. */
  contextNote?: string;
}

export default function ManagedServiceBox({ contextNote }: ManagedServiceBoxProps) {
  return (
    <aside className="st-ms-box" aria-label="Managed Exemption Certificate Services">
      <div className="st-ms-head">
        <span className="st-ms-badge">Done-For-You Compliance</span>
        <span className="st-ms-note">50-state B2B certificate cleanup &amp; tracking</span>
      </div>

      <h3 className="st-ms-title">
        Rather hand off your exemption certificate cleanup?
      </h3>
      <p className="st-ms-desc">
        {contextNote ||
          "If your team does not have time to chase missing resale forms, check state signatures, and track annual renewals, our team can audit your current folder or run ongoing collection for you."}
      </p>

      <div className="st-ms-tiers">
        <div className="st-ms-tier">
          <div className="st-ms-tier-top">
            <span className="st-ms-tier-name">Audit-Risk Scan</span>
            <span className="st-ms-tier-price">
              $299 <span>one-time</span>
            </span>
          </div>
          <p className="st-ms-tier-copy">
            We review your exempt customer list and existing PDFs, flag missing signatures,
            expired permits, and wrong state forms, and return a prioritized cleanup report.
          </p>
          <Link href="/managed-intake/?service=scan" className="st-ms-btn st-ms-btn--secondary">
            Request $299 Scan →
          </Link>
        </div>

        <div className="st-ms-tier st-ms-tier--featured">
          <div className="st-ms-tier-top">
            <span className="st-ms-tier-name">Managed Service</span>
            <span className="st-ms-tier-price">
              $399<span>/mo</span>
            </span>
          </div>
          <p className="st-ms-tier-copy">
            Hands-off buyer outreach, completeness checks, 60/30/7-day renewal follow-ups, and
            state-sorted audit ZIP folders maintained every month.
          </p>
          <Link href="/managed-intake/?service=managed" className="st-ms-btn st-ms-btn--primary">
            Start $399/mo Managed Service →
          </Link>
        </div>
      </div>
    </aside>
  );
}
