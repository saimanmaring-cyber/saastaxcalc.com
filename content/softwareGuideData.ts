import type { FaqItem } from "@/components/marketing/FaqAccordion";

export const SOFTWARE_TOC_ITEMS = [
  { id: "quick-answer", label: "Quick Answer: Top 2027 Picks" },
  { id: "why-2027", label: "1. Why CA & CO Change on Jan 1, 2027" },
  { id: "real-cost-math", label: "2. Real 2027 Cost Math (10-State Table)" },
  { id: "platform-reviews", label: "3. Honest Reviews of 7 Top Platforms" },
  { id: "stripe-vs-mor", label: "4. Stripe Tax vs. Merchant of Record" },
  { id: "by-stage", label: "5. Best Choice by Company Stage & Stack" },
  { id: "sandbox-tests", label: "6. 6 Technical Tests & 8 Demo Questions" },
  { id: "erp-accounting", label: "7. ERP Sync & Essential Tax Glossary" },
  { id: "six-week-plan", label: "8. 6-Week Launch Plan & 4 Mistakes" },
  { id: "sw-faq", label: "9. Frequently Asked Questions (10 Q&As)" },
];

export interface PricingRow {
  name: string;
  url: string;
  model: string;
  year1: string;
  filesCaCo: string;
  watchOut: string;
}

export const PRICING_COMPARISON_ROWS: PricingRow[] = [
  {
    name: "Kintsugi",
    url: "https://trykintsugi.com/",
    model: "Free nexus tier; $75/filing or registration; Premium custom",
    year1: "~$3,150 / yr (40 × $75 + 2 × $75)",
    filesCaCo: "Yes",
    watchOut: "Global VAT/GST (100+ countries) requires custom Premium plan.",
  },
  {
    name: "Numeral",
    url: "https://www.numeral.com/",
    model: "Free nexus tier; $75/filing, $150/registration",
    year1: "~$3,300 / yr (40 × $75 + 2 × $150)",
    filesCaCo: "Yes",
    watchOut: "Late-filing guarantee covers late filings only.",
  },
  {
    name: "TaxCloud",
    url: "https://taxcloud.com/",
    model: "Tiered transaction plans + ~$39/return (24 SST states subsidized)",
    year1: "~$2,000–$2,800 / yr (depends on SST state mix)",
    filesCaCo: "Yes",
    watchOut: "Older UI; CA & CO are non-SST states so both are paid returns.",
  },
  {
    name: "Quaderno",
    url: "https://quaderno.io/",
    model: "$24–$124/mo (capped by monthly txns); Enterprise custom",
    year1: "~$588–$1,488 / yr (software only)",
    filesCaCo: "Reports only",
    watchOut: "You file returns yourself or pay a CPA; weaker B2B exemption tools.",
  },
  {
    name: "Avalara Select",
    url: "https://www.avalara.com/",
    model: "$799/state/yr ($79/mo, 3-state min, <$50M rev) + $403/registration",
    year1: "~$8,796 / yr (10 × $799 + 2 × $403)",
    filesCaCo: "Yes",
    watchOut: "Guided setup and faster support cost extra; $50M+ is custom quote.",
  },
  {
    name: "Anrok",
    url: "https://www.anrok.com/",
    model: "Starter $100/market/mo (all-in); custom at scale",
    year1: "~$12,000 / yr (10 × $100 × 12)",
    filesCaCo: "Yes",
    watchOut: "Monthly bill climbs with every low-volume state or country added.",
  },
  {
    name: "Stripe Tax",
    url: "https://stripe.com/tax",
    model: "Basic: 0.5%/txn (no-code) or $0.50/txn (API); Complete: from $90/mo",
    year1: "Basic: $10,000 / yr on $2M no-code volume (+ filing)",
    filesCaCo: "Basic: No | Complete: Via partners",
    watchOut: "0.5% crushes high-ticket B2B invoices; misses off-Stripe wires.",
  },
];

export interface MorRow {
  name: string;
  url: string;
  fee: string;
  notes: string;
}

export const MOR_ROWS: MorRow[] = [
  {
    name: "Paddle",
    url: "https://www.paddle.com/",
    fee: "Check current pricing and contract terms",
    notes:
      "Review which transactions and obligations are covered by the current agreement, including sales outside the MoR checkout flow.",
  },
  {
    name: "Stripe Managed Payments",
    url: "https://stripe.com/",
    fee: "Coverage and eligibility depend on current product terms",
    notes:
      "Check current availability, eligible transaction types, and fees in Stripe's product terms.",
  },
  {
    name: "Polar.sh / Lemon Squeezy",
    url: "https://polar.sh/",
    fee: "Check current pricing and contract terms",
    notes:
      "Compare product coverage, supported payment methods, and the obligations that remain with the seller.",
  },
  {
    name: "Dodo Payments",
    url: "https://dodopayments.com/",
    fee: "Competitive MoR pricing + developer webhooks",
    notes:
      "Review current coverage, contract terms, and support arrangements before selecting a provider.",
  },
];

