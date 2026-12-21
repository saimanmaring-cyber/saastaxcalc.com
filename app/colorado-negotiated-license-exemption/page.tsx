import type { Metadata } from "next";
import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import CoExemptionTester from "@/components/tax/CoExemptionTester";
import EmailCapture from "@/components/marketing/EmailCapture";
import { OFFICIAL_SOURCES } from "@/lib/tax/taxData";

export const metadata: Metadata = {
  title: { absolute: "CO HB 26-1223 Negotiated License Exemption Test (2027)" },
  description:
    "Test if your B2B SaaS contract qualifies for Colorado's HB 26-1223 negotiated license exemption in 2027. Includes home-rule city traps & audit checklist.",
  alternates: {
    canonical: "/colorado-negotiated-license-exemption/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://saastaxcalc.com/colorado-negotiated-license-exemption/",
    siteName: "SaaSTaxCalc.com",
    title: { absolute: "CO HB 26-1223 Negotiated License Exemption Test (2027)" },
    description:
      "Test if your B2B SaaS contract qualifies for Colorado's HB 26-1223 negotiated license exemption in 2027. Includes home-rule city traps & audit checklist.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 675,
        alt: "Colorado HB 26-1223 Negotiated License Exemption Test (2027)",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: { absolute: "CO HB 26-1223 Negotiated License Exemption Test (2027)" },
    description:
      "Test if your B2B SaaS contract qualifies for Colorado's HB 26-1223 negotiated license exemption in 2027. Includes home-rule city traps & audit checklist.",
    images: ["/og-image.png"],
  },
};

const CO_EXEMPTION_FAQS = [
  {
    q: "1. Are all B2B SaaS sales exempt in Colorado under HB 26-1223?",
    a: "No. Starting January 1, 2027, Colorado generally taxes computer software under state-administered rules regardless of delivery method, subject to statutory exemptions. Qualifying software developed for a particular user or governed by a negotiated license agreement may qualify for a state-level exclusion. Local treatment can differ, and a short questionnaire does not establish eligibility.",
  },
  {
    q: "2. Does an e-signature (DocuSign) count as a 'signed' license agreement?",
    a: "An electronic signature may satisfy a signature requirement when it is attributable to an authorized representative and meets applicable law. That does not establish that the license terms were individually negotiated or that the agreement meets the Colorado exemption requirements.",
  },
  {
    q: "3. What if a customer signs our standard MSA without requesting a single redline?",
    a: "Signing an unmodified standard template carries audit risk because there is no evidence of individual negotiation. Consult your SALT advisor before classifying an unredlined standard contract as exempt.",
  },
  {
    q: "4. Does the negotiated license exemption automatically apply in Denver and Boulder?",
    a: "Not automatically. Colorado home-rule status does not by itself tell you whether a city self-collects, participates in SUTS, or follows the state software exemption. Check the current DR 1002, SUTS participation list, and municipal guidance for the purchaser's address.",
  },
  {
    q: "5. How much is Colorado's state sales tax rate vs. combined city rates?",
    a: "Colorado's state base rate is 2.90%. Local combined rates vary by address, county, special district, and home-rule city. Check current Colorado rate resources and any applicable city's rules for the destination address.",
  },
  {
    q: "6. Does California SB 122 have a negotiated license exemption like Colorado?",
    a: "California SB 122 does not create Colorado's negotiated-license exclusion. A separate California threshold rule can make the purchaser responsible for use tax on the transaction that crosses $5,000,000 when statutory conditions are met. Review CDTFA guidance, including insurer and certificate rules.",
  },
  {
    q: "7. What is Colorado's economic nexus threshold for 2027?",
    a: "Remote sellers trigger Colorado economic nexus when total Colorado retail sales exceed $100,000 in the current or preceding calendar year. All retail sales count toward this threshold.",
  },
  {
    q: "8. Should we report exempt negotiated SaaS sales on our Colorado returns?",
    a: "Yes—once registered in Colorado, you typically report total Colorado gross receipts and claim the documented exemption deduction rather than omitting the revenue altogether.",
  },
  {
    q: "9. Are mobile apps included under Colorado HB 26-1223?",
    a: "Yes. HB 26-1223 explicitly brings downloaded software, remotely accessed SaaS, and mobile applications into Colorado's sales tax base starting January 1, 2027.",
  },
  {
    q: "10. Where can I review selected Colorado city rate examples?",
    a: "Use the calculator for selected city examples only. It does not look up a street address or cover every jurisdiction. Confirm the destination address with current Colorado Department of Revenue resources and any applicable home-rule city.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: "https://saastaxcalc.com/",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Colorado",
          item: "https://saastaxcalc.com/colorado-saas-sales-tax-calculator/",
        },
        {
          "@type": "ListItem",
          position: 3,
          name: "Negotiated License Exemption",
          item: "https://saastaxcalc.com/colorado-negotiated-license-exemption/",
        },
      ],
    },
    {
      "@type": "SoftwareApplication",
      name: "Colorado Negotiated License Exemption Test (2027)",
      applicationCategory: "FinanceApplication",
      operatingSystem: "Web",
      url: "https://saastaxcalc.com/colorado-negotiated-license-exemption/",
      dateModified: "2026-11-22",
      featureList: [
        "HB 26-1223 Negotiated License Exemption Test",
        "Click-Through ToS vs. Negotiated MSA Matrix",
        "Colorado Home-Rule & Audit-Defense Guide",
      ],
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    },
    {
      "@type": "FAQPage",
      mainEntity: CO_EXEMPTION_FAQS.map((faq) => ({
        "@type": "Question",
        name: faq.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.a,
        },
      })),
    },
  ],
};

