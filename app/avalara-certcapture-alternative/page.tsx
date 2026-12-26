import type { Metadata } from "next";
import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import { SavingsCompareWidget } from "@/components/marketing/ReadinessCheckClient";
import { WaitlistTriggerButton } from "@/components/ecm/EcmWaitlistModal";
import EmailCapture from "@/components/marketing/EmailCapture";

export const metadata: Metadata = {
  title: {
    absolute: "Avalara CertCapture Pricing & Alternative (2027, from $29/mo)",
  },
  description:
    "Compare Avalara CertCapture quotes against a self-serve B2B SaaS alternative from $29/mo, with cost drivers and questions to ask before signing.",
  robots: {
    index: true,
    follow: true,
  },
  alternates: {
    canonical: "https://saastaxcalc.com/avalara-certcapture-alternative/",
  },
  openGraph: {
    type: "article",
    locale: "en_US",
    url: "https://saastaxcalc.com/avalara-certcapture-alternative/",
    siteName: "SaaSTaxCalc.com",
    title: "Avalara CertCapture Pricing & Alternative (2027, from $29/mo)",
    description:
      "Compare Avalara CertCapture quotes against a self-serve B2B SaaS alternative from $29/mo, with cost drivers and questions to ask before signing.",
    publishedTime: "2026-11-23",
    modifiedTime: "2026-11-23",
    images: [
      {
        url: "https://saastaxcalc.com/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Avalara CertCapture pricing and alternative — SaaSTaxCalc",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Avalara CertCapture Pricing & Alternative (2027, from $29/mo)",
    description:
      "Compare Avalara CertCapture quotes against a self-serve B2B SaaS alternative from $29/mo, with cost drivers and questions to ask before signing.",
    images: ["https://saastaxcalc.com/opengraph-image"],
  },
};

const FAQ_ITEMS = [
  {
    q: "1. Why is Avalara CertCapture so expensive for B2B SaaS companies?",
    a: "I did not find separate public pricing for Avalara CertCapture. Avalara publishes prices for other products, including its Core Compliance plans; those prices do not establish the price of an ECM or CertCapture agreement. Ask Avalara for a written quote covering your certificate volume, entities, integrations, implementation, contract term, and data-export rights. SaaSTaxCalc's published plans start at $29/month.",
  },
  {
    q: "2. Does SaaSTaxCalc work alongside Stripe Tax?",
    a: "Stripe Tax handles tax calculations and offers certificate tools in some products. Stripe Apps also include third-party certificate services; coverage and setup vary by app. SaaSTaxCalc provides a separate workflow to collect documents, extract details, and help your team review records before you update a customer's tax status.",
  },
  {
    q: "3. Does SaaSTaxCalc file my sales tax returns?",
    a: "No—and we’re upfront about that. SaaSTaxCalc focuses specifically on B2B Exemption Certificate Management and free 2027 CA/CO sales tax calculators. If you also need automated multi-state tax return filing, you can use SaaSTaxCalc alongside Stripe Tax filing partners or compare full filing engines in our Best SaaS Sales Tax Software (2027) guide.",
  },
  {
    q: "4. Which 2027 California & Colorado exemption documents can I store?",
    a: "You can collect, verify, and store California CDTFA-230 resale certificates, California SB 122 $5M Use Tax Direct Payment Permits (applied for using CDTFA-400-DP) and Direct-Pay Exemption Certificates, Multiple Points of Use (MPU) allocations, Colorado Form DR 5002 wholesale/entity exemption certificates, Colorado HB 26-1223 signed Negotiated License Agreements, New York ST-120, Texas 01-339, and Streamlined Sales Tax (SST Form F0003) / MTC multi-state resale certificates.",
  },
  {
    q: "5. Is there a free trial or long-term contract?",
    a: "Every plan includes a 14-day free trial ($0 charged today, cancel anytime before Day 14) so you can test 1-click buyer upload links and Audit ZIP exports with your own team first. After the trial, plans are $29/mo (Starter), $79/mo (Growth), or $149/mo (CPA / Firm)—month-to-month with no lock-in, or save 20% with annual billing.",
  },
  {
    q: "6. Can I import my existing customers and certificates from Avalara?",
    a: "Yes. You can bulk-import your exported customer spreadsheet (CSV) or certificate PDFs directly inside SaaSTaxCalc ECM in minutes, then send 1-click magic upload links to any customers whose certificates are missing or expiring soon.",
  },
  {
    q: "7. Can I invite my finance team, sales staff, or external CPA with role permissions?",
    a: "Yes. Every plan includes real team seats with role-based permissions—Starter ($29/mo) includes 2 seats, Growth ($79/mo) includes 5 seats, and CPA / Firm ($149/mo) includes up to 999 seats and multi-entity workspaces. You can assign four distinct roles: Owner / Admin (full control), Tax Reviewer (approve/reject certificates & export Audit ZIPs), Sales / AR Staff (add customers & send request emails), and CPA / Auditor (read-only access to records, audit trail, and Audit ZIP downloads).",
  },
  {
    q: "8. How much does Avalara CertCapture cost?",
    a: "Avalara does not publish a list price for CertCapture (sold inside Avalara ECM), so every figure comes from a sales-assisted quote. That quote is built from certificate volume, the number of legal entities and registrations, ERP or CRM connectors, implementation services, contract length and the renewal-uplift clause — which is why two similar companies can be quoted very differently. Ask for the per-certificate basis, whether connectors and implementation are included, the renewal cap, the termination notice period and your data-export rights in writing before signing. SaaSTaxCalc publishes its prices instead: $29, $79 and $149 per month, self-serve, with a 14-day free trial and a 7-day refund policy.",
  },
];

const COMPARISON_ROWS = [
  {
    feature: "Starting Price",
    st: "$29 / mo (transparent: $29, $79, $149/mo)",
    av: "Request a quote for ECM",
  },
  {
    feature: "Annual Billing Discount",
    st: "Annual discount on all plans (see Pricing)",
    av: "Ask for the term and renewal terms in your quote",
  },
  {
    feature: "Free Trial",
    st: "14-day self-serve free trial",
    av: "Confirm trial availability with Avalara",
  },
  {
    feature: "Contract Lock-In",
    st: "Month-to-month — cancel anytime",
    av: "Annual or multi-year contracts",
  },
  {
    feature: "Setup & Onboarding",
    st: "~10 minutes (self-serve)",
    av: "Varies by scope and integrations",
  },
  {
    feature: "Customer Upload UX",
    st: "1-click magic upload link (no customer login required)",
    av: "CertExpress buyer portal & enterprise campaign workflows",
  },
  {
    feature: "2027 CA SB 122 Support",
    st: "Native CDTFA-230 & $5M Direct-Pay Permit tracking",
    av: "Confirm current support with Avalara",
  },
  {
    feature: "2027 CO HB 26-1223 Support",
    st: "Tracks DR 5002 & Negotiated MSA Audit Packs",
    av: "Confirm current support with Avalara",
  },
  {
    feature: "Expiration Alerts & Audit ZIP",
    st: "Included on all plans",
    av: "Confirm inclusion by plan",
  },
  {
    feature: "Best For",
    st: "B2B SaaS, Stripe Tax & Chargebee teams ($500K–$25M ARR)",
    av: "Large multi-entity retail/manufacturing on SAP or Oracle",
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
          name: "Exemption Certificate Management",
          item: "https://saastaxcalc.com/exemptions/",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Avalara CertCapture Alternative",
          item: "https://saastaxcalc.com/avalara-certcapture-alternative/",
        },
      ],
    },
    {
      "@type": "SoftwareApplication",
      name: "SaaSTaxCalc Exemption Certificate Management",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: "https://saastaxcalc.com/exemptions/",
      dateModified: "2026-11-23",
      description:
        "Self-serve Avalara CertCapture alternative for B2B SaaS teams. Collect and store CDTFA-230 resale certs, $5M direct-pay permits, and CO negotiated MSAs.",
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "USD",
        lowPrice: "29",
        highPrice: "149",
        offerCount: "3",
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "Why is Avalara CertCapture so expensive for B2B SaaS companies?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Avalara ECM pricing and terms depend on the quote and services selected. SaaSTaxCalc provides a focused, self-serve certificate collection, expiration tracking, and Audit ZIP workflow starting at $29/month ($279/year annually).",
          },
        },
        {
          "@type": "Question",
          name: "Does SaaSTaxCalc work alongside Stripe Tax?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Stripe Tax handles tax calculations and offers certificate tools in some products. Stripe Apps also include third-party certificate services; coverage and setup vary by app. SaaSTaxCalc provides a separate workflow to collect documents, extract details, and help your team review records before you update a customer's tax status.",
          },
        },
        {
          "@type": "Question",
          name: "Does SaaSTaxCalc file my sales tax returns?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. SaaSTaxCalc focuses specifically on B2B Exemption Certificate Management and free 2027 CA/CO sales tax calculators. You can use it alongside Stripe Tax filing partners or dedicated filing engines.",
          },
        },
        {
          "@type": "Question",
          name: "Which 2027 California & Colorado exemption documents can I store?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "You can collect, verify, and store California CDTFA-230 resale certificates, California SB 122 $5M Use Tax Direct Payment Permits (applied for using CDTFA-400-DP) and Direct-Pay Exemption Certificates, Multiple Points of Use (MPU) allocations, Colorado Form DR 5002 wholesale/entity exemption certificates, Colorado HB 26-1223 signed Negotiated License Agreements, New York ST-120, Texas 01-339, and Streamlined Sales Tax (SST Form F0003) / MTC multi-state resale certificates.",
          },
        },
        {
          "@type": "Question",
          name: "Is there a free trial or long-term contract?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Every plan includes a 14-day free trial ($0 charged today, cancel anytime before Day 14). After the trial, plans are $29/mo (Starter), $79/mo (Growth), or $149/mo (CPA / Firm)—month-to-month with no lock-in, or save 20% with annual billing.",
          },
        },
        {
          "@type": "Question",
          name: "Can I import my existing customers and certificates from Avalara?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. You can bulk-import your exported customer CSV or certificate PDFs directly inside SaaSTaxCalc ECM in minutes, then send 1-click magic upload links to any customers whose certificates are missing or expiring soon.",
          },
        },
        {
          "@type": "Question",
          name: "Can I invite my finance team, sales staff, or external CPA with role permissions?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Every plan includes real team seats with role-based permissions: Starter ($29/mo) includes 2 seats, Growth ($79/mo) includes 5 seats, and CPA / Firm ($149/mo) includes up to 999 seats and multi-entity workspaces. Four roles are supported: Owner / Admin, Tax Reviewer, Sales / AR Staff, and CPA / Auditor (Read-Only).",
          },
        },
      ],
    },
  ],
};

