import type { Metadata } from "next";
import { EcmTryDashboardClient } from "@/components/ecm/EcmTryDashboardClient";
import { TRY_FAQS } from "@/components/ecm/TrySsrOverview";

const PAGE_TITLE = "Try SaaSTaxCalc ECM Live — Interactive Sandbox (No Login)";
const PAGE_DESC =
  "Try our 50-state B2B exemption certificate sandbox with no login. Test the seller dashboard, 3-step buyer e-sign portal, and 1-click audit ZIP.";

export const metadata: Metadata = {
  title: { absolute: PAGE_TITLE },
  description: PAGE_DESC,
  alternates: {
    canonical: "/try/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://saastaxcalc.com/try/",
    siteName: "SaaSTaxCalc.com",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 675,
        alt: "Try SaaSTaxCalc ECM Live — Interactive 50-State Sandbox",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@saastaxcalc",
    creator: "@saastaxcalc",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: ["/og-image.png"],
  },
};


const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://saastaxcalc.com/" },
        { "@type": "ListItem", position: 2, name: "Exemptions", item: "https://saastaxcalc.com/exemptions/" },
        { "@type": "ListItem", position: 3, name: "Try Live Sandbox", item: "https://saastaxcalc.com/try/" },
      ],
    },
    {
      "@type": "SoftwareApplication",
      name: "SaaSTaxCalc Exemption Certificate Manager (ECM)",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: "https://saastaxcalc.com/try/",
      description: PAGE_DESC,
      offers: {
        "@type": "AggregateOffer",
        priceCurrency: "USD",
        lowPrice: "29",
        highPrice: "149",
        offerCount: "3",
        url: "https://saastaxcalc.com/pricing/",
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: TRY_FAQS.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ],
};

export default function TryItYourselfPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <EcmTryDashboardClient />
    </>
  );
}
