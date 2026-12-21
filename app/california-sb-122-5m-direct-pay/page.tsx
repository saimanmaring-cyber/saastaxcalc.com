import type { Metadata } from "next";
import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import DirectPayChecker from "@/components/tax/DirectPayChecker";
import EmailCapture from "@/components/marketing/EmailCapture";
import "@/components/marketing/TaxGuidePages.css";
import { OFFICIAL_SOURCES } from "@/lib/tax/taxData";
import {
  breadcrumbNode,
  faqNode,
  howToNode,
  jsonLdScript,
  organizationNode,
  softwareAppNode,
  webPageNode,
  webSiteNode,
} from "@/lib/shared/seo";

const PAGE_PATH = "/california-sb-122-5m-direct-pay/";
const PAGE_TITLE = "California SB 122 $5M Direct-Pay Rule (2027 SaaS Checker)";
const PAGE_DESC =
  "Check California SB 122's $5M single-buyer direct-pay rule for 2027. Compare vendor vs. buyer liability, CDTFA permit steps, and audit records.";

export const metadata: Metadata = {
  title: { absolute: PAGE_TITLE },
  description: PAGE_DESC,
  alternates: {
    canonical: PAGE_PATH,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: `https://saastaxcalc.com${PAGE_PATH}`,
    siteName: "SaaSTaxCalc.com",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 675,
        alt: PAGE_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: ["/og-image.png"],
  },
};

const DIRECT_PAY_FAQS = [
  {
    q: "What if an enterprise buyer spends $5M+ on SaaS but does not have a Direct Payment Permit yet?",
    a: "Crossing the amount alone does not settle who reports or remits tax. Review the current CDTFA rules for the retailer-purchaser pair, permit, required certificate, any waiver, sourcing, and insurer treatment before changing invoice tax. The checker on this page is only a preliminary screen.",
  },
  {
    q: "What document must a SaaS seller keep on file before removing sales tax from an invoice?",
    a: "Review current CDTFA guidance for the documents required in the specific transaction. A permit by itself may not be sufficient. SaaSTaxCalc can store documents and workflow records, but your team must confirm the buyer, transaction, and legal requirements.",
  },
  {
    q: "Why do enterprise buyers want a Direct Payment Permit under SB 122?",
    a: "A permit may change how a qualifying purchaser reports tax, but it does not by itself establish Multiple Points of Use treatment or a particular allocation. Review the applicable sourcing and allocation rules and keep records that support the treatment used.",
  },
  {
    q: "How is the $5,000,000 threshold measured?",
    a: "The threshold is based on qualifying receipts by a retailer from sales to a purchaser in the applicable calendar-year period. In 2027, the test uses that calendar year; beginning in 2028, the statute refers to the current or preceding calendar year. A trailing-12-month or annualized-contract report can help flag accounts, but it is not the statutory measurement. Confirm which receipts qualify under current CDTFA guidance.",
  },
  {
    q: "How does a California buyer apply for a Direct Payment Permit?",
    a: "The CDTFA administers Use Tax Direct Payment Permits. Eligibility, application requirements, and reporting duties are set by current law and CDTFA guidance. Check the agency's current application instructions and Regulation 1699.6 before relying on a threshold, document list, or processing estimate.",
  },
];

