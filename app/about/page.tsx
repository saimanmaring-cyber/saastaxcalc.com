import type { Metadata } from "next";
import BrandPageShell from "@/components/layout/BrandPageShell";
import AboutPageClient from "@/components/marketing/AboutPageClient";

export const metadata: Metadata = {
  title: "About SaaSTaxCalc | Exemption Certificate Management Software",
  description:
    "SaaSTaxCalc builds standalone 50-state exemption certificate management software ($29/mo) and 2027 SaaS tax compliance tools for Stripe Tax and B2B finance teams.",
  robots: {
    index: true,
    follow: true,
    "max-snippet": -1,
    "max-image-preview": "large",
  },
  alternates: {
    canonical: "/about/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://saastaxcalc.com/about/",
    siteName: "SaaSTaxCalc",
    title: "About SaaSTaxCalc | Exemption Certificate Management Software",
    description:
      "SaaSTaxCalc builds standalone 50-state exemption certificate management software ($29/mo) and 2027 SaaS tax compliance tools for Stripe Tax and B2B finance teams.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 675,
        alt: "About SaaSTaxCalc — Exemption Certificate Management Software",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "About SaaSTaxCalc | Exemption Certificate Management Software",
    description:
      "SaaSTaxCalc builds standalone 50-state exemption certificate management software ($29/mo) and 2027 SaaS tax compliance tools for Stripe Tax and B2B finance teams.",
    images: ["/og-image.png"],
  },
};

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
          name: "About & Data Methodology",
          item: "https://saastaxcalc.com/about/",
        },
      ],
    },
    {
      "@type": "AboutPage",
      "@id": "https://saastaxcalc.com/about/#about",
      url: "https://saastaxcalc.com/about/",
      name: "About SaaSTaxCalc | Exemption Certificate Management Software",
      description:
        "Learn how SaaSTaxCalc builds standalone 50-state exemption certificate management software ($29/mo) and free 2027 CA SB 122 & CO HB 26-1223 SaaS tax tools.",
      dateModified: "2026-12-14",
      mainEntity: {
        "@id": "https://saastaxcalc.com/#organization",
      },
      publisher: {
        "@id": "https://saastaxcalc.com/#organization",
      },
    },
    {
      "@type": "Person",
      name: "SaaSTaxCalc Team",
      jobTitle: "Founder & Independent Developer",
      url: "https://saastaxcalc.com/about/",
      sameAs: ["https://www.linkedin.com/in/saastax-calculator-034750451/"],
    },
    {
      "@type": "Organization",
      "@id": "https://saastaxcalc.com/#organization",
      name: "SaaSTaxCalc.com",
      url: "https://saastaxcalc.com/",
      logo: "https://saastaxcalc.com/icon-512.png",
      email: "support@saastaxcalc.com",
      sameAs: [
        "https://x.com/saastaxcalc",
        "https://www.linkedin.com/in/saastax-calculator-034750451/",
        "https://github.com/saimanmaring-cyber/saastaxcalc.com",
      ],
    },
  ],
};

export default function AboutPage() {
  return (
    <BrandPageShell wide eyebrow="SAASTAXCALC / ABOUT & METHODOLOGY">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <AboutPageClient />
    </BrandPageShell>
  );
}
