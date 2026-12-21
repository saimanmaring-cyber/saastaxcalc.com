import type { Metadata } from "next";
import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import TaxCalculatorWidget from "@/components/tax/TaxCalculatorWidget";
import MobileCalculatorHero from "@/components/tax/MobileCalculatorHero";
import "@/components/marketing/TaxGuidePages.css";
import {
  CO_RATES,
  FLAGSHIP_CO_CITIES,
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

const PAGE_PATH = "/colorado-saas-sales-tax-calculator/";
const PAGE_TITLE = "2027 Colorado SaaS Sales Tax Calculator (HB 26-1223 Rates)";
const PAGE_DESC =
  "Free 2027 Colorado SaaS sales tax calculator for HB 26-1223. Check city rates, the $100K nexus test, SUTS filing, and negotiated exemptions.";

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

const CO_STATE_FAQS = [
  {
    q: "Is SaaS taxable in Colorado in 2026 vs. 2027?",
    a: "Through December 31, 2026, the State of Colorado does not impose state sales tax on remotely accessed Software-as-a-Service (SaaS) or electronically delivered prewritten software because no tangible storage media is transferred. However, self-collecting home-rule cities (including Denver and Boulder) have historically taxed software and SaaS locally under municipal tax codes. Effective January 1, 2027, Colorado House Bill 26-1223 (HB 26-1223) extends Colorado's 2.90% statewide sales tax to standardized downloaded software, cloud SaaS subscriptions, and mobile applications.",
  },
  {
    q: "What qualifies for the HB 26-1223 negotiated license agreement exemption?",
    a: "Under HB 26-1223, software is exempt from Colorado state and state-administered sales tax if it is governed by an individually negotiated, written negotiable license agreement signed by authorized representatives of both parties before or at the time of access (authenticated e-signatures like DocuSign qualify; automated click-through or boilerplate Terms of Service do not). Note that this exemption applies only to state and state-administered taxes—Colorado's self-collecting home-rule cities (such as Denver and Boulder) set their own local software tax rules independently.",
  },
  {
    q: "How do Colorado home-rule cities and the SUTS portal work for SaaS?",
    a: "Colorado has a decentralized sales tax structure where many municipalities—including Denver, Boulder, Colorado Springs, and Aurora—have local tax rules. Home-rule status, collection, and filing options vary by jurisdiction; check the current CDOR directory and contact the city where required. Remote sellers can register, look up single-address GIS rates, and remit state and participating home-rule sales taxes via the Colorado Sales and Use Tax System (SUTS) portal at tax.colorado.gov/SUTS-info. Cities that do not participate in SUTS still require separate registration and filing, and home-rule software taxability can differ from the state rules.",
  },
  {
    q: "What is Colorado's economic nexus threshold for SaaS companies?",
    a: "A remote SaaS seller establishes economic nexus in Colorado if its total gross retail sales (excluding wholesale sales) delivered into Colorado exceed $100,000 in the current or preceding calendar year. There is no 200-transaction threshold. When you cross $100,000 in the current year, collection begins on the first day of the first month starting at least 90 days after crossing the threshold. Sellers below $100,000 who do not collect tax should also review Colorado's non-collecting retailer notice and reporting rules.",
  },
  {
    q: "Can B2B SaaS buyers use a resale or exemption certificate in Colorado?",
    a: "Yes. If a B2B purchaser buys software licenses strictly for resale, sublicensing, or integration into a product that will be resold in the ordinary course of business, they can provide a Colorado Declaration of Wholesale or Entity Sales Tax Exemption (Form DR 5002) or a Multistate Tax Commission (MTC) uniform certificate. For enterprise deals qualifying under the negotiated license exemption, vendors should preserve executed MSAs, redline records, and mutual signature blocks in lieu of a standard resale certificate.",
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
    { name: "Colorado SaaS Sales Tax Calculator", path: PAGE_PATH },
  ]),
  softwareAppNode({
    name: "Colorado SaaS Sales Tax Calculator (2027)",
    url: `https://saastaxcalc.com${PAGE_PATH}`,
    description:
      "Free calculator for Colorado HB 26-1223 SaaS and software sales tax: 20 city rates, the $100,000 economic nexus test, home-rule vs. state-collected rules, and the negotiated license exemption.",
    featureList: [
      "Colorado HB 26-1223 SaaS tax rate calculator",
      "20 Colorado home-rule and state-collected city rates",
      "Colorado $100,000 economic nexus check",
      "Negotiated license agreement exemption checker",
    ],
  }),
  faqNode(CO_STATE_FAQS),
  howToNode({
    name: "2027 Colorado HB 26-1223 compliance checklist",
    description:
      "Five steps SaaS vendors should finish before January 1, 2027 to collect Colorado state and state-administered sales tax on software correctly.",
    steps: [
      {
        name: "Check 2026 Colorado retail revenue",
        text: "Confirm whether combined Colorado sales crossed $100,000 in 2026 or are on pace to cross $100,000 in 2027.",
      },
      {
        name: "Audit contract types",
        text: "Tag self-serve click-through subscriptions as taxable while isolating individually negotiated, signed enterprise MSAs for legal review under HB 26-1223.",
      },
      {
        name: "Register for Colorado SUTS",
        text: "Set up your state sales tax account with the Colorado Department of Revenue and enroll in SUTS to cover participating home-rule cities.",
      },
      {
        name: "Use street-level sourcing",
        text: "Colorado special districts (RTD, CD, county lines) change street-by-street—for example, Aurora spans Arapahoe, Adams, and Douglas counties.",
      },
      {
        name: "Consider automation for home-rule filings",
        text: "Filing multiple Colorado home-rule returns manually each month or quarter is error-prone; compare automated platforms in the Best SaaS Sales Tax Software guide.",
      },
    ],
  }),
]);

