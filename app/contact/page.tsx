import type { Metadata } from "next";
import Link from "next/link";
import BrandPageShell from "@/components/layout/BrandPageShell";
import PublicContactForm from "@/components/marketing/PublicContactForm";
import "@/components/marketing/TaxGuidePages.css";
import {
  breadcrumbNode,
  jsonLdScript,
  organizationNode,
  webPageNode,
  webSiteNode,
} from "@/lib/shared/seo";

const PAGE_PATH = "/contact/";
const PAGE_TITLE = "Contact SaaSTaxCalc.com — Rate Updates & Support";
const PAGE_DESC =
  "Contact the SaaSTaxCalc.com team with questions about Exemption Certificate Manager, pricing, or California and Colorado sales tax rate updates.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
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
    images: [{ url: "/og-image.png", width: 1200, height: 675, alt: PAGE_TITLE }],
  },
  twitter: {
    card: "summary_large_image",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: ["/og-image.png"],
  },
};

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
    { name: "Contact", path: PAGE_PATH },
  ]),
  {
    "@type": "ContactPage",
    "@id": `https://saastaxcalc.com${PAGE_PATH}#contactpage`,
    url: `https://saastaxcalc.com${PAGE_PATH}`,
    name: PAGE_TITLE,
    description: PAGE_DESC,
    about: { "@id": "https://saastaxcalc.com/#organization" },
    mainEntity: {
      "@type": "Organization",
      "@id": "https://saastaxcalc.com/#organization",
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@saastaxcalc.com",
        availableLanguage: ["en"],
        hoursAvailable: {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
        },
      },
    },
  },
]);

export default function ContactPage() {
  return (
    <BrandPageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />

      <article className="tg-page">
        <header className="tg-hero">
          <div className="tg-hero-inner">
            <nav aria-label="Breadcrumb" className="tg-breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">›</span>
              <span aria-current="page">Contact</span>
            </nav>
            <h1>Contact SaaSTaxCalc.com</h1>
            <p className="tg-hero-lede">
              Ask about the Exemption Certificate Manager, pricing, or report a
              California or Colorado local sales tax rate update.
            </p>
            <p className="tg-verify-line">
              <span>We reply to product, billing, and rate inquiries within 1–2 business days</span>
              <span aria-hidden="true">·</span>
              <a href="mailto:support@saastaxcalc.com">support@saastaxcalc.com</a>
            </p>
          </div>
        </header>

        <section className="tg-contact-grid" aria-label="Contact SaaSTaxCalc">
          <div>
            <PublicContactForm />
          </div>

          <div className="tg-prose">
            <h2 style={{ marginTop: 0 }}>Email us directly</h2>
            <p>
              Prefer your own email client? Reach our support and editorial team
              anytime at{" "}
              <a href="mailto:support@saastaxcalc.com">
                support@saastaxcalc.com
              </a>
              .
            </p>

            <h2>What to include in rate update requests</h2>
            <p>
              California district rates change quarterly (January 1, April 1,
              July 1, and October 1). Colorado state-collected rates change twice a
              year (January 1 and July 1, per publication DR 1002), and self-collecting
              home-rule cities set their own effective dates. If you spot a rate
              change or want a city added, please include:
            </p>
            <ul>
              <li>City, county, and state (California or Colorado)</li>
              <li>Effective date of the new combined tax rate</li>
              <li>
                Link to the official CDTFA notice or Colorado DOR DR 1002 rates
                update
              </li>
            </ul>

            <h2>Response policy</h2>
            <p>
              We reply to product, billing, and rate inquiries within 1–2 business
              days. Please note that we cannot provide individualized legal, CPA, or
              tax-filing advice—always confirm final tax liability with a qualified
              state and local tax (SALT) advisor.
            </p>

            <p className="tg-crosslink">
              Read more on our <Link href="/about/">About page</Link>,{" "}
              <Link href="/security/">Security</Link>,{" "}
              <Link href="/privacy-policy/">Privacy Policy</Link>, and{" "}
              <Link href="/disclaimer/">Disclaimer</Link>.
            </p>
          </div>
        </section>
      </article>
    </BrandPageShell>
  );
}
