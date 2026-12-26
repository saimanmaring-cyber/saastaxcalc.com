/**
 * Shared structured-data helpers. Every public page builds one JSON-LD @graph
 * from these nodes so search engines and AI answer engines see the same
 * Organization / WebSite / WebPage facts everywhere.
 */

export const SITE_URL = "https://saastaxcalc.com";

export const SITE_NAME = "SaaSTaxCalc.com";

/** Date the current page revision shipped (keep in sync across pages). */
export const SITE_REVISED = "2026-12-14";

export const organizationNode = {
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  legalName: "SaaSTaxCalc Inc.",
  url: `${SITE_URL}/`,
  logo: `${SITE_URL}/logo-square.webp`,
  email: "support@saastaxcalc.com",
  sameAs: [
    "https://x.com/saastaxcalc",
    "https://www.linkedin.com/in/saastax-calculator-034750451/",
    "https://github.com/saimanmaring-cyber/saastaxcalc.com",
  ],
  description:
    "SaaSTaxCalc.com publishes free 2027 SaaS sales tax calculators for California SB 122 and Colorado HB 26-1223 and sells a 50-state Exemption Certificate Manager for B2B SaaS companies and CPA firms.",
};

export const webSiteNode = {
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  url: `${SITE_URL}/`,
  name: SITE_NAME,
  inLanguage: "en-US",
  publisher: { "@id": `${SITE_URL}/#organization` },
};

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export function breadcrumbNode(items: BreadcrumbItem[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${SITE_URL}${item.path}`,
    })),
  };
}

export function webPageNode(opts: {
  path: string;
  title: string;
  description: string;
  dateModified?: string;
}) {
  return {
    "@type": "WebPage",
    "@id": `${SITE_URL}${opts.path}#webpage`,
    url: `${SITE_URL}${opts.path}`,
    name: opts.title,
    description: opts.description,
    inLanguage: "en-US",
    dateModified: opts.dateModified || SITE_REVISED,
    isPartOf: { "@id": `${SITE_URL}/#website` },
    about: { "@id": `${SITE_URL}/#organization` },
    breadcrumb: undefined as unknown,
  };
}

export function faqNode(faqs: Array<{ q: string; a: string }>) {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: { "@type": "Answer", text: faq.a },
    })),
  };
}

export function howToNode(opts: {
  name: string;
  description: string;
  steps: Array<{ name: string; text: string }>;
}) {
  return {
    "@type": "HowTo",
    name: opts.name,
    description: opts.description,
    totalTime: "P1D",
    step: opts.steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.name,
      text: step.text,
    })),
  };
}

export function softwareAppNode(opts: {
  name: string;
  url: string;
  description: string;
  featureList: string[];
}) {
  return {
    "@type": "SoftwareApplication",
    name: opts.name,
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    url: opts.url,
    description: opts.description,
    dateModified: SITE_REVISED,
    featureList: opts.featureList,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      description: "Free to use, no account required.",
    },
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

/** Serializes a graph for a page-level JSON-LD script tag. */
export function jsonLdScript(graph: unknown[]) {
  return JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
}
