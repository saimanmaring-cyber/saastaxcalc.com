import type { Metadata } from "next";
import ReadinessCheckClient from "@/components/marketing/ReadinessCheckClient";
import BrandPageShell from "@/components/layout/BrandPageShell";

const PAGE_TITLE = "Free 50-State Exemption Certificate Audit Readiness Check";
const PAGE_DESC =
  "Take our free 2-minute 50-state exemption certificate readiness check. Get your audit score (0–100), custom PDF report, and 2027 US Compliance Playbook.";

export const metadata: Metadata = {
  title: { absolute: PAGE_TITLE },
  description: PAGE_DESC,
  alternates: {
    canonical: "/readiness-check/",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://saastaxcalc.com/readiness-check/",
    siteName: "SaaSTaxCalc.com",
    title: PAGE_TITLE,
    description: PAGE_DESC,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 675,
        alt: "Free 50-State Exemption Certificate Audit Readiness Check & Playbook",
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

const READINESS_FAQS = [
  {
    q: "What is included in the free Audit Readiness PDF report?",
    a: "Your custom PDF report breaks down your 0–100 audit readiness score, highlights high-risk gaps across missing signatures, expired resale certificates, and multi-state form mismatches, and gives you a prioritized remediation checklist.",
  },
  {
    q: "What is inside the free The_US_Exemption_Certificate_Playbook.pdf?",
    a: "The 14-page 2027 US Compliance Playbook covers 50-state statutory expiration rules (including Florida's annual Dec 31 resale deadline and Illinois/Pennsylvania renewal cycles), MTC vs. SSTGB Form F0003 acceptance, California SB 122, and Colorado HB 26-1223 - plus 6 reusable compliance worksheets (certificate inventory tracker, renewal calendar, CA SB 122 checklist, CO negotiated-license log, audit-response log, and 2027 quarterly planner). Get it free when you complete the assessment below, or download it directly at /The_US_Exemption_Certificate_Playbook.pdf.",
  },
  {
    q: "How long does the 50-state audit readiness assessment take?",
    a: "About 2 minutes. Answer 7 quick multiple-choice questions about your B2B customer volume, certificate storage, renewal tracking, and nexus states — no account creation or credit card required.",
  },
  {
    q: "Can I try the certificate collection workflow after the check?",
    a: "Yes. You can jump straight into our no-login Live ECM Sandbox to test magic buyer upload links, Good Faith validation checklists, and 1-click Audit ZIP exports in under 60 seconds.",
  },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: "https://saastaxcalc.com/" },
        { "@type": "ListItem", position: 2, name: "Audit Readiness Check", item: "https://saastaxcalc.com/readiness-check/" },
      ],
    },
    {
      "@type": "SoftwareApplication",
      name: "50-State Exemption Certificate Audit Readiness Assessment",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: "https://saastaxcalc.com/readiness-check/",
      description: PAGE_DESC,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
      },
    },
    {
      "@type": "FAQPage",
      mainEntity: READINESS_FAQS.map((item) => ({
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

export default function ReadinessCheckPage() {
  return (
    <BrandPageShell eyebrow="">
    <div className="rc-standalone-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <ReadinessCheckClient />

      <section
        className="stc-faq-section"
        aria-label="Audit Readiness Check FAQs and Compliance Playbook"
        style={{ paddingTop: 18, paddingBottom: 36 }}
      >
        <div className="stc-container">
          <div className="stc-faq-shell">
            <div className="stc-faq-head">
              <span className="stc-pill-tag">FAQ</span>
              <h2 className="stc-faq-h2">Frequently Asked Questions</h2>
            </div>

            <div className="stc-faq-list">
              {READINESS_FAQS.map((item) => (
                <details key={item.q} className="stc-faq-item">
                  <summary className="stc-faq-summary">
                    <h3>{item.q}</h3>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="stc-faq-chevron"
                      aria-hidden="true"
                    >
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </summary>
                  <p className="stc-faq-answer">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
    </BrandPageShell>
  );
}