export default function AvalaraCertCaptureAlternativePage() {
  return (
    <BrandPageShell compactMain hideKicker>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />

      <article className="avc-article">
        <nav className="avc-crumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          <span>/</span>
          <Link href="/">Exemption Certificate Management</Link>
          <span>/</span>
          <strong>Avalara CertCapture Alternative</strong>
        </nav>

        <header className="avc-hero">
          <p className="avc-byline">
            Updated November 23, 2026 · Comparison by SaaSTaxCalc ·{" "}
            <Link href="/about/">Data Sources &amp; Methodology →</Link>
          </p>

          <h1 className="avc-h1">Avalara CertCapture Pricing &amp; Alternative for B2B SaaS (2027)</h1>
          <p className="avc-sublead">
            Compare AvaTax CertCapture, Avalara ECM, and CertExpress workflows against a self-serve B2B SaaS alternative with published pricing.
          </p>
          <p className="avc-p">
            If you run finance or RevOps at a B2B SaaS company, Avalara&apos;s exemption certificate suite appears under several names across older contracts and renewals—most commonly <strong>AvaTax CertCapture</strong>, <strong>Avalara ECM</strong> (Exemption Certificate Management), and its buyer-facing form portal <strong>CertExpress</strong>. Request a current written quote and compare its scope, term, support, and integrations with what your team actually uses.
          </p>
          <p className="avc-p">
            SaaSTaxCalc Exemption Certificate Management (ECM) is the lightweight, self-serve
            alternative built specifically for B2B SaaS and Stripe Tax teams preparing for 2027
            California SB 122 and Colorado HB 26-1223 compliance—starting at{" "}
            <strong>$29/month</strong> with a <strong>14-day free trial</strong> and zero multi-year
            lock-in.
          </p>

          <div className="avc-cta-row">
            <Link href="https://app.saastaxcalc.com/signup/" className="avc-btn-primary">
              Start Your 14-Day Free Trial →
            </Link>
            <Link href="/" className="avc-btn-outline">
              Explore Full ECM Features →
            </Link>
          </div>
        </header>

        <p className="avc-p"><strong>Illustrative estimate:</strong> The competitor price and renewal increase below are assumptions, not an Avalara quote or typical market pricing. Enter your own written quote for a useful comparison.</p>
        <SavingsCompareWidget />

        <EmailCapture
          variant="panel"
          source="landing:avalara-alternative"
          idPrefix="avc-top"
          eyebrow="Free checklist · no sales call"
          heading="Get the 2027 exemption-certificate checklist"
          body="Six deadline items to clear before your January invoices, the 50-state certificate guide, and the migration checklist for teams leaving CertCapture. No card, no demo."
          cta="Send me the checklist"
        />

        <section className="avc-section">
          <h2 className="avc-h2">Why B2B SaaS Teams Are Switching Away From Avalara CertCapture</h2>
          <p className="avc-p">
            The right choice depends on your certificate volume, existing systems and support needs:
          </p>
          <div className="avc-reasons-grid">
            <div className="avc-reason-card"><h3>Compare the full cost</h3><p>Ask for a written quote covering certificate volume, integrations, onboarding, renewals and export rights.</p></div>
            <div className="avc-reason-card"><h3>Match the workflow to your team</h3><p>Consider whether you need a standalone certificate workflow or a broader tax platform with additional integrations and services.</p></div>
            <div className="avc-reason-card"><h3>Review new tax rules</h3><p>Confirm how each product handles your California and Colorado documents and any applicable local rules.</p></div>
          </div>
        </section>

        <section className="avc-section">
          <h2 className="avc-h2">
            Side-by-Side Comparison: SaaSTaxCalc ECM vs. AvaTax CertCapture / Avalara ECM (2027)
          </h2>
          <div className="avc-table-wrap">
            <table className="avc-table">
              <thead>
                <tr>
                  <th>Feature</th>
                  <th className="avc-col-st">SaaSTaxCalc ECM</th>
                  <th>AvaTax CertCapture (Avalara ECM)</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="avc-col-feat">{row.feature}</td>
                    <td className="avc-col-st">{row.st}</td>
                    <td>{row.av}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="avc-section">
          <h2 className="avc-h2">AvaTax CertCapture &amp; Avalara ECM Pricing: Why There Is No Price List</h2>
          <p className="avc-p">
            If you are searching for AvaTax CertCapture or Avalara ECM pricing, the honest answer is that
            Avalara does not publish a rate card. Whether your contract refers to CertCapture, Avalara ECM,
            or buyer collection through CertExpress, there is no self-serve checkout — you request a quote and a
            sales-assisted process follows. That is the single biggest reason teams arrive here
            after a renewal call.
          </p>
          <p className="avc-p">
            Because no list price exists, the same product can be quoted at very different
            amounts to two companies of similar size. The quote is assembled from variables you
            often cannot see up front:
          </p>
          <div className="avc-table-wrap">
            <table className="avc-table">
              <thead>
                <tr>
                  <th>Cost driver in an Avalara quote</th>
                  <th>Why it is hard to predict</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Certificate volume</td>
                  <td>Priced on active certificates or transaction volume — a number that grows on its own as you add customers.</td>
                </tr>
                <tr>
                  <td>Entities and registrations</td>
                  <td>Each legal entity and registration jurisdiction can widen the scope of the agreement.</td>
                </tr>
                <tr>
                  <td>ERP / CRM connectors</td>
                  <td>NetSuite, SAP and Salesforce integrations are typically scoped separately from the base subscription.</td>
                </tr>
                <tr>
                  <td>Implementation and onboarding</td>
                  <td>Frequently a separate professional-services line, quoted per project rather than per month.</td>
                </tr>
                <tr>
                  <td>Contract length and renewal uplift</td>
                  <td>Multi-year commitments can lower year one and raise the renewal; the uplift clause is where budgets break.</td>
                </tr>
              </tbody>
            </table>
          </div>

          <p className="avc-p">
            <strong>What to ask for in writing before you sign an Avalara quote.</strong> These six
            questions turn an opaque quote into something you can compare against any alternative:
          </p>
          <ol className="avc-p" style={{ paddingLeft: "20px", margin: "0 0 14px" }}>
            <li>Is the price per certificate, per transaction, or a flat annual fee — and what exactly counts as an “active” certificate?</li>
            <li>Is implementation, data migration and buyer-portal setup included, or quoted separately?</li>
            <li>Are the ERP / CRM / billing connectors included, or priced per connector?</li>
            <li>What is the renewal uplift cap, in writing, for years two and three?</li>
            <li>What notice period do I need to give to leave, and can I shorten the term?</li>
            <li>On termination, do I receive every signed certificate PDF back in a usable format, or only a report?</li>
          </ol>

          <p className="avc-p">
            SaaSTaxCalc takes the opposite approach: every plan is published, bought on the site
            in minutes, and cancellable month to month —{" "}
            <strong>Starter $29/mo</strong> (100 active certificates, 2 seats),{" "}
            <strong>Growth $79/mo</strong> (500 certificates, 5 seats),{" "}
            <strong>CPA / Firm $149/mo</strong> (up to 999,999 certificates and 999 seats). Every plan
            includes a <strong>14-day free trial</strong> with no card and a 7-day refund policy.
          </p>
          <p className="avc-p">
            You can see the full breakdown on the{" "}
            <Link href="/">Exemption Certificate Manager page</Link>, test the product
            without an account in the <Link href="/try/">live sandbox</Link>, or start the{" "}
            <Link href="https://app.saastaxcalc.com/signup/?plan=starter">14-day trial</Link>.
          </p>
        </section>

        <section className="avc-section">
          <h2 className="avc-h2">Transparent Pricing — No Sales Calls, No Renewal Traps</h2>
          <p className="avc-p">
            Every SaaSTaxCalc ECM plan starts with a 14-day free trial and lets you{" "}
            <Link href="/pricing/">save 20% with annual billing</Link>—with zero surprise renewal hikes:
          </p>

          <div className="avc-pricing-grid">
            <div className="avc-price-card">
              <div className="avc-price-top">
                <h3>Starter</h3>
                <div className="avc-price-num">
                  $29<span>/mo</span>
                </div>
                <div className="avc-price-yr"><Link href="/pricing/">Save 20% annually</Link> ($279/yr)</div>
              </div>
              <p>
                <strong>Up to 100 active certificates · 2 team seats.</strong> Built for growing
                B2B SaaS teams collecting California CDTFA-230, Colorado DR 5002, and multi-state
                resale certificates.
              </p>
              <Link href="https://app.saastaxcalc.com/signup/?plan=starter" className="avc-btn-outline avc-full">
                Start 14-Day Free Trial →
              </Link>
            </div>

            <div className="avc-price-card popular">
              <div className="avc-price-top">
                <div className="avc-pop-row">
                  <h3>Growth</h3>
                  <span className="avc-pop-tag">Most Popular</span>
                </div>
                <div className="avc-price-num">
                  $79<span>/mo</span>
                </div>
                <div className="avc-price-yr"><Link href="/pricing/">Save 20% annually</Link> ($749/yr)</div>
              </div>
              <p>
                <strong>Up to 500 active certificates · 5 team seats.</strong> Ideal for scaling
                B2B SaaS teams needing automated 60/30/7-day renewal reminders, $5M Direct-Pay
                tracking, and negotiated MSA archiving.
              </p>
              <Link href="https://app.saastaxcalc.com/signup/?plan=growth" className="avc-btn-primary avc-full">
                Start 14-Day Free Trial →
              </Link>
            </div>

            <div className="avc-price-card">
              <div className="avc-price-top">
                <h3>CPA / Firm</h3>
                <div className="avc-price-num">
                  $149<span>/mo</span>
                </div>
                <div className="avc-price-yr"><Link href="/pricing/">Save 20% annually</Link> ($1,429/yr)</div>
              </div>
              <p>
                <strong>Up to 999,999 active certificates · 999 seats and entities.</strong> Designed for
                high-volume B2B SaaS teams and CPA firms managing multiple entities and 1-click
                audit-ready ZIP exports.
              </p>
              <Link href="https://app.saastaxcalc.com/signup/?plan=firm" className="avc-btn-outline avc-full">
                Start 14-Day Free Trial →
              </Link>
            </div>
          </div>
        </section>

        <section className="avc-section">
          <h2 className="avc-h2">Honest Verdict: When Avalara Makes Sense vs. When SaaSTaxCalc Wins</h2>
          <p className="avc-p">
            We believe in being straightforward so you don&apos;t buy the wrong tool:
          </p>
          <div className="avc-verdict-grid">
            <div className="avc-verdict-card">
              <h3>Choose Avalara CertCapture If:</h3>
              <ul>
                <li>
                  You are a large enterprise running SAP, Oracle, or complex multi-entity NetSuite
                  manufacturing/wholesale operations with tens of thousands of physical SKUs.
                </li>
                <li>
                  You want one monolithic vendor handling both 50-state tax return filing/remittance
                  and enterprise ERP certificate sync—and want to compare a full-suite quote.
                </li>
              </ul>
            </div>
            <div className="avc-verdict-card highlight">
              <h3>Choose SaaSTaxCalc ECM If:</h3>
              <ul>
                <li>
                  You are a B2B SaaS company using Stripe Tax, Chargebee, or Paddle and simply need a
                  fast, audit-ready system to collect, verify, and store signed exemption certificates.
                </li>
                <li>
                  You need a focused way to manage exemption documentation alongside your billing system.
                </li>
                <li>
                  You want transparent $29–$149/mo pricing, a 14-day self-serve trial, and zero
                  multi-year contracts ahead of January 1, 2027.
                </li>
              </ul>
            </div>
          </div>
          <p className="avc-note-link">
            Still comparing full tax calculation and filing engines? See our comparison
            of the <Link href="/best-saas-sales-tax-software/">Best SaaS Sales Tax Software for 2027</Link>,
            check{" "}
            <Link href="/blog/anrok-vs-stripe-tax/">
              Anrok vs Stripe Tax pricing, overages, and filing costs
            </Link>
            , or read our{" "}
            <Link href="/blog/florida-dr-13-annual-resale-certificate-2027/">
              Florida 2027 Annual Resale Certificate (Form DR-13) Guide
            </Link>{" "}
            for annual December 31 renewal rules.
          </p>
        </section>

        <section className="avc-section">
          <h2 className="avc-h2">How to Move Certificates from Avalara</h2>
          <p className="avc-p">
            Moving your exemption certificates doesn&apos;t require a 6-week migration project:
          </p>
          <div className="avc-steps-grid">
            <div className="avc-step-card">
              <span className="avc-step-num">1</span>
              <h3>Export Your Existing PDFs</h3>
              <p>
                Download your current active exemption certificate PDFs and customer list (CSV) from
                AvaTax CertCapture / Avalara ECM before your renewal notice window closes.
              </p>
            </div>
            <div className="avc-step-card">
              <span className="avc-step-num">2</span>
              <h3>Upload Into SaaSTaxCalc ECM</h3>
              <p>
                Bulk-upload your active certificates during your 14-day free trial and tag each
                customer by state, exemption type (CDTFA-230, MTC, $5M Direct-Pay, CO Negotiated
                MSA), and expiration date.
              </p>
            </div>
            <div className="avc-step-card">
              <span className="avc-step-num">3</span>
              <h3>Replace CertExpress Links Automatically</h3>
              <p>
                Swap CertExpress portal requests for 1-click magic upload links for any California or
                Colorado B2B customers missing 2027 documentation—no account creation or password
                required on their end.
              </p>
            </div>
          </div>
        </section>

        <EmailCapture
          variant="panel"
          source="landing:avalara-alternative:pre-faq"
          idPrefix="avc-faq"
          eyebrow="Before you decide"
          heading="Still comparing? Take the checklist with you"
          body="One email with the six 2027 deadlines, the certificate guide, and the data to check for every certificate you hold today, so any tool you pick starts from the same list."
          cta="Email me the checklist"
        />

        <section className="avc-section">
          <h2 className="avc-h2">Frequently Asked Questions</h2>
          <div className="avc-faq-list">
            {FAQ_ITEMS.map((item, idx) => (
              <details key={item.q} open={idx === 0} className="avc-faq-item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>

        <footer className="avc-verify-box">
          <div className="avc-verify-title">Data &amp; Sources Note</div>
          <div>
            <strong>Maintained by:</strong> SaaSTaxCalc (
            <Link href="/about/">About &amp; Data Methodology</Link>) ·{" "}
            <strong>Last updated:</strong> November 23, 2026
          </div>
          <div>
            <strong>Primary tax references:</strong>{" "}
            <a
              href="https://cdtfa.ca.gov/taxes-and-fees/rates.aspx"
              target="_blank"
              rel="noopener noreferrer"
            >
              CDTFA Resale &amp; Direct-Pay Rules
            </a>{" "}
            ·{" "}
            <a
              href="https://tax.colorado.gov/DR1002"
              target="_blank"
              rel="noopener noreferrer"
            >
              Colorado DOR DR 1002 rates
            </a>
          </div>
          <p className="avc-verify-disc">
            Disclaimer: Comparison reflects publicly reported enterprise renewal structures and
            SaaSTaxCalc&apos;s published 2026–2027 pricing. SaaSTaxCalc is a software tool, not a CPA
            firm or legal advisor.
          </p>
        </footer>
      </article>
    </BrandPageShell>
  );
}
