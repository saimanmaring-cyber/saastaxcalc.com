import type { Metadata } from "next";
import SiteShell from "@/components/layout/SiteShell";
import { LearnHubClient } from "@/components/marketing/LearnHubClient";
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

export default function LearnHubPage() {
  return (
    <SiteShell>
      <LearnHubClient />
    </SiteShell>
  );
}
