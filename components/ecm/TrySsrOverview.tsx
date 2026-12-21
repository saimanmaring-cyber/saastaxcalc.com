import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";

export const TRY_FAQS = [
  {
    q: "Do I need a login or credit card to use the live ECM sandbox?",
    a: "No. The sandbox runs in your browser with sample B2B accounts, sample state-form records, and a simulated buyer upload flow. No signup or credit card is required.",
  },
  {
    q: "What can I test inside the SaaSTaxCalc Exemption Certificate Manager sandbox?",
    a: "You can add a sample buyer, explore a certificate request flow, inspect a sample California CDTFA-230 record with the review checklist, change its workflow status, and preview an organized export.",
  },
  {
    q: "How much does SaaSTaxCalc ECM cost after the 14-day free trial?",
    a: "Self-serve plans start at $29/month (Starter, up to 100 active certificates), $79/month (Growth, up to 500 certificates with custom branding), and $149/month (CPA / Firm, unlimited active certificates, unlimited seats, multi-entity workspaces, and a custom sending domain).",
  },
] as const;

/**
 * Server-rendered overview for /try/ shown in the initial HTML before the
 * interactive client sandbox mounts, so search engines and AI crawlers see
 * full navigation links, sandbox details, and visible FAQs without JavaScript.
 */
export function TrySsrOverview() {
  return (
    <BrandPageShell eyebrow="SAASTAXCALC / LIVE SANDBOX">
      <article className="panel" style={{ padding: 0 }}>
        <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}>
          <h1 className="panel-title" style={{ margin: 0, fontSize: "clamp(24px, 3vw, 32px)", fontWeight: 750 }}>
            Try SaaSTaxCalc Exemption Certificate Manager Live
          </h1>
          <span className="panel-meta">Interactive 50-State Sandbox · No Login Required</span>
        </header>

        <div className="guide-body">
          <p>
            Test-drive our 50-state B2B exemption certificate manager directly in your browser with
            no account or credit card required. The live sandbox is pre-loaded with a sample book of
            B2B SaaS customers, official state certificate records, and a simulated buyer upload
            flow so your finance or tax team can explore the full workflow before starting a{" "}
            <Link href="https://app.saastaxcalc.com/signup/">14-day free trial</Link>.
          </p>

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "10px",
              margin: "18px 0 24px",
              padding: "14px 16px",
              borderRadius: "12px",
              background: "#f8faf5",
              border: "1px solid #e0e6dc",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <span style={{ fontWeight: 600, color: "#17221a" }}>
              Loading interactive sandbox workspace…
            </span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
              <Link href="https://app.saastaxcalc.com/signup/" className="stc-topo-pill-dark" style={{ textDecoration: "none" }}>
                Start 14-Day Free Trial
              </Link>
              <Link href="/pricing/" className="stc-topo-pill-light" style={{ textDecoration: "none" }}>
                Compare Plans ($29–$149/mo)
              </Link>
            </div>
          </div>

          <h2>What you can test in the live ECM sandbox</h2>
          <ol>
            <li>
              <strong>Add a sample exempt customer:</strong> Create a B2B buyer record (pre-filled
              for a California SaaS customer) and generate a zero-login magic upload link.
            </li>
            <li>
              <strong>Simulate a buyer certificate upload:</strong> Preview the 3-step buyer portal
              where customers complete and e-sign a California CDTFA-230 resale certificate without
              creating a password.
            </li>
            <li>
              <strong>Run the Good Faith review checklist:</strong> Inspect extracted certificate
              details, verify required state fields, and approve or request a correction.
            </li>
            <li>
              <strong>Preview audit-ready exports:</strong> See how certificates are organized by
              state alongside renewal alerts, nexus tracking, and 1-click Audit ZIP exports.
            </li>
          </ol>

          <h2>Built for B2B SaaS teams &amp; 2027 state tax rules</h2>
          <p>
            SaaSTaxCalc works alongside Stripe Tax, Chargebee, Paddle, and QuickBooks across all 50
            US states—supporting multi-state SST Form F0003 and MTC Uniform certificates as well as
            2027 workflows for{" "}
            <Link href="/california-saas-sales-tax-calculator/">California SB 122</Link> and{" "}
            <Link href="/colorado-saas-sales-tax-calculator/">Colorado HB 26-1223</Link>. You can
            also run our free 2-minute{" "}
            <Link href="/readiness-check/">50-State Audit Readiness Check</Link> or browse{" "}
            <Link href="/learn/">state-by-state exemption guides</Link>.
          </p>

          <h2>Frequently Asked Questions</h2>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginTop: "12px" }}>
            {TRY_FAQS.map((item) => (
              <div
                key={item.q}
                style={{
                  padding: "14px 16px",
                  borderRadius: "10px",
                  background: "#f8faf5",
                  border: "1px solid #e0e6dc",
                }}
              >
                <h3 style={{ margin: "0 0 6px", fontSize: "15px", color: "#17221a" }}>{item.q}</h3>
                <p style={{ margin: 0 }}>{item.a}</p>
              </div>
            ))}
          </div>
        </div>
      </article>
    </BrandPageShell>
  );
}
