import type { Metadata } from "next";
import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import EmailCapture from "@/components/marketing/EmailCapture";
import ManagedServiceBox from "@/components/marketing/ManagedServiceBox";
import { OFFICIAL_SOURCES } from "@/lib/tax/taxData";

const PAGE_URL = "https://saastaxcalc.com/stripe-tax-exemption-certificates/";
const PAGE_TITLE = "Stripe Tax Exemption Certificates: What Stripe Handles vs. What You Need (2027)";
const PAGE_DESC =
  "Does Stripe Tax collect or verify exemption certificates? See what Stripe Tax covers in 2027, where audit gaps remain, and how to collect signed resale forms.";

export const metadata: Metadata = {
  title: {
    absolute: PAGE_TITLE,
  },
  description: PAGE_DESC,
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "/stripe-tax-exemption-certificates/",
  },
  openGraph: {
    type: "article",
    locale: "en_US",
    url: PAGE_URL,
    siteName: "SaaSTaxCalc.com",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    publishedTime: "2026-12-26",
    modifiedTime: "2026-12-26",
    images: [
      {
        url: "https://saastaxcalc.com/opengraph-image",
        width: 1200,
        height: 630,
        alt: PAGE_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@saastaxcalc",
    creator: "@saastaxcalc",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: ["https://saastaxcalc.com/opengraph-image"],
  },
};

const STRIPE_CERT_FAQS = [
  {
    q: "Does Stripe Tax collect and validate exemption certificates automatically?",
    a: "No. Stripe Tax lets you set a customer's tax status to exempt (scoped by jurisdiction) and, for California covered software, lets you upload supporting PDF certificates and Multiple Points of Use (MPU) allocations in the Dashboard. However, Stripe does not validate certificates for missing signatures, wrong state forms, or expired dates, and its general Tax Certificates API remains in private preview (attaching a PDF there does not change tax calculation).",
  },
  {
    q: "Is setting a customer to 'Exempt' in Stripe enough during a state sales tax audit?",
    a: "No. State auditors require a signed, dated exemption or resale certificate on file—such as California CDTFA-230, Florida Form DR-13, Texas Form 01-339, New York ST-120, or SSTGB Form F0003—matching the buyer's legal name and tax ID. A billing flag without valid paperwork leaves the vendor liable for the uncollected tax plus penalties and interest.",
  },
  {
    q: "How does SaaSTaxCalc ECM work with Stripe Tax?",
    a: "SaaSTaxCalc ECM works alongside Stripe Tax as a standalone certificate system (there is no automatic sync into Stripe). You send your buyer a zero-login upload link, review the signed PDF against state completeness rules, track 60/30/7-day renewal alerts, and then mark the customer exempt in Stripe once the certificate is approved.",
  },
  {
    q: "Which certificates do Stripe Tax B2B SaaS sellers need before January 1, 2027?",
    a: "If you cross economic nexus in California ($500,000) or Colorado ($100,000), collect California CDTFA-230 resale certificates, California $5M Use Tax Direct Payment Exemption Certificates, Multiple Points of Use (MPU) allocations, and Colorado Form DR 5002 or signed individually negotiated software licenses. If you sell to Florida resellers, also collect fresh 2027 Form DR-13 certificates since 2026 certificates expire December 31.",
  },
  {
    q: "How much does Stripe Tax cost compared to adding a certificate workflow?",
    a: "Stripe Tax Basic is usage-priced at 0.5% per transaction for no-code integrations or $0.50 per transaction for API integrations where you are registered to collect. Stripe Tax Complete starts at $90/month on an annual contract. Adding SaaSTaxCalc ECM for certificate collection, renewals, and audit ZIP exports starts at $29/month (up to 100 active certificates) with a 14-day free trial.",
  },
  {
    q: "What if we already have a backlog of missing or expired certificates on exempt Stripe customers?",
    a: "You can either bulk-import your exempt customer CSV into SaaSTaxCalc ECM and send zero-login upload links yourself, or hand off the review through our $299 one-time Audit-Risk Scan or $399/mo Managed Service.",
  },
];

const JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://saastaxcalc.com/" },
        {
          "@type": "ListItem",
          position: 2,
          name: "Stripe Tax Exemption Certificates",
          item: PAGE_URL,
        },
      ],
    },
    {
      "@type": "Article",
      headline: PAGE_TITLE,
      description: PAGE_DESC,
      datePublished: "2026-12-26",
      dateModified: "2026-12-26",
      mainEntityOfPage: PAGE_URL,
      author: {
        "@type": "Organization",
        name: "SaaSTaxCalc.com",
        url: "https://saastaxcalc.com/about/",
      },
      publisher: {
        "@type": "Organization",
        name: "SaaSTaxCalc.com",
        url: "https://saastaxcalc.com/",
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: STRIPE_CERT_FAQS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ],
};

