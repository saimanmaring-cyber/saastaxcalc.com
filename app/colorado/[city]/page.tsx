import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import BrandPageShell from "@/components/layout/BrandPageShell";
import EmailCapture from "@/components/marketing/EmailCapture";
import TaxCalculatorWidget from "@/components/tax/TaxCalculatorWidget";
import MobileCalculatorHero from "@/components/tax/MobileCalculatorHero";
import {
  CITY_INSIGHTS,
  CO_RATES,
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
  return CO_RATES.map(({ city }) => ({
    city: slugifyCity(city),
  }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { city: slug } = await params;
  const cityData = getCityBySlug("CO", slug);
  if (!cityData) return {};

  const rateStr = formatPct(cityData.totalRate);
  const title = `${cityData.city} Colorado Sales Tax Example + SaaS Calculator`;
  const description = `Review an illustrative ${cityData.city}, Colorado rate example and estimate software tax. Rates and local treatment depend on the address and jurisdiction; confirm with current Colorado and city guidance.`;
  const canonicalUrl = `https://saastaxcalc.com/colorado/${slug}/`;

  return {
    title: {
      absolute: title,
    },
    description,
    alternates: {
      canonical: `/colorado/${slug}/`,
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
          alt: `${cityData.city} SaaS Sales Tax (2027)`,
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

export default async function ColoradoCityPage({ params }: PageProps) {
  const { city: slug } = await params;
  const cityData = getCityBySlug("CO", slug);
  if (!cityData) {
    notFound();
  }

  const rateStr = formatPct(cityData.totalRate);
  const canonicalUrl = `https://saastaxcalc.com/colorado/${slug}/`;

  const districtList = [
    {
      name: "Selected local component (sample)",
      rate: cityData.districtRate,
      description: "Illustrative only; verify applicable local jurisdictions by address.",
    },
  ];

  const localLabel =
    cityData.city.toLowerCase() === cityData.county.toLowerCase()
      ? `${cityData.city} Local District Tax`
      : `${cityData.city} (${cityData.county} County) Local & Home-Rule Tax`;

  const otherCities = getFlagshipCities("CO").filter(
    (c) => c.city !== cityData.city
  );

  const insight =
    CITY_INSIGHTS[slug] ||
    `This page's rate breakdown is an illustrative city-level example. Colorado rates and software tax treatment depend on the destination address, state-administered local taxes, and any applicable home-rule jurisdiction. Confirm the current rate and rules with the relevant authorities before invoicing.`;

  const cityFaqs = [
    {
      q: `What is the SaaS sales tax rate in ${cityData.city} in 2027?`,
      a: `The ${rateStr} shown on this page is an illustrative city-level sample, not a current street-address quote. Colorado DOR guidance says computer software is generally subject to state and state-administered local taxes beginning January 1, 2027, with stated exemptions. DOR guidance does not cover every self-administered home-rule city. Confirm the transaction's taxability, sourcing, and rate with current state and municipal sources.`,
    },
    {
      q: `Is ${cityData.city} a Home-Rule city, and can I file via Colorado SUTS?`,
      a: `Colorado home-rule and state-administered local tax arrangements differ by municipality. SUTS participation is voluntary for self-collecting home-rule cities, and not every local requirement is handled there. Check the current DR 1002 and SUTS participating-jurisdiction list, then confirm registration, filing, and taxability requirements directly with ${cityData.city} when applicable.`,
      linkText: "Colorado SUTS Portal filing info →",
      linkUrl: "https://tax.colorado.gov/SUTS",
    },
    {
      q: `Does the HB 26-1223 Negotiated License Exemption apply to ${cityData.city} local home-rule tax?`,
      a: `Colorado HB 26-1223 provides a negotiated-license exemption for qualifying transactions under state-administered tax. The page's brief contract screen does not establish eligibility. ${cityData.city} may also have local rules; verify the municipal treatment and address-specific rate with current official guidance.`,
      linkText: "Check Colorado Negotiated License Exemption Rules →",
      linkUrl: "/colorado-negotiated-license-exemption/",
      extraLinkText: "Store MSAs in Exemption Certificate Manager →",
      extraLinkUrl: "/exemptions/",
    },
    {
      q: `How do I store Colorado exemption certificates (DR 5002) and signed MSAs for ${cityData.city} customers?`,
      a: `Keep the records that support the exemption or tax treatment claimed, which may include a certificate, customer agreement, and related transaction evidence. Requirements vary by claim and jurisdiction. SaaSTaxCalc can collect documents, flag fields for review, and organize available records; your team must confirm validity and completeness under current state and municipal rules.`,
      linkText: "Manage exemption certificates & MSAs with ECM →",
      linkUrl: "/exemptions/",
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
            "name": "Colorado SaaS Sales Tax Calculator",
            "item": "https://saastaxcalc.com/colorado-saas-sales-tax-calculator/",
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
        "description": `Illustrative ${cityData.city}, Colorado software-tax rate example. Confirm current taxability and address-based rate with state and local authorities.`,
        "featureList": [
          `${cityData.city} illustrative rate example; confirm current rate with state and local authorities`,
          "Colorado HB 26-1223 Prewritten Software & Cloud Tax Rules",
          "Colorado $100,000 Economic Nexus Threshold Assessment",
          "Colorado Negotiated License Exemption Assessment",
          "Check current state-administered and city-specific registration and filing requirements",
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
        initialState="CO"
        initialCity={cityData.city}
        title={`${cityData.city} Sales Tax Example`}
        subtitle="Colorado HB 26-1223 · illustrative city sample"
      />

      <div className="st-tool-page">
        {/* Desktop-Only Hero & Calculator (hidden on mobile) */}
        <div className="desk-home-only">
          <nav aria-label="Breadcrumb" className="st-tool-crumb">
            <Link href="/">Home</Link>
            <span className="st-tool-crumb-sep">/</span>
            <Link href="/colorado-saas-sales-tax-calculator/">Colorado</Link>
            <span className="st-tool-crumb-sep">/</span>
            <span className="st-tool-crumb-cur">{cityData.city}</span>
          </nav>

          <header className="st-tool-hero">
            <div className="st-tool-hero-meta">
              <span className="st-tool-badge">CO HB 26-1223 · {rateStr} sample</span>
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
              {cityData.city}, Colorado ({cityData.county} County). This is a
              city-level rate example, not an address lookup. Districts, county
              boundaries, and home-rule city rules can change the result. Check
              the address in Colorado&apos;s{" "}
              <a
                href="https://tax.colorado.gov/SUTS-info"
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado Department of Revenue tax resources
              </a>{" "}
              before invoicing.
            </p>
          </header>

          <TaxCalculatorWidget initialState="CO" initialCity={cityData.city} />
        </div>

        <section className="st-tool-card">
          <div className="st-tool-card-head">
            <h2 className="st-tool-card-title">
              {cityData.city}, CO — Illustrative Rate Example &amp; Local Tax Notes
            </h2>
            <span className="st-tool-card-meta">CO HB 26-1223 · {rateStr}</span>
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
                    <td>Colorado State Base Rate</td>
                    <td>{formatPct(cityData.stateRate)}</td>
                    <td>{formatCurrency(10_000 * cityData.stateRate)}</td>
                  </tr>
                  <tr>
                    <td>{localLabel}</td>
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
              This static city-level sample is not an address lookup or a
              verified list of local tax components. Colorado DOR rate materials
              distinguish state-administered and self-collecting local
              jurisdictions; software tax treatment and local rates must be
              checked for the specific address:
            </p>

            <div className="st-tool-table-wrap">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th>Jurisdiction / Special District Authority</th>
                    <th>Sample component rate</th>
                    <th>Administration &amp; Purpose</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <strong>Colorado Statewide Sales Tax</strong>
                    </td>
                    <td>
                      <strong>2.900%</strong>
                    </td>
                    <td>Colorado Department of Revenue (CDOR) General Fund</td>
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
                        Illustrative total only; verify address and local rules
                      </strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* 3-Tier Worked SaaS Invoice Table */}
            <h3>Illustrative invoice calculations for {cityData.city}</h3>
            <p>
              The following arithmetic uses the static sample rate above. It
              does not decide taxability or the applicable rate:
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

            <h3>Colorado Economic Nexus &amp; Negotiated License Exemption</h3>
            <p>
              <strong>Economic Nexus:</strong> Colorado&apos;s remote-seller
              threshold uses a calendar-year sales test. When the threshold is
              crossed, collection timing and notice/reporting duties depend on
              current DOR rules. Confirm the timing and scope with official
              guidance before acting.{" "}
              <strong>Negotiated License Exemption:</strong> If your{" "}
              {cityData.city} enterprise contract is governed by an individually
              negotiated, signed license agreement (not click-through ToS),
              check eligibility using our{" "}
              <Link href="/colorado-negotiated-license-exemption/">
                CO Negotiated License Exemption Test
              </Link>{" "}
              or maintain compliance documents using our{" "}
              <Link href="/">Exemption Certificate Manager</Link>.
            </p>

            <EmailCapture
              variant="panel"
              source={`city:co:${slug}`}
              idPrefix={`co-${slug}`}
              eyebrow="Free sales tax checklist"
              heading={`Get the ${cityData.city} sales tax checklist`}
              body="Review customer records, exemption documents, and local filing questions with a practical checklist. Confirm current rules with the relevant tax authority."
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

            <h3>Other Colorado City SaaS Tax Calculators</h3>
            <div className="st-tool-cities-bar">
              {otherCities.map((c) => (
                <Link key={c.city} href={`/colorado/${slugifyCity(c.city)}/`}>
                  {c.city} ({formatPct(c.totalRate)})
                </Link>
              ))}
            </div>

            <p className="sources-note">
              Official government citations:{" "}
              <a
                href={OFFICIAL_SOURCES.coDr1002}
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado DOR DR 1002 rates
              </a>{" "}
              |{" "}
              <a
                href="https://tax.colorado.gov/SUTS"
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado SUTS Portal
              </a>{" "}
              |{" "}
              <a
                href={OFFICIAL_SOURCES.coHb261223}
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorado Legislature HB 26-1223
              </a>
              . View statewide rules on the{" "}
              <Link href="/colorado-saas-sales-tax-calculator/">
                Colorado SaaS Sales Tax Calculator
              </Link>{" "}
              or manage customer certificates with our{" "}
              <Link href="/">Exemption Certificate Manager</Link>.
            </p>
          </div>
        </section>
      </div>
    </BrandPageShell>
  );
}