export const STAGE_STACK_ROWS = [
  {
    profile: "Indie / Micro-SaaS (<$500k ARR)",
    stack: "Self-serve credit cards only",
    recommendation: "Paddle, Polar, or Stripe Managed Payments (or Quaderno on Stripe)",
    action: "Check if Colorado revenue is approaching $100k; if using an MoR, let the MoR handle permits.",
  },
  {
    profile: "Seed–Series A ($500k–$3M ARR)",
    stack: "Stripe Billing + QuickBooks Online",
    recommendation: "Kintsugi or Numeral",
    action: "Connect free nexus monitor to import full 2026 CA & CO history across both Stripe and QBO.",
  },
  {
    profile: "Growth B2B ($3M–$15M ARR)",
    stack: "Stripe / Chargebee + manual B2B ACH/wire invoices",
    recommendation: "Anrok, Kintsugi, or Numeral",
    action: "Tag Colorado individually negotiated signed licenses separately from click-through ToS plans.",
  },
  {
    profile: "Enterprise ($15M–$50M+ ARR)",
    stack: "NetSuite / Zuora / Salesforce CPQ",
    recommendation: "Avalara (Select or Enterprise) or Anrok",
    action: "Collect California $5M Direct-Pay Permits and MPU seat allocations from top enterprise accounts.",
  },
  {
    profile: "Non-US Founder w/ US LLC",
    stack: "Stripe / Paddle / global cards",
    recommendation: "MoR (<$1M ARR) or Kintsugi / Numeral (>$1M ARR)",
    action: "Confirm EIN and US buyer state totals—living outside the US does not exempt a US LLC.",
  },
];

export const GLOSSARY_ROWS = [
  {
    term: "Economic Nexus",
    def: "A state-specific sales test that may require an out-of-state seller to register or collect. Thresholds, periods, included sales, and other nexus factors vary by jurisdiction.",
  },
  {
    term: "Physical Nexus",
    def: "An in-state presence or activity that may create a tax obligation independently of an economic sales threshold. The effect of employees, offices, agents, inventory, and other activity depends on the jurisdiction and facts.",
  },
  {
    term: "Home-Rule City (CO)",
    def: "A Colorado municipality that may administer local sales tax rules separately from the State of Colorado. Check current home-rule and collection status for the specific address.",
  },
  {
    term: "SUTS",
    def: "Colorado's Sales and Use Tax System—a single state-run portal allowing businesses to file state tax and participating home-rule city returns together.",
  },
  {
    term: "MPU Certificate",
    def: "Multiple Points of Use documentation showing what percentage of a buyer's SaaS users sit inside versus outside a taxing state so you only tax in-state seats.",
  },
  {
    term: "Direct Pay Permit (CA)",
    def: "A CDTFA certificate held by large enterprise buyers (>$5M single-buyer CA digital receipts under SB 122) that shifts tax calculation and remittance from vendor to buyer.",
  },
  {
    term: "Merchant of Record (MoR)",
    def: "A platform (like Paddle, Polar, or Stripe Managed Payments) that legally resells your software, collects tax under its own tax IDs, and files every return for a ~5% fee.",
  },
  {
    term: "SST (Streamlined Sales Tax)",
    def: "A 24-state voluntary tax simplification program that subsidizes filing fees through certified providers like Avalara and TaxCloud. Neither California nor Colorado is an SST member state.",
  },
];