export default function ColoradoExemptionPage() {
  return (
    <BrandPageShell compactMain hideKicker>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="st-tool-page">
        <nav aria-label="Breadcrumb" className="st-tool-crumb">
          <Link href="/">Home</Link>
          <span className="st-tool-crumb-sep">&rsaquo;</span>
          <Link href="/colorado-saas-sales-tax-calculator/">Colorado</Link>
          <span className="st-tool-crumb-sep">&rsaquo;</span>
          <span className="st-tool-crumb-cur">Negotiated License Exemption</span>
        </nav>

        <header className="st-tool-hero">
          <div className="st-tool-hero-meta">
            <span className="st-tool-badge">CO HB 26-1223 · Jan 1, 2027</span>
            <span>Interactive contract screen + home-rule audit guide</span>
          </div>
          <h1 className="st-tool-title">
            CO HB 26-1223 Negotiated License Exemption Test (2027)
          </h1>
          <p className="st-tool-sub">
            Evaluate whether your B2B SaaS agreement is taxable click-through
            software or qualifies for exemption under Colorado HB 26-1223&apos;s
            individually negotiated, signed license rules effective January 1,
            2027.
          </p>
        </header>

        <div id="tester">
          <CoExemptionTester />
        </div>

        <section className="st-tool-card">
          <div className="st-tool-card-head">
            <h2 className="st-tool-card-title">
              2027 Guide: Colorado HB 26-1223 Negotiated License Exemption
            </h2>
            <span className="st-tool-card-meta">
              Effective Jan 1, 2027 · CO HB 26-1223
            </span>
          </div>

          <div className="st-tool-body">
            <details className="st-tool-toc">
              <summary>
                <span>Table of Contents</span>
                <span className="st-tool-toc-pill">11 sections</span>
              </summary>
              <ul className="st-tool-toc-list">
                <li><a href="#co-overview">1. Overview &amp; Statutory Shift</a></li>
                <li><a href="#co-contract-matrix">2. 4-Tier Software &amp; Contract Taxability Matrix</a></li>
                <li><a href="#co-click-vs-msa">3. Click-Through ToS vs. Negotiated MSA</a></li>
                <li><a href="#co-home-rule">4. The Home-Rule Trap: Denver, Boulder &amp; Other Municipalities</a></li>
                <li><a href="#co-savings-table">5. Worked Dollar Impact Across Major CO Cities</a></li>
                <li><a href="#co-nexus-interaction">6. Interaction With the $100,000 CO Nexus Rule</a></li>
                <li><a href="#co-legal-playbook">7. Steps for Legal &amp; RevOps Teams</a></li>
                <li><a href="#co-billing-setup">8. Billing, CPQ &amp; Tax Engine Configuration</a></li>
                <li><a href="#co-edge-cases">9. Common Audit Traps &amp; Gray-Area Scenarios</a></li>
                <li><a href="#co-audit-pack">10. Colorado DOR Audit-Defense Evidence Pack</a></li>
                <li><a href="#co-faq">11. Frequently Asked Questions (10 Detailed Q&amp;As)</a></li>
              </ul>
            </details>

            <h3 id="co-overview">1. Overview &amp; Statutory Shift</h3>
            <p>
              On <strong>June 4, 2026</strong>, Colorado enacted{" "}
              <strong>House Bill 26-1223 (HB 26-1223)</strong>, changing software
              and cloud subscription taxation across the state beginning{" "}
              <strong>January 1, 2027</strong>. Under HB 26-1223, Colorado&apos;s{" "}
              <strong>2.90% state sales tax</strong> extends to standardized
              downloaded software, remotely accessed Software-as-a-Service (SaaS),
              and mobile applications (
              <a
                href={OFFICIAL_SOURCES.rskCo}
                target="_blank"
                rel="noopener noreferrer"
              >
                RSK Advisors HB 26-1223 Brief
              </a>
              ;{" "}
              <a
                href={OFFICIAL_SOURCES.salesTaxCo}
                target="_blank"
                rel="noopener noreferrer"
              >
                Sales.tax Colorado 2027 Update
              </a>
              ).
            </p>
            <div className="st-tool-callout">
              <div className="st-tool-callout-head">
                Status of CDOR guidance (as of this audit)
              </div>
              <div className="st-tool-callout-body">
                <p>
                  HB 26-1223 was signed June 4, 2026 and takes effect January 1,
                  2027. The Colorado Department of Revenue has published only{" "}
                  <em>&ldquo;general transitional guidance&rdquo;</em> and states
                  on its{" "}
                  <a
                    href="https://tax.colorado.gov/changes-taxability-computer-software"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Changes to Taxability of Computer Software
                  </a>{" "}
                  page that it &ldquo;continues to formulate rules regarding
                  computer software.&rdquo; No final rule existed when this page
                  was last checked. Treat the test above as an application of the
                  statute as written, not as settled departmental policy, and
                  re-check before you rely on it for a filing position.
                </p>
              </div>
            </div>
            <p>
              However, unlike states with blanket software tax rules, Colorado
              embedded a statutory exemption specifically designed to protect
              enterprise software licensing:{" "}
              <strong>
                software governed by an individually negotiated, signed license
                agreement
              </strong>{" "}
              is excluded from state sales tax. In addition,{" "}
              <strong>custom software created for a particular user</strong>{" "}
              remains fully exempt.
            </p>
            <p>
              For B2B SaaS companies selling into high-rate Colorado metros like
              Denver, Boulder, Colorado Springs, Aurora, or Fort Collins, this
              single distinction creates massive economic stakes. On a $250,000
              enterprise agreement, the difference between taxable click-through
              terms and an exempt negotiated license can exceed{" "}
              <strong>$22,800 per year</strong> in combined state and local taxes.
              Understanding exactly what constitutes an &ldquo;individually
              negotiated, signed license&rdquo; under HB 26-1223—and how to avoid
              the home-rule city audit trap—is essential for every SaaS finance,
              legal, and RevOps team entering 2027.
            </p>

            <h3 id="co-contract-matrix">
              2. 4-Tier Software &amp; Contract Taxability Matrix
            </h3>
            <p>
              Colorado HB 26-1223 groups software agreements into four distinct
              tiers based on standardized availability and the level of legal
              negotiation:
            </p>
            <div className="st-tool-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Contract / Delivery Tier</th>
                    <th>Contract Characteristics</th>
                    <th>2027 CO HB 26-1223 Status</th>
                    <th>Audit Vulnerability Level</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>Tier 1: Standard Online Click-Through / Shrink-Wrap</strong>
                    </td>
                    <td>
                      Customer checks &ldquo;I Agree&rdquo; on a web checkout form or
                      clicks through standard public Terms of Service (ToS)
                    </td>
                    <td>
                      <strong>Taxable</strong> (2.90% state + local/district)
                    </td>
                    <td>Low (Clear statutory taxability)</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>
                        Tier 2: Standard Order Form Cross-Referencing Web ToS
                      </strong>
                    </td>
                    <td>
                      Customer signs an Order Form for custom pricing or seats, but
                      the terms cross-reference standard public online Terms of
                      Service
                    </td>
                    <td>
                      <strong>Generally Taxable</strong> (unless substantive terms
                      negotiated)
                    </td>
                    <td>
                      <strong>Very High</strong> if treated as exempt without real
                      license negotiation
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <strong>
                        Tier 3: Individually Negotiated, Signed License / MSA
                      </strong>
                    </td>
                    <td>
                      Both legal teams redline and mutually execute a bespoke Master
                      Subscription Agreement / software license
                    </td>
                    <td>
                      <strong>Exempt at state level</strong> (verify home-rule cities)
                    </td>
                    <td>Low-Moderate (if redlines &amp; signed MSA archived)</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Tier 4: Bespoke Custom Software</strong>
                    </td>
                    <td>
                      Software designed and coded specifically for one particular
                      user under a custom Statement of Work (SOW)
                    </td>
                    <td>
                      <strong>Exempt</strong>
                    </td>
                    <td>Low (if SOW &amp; custom deliverables documented)</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3 id="co-click-vs-msa">
              3. Click-Through ToS vs. Individually Negotiated License
            </h3>
            <p>
              Why does Colorado treat a click-through subscription differently from
              an individually negotiated, signed license? Historically, Colorado
              taxability focused on whether software was &ldquo;prewritten&rdquo;
              mass-market standardized software offered on identical take-it-or-leave-it
              terms versus a tailored, negotiated legal license. Under HB 26-1223,
              standard click-through Terms of Service—whether accepted by an
              individual consumer or a 500-person corporation—fall squarely inside
              taxable prewritten SaaS.
            </p>
            <p>
              To credibly document an <strong>individually negotiated, signed license</strong>{" "}
              (Tier 3), tax practitioners generally look for four concrete signals
              working together:
            </p>
            <ul className="link-list">
              <li>
                <strong>Substantive legal negotiation:</strong> Actual back-and-forth
                redlines on substantive license provisions—such as grant of license
                scope, indemnification, limitation of liability, data-security/DPA
                addenda, service-level agreements (SLAs), or termination rights—not
                just changing a seat count or applying a 15% sales discount.
              </li>
              <li>
                <strong>Mutual execution:</strong> Signatures from authorized
                representatives of <em>both</em> the SaaS vendor and the Colorado
                customer (wet ink or verified e-signature such as DocuSign/Adobe Sign
                with full audit certificates).
              </li>
              <li>
                <strong>Standalone executed license terms:</strong> The negotiated
                license terms are incorporated directly into the signed MSA/license
                agreement rather than merely cross-referencing a mutable public web
                URL that applies identically to every self-serve customer.
              </li>
              <li>
                <strong>Contemporaneous paper trail:</strong> Saved Word redlines,
                legal review emails, and executed PDFs tied to the customer&apos;s
                billing ID at the time the contract was signed—not reconstructed
                years later during an audit.
              </li>
            </ul>

            <h3 id="co-home-rule">
              4. The Home-Rule Trap: Denver, Boulder, Colorado Springs &amp; Other
              Cities
            </h3>
            <p>
              This is the single most overlooked compliance trap in Colorado SaaS
              taxation. Even if your enterprise agreement clearly qualifies for the
              individually negotiated license exemption from Colorado&apos;s{" "}
              <strong>2.90% state sales tax</strong>, self-collecting home-rule
              municipalities may have local rules that
              write, interpret, and enforce their own local sales tax ordinances
              independently of the Colorado Department of Revenue.
            </p>
            <div className="st-tool-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Colorado city</th>
                    <th>State rate</th>
                    <th>Local rate</th>
                    <th>Current combined rate</th>
                    <th>Local tax check</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <Link href="/colorado/denver/">Denver</Link>
                    </td>
                    <td>2.90%</td>
                    <td>Address-specific</td>
                    <td>Use official address lookup</td>
                    <td>Confirm with DOR and Denver</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/colorado/boulder/">Boulder</Link>
                    </td>
                    <td>2.90%</td>
                    <td>Address-specific</td>
                    <td>Use official address lookup</td>
                    <td>Confirm with DOR and Boulder</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/colorado/colorado-springs/">
                        Colorado Springs
                      </Link>
                    </td>
                    <td>2.90%</td>
                    <td>Address-specific</td>
                    <td>Use official address lookup</td>
                    <td>Confirm with DOR and Colorado Springs</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/colorado/aurora/">Aurora</Link>
                    </td>
                    <td>2.90%</td>
                    <td>Address-specific</td>
                    <td>Use official address lookup</td>
                    <td>Confirm with DOR and Aurora</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="sources-note">
              Combined rates can vary by street address, county, special district, and local jurisdiction. This page does not publish current address-specific rates; verify the purchaser&apos;s location and tax treatment with the relevant authorities. See current Aurora boundaries and applicable rates directly. Use our{" "}
              <Link href="/colorado-saas-sales-tax-calculator/">
                Colorado SaaS Sales Tax Calculator
              </Link>.
            </p>
            <p>
              <strong>Bottom line on home-rule cities:</strong> Never assume that a
              state-level exemption automatically wipes out 100% of local municipal
              tax in Denver or Boulder. Always verify local home-rule alignment with
              a State and Local Tax (SALT) advisor before turning off local tax
              collection on six-figure Colorado deals.
            </p>

            <h3 id="co-savings-table">
              5. Checking city rates before estimating tax
            </h3>
            <p>
              This table is a rate-verification checklist, not a tax calculation.
              Check current state and municipal sources for the purchaser address
              before estimating an invoice. To review the static examples, visit our{" "}
              <Link href="/colorado-saas-sales-tax-calculator/">
                <strong>Colorado SaaS Sales Tax Calculator &rarr;</strong>
              </Link>
            </p>
            <div className="st-tool-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>City</th>
                    <th>Current rate</th>
                    <th>Tax on $50,000</th>
                    <th>Tax on $250,000</th>
                    <th>Tax treatment</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <Link href="/colorado/denver/">Denver</Link>
                    </td>
                    <td>Verify by address</td>
                    <td>Not calculated</td>
                    <td>Not calculated</td>
                    <td>Review agreement and local rules</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/colorado/boulder/">Boulder</Link>
                    </td>
                    <td>Verify by address</td>
                    <td>Not calculated</td>
                    <td>Not calculated</td>
                    <td>Review agreement and local rules</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/colorado/colorado-springs/">
                        Colorado Springs
                      </Link>
                    </td>
                    <td>Verify by address</td>
                    <td>Not calculated</td>
                    <td>Not calculated</td>
                    <td>Review agreement and local rules</td>
                  </tr>
                  <tr>
                    <td>
                      <Link href="/colorado/aurora/">Aurora (Arapahoe base)*</Link>
                    </td>
                    <td>Verify by address</td>
                    <td>Not calculated</td>
                    <td>Not calculated</td>
                    <td>Review agreement and local rules</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="sources-note">
              This table is a checklist rather than a tax calculation. Use a current address-specific rate only after confirming the transaction&apos;s taxability, sourcing, and local treatment.
            </p>

            <h3 id="co-nexus-interaction">
              6. How Exempt Contracts Interact With Colorado&apos;s $100,000 Nexus
              Threshold
            </h3>
            <p>
              Colorado&apos;s economic nexus threshold is{" "}
              <strong>$100,000 in annual Colorado retail sales</strong> (current or
              prior calendar year)—five times lower than California&apos;s $500,000
              threshold. Importantly, Colorado counts{" "}
              <strong>all Colorado retail sales</strong> toward the $100,000
              threshold, not only taxable self-serve SaaS invoices.
            </p>
            <p>
              That means a hybrid B2B SaaS company selling $85,000 in negotiated
              enterprise MSAs plus $25,000 in self-serve click-through subscriptions
              to Colorado customers has <strong>$110,000</strong> in total Colorado
              sales—crossing the $100,000 nexus threshold and triggering mandatory
              registration and collection on the $25,000 self-serve book of business.
            </p>

            <h3 id="co-legal-playbook">
              7. Steps for Legal &amp; RevOps Teams
            </h3>
            <ol className="link-list">
              <li>
                <strong>Segment your Colorado customer base into PLG vs. Enterprise:</strong>{" "}
                Export all active Colorado accounts and tag each account by contract
                type (Online Click-Through ToS, Standard Order Form + Online ToS,
                Negotiated Signed MSA, or Custom SOW).
              </li>
              <li>
                <strong>Stop relying on &ldquo;URL-only&rdquo; order forms for
                large deals:</strong> If an enterprise customer in Denver or Boulder
                requests legal edits, execute a clean, mutually signed MSA rather
                than pasting one-off exceptions into an order form that still points
                to standard click-through terms.
              </li>
              <li>
                <strong>Create a mandatory CRM field for Tax Classification:</strong>{" "}
                Add a locked field in Salesforce or HubSpot (e.g.,{" "}
                <code>CO_License_Type = ClickThrough | NegotiatedSignedMSA | CustomSOW</code>
                ) that only Legal or Finance can switch to exempt after verifying the
                signed PDF and redline history.
              </li>
              <li>
                <strong>Add clear tax-indemnity language in MSAs:</strong> Ensure
                your MSA states that fees exclude sales/use taxes and that if a
                state or home-rule city later determines a transaction is taxable,
                the customer remains responsible for applicable tax.
              </li>
              <li>
                <strong>Register on Colorado SUTS before January 1, 2027:</strong>{" "}
                Even if part of your enterprise book is exempt, registering through
                the Colorado Sales and Use Tax System (SUTS) lets you cleanly report
                gross sales, documented exemptions, and taxable click-through
                subscriptions across participating jurisdictions.
              </li>
            </ol>

            <h3 id="co-billing-setup">
              8. Billing, CPQ &amp; Tax Engine Configuration
            </h3>
            <p>
              Configuring a hybrid SaaS billing stack (Stripe for self-serve +
              NetSuite/Chargebee/Zuora for enterprise) requires clear SKU separation:
            </p>
            <ul className="link-list">
              <li>
                <strong>Separate SKU codes:</strong> Map self-serve SaaS plans to a{" "}
                <em>Taxable Prewritten SaaS</em> tax code, and map verified
                individually negotiated enterprise licenses or custom development
                SOWs to distinct SKU/exemption codes.
              </li>
              <li>
                <strong>Street-level address validation:</strong> Colorado special
                districts (RTD, CD, county boundaries) split 5-digit ZIP codes
                frequently. Always validate exact customer street addresses before
                calculating tax.
              </li>
              <li>
                <strong>Automated SUTS filing:</strong> If you bill customers across
                more than 3–5 Colorado home-rule cities, manual returns become a
                monthly headache. Compare automated SUTS-compatible tools in our{" "}
                <Link href="/best-saas-sales-tax-software/">
                  Best SaaS Sales Tax Software (2027)
                </Link>{" "}
                guide.
              </li>
            </ul>

            <h3 id="co-edge-cases">
              9. Common Audit Traps &amp; Gray-Area Scenarios
            </h3>
            <p>
              <strong>Trap 1 — Auto-Renewals of Old 2025/2026 Negotiated MSAs:</strong>{" "}
              If an enterprise customer signed a genuinely negotiated MSA in 2025
              that auto-renews in 2027, keep the original 2025 redline history and
              signed MSA accessible—not buried in a departed legal counsel&apos;s
              inbox.
            </p>
            <p>
              <strong>Trap 2 — Price-Only Negotiation:</strong> Giving a Colorado
              startup 20% off your standard annual plan via email while they still
              click &ldquo;I Agree&rdquo; to your website Terms of Service is{" "}
              <em>not</em> an individually negotiated software license. Treat
              price-only discounts on standard ToS as taxable.
            </p>
            <p>
              <strong>Trap 3 — Bundled Implementation + Prewritten SaaS:</strong>{" "}
              Never lump custom onboarding/engineering and standard click-through
              SaaS onto a single undifferentiated line item—bundling can taint an
              otherwise exempt custom service under state true-object or bundled
              transaction rules.
            </p>
            <p>
              <strong>Trap 4 — Mobile Apps Sold Through Apple / Google App Stores:</strong>{" "}
              Under HB 26-1223, paid mobile apps are taxable in Colorado starting
              January 1, 2027. Check marketplace facilitator rules to confirm when
              Apple or Google collects and remits tax versus direct web billing.
            </p>

            <h3 id="co-audit-pack">
              10. Colorado DOR Audit-Defense Evidence Pack
            </h3>
            <p>
              Keep a permanent digital folder per exempt Colorado enterprise account
              containing these five items:
            </p>
            <ul className="link-list">
              <li>
                Fully executed Master Subscription Agreement (MSA) / software
                license signed by authorized officers of both parties.
              </li>
              <li>
                Archived redline drafts (Word Track Changes or contract-lifecycle
                audit log) proving substantive license terms were individually
                negotiated.
              </li>
              <li>
                Signed Order Form referencing the negotiated MSA (not a public
                click-through URL).
              </li>
              <li>
                For custom software exemptions: executed Statement of Work (SOW),
                technical design specs, and separate custom-development invoice
                lines.
              </li>
              <li>
                Written SALT advisor memo if applying a local exemption inside a
                self-collecting home-rule city such as Denver or Boulder.
              </li>
            </ul>

            {/* Contextual Link to Exemption Certificate Manager */}
            <div className="st-tool-callout">
              <div className="st-tool-callout-head">
                Centralized Exemption Certificate &amp; Audit Pack Storage
              </div>
              <div className="st-tool-callout-body">
                <p>
                  Never let unorganized redline drafts or missing signature
                  blocks create unexpected audit liability. Use our dedicated
                  Exemption Certificate Manager to store executed MSAs, Colorado
                  Form DR 5002 resale/entity certificates, and legal memos in
                  one searchable, audit-ready dashboard.
                </p>
                <Link href="/" className="st-tool-cta-btn">
                  Track &amp; Archive Colorado Exemption Certificates and Audit
                  Packs &rarr;
                </Link>
              </div>
            </div>

            <h3 id="co-faq">
              11. Frequently Asked Questions (Colorado HB 26-1223 Exemptions)
            </h3>
            <div className="st-tool-faq-list">
              {CO_EXEMPTION_FAQS.map((faq, idx) => (
                <details
                  key={idx}
                  open={idx === 0}
                  className="st-tool-faq-item"
                >
                  <summary>{faq.q}</summary>
                  <div className="st-tool-faq-body">
                    <p>
                      {faq.q.startsWith("10.") ? (
                        <>
                          Use our{" "}
                          <Link href="/colorado-saas-sales-tax-calculator/">
                            <strong>
                              Colorado SaaS Sales Tax Calculator (selected city
                              examples)
                            </strong>
                          </Link>{" "}
                          or confirm a customer&apos;s address and current local
                          treatment using Colorado Department of Revenue and
                          applicable city resources.
                        </>
                      ) : (
                        faq.a
                      )}
                    </p>
                  </div>
                </details>
              ))}
            </div>

            <EmailCapture
              source="co_negotiated_license"
              idPrefix="co-neg-ec"
            />

            <p className="sources-note">
              Official &amp; statutory references:{" "}
              <a
                href={OFFICIAL_SOURCES.coDr1002}
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado DOR DR 1002 rates
              </a>{" "}
              |{" "}
              <a
                href={OFFICIAL_SOURCES.rskCo}
                target="_blank"
                rel="noopener noreferrer"
              >
                RSK Advisors HB 26-1223 Brief
              </a>{" "}
              |{" "}
              <a
                href={OFFICIAL_SOURCES.salesTaxCo}
                target="_blank"
                rel="noopener noreferrer"
              >
                Sales.tax Colorado 2027 Update
              </a>{" "}
              |{" "}
              <a
                href={OFFICIAL_SOURCES.coHb261223}
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado Legislature HB 26-1223
              </a>
              . Need automated SUTS &amp; home-rule filing? Compare options in our{" "}
              <Link href="/best-saas-sales-tax-software/">
                Best SaaS Sales Tax Software (2027)
              </Link>{" "}
              guide.
            </p>
          </div>
        </section>
      </div>
    </BrandPageShell>
  );
}
