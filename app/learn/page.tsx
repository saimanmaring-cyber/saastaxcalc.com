import type { Metadata } from "next";
import SiteShell from "@/components/layout/SiteShell";
import { LearnHubClient } from "@/components/marketing/LearnHubClient";
import { LEARNING_GUIDES } from "@/content/learningCenter";
import {
  SITE_URL,
  breadcrumbNode,
  jsonLdScript,
  organizationNode,
  webPageNode,
  webSiteNode,
} from "@/lib/shared/seo";
import "@/components/marketing/LearnCenterStyles.css";

export const metadata: Metadata = {
  title: "Learning Center — Guides, Billing Help, FAQs & Tax Glossary",
  description:
    "Step-by-step guides for every tool on SaaSTaxCalc: exemption certificates, 2027 CA & CO tax calculators, plans, Dodo Payments billing, FAQs, and glossary.",
  alternates: {
    canonical: "/learn/",
  },
  openGraph: {
    title: "SaaSTaxCalc Learning Center — Guides, Billing Help, FAQs & Glossary",
    description:
      "Learn how to set up nexus states, collect passwordless certificates, use the free 2027 calculators, and understand plans, renewals, and refunds.",
    url: "/learn/",
    type: "website",
  },
};

const LEARN_HUB_JSON_LD = jsonLdScript([
  organizationNode,
  webSiteNode,
  {
    ...webPageNode({
      path: "/learn/",
      title: "SaaSTaxCalc Learning Center",
      description:
        "Step-by-step guides for exemption certificates, 2027 CA & CO tax calculators, plans, billing, FAQs, and sales tax glossary.",
    }),
    "@type": "CollectionPage",
  },
  breadcrumbNode([
    { name: "Home", path: "/" },
    { name: "Learning Center", path: "/learn/" },
  ]),
  {
    "@type": "ItemList",
    itemListElement: LEARNING_GUIDES.map((guide, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      url: `${SITE_URL}/learn/${guide.slug}/`,
      name: guide.title,
    })),
  },
]);

export default function LearnHubPage() {
  return (
    <SiteShell>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: LEARN_HUB_JSON_LD }}
      />
      <LearnHubClient />
    </SiteShell>
  );
}
