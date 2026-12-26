import type { Metadata } from "next";
import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import TaxCalculatorWidget from "@/components/tax/TaxCalculatorWidget";
import MobileCalculatorHero from "@/components/tax/MobileCalculatorHero";
import ManagedServiceBox from "@/components/marketing/ManagedServiceBox";
import "@/components/marketing/TaxGuidePages.css";
import {
  CA_RATES,
  FLAGSHIP_CA_CITIES,
  OFFICIAL_SOURCES,
  formatCurrency,
  formatPct,
  slugifyCity,
} from "@/lib/tax/taxData";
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

const PAGE_PATH = "/california-saas-sales-tax-calculator/";
const PAGE_TITLE = "2027 California SaaS Sales Tax Calculator (SB 122 & Nexus)";
const PAGE_DESC =
  "Free 2027 California SaaS sales tax calculator for SB 122. Check 26 sample city rates (7.25%–11.25%), the $500K nexus test, and $5M direct-pay.";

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

const CA_STATE_FAQS = [
  {
    q: "Is SaaS taxable in California in 2026 vs. 2027?",
    a: "Through December 31, 2026, California exempts remotely accessed Software-as-a-Service (SaaS) and electronically delivered prewritten software because no tangible storage media changes hands (CDTFA Regulation 1502). Effective January 1, 2027, Senate Bill 122 (SB 122) classifies prewritten computer software and cloud SaaS as tangible personal property subject to California sales and use tax.",
  },
  {
    q: "Are B2B SaaS sales exempt in California under SB 122?",
    a: "California SB 122 can apply to B2B and B2C sales of covered prewritten software and SaaS. A resale certificate or the $5,000,000 direct-payment rule may apply in qualifying cases; other statutory exclusions and exemptions can also affect the result. Review the transaction and current CDTFA guidance.",
  },
  {
    q: "How do California district taxes work for SaaS?",
    a: "California sales and use tax includes a 7.25% statewide base rate plus local district taxes. The 26 city entries in this calculator show sample rates from 7.25% to 11.25%; that is not the full statewide range or an address lookup. For remote sales, SB 122 refers to the purchaser's known address in the seller's records kept in good faith in the ordinary course. Confirm the transaction's sourcing and current rate with CDTFA guidance.",
  },
  {
    q: "Do out-of-state SaaS companies need a California Seller's Permit?",
    a: "Yes, if they exceed California's economic nexus threshold under AB 147. Out-of-state vendors with more than $500,000 in combined California gross sales (including taxable SaaS, tangible property, exempt resale sales, marketplace sales, and sales by related entities) during the current or preceding calendar year must register with the CDTFA and collect district taxes prospectively after crossing. Having in-state employees, contractors, or offices creates physical nexus regardless of sales volume.",
  },
  {
    q: "How are multi-year or prepaid SaaS contracts spanning 2026 and 2027 taxed?",
    a: "Under CDTFA Emergency Regulation 1600 (proposed November 18, 2026 and approved by the Office of Administrative Law on December 10, 2026, operative January 1, 2027), taxability is determined by when the right to use transfers—normally the contract acceptance/effective date—not the payment schedule or performance period. A multi-year contract accepted and effective in December 2026 remains nontaxable for its full term (even if paid in 2027+ installments), while monthly auto-renewals, licenses effective on or after January 1, 2027, and post-2027 seat expansions or add-ons are taxable.",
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
    { name: "California SaaS Sales Tax Calculator", path: PAGE_PATH },
  ]),
  softwareAppNode({
    name: "California SaaS Sales Tax Calculator (2027)",
    url: `https://saastaxcalc.com${PAGE_PATH}`,
    description:
      "Free calculator for California SB 122 SaaS and software sales tax: 26 city-level sample rates (7.25%–11.25%), the $500,000 economic nexus test, and the $5,000,000 direct-pay rule. Use the CDTFA address lookup to confirm a rate.",
    featureList: [
      "California SB 122 SaaS tax rate calculator",
      "26 California city-level sample rates (7.25%–11.25%)",
      "CDTFA $500,000 economic nexus check",
      "SB 122 $5M direct-pay rule check",
    ],
  }),
  faqNode(CA_STATE_FAQS),
  howToNode({
    name: "2027 California SB 122 readiness checklist",
    description:
      "Six steps SaaS vendors should finish before January 1, 2027 to collect California sales tax on software and SaaS correctly.",
    steps: [
      {
        name: "Audit 2026 California revenue",
        text: "Sum all 2026 California customer invoices to verify whether you exceed the $500,000 economic nexus threshold entering January 1, 2027.",
      },
      {
        name: "Clean customer address data",
        text: "California district tax boundaries frequently cut through 5-digit ZIP codes. Collect full street addresses or 9-digit ZIP+4 codes in your checkout and CRM.",
      },
      {
        name: "Separate taxable and exempt SKUs",
        text: "Split prewritten SaaS subscriptions from exempt custom engineering, implementation consulting, or non-CA seat deployments on separate invoice line items.",
      },
      {
        name: "Register with the CDTFA",
        text: "Obtain a California Seller's Permit or Certificate of Registration – Use Tax via the CDTFA online portal before your first taxable 2027 billing cycle.",
      },
      {
        name: "Collect direct-pay and resale certificates",
        text: "Reach out early to enterprise buyers over $5M or channel resellers to collect CDTFA certificates before invoicing.",
      },
      {
        name: "Automate district rates and filing",
        text: "If you bill dozens of California cities, evaluate automated tax engines in the Best SaaS Sales Tax Software guide.",
      },
    ],
  }),
]);

