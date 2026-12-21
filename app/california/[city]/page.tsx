import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BrandPageShell from "@/components/layout/BrandPageShell";
import EmailCapture from "@/components/marketing/EmailCapture";
import TaxCalculatorWidget from "@/components/tax/TaxCalculatorWidget";
import MobileCalculatorHero from "@/components/tax/MobileCalculatorHero";
import {
  CA_RATES,
  CITY_INSIGHTS,
  OFFICIAL_SOURCES,
  formatCurrency,
  formatPct,
  getCityBySlug,
  getFlagshipCities,
  slugifyCity,
} from "@/lib/tax/taxData";

interface PageProps {
  params: Promise<{ city: string }>;
}

export function generateStaticParams() {
  return CA_RATES.map(({ city }) => ({
    city: slugifyCity(city),
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { city: slug } = await params;
  const cityData = getCityBySlug("CA", slug);
  if (!cityData) return {};

  const rateStr = formatPct(cityData.totalRate);
  const title = `${cityData.city} California Sales Tax Example + SaaS Calculator`;
  const description = `Review an illustrative ${cityData.city}, California rate example and estimate SaaS tax. Rates depend on the transaction and delivery address; confirm current rates with CDTFA before invoicing.`;
  const canonicalUrl = `https://saastaxcalc.com/california/${slug}/`;

  return {
    title: {
      absolute: title,
    },
    description,
    alternates: {
      canonical: `/california/${slug}/`,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "SaaSTaxCalc.com",
      images: [
        {
          url: "https://saastaxcalc.com/og-image.png",
          width: 1200,
          height: 630,
          alt: `${cityData.city} SaaS Sales Tax Calculator (2027)`,
        },
      ],
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: ["https://saastaxcalc.com/og-image.png"],
    },
  };
}

export default async function CaliforniaCityPage({ params }: PageProps) {
  const { city: slug } = await params;
  const cityData = getCityBySlug("CA", slug);
  if (!cityData) {
    notFound();
  }

  const rateStr = formatPct(cityData.totalRate);
  const canonicalUrl = `https://saastaxcalc.com/california/${slug}/`;
  const districtList = [
    {
      name: "Selected local/district component (sample)",
      rate: cityData.districtRate,
      description: "Illustrative only; applicable districts depend on delivery address and effective date.",
    },
  ];

  const districtLabel =
    cityData.city === cityData.county
      ? `${cityData.city} Local District Tax`
      : `${cityData.city} (${cityData.county} County) District Tax`;

  const otherCities = getFlagshipCities("CA").filter(
    (c) => c.city !== cityData.city
  );

  const insight =
    CITY_INSIGHTS[slug] ||
    `This page's rate breakdown is an illustrative city-level example. California sourcing and district tax depend on the transaction and destination address. Confirm the current rate and applicable treatment with CDTFA before invoicing.`;

  const cityFaqs = [
    {
      q: `What is the SaaS sales tax rate in ${cityData.city} in 2027?`,
      a: `The listed ${rateStr} is a city-level example based on the rate data used on this page, not an address-specific quote. Rates can vary by address and change over time; confirm the delivery location with the CDTFA rate lookup. From January 1, 2027, qualifying prewritten software and SaaS may be taxable under SB 122, subject to applicable exclusions and exemptions.`,
    },
    {
      q: `Where do I check California registration and filing requirements for sales to ${cityData.city}?`,
      a: `CDTFA administers California sales and use tax, including district taxes. Registration, reporting, sourcing, and permit requirements depend on your business activities and transaction facts. Review current CDTFA guidance or ask a tax professional before relying on a city-level example.`,
    },
    {
      q: `Are B2B SaaS sales to ${cityData.city} startups and enterprises exempt?`,
      a: `California SB 122 can apply to B2B sales of covered prewritten software, but the outcome depends on the product and transaction. A resale certificate or the $5,000,000 direct-payment rule may apply in qualifying cases; other exclusions and exemptions can also matter. Review current CDTFA guidance and the buyer's specific facts.`,
      linkText: "Manage exemption certificates with ECM →",
      linkUrl: "/exemptions/",
      extraLinkText: "Check California SB 122 $5M Direct-Pay rules →",
      extraLinkUrl: "/california-sb-122-5m-direct-pay/",
    },
    {
      q: `How does sourcing work if my ${cityData.city} enterprise customer has remote employees outside California?`,
      a: `California sourcing for covered remote software sales depends on the applicable statute, regulation, transaction, and purchaser address information maintained by the seller. A Direct Payment Permit and multiple-points-of-use allocation are separate issues; do not assume either automatically changes the tax due on seats used outside California. Review CDTFA guidance and document the buyer's facts before allocating tax.`,
    },
  ];

  const schemaGraph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          {
            "@type": "ListItem",
            "position": 1,
            "name": "Home",
            "item": "https://saastaxcalc.com/",
          },
          {
            "@type": "ListItem",
            "position": 2,
            "name": "California SaaS Sales Tax Calculator",
            "item": "https://saastaxcalc.com/california-saas-sales-tax-calculator/",
          },
          {
            "@type": "ListItem",
            "position": 3,
            "name": `${cityData.city} SaaS Sales Tax`,
            "item": canonicalUrl,
          },
        ],
      },
      {
        "@type": "SoftwareApplication",
        "name": `${cityData.city} SaaS Sales Tax Calculator (2027)`,
        "url": canonicalUrl,
        "applicationCategory": "BusinessApplication",
        "operatingSystem": "Web",
        "dateModified": "2026-12-14",
        "description": `Illustrative ${cityData.city}, California rate example. Confirm current transaction taxability and address-based rate with CDTFA.`,
        "featureList": [
          `${cityData.city} illustrative rate example; confirm current rate with CDTFA`,
          "California SB 122 Prewritten Software & Cloud Tax Rules",
          "California $500,000 Economic Nexus Assessment",
          "CDTFA $5M Direct Payment Permit Exemption Checker",
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": cityFaqs.map((faq) => ({
          "@type": "Question",
          "name": faq.q,
          "acceptedAnswer": {
            "@type": "Answer",
            "text": faq.a,
          },
        })),
      },
    ],
  };

  return (
    <BrandPageShell compactMain hideKicker>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaGraph) }}
      />

      {/* Mobile-Only Exact Calculator Design (hidden on desktop >= 769px) */}
      <MobileCalculatorHero
        initialState="CA"
        initialCity={cityData.city}
        title={`${cityData.city} Sales Tax Example`}
        subtitle="California SB 122 · illustrative city sample"
      />

      <div className="st-tool-page">
        {/* Desktop-Only Hero & Calculator (hidden on mobile) */}
        <div className="desk-home-only">
          <nav aria-label="Breadcrumb" className="st-tool-crumb">
            <Link href="/">Home</Link>
            <span className="st-tool-crumb-sep">/</span>
            <Link href="/california-saas-sales-tax-calculator/">California</Link>
            <span className="st-tool-crumb-sep">/</span>
            <span className="st-tool-crumb-cur">{cityData.city}</span>
          </nav>

          <header className="st-tool-hero">
            <div className="st-tool-hero-meta">
              <span className="st-tool-badge">CA SB 122 · {rateStr} sample</span>
              <span>Reviewed December 2026; rates require address verification</span>
              <span>&bull;</span>
              <span>
                By <Link href="/about/">SaaSTaxCalc Editorial Team</Link>
              </span>
            </div>
            <h1 className="st-tool-title">
              {cityData.city} Sales Tax Example ({rateStr} sample)
            </h1>
            <p className="st-tool-sub">
              {cityData.city}, California ({cityData.county} County). This is a
              city-level rate example from a limited rate table, not an address
              lookup. Check the customer&apos;s delivery location with the{" "}
              <a
                href="https://maps.cdtfa.ca.gov/withtac"
                target="_blank"
                rel="noopener noreferrer"
              >
                CDTFA rate lookup
              </a>{" "}
              before invoicing.
            </p>
          </header>

          <TaxCalculatorWidget initialState="CA" initialCity={cityData.city} />
        </div>

        <section className="st-tool-card">
          <div className="st-tool-card-head">
            <h2 className="st-tool-card-title">
              {cityData.city}, CA — Illustrative Rate Example &amp; Tax Notes
            </h2>
            <span className="st-tool-card-meta">CA SB 122 · {rateStr}</span>
          </div>
          <div className="st-tool-body">
            <h3>{cityData.city} Combined SaaS Tax Rate</h3>
            <p>{insight}</p>

            <div className="st-tool-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Illustrative component</th>
                    <th>Sample rate</th>
                    <th>Arithmetic on $10,000</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>California State Base Rate</td>
                    <td>{formatPct(cityData.stateRate)}</td>
                    <td>{formatCurrency(10_000 * cityData.stateRate)}</td>
                  </tr>
                  <tr>
                    <td>{districtLabel}</td>
                    <td>{formatPct(cityData.districtRate)}</td>
                    <td>{formatCurrency(10_000 * cityData.districtRate)}</td>
                  </tr>
                  <tr className="st-tool-total-row">
                    <td>
                      <strong>Total Combined Sample Rate</strong>
                    </td>
                    <td>
                      <strong>{rateStr}</strong>
                    </td>
                    <td>
                      <strong>{formatCurrency(10_000 * cityData.totalRate)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Exact District Breakdown (Unique to City) */}
            <h3>{cityData.city} Illustrative Rate Example</h3>
            <p>
              The following figures use a static city-level sample. They do not
              identify every district or establish a current rate for a specific
              address. California district boundaries and rates can change; use
              CDTFA&apos;s address lookup before invoicing.
            </p>

            <div className="st-tool-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Jurisdiction / District Authority</th>
                    <th>Sample component rate</th>
                    <th>Purpose &amp; Authority</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>Statewide California Base Rate</strong>
                    </td>
                    <td>
                      <strong>7.250%</strong>
                    </td>
                    <td>CDTFA Statewide General Fund &amp; Local Uniform Allocations</td>
                  </tr>
                  {districtList.map((item, idx) => (
                    <tr key={idx}>
                      <td>{item.name}</td>
                      <td>{formatPct(item.rate)}</td>
                      <td>{item.description}</td>
                    </tr>
                  ))}
                  <tr className="st-tool-total-row">
                    <td>
                      <strong>Total Combined {cityData.city} Sample Rate</strong>
                    </td>
                    <td>
                      <strong>{rateStr}</strong>
                    </td>
                    <td>
                      <strong>
                        Illustrative total only; verify address and sourcing
                      </strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Illustrative arithmetic using the static sample rate above */}
            <h3>Illustrative invoice calculations for {cityData.city}</h3>
            <p>
              These amounts are arithmetic examples using the static sample rate
              above. They do not determine whether a transaction is taxable or
              what rate applies to a customer:
            </p>

            <div className="st-tool-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Customer Subscription Tier</th>
                    <th>Base Software Price</th>
                    <th>Illustrative monthly amount ({rateStr} sample)</th>
                    <th>Illustrative annual amount</th>
                    <th>Illustrative annual total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>SMB / Startup Tier</strong>
                    </td>
                    <td>$1,000 / mo</td>
                    <td>{formatCurrency(1_000 * cityData.totalRate)}</td>
                    <td>{formatCurrency(12_000 * cityData.totalRate)}</td>
                    <td>{formatCurrency(12_000 * (1 + cityData.totalRate))}</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Mid-Market SaaS Tier</strong>
                    </td>
                    <td>$10,000 / mo</td>
                    <td>{formatCurrency(10_000 * cityData.totalRate)}</td>
                    <td>{formatCurrency(120_000 * cityData.totalRate)}</td>
                    <td>{formatCurrency(120_000 * (1 + cityData.totalRate))}</td>
                  </tr>
                  <tr>
                    <td>
                      <strong>Enterprise Cloud Contract</strong>
                    </td>
                    <td>$50,000 / mo</td>
                    <td>{formatCurrency(50_000 * cityData.totalRate)}</td>
                    <td>{formatCurrency(600_000 * cityData.totalRate)}</td>
                    <td>{formatCurrency(600_000 * (1 + cityData.totalRate))}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <h3>Key California SB 122 Thresholds for {cityData.city} Customers</h3>
            <p>
              <strong>Economic Nexus:</strong> Out-of-state sellers should
              review California registration and collection obligations under
              current CDTFA guidance, including the applicable economic-nexus
              threshold and measurement period. A purchaser&apos;s potential
              direct-payment obligation at the statutory threshold depends on
              transaction facts and permit requirements; it is not established by
              this city-rate example. Read our{" "}
              <Link href="/california-sb-122-5m-direct-pay/">
                $5M Direct-Pay Checker
              </Link>{" "}
              or automate compliance records with our{" "}
              <Link href="/">Exemption Certificate Manager</Link>.
            </p>

            <EmailCapture
              variant="panel"
              source={`city:ca:${slug}`}
              idPrefix={`ca-${slug}`}
              eyebrow="Free sales tax checklist"
              heading={`Get the ${cityData.city} sales tax checklist`}
              body="Review customer records, exemption documents, and rate-sourcing questions with a practical checklist. Confirm current rules with the relevant tax authority."
              cta="Send me the checklist"
            />

            {/* 4 City FAQs (SSR HTML) */}
            <h3>Frequently Asked Questions: {cityData.city} SaaS Sales Tax</h3>
            <div className="st-tool-faq-list">
              {cityFaqs.map((faq, i) => (
                <details key={i} open={i === 0} className="st-tool-faq-item">
                  <summary>{faq.q}</summary>
                  <div className="st-tool-faq-body">
                    <p>{faq.a}</p>
                    {faq.linkUrl && (
                      <div className="st-tool-faq-links">
                        <Link href={faq.linkUrl}>{faq.linkText}</Link>
                        {faq.extraLinkUrl && (
                          <Link href={faq.extraLinkUrl}>
                            {faq.extraLinkText}
                          </Link>
                        )}
                      </div>
                    )}
                  </div>
                </details>
              ))}
            </div>

            <h3>Other California City SaaS Tax Calculators</h3>
            <div className="st-tool-cities-bar">
              {otherCities.map((c) => (
                <Link
                  key={c.city}
                  href={`/california/${slugifyCity(c.city)}/`}
                >
                  {c.city} ({formatPct(c.totalRate)})
                </Link>
              ))}
            </div>

            <p className="sources-note">
              Official government citations:{" "}
              <a
                href={OFFICIAL_SOURCES.cdtfaRates}
                target="_blank"
                rel="noopener noreferrer"
              >
                CDTFA Tax Rates
              </a>{" "}
              |{" "}
              <a
                href={OFFICIAL_SOURCES.caSb122}
                target="_blank"
                rel="noopener noreferrer"
              >
                California Legislature SB 122 Text
              </a>
              . View all state rules on the{" "}
              <Link href="/california-saas-sales-tax-calculator/">
                California SaaS Sales Tax Calculator
              </Link>{" "}
              or manage customer resale forms with our{" "}
              <Link href="/">Exemption Certificate Manager</Link>.
            </p>
          </div>
        </section>
      </div>
    </BrandPageShell>
  );
}