const jsonLd = jsonLdScript([
  organizationNode,
  webSiteNode,
  webPageNode({
    path: PAGE_PATH,
    title: PAGE_TITLE,
    description: PAGE_DESC,
  }),
  breadcrumbNode([
    { name: "Home", path: "/" },
    { name: "California SaaS Sales Tax Calculator", path: "/california-saas-sales-tax-calculator/" },
    { name: "$5M Direct-Pay Rule", path: PAGE_PATH },
  ]),
  softwareAppNode({
    name: "California SB 122 $5M Direct-Pay Rule Checker (2027)",
    url: `https://saastaxcalc.com${PAGE_PATH}`,
    description:
      "Interactive checker for the SB 122 $5,000,000 single-buyer direct-pay shift: seller vs. buyer liability, CDTFA Use Tax Direct Payment Permit checklist, and worked enterprise scenarios.",
    featureList: [
      "California SB 122 $5M threshold eligibility check",
      "Seller vs. buyer tax liability split",
      "CDTFA Use Tax Direct Payment Permit checklist",
    ],
  }),
  faqNode(DIRECT_PAY_FAQS),
  howToNode({
    name: "Vendor playbook for the SB 122 $5M direct-pay shift",
    description:
      "Five steps SaaS vendors should complete before January 1, 2027 to handle enterprise accounts that cross the $5,000,000 direct-pay threshold.",
    steps: [
      {
        name: "Audit your top California customer accounts",
        text: "Use contract and trailing-12-month reports as planning alerts. Maintain a separate calendar-year ledger of qualifying receipts for each retailer-purchaser pair, then confirm the statutory calculation under current CDTFA guidance.",
      },
      {
        name: "Request direct payment permits early",
        text: "Ask the customer's tax or finance team whether the threshold and documentation rules may apply. Check current CDTFA requirements before relying on a permit or certificate.",
      },
      {
        name: "Verify legal entity names and FEINs",
        text: "Compare the buyer identity on supporting documents with the purchase records and follow the matching requirements in current CDTFA guidance.",
      },
      {
        name: "Configure your billing engine",
        text: "Keep the account flagged for review until the applicable facts and documents are confirmed. Do not set a zero-tax invoice rule from the threshold amount alone.",
      },
      {
        name: "Retain audit-defense records",
        text: "Keep relevant permits, certificates, contracts, and invoices for the retention period that applies to your business and these records.",
      },
    ],
  }),
]);