export default function StripeTaxExemptionCertificatesPage() {
  return (
    <BrandPageShell compactMain hideKicker>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      <div className="st-tool-page">
        <nav aria-label="Breadcrumb" className="st-tool-crumb">
          <Link href="/">Home</Link>
          <span className="st-tool-crumb-sep">›</span>
          <span className="st-tool-crumb-cur">Stripe Tax Exemption Certificates</span>
        </nav>

        <header className="st-tool-hero">
          <div className="st-tool-hero-meta">
            <span className="st-tool-badge">Stripe Tax + B2B Exemptions · 2027 Guide</span>
            <span>Updated December 26, 2026 · 50-state audit workflow</span>
          </div>
          <h1 className="st-tool-title">
            Stripe Tax Exemption Certificates: What Stripe Handles vs. What You Still Need
          </h1>
          <p className="st-tool-sub">
            Stripe Tax calculates sales tax at checkout and lets you mark customers tax-exempt,
            but it does not validate buyer certificates or chase expiring annual renewals. Here is
            how to close the audit gap before January 1, 2027.
          </p>
        </header>

        <article className="st-tool-card">
          <div className="st-tool-card-head">
            <h2 className="st-tool-card-title">
              How Stripe Tax Exemption Certificates Work in 2027
            </h2>
            <span className="st-tool-card-meta">
              Stripe Tax Basic &amp; Complete · CA SB 122 · CO HB 26-1223
            </span>
          </div>

          <div className="st-tool-body">
            <section id="quick-answer">
              <div className="st-tool-callout">
                <div className="st-tool-callout-head">
                  Quick Answer: Does Stripe Tax Handle Exemption Certificates?
                </div>
                <div className="st-tool-callout-body">
                  <p style={{ marginTop: 0 }}>
                    <strong>What Stripe Tax does:</strong> Stripe Tax calculates address-level
                    rates and supports customer tax-exempt flags (<code>exempt</code>,{" "}
                    <code>reverse</code>, or <code>none</code>) scoped by jurisdiction. For
                    California covered software, Stripe also lets you record exemptions, upload
                    supporting PDF certificates, and enter Multiple Points of Use (MPU) allocations
                    in the Dashboard.
                  </p>
                  <p style={{ marginBottom: 0 }}>
                    <strong>What Stripe Tax does not do:</strong> Stripe does not verify whether a
                    buyer used the right state form, signed and dated it, or entered a valid tax ID.
                    Its general Tax Certificates API remains in private preview (and attaching a
                    PDF there does not change tax calculation), and Stripe does not send automated
                    renewal reminders when annual forms like Florida Form DR-13 expire on December
                    31.
                  </p>
                </div>
              </div>

              <p>
                If you sell B2B SaaS through Stripe Billing and charge $0 tax to resellers,
                nonprofits, government agencies, or enterprise buyers, the state auditor will not
                ask for a screenshot of your Stripe Dashboard. They will ask for the signed state
                certificate behind every exempt invoice.
              </p>
              <p>
                That matters even more starting <strong>January 1, 2027</strong>, when{" "}
                <Link href="/california-saas-sales-tax-calculator/">California SB 122</Link> and{" "}
                <Link href="/colorado-saas-sales-tax-calculator/">Colorado HB 26-1223</Link> bring
                remotely accessed SaaS into sales tax scope.
              </p>
            </section>

            <EmailCapture
              variant="panel"
              source="landing:stripe-tax-exemption-certificates"
              idPrefix="st-cert-top"
              eyebrow="Free 2027 checklist + 14-page PDF"
              heading="Get the 2027 exemption certificate checklist for Stripe Tax teams"
              body="Six items to finish before January 1, 2027, plus The US Exemption Certificate Playbook (14-page PDF). No sales call, no card."
              cta="Send me the checklist"
            />

            <section id="stripe-vs-ecm" style={{ marginTop: "18px" }}>
              <h2 className="st-tool-h2">
                1. What Stripe Tax Covers vs. What a Certificate System Covers
              </h2>
              <p>
                Tax calculation and certificate management are two separate jobs. Stripe Tax solves
                rate calculation well; a dedicated Exemption Certificate Manager (ECM) solves
                collection, review, renewal tracking, and audit exports.
              </p>

              <div className="st-tool-table-wrap">
                <table className="compare-table">
                  <thead>
                    <tr>
                      <th>Compliance step</th>
                      <th>Stripe Tax alone</th>
                      <th>SaaSTaxCalc ECM (alongside Stripe)</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <strong>Set customer tax-exempt flag</strong>
                      </td>
                      <td>Yes — jurisdiction-scoped flags in Dashboard or API</td>
                      <td>Manual update in Stripe after you approve the certificate (no auto-sync)</td>
                    </tr>
                    <tr>
                      <td>
                        <strong>Collect signed forms from buyers</strong>
                      </td>
                      <td>Manual email collection; upload PDFs in Dashboard for CA software</td>
                      <td>Zero-login magic upload &amp; eSign link sent straight to the buyer</td>
                    </tr>
                    <tr>
                      <td>
                        <strong>Check completeness &amp; signatures</strong>
                      </td>
                      <td>No — Stripe does not validate certificate contents</td>
                      <td>Side-by-side Good Faith review checklist for required state fields</td>
                    </tr>
                    <tr>
                      <td>
                        <strong>Track annual &amp; multi-year expirations</strong>
                      </td>
                      <td>No built-in renewal reminder engine</td>
                      <td>Automated 60, 30, and 7-day buyer renewal reminders</td>
                    </tr>
                    <tr>
                      <td>
                        <strong>Audit export</strong>
                      </td>
                      <td>Transaction CSVs; certificates managed separately</td>
                      <td>1-click state-sorted Audit ZIP with timestamped activity trail</td>
                    </tr>
                    <tr>
                      <td>
                        <strong>Published pricing</strong>
                      </td>
                      <td>Basic: 0.5%/txn (no-code) or $0.50/txn (API); Complete: from $90/mo</td>
                      <td>$29/mo (100 certs), $79/mo (500 certs), $149/mo (unlimited) · 14-day free trial</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            <section id="three-step-workflow" style={{ marginTop: "18px" }}>
              <h2 className="st-tool-h2">
                2. The 3-Step Exemption Certificate Workflow for Stripe Tax Teams
              </h2>
              <p>
                You do not need to rip out Stripe Billing or sign an enterprise contract with{" "}
                <Link href="/avalara-certcapture-alternative/">Avalara CertCapture</Link> to stay
                audit-ready. Most B2B SaaS teams under 500 exempt accounts run a clean three-step
                workflow alongside Stripe Tax:
              </p>
              <ol className="link-list" style={{ listStyle: "decimal" }}>
                <li>
                  <strong>Collect before flipping the exempt flag:</strong> When a buyer asks for
                  tax-exempt billing, send them a direct upload link from{" "}
                  <Link href="/">SaaSTaxCalc ECM</Link> before changing their Stripe status. Buyers
                  complete or upload their state form in under two minutes without creating a login.
                </li>
                <li>
                  <strong>Verify state-specific rules in good faith:</strong> Check that the
                  buyer&apos;s legal name matches your Stripe customer record, the state registration
                  number is present, the form type is accepted by that state, and the signature and
                  date are filled in. Then switch the customer to <code>exempt</code> in Stripe.
                </li>
                <li>
                  <strong>Automate renewals and keep an audit folder ready:</strong> Set
                  expiration dates—especially for annual certificates like{" "}
                  <Link href="/blog/florida-dr-13-annual-resale-certificate-2027/">
                    Florida Form DR-13
                  </Link>
                  —so reminders go out at 60, 30, and 7 days before expiry. If an auditor calls,
                  export a state-sorted ZIP in one click.
                </li>
              </ol>
            </section>

            <ManagedServiceBox contextNote="Already have dozens of exempt customers in Stripe Tax without verified PDFs on file? Hand off the audit review or monthly collection to our team." />

            <section id="forms-checklist" style={{ marginTop: "18px" }}>
              <h2 className="st-tool-h2">
                3. Key State Forms Stripe Tax B2B Sellers Need in 2027
              </h2>
              <ul className="link-list">
                <li>
                  <strong>California (SB 122 — effective Jan 1, 2027):</strong> Collect{" "}
                  <strong>Form CDTFA-230</strong> for resellers, a{" "}
                  <Link href="/california-sb-122-5m-direct-pay/">
                    Use Tax Direct Payment Exemption Certificate
                  </Link>{" "}
                  for enterprise buyers exceeding $5,000,000 in California digital receipts, and
                  documented Multiple Points of Use (MPU) seat allocations where applicable.
                </li>
                <li>
                  <strong>Colorado (HB 26-1223 — effective Jan 1, 2027):</strong> Collect{" "}
                  <strong>Form DR 5002</strong> for exempt entities/resellers, and store signed{" "}
                  <Link href="/colorado-negotiated-license-exemption/">
                    individually negotiated written software licenses
                  </Link>{" "}
                  separately from click-through Terms of Service accounts.
                </li>
                <li>
                  <strong>Florida (Annual December 31 Renewal):</strong> Every Florida reseller
                  receives a new <strong>Form DR-13</strong> each calendar year. Collect 2027
                  certificates before invoicing in January.
                </li>
                <li>
                  <strong>Multi-State &amp; Major B2B States:</strong> Use{" "}
                  <strong>SSTGB Form F0003</strong> across Streamlined Sales Tax states, the{" "}
                  <strong>MTC Uniform Resale Certificate</strong> where accepted,{" "}
                  <strong>Texas Form 01-339</strong>, and <strong>New York Form ST-120</strong>.
                </li>
              </ul>

              <p>
                Comparing Stripe Tax against full filing engines like Anrok, Kintsugi, or Numeral?
                Read our{" "}
                <Link href="/blog/anrok-vs-stripe-tax/">Anrok vs. Stripe Tax 2027 breakdown</Link>{" "}
                or our full{" "}
                <Link href="/best-saas-sales-tax-software/">
                  2027 SaaS Sales Tax Software comparison
                </Link>
                . Want to score your current certificate risk in two minutes? Take the{" "}
                <Link href="/readiness-check/">2027 Audit Readiness Check</Link>.
              </p>
            </section>

            <section id="stripe-faq" style={{ marginTop: "18px" }}>
              <h2 className="st-tool-h2">
                4. Frequently Asked Questions
              </h2>
              <div className="st-tool-faq-list">
                {STRIPE_CERT_FAQS.map((faq, idx) => (
                  <details key={faq.q} open={idx === 0} className="st-tool-faq-item">
                    <summary>{faq.q}</summary>
                    <div className="st-tool-faq-body">
                      <p>{faq.a}</p>
                    </div>
                  </details>
                ))}
              </div>
            </section>

            <p className="sources-note">
              <strong>Sources &amp; disclosure:</strong> Stripe Tax pricing and product behavior
              were checked against{" "}
              <a href="https://stripe.com/tax" target="_blank" rel="noopener noreferrer">
                Stripe Tax
              </a>{" "}
              documentation in December 2026. Official state references:{" "}
              <a href={OFFICIAL_SOURCES.cdtfaRates} target="_blank" rel="noopener noreferrer">
                California CDTFA
              </a>{" "}
              |{" "}
              <a href={OFFICIAL_SOURCES.coDr1002} target="_blank" rel="noopener noreferrer">
                Colorado DOR
              </a>
              . SaaSTaxCalc builds Exemption Certificate Management software and is not a CPA firm
              or legal advisor.
            </p>
          </div>
        </article>
      </div>
    </BrandPageShell>
  );
}