export default function ColoradoCalculatorPage() {
  return (
    <BrandPageShell compactMain hideKicker>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />

      {/* Mobile-Only Exact Calculator Design (hidden on desktop >= 769px) */}
      <MobileCalculatorHero
        initialState="CO"
        initialCity="Denver"
        title="Colorado Tax Calculator"
        subtitle="CO HB 26-1223 · 2.90% + local"
      />

      <article className="tg-page">
        {/* Desktop-Only Hero & Calculator */}
        <div className="desk-home-only">
          <header className="tg-hero">
            <div className="tg-seal" aria-hidden="true">
              <div className="tg-seal-inner">
                <span className="tg-seal-kicker">Colorado · 2027</span>
                <span className="tg-seal-number">2.90% base</span>
                <span className="tg-seal-note">HB 26-1223 combined</span>
              </div>
            </div>
            <div className="tg-hero-inner">
              <nav aria-label="Breadcrumb" className="tg-breadcrumb">
                <Link href="/">Home</Link>
                <span aria-hidden="true">›</span>
                <span aria-current="page">Colorado SaaS Sales Tax Calculator</span>
              </nav>
              <h1>2027 Colorado SaaS Sales Tax Calculator (HB 26-1223 Rates)</h1>
              <p className="tg-hero-lede">
                Calculate Colorado HB 26-1223 SaaS &amp; software tax rates
                (<strong>2.90% state; combined rates vary by address, with some published locations reaching 11.2%</strong>),
                test the <strong>$100,000</strong> economic nexus threshold, and
                check the <strong>negotiated license</strong> exemption.
              </p>
            </div>
          </header>

          <dl className="tg-facts">
            <div className="tg-fact">
              <dt>State base rate</dt>
              <dd>2.90%</dd>
            </div>
            <div className="tg-fact">
              <dt>Combined range</dt>
              <dd>Rates vary<small>Use address lookup</small></dd>
            </div>
            <div className="tg-fact">
              <dt>Economic nexus</dt>
              <dd>$100,000<small>Dollar-only test</small></dd>
            </div>
            <div className="tg-fact">
              <dt>Home-rule cities</dt>
              <dd>Many<small>Check jurisdiction</small></dd>
            </div>
            <div className="tg-fact">
              <dt>Effective</dt>
              <dd>Jan 1, 2027<small>HB 26-1223</small></dd>
            </div>
          </dl>

          <div className="tg-widget-frame" id="calculator">
            <TaxCalculatorWidget initialState="CO" initialCity="Denver" />
          </div>
        </div>

        {/* Contextual Internal Links Box: Compliance Steps */}
        <section aria-label="Colorado SaaS compliance steps" className="tg-worked">
          <div className="tg-worked-head">
            <h2>Before January 1, 2027: Colorado SaaS compliance steps</h2>
            <span className="tg-worked-meta">Three moves</span>
          </div>
          <div
            className="tg-worked-grid"
            style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}
          >
            <div>
              <div className="tg-worked-title">1. Sort your contracts</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Separate click-through subscriptions (taxable) from individually
                negotiated, signed licenses (state-exempt) with our{" "}
                <Link href="/colorado-negotiated-license-exemption/">
                  <strong>CO Negotiated License Exemption Test &rarr;</strong>
                </Link>
              </p>
            </div>
            <div>
              <div className="tg-worked-title">2. Certificate collection</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Collect DR 5002 resale and entity certificates before invoicing with
                our{" "}
                <Link href="/exemptions/">
                  <strong>Exemption Certificate Manager &rarr;</strong>
                </Link>
              </p>
            </div>
            <div>
              <div className="tg-worked-title">3. Home-rule filing</div>
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.55, color: "var(--tg-ink-soft)" }}>
                Automate multi-city rates and home-rule returns with the{" "}
                <Link href="/best-saas-sales-tax-software/">
                  <strong>Best SaaS Sales Tax Software guide &rarr;</strong>
                </Link>
              </p>
            </div>
          </div>
        </section>

        {/* Worked Invoice Examples */}
        <section className="tg-worked" aria-label="Worked Colorado invoice tax examples">
          <div className="tg-worked-head">
            <h2>Two worked invoice examples: click-through vs. negotiated license</h2>
            <span className="tg-worked-meta">CO HB 26-1223 · Denver &amp; Boulder rates</span>
          </div>
          <div className="tg-worked-grid">
            <div>
              <p className="tg-worked-title">Example 1 · Click-through B2B SaaS (Denver)</p>
              <p className="tg-worked-title" style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 12 }}>
                $25,000/yr standard SaaS license in Denver
              </p>
              <ul className="tg-worked-lines">
                <li>
                  <span>Subscription</span>
                  <strong>$25,000.00</strong>
                </li>
                <li>
                  <span>Denver rate</span>
                  <span>Illustrative sample rate; verify by address</span>
                </li>
                <li>
                  <span>Sales tax due</span>
                  <strong className="tg-due">Calculate after address and taxability review</strong>
                </li>
                <li>
                  <span>Total invoiced</span>
                  <strong>$25,000 plus confirmed tax, if applicable</strong>
                </li>
              </ul>
            </div>
            <div>
              <p className="tg-worked-title">Example 2 · Negotiated enterprise MSA (Boulder)</p>
              <p className="tg-worked-title" style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 12 }}>
                $50,000/yr negotiated enterprise SaaS in Boulder
              </p>
              <ul className="tg-worked-lines">
                <li>
                  <span>Contract value</span>
                  <strong>$50,000.00</strong>
                </li>
                <li>
                  <span>Agreement type</span>
                  <span>Individually negotiated written MSA</span>
                </li>
                <li>
                  <span>State tax (HB 26-1223)</span>
                  <strong className="tg-saved">Potential state-level exclusion; review eligibility</strong>
                </li>
                <li>
                  <span>State tax savings (2.90%)</span>
                  <strong className="tg-saved">Not calculated; depends on agreement and rules</strong>
                </li>
              </ul>
            </div>
            <div className="tg-worked-note">
              <p style={{ margin: "0 0 8px" }}>
                A standard click-through license does not meet the negotiated-license
                exemption by itself. Check software taxability, the purchaser address,
                and Denver&apos;s current registration and filing options before
                collecting or remitting tax.
              </p>
              <p style={{ margin: 0 }}>
                <em>
                  *The calculation above does not determine Boulder&apos;s local
                  treatment. Confirm the current municipality rules, filing options,
                  and address-specific rate directly before relying on an estimate.
                </em>
              </p>
            </div>
          </div>
        </section>

        {/* Guide Panel */}
        <section className="tg-guide" aria-labelledby="co-guide-title">
          <h2 id="co-guide-title">Complete 2027 guide to Colorado HB 26-1223 SaaS sales tax</h2>
          <p className="tg-guide-sub">
            What changes on January 1, 2027, which contracts stay exempt, and how
            to handle Colorado&apos;s home-rule cities.
          </p>

          <h3 id="co-overview">1. What Colorado HB 26-1223 changes on January 1, 2027</h3>
          <p>
            Signed into law on <strong>June 4, 2026</strong> (Session Laws 2026,
            ch. 379) and effective <strong>January 1, 2027</strong>,{" "}
            <strong>Colorado House Bill 26-1223 (HB 26-1223)</strong> modernizes
            Colorado&apos;s software tax rules by extending Colorado&apos;s{" "}
            <strong>2.90% statewide sales tax</strong> to standardized downloaded
            software, remotely accessed Software-as-a-Service (SaaS), and mobile
            applications (
            <a href={OFFICIAL_SOURCES.rskCo} target="_blank" rel="noopener noreferrer">
              RSK Advisors
            </a>
            ;{" "}
            <a href={OFFICIAL_SOURCES.salesTaxCo} target="_blank" rel="noopener noreferrer">
              Sales.tax HB 26-1223 Brief
            </a>
            ).
          </p>
          <p>
            While Colorado&apos;s 2.90% state rate looks modest on paper, Colorado
            is one of the most decentralized local tax states in the United States.
            When you layer county taxes, Regional Transportation District (RTD),
            Scientific and Cultural Facilities District (CD), and municipal taxes on
            top of the state base, some published city examples reach 11.2%. This calculator covers a selected list, not every jurisdiction or address; confirm current rates with Colorado tax resources.
          </p>

          <h3>2. Taxable vs. exempt software under HB 26-1223</h3>
          <p>
            Colorado draws a sharper statutory line around <em>how</em> a software
            license is contracted than most other US states. Review your product
            catalog and legal contract templates against this matrix:
          </p>
          <div className="tg-table-wrap">
            <table className="tg-table">
              <thead>
                <tr>
                  <th>Software / contract category</th>
                  <th>2027 CO HB 26-1223 status</th>
                  <th>Key compliance distinction</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>Prewritten SaaS (click-through ToS)</strong>
                  </td>
                  <td>Taxable (2.90% state + local)</td>
                  <td>
                    Self-serve subscriptions, standard online sign-ups, and
                    non-negotiated click-through or shrink-wrap agreements.
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Downloaded prewritten software &amp; mobile apps</strong>
                  </td>
                  <td>Taxable (2.90% state + local)</td>
                  <td>
                    Electronically delivered desktop tools, plugins, and paid mobile
                    applications.
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Individually negotiated, signed license</strong>
                  </td>
                  <td>Exempt (state level)</td>
                  <td>
                    Enterprise software governed by an individually negotiated and
                    mutually signed license agreement—see our{" "}
                    <Link href="/colorado-negotiated-license-exemption/">
                      CO Negotiated License Exemption Test
                    </Link>
                    .
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>Custom software for a particular user</strong>
                  </td>
                  <td>Exempt</td>
                  <td>
                    Bespoke software engineered exclusively for one client under a
                    custom Statement of Work (SOW).
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="tg-table-note">
            Click-through, browse-wrap, shrink-wrap, or account-creation acceptance
            never counts as a signature under HB 26-1223, and a standard form
            agreement does not qualify even if it is signed. An exempt contract at
            the state level can still be taxable in Denver or Boulder—home-rule
            cities write their own rules.
          </p>

          <h3 id="co-nexus">3. Colorado&apos;s $100,000 economic nexus rule (all retail sales count)</h3>
          <p>
            Out-of-state SaaS vendors establish Colorado economic nexus if their{" "}
            <strong>total Colorado retail sales exceed $100,000</strong> in either
            the current or preceding calendar year. Three key points:
          </p>
          <ul>
            <li>
              <strong>Five times lower than California:</strong> Colorado&apos;s
              $100,000 threshold triggers much earlier for growing startups and
              mid-market SaaS companies than California&apos;s $500,000 cutoff.
            </li>
            <li>
              <strong>All Colorado retail sales count:</strong> even if a portion of
              your Colorado revenue comes from non-SaaS products or exempt
              transactions, confirm whether total Colorado retail sales cross
              $100,000 before assuming you have no filing duty.
            </li>
            <li>
              <strong>No transaction-count trigger:</strong> Colorado uses purely a
              dollar volume test ($100,000). There is no 200-transaction count
              threshold to track.
            </li>
          </ul>

          <h3 id="co-homerule">4. Colorado local tax administration</h3>
          <p>
            Unlike state-administered jurisdictions where the Colorado Department of
            Revenue collects both state and local tax on a single return, many{" "}
            <strong>Colorado municipalities</strong>—including{" "}
            <strong>Denver, Boulder, Colorado Springs, Aurora, and Fort Collins</strong>
            —are <strong>self-collecting home-rule cities</strong>. Each home-rule
            city can administer local sales tax ordinances, filing requirements,
            and exemptions. Check the Department&apos;s current jurisdiction list
            and contact the city when its rules apply.
          </p>
          <p>
            To reduce multi-city filing friction, Colorado operates the{" "}
            <strong>Sales and Use Tax System (SUTS)</strong>, a unified portal that
            lets remote sellers register and remit state tax plus participating
            home-rule municipal taxes in one place. Before January 1, 2027, verify
            whether each home-rule city where you have customers participates in
            SUTS and whether its local SaaS taxability matches state HB 26-1223
            rules. Cities that do not participate require separate registration and
            filing directly with the city.
          </p>

          <h3 id="co-rates">5. Selected Colorado city rate examples</h3>
          <p>
            Below is a static rate sample for{" "}
            <strong>20 selected Colorado municipalities</strong>. It does not classify
            SUTS participation or determine which authority administers a local tax.
            The arithmetic uses the listed sample rate on a{" "}
            <strong>$10,000 invoice</strong> and a{" "}
            <strong>$100,000 annual contract</strong>:
          </p>
          <div className="tg-table-wrap">
            <table className="tg-table">
              <thead>
                <tr>
                  <th>City</th>
                  <th>County</th>
                  <th>Local administration</th>
                  <th>State + local</th>
                  <th className="tg-rate">Combined sample rate</th>
                  <th className="tg-rate">Sample amount on $10,000</th>
                  <th className="tg-rate">Sample amount on $100,000</th>
                </tr>
              </thead>
              <tbody>
                {CO_RATES.map((c) => {
                  return (
                    <tr key={c.city}>
                      <td className="tg-city">
                        <Link href={`/colorado/${slugifyCity(c.city)}/`}>
                          {c.city} &rarr;
                        </Link>
                      </td>
                      <td>{c.county}</td>
                      <td>
                        <span className="tg-chip tg-chip--alt">
                          Confirm with DOR and municipality
                        </span>
                      </td>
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
            These figures come from a static city-level sample and may not match
            the purchaser&apos;s street address, current effective date, or local
            administration rules. They are arithmetic illustrations, not tax
            liability estimates. Confirm the address and current rate with
            Colorado DOR and the relevant municipality before invoicing.
          </p>

          <h3 id="co-checklist">6. Step-by-step 2027 Colorado HB 26-1223 compliance checklist</h3>
          <ol className="tg-steps">
            <li>
              <strong>Check 2026 Colorado retail revenue:</strong> confirm whether
              combined Colorado sales crossed $100,000 in 2026 or are on pace to
              cross $100,000 in 2027.
            </li>
            <li>
              <strong>Audit contract types:</strong> tag self-serve click-through
              subscriptions as taxable while isolating individually negotiated,
              signed enterprise MSAs for legal review under HB 26-1223.
            </li>
            <li>
              <strong>Register for Colorado SUTS:</strong> set up your state sales
              tax account with the Colorado Department of Revenue and enroll in SUTS
              to cover participating home-rule cities.
            </li>
            <li>
              <strong>Use street-level sourcing:</strong> Colorado special districts
              (RTD, CD, county lines) change street-by-street—for example, Aurora
              spans both Arapahoe and Adams counties.
            </li>
            <li>
              <strong>Consider automation for home-rule filings:</strong> filing
              multiple Colorado home-rule returns manually each month or quarter is
              error-prone; compare automated platforms on our{" "}
              <Link href="/best-saas-sales-tax-software/">
                Best SaaS Sales Tax Software guide
              </Link>
              .
            </li>
          </ol>

          <h3 id="co-faq">7. Frequently asked questions: Colorado HB 26-1223 SaaS tax</h3>
          <div className="tg-faq">
            {CO_STATE_FAQS.map((faq, idx) => (
              <details key={idx} open={idx === 0}>
                <summary>{faq.q}</summary>
                <p className="tg-faq-a">{faq.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Official Colorado Tax Sources & Outbound Citations */}
        <aside className="tg-sources" aria-label="Colorado tax sources">
          <h2>Official Colorado tax sources &amp; legal citations</h2>
          <ul>
            <li>
              <a
                href={OFFICIAL_SOURCES.coDr1002}
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado Department of Revenue — DR 1002 (Colorado Sales/Use Tax
                Rates)
              </a>
              : official rate reference covering state, county, city, and special
              district (RTD, CD) rates and home-rule reporting designations.
            </li>
            <li>
              <a
                href={OFFICIAL_SOURCES.coSuts}
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado Department of Revenue — Sales &amp; Use Tax System (SUTS)
              </a>
              : centralized registration and multi-jurisdiction remittance portal
              for remote sellers and participating home-rule municipalities.
            </li>
            <li>
              <a
                href="https://tax.colorado.gov/changes-taxability-computer-software"
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado Department of Revenue — Changes to Taxability of Computer
                Software (HB 26-1223)
              </a>
              : the Department&apos;s October 2026 software publication covering
              the negotiated license exemption and transition rules.
            </li>
            <li>
              <a
                href={OFFICIAL_SOURCES.coHb261223}
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado General Assembly — House Bill 26-1223 (HB 26-1223)
              </a>
              : statutory text modernizing sales tax on standardized software,
              prewritten SaaS, and digital goods effective January 1, 2027.
            </li>
          </ul>
        </aside>

        <p className="tg-crosslink">
          Selling into California too? Switch to the{" "}
          <Link href="/california-saas-sales-tax-calculator/">
            California SB 122 SaaS Sales Tax Calculator
          </Link>
          , test an enterprise contract on the{" "}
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
