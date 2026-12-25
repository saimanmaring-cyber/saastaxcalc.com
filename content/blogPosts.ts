import { FaqItem } from "@/components/marketing/FaqAccordion";

export type BlogCategory =
  | "State-by-State SaaS Tax"
  | "2027 CA & CO Updates"
  | "Billing & Compliance";

export interface BlogTable {
  headers: string[];
  rows: string[][];
}

export interface BlogExample {
  title: string;
  lines: string[];
  result: string;
}

export interface BlogSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  table?: BlogTable;
  image?: {
    src: string;
    alt: string;
    caption: string;
  };
  callout?: {
    label: string;
    tone: "tip" | "warning";
    text: string;
  };
  examples?: BlogExample[];
  quickLinks?: {
    label: string;
    href: string;
  }[];
}

export interface BlogSource {
  label: string;
  url: string;
}

export interface BlogPost {
  slug: string;
  title: string;
  metaTitle: string;
  description: string;
  category: BlogCategory;
  publishedAt: string;
  /** `draft` and `scheduled` entries stay out of public routes, listings, and the sitemap until due. */
  publicationStatus?: "draft" | "scheduled" | "published";
  /** ISO 8601 timestamp with an explicit timezone offset for scheduled posts. */
  publishAt?: string;
  modifiedAt?: string;
  updatedAt?: string;
  panelTitle?: string;
  faqHeading?: string;
  breadcrumbLabel?: string;
  theme?: "default" | "amber";
  heroStats?: {
    label: string;
    value: string;
  }[];
  disclaimer?: string;
  readTime: string;
  quickSummary: string[];
  sections: BlogSection[];
  faqs: FaqItem[];
  sources: BlogSource[];
}