export const SOFTWARE_FAQS: FaqItem[] = [
  {
    q: "1. Should I use a Merchant of Record (Paddle / Lemon Squeezy / Polar) instead of sales tax software?",
    a: "A Merchant of Record may take on parts of the checkout, tax collection, and remittance process under its contract. That does not automatically resolve every seller obligation, transaction type, or sales channel. Compare the provider's current contract, coverage, exclusions, settlement fees, and treatment of direct or enterprise sales. Prices and service terms change, so request a current quote before comparing total cost.",
  },
  {
    q: "2. Do I need sales tax software before crossing California's $500K or Colorado's $100K nexus threshold?",
    a: "A sales threshold is only one way to establish nexus. Physical presence, marketplace activity, related-person sales, product treatment, and other facts may also matter. California and Colorado use statutory periods that should not be replaced with a trailing-12-month test. Review current agency guidance or ask a tax professional before deciding that registration or filing is unnecessary.",
  },
  {
    q: "3. Does Stripe Tax file Colorado home-rule and SUTS returns?",
    a: "Stripe offers more than one tax product, and filing services, pricing, and jurisdiction coverage depend on the plan and current product terms. Colorado also has state-administered and self-collecting local jurisdictions. Check Stripe's current feature list and the Colorado Department of Revenue's current SUTS and local filing guidance for the addresses where you have obligations.",
  },
  {
    q: "4. Which platforms support California's $5M direct-pay rule and Colorado's negotiated license exemption?",
    a: "Tax calculation, contract review, permit tracking, and certificate management are separate capabilities. Confirm each vendor's current feature set and jurisdiction coverage before relying on it for a California direct-payment or Colorado negotiated-license workflow. No tax engine can decide contract eligibility from a rate calculation alone; review the agreement and supporting documents with your tax team.",
  },
  {
    q: "5. How much does SaaS sales tax software cost in 2027?",
    a: "Pricing depends on transaction volume, registrations, filings, products, support, implementation, and contract terms. Published prices and quote structures change. Compare current vendor quotes using the same jurisdictions, filing frequency, transaction volume, implementation needs, and contract period; include registration and add-on fees in the total.",
  },
  {
    q: "6. Can tax software automatically tell if my Colorado SaaS contract is an exempt negotiated license?",
    a: "No. Tax engines read customer tags and SKU codes, not legal redlines inside PDFs. Your legal or finance team must verify that a Colorado contract was individually negotiated and signed in writing by both parties, then mark that customer ID exempt in your tax platform so self-serve click-through subscribers still get taxed.",
  },
  {
    q: "7. Are cloud hosting (IaaS/PaaS) and custom software taxed in California in 2027?",
    a: "Generally no. Under California SB 122, qualifying digital infrastructure (Infrastructure as a Service and Platform as a Service) is excluded, and custom software built to a single customer's special order remains exempt. Keep those fees listed on separate invoice lines with distinct tax codes from prewritten SaaS subscriptions.",
  },
  {
    q: "8. Should I hire a CPA instead of buying sales tax software?",
    a: "Many local accountants will not handle multi-state SaaS sales tax or global VAT manually—and even firms that offer sales tax filing run automated platforms like Kintsugi, Avalara, or Numeral behind the scenes. Use software for daily rate lookups and routine monthly or quarterly returns, and hire a State and Local Tax (SALT) specialist for contract reviews, historical nexus exposure, or audits.",
  },
  {
    q: "9. Do non-US founders running a Delaware or Wyoming LLC have to collect California and Colorado sales tax?",
    a: "Yes. Sales tax is a state consumption tax based on where your buyers sit, not an IRS federal income tax rule. If your US LLC crosses $100,000 in Colorado sales or $500,000 in California sales, you must register and collect tax in those states regardless of what country you live in.",
  },
  {
    q: "10. Why do you recommend skipping TaxJar for new SaaS setups in 2027?",
    a: "TaxJar's plans and integrations change. Check its current plan limits and supported integrations, and compare AutoFile fees separately from the subscription. The current pricing page lists plans starting at $39/month, with AutoFile fees depending on the plan and filing credits purchased.",
  },
  {
    q: "11. What is the best exemption certificate management software for a B2B SaaS company in 2027?",
    a: "It depends on volume and budget. For teams under roughly 500 active certificates, SaaSTaxCalc ECM is the cheapest published option at $29–$149/month with a 14-day free trial: buyers sign CDTFA-230, DR 5002, ST-120 or SSTGB F0003 through a zero-login link, signatures are timestamped, and renewal reminders run at 60/30/7 days. Avalara CertCapture is the enterprise answer when you also need ERP connectors across SAP or Oracle and a single vendor for registration and filing; it is quote-only, so ask for the per-certificate basis, the implementation line and the renewal cap in writing. Manual email plus a shared drive remains technically free and quietly fails its first audit.",
  },
  {
    q: "12. Does this guide cover sales tax calculation engines as well as exemption certificates?",
    a: "Yes, both — but they solve different problems. The tables in this guide compare calculation and filing engines (Anrok, Numeral, Kintsugi, Avalara, Stripe Tax, Quaderno, TaxCloud) on rate accuracy, filing coverage and Year-1 cost. Exemption certificate software is a separate layer: it collects, validates, stores and renews the signed documents that justify treating a B2B customer as exempt. A vendor can be strong in one layer and absent in the other, which is why Stripe Tax users still need a certificate system beside it.",
  },
];