export default function CaliforniaCalculatorPage() {
  return (
    <BrandPageShell compactMain hideKicker>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />

      {/* Mobile-Only Exact Calculator Design (hidden on desktop >= 769px) */}
      <MobileCalculatorHero
        initialState="CA"
        initialCity="San Francisco"
        title="California Tax Calculator"
        subtitle="CA SB 122 · Selected City Rate Examples"
      />

      <article className="tg-page">
        {/* Desktop-Only Hero & Calculator (hidden on mobile) */}
        <div className="desk-home-only">
          <header className="tg-hero">
            <div className="tg-seal" aria-hidden="true">
              <div className="tg-seal-inner">
                <span className="tg-seal-kicker">California · 2027</span>
                <span className="tg-seal-number">7.25–11.25%</span>
                <span className="tg-seal-note">SB 122 combined</span>
              </div>
            </div>
            <div className="tg-hero-inner">
              <nav aria-label="Breadcrumb" className="tg-breadcrumb">
                <Link href="/">Home</Link>
                <span aria-hidden="true">›</span>
                <span aria-current="page">California SaaS Sales Tax Calculator</span>
              </nav>
              <h1>2027 California SaaS Sales Tax Calculator (SB 122 &amp; Nexus)</h1>
              <p className="tg-hero-lede">
                Calculate California SB 122 software &amp; SaaS tax rates
                (<strong>7.25%–11.25%</strong>), test the{" "}
                <strong>$500,000</strong> economic nexus threshold, and verify the{" "}
                <strong>$5M</strong> large-purchaser direct-pay rule.
              </p>
            </div>
          </header>

          <dl className="tg-facts">
            <div className="tg-fact">
              <dt>Statewide base rate</dt>
              <dd>7.25%</dd>
            </div>
            <div className="tg-fact">
              <dt>Combined range (26 cities)</dt>
              <dd>7.25–11.25%</dd>
            </div>
            <div className="tg-fact">
              <dt>Economic nexus</dt>
              <dd>$500,000<small>Dollar-only test · AB 147</small></dd>
            </div>
            <div className="tg-fact">
              <dt>Direct-pay shift</dt>
              <dd>$5M<small>Per single buyer · SB 122</small></dd>
            </div>
            <div className="tg-fact">
              <dt>Effective</dt>
              <dd>Jan 1, 2027<small>Regs approved Dec 10, 2026</small></dd>
            </div>
          </dl>

          <div className="tg-widget-frame" id="calculator">
            <TaxCalculatorWidget initialState="CA" initialCity="San Francisco" />
          </div>
        </div>

        {/* Contextual Internal Links Box: Compliance Steps */}
        <section aria-label="California SaaS compliance steps" className="tg-worked">
          <div className="tg-worked-head">
            <h2>Before January 1, 2027: California SaaS compliance steps</h2>
            <span className="tg-worked-meta">Three moves</span>
          </div>
          <div className="tg-worked-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
            <div>
              <div className="tg-worked-title">1. Exemption &amp; resale certificates</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Collect and validate CDTFA-230 resale certificates and direct-payment
                certificates before invoicing with our{" "}
                <Link href="/exemptions/">
                  <strong>Exemption Certificate Manager &rarr;</strong>
                </Link>
              </p>
            </div>
            <div>
              <div className="tg-worked-title">2. Enterprise $5M direct-pay</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Identify accounts with more than $5M in California digital receipts
                and shift reporting to the buyer using our{" "}
                <Link href="/california-sb-122-5m-direct-pay/">
                  <strong>$5M Direct-Pay Eligibility Checker &rarr;</strong>
                </Link>
              </p>
            </div>
            <div>
              <div className="tg-worked-title">3. Automated district sourcing</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Automate multi-district rates and simplify return filing with the{" "}
                <Link href="/best-saas-sales-tax-software/">
                  <strong>Best SaaS Sales Tax Software guide &rarr;</strong>
                </Link>
              </p>
            </div>
          </div>
        </section>

        <ManagedServiceBox contextNote="Selling into California before SB 122 takes effect? Hand off your CDTFA-230 resale certificates and $5M direct-pay review so nothing slips through before January 1, 2027." />

        {/* Complete 2027 Guide to California SB 122 */}
        <section className="tg-guide" aria-labelledby="ca-guide-title">
          <h2 id="ca-guide-title">Complete 2027 guide to California SB 122 SaaS sales tax</h2>
          <p className="tg-guide-sub">
            What changes on January 1, 2027, what stays exempt, and how to bill
            correctly in every California district.
          </p>

          <h3 id="ca-overview">1. Why California changed SaaS taxability in 2027</h3>
          <p>
            For decades, California treated remotely accessed Software-as-a-Service
            (SaaS) and electronically downloaded prewritten software as nontaxable
            because no physical storage media changed hands. That changed on{" "}
            <strong>June 29, 2026</strong>, when California enacted{" "}
            <strong>Senate Bill 122 (SB 122)</strong> (Stats. 2026, ch. 23).
            Beginning <strong>January 1, 2027</strong>, prewritten computer
            software and remotely accessed SaaS are treated as tangible personal
            property subject to California sales and use tax (
            <a href={OFFICIAL_SOURCES.pwcCa} target="_blank" rel="noopener noreferrer">
              PwC Tax Insights
            </a>
            ;{" "}
            <a href={OFFICIAL_SOURCES.cdtfaL1036} target="_blank" rel="noopener noreferrer">
              CDTFA Special Notice L-1036
            </a>
            ).
          </p>
          <p>
            Unlike states that apply a single flat statewide rate to digital
            subscriptions, California imposes both a{" "}
            <strong>7.25% statewide base rate</strong> and overlapping city,
            county, transit, and special-purpose <strong>district taxes</strong>.
            Combined rates across the 26 cities in our schedule range from{" "}
            <strong>7.25% up to 11.25%</strong> depending on the customer&apos;s
            exact location (
            <a href={OFFICIAL_SOURCES.cdtfaDigitalGuide} target="_blank" rel="noopener noreferrer">
              CDTFA Digital Products Tax Guide
            </a>
            ). For B2B and B2C SaaS companies billing California customers, failing
            to configure district-level tax collection before January 1, 2027 can
            create immediate uncollected-tax liability on every renewal and new
            subscription.
          </p>

          <h3>2. What software &amp; digital products are taxable vs. exempt?</h3>
          <p>
            Not every digital product or software engagement is taxed under SB 122.
            Finance and legal teams should map every SKU in their billing system
            (Stripe, Chargebee, NetSuite, or Zuora) against the statutory taxability
            matrix below before 2027 billing begins:
          </p>
          <div className="tg-table-wrap">
            <table className="tg-table">
              <thead>
                <tr>
                  <th>Product / service category</th>
                  <th>2027 CA SB 122 status</th>
                  <th>Compliance notes</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>Prewritten SaaS (B2B &amp; B2C)</strong>
                  </td>
                  <td>May be taxable; confirm the transaction and destination rate</td>
                  <td>
                    Standard cloud-hosted subscriptions, seat-based licenses, and
                    usage-metered prewritten software accessed remotely by CA users.
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Electronically delivered prewritten software</strong>
                  </td>
                  <td>May be taxable; confirm the transaction and destination rate</td>
                  <td>
                    Downloaded desktop apps, plugins, and on-premise installers sold
                    without physical media.
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Fully custom software</strong>
                  </td>
                  <td>Exempt</td>
                  <td>
                    Bespoke software designed and written specifically for a single
                    client under a custom Statement of Work (SOW).
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Software deployed solely outside California</strong>
                  </td>
                  <td>Exempt</td>
                  <td>
                    Subscriptions billed to a California corporate headquarters where
                    100% of users/seats operate outside California (retain written
                    seat-location records).
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Digital books, streamed audio/video &amp; video games</strong>
                  </td>
                  <td>Exempt</td>
                  <td>
                    Excluded from SB 122&apos;s prewritten software and SaaS scope per
                    published guidance (
                    <a href={OFFICIAL_SOURCES.cdtfaL1036} target="_blank" rel="noopener noreferrer">
                      CDTFA Special Notice L-1036
                    </a>
                    ).
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Digital assets / crypto &amp; digital infrastructure</strong>
                  </td>
                  <td>Exempt</td>
                  <td>
                    Pure infrastructure/hosting exclusions and digital assets are
                    carved out; verify bundled IaaS + SaaS invoices separately.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="tg-table-note">
            AI-enabled prewritten software is taxable under SB 122 even when it
            generates tailored outputs. Separately stated support is nontaxable;
            updates and enhancements are taxable.
          </p>

          <h3 id="ca-nexus">3. California economic nexus threshold ($500,000 rule)</h3>
          <p>
            Even if your SaaS company has zero employees, offices, or servers in
            California, you must register with the{" "}
            <strong>California Department of Tax and Fee Administration (CDTFA)</strong>{" "}
            and collect tax if your combined sales of tangible personal property and
            taxable SaaS into California exceed <strong>$500,000</strong> in the
            current or preceding calendar year.
          </p>
          <p>
            <strong>Key nexus nuances for SaaS founders:</strong>
          </p>
          <ul>
            <li>
              <strong>No transaction-count test:</strong> unlike older state laws
              with a 200-transaction trigger, California uses a pure{" "}
              <strong>$500,000 dollar threshold</strong>—high-volume, low-price
              PLG apps under $500K in CA revenue do not trigger economic nexus
              solely from having 200+ users.
            </li>
            <li>
              <strong>Gross sales include resale &amp; related entities:</strong>{" "}
              under CDTFA AB 147 rules, exempt sales for resale,
              marketplace-facilitated sales, and sales by related persons all count
              toward the $500,000 test, and tax collection begins prospectively{" "}
              <em>after</em> the crossing transaction.
            </li>
            <li>
              <strong>Statewide district tax nexus applies immediately:</strong>{" "}
              once you cross $500,000 statewide in California, you must collect the
              applicable tax on taxable sales, using the sourcing rules that
              apply to the transaction. SB 122 refers to the purchaser&apos;s known
              address in the seller&apos;s records for remote, non-in-person sales.
              A Multiple Points of Use certificate may apply only when its
              requirements are met; it is not a general billing-address override.
            </li>
            <li>
              <strong>Review physical presence separately:</strong> offices,
              employees, agents, and other in-state activities may create nexus
              independently of the economic sales threshold. Their treatment
              depends on the facts and applicable law.
            </li>
          </ul>

          <h3 id="ca-direct-pay">4. The $5,000,000 large-purchaser direct-pay shift</h3>
          <p>
            Enterprise software contracts often span thousands of seats across
            multiple California counties and other states. To reduce multi-site
            sourcing friction for very large deals, SB 122 introduces a{" "}
            <strong>$5,000,000 single-buyer direct-pay shift</strong>: when a
            vendor&apos;s California receipts from electronically delivered or
            remotely accessed digital products sold to a single legal entity exceed{" "}
            <strong>$5,000,000</strong> in 2027 (or the current or preceding
            calendar year starting January 1, 2028), sales/use tax reporting shifts
            from the SaaS vendor to the buyer on the entire triggering transaction
            via a <strong>CDTFA Use Tax Direct Payment Permit (Form CDTFA-400-DP)</strong>{" "}
            (
            <a href={OFFICIAL_SOURCES.hcvtCa} target="_blank" rel="noopener noreferrer">
              HCVT CDTFA Guidance
            </a>
            ).
          </p>
          <p>
            Important exceptions under CDTFA Emergency Regulation 1600.1 (approved
            by the Office of Administrative Law on December 10, 2026, operative
            January 1, 2027): insurance companies are excluded from the $5M shift
            (vendors remain liable), separate affiliates are not aggregated, and
            buyers over $5M may request a written CDTFA waiver to leave collection
            with the vendor. Vendors must collect a valid{" "}
            <strong>Use Tax Direct Payment Exemption Certificate</strong> (a permit
            copy alone is not enough) to substantiate zero-tax invoicing during an
            audit. Test any enterprise contract with our dedicated{" "}
            <Link href="/california-sb-122-5m-direct-pay/">
              California SB 122 $5M Direct-Pay Checker
            </Link>
            .
          </p>

          <h3 id="ca-rates">5. California city SaaS tax rates &amp; worked examples</h3>
          <p>
            Below are combined rates for{" "}
            <strong>26 California cities</strong>—including major Silicon Valley
            software buyer hubs like{" "}
            <strong>Palo Alto, Mountain View, Sunnyvale, Santa Clara, and San Jose</strong>,
            along with Southern California tech hubs like{" "}
            <strong>Irvine, Los Angeles, Pasadena, and San Diego</strong>. Sample
            calculations illustrate tax obligations on a{" "}
            <strong>$10,000 monthly invoice</strong> and a{" "}
            <strong>$100,000 annual enterprise contract</strong>:
          </p>
          <div className="tg-table-wrap">
            <table className="tg-table">
              <thead>
                <tr>
                  <th>City</th>
                  <th>County</th>
                  <th>State + district</th>
                  <th className="tg-rate">Combined</th>
                  <th className="tg-rate">Tax on $10,000</th>
                  <th className="tg-rate">Tax on $100,000</th>
                </tr>
              </thead>
              <tbody>
                {CA_RATES.map((c) => {
                  const isFlagship = FLAGSHIP_CA_CITIES.includes(c.city as any);
                  return (
                    <tr key={c.city}>
                      <td className="tg-city">
                        <Link href={`/california/${slugifyCity(c.city)}/`}>
                          {c.city} &rarr;
                        </Link>
                      </td>
                      <td>{c.county}</td>
                      <td>
                        {formatPct(c.stateRate)} + {formatPct(c.districtRate)}
                      </td>
                      <td className="tg-rate">{formatPct(c.totalRate)}</td>
                      <td className="tg-num">{formatCurrency(10_000 * c.totalRate)}</td>
                      <td className="tg-num">{formatCurrency(100_000 * c.totalRate)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="tg-table-note">
            Rates reflect California&apos;s 7.25% statewide base rate plus local
            city, county, and transit district taxes effective for 2027. Select any
            city in the calculator above for instant district breakdowns.
          </p>

          <h3 id="ca-checklist">6. Step-by-step 2027 California SB 122 readiness checklist</h3>
          <ol className="tg-steps">
            <li>
              <strong>Audit 2026 California revenue:</strong> sum all 2026
              California customer invoices to verify whether you exceed the
              $500,000 economic nexus threshold entering January 1, 2027.
            </li>
            <li>
              <strong>Clean customer address data:</strong> California district tax
              boundaries frequently cut through 5-digit ZIP codes. Collect full
              street addresses or 9-digit ZIP+4 codes in your checkout and CRM.
            </li>
            <li>
              <strong>Separate taxable &amp; exempt SKUs:</strong> split prewritten
              SaaS subscriptions from exempt custom engineering, implementation
              consulting, or non-CA seat deployments on separate invoice line items.
            </li>
            <li>
              <strong>Register with the CDTFA:</strong> obtain a California
              Seller&apos;s Permit or Certificate of Registration – Use Tax via the
              CDTFA online portal before your first taxable 2027 billing cycle.
            </li>
            <li>
              <strong>Collect direct-pay &amp; resale certificates:</strong> reach
              out early to enterprise buyers over $5M or channel resellers to
              collect CDTFA certificates before invoicing.
            </li>
            <li>
              <strong>Automate district rates &amp; filing:</strong> if you bill
              dozens of California cities, evaluate automated tools in our{" "}
              <Link href="/best-saas-sales-tax-software/">
                Best SaaS Sales Tax Software guide
              </Link>
              .
            </li>
          </ol>

          <h3 id="ca-faq">7. Frequently asked questions: California SB 122 SaaS tax</h3>
          <div className="tg-faq">
            {CA_STATE_FAQS.map((faq, idx) => (
              <details key={idx} open={idx === 0}>
                <summary>{faq.q}</summary>
                <p className="tg-faq-a">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Official California Tax Sources & Outbound Citations */}
        <aside className="tg-sources" aria-label="California tax sources">
          <h2>Official California tax sources &amp; legal citations</h2>
          <ul>
            <li>
              <a
                href={OFFICIAL_SOURCES.cdtfaRates}
                target="_blank"
                rel="noopener noreferrer"
              >
                California Department of Tax and Fee Administration (CDTFA) — City
                &amp; County Sales and Use Tax Rates
              </a>
              : official rate tables for California cities and special tax
              districts.
            </li>
            <li>
              <a
                href="https://www.cdtfa.ca.gov/industry/wayfair.htm"
                target="_blank"
                rel="noopener noreferrer"
              >
                CDTFA — AB 147 Out-of-State Retailers Economic Nexus Guide
              </a>
              : statutory criteria and registration guidance for vendors exceeding
              the $500,000 threshold.
            </li>
            <li>
              <a
                href={OFFICIAL_SOURCES.caSb122}
                target="_blank"
                rel="noopener noreferrer"
              >
                California State Legislature — Senate Bill 122 (SB 122)
              </a>
              : full statutory text establishing sales and use tax treatment for
              prewritten software and SaaS effective January 1, 2027 (Stats. 2026,
              ch. 23).
            </li>
            <li>
              <a
                href="https://www.cdtfa.ca.gov/lawguides/vol1/sutr/1699-6.html"
                target="_blank"
                rel="noopener noreferrer"
              >
                CDTFA — Regulation 1699.6 (Use Tax Direct Payment Permits)
              </a>
              : eligibility, permit, and seller-relief rules for direct payment
              permits.
            </li>
          </ul>
        </aside>

        <p className="tg-crosslink">
          Selling into Colorado too? Switch to the{" "}
          <Link href="/colorado-saas-sales-tax-calculator/">
            Colorado HB 26-1223 SaaS Sales Tax Calculator
          </Link>
          , test a large enterprise deal on the{" "}
          <Link href="/california-sb-122-5m-direct-pay/">
            California SB 122 $5M Direct-Pay Checker
          </Link>
          , run our free 2-minute{" "}
          <Link href="/readiness-check/">2027 Audit Readiness Check</Link>, or return to the{" "}
          <Link href="/">SaaSTaxCalc homepage</Link>.
        </p>
      </article>
    </BrandPageShell>
  );
}