export const BLOG_POSTS: BlogPost[] = [
  {
    slug: "saas-sales-tax-by-state-2027",
    title: "SaaS Sales Tax by State (2027): All 50 States + CA & CO",
    metaTitle: "SaaS Sales Tax by State (2027): All 50 States + CA & CO",
    description:
      "A 2027 SaaS sales tax research starting point for all 50 US states. Compare selected state rules and check each agency's current guidance before relying on a classification or threshold.",
    category: "State-by-State SaaS Tax",
    publishedAt: "2026-11-19",
    updatedAt: "2026-12-14",
    publicationStatus: "published",
    readTime: "12 min read",
    quickSummary: [
      "Many states tax some SaaS. California and Colorado expand state taxation of qualifying software on January 1, 2027; exclusions and local rules still matter.",
      "Nexus and product taxability are starting points. Sourcing, exemptions, marketplace rules and collection responsibilities also matter.",
      "Buyer use, product classification and exemption documentation can change the result in states including Connecticut, Maryland, Iowa and Ohio.",
    ],
    sections: [
      {
        id: "short-answer",
        heading: "The Short Answer: Do You Have to Charge Sales Tax on SaaS?",
        paragraphs: [
          "There is no single US federal sales tax. Every state writes its own rule—so the exact same $100/month SaaS plan can be 100% taxable in New York, 80% taxable in Texas, taxed at 1% for businesses in Connecticut, and completely tax-free in Florida.",
          "Until recently, founders could ignore two of the biggest software markets in the country because neither California nor Colorado taxed standard cloud SaaS. That ends on January 1, 2027, when both states start taxing prewritten SaaS on the same day.",
        ],
        callout: {
          label: "What happens if you miss this",
          tone: "warning",
          text: "Sales tax is supposed to be paid by your customer at checkout. If you cross a state's threshold and forget to collect it, the state can assess the uncollected tax against your company—plus interest and penalties.",
        },
      },
      {
        id: "two-step-test",
        heading: "How the 2-Step SaaS Tax Test Works",
        paragraphs: [
          "Having one customer in New York or California does not mean you must register and collect tax there right away. Before you add sales tax to any invoice, both of these steps must be true:",
        ],
        bullets: [
          "Step 1 — Nexus Check: You have nexus either through physical presence (an in-state employee or office may create physical nexus, depending on state law and activities) or by crossing the state's annual sales threshold (typically $100,000/year, or $500,000/year in California and Texas).",
          "Step 2 — State Taxability: Even with nexus, you only collect tax if the state taxes SaaS for that buyer type (B2B vs. B2C). For example, $1,000,000 in Florida sales creates nexus, but standalone cloud SaaS is exempt in Florida so tax remains $0.",
        ],
      },
      {
        id: "jan-2027-ca-co",
        heading: "What Changes on January 1, 2027: California & Colorado",
        paragraphs: [
          "If you sell software in the US, mark January 1, 2027 on your calendar. Both California and Colorado passed new 2026 laws that pull prewritten SaaS into sales tax starting on New Year's Day:",
        ],
        table: {
          headers: ["Rule", "California (SB 122)", "Colorado (HB 26-1223)"],
          rows: [
            ["Starts On", "January 1, 2027", "January 1, 2027"],
            ["State Base Rate", "7.25%", "2.90%"],
            ["Rate examples", "Selected city samples: 7.25% to 11.25%", "Rates vary by address; selected examples only"],
            ["Economic Nexus Limit", "> $500,000 / year in CA sales", "> $100,000 / year in CO retail sales"],
            ["B2B vs. B2C", "Qualifying B2B and B2C transactions can be taxable", "Click-through ToS is taxable for both"],
            ["Big Enterprise Rule", "Qualifying aggregate sales to one buyer over $5M can shift liability, subject to rules and documentation", "Individually negotiated, signed license agreements can be exempt"],
          ],
        },
        callout: {
          label: "Watch out in Colorado",
          tone: "warning",
          text: "Colorado's $100,000 limit is 5× lower than California's, and many Colorado cities (including Denver, Boulder, Colorado Springs, and Aurora) are self-collecting 'home-rule' cities with their own local rules. Colorado's state guidance does not determine taxability in self-administered home-rule cities. Review the California guide for its selected city rates and direct-pay rules.",
        },
      },
      {
        id: "split-rule-states",
        heading: "6 States That Split B2B vs. B2C SaaS Tax Rules",
        paragraphs: [
          "Most billing mistakes happen in states where taxability or the tax rate changes depending on whether the buyer is a business or an individual consumer:",
        ],
        table: {
          headers: ["State", "Business Buyer (B2B)", "Personal Buyer (B2C)", "What to Remember"],
          rows: [
            ["Texas", "80% Taxable", "80% Taxable", "Qualifying data processing is generally 80% taxable; classification and current rules matter."],
            ["Ohio", "Taxable", "Exempt ($0)", "Business-use electronic information services may be taxable; classification matters."],
            ["Connecticut", "1.00% Rate", "6.35% Rate", "B2B SaaS gets a huge discount down to 1%."],
            ["Maryland", "3% if qualifying", "Generally 6%", "The enterprise-system and commercial-use requirements matter."],
            ["Iowa", "Exempt if qualifying", "Generally taxable", "The commercial enterprise exemption requires qualifying exclusive use."],
            ["New Jersey", "Mostly Exempt", "Mostly Exempt", "Standard SaaS is exempt, but searchable database/info services can be taxed."],
          ],
        },
      },
      {
        id: "real-invoice-examples",
        heading: "Real Invoice Examples: What You Actually Charge",
        paragraphs: [
          "Tax rules click much faster when you see real dollar math. Here is what the exact same $10,000 B2B SaaS invoice looks like in four different states in 2027 (assuming you have nexus in each state):",
        ],
        examples: [
          {
            title: "San Francisco, CA (SB 122)",
            lines: [
              "Invoice: $10,000.00 (Prewritten SaaS)",
              "Rate: 7.25% CA base + 1.375% SF district = 8.625%",
              "Taxable base: 100% of invoice",
            ],
            result: "Sales Tax: $862.50",
          },
          {
            title: "Denver, CO (HB 26-1223)",
            lines: [
              "Invoice: $10,000.00 (Click-Through ToS)",
              "Illustrative rate only: confirm current tax using the purchaser's street address and official local rules.",
              "State and state-administered tax may be exempt under a qualifying negotiated license; Denver rules must be checked separately.",
            ],
            result: "Sales Tax: $915.00",
          },
          {
            title: "Austin / Dallas, TX (80% Rule)",
            lines: [
              "Invoice: $10,000.00 (Data Processing / SaaS)",
              "Taxable base: 80% ($8,000.00) — 20% is exempt",
              "Calculation: $8,000 × 8.25% TX rate",
            ],
            result: "Sales Tax: $660.00",
          },
          {
            title: "Connecticut (B2B Reduced Rate)",
            lines: [
              "Invoice: $10,000.00 (Business Customer)",
              "Rate: 1.00% B2B computer/data service rate",
              "Note: Personal/consumer buyer would pay 6.35% ($635)",
            ],
            result: "Sales Tax: $100.00",
          },
        ],
      },
      {
        id: "all-50-states-table",
        heading: "All 50 States + D.C. SaaS Taxability Table (2027)",
        paragraphs: [
          "Taxability depends on the transaction. This table is a starting point, not a determination, and every state classification and threshold should be re-checked against the agency's current guidance before you rely on it. " +
          "\"Exempt\" in this table means hosted access alone is outside the tax base; it does not mean the state ignores your product. In several of these states a downloaded client, an installed agent, a written ruling on your specific facts, or a separately stated add-on can make part or all of the charge taxable, and some states tax SaaS that qualifies as an information or data-processing service. \"Taxable\" is read broadly: the state taxes the software, and how it is delivered rarely changes that.",
          "Broadly, jurisdictions may fit into one of four models: taxable in some circumstances, buyer-split or partial rate, often outside the tax base, or no state sales tax. The rows below are a research starting point, not a complete or currently verified legal survey. Check each state's current official guidance for the product, customer, sourcing, nexus period, and local taxes before relying on a row:",
        ],
        table: {
          headers: ["State", "2027 SaaS Taxability", "Base State Rate", "Economic Nexus Threshold", "Key 2027 Rule & Law Reference"],
          rows: [
            ["Alabama", "Unclear (No Published Rule)", "4.00%", "$250,000", "Alabama treats software as taxable property under Rule 810-6-1-.37 but never addresses pure remote access, and ADOR has no published SaaS ruling. Any download, client agent or offline copy is taxable — confirm in writing with ADOR."],
            ["Alaska", "No State Tax (NOMAD)", "0.00%", "$100,000 / 200 txns", "Zero statewide sales tax; remote sellers may be subject to local borough sales taxes via ARSSTC."],
            ["Arizona", "Taxable (B2B & B2C)", "5.60%", "$100,000", "Taxed under Transaction Privilege Tax (TPT) as personal property rental (A.R.S. § 42-5071)."],
            ["Arkansas", "Exempt (Cloud SaaS)", "6.50%", "$100,000 / 200 txns", "Remotely accessed prewritten software without physical storage media is exempt."],
            ["California", "Taxable (Starts Jan 1, 2027)", "7.25%", "$500,000", "SB 122 expands sales tax to SaaS. Single-buyer enterprise deals > $5M shift tax to buyer via Direct-Pay Permits."],
            ["Colorado", "Taxable (Starts Jan 1, 2027)", "2.90%", "$100,000", "HB 26-1223 taxes click-through ToS. Individually negotiated & signed license agreements can be exempt."],
            ["Connecticut", "Partial / Split Rate", "1.00% (B2B) / 6.35% (B2C)", "$100,000 and 200 txns", "B2B computer and data processing services taxed at reduced 1% rate; B2C taxed at standard 6.35%."],
            ["Delaware", "No State Tax (NOMAD)", "0.00%", "None", "No state sales or use tax; in-state businesses pay Delaware Gross Receipts Tax."],
            ["District of Columbia", "Taxable (B2B & B2C)", "6.00%", "$100,000 / 200 txns", "Digital goods and cloud software taxed at standard 6.00% rate (D.C. Code § 47-2001)."],
            ["Florida", "Exempt (Cloud SaaS)", "6.00%", "$100,000", "Cloud-hosted SaaS is non-taxable because no tangible personal property changes hands (s. 212.02(19), F.S.; Rule 12A-1.032 covers only software sold on tangible media; see TAA 16A-014). Canned software on a disc or USB remains taxable."],
            ["Georgia", "Exempt (Cloud SaaS)", "4.00%", "$100,000 / 200 txns", "Remotely accessed software without download or local installation is exempt."],
            ["Hawaii", "Taxable (B2B & B2C)", "4.00%", "$100,000 / 200 txns", "Taxed under General Excise Tax (GET) on gross business income (4.50% in Oahu)."],
            ["Idaho", "Exempt (Cloud SaaS)", "6.00%", "$100,000", "Computer software “delivered electronically” or “remote[ly] access[ed]” is excluded from the tangible personal property definition (Idaho Code § 63-3616(b); IDAPA 35.01.02.027.04). Software on physical media remains taxable."],
            ["Illinois", "Exempt Statewide (Chicago 11% Tax)", "6.25%", "$100,000 / 200 txns", "Exempt from state ROT; City of Chicago levies 11% Personal Property Lease Transaction Tax (PPLTT)."],
            ["Indiana", "Exempt (Cloud SaaS)", "7.00%", "$100,000", "Information Bulletin #8 confirms remotely accessed software without download is non-taxable."],
            ["Iowa", "Partial / B2C Only", "6.00%", "$100,000", "Qualifying commercial enterprises may claim an exemption for exclusive qualifying use; other sales can be taxable."],
            ["Kansas", "Exempt (Cloud SaaS)", "6.50%", "$100,000", "Cloud software accessed over the internet without downloading code is exempt."],
            ["Kentucky", "Taxable (B2B & B2C)", "6.00%", "$100,000 / 200 txns", "Prewritten computer software access services are taxable under KRS § 139.200."],
            ["Louisiana", "Taxable (B2B & B2C)", "5.00%", "$100,000", "Taxable as tangible personal property / digital property; parishes self-administer local taxes up to 10%+."],
            ["Maine", "Exempt (Cloud SaaS)", "5.50%", "$100,000", "Pure cloud SaaS without download or physical media is non-taxable."],
            ["Maryland", "Partial / Split Rate", "3.00% (Enterprise) / 6.00% (B2C)", "$100,000 / 200 txns", "Qualifying commercial enterprise-system SaaS may be 3%; other software transactions can be 6%."],
            ["Massachusetts", "Taxable (B2B & B2C)", "6.25%", "$100,000", "Prewritten software is taxable “regardless of the method of delivery,” including transfers of rights to use software installed on a remote server (830 CMR 64H.1.3(3)(a)). Subsection (14) only exempts access bundled into a non-software service with no separate software charge."],
            ["Michigan", "Exempt (Cloud SaaS)", "6.00%", "$100,000 / 200 txns", "Pure cloud SaaS without mandatory desktop app or local client agent is exempt (Auto-Owners decision)."],
            ["Minnesota", "Exempt (Cloud SaaS)", "6.875%", "$100,000 / 200 txns", "Remotely hosted SaaS without transfer of code is non-taxable under state guidelines."],
            ["Mississippi", "Exempt (Out-of-State Cloud)", "7.00%", "$250,000", "SaaS hosted on servers located outside Mississippi is exempt; locally hosted software is taxable at 7%."],
            ["Missouri", "Exempt (Cloud SaaS)", "4.225%", "$100,000", "SaaS accessed over the internet is treated as a non-taxable service."],
            ["Montana", "No State Tax (NOMAD)", "0.00%", "None", "Zero state sales or use tax."],
            ["Nebraska", "Exempt (Cloud SaaS)", "5.50%", "$100,000", "Remotely accessed software where buyer does not take possession of code is exempt."],
            ["Nevada", "Exempt (Cloud SaaS)", "6.85%", "$100,000 / 200 txns", "Pure cloud SaaS is treated as a non-taxable service under NV Admin. Code 372.080."],
            ["New Hampshire", "No State Tax (NOMAD)", "0.00%", "None", "Zero state sales or use tax."],
            ["New Jersey", "Mostly Exempt", "6.625%", "$100,000 / 200 txns", "Standard cloud SaaS is exempt; only structured information/searchable database services are taxed."],
            ["New Mexico", "Taxable (B2B & B2C)", "4.875%", "$100,000", "Taxable under Gross Receipts Tax (GRT) covering all digital goods, licensing, and software services."],
            ["New York", "Taxable (B2B & B2C)", "4.00%", "$500,000 AND 100 txns", "Taxable under NY Tax Law § 1105(a) & TB-ST-128; supports Multiple Points of Use (MPU) seat apportionment."],
            ["North Carolina", "Exempt (Cloud SaaS)", "4.75%", "$100,000 / 200 txns", "Cloud-based SaaS without electronic download is exempt from sales and use tax."],
            ["North Dakota", "Exempt (Cloud SaaS)", "5.00%", "$100,000", "Remotely hosted software is treated as an exempt professional/computer service."],
            ["Ohio", "Partial / B2B Only", "5.75%", "$100,000 / 200 txns", "Qualifying business-use electronic information or data services may be taxable; assess the actual service."],
            ["Oklahoma", "Exempt (Cloud SaaS)", "4.50%", "$100,000", "Cloud software without physical media or electronic download is exempt."],
            ["Oregon", "No State Tax (NOMAD)", "0.00%", "None", "Zero statewide sales tax (in-state businesses pay Oregon Corporate Activity Tax)."],
            ["Pennsylvania", "Taxable (B2B & B2C)", "6.00%", "$100,000", "Prewritten software accessed via cloud is taxable under 72 P.S. § 7201(m) (7% Allegheny, 8% Philly)."],
            ["Rhode Island", "Taxable (B2B & B2C)", "7.00%", "$100,000 / 200 txns", "Prewritten software delivered electronically and “vendor-hosted prewritten computer software” (access with or without any download) are both taxable sales (R.I. Gen. Laws §§ 44-18-7(14)–(15), 44-18-7.1(g)(vii))."],
            ["South Carolina", "Taxable (B2B & B2C)", "6.00%", "$100,000", "Cloud-hosted software treated as taxable communication service under SC Rev. Rul. 23-1."],
            ["South Dakota", "Taxable (B2B & B2C)", "4.20%", "$100,000", "SaaS and digital goods taxed under SDCL § 10-45-5.2."],
            ["Tennessee", "Taxable (B2B & B2C)", "7.00%", "$100,000", "Remotely accessed software taxable under Tenn. Code Ann. § 67-6-231 (local rates up to 2.75%)."],
            ["Texas", "Partial / 80% Taxable", "6.25%", "$500,000", "Taxed as data processing service with a mandatory 20% statutory exemption (80% taxable base)."],
            ["Utah", "Taxable (B2B & B2C)", "4.85%", "$100,000", "Prewritten cloud software is taxable under Utah Code § 59-12-103."],
            ["Vermont", "Taxable (B2B & B2C)", "6.00%", "$100,000 / 200 txns", "Prewritten software accessed remotely is taxable under 32 V.S.A. § 9701."],
            ["Virginia", "Exempt (Cloud SaaS)", "5.30%", "$100,000 / 200 txns", "Services delivering software electronically, with no exchange of tangible personal property, are exempt (§ 58.1-609.5(1); see P.D. 25-98). 23 VAC 10-210-4040 supplies the true-object test for mixed deals. 2026's HB 900 would have taxed digital goods from 2027 but failed, so the exemption stands."],
            ["Washington", "Taxable (B2B & B2C)", "6.50%", "$100,000", "Taxed as Digital Automated Service (DAS) under RCW 82.04.192 plus B&O tax (Seattle combined rate >10%)."],
            ["West Virginia", "Taxable (B2B & B2C)", "6.00%", "$100,000 / 200 txns", "Prewritten software and computer services are taxable under WV Code § 11-15-2."],
            ["Wisconsin", "Exempt (Cloud SaaS)", "5.00%", "$100,000", "Pure cloud SaaS without downloadable components is non-taxable; client-side agent downloads can taint."],
            ["Wyoming", "Exempt (Cloud SaaS)", "4.00%", "$100,000", "Remotely accessed software without transfer of code is exempt."]
          ],
        },
      },
      {
id: "seven-states-that-trip-up-founders",
        heading: "7 States Where SaaS Founders Make Common Mistakes",
        paragraphs: [
          "Even experienced finance teams get caught by local quirks in these seven states:",
        ],
        bullets: [
          "Illinois vs. Chicago: Illinois doesn't tax cloud SaaS at the state level—but the City of Chicago charges its own Personal Property Lease Transaction Tax on cloud software used inside Chicago.",
          "New York Multi-Location Seats: New York taxes SaaS (8.875% in NYC), but if a NYC company buys 100 seats and 60 employees work outside New York, you can split the tax so you only tax the 40 New York seats (with written proof).",
          "Washington State (Sales Tax + B&O): Washington taxes SaaS as a Digital Automated Service (6.5% state + local, over 10% in Seattle) AND charges a separate Business & Occupation (B&O) tax. Since October 1, 2025, Washington also expanded sales tax to custom software and IT support.",
          "Michigan, Minnesota & Wisconsin: Pure cloud SaaS is generally exempt, but shipping a mandatory downloadable desktop app or local software agent can flip your product from exempt to taxable.",
          "Pennsylvania: Taxes SaaS at 6% statewide, plus 1% in Allegheny County (Pittsburgh) and 2% in Philadelphia (8% total).",
          "Mississippi: Exempts SaaS hosted on cloud servers outside Mississippi (like AWS us-east/us-west), while locally hosted software can be taxable.",
          "Alaska: No state sales tax, but individual Alaskan boroughs and cities tax remote SaaS through the Alaska Remote Seller Sales Tax Commission (ARSSTC).",
        ],
      },
      {
        id: "nexus-thresholds-cheat-sheet",
        heading: "When Does Economic Nexus Actually Kick In?",
        paragraphs: [
          "You don't need to memorize 45 different thresholds. Almost every state fits into one of three simple tiers:",
        ],
        table: {
          headers: ["Nexus Tier", "Trigger Limit", "Key SaaS-Tax States"],
          rows: [
            ["Standard Tier", "$100,000 / year in state sales", "Colorado, Washington, Pennsylvania, Massachusetts, Tennessee, Utah, Arizona, Ohio, Maryland, Connecticut"],
            ["Big-State Tier", "$500,000 / year in state sales", "California ($500k), Texas ($500k), New York ($500k AND 100 transactions)"],
            ["Physical presence", "Depends on state law and activities", "Employees, offices or representatives can establish nexus even below economic thresholds"],
          ],
        },
        callout: {
          label: "Good news for high-ACV enterprise SaaS in New York",
          tone: "tip",
          text: "New York requires more than $500,000 in qualifying sales AND more than 100 sales in the preceding four sales-tax quarters. If you have 20 enterprise NY clients paying $600,000 total on annual invoices (20 transactions), you may not trigger NY economic nexus—verify with a CPA.",
        },
      },
      {
        id: "three-legal-ways-to-lower-tax",
        heading: "3 Legal Ways to Lower or Shift Your B2B SaaS Tax Bill",
        paragraphs: [
          "Before charging full sales tax on a big enterprise quote, check whether any of these three standard rules apply:",
        ],
        bullets: [
          "1. Review Custom Work Separately: Identify and reasonably itemize custom development and consulting. Separate charges alone do not guarantee an exemption; state law and the facts control.",
          "2. Collect Certificates Early: Ask resellers, nonprofits, government buyers, and California >$5M enterprise buyers (CDTFA Use Tax Direct Pay Permit) for signed certificates BEFORE sending the invoice.",
          "3. Document Seat Locations for Multi-State Buyers: If a California or New York headquarters buys seats used 100% by remote teams in Florida or Oregon, keep a written seat-location breakdown on file.",
        ],
      },
      {
        id: "simple-5-step-checklist",
        heading: "Your Pre-2027 Checklist",
        paragraphs: [
          "Don't panic and register in 40 states at once—registration can create ongoing filing obligations, even when no tax is due. Filing frequency and closure rules vary. Follow these five steps in order:",
        ],
        bullets: [
          "1. Export your last 12 months of Stripe/ERP revenue grouped by customer state.",
          "2. Highlight states where you either have a remote W-2 employee OR are close to $100k ($500k in CA/TX/NY).",
          "3. Start collecting full street addresses instead of 5-digit ZIP codes in your checkout, since California districts and Colorado home-rule cities split ZIP codes.",
          "4. Tag your products cleanly: separate Prewritten SaaS, Custom Software, and Negotiated Colorado MSAs.",
          "5. Pick your workflow: if you only have 1–2 taxable states, you can monitor with free calculators; once you hit 3+ states (especially CA + CO), connect an automated tool like Quaderno, Numeral, Kintsugi, or Avalara—or use a Merchant of Record like Paddle.",
          "6. Run a diagnostic before Jan 1, 2027: Take our free 2-minute 2027 Tax Readiness Check (at /readiness-check/) to evaluate your company's exposure and download the 14-Page U.S. Exemption Certificate Playbook.",
        ],
      },
    ],
    faqs: [
      {
        q: "1. Which states tax SaaS in 2027?",
        a: "Many states and Washington, D.C. tax some forms of SaaS, depending on the product and transaction. California's SB 122 and Colorado's HB 26-1223 are scheduled to take effect January 1, 2027. Rates depend on destination, and taxability depends on the product and transaction. See the state-by-state table as a research starting point and confirm current rules with each tax agency.",
      },
      {
        q: "2. Which major states exempt SaaS from sales tax in 2027?",
        a: "Pure cloud SaaS (accessed over a browser without downloading local code or client agents) is completely exempt from state sales tax in major economies including Florida, Georgia, Virginia, Nevada, Missouri, North Carolina, Michigan, Minnesota, and Wisconsin (assuming no downloadable app taints the exemption). The five NOMAD states also have zero statewide sales tax on any transaction: Alaska (local boroughs may tax via ARSSTC), Delaware, Montana, New Hampshire, and Oregon.",
      },
      {
        q: "3. How do B2B vs. B2C SaaS tax rules differ by state?",
        a: "Several key states enforce starkly different tax rules based on whether the buyer is a business (B2B) or a consumer (B2C): Connecticut taxes B2B SaaS at a reduced 1% rate vs. 6.35% for personal use; Iowa exempts qualifying commercial enterprises for exclusive use while other sales can be taxable; Ohio taxes certain electronic information and data services for business use; Colorado generally taxes click-through licenses at the state level but may exempt a qualifying individually negotiated license; home-rule cities have separate rules; and California taxes both but allows single-buyer enterprise accounts over $5M to shift collection to the buyer via CDTFA Direct Payment Permits.",
      },
      {
        q: "4. What are the economic nexus thresholds for SaaS across US states?",
        a: "Most states follow a standard $100,000 annual sales threshold (such as Colorado, Washington, Pennsylvania, Massachusetts, and Tennessee). Three of the largest SaaS markets require a higher $500,000 threshold: California ($500,000 in sales), Texas ($500,000 in gross receipts), and New York (more than $500,000 in qualifying sales AND more than 100 transactions in the preceding four sales-tax quarters). An in-state employee can establish physical nexus below an economic threshold; review the applicable law and activities.",
      },
      {
        q: "5. How do SaaS companies handle tax-exempt B2B customers?",
        a: "Documentation depends on the exemption. A resale claim may require a valid resale certificate; California direct-pay and Colorado negotiated-license transactions have different requirements. Keep the applicable certificate, agreement and supporting records, and check state rules on timing and good-faith acceptance.",
      },
      {
        q: "6. How does Texas's 80% SaaS sales tax rule work?",
        a: "Texas generally exempts 20% of qualifying data processing charges. Classification depends on the service. The Comptroller proposed changes for hosted technology in November 2026; check the final rule and effective date before invoicing.",
      },
      {
        q: "7. How does Illinois statewide SaaS exemption work vs. Chicago's 11% Lease Tax?",
        a: "Illinois exempts cloud software from Retailers' Occupation Tax at the state level. However, the City of Chicago levies its own 11% Personal Property Lease Transaction Tax (PPLTT) on cloud software used by employees or businesses within Chicago city limits.",
      },
      {
        q: "8. Does 1 remote employee create SaaS sales tax nexus?",
        a: "An in-state employee can create physical nexus even below an economic threshold. The result depends on state law and the employee’s activities; consult a tax advisor.",
      },
      {
        q: "9. Do I owe New York tax if I have 20 clients paying $600,000?",
        a: "New York's economic nexus test requires more than $500,000 in qualifying sales AND more than 100 sales during the immediately preceding four sales-tax quarters. With only 20 annual invoices and no physical presence in NY, you may not trigger NY economic nexus—confirm with a CPA.",
      },
      {
        q: "10. Where can I calculate exact 2027 CA & CO SaaS tax and download a PDF?",
        a: "Use our California or Colorado calculator for an estimate. Confirm the address, effective date, local taxability and exemptions with the relevant tax authorities before invoicing.",
      },
    ],
    sources: [
      { label: "Louisiana Department of Revenue — Sales Tax Rate", url: "https://revenue.louisiana.gov/tax-education-and-faqs/faqs/sales-tax-reform/what-is-the-state-sales-tax-rate/" },
      { label: "New Mexico — Local Option Taxes", url: "https://www.tax.newmexico.gov/governments/municipal-county-governments/local-option-taxes/" },
      { label: "CDTFA — Approved Digital Product Regulations", url: "https://cdtfa.ca.gov/taxes-and-fees/digital-products-emergency.htm" },
      { label: "Texas — Proposed Hosted Technology Rule", url: "https://comptroller.texas.gov/about/media-center/news/20261118-comptroller-huffines-kills-tax-on-cloud-computing-internet-hosting-and-artificial-intelligence-1795032827663" },
      { label: "Utah — Remote Sellers", url: "https://tax.utah.gov/sales/remote-sellers" },
      { label: "Colorado — Computer Software", url: "https://tax.colorado.gov/sales-use-tax-topics-computer-software" },
      { label: "New York — Remote Seller Registration", url: "https://www.tax.ny.gov/pubs_and_bulls/publications/sales/nexus.htm" },
      {
        label: "CDTFA California City and County Rates",
        url: "https://www.cdtfa.ca.gov/taxes-and-fees/rates.aspx",
      },
      {
        label: "Colorado DOR DR 1002 rates & HB 26-1223 Notice",
        url: "https://tax.colorado.gov/DR1002",
      },
      {
        label: "Texas Comptroller Rule 3.330 (80% Data Processing Exemption)",
        url: "https://comptroller.texas.gov/taxes/publications/96-259.php",
      },
      {
        label: "New York State Department of Taxation TB-ST-128 (Computer Software)",
        url: "https://www.tax.ny.gov/pubs_and_bulls/tg_bulletins/st/computer_software.htm",
      },
      {
        label: "Stripe — Software Sales Tax for SaaS Companies by State",
        url: "https://stripe.com/resources/more/software-sales-tax-for-saas-companies",
      },
      {
        label: "Kintsugi — SaaS Sales Tax by State Guide",
        url: "https://trykintsugi.com/blog/sales-tax-on-saas",
      },
      {
        label: "Quaderno — US Sales Tax for SaaS by State",
        url: "https://quaderno.io/blog/us-sales-tax/sales-taxes-for-saas-in-us/",
      },
      {
        label: "TaxCloud — SaaS Sales Tax by State",
        url: "https://taxcloud.com/blog/saas-sales-tax-by-state/",
      },
      {
        label: "Free 2027 Tax Readiness Assessment & 14-Page Playbook",
        url: "/readiness-check/",
      },
    ],
  },
  {
    slug: "california-sb-122-saas-sales-tax-2027",
    title: "California Senate Bill 122 (SB 122): 2027 SaaS Sales Tax Guide, City Rates & $5M Direct-Pay Rules",
    metaTitle: "California SB 122 (2027): SaaS Tax Rates & $5M Direct-Pay",
    description:
      "California SB 122 taxes qualifying SaaS from January 2027. Review selected city rates, nexus, approved emergency regulations and direct-pay rules.",
    category: "2027 CA & CO Updates",
    publishedAt: "2026-11-26",
    updatedAt: "2026-12-14",
    panelTitle: "California SB 122 (2027) Compliance Breakdown",
    faqHeading: "Frequently Asked Questions About California SB 122",
    readTime: "10 min read",
    quickSummary: [
      "Starting January 1, 2027, California sales and use tax generally applies to retail sales of covered digital products, subject to statutory exclusions and exemptions.",
      "Rates vary by destination and effective date. A city-level example is not a current address-specific rate; verify with CDTFA before invoicing.",
      "Economic nexus triggers at $500,000 in combined California sales under AB 147, while emergency Regulations 1600, 1600.1, and 1600.2 (approved December 10, 2026; operative January 1, 2027) cover pre-2027 access rights, the $5M direct-pay threshold, and MPU seat apportionment.",
    ],
    sections: [
      {
        id: "what-sb-122-changes",
        heading: "What California Senate Bill 122 Changes on January 1, 2027",
        paragraphs: [
          "Cloud SaaS was generally not subject to California sales tax before 2027. Under CDTFA Regulation 1502, California only taxed software delivered on physical media like a CD or USB drive. Because cloud SaaS is accessed remotely with no physical transfer, it stayed exempt through December 31, 2026.",
          "Signed into law on June 29, 2026, California Senate Bill 122 closes that gap. It expands the statutory definition of tangible personal property to include digital products such as prewritten computer software, regardless of how it's delivered or accessed. Qualifying B2B and B2C subscriptions are generally taxable under California SB 122, subject to exclusions and exemptions.",
          "Under CDTFA's Emergency Regulation 1600 (an emergency regulation approved December 10, 2026, operative January 1, 2027), taxability turns on when the right to access becomes effective. A pre-2027 right to access can remain nontaxable even when paid in later installments, while a right that begins on or after January 1, 2027, a monthly renewal, or a later renewal can be taxable. Signing a contract in December 2026 alone is not enough if the right to access doesn't take effect until 2027.",
        ],
        bullets: [
          "Custom computer software: Excluded under California's statutory exclusion when it meets the statutory test for custom programming (not merely minor configuration).",
          "IaaS and PaaS: Excluded only when the offering meets the statutory definition of digital infrastructure under CDTFA guidance.",
          "Digital media and digital assets: Digital audio/video/e-books and digital assets such as cryptocurrency are excluded from the statutory definition.",
        ],
        callout: {
          label: "What happens if you miss this",
          tone: "warning",
          text: "Review locked-price Master Services Agreements (MSAs) before changing invoices. Whether a contract permits a tax charge to be passed through depends on its terms and applicable law; ask counsel to review the agreement.",
        },
      },
      {
        id: "ca-nexus-rules",
        heading: "Do You Have to Collect? California's $500,000 Nexus & Remote-Worker Rules",
        paragraphs: [
          "Under California's AB 147 economic nexus law, you owe sales tax registration if your combined sales of tangible personal property into California exceed $500,000 in the current or preceding calendar year. California has no 200-transaction rule.",
          "One important nuance to confirm with your CPA: SB 122 makes digital products taxable starting January 1, 2027, and official CDTFA guidance has not expressly confirmed whether 2026 exempt SaaS receipts count toward the 2027 $500,000 threshold. Separately, under California Revenue and Taxation Code § 6203, having an in-state employee, office, or representative can create physical nexus depending on their activities in the state—meaning physical presence can trigger registration even below $500,000.",
        ],
        bullets: [
          "Economic nexus: more than $500,000 in combined California sales of tangible personal property in the current or preceding calendar year (no transaction-count test).",
          "Physical nexus (RTC § 6203): An in-state W-2 employee, office, or representative can establish nexus depending on their in-state activities.",
          "Always verify your 2026 vs. 2027 threshold treatment and remote-employee footprint with a qualified tax advisor before registering.",
        ],
      },
      {
        id: "ca-city-rates",
        heading: "Checking California City and District Rates",
        paragraphs: [
          "California has a 7.25% statewide base rate plus local district taxes. For remote, non-in-person sales of digital products, SB 122 refers to the purchaser's known address in the seller's records kept in good faith in the ordinary course. Check the approved regulations for the transaction, local tax, and multiple-points-of-use rules; do not substitute a generic address hierarchy for that review.",
          "A city name or ZIP code may not identify every applicable district. The static sample figures elsewhere on this site are not address lookups. For current rates and sourcing, use CDTFA's address lookup and follow the rules that apply to the specific transaction.",
        ],
        table: {
          headers: ["Example city", "County", "Current rate check"],
          rows: [
            ["Santa Monica", "Los Angeles", "Use CDTFA address lookup"],
            ["Culver City", "Los Angeles", "Use CDTFA address lookup"],
            ["Long Beach", "Los Angeles", "Use CDTFA address lookup"],
            ["Pasadena", "Los Angeles", "Use CDTFA address lookup"],
            ["Glendale", "Los Angeles", "Use CDTFA address lookup"],
            ["Oakland", "Alameda", "Use CDTFA address lookup"],
            ["Los Angeles", "Los Angeles", "Use CDTFA address lookup"],
            ["San Jose", "Santa Clara", "Use CDTFA address lookup"],
            ["San Francisco", "San Francisco", "Use CDTFA address lookup"],
            ["Irvine", "Orange", "Use CDTFA address lookup"],
            ["Anaheim", "Orange", "Use CDTFA address lookup"],
          ],
        },
        examples: [
          {
            title: "Example calculation",
            lines: ["Taxable amount × confirmed address-specific rate"],
            result: "Confirm transaction taxability and the current rate before invoicing.",
          },
          {
            title: "Sourcing check",
            lines: ["Review purchaser address information and the transaction facts"],
            result: "Do not infer the applicable destination from a city name alone.",
          },
          {
            title: "District check",
            lines: ["Check current local and district taxes for the purchaser location"],
            result: "Use an official current source before preparing an invoice.",
          },
        ],
      },
      {
        id: "5m-direct-pay",
        heading: "How the $5M Direct-Pay Rule & MPU Apportionment Work",
        paragraphs: [
          "Under California Revenue and Taxation Code sections 6052 and 6201.55, when a retailer's aggregate qualifying digital-product sales to the same purchaser exceed $5,000,000 in 2027, the purchaser is responsible for use tax on the transaction that caused the threshold to be exceeded, when statutory conditions are met. Beginning in 2028, the current or preceding calendar year can apply. This rule does not shift only the dollars above $5 million on the crossing transaction.",
          "The purchaser must issue the retailer a Use Tax Direct Payment Exemption Certificate for the transaction. The $5 million rule does not apply to insurer purchasers in the same way; retailers cannot assume the statutory relief applies to an insurer. Confirm any separate direct-payment permit and registration requirements with current CDTFA instructions.",
          "Multiple-points-of-use treatment is a separate rule under Regulation 1600.2. A purchaser seeking to allocate a digital product's use inside and outside California must follow the current certificate, calculation-method, sourcing, and recordkeeping requirements; the $5 million threshold does not itself authorize an allocation.",
        ],
        callout: {
          label: "The #1 Seller Audit Trap",
          tone: "warning",
          text: "Keep the purchaser-issued Use Tax Direct Payment Exemption Certificate and records that support the treatment applied. A direct-payment permit application and an exemption certificate are different documents; follow current CDTFA requirements for the specific sale.",
        },
      },
      {
        id: "b2b-exemptions",
        heading: "How to Handle B2B Exemptions & Certificates Without Audit Risk",
        paragraphs: [
          "To send a tax-free or apportioned invoice to a California customer, retain the right valid document within the applicable deadline: a signed CDTFA-230 (California Resale Certificate) for resellers, a signed Use Tax Direct Payment Exemption Certificate for $5M+ direct-pay buyers, or an MPU certificate with supporting records under Emergency Reg. 1600.2.",
          "Split prewritten SaaS SKUs from qualifying custom computer software and statutory digital infrastructure (IaaS/PaaS) on both order forms and invoices so exempt work isn't dragged into the taxable base. You can collect, validate, and track exemption certificates in SaaS Tax Calc's Exemption Certificate Manager (14-day free trial, from $29/mo).",
        ],
        quickLinks: [
          {
            label: "Compare Anrok vs Stripe Tax filing costs for 2027",
            href: "/blog/anrok-vs-stripe-tax/",
          },
        ],
      },
      {
        id: "36-day-checklist",
        heading: "California Compliance Checklist Before January 2027",
        paragraphs: [
          "Before the California rules take effect on January 1, 2027, work through these steps with your finance and RevOps teams:",
        ],
        bullets: [
          "1. Review your California sales against the $500,000 AB 147 threshold and confirm 2026 vs. 2027 lookback treatment with your CPA.",
          "2. Audit in-state W-2 employees, offices, or representatives under California RTC § 6203.",
          "3. Review customer address records and follow the applicable California place-of-sale and place-of-use rules. Keep the address data and sourcing decision used for each transaction.",
          "4. Unbundle SKUs (prewritten SaaS vs. statutory custom software/digital infrastructure), check when contract access rights take effect under Emergency Reg. 1600, and verify MSA tax pass-through clauses.",
          "5. Collect CDTFA-230, Use Tax Direct Payment Exemption Certificates, or Emergency Reg. 1600.2 MPU certificates early before the January billing run.",
          "6. Verify city rates against CDTFA's published tables and test your numbers with our California SaaS Sales Tax Calculator and $5M Direct-Pay Checker (linked in the sources below).",
          "7. Check your 2027 exposure in 2 minutes: Take our Free Tax Readiness Assessment to calculate your audit risk score and download the 14-Page U.S. Exemption Certificate Playbook.",
        ],
      },
    ],
    faqs: [
      {
        q: "Is SaaS taxable in California in 2026, or does it start in 2027?",
        a:
          "Prewritten SaaS delivered electronically without tangible media remains exempt in California through December 31, 2026 under CDTFA Reg. 1502. Under California Senate Bill 122, qualifying digital products including prewritten SaaS become taxable starting January 1, 2027.",
      },
      {
        q: "Are B2B SaaS sales exempt from California SB 122?",
        a:
          "No—B2B SaaS is taxable by default unless a specific exclusion or exemption applies. Resale, direct payment, multiple points of use, and other statutory exclusions or exemptions may apply when their requirements are met. Keep the required supporting documentation.",
      },
      {
        q: "What if we sign a multi-year SaaS contract in December 2026?",
        a:
          "Under CDTFA's Emergency Regulation 1600 (an emergency rule approved December 10, 2026, operative January 1, 2027), taxability turns on when the right to access becomes effective. A pre-2027 right to access can remain nontaxable even when paid in later installments, whereas a right that begins in 2027, a monthly renewal, or a later renewal can be taxable. Signing in December alone is not enough if access starts in 2027.",
      },
      {
        q: "What if a $5M+ enterprise buyer hasn't gotten their Direct-Pay Permit yet?",
        a:
          "The purchaser generally must obtain a use tax direct payment permit and give the seller a valid certificate. Relief begins with the threshold-crossing transaction; check the approved regulations, documentation deadlines and any applicable waiver or transition guidance.",
      },
      {
        q: "Does one remote employee in California trigger nexus for SB 122?",
        a:
          "Under California Revenue and Taxation Code § 6203, having an in-state employee, office, or representative can create physical nexus depending on their activities in the state. Review your remote-employee footprint with a tax advisor rather than assuming every remote role is identical.",
      },
      {
        q: "My buyer is headquartered in California, but most of their users are out of state. Can we apportion the tax?",
        a:
          "Yes, under CDTFA's Emergency Regulation 1600.2 (an emergency regulation approved December 10, 2026, operative January 1, 2027). It allows buyers to use a reasonable, consistent method—such as user or computer counts, though not server location—to apportion qualifying digital-product use inside and outside California, provided a certificate and supporting records are kept.",
      },
    ],
    sources: [
      {
        label: "CDTFA — Computers, Programs, and Data Processing (Reg. 1502)",
        url: "https://www.cdtfa.ca.gov/taxes-and-fees/reg1502.htm",
      },
      {
        label: "CDTFA — Sales & Use Tax Regulation 1502 Law Guide",
        url: "https://cdtfa.ca.gov/lawguides/vol1/sutr/1502.html",
      },
      {
        label: "CDTFA — Emergency Reg. 1600 (Approved Emergency Text)",
        url: "https://cdtfa.ca.gov/taxes-and-fees/Reg1600-Final-Emerg-Text.pdf",
      },
      {
        label: "CDTFA — Emergency Reg. 1600.1 ($5M Direct-Pay Threshold)",
        url: "https://cdtfa.ca.gov/taxes-and-fees/Reg1600-1-Final-Emerg-Text.pdf",
      },
      {
        label: "CDTFA — Emergency Reg. 1600.2 (MPU Apportionment)",
        url: "https://cdtfa.ca.gov/taxes-and-fees/Reg1600-2-Final-Emerg-Text.pdf",
      },
      {
        label: "CDTFA — Official California City & County Sales Tax Rates",
        url: "https://cdtfa.ca.gov/taxes-and-fees/rates.aspx",
      },
      {
        label: "CDTFA — January 2027 Tax Rate Changes",
        url: "https://cdtfa.ca.gov/formspubs/l1048.pdf",
      },
      {
        label: "California Revenue and Taxation Code § 6203",
        url: "https://cdtfa.ca.gov/lawguides/vol1/sutl/6203.html",
      },
      {
        label: "2027 California SaaS Sales Tax Calculator",
        url: "/california-saas-sales-tax-calculator/",
      },
      {
        label: "Free 2027 Tax Readiness Assessment & 14-Page Playbook",
        url: "/readiness-check/",
      },
      {
        label: "SB 122 $5M Direct-Pay Permit Eligibility Checker",
        url: "/california-sb-122-5m-direct-pay/",
      },
      {
        label: "SaaS Tax Calc — Exemption Certificate Manager (14-Day Trial)",
        url: "/exemptions/",
      },
    ],
  },
  {
    slug: "florida-dr-13-annual-resale-certificate-2027",
    title:
      "Florida 2027 Annual Resale Certificate (Form DR-13): Verification, Expiration & Audit Guide",
    metaTitle: "Florida 2027 Resale Certificate (DR-13) | SaaSTaxCalc",
    description:
      "Florida 2026 DR-13 resale certificates expire Dec 31. Learn FL DOR's 3 documentation methods, recurring-account exceptions, and 3-year audit rules.",
    category: "Billing & Compliance",
    publishedAt: "2026-12-15",
    updatedAt: "2026-12-15",
    publicationStatus: "published",
    theme: "amber",
    breadcrumbLabel: "Florida 2027 Annual Resale Certificate (DR-13)",
    panelTitle: "Florida Form DR-13 (2027) Compliance Guide",
    faqHeading: "Frequently Asked Questions",
    readTime: "7 min read",
    heroStats: [
      { label: "2026 Certificate Expiry", value: "Dec 31, 2026" },
      { label: "Calendar Validity", value: "Jan 1 – Dec 31" },
      { label: "Official Methods", value: "3 DOR Options" },
    ],
    quickSummary: [
      "Every 2026 Florida Annual Resale Certificate (Form DR-13) expires on December 31, 2026. Florida DOR makes the following calendar year's certificate available to download each November at floridarevenue.com/taxes/printcertificate.",
      "For ordinary (non-recurring) sales of qualifying property or services intended for resale or re-rental, sellers need a valid current-year DR-13 or an official Florida DOR authorization number—otherwise the sale is presumed taxable under Rule 12A-1.039, F.A.C.",
      "DR-13 does not make general B2B services tax-exempt; it applies strictly to qualifying purchases or rentals for resale or re-rental.",
    ],
    sections: [
      {
        id: "quick-facts",
        heading: "Florida Form DR-13 Quick-Facts Table",
        paragraphs: [
          "Every 2026 Florida Annual Resale Certificate (Form DR-13) expires on December 31, 2026. According to the Florida Department of Revenue (floridarevenue.com), Florida issues Form DR-13 to businesses registered to collect Florida sales tax for each calendar year (January 1 through December 31), making the upcoming year's certificate available to download each November.",
          "For ordinary (non-recurring) tax-exempt sales of qualifying property or services intended for resale or re-rental, sellers generally need a valid current-year certificate or an official Florida DOR authorization number—otherwise the sale is presumed to be a taxable retail sale under Rule 12A-1.039, F.A.C.",
        ],
        table: {
          headers: ["Compliance Rule", "Official Florida Requirement", "Primary Authority"],
          rows: [
            [
              "Official Form",
              "Form DR-13 (Annual Resale Certificate for Sales Tax) — issued directly by FL DOR",
              "FL DOR Annual Resale Guidance",
            ],
            [
              "Calendar Validity",
              "January 1 – December 31 (2026 certificates expire Dec 31, 2026; subject to recurring-account exception below)",
              "FL DOR & § 212.07(1)(b), F.S.",
            ],
            [
              "Eligibility",
              "Businesses registered to collect Florida sales tax receive DR-13 (use-tax-only accounts do not receive one)",
              "FL DOR Sales & Use Tax Guide",
            ],
            [
              "Verification Methods",
              "For a single-sale Transaction Authorization Number, use the online Seller Certificate Verification system, call 877-357-3725, or use the FL Tax app. For an annual Vendor Authorization Number, upload a batch file through the online system.",
              "FL DOR Form DR-15N & Rule 12A-1.039",
            ],
            [
              "Retention — DOR Resale Guidance",
              "Keep certificate copies for 3 years",
              "FL DOR Annual Resale Guidance",
            ],
            [
              "Retention — DR-15N Supporting Records",
              "Keep supporting sales-tax records for at least 3 years from the return filing date or required filing date, whichever is later",
              "FL DOR Form DR-15N",
            ],
            [
              "Retention — Rule 12A-1.039 Resale Rule",
              "Retain resale documentation until tax can no longer be assessed under § 95.091(3), F.S. (subject to statutory exceptions & timing rules)",
              "Rule 12A-1.039 & § 95.091(3), F.S.",
            ],
            [
              "Fraudulent Claim Penalty",
              "The person owes the tax plus a mandatory penalty equal to 200% of the tax and is subject to punishment for a third-degree felony conviction.",
              "Florida Statute § 212.085",
            ],
          ],
        },
      },
      {
        id: "how-dr-13-differs",
        heading: "How Florida Form DR-13 Differs From Buyer-Completed Forms",
        paragraphs: [
          "Unlike states where buyers fill out a blank resale form (such as California's CDTFA-230 or Texas's Form 01-339), the Florida Department of Revenue generates and issues Form DR-13 directly to businesses registered to collect Florida sales tax. Next year's certificates become available to download each November at floridarevenue.com/taxes/printcertificate, and eligible buyers download their PDF to send a paper or electronic copy to suppliers.",
        ],
        callout: {
          label: "Signature nuance",
          tone: "tip",
          text: "Current Florida DOR Annual Resale Certificate FAQ guidance states purchaser signatures are no longer required on Form DR-13. Because older rule text historically referenced signatures, sellers should verify the latest effective text of Rule 12A-1.039 and retain the complete DOR-issued certificate copy.",
        },
      },
      {
        id: "continuing-account-exception",
        heading: "Do You Always Need a New DR-13 Every January 1? (The Continuing-Account Exception)",
        paragraphs: [
          "For ordinary (non-recurring) sales for resale beginning January 1, 2027, sellers generally need a valid 2027 DR-13 or a 2027 Florida DOR authorization number once 2026 certificates expire on December 31, 2026.",
          "Under Florida Statute § 212.07(1)(b) and Rule 12A-1.039, F.A.C., a selling dealer that maintains a continuing business relationship and makes recurring sales on account on a continual basis (sales at least once in every 12-month period on credit, established cash, or C.O.D. accounts) may rely on a DR-13 that was valid when originally received—provided the seller retains the certificate and continues to satisfy all statutory conditions for recurring sales on account.",
        ],
        callout: {
          label: "Active status check",
          tone: "warning",
          text: "Because a buyer's Florida sales tax registration may be revoked, inactivated, or canceled over time, sellers can verify active dealer status free of charge through Florida DOR's Seller Certificate Verification system whenever needed.",
        },
      },
      {
        id: "three-official-methods",
        heading: "What Are the 3 Official Ways to Document an Exempt Florida Resale?",
        paragraphs: [
          "Per Form DR-15N Instructions and Rule 12A-1.039, F.A.C., sellers document a tax-exempt sale for resale using one of three official methods:",
        ],
        examples: [
          {
            title: "Method 1: Copy of the Customer's Valid DR-13",
            lines: [
              "Obtain a paper or electronic copy of the buyer's valid Annual Resale Certificate.",
              "One valid copy covers qualifying resale purchases made during that calendar year.",
              "Continues to cover qualifying accounts that meet all statutory recurring-sales-on-account requirements.",
            ],
            result: "Scope: Calendar year (or qualifying recurring account)",
          },
          {
            title: "Method 2: Single-Sale Transaction Authorization Number",
            lines: [
              "Use the online Seller Certificate Verification system at floridarevenue.com/taxes/certificates, call 877-357-3725, or use the FL Tax mobile app.",
              "Enter the buyer's Annual Resale Certificate number to receive a Transaction Authorization Number.",
              "Save the verification response report to document the exempt sale.",
            ],
            result: "Scope: Valid strictly for that single sale",
          },
          {
            title: "Method 3: Annual Vendor Authorization Number (Batch)",
            lines: [
              "Designed for sellers with regular Florida resale customers.",
              "Upload a batch file of customer certificate numbers through the online Seller Certificate Verification system.",
              "Retrieve and save the Vendor Authorization Number file after submission.",
            ],
            result: "Scope: Documents qualifying resale sales for the calendar year",
          },
        ],
        quickLinks: [
          { label: "Take the Audit Readiness Check", href: "/readiness-check/" },
        ],
      },
      {
        id: "mtc-uniform-certificate",
        heading: "Can You Accept an MTC Uniform Resale Certificate in Florida?",
        paragraphs: [
          "Only when used with the required Florida DOR authorization number.",
          "Under Florida Rule 12A-1.039(8), F.A.C. and the MTC Uniform Sales & Use Tax Resale Certificate Florida instructions, Florida allows the MTC Uniform Certificate when used with the telephonic or electronic authorization method—using the MTC form does not replace that authorization. The selling dealer must obtain a resale authorization number through Florida DOR's telephonic (877-357-3725) or electronic (floridarevenue.com/taxes/certificates) method by entering the purchaser's Florida Annual Resale Certificate number.",
        ],
      },
      {
        id: "direct-exports-nonresident-dealers",
        heading: "Direct Exports vs. Sales to Nonresident Dealers (Rule 12A-1.0015)",
        paragraphs: [
          "Out-of-state buyers with no Florida sales tax registration cannot provide a Florida DR-13, and out-of-state status alone does not automatically exempt a sale. Under Rule 12A-1.0015, F.A.C. (effective January 1, 2026) and Florida DOR Export Documentation Advisement (TAA 23A-016M), Florida separates direct exports from sales to nonresident dealers—and each imposes strict documentary conditions on qualifying tangible personal property:",
        ],
        examples: [
          {
            title: "Direct Exports (Rule 12A-1.0015(1)–(2))",
            lines: [
              "Qualifying tangible personal property must be irrevocably committed to export at the time of sale.",
              "Qualifying delivery methods: seller delivery outside Florida under the sales contract, mailing by US Mail, or delivery to a carrier, licensed customs broker, or forwarding agent for final movement outside Florida.",
              "The export process must remain continuous and unbroken, with required supporting export records retained.",
              "Mere intent to export is insufficient, and specific assets (aircraft, boats, mobile homes, motor vehicles) fall under Rule 12A-1.007.",
            ],
            result: "Requirement: Continuous & unbroken export + supporting records",
          },
          {
            title: "Nonresident Dealers Taking Delivery in Florida (Rule 12A-1.0015(3))",
            lines: [
              "Applies when a nonresident dealer not registered in Florida takes delivery of qualifying tangible personal property inside Florida solely to transport it outside Florida for resale and for no other purpose.",
              "Seller must obtain a signed written statement complying with Rule 12A-1.0015(3).",
              "Statement must include the nonresident dealer's name, address, required statutory declaration, and documentary proof of authority to do business in its home state or country.",
            ],
            result: "Requirement: Signed Rule 12A-1.0015(3) statement + home-state proof",
          },
        ],
      },
      {
        id: "retention-and-penalties",
        heading: "Florida Record Retention Standards & Fraudulent Claim Penalties",
        paragraphs: [
          "Florida publishes three distinct record-retention references that compliance teams should track together rather than assuming a single flat cutoff:",
        ],
        examples: [
          {
            title: "FL DOR Resale Guidance",
            lines: [
              "Instructs sellers to keep paper or electronic copies of customer resale certificates on file.",
            ],
            result: "Standard: Keep copies for 3 years",
          },
          {
            title: "Form DR-15N Supporting Records",
            lines: [
              "Applies to general supporting sales-tax records backing up filed returns.",
            ],
            result: "Standard: At least 3 years from return filing or required filing date (whichever is later)",
          },
          {
            title: "Rule 12A-1.039 & § 95.091(3), F.S.",
            lines: [
              "Sets a general 3-year assessment window alongside specific statutory exceptions and timing rules (unfiled returns, substantial underreporting, fraud, or written extensions).",
            ],
            result: "Standard: Retain until tax can no longer be assessed under § 95.091(3), F.S.",
          },
        ],
        callout: {
          label: "Fraudulent exemption penalties (§ 212.085, F.S.)",
          tone: "warning",
          text: "Under Florida Statute § 212.085, any person who fraudulently issues a written certificate or statement claiming exemption to evade sales tax faces severe penalties: the person owes the tax plus a mandatory penalty equal to 200% of the tax and is subject to punishment for a third-degree felony conviction (ss. 775.082–775.084, F.S.). Items purchased tax-exempt for resale that are later consumed or used internally by the purchaser are also subject to Florida use tax and applicable discretionary sales surtax.",
        },
      },
      {
        id: "stripe-tax-workflow",
        heading: "Managing Florida DR-13 Documentation Alongside Stripe Tax",
        paragraphs: [
          "If you bill customers through Stripe Tax, it helps to know the exact product-feature boundary in Stripe's current tools. Per Stripe's Tax Exemptions documentation, Stripe lets eligible accounts add jurisdiction- and date-scoped exemptions in the Dashboard and upload or attach tax certificates through a private-preview Certificates API—however, attaching a certificate does not change Stripe Tax calculations.",
          "For teams that also want buyer-facing collection portals, validation workflows, or automated renewal reminders, Stripe Support points users to external management or a third-party certificate-management integration. SaaSTaxCalc helps US B2B teams centralize, track, and request customer exemption certificates across US states alongside your existing billing stack.",
        ],
        quickLinks: [
          { label: "Explore the Interactive Sandbox", href: "/try/" },
          { label: "Take the Audit Readiness Check", href: "/readiness-check/" },
          { label: "Compare SaaSTaxCalc vs. Avalara CertCapture", href: "/avalara-certcapture-alternative/" },
          { label: "Browse the Learning Center", href: "/learn/" },
        ],
      },
    ],
    faqs: [
      {
        q: "When do 2026 Florida DR-13 Annual Resale Certificates expire?",
        a: "2026 Florida Annual Resale Certificates (Form DR-13) expire on December 31, 2026. For ordinary (non-recurring) sales for resale beginning January 1, 2027, sellers generally need a valid 2027 DR-13 or a 2027 Florida DOR authorization number—subject to the continuing-business-relationship recurring-sales-on-account exception under Section 212.07(1)(b), F.S. and Rule 12A-1.039, provided the seller retains the certificate and satisfies all statutory conditions.",
      },
      {
        q: "Does a buyer need to sign Florida Form DR-13?",
        a: "Per the current Florida DOR Annual Resale Certificate FAQ, purchaser signatures are no longer required on Form DR-13. Because older rule text historically referenced signatures, verify the latest effective text of Rule 12A-1.039 and retain the complete DOR-issued certificate copy.",
      },
      {
        q: "How do I verify a Florida DR-13 certificate number?",
        a: "For a single-sale Transaction Authorization Number, use the online Seller Certificate Verification system, call 877-357-3725, or use the FL Tax app. For an annual Vendor Authorization Number, upload a batch file through the online system.",
      },
      {
        q: "How long must sellers retain Florida resale documentation?",
        a: "Florida DOR resale guidance states keep certificate copies for 3 years; Form DR-15N requires keeping supporting sales-tax records for at least 3 years from the return filing date or required filing date, whichever is later; and Rule 12A-1.039 requires retaining resale documentation until tax can no longer be assessed under Section 95.091(3), F.S., which includes specific statutory exceptions and timing rules.",
      },
      {
        q: "What is the penalty for fraudulently claiming a Florida sales tax exemption?",
        a: "Under Florida Statute 212.085, the person owes the tax plus a mandatory penalty equal to 200% of the tax and is subject to punishment for a third-degree felony conviction.",
      },
    ],
    disclaimer:
      "SaaSTaxCalc provides software tools and tax reference summaries for informational purposes—not formal CPA, accounting, or legal advice. Always verify current statutes, administrative rules, and certificate availability directly with the Florida Department of Revenue or a qualified tax advisor.",
    sources: [
      {
        label: "Florida DOR — Annual Resale Certificate for Sales Tax",
        url: "https://floridarevenue.com/taxes/taxesfees/pages/annual_resale_certificate_sut.aspx",
      },
      {
        label: "Florida DOR — Sales & Use Tax Guide",
        url: "https://floridarevenue.com/taxes/taxesfees/Pages/sales_tax.aspx",
      },
      {
        label: "Florida DOR — Form DR-15N Instructions",
        url: "https://www.floridarevenue.com/Forms_library/current/dr15n.pdf",
      },
      {
        label: "Florida Administrative Code — Rule 12A-1.039",
        url: "https://flrules.org/gateway/ruleno.asp?id=12A-1.039",
      },
      {
        label: "Florida Administrative Code — Rule 12A-1.0015 (eff. Jan 1, 2026)",
        url: "https://flrules.org/gateway/RuleNo.asp?id=12A-1.0015",
      },
      {
        label: "Florida DOR — TAA 23A-016M (Export Documentation)",
        url: "https://floridarevenue.com/TaxLaw/Documents/23A-016M.pdf",
      },
      {
        label: "2026 Florida Statute § 212.07(1)(b)",
        url: "https://www.flsenate.gov/Laws/Statutes/2026/212.07",
      },
      {
        label: "2026 Florida Statute § 95.091(3)",
        url: "https://www.flsenate.gov/Laws/Statutes/2026/95.091",
      },
      {
        label: "2026 Florida Statute § 212.085",
        url: "https://www.flsenate.gov/Laws/Statutes/2026/212.085",
      },
      {
        label: "MTC Uniform Sales & Use Tax Resale Certificate Instructions",
        url: "https://www.mtc.gov/wp-content/uploads/2023/04/Memo-re-update-to-Uniform-Sales-and-Use-Tax-Resale-Certificate-Multijurisdiction.pdf",
      },
      {
        label: "Stripe Docs — Tax Exemptions",
        url: "https://docs.stripe.com/tax/exemptions",
      },
      {
        label: "Stripe Support — Tax Exemption Certificate Management",
        url: "https://support.stripe.com/questions/tax-exemption-certificate-management",
      },
    ],
  },
  {
    slug: "anrok-vs-stripe-tax",
    title: "Anrok vs Stripe Tax (2027): Pricing, Filing Costs, and Certificate Workflows",
    metaTitle: "Anrok vs Stripe Tax (2027): Pricing, Filing & Certs",
    description:
      "Compare Anrok vs Stripe Tax pricing, overage fees, filing credits, and exemption certificates for 2027. Includes CA SB 122 and CO HB 26-1223 rules.",
    category: "Billing & Compliance",
    publishedAt: "2026-12-25",
    updatedAt: "2026-12-25",
    publicationStatus: "published",
    breadcrumbLabel: "Anrok vs Stripe Tax (2027)",
    panelTitle: "Anrok vs Stripe Tax (2027) Cost Breakdown",
    faqHeading: "Frequently Asked Questions",
    readTime: "10 min read",
    heroStats: [
      { label: "Anrok Starter", value: "$100 / market / mo" },
      { label: "Stripe Complete", value: "$90 to $1,500 / mo" },
      { label: "Stripe US Overages", value: "$55 filing / $150 reg" },
    ],
    quickSummary: [
      "Stripe Tax Basic fits Stripe-centered teams that need calculation and already handle filing. Its no-code rate is 0.5% of eligible transaction volume, including calculated sales tax, while API billing charges per call.",
      "Stripe Tax Complete includes filing and registration credits plus published US overage fees ($55 per extra US filing and $150 per extra US registration), so passing your credit limit does not automatically force a tier upgrade.",
      "Anrok Starter ($100 per registered market per month) covers calculation, filing, remittance, and exemption certificate management. Its help documentation lists automated validation and request tools as Custom-plan features. Estimate either vendor from transactions, calculation calls, registered markets, and new registrations rather than ARR alone.",
    ],
    sections: [
      {
        id: "who-should-pick-which",
        heading: "Which setup fits your billing stack and sales footprint?",
        paragraphs: [
          "Published headline prices rarely predict your annual bill. Stripe Tax Complete pairs monthly tiers with filing credits and published overage rates, while Anrok Starter bills per registered market and notes possible extra fees for high transaction volumes.",
          "Disclosure: SaaSTaxCalc.com publishes this guide. We sell standalone exemption certificate software ($29 to $149/mo) that works alongside Stripe Tax with no auto-sync. All vendor prices and state rules below reflect US list documentation checked December 25, 2026.",
        ],
        bullets: [
          "Best for Stripe-only teams with a separate filing plan: Stripe Tax Basic (0.5% no-code including calculated tax, or API pricing). You keep setup inside Stripe without adding a new billing tool.",
          "Best for lower-volume multi-state US teams on Stripe Billing: Stripe Tax Complete ($90 to $1,500/mo). Paying $55 per extra US filing and $150 per extra US registration can cost less than jumping tiers or paying per market.",
          "Best for multi-system billing (Stripe plus Chargebee, Recurly, or NetSuite) and one bundled bill: Anrok Starter ($100 per market per month). Confirm contract terms for high-volume fees and certificate automation before signing.",
          "Best for Stripe Tax users who want organized B2B exemption certificates: Stripe Tax plus SaaSTaxCalc.com ECM ($29 to $149/mo). You track forms such as CDTFA-230, CDTFA-230-DPO, 01-339, ST-120, DR 5002, and DR-13 in one portal (no auto-sync with Stripe Tax).",
        ],
        quickLinks: [
          {
            label: "Run the free 2027 CA SaaS Sales Tax Calculator",
            href: "/california-saas-sales-tax-calculator/",
          },
          {
            label: "See SaaSTaxCalc.com pricing ($29-$149/mo)",
            href: "/pricing/",
          },
        ],
      },
      {
        id: "side-by-side-comparison",
        heading: "Anrok vs Stripe Tax: What does each product include?",
        paragraphs: [
          "These features reflect published Stripe and Anrok documentation checked on December 25, 2026.",
        ],
        table: {
          headers: ["Feature", "Stripe Tax Basic", "Stripe Tax Complete", "Anrok Starter"],
          rows: [
            [
              "Pricing basis",
              "0.5% no-code volume in registered locations (including calculated tax), or API call pricing",
              "Annual contract billed monthly; tiers include tx, calc, registration, and filing allowances",
              "$100 per registered market per month",
            ],
            [
              "Calculation and collection",
              "Yes",
              "Yes",
              "Yes",
            ],
            [
              "Registration service",
              "Not included",
              "Annual allowance included; $150 per extra US registration (international varies)",
              "Included per market; government fees may pass through",
            ],
            [
              "Automated US filings",
              "No (manual export or separate provider)",
              "Yes via TaxJar (46 US locations; US bank account required; $55 per extra US filing)",
              "Yes, included per registered market",
            ],
            [
              "International filings",
              "No",
              "Yes via Taxually in supported countries (fees vary by location)",
              "Yes, counted as registered markets (such as EU OSS)",
            ],
            [
              "Billing systems supported",
              "Stripe natively; other processors via API",
              "Stripe natively; other processors via API",
              "Stripe, Chargebee, Recurly, QuickBooks, Xero, NetSuite, and more",
            ],
            [
              "Exemption certificates",
              "Jurisdiction-scoped flags plus California software PDFs and MPU allocations in Dashboard; no validation (Tax Certificates API in private preview)",
              "Same as Stripe Tax Basic",
              "Certificate management included; help center lists automated validation and request tools on Custom plans",
            ],
            [
              "Threshold monitoring",
              "Stripe data plus recorded or imported external transactions (excludes home US state)",
              "Same monitoring",
              "Free import-only plan (25k past, 1k new/mo); Starter includes global exposure monitoring",
            ],
          ],
        },
        callout: {
          label: "Watch monthly filing counts",
          tone: "warning",
          text: "On Stripe Tax Complete, one filing credit covers one return for one filing period. A single state filing monthly uses 12 annual credits. Compare $55 US filing overages against moving up a tier.",
        },
      },
      {
        id: "pricing-models",
        heading: "What are the published prices, tiers, and overage fees?",
        paragraphs: [
          "Anrok bills by registered market. Stripe Tax bills by transaction volume (including calculated tax), API calls, or annual subscription tiers with overage rates. Knowing which lever grows fastest for your business helps you budget accurately.",
        ],
        examples: [
          {
            title: "Anrok Starter ($100/market/mo)",
            lines: [
              "One market is one jurisdiction where you must register and file (for example, one US state, or EU OSS).",
              "Includes global exposure monitoring, calculation, filing, remittance, physical nexus tracking, and certificate management.",
              "Unusually high transaction volume may trigger additional fees defined in the contract.",
              "Free monitoring plan: one connected billing system, 25,000 historical transactions, and 1,000 new transactions/mo (no tax calculation or filing).",
            ],
            result: "$1,200/yr per registered market",
          },
          {
            title: "Stripe Tax Basic (pay-as-you-go)",
            lines: [
              "No-code Billing, Checkout, Invoicing, and Payment Links: 0.5% of eligible transaction volume in registered jurisdictions, including any calculated sales tax.",
              "API pricing: $0.50 per Transaction API call (includes up to 10 Calculation API calls) and $0.05 per additional Calculation API call.",
              "Automated filings and registrations are not included; handle them separately.",
            ],
            result: "Calculation only (0 filings included)",
          },
        ],
        table: {
          headers: [
            "Stripe Complete tier",
            "Tx / mo",
            "Calc calls / mo",
            "Reg / yr",
            "Filings / yr",
            "Tx overage",
            "Calc overage",
          ],
          rows: [
            ["$90/mo ($1,080/yr)", "200", "2,000", "2", "4", "$0.50", "$0.05"],
            ["$430/mo ($5,160/yr)", "1,000", "10,000", "4", "12", "$0.48", "$0.05"],
            ["$1,000/mo ($12,000/yr)", "2,500", "25,000", "6", "20", "$0.46", "$0.05"],
            ["$1,500/mo ($18,000/yr)", "5,000", "50,000", "10", "32", "$0.35", "$0.04"],
          ],
        },
        callout: {
          label: "Published Stripe US overages",
          tone: "tip",
          text: "Each Stripe Tax Complete tier is an annual contract billed monthly. Above your allowance, Stripe publishes US overages of $55 per additional US filing and $150 per additional US registration. International registration and filing fees vary by location. US filing runs through TaxJar in 46 US locations and requires a US bank account.",
        },
      },
      {
        id: "arr-cost-math",
        heading: "Example annual filing costs: include overages and volume limits",
        paragraphs: [
          "You cannot pick a Stripe Tax Complete tier from ARR and state count alone because every tier also caps monthly transactions and calculation calls. These examples compare US filing costs only.",
          "Assumptions (illustrative, not vendor quotes): every state is newly registered during the year; monthly volume stays at or below 200 transactions and 2,000 calculation calls (so the $90/mo tier applies); all returns are US returns; and no extra Stripe or Anrok high-volume fees apply. Existing registrations skip the $150 registration overage shown below.",
        ],
        table: {
          headers: [
            "Illustrative footprint (<=200 tx/mo)",
            "Annual returns",
            "Stripe Complete ($90 tier + overages)",
            "Anrok Starter list price",
          ],
          rows: [
            [
              "5 new states, all quarterly",
              "20 / yr",
              "$1,080 + (16 x $55) + (3 x $150) = $2,410 ($1,960 if already registered)",
              "5 x $100 x 12 = $6,000",
            ],
            [
              "8 new states, 6 quarterly + 2 monthly",
              "48 / yr",
              "$1,080 + (44 x $55) + (6 x $150) = $4,400 ($3,500 if already registered)",
              "8 x $100 x 12 = $9,600",
            ],
            [
              "12 new states, 8 quarterly + 4 monthly",
              "80 / yr",
              "$1,080 + (76 x $55) + (10 x $150) = $6,760 ($5,260 if already registered)",
              "12 x $100 x 12 = $14,400",
            ],
          ],
        },
        examples: [
          {
            title: "How higher transaction volume flips the Stripe tier",
            lines: [
              "Suppose the same 5 newly registered quarterly states (20 returns/yr) process 1,000 transactions per month instead of 200.",
              "On the $90/mo tier: $1,080 subscription + $4,800 tx overages (800 x $0.50 x 12) + $880 filing overages + $450 reg overages = $7,210/yr.",
              "On the $430/mo tier: $5,160 subscription + $0 tx overages + $440 filing overages (8 x $55) + $150 reg overage (1 x $150) = $5,750/yr.",
            ],
            result: "Compare total overages ($5,750 vs $6,000 Anrok Starter list)",
          },
        ],
        callout: {
          label: "Do not compare Stripe Basic pre-tax ARR alone",
          tone: "tip",
          text: "For Stripe Tax Basic no-code, multiply 0.5% by eligible transaction volume in registered locations including calculated sales tax, then add your CPA or filing-provider quote. Using pre-tax ARR alone gives only a lower-bound estimate.",
        },
      },
      {
        id: "invoice-count-math",
        heading: "Why invoice count changes your Stripe Tax Basic bill",
        paragraphs: [
          "Stripe's 0.5% no-code rate and $0.50 Transaction API rate diverge sharply by average contract value (ACV). Take a $2M ARR B2B SaaS company billing all revenue inside registered states:",
        ],
        examples: [
          {
            title: "Enterprise annual ($20,000 ACV, 100 invoices/yr)",
            lines: [
              "Stripe no-code (0.5% of $2M pre-tax): $10,000/yr lower bound (if average sales tax were 8%, 0.5% of $2.16M would be $10,800/yr). Zero filings included.",
              "Stripe custom API ($0.50 x 100 invoices): $50/yr base transaction fee (includes up to 10 calc API calls per invoice).",
            ],
            result: "Lower-bound gap of ~$9,950/yr if you have engineering time for the API",
          },
          {
            title: "Self-serve monthly ($29/mo, ~68,966 charges/yr)",
            lines: [
              "Stripe no-code (0.5% of $2M pre-tax): $10,000/yr lower bound (plus 0.5% on any calculated tax).",
              "Stripe custom API ($0.50 x 68,966 charges): ~$34,483/yr before extra calc calls or filing.",
            ],
            result: "No-code 0.5% beats the $0.50 API rate by ~$24,000+/yr",
          },
        ],
        quickLinks: [
          {
            label: "Take the free 2027 SaaS Tax Readiness Check",
            href: "/readiness-check/",
          },
        ],
      },
      {
        id: "monitoring-and-data",
        heading: "How do Stripe Tax and Anrok monitor nexus thresholds?",
        paragraphs: [
          "Stripe Tax monitors Stripe-processed sales (minus refunds and credits) and can include outside sales when you mark invoices paid outside Stripe, record linked payments, use the Tax API, or import transactions. Those external records are not added automatically unless recorded or imported.",
          "Per Stripe's documentation, threshold updates can take up to 7 days, assume all sales use your preset tax code and are taxable at destination, and do not monitor your home US state. Review alerts against your actual facts before registering.",
          "Anrok's free plan connects one billing system, imports up to 25,000 historical transactions, and syncs up to 1,000 new transactions per month for exposure tracking without calculation or filing. Starter adds global exposure monitoring. Before trusting any dashboard, list every system holding invoices, refunds, and customer addresses.",
        ],
      },
      {
        id: "jan-2027-state-laws",
        heading: "State-law changes effective January 1, 2027",
        paragraphs: [
          "Two state laws start January 1, 2027 that expand software taxability and documentation duties. They do not automatically require every SaaS seller to register; registration still depends on your nexus facts.",
          "California SB 122 (Stats. 2026, Ch. 23) generally applies sales and use tax to qualifying digital products and remote-access prewritten software starting January 1, 2027. It excludes categories such as digital books, digital audiovisual works, and digital infrastructure as defined by statute. Do not treat every product marketed as IaaS or PaaS as automatically excluded: California's revised proposed emergency regulations no longer name PaaS as an example of excluded digital infrastructure, so treatment depends on the statutory definition and product facts.",
          "California's separate $5 million rule (Regulation 1600.1) measures sales by one retailer to a single purchaser. Once crossed, the purchaser is liable for use tax on the threshold-crossing transaction and subsequent qualifying transactions under the rule. To self-assess, the purchaser must obtain a Use Tax Direct Payment Permit and timely give the seller the required certificate, subject to regulatory conditions and any waiver. This buyer-specific rule is not a general seller nexus threshold.",
          "Colorado HB 26-1223 generally taxes computer software delivered by any means, including remote access, starting January 1, 2027. Exemptions cover custom software developed for a particular user and software governed by a negotiated license agreement. Colorado requires that agreement to be individually bargained and signed in writing by authorized representatives before or contemporaneously with access; standard, substantially nonnegotiable click-through terms do not qualify simply because a customer accepts them. Home-rule cities run separate local rules.",
        ],
        callout: {
          label: "Watch for outdated summaries",
          tone: "warning",
          text: "Some third-party vendor pages still describe California as non-taxable for SaaS. Check CDTFA's approved SB 122 regulations and Colorado DOR notices before updating your 2027 tax settings.",
        },
        quickLinks: [
          {
            label: "California SB 122 (2027) guide",
            href: "/blog/california-sb-122-saas-sales-tax-2027/",
          },
          {
            label: "CA $5M Direct-Pay checker",
            href: "/california-sb-122-5m-direct-pay/",
          },
          {
            label: "Colorado SaaS tax calculator",
            href: "/colorado-saas-sales-tax-calculator/",
          },
          {
            label: "CO negotiated license checker",
            href: "/colorado-negotiated-license-exemption/",
          },
        ],
      },
      {
        id: "exemption-certificates",
        heading: "Exemption certificates: storage, validation, and form scope",
        paragraphs: [
          "Separate three jobs when comparing tools: storing PDFs, checking document completeness, and deciding whether a buyer legally qualifies.",
          "Stripe Tax supports customer exemptions scoped by jurisdiction. For California covered software, Stripe also lets you record exemptions, upload supporting PDF certificates, and enter multiple-points-of-use (MPU) allocations in the Dashboard. Stripe does not validate certificates, and its general Tax Certificates API remains in private preview (attaching a PDF there does not change tax calculation). Marketplace partner apps such as EXEMPTAX are also available.",
          "Anrok Starter includes exemption-certificate management. Anrok's help center lists automated features such as validation checks, AI autofill, approval records, expiration reminders, and automated certificate-request tools as Custom-plan features. Format checks spot missing fields or bad dates; they do not decide legal eligibility.",
          "If you stay on Stripe Tax, SaaSTaxCalc.com ECM is a standalone option: Starter is $29/mo (up to 100 active certificates, 2 seats), Growth is $79/mo (up to 500, 5 seats), and CPA/Firm is $149/mo (unlimited certificates and seats), each with a 14-day free trial. SaaSTaxCalc.com has no auto-sync with Stripe Tax, so you still update each customer's exempt status in Stripe after approving their signed PDF.",
          "Do not treat a resale certificate as a blanket B2B exemption. Confirm the buyer, transaction, jurisdiction, and intended use before applying any form:",
        ],
        table: {
          headers: ["State & Form", "General Role", "Can a regular B2B end-user SaaS buyer use it?"],
          rows: [
            [
              "California CDTFA-230",
              "Resale certificate",
              "No, only for qualifying purchases for resale",
            ],
            [
              "California CDTFA-230-DPO",
              "Digital-product out-of-state use exemption (Emergency Reg. 1600.3)",
              "Only when used solely outside California or in qualifying interstate/foreign commerce",
            ],
            [
              "Texas 01-339",
              "Dual form: resale (front) and entity exemption (back)",
              "Resale: No. Qualifying entity exemption (such as 501(c)(3) or govt): Yes",
            ],
            [
              "New York ST-120",
              "Resale certificate (not nonprofit or exempt-use form)",
              "No, only for resale",
            ],
            [
              "Colorado DR 5002",
              "Wholesale or entity sales-tax exemption declaration",
              "Resale: No. Qualifying entities (such as 501(c)(3) or govt): Yes",
            ],
            [
              "Florida DR-13",
              "Annual resale certificate (expires Dec 31 each year)",
              "Not a blanket end-user exemption; confirm Florida treatment of the transaction first",
            ],
          ],
        },
        quickLinks: [
          {
            label: "Florida 2027 DR-13 renewal guide",
            href: "/blog/florida-dr-13-annual-resale-certificate-2027/",
          },
          {
            label: "Best SaaS sales tax software (2027)",
            href: "/best-saas-sales-tax-software/",
          },
        ],
      },
      {
        id: "final-decision-checklist",
        heading: "Decision checklist: which setup fits your team?",
        paragraphs: [
          "Run these checks with your own transaction and registration numbers before signing a contract:",
        ],
        bullets: [
          "Count monthly taxable transactions and calculation calls, not just annual revenue.",
          "List every jurisdiction, filing frequency, and whether each registration is existing or new.",
          "For Stripe Tax Complete, compare the subscription tier plus transaction, calculation, registration ($150 US), and filing ($55 US) overages.",
          "For Stripe Tax Basic, calculate 0.5% on eligible volume including calculated sales tax, then add a real CPA or filing quote.",
          "For Anrok, confirm contract terms on high-volume fees, government pass-through fees, included markets, and whether certificate automation requires a Custom plan.",
          "Map every billing and payment source so you know which external transactions must be recorded or imported.",
          "Verify certificate eligibility state by state. If you stay on Stripe Tax and need a low-cost certificate archive (no auto-sync), consider SaaSTaxCalc.com ECM ($29 to $149/mo), a $299 one-time Audit-Risk Scan, or our $399/mo Managed Certificate Service.",
        ],
        quickLinks: [
          {
            label: "Compare against Avalara CertCapture",
            href: "/avalara-certcapture-alternative/",
          },
          {
            label: "Start a 14-day free trial ($0 today)",
            href: "/pricing/",
          },
          {
            label: "Request a $299 scan or $399/mo managed service",
            href: "/managed-intake/",
          },
        ],
      },
    ],
    faqs: [
      {
        q: "Does Stripe Tax Complete automatically file US sales-tax returns?",
        a: "Yes, through TaxJar in the 46 US locations with a state-level sales tax. Automated US filing requires a Stripe Tax Complete subscription and a US bank account for remittance. Included filings depend on your tier (4, 12, 20, or 32 per year), with additional US filings published at $55 each.",
      },
      {
        q: "Does Stripe Tax validate B2B exemption certificates?",
        a: "No. Stripe supports jurisdiction-scoped exemptions, and California software exemptions can include supporting PDFs and multiple-points-of-use allocations in the Dashboard, but Stripe does not validate certificates. Its general Tax Certificates API is in private preview and attaching a PDF there does not change tax calculation.",
      },
      {
        q: "Does Anrok Starter include automated certificate validation?",
        a: "Anrok Starter includes exemption-certificate management. Anrok's help center lists automated tools such as validation checks, AI autofill, expiration reminders, and certificate-request flows as Custom-plan features. Confirm plan entitlements with Anrok before signing.",
      },
      {
        q: "Can Anrok and Stripe Tax run at the same time?",
        a: "Anrok offers a Stripe integration, but avoid enabling overlapping tax calculations on the same transaction. Follow the vendors' current integration instructions for your Stripe Billing setup. By contrast, a standalone certificate manager like SaaSTaxCalc.com runs alongside Stripe Tax with no auto-sync.",
      },
      {
        q: "Can I estimate Anrok vs Stripe Tax cost from ARR alone?",
        a: "No. Stripe Tax Basic charges 0.5% on eligible volume including calculated tax (or per API call), and Stripe Tax Complete depends on monthly transactions, calculation calls, registrations, and filings. Anrok Starter charges per market and may add fees for high transaction volumes.",
      },
    ],
    disclaimer:
      "This guide is an operational comparison based on US list prices published on December 25, 2026, not tax or legal advice. Taxability, nexus, registration, and filing duties depend on your products, customers, contracts, and sales footprint; confirm obligations with a licensed CPA or state agency. Direct automated fetches of anrok.com and help-center.anrok.com were blocked by bot protection, so Anrok details reflect official search-indexed Anrok pricing and help-center documentation; confirm contract-specific terms directly with Anrok.",
    sources: [
      {
        label: "Stripe Tax Pricing (Basic & Complete)",
        url: "https://stripe.com/tax/pricing",
      },
      {
        label: "Stripe Support: Understanding Stripe Tax Pricing & Overages",
        url: "https://support.stripe.com/questions/understanding-stripe-tax-pricing",
      },
      {
        label: "Stripe Docs: File with Stripe in the US (TaxJar)",
        url: "https://docs.stripe.com/tax/file-with-stripe",
      },
      {
        label: "Stripe Docs: Monitor Your Obligations",
        url: "https://docs.stripe.com/tax/monitoring",
      },
      {
        label: "Stripe Docs: Tax Exemptions",
        url: "https://docs.stripe.com/tax/exemptions",
      },
      {
        label: "Stripe Docs: California Software Tax Setup",
        url: "https://docs.stripe.com/tax/supported-countries/united-states/california-software-tax",
      },
      {
        label: "Anrok Pricing (Free, Starter, Custom)",
        url: "https://www.anrok.com/pricing",
      },
      {
        label: "Anrok Help Center: Free Plan Overview",
        url: "https://help-center.anrok.com/hc/en-us/articles/58765842813715-Anrok-free-plan-overview",
      },
      {
        label: "Anrok Help Center: Manage Your Exemption Certificates",
        url: "https://help-center.anrok.com/hc/en-us/articles/26290191638547-Manage-your-exemption-certificates",
      },
      {
        label: "Anrok Help Center: Integrate Anrok and Stripe",
        url: "https://help-center.anrok.com/hc/en-us/articles/17604840278675-Integrate-Anrok-Stripe",
      },
      {
        label: "CDTFA: Retailers and Purchasers of Digital Products (SB 122)",
        url: "https://cdtfa.ca.gov/industry/retailers-and-purchasers-of-digital-products/",
      },
      {
        label: "CDTFA: Regulation 1600.1 ($5M Direct-Pay Rule PDF)",
        url: "https://cdtfa.ca.gov/taxes-and-fees/reg1600-1-final-emerg-text.pdf",
      },
      {
        label: "CDTFA: Use Tax Direct Payment Permit Guide",
        url: "https://cdtfa.ca.gov/industry/use-tax-direct-payment-permit/",
      },
      {
        label: "Colorado DOR: Computer Software (HB 26-1223)",
        url: "https://tax.colorado.gov/sales-use-tax-topics-computer-software",
      },
      {
        label: "Colorado DOR: Form DR 5002",
        url: "https://tax.colorado.gov/DR5002",
      },
      {
        label: "Texas Comptroller: Form 01-339 PDF",
        url: "https://comptroller.texas.gov/forms/01-339.pdf",
      },
      {
        label: "New York DTF: Form ST-120 PDF",
        url: "https://www.tax.ny.gov/pdf/current_forms/st/st120_fill_in.pdf",
      },
      {
        label: "Florida DOR: Annual Resale Certificate (DR-13)",
        url: "https://www.floridarevenue.com/taxes/taxesfees/Pages/annual_resale_certificate_sut.aspx",
      },
      {
        label: "SaaSTaxCalc.com Pricing",
        url: "https://saastaxcalc.com/pricing/",
      },
    ],
  },
];

export function getBlogPostBySlug(slug: string): BlogPost | undefined {
  return getPublishedBlogPosts().find((p) => p.slug === slug);
}

export function getPublishedBlogPosts(now = Date.now()): BlogPost[] {
  return BLOG_POSTS.filter((post) => {
    if (post.publicationStatus === "draft") return false;
    if (post.publicationStatus === "scheduled") {
      const publishAt = post.publishAt ? Date.parse(post.publishAt) : Number.NaN;
      return Number.isFinite(publishAt) && publishAt <= now;
    }
    return true;
  });
}
