import type { Metadata } from "next";
import Link from "next/link";
import { PricingPageClient } from "@/components/marketing/PricingPageClient";
import BrandPageShell from "@/components/layout/BrandPageShell";
import "@/components/marketing/TaxGuidePages.css";
import { PRICING_FAQS } from "@/lib/ecm/ecmPricingFaqs";
import {
  SITE_REVISED,
  breadcrumbNode,
  faqNode,
  jsonLdScript,
  organizationNode,
  webPageNode,
  webSiteNode,
} from "@/lib/shared/seo";

const PAGE_PATH = "/pricing/";

export const metadata: Metadata = {
  title: {
    absolute: "Pricing — SaaSTaxCalc Exemption Certificate Manager ($29–$149/mo)",
  },
  description:
    "Self-serve 50-state exemption certificate pricing: Starter $29/mo, Growth $79/mo, and CPA / Firm $149/mo. Includes a 14-day free trial, no credit card required.",
  alternates: {
    canonical: PAGE_PATH,
  },
  openGraph: {
    title: "Simple, Self-Serve Pricing | SaaSTaxCalc.com",
    description:
      "Collect, manage, and archive exemption certificates across all 50 states. 14-day free trial, no credit card required, cancel anytime.",
    url: PAGE_PATH,
    type: "website",
    images: [{ url: "/og-image.png", width: 1200, height: 675, alt: "SaaSTaxCalc pricing" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Simple, Self-Serve Pricing | SaaSTaxCalc.com",
    description:
      "Collect, manage, and archive exemption certificates across all 50 states. 14-day free trial, no credit card required, cancel anytime.",
    images: ["/og-image.png"],
  },
};

const PRICING_JSON_LD = jsonLdScript([
  organizationNode,
  webSiteNode,
  webPageNode({
    path: PAGE_PATH,
    title: "Pricing — SaaSTaxCalc Exemption Certificate Manager ($29–$149/mo)",
    description:
      "Self-serve 50-state exemption certificate pricing: Starter $29/mo, Growth $79/mo, and CPA / Firm $149/mo. Includes a 14-day free trial, no credit card required.",
  }),
  breadcrumbNode([
    { name: "Home", path: "/" },
    { name: "Pricing", path: PAGE_PATH },
  ]),
  {
    "@type": "SoftwareApplication",
    name: "SaaSTaxCalc Exemption Certificate Manager",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `https://saastaxcalc.com${PAGE_PATH}`,
    dateModified: SITE_REVISED,
    publisher: { "@id": "https://saastaxcalc.com/#organization" },
    offers: [
      {
        "@type": "Offer",
        name: "Starter",
        price: "29",
        priceCurrency: "USD",
        description:
          "Up to 100 active exemption certificates, 50-state form library, official PDF e-sign, automatic renewal reminders, AI assistant, state reports, and 2 team seats.",
      },
      {
        "@type": "Offer",
        name: "Growth",
        price: "79",
        priceCurrency: "USD",
        description:
          "Up to 500 active exemption certificates, custom buyer portal branding, 5 team seats, and bulk CSV & PDF import.",
      },
      {
        "@type": "Offer",
        name: "CPA / Firm",
        price: "149",
        priceCurrency: "USD",
        description:
          "Unlimited active exemption certificates, unlimited team seats, multi-entity workspaces, white-label buyer portal, and custom email domain.",
      },
    ],
  },
  faqNode(PRICING_FAQS),
]);

export default function PricingPage() {
  return (
    <BrandPageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: PRICING_JSON_LD }}
      />
      <div className="tg-page">
        <nav aria-label="Breadcrumb" className="tg-breadcrumb" style={{ margin: "2px 0 10px" }}>
          <Link href="/">Home</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Pricing</span>
        </nav>
        <PricingPageClient />
      </div>
    </BrandPageShell>
  );
}
