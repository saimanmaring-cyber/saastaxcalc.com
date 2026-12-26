import type { Metadata } from "next";
import { Suspense } from "react";
import BrandPageShell from "@/components/layout/BrandPageShell";
import ManagedIntakeClient from "@/components/marketing/ManagedIntakeClient";
import {
  breadcrumbNode,
  faqNode,
  jsonLdScript,
  organizationNode,
  SITE_URL,
  webPageNode,
  webSiteNode,
} from "@/lib/shared/seo";

const PAGE_PATH = "/managed-intake/";
const PAGE_TITLE = "Managed Exemption Certificate Services — Audit-Risk Scan & Cleanup";
const PAGE_DESC =
  "Request a $299 one-time Audit-Risk Scan or $399/mo Managed Certificate Service. Hands-off resale certificate collection, validation, renewal tracking, and audit folders across all 50 US states.";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESC,
  alternates: {
    canonical: PAGE_PATH,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: `${SITE_URL}${PAGE_PATH}`,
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
    { name: "Pricing", path: "/pricing/" },
    { name: "Managed Services", path: PAGE_PATH },
  ]),
  {
    "@type": "Service",
    name: "Audit-Risk Scan",
    serviceType: "Sales Tax Exemption Certificate Audit-Risk Review",
    provider: { "@id": `${SITE_URL}/#organization` },
    areaServed: "US",
    description:
      "One-time review of your exempt customer list and existing certificate files to identify missing forms, expired permits, and state mismatches.",
    offers: {
      "@type": "Offer",
      price: "299.00",
      priceCurrency: "USD",
      url: `${SITE_URL}${PAGE_PATH}?service=scan`,
    },
  },
  {
    "@type": "Service",
    name: "Managed Certificate Service",
    serviceType: "Managed Exemption Certificate Collection & Renewal Tracking",
    provider: { "@id": `${SITE_URL}/#organization` },
    areaServed: "US",
    description:
      "Ongoing hands-off certificate collection, buyer follow-ups, completeness reviews, renewal tracking, and state-sorted audit folders.",
    offers: {
      "@type": "Offer",
      price: "399.00",
      priceCurrency: "USD",
      url: `${SITE_URL}${PAGE_PATH}?service=managed`,
    },
  },
  faqNode([
    {
      q: "Should I upload customer certificate PDFs on this form?",
      a: "No. Keep tax documents off public forms. Once we confirm your scope, we send a private encrypted upload link.",
    },
    {
      q: "Do I have to pay right away to request a scan or managed service?",
      a: "No. Requesting scope is free and requires no credit card. Companies under 250 exempt customers can either wait for our 1-business-day reply or pay right after submitting to move straight to onboarding.",
    },
    {
      q: "What if we have more than 250 exempt customers?",
      a: "Share your rough count on the form and we will send a flat quote before any billing starts.",
    },
  ]),
]);

export default function ManagedIntakePage() {
  return (
    <BrandPageShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <Suspense fallback={<div style={{ minHeight: "75vh", background: "#f8f9f4" }} />}>
        <ManagedIntakeClient />
      </Suspense>
    </BrandPageShell>
  );
}
