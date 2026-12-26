import type { Metadata } from "next";
import EcmHomePage from "@/components/ecm/EcmHomePage";

const SITE_BASE = "https://saastaxcalc.com";

export const metadata: Metadata = {
  title: {
    absolute: "Exemption Certificate Software for B2B SaaS | SaaSTaxCalc",
  },
  description:
    "50-state exemption certificate management for B2B SaaS and Stripe Tax. Collect, verify, and eSign resale certificates with zero buyer login.",
  alternates: {
    canonical: `${SITE_BASE}/`,
  },
  robots: "index, follow, max-snippet:-1, max-image-preview:large",
  openGraph: {
    title: "SaaSTaxCalc — 50-State Exemption Certificate Management for B2B SaaS",
    description:
      "Collect, validate, and renew resale certificates across all 50 US states with zero buyer login. Built for Stripe Tax & B2B SaaS starting at $29/mo.",
    url: `${SITE_BASE}/`,
    type: "website",
    siteName: "SaaSTaxCalc",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "50-State Exemption Certificate Management for B2B SaaS — Zero-Login eSign · Starts at $29/mo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    site: "@saastaxcalc",
    creator: "@saastaxcalc",
    title: "50-State Exemption Certificate Management for B2B SaaS ($29/mo) | SaaSTaxCalc",
    description:
      "Collect, validate, and eSign 50-state resale certificates (CDTFA-230, SST, MTC) with zero buyer login. Built for Stripe Tax & B2B SaaS.",
    images: ["/opengraph-image"],
  },
};

export default function HomePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_BASE}/#organization`,
        name: "SaaSTaxCalc",
        legalName: "SaaSTaxCalc",
        url: `${SITE_BASE}/`,
        logo: `${SITE_BASE}/icon-192.png`,
        description:
          "Standalone 50-state sales tax exemption certificate management (ECM) software built specifically for B2B SaaS and Stripe Tax finance teams.",
        sameAs: [
          "https://x.com/saastaxcalc",
          "https://www.linkedin.com/in/saastax-calculator-034750451/",
          "https://github.com/saimanmaring-cyber/saastaxcalc.com",
        ],
        knowsAbout: [
          "Exemption Certificate Management",
          "B2B SaaS Sales Tax Compliance",
          "California SB 122 SaaS Sales Tax",
          "Colorado HB 26-1223 SaaS Sales Tax",
          "Stripe Tax Exemption Workflows",
          "Streamlined Sales Tax (SST) Form F0003",
          "Multistate Tax Commission (MTC) Uniform Resale Certificate",
        ],
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_BASE}/#website`,
        url: `${SITE_BASE}/`,
        name: "SaaSTaxCalc",
        publisher: { "@id": `${SITE_BASE}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_BASE}/#software`,
        name: "SaaSTaxCalc Exemption Certificate Management",
        url: `${SITE_BASE}/`,
        provider: { "@id": `${SITE_BASE}/#organization` },
        applicationCategory: "BusinessApplication",
        applicationSubCategory: "Exemption Certificate Management Software",
        operatingSystem: "Web",
        softwareHelp: `${SITE_BASE}/learn/`,
        description:
          "Self-serve 50-state exemption certificate management software for B2B SaaS. Features a zero-login buyer eSign portal, Good Faith validation checklists, automated renewal reminders, and 1-click state-sorted Audit ZIP exports.",
        featureList: [
          "Zero-login magic link buyer eSign & upload portal",
          "All 50 US states supported (SST F0003, MTC, CA CDTFA-230, CO DR 5002, TX 01-339, NY ST-120)",
          "2027 California SB 122 ($5M Direct-Pay Permit) & Colorado HB 26-1223 exemption tracking",
          "Works alongside Stripe Tax, Chargebee, Paddle, and QuickBooks",
          "Side-by-side Good Faith state validation checklists",
          "Automated 60, 30, and 7-day certificate expiration alerts",
          "1-click state-sorted Audit ZIP exports and read-only CPA seats",
        ],
        offers: [
          {
            "@type": "Offer",
            name: "Starter Plan",
            price: "29.00",
            priceCurrency: "USD",
            description: "Up to 100 active exemption certificates across all 50 states.",
          },
          {
            "@type": "Offer",
            name: "Growth Plan",
            price: "79.00",
            priceCurrency: "USD",
            description: "Up to 500 active exemption certificates with team workflows.",
          },
          {
            "@type": "Offer",
            name: "CPA & Firm Plan",
            price: "149.00",
            priceCurrency: "USD",
            description: "Unlimited active exemption certificates with unlimited team and CPA seats.",
          },
        ],
      },
      {
        "@type": "FAQPage",
        "@id": `${SITE_BASE}/#faq`,
        mainEntity: [
          {
            "@type": "Question",
            name: "What does exemption certificate software do for B2B SaaS teams?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "It gives your team one place to collect, organize, review, and renew buyer resale and exemption records. SaaSTaxCalc handles the buyer upload link, state-specific review prompts, renewal reminders, and audit exports. Your team still decides whether each document supports the exemption claimed.",
            },
          },
          {
            "@type": "Question",
            name: "Does Stripe Tax collect or verify exemption certificates on its own?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Stripe Tax calculates tax and includes certificate tools in some products, and third-party apps in the Stripe App Marketplace offer different levels of coverage. SaaSTaxCalc gives you a separate workflow to request forms from buyers, pull out key fields, and review each record before you mark a customer tax-exempt.",
            },
          },
          {
            "@type": "Question",
            name: "Which state resale and 2027 SaaS tax forms can I track in SaaSTaxCalc?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "SaaSTaxCalc includes certificate workflows and state form references across all 50 US states. Some forms can be filled out directly in the workspace, while others are uploaded as PDFs. You can store California, Colorado, SST, MTC, and other state forms, though you should always confirm the current form version and rules with the state tax agency.",
            },
          },
          {
            "@type": "Question",
            name: "How does the buyer upload link work without a login?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "You email your buyer a direct link during onboarding or billing setup. They open it on a phone or computer, fill in the required state tax ID and exemption reason on the official form, and sign in under two minutes without creating an account or password.",
            },
          },
          {
            "@type": "Question",
            name: "How does SaaSTaxCalc pricing compare to Avalara CertCapture?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "Enterprise tools like Avalara CertCapture and Vertex usually require a sales quote and annual contracts starting around $3,000 to $15,000+ a year. SaaSTaxCalc has flat monthly plans: $29/month for up to 100 certificates, $79/month for up to 500 certificates, and $149/month for unlimited certificates and team seats. Every plan includes a 14-day free trial.",
            },
          },
          {
            "@type": "Question",
            name: "How does SaaSTaxCalc help if a state audits us?",
            acceptedAnswer: {
              "@type": "Answer",
              text: "The workspace pulls details from uploaded certificates, shows state review prompts, and logs every action your team takes. Renewal reminders, read-only sharing, and state-sorted ZIP exports help keep your records organized, though your team decides whether a document meets state rules and no software can guarantee an audit outcome.",
            },
          },
        ],
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <EcmHomePage />
    </>
  );
}