export default function CaliforniaDirectPayPage() {
  return (
    <BrandPageShell compactMain hideKicker>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />

      <article className="tg-page">
        <header className="tg-hero">
          <div className="tg-seal" aria-hidden="true">
            <div className="tg-seal-inner">
              <span className="tg-seal-kicker">SB 122 · Sec. 6052</span>
              <span className="tg-seal-number">$5,000,000</span>
              <span className="tg-seal-note">Single-buyer shift</span>
            </div>
          </div>
          <div className="tg-hero-inner">
            <nav aria-label="Breadcrumb" className="tg-breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">›</span>
              <Link href="/california-saas-sales-tax-calculator/">California</Link>
              <span aria-hidden="true">›</span>
              <span aria-current="page">$5M Direct-Pay Rule</span>
            </nav>
            <h1>California SB 122 $5M Direct-Pay Rule (2027 SaaS Checker)</h1>
            <p className="tg-hero-lede">
              Verify whether enterprise California SaaS contracts exceed the{" "}
              <strong>$5,000,000 single-buyer threshold</strong> under SB 122 and
              shift sales &amp; use tax reporting to a{" "}
              <strong>CDTFA Use Tax Direct Payment Permit</strong>.
            </p>
          </div>
        </header>

        <dl className="tg-facts">
          <div className="tg-fact">
            <dt>Direct-pay threshold</dt>
            <dd>$5M<small>Per vendor, per buyer, per year</small></dd>
          </div>
          <div className="tg-fact">
            <dt>Relief begins</dt>
            <dd>Whole transaction<small>That crosses the line</small></dd>
          </div>
          <div className="tg-fact">
            <dt>Buyer must hold</dt>
            <dd>CDTFA-400-DP<small>+ exemption certificate</small></dd>
          </div>
          <div className="tg-fact">
            <dt>Insurers</dt>
            <dd>Excluded<small>Vendor stays liable</small></dd>
          </div>
          <div className="tg-fact">
            <dt>Effective</dt>
            <dd>Jan 1, 2027<small>Reg. 1600.1 approved Dec 10, 2026</small></dd>
          </div>
        </dl>

        {/* Interactive Checker */}
        <div className="tg-widget-frame" id="checker">
          <DirectPayChecker />

          <EmailCapture
            variant="panel"
            source="page:ca-5m-direct-pay"
            idPrefix="5m"
            eyebrow="Free 2027 checklist"
            heading="Get the $5M direct-pay + certificate checklist"
            body="The six 2027 deadlines, the 50-state certificate guide, and the records to keep when a single California buyer crosses the $5M direct-payment threshold."
            cta="Send me the checklist"
          />
        </div>

        {/* Seller Audit Checklist */}
        <section aria-label="Seller audit checklist before removing tax" className="tg-worked">
          <div className="tg-worked-head">
            <h2>Seller audit checklist: before removing California sales tax</h2>
            <span className="tg-worked-meta">Three controls</span>
          </div>
          <div
            className="tg-worked-grid"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}
          >
            <div>
              <div className="tg-worked-title">1. Store &amp; track permits</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Collect and validate CDTFA Use Tax Direct Payment Permits and resale
                certificates (CDTFA-230) before invoicing via our{" "}
                <Link href="/exemptions/">
                  <strong>Exemption Certificate Manager &rarr;</strong>
                </Link>
              </p>
            </div>
            <div>
              <div className="tg-worked-title">2. Calculate city rates (&lt;$5M)</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Review sample destination rates across 26 California
                cities for accounts under $5M with our{" "}
                <Link href="/california-saas-sales-tax-calculator/">
                  <strong>California SaaS Tax Calculator &rarr;</strong>
                </Link>
              </p>
            </div>
            <div>
              <div className="tg-worked-title">3. Automated enterprise tax</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Compare automated tax engines and ERP connectors (NetSuite, Zuora,
                Stripe) in our{" "}
                <Link href="/best-saas-sales-tax-software/">
                  <strong>Best SaaS Sales Tax Software guide &rarr;</strong>
                </Link>
              </p>
            </div>
          </div>
        </section>

        {/* Worked Enterprise Invoice Examples */}
        <section className="tg-worked" aria-label="Worked enterprise invoice examples">
          <div className="tg-worked-head">
            <h2>Two examples of the $5M threshold</h2>
            <span className="tg-worked-meta">SB 122 · CDTFA Reg. 1699.6</span>
          </div>
          <div className="tg-worked-grid">
            <div>
              <p className="tg-worked-title">Example 1 · Before the threshold is crossed</p>
              <p className="tg-worked-title" style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 12 }}>
                $2,500,000 of qualifying purchases from one seller in 2027
              </p>
              <ul className="tg-worked-lines">
                <li>
                  <span>Contract value</span>
                  <strong>$2,500,000.00</strong>
                </li>
                <li>
                  <span>Threshold result</span>
                  <span>No $5M shift based on this amount alone</span>
                </li>
                <li>
                  <span>Ordinary sales tax obligations</span>
                  <strong>Still depend on transaction facts</strong>
                </li>
              </ul>
            </div>
            <div>
              <p className="tg-worked-title">Example 2 · A transaction crosses $5M</p>
              <p className="tg-worked-title" style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 12 }}>
                A qualifying purchase from one seller takes calendar-year purchases above $5,000,000
              </p>
              <ul className="tg-worked-lines">
                <li>
                  <span>Threshold transaction</span>
                  <strong>May shift to purchaser liability</strong>
                </li>
                <li>
                  <span>Conditions</span>
                  <strong>Insurer, permit, and certificate rules apply</strong>
                </li>
              </ul>
            </div>
            <div className="tg-worked-note">
              <p style={{ margin: "0 0 8px" }}>
                Being below $5,000,000 only means the special threshold rule has not
                been triggered on these facts. It does not decide ordinary taxability,
                nexus, sourcing, rate, or collection requirements.
              </p>
              <p style={{ margin: 0 }}>
                The purchaser becomes responsible for use tax on the transaction
                that crosses the threshold when the statutory conditions are met.
                Confirm the purchaser type, permit and certificate requirements,
                sourcing, and any separate multiple-points-of-use allocation.
              </p>
            </div>
          </div>
        </section>

        {/* Guide Panel */}
        <section className="tg-guide" aria-labelledby="dp-guide-title">
          <h2 id="dp-guide-title">2027 guide: California SB 122 $5,000,000 direct-pay shift</h2>
          <p className="tg-guide-sub">
            Effective January 1, 2027 · CDTFA Emergency Regulations 1600 and 1600.1
            approved December 10, 2026
          </p>

          <nav aria-label="Table of contents">
            <ul style={{ columns: "250px 2", gap: 24, fontSize: 13.5, lineHeight: 1.9 }}>
              <li><a href="#overview">1. Overview &amp; statutory background</a></li>
              <li><a href="#why-5m">2. Why California built the $5M direct-pay shift</a></li>
              <li><a href="#nexus-vs-direct-pay">3. $500K nexus vs. $5M direct-pay</a></li>
              <li><a href="#liability-matrix">4. Vendor vs. buyer liability matrix</a></li>
              <li><a href="#worked-scenarios">5. Worked enterprise scenarios (CA cities)</a></li>
              <li><a href="#vendor-playbook">6. Steps for SaaS vendors</a></li>
              <li><a href="#buyer-playbook">7. Steps for enterprise buyers</a></li>
              <li><a href="#billing-erp">8. Billing, ERP &amp; tax engine configuration</a></li>
              <li><a href="#edge-cases">9. Tricky edge cases &amp; audit traps</a></li>
              <li><a href="#audit-checklist">10. CDTFA audit-defense documentation</a></li>
              <li><a href="#faq">11. Frequently asked questions</a></li>
            </ul>
          </nav>

          <h3 id="overview">1. Overview &amp; statutory background</h3>
          <p>
            On <strong>June 29, 2026</strong>, California enacted{" "}
            <strong>Senate Bill 122 (SB 122)</strong> (Stats. 2026, ch. 23),
            changing how cloud software is taxed in the largest state economy in the
            United States. Effective <strong>January 1, 2027</strong>, prewritten
            computer software and remotely accessed Software-as-a-Service (SaaS) are
            treated as tangible personal property subject to California sales and use
            tax (
            <a href={OFFICIAL_SOURCES.pwcCa} target="_blank" rel="noopener noreferrer">
              PwC Tax Insights
            </a>
            ;{" "}
            <a href={OFFICIAL_SOURCES.cdtfaL1036} target="_blank" rel="noopener noreferrer">
              CDTFA Special Notice L-1036
            </a>
            ). Across California, combined state and local district rates range from
            the <strong>7.25% statewide base rate</strong> up to{" "}
            <strong>11.25%</strong> in high-district municipalities (
            <a href={OFFICIAL_SOURCES.cdtfaDigitalGuide} target="_blank" rel="noopener noreferrer">
              CDTFA Digital Products Tax Guide
            </a>
            ).
          </p>
          <p>
            While small and mid-market SaaS vendors focus on California&apos;s{" "}
            <strong>$500,000 economic nexus threshold</strong>, enterprise software
            vendors and Fortune 1000 purchasers face a more consequential mechanism
            embedded in SB 122: the{" "}
            <strong>$5,000,000 large-purchaser direct-pay shift</strong>. Under
            CDTFA Emergency Regulation 1600.1 (approved by the Office of
            Administrative Law on December 10, 2026), when a vendor&apos;s California
            receipts from electronically delivered or remotely accessed digital
            products sold to the <strong>same purchaser</strong> exceed{" "}
            <strong>$5,000,000 in 2027</strong>, the purchaser becomes responsible
            for use tax on the transaction that caused the threshold to be exceeded,
            when the statutory conditions are met. The purchaser must issue the
            seller a Use Tax Direct Payment Exemption Certificate. A permit
            application is a separate document; check current CDTFA requirements.{" "}
            (
            <a href={OFFICIAL_SOURCES.cdtfaDigitalGuide} target="_blank" rel="noopener noreferrer">
              CDTFA Digital Products Tax Guide
            </a>
            ).
          </p>
          <p>
            Do not calculate a liability from a city name or contract value alone.
            The applicable rate depends on sourcing and address facts; the direct-pay
            rule applies to the transaction that crosses the statutory threshold
            when its conditions are met. Review current CDTFA guidance and the
            required purchaser documentation before changing collection settings.
          </p>

          <h3 id="why-5m">2. Why California built the $5M direct-pay shift</h3>
          <p>
            To apply the $5,000,000 direct-pay rule properly, finance and legal
            teams need the operational problem California lawmakers were solving.
            Unlike physical retail goods shipped to a single warehouse loading dock,
            enterprise SaaS subscriptions are consumed simultaneously by thousands of
            employees across dozens of offices, remote home locations, and cloud data
            centers.
          </p>
          <p>
            For a multi-location purchaser, do not infer the tax allocation from
            headquarters, a billing address, or server location alone. California
            has separate rules for the purchaser&apos;s known address, place of use,
            and multiple points of use. A purchaser seeking an MPU allocation must
            review the current certificate, reasonable-method, and recordkeeping
            requirements in Regulation 1600.2; the $5M threshold is a separate rule.
          </p>

          <h3 id="nexus-vs-direct-pay">
            3. Critical distinction: $500,000 economic nexus vs. $5,000,000 direct-pay
            threshold
          </h3>
          <p>
            A common mistake in early 2027 planning is confusing California&apos;s
            statewide economic nexus threshold with SB 122&apos;s single-buyer
            direct-pay cutoff. Both numbers matter, but they test two completely
            different things:
          </p>
          <div className="tg-table-wrap">
            <table className="tg-table">
              <thead>
                <tr>
                  <th>Compliance dimension</th>
                  <th>$500,000 economic nexus rule</th>
                  <th>$5,000,000 direct-pay shift (SB 122)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>What is measured?</strong>
                  </td>
                  <td>
                    Vendor&apos;s combined annual sales across{" "}
                    <strong>all California customers</strong>
                  </td>
                  <td>
                    Vendor&apos;s 2027 receipts for electronically delivered or
                    remotely accessed digital products sold to a{" "}
                    <strong>single enterprise buyer</strong>
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>What does crossing it do?</strong>
                  </td>
                  <td>
                    Requires an out-of-state vendor to register with CDTFA and begin
                    collecting California sales/use tax
                  </td>
                  <td>
                    Shifts tax reporting and remittance responsibility from the SaaS
                    vendor to the enterprise buyer
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Who remits to CDTFA?</strong>
                  </td>
                  <td>The SaaS vendor</td>
                  <td>The enterprise buyer via Use Tax Direct Payment Permit</td>
                </tr>
                <tr>
                  <td>
            <strong>Required documentation</strong>
                  </td>
                  <td>
                    California Seller&apos;s Permit or Certificate of Registration –
                    Use Tax
                  </td>
                  <td>
                    Purchaser-issued Use Tax Direct Payment Exemption Certificate; check separate permit rules
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 id="liability-matrix">4. Vendor vs. buyer liability matrix</h3>
          <p>
            To avoid audit surprises, finance teams must understand exactly who bears
            statutory tax exposure across every contract tier:
          </p>
          <div className="tg-table-wrap">
            <table className="tg-table">
              <thead>
                <tr>
                  <th>Scenario</th>
                  <th>Statewide CA revenue</th>
                  <th>Single buyer CA spend</th>
                  <th>Tax obligation</th>
                  <th>Audit defense documentation</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>A. Economic threshold not met</strong>
                  </td>
                  <td>&le; $500,000 (no CA physical presence)</td>
                  <td>Not applicable to the economic nexus screen</td>
                  <td>Threshold alone does not establish nexus or collection duties</td>
                  <td>Review economic, physical-presence, marketplace, and other nexus facts</td>
                </tr>
                <tr>
                  <td>
                    <strong>B. Standard B2B / mid-market SaaS</strong>
                  </td>
                  <td>&gt; $500,000</td>
                  <td>&le; $5,000,000</td>
                  <td>
                    <strong>Vendor collects</strong> state + local district tax
                  </td>
                  <td>Verified CA customer street address &amp; CDTFA return</td>
                </tr>
                <tr>
                  <td>
                    <strong>C. Enterprise direct-pay (compliant)</strong>
                  </td>
                  <td>&gt; $500,000</td>
                  <td>&gt; $5,000,000</td>
                  <td>
                    <strong>Purchaser reports the crossing transaction</strong>
                  </td>
                  <td>
                    Confirm statutory conditions and purchaser-issued certificate
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>D. Threshold met, documentation not confirmed</strong>
                  </td>
                  <td>&gt; $500,000</td>
                  <td>&gt; $5,000,000</td>
                  <td>
                    <strong>Do not change billing from threshold alone</strong>
                  </td>
                  <td>Confirm statutory conditions and purchaser documentation before changing billing</td>
                </tr>
                <tr>
                  <td>
                    <strong>E. Non-CA deployed enterprise license</strong>
                  </td>
                  <td>Any amount</td>
                  <td>Any amount (100% deployed outside CA)</td>
                  <td>
                    Potential solely-outside-California exclusion; confirm facts
                  </td>
                  <td>Written deployment / seat-location attestation</td>
                </tr>
                <tr>
                  <td>
                    <strong>F. Fully custom software build</strong>
                  </td>
                  <td>Any amount</td>
                  <td>Any amount</td>
                  <td>
                    Potential custom-software exclusion; confirm statutory test
                  </td>
                  <td>Custom SOW, engineering specs &amp; separate SKU billing</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3 id="worked-scenarios">5. Applying the threshold to a transaction</h3>
          <p>
            The threshold is measured for digital-product sales from a retailer to
            the same purchaser. The rule changes who reports the transaction that
            takes the aggregate above the threshold; it does not make earlier sales
            retroactively direct-pay transactions. For 2027, use the 2027 calendar
            year. Beginning in 2028, the current or preceding calendar year may
            apply. Insurer purchasers are treated differently under the statute.
          </p>
          <p className="tg-table-note">
            Confirm taxability, purchaser address, current local rate, insurer
            status, and documentation before changing billing. The purchaser is
            responsible for use tax on the crossing transaction when the retailer
            is relieved under the statute.
          </p>

                    <h3 id="vendor-playbook">6. Steps for SaaS vendors</h3>
          <p>
            Enterprise software finance teams should follow this operational roadmap
            to stay compliant under SB 122:
          </p>
          <ol className="tg-steps">
            <li>
              <strong>Audit your top California customer accounts:</strong> pull a
              trailing-twelve-month report of all California accounts with annualized
              contract values above <strong>$3,500,000</strong>. Flag all accounts
              that could cross $5,000,000 in 2027 through planned expansion or
              annual renewals.
            </li>
            <li>
              <strong>Confirm purchaser documentation before billing:</strong>
              ask the customer&apos;s tax team which current forms and evidence apply
              to the transaction. Do not set a fixed deadline based on this guide;
              use current CDTFA application instructions and the parties&apos; billing
              calendar.
            </li>
            <li>
              <strong>Verify legal entity names &amp; FEINs:</strong> ensure the
              entity name on the CDTFA permit strictly matches the legal entity name
              on the Master Subscription Agreement (MSA) and order form.
            </li>
            <li>
              <strong>Configure billing only after review:</strong> do not apply a
              zero-tax rule from a threshold alert or permit copy alone. Confirm
              the current requirements for this retailer-purchaser transaction and
              retain the supporting records for the applicable period.
            </li>
            <li>
              <strong>Retain audit-defense records:</strong> store the signed permit,
              the Use Tax Direct Payment Exemption Certificate, contract, and invoice
              copies in your records system for the retention period that applies
              to your business and the specific records. Confirm the period under
              current California requirements and your records policy.
            </li>
          </ol>

          <h3 id="buyer-playbook">7. Steps for enterprise buyers</h3>
          <p>
            If a retailer-purchaser pair may meet California&apos;s qualifying
            threshold, review the permit and reporting rules against current CDTFA
            guidance before changing tax treatment:
          </p>
          <ol className="tg-steps">
            <li>
              <strong>Track each retailer separately:</strong> maintain a
              calendar-year ledger of qualifying receipts for each retailer and
              purchaser pair. A total across unrelated vendors is not the test.
            </li>
            <li>
              <strong>Apply for a CDTFA Use Tax Direct Payment Permit:</strong> if
              qualified under California Regulation 1699.6, apply via the CDTFA
              online services portal and follow its current eligibility and
              application instructions.
            </li>
            <li>
              <strong>Distribute permits to qualifying vendors:</strong> send
              copies of the required documents to a vendor only after confirming
              the applicable retailer-purchaser test and the transaction's tax
              treatment. Do not instruct a vendor to remove tax based on aggregate
              spend or a planning estimate alone.
            </li>
            <li>
              <strong>Review any Multiple Points of Use allocation:</strong> use
              a method permitted by current rules, document its assumptions and
              supporting records, and confirm the correct sourcing for the
              transaction.
            </li>
            <li>
              <strong>Confirm filing and remittance duties:</strong> follow the
              buyer&apos;s applicable CDTFA filing frequency and sourcing rules.
            </li>
          </ol>

          <h3 id="billing-erp">8. Billing, ERP &amp; tax engine configuration</h3>
          <p>
            In modern SaaS finance stacks—such as Stripe Billing, Chargebee,
            NetSuite, Zuora, Anrok, and Avalara—configure qualifying enterprise
            accounts as follows:
          </p>
          <ul>
            <li>
              <strong>Tax exemption code:</strong> assign the customer tax-exempt
              status mapped to &ldquo;Direct Pay Permit&rdquo; (in Avalara AvaTax:{" "}
              <code>Entity/Use Code L — Direct Pay Permit</code>).
            </li>
            <li>
              <strong>Certificate storage:</strong> upload the signed CDTFA permit
              and exemption certificate PDFs into your certificate manager with an
              expiration/review date.
            </li>
            <li>
              <strong>Invoice footnote:</strong> configure automated invoice
              templates to print:{" "}
              <em>
                &ldquo;Sales tax not collected pursuant to California CDTFA Use Tax
                Direct Payment Permit #[NUMBER]. Purchaser self-assesses applicable
                use tax.&rdquo;
              </em>
            </li>
            <li>
              <strong>Periodic review:</strong> re-check the current purchaser
              documentation, calendar-year threshold facts, and any rule changes
              before applying a direct-payment treatment to later transactions.
            </li>
          </ul>

          <h3 id="edge-cases">9. Tricky edge cases &amp; audit traps to watch</h3>
          <p>
            <strong>Trap 1 — Mid-year expansion crossing $5,000,000:</strong>{" "}
            track qualifying digital-product sales for each retailer-purchaser pair
            during the applicable calendar year. If a transaction crosses the
            threshold, review the rule for that transaction and any later sales;
            do not use annualized contract value or a trailing-twelve-month total
            as the statutory test.
          </p>
          <p>
            <strong>Trap 2 — Bundled consulting, hardware &amp; SaaS:</strong> the
            $5,000,000 SB 122 direct-pay threshold measures California{" "}
            <em>digital-product gross receipts</em>—electronically delivered or
            remotely accessed products only. If a $5.3M enterprise deal consists of
            $4.4M in prewritten SaaS and $900K in exempt custom implementation
            consulting, verify with tax counsel whether the digital-product portion
            alone meets the $5M threshold before removing vendor tax collection.
          </p>
          <p>
            <strong>Trap 3 — Parent company vs. separate subsidiaries:</strong> if
            three legally distinct subsidiaries of the same corporate parent each buy
            $2,000,000 in SaaS under separate legal contracts and separate FEINs,
            they do not automatically aggregate into one $6,000,000 direct-pay
            buyer—Regulation 1600.1 keeps separate legal entities separate. Verify
            entity-level CDTFA permit coverage.
          </p>
          <p>
            <strong>Trap 4 — Multi-year prepaid contracts signed in 2026:</strong>{" "}
            for 3-year prepaid enterprise contracts billed in Q4 2026 covering
            2027–2029, transitional treatment turns on when the right to use
            transferred. A contract accepted and effective in December 2026 remains
            nontaxable for its full term under CDTFA&apos;s Regulation 1600
            examples, but consult your SALT advisor on documentation for deferred
            revenue recognized in 2027.
          </p>

          <h3 id="audit-checklist">10. CDTFA audit-defense documentation checklist</h3>
          <p>
            Keep records that support the treatment applied to each transaction.
            Retention periods and audit time limits depend on the applicable rule
            and circumstances; confirm them with current CDTFA guidance or counsel.
            Store the relevant records in a controlled location:
          </p>
          <ul>
            <li>
              Executed copy of the buyer&apos;s active{" "}
              <strong>CDTFA Use Tax Direct Payment Permit</strong> (matching the
              exact contracting legal entity name).
            </li>
            <li>
              Signed <strong>Use Tax Direct Payment Exemption Certificate</strong>{" "}
              issued to your company for the threshold-crossing transaction.
            </li>
            <li>
              Signed Master Subscription Agreement (MSA) and 2027 order forms showing
              total California digital-product consideration exceeding $5,000,000.
            </li>
            <li>
              Itemized SKU breakdown separating taxable prewritten SaaS from any
              exempt custom software or non-CA seat deployments.
            </li>
            <li>
              Copies of all 2027 invoices bearing the explicit direct-payment permit
              reference line, plus a reconciliation schedule tying zero-tax
              direct-pay invoices to the exempt-sales deduction line on your
              quarterly CDTFA returns.
            </li>
          </ul>

          <h3 id="faq">11. Frequently asked questions: California SB 122 $5M direct-pay</h3>
          <div className="tg-faq">
            {DIRECT_PAY_FAQS.map((faq, idx) => (
              <details key={idx} open={idx === 0}>
                <summary>{faq.q}</summary>
                <p className="tg-faq-a">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Official California Sources & Outbound Citations */}
        <aside className="tg-sources" aria-label="California sources and citations">
          <h2>Official California sources &amp; legal citations</h2>
          <ul>
            <li>
              <a
                href="https://www.cdtfa.ca.gov/lawguides/vol1/sutr/1699-6.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                CDTFA — Regulation 1699.6 (Use Tax Direct Payment Permits)
              </a>
              : official California Code of Regulations governing direct payment
              permits, eligibility criteria, and relief of seller liability.
            </li>
            <li>
              <a
                href="https://cdtfa.ca.gov/formspubs/cdtfa400dp.pdf"
                target="_blank"
                rel="noopener noreferrer"
              >
                CDTFA — Form CDTFA-400-DP (Application for Use Tax Direct Payment
                Permit)
              </a>
              : the permit application for purchasers who will self-assess use tax
              under SB 122 or Regulation 1699.6.
            </li>
            <li>
              <a
                href="https://cdtfa.ca.gov/taxes-and-fees/digital-products-emergency.htm"
                target="_blank"
                rel="noopener noreferrer"
              >
                CDTFA — Emergency Regulations for Digital Products (Regulations 1600
                &amp; 1600.1)
              </a>
              : rulemaking record for the $5M tax-liability threshold, approved by
              the Office of Administrative Law on December 10, 2026.
            </li>
            <li>
              <a
                href={OFFICIAL_SOURCES.caSb122}
                target="_blank"
                rel="noopener noreferrer"
              >
                California State Legislature — Senate Bill 122 (SB 122)
              </a>
              : statutory text extending California sales and use tax to prewritten
              software and digital products effective January 1, 2027.
            </li>
            <li>
              <a
                href={OFFICIAL_SOURCES.cdtfaRates}
                target="_blank"
                rel="noopener noreferrer"
              >
                CDTFA — California City &amp; County Sales and Use Tax Rates
              </a>
              : current statewide rates and district tax schedules for all
              California municipalities.
            </li>
          </ul>
        </aside>

        <p className="tg-crosslink">
          Calculating tax for accounts under $5M? Use the{" "}
          <Link href="/california-saas-sales-tax-calculator/">
            California SaaS Sales Tax Calculator (2027)
          </Link>{" "}
          or compare automated tools in the{" "}
          <Link href="/best-saas-sales-tax-software/">
            Best SaaS Sales Tax Software guide
          </Link>
          .
        </p>
      </article>
    </BrandPageShell>
  );
}
