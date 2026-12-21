export type LearningDashboardView =
  | "dashboard"
  | "customers"
  | "certificates"
  | "forms"
  | "compliance"
  | "reports"
  | "alerts"
  | "audit"
  | "settings";

export type LearningTopic =
  | "Getting Started"
  | "Certificates & Exemptions"
  | "Compliance & Audits"
  | "State Rules & Free Tools"
  | "Automation & Reminders"
  | "Team, Portals & Support"
  | "Billing, Plans & Payments";

export const LEARNING_TOPICS: LearningTopic[] = [
  "Getting Started",
  "Certificates & Exemptions",
  "Compliance & Audits",
  "State Rules & Free Tools",
  "Automation & Reminders",
  "Team, Portals & Support",
  "Billing, Plans & Payments",
];

export interface LearningGuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  callout?: {
    title: string;
    body: string;
  };
}

export interface LearningGuide {
  slug: string;
  title: string;
  shortTitle: string;
  category: string;
  topic: LearningTopic;
  readTime: string;
  readMinutes: number;
  updatedAt: string;
  summary: string;
  dashboardView: LearningDashboardView;
  dashboardActionLabel: string;
  keySteps: string[];
  sections: LearningGuideSection[];
  relatedSlugs: string[];
  relatedFaqIds: string[];
}

export interface OperationalFaq {
  id: string;
  category:
    | "Setup & Imports"
    | "Review & Forms"
    | "Reminders & Portals"
    | "Exports, Team & Billing";
  topic: LearningTopic;
  question: string;
  answer: string;
  relatedGuideSlug?: string;
}

export interface GlossaryTerm {
  id: string;
  term: string;
  shortTag: string;
  topic: LearningTopic;
  definition: string;
  example?: string;
  relatedGuideSlug?: string;
}

export interface LearningPath {
  id: string;
  title: string;
  description: string;
  guideSlugs: string[];
  durationLabel: string;
  accent: "gold" | "ink" | "sage" | "amber";
}

export const LEARNING_PATHS: LearningPath[] = [
  {
    id: "get-started-10-min",
    title: "Start your workspace",
    description:
      "Add your company details, mark your nexus states, and send your first buyer upload link.",
    guideSlugs: ["getting-started", "collecting-certificates", "reviewing-and-approving"],
    durationLabel: "10 min",
    accent: "gold",
  },
  {
    id: "manage-end-to-end",
    title: "Run certificates from collection to audit",
    description:
      "Collect forms, review them in good faith, schedule renewals, and pack an Audit ZIP.",
    guideSlugs: [
      "collecting-certificates",
      "reviewing-and-approving",
      "renewals-and-reminders",
      "audit-prep-and-exports",
    ],
    durationLabel: "18 min",
    accent: "ink",
  },
  {
    id: "billing-and-payments",
    title: "Understand plans, billing, and refunds",
    description:
      "See how the 14-day free trial, Dodo Payments checkout, renewals, cancellations, and refunds work.",
    guideSlugs: ["billing-plans-and-payments", "team-branding-and-support"],
    durationLabel: "8 min",
    accent: "amber",
  },
  {
    id: "free-2027-tools",
    title: "Use the free 2027 tax calculators",
    description:
      "Check California SB 122 and Colorado HB 26-1223 rates, direct-pay rules, and the interactive sandbox.",
    guideSlugs: [
      "free-2027-tax-calculators",
      "forms-library-and-nexus",
      "interactive-sandbox-and-workflows",
    ],
    durationLabel: "11 min",
    accent: "sage",
  },
];

export const LEARNING_GUIDES: LearningGuide[] = [
  {
    slug: "getting-started",
    title: "Setting up your exemption workspace",
    shortTitle: "Setting up your exemption workspace",
    category: "Workspace setup",
    topic: "Getting Started",
    readTime: "4 min",
    readMinutes: 4,
    updatedAt: "2026-12-16",
    summary:
      "Confirm your company details, pick the states where you have sales tax nexus, and send your first buyer upload link.",
    dashboardView: "dashboard",
    dashboardActionLabel: "Open Dashboard",
    keySteps: [
      "Open Settings and check your legal company name and reply-to email so buyers know who is asking.",
      "Open Compliance and pick your active Nexus States so the dashboard only flags real tax exposure.",
      "Add your first tax-exempt customer manually or import a customer list from a CSV file.",
      "Click Email to send a passwordless upload link, or click Portal to copy the link yourself.",
    ],
    sections: [
      {
        heading: "1. Check your company name and reply-to email",
        paragraphs: [
          "Before you send a single request, open Settings and check your legal company name and reply-to email address. Buyers see that company name at the top of the upload page and in every reminder email.",
          "When a buyer hits reply with a question about an invoice or asks who should sign the form, their message goes straight to your reply-to inbox.",
        ],
      },
      {
        heading: "2. Pick your active nexus states first",
        paragraphs: [
          "You only need exemption certificates in states where you are registered to collect sales tax or have crossed economic nexus thresholds. Open Compliance and click Edit My Nexus States to select them.",
          "Once you save your states, the dashboard separates out-of-nexus customers and leaves them out of automatic reminder campaigns. That way you do not chase paperwork in states where you do not owe tax.",
        ],
        callout: {
          title: "Not sure which states to pick?",
          body: "Start with the states where you already hold a sales tax permit or sell taxable software, such as California, Colorado, Texas, New York, or Washington. You can add or remove states anytime.",
        },
      },
      {
        heading: "3. Add your first tax-exempt customers",
        paragraphs: [
          "Click Add Customer from the Dashboard or Customers page to create a single record. Pick the customer's state and exemption reason (Resale, California $5M Direct-Pay, Colorado Negotiated License, Nonprofit, or Government), or let the buyer pick the reason when they open their upload link.",
          "If your customer list already lives in Stripe, QuickBooks, Shopify, or a spreadsheet, use Bulk Import to upload a CSV file and bring everyone in at once.",
        ],
      },
      {
        heading: "4. Send your first request and watch it arrive",
        paragraphs: [
          "Every customer gets a private upload link. Click Email on any row to send the request right away, or click Portal to copy and preview the exact page your buyer will see.",
          "As soon as the buyer submits a signed form, their status changes to Pending Review. You will see it in your notification bell and in the Certificates Vault.",
        ],
      },
    ],
    relatedSlugs: [
      "collecting-certificates",
      "reviewing-and-approving",
      "interactive-sandbox-and-workflows",
    ],
    relatedFaqIds: ["nexus-states-setup", "csv-customer-import", "trial-no-card"],
  },
  {
    slug: "collecting-certificates",
    title: "Collecting certificates without email chains",
    shortTitle: "Collecting certificates from buyers",
    category: "Collection & imports",
    topic: "Certificates & Exemptions",
    readTime: "5 min",
    readMinutes: 5,
    updatedAt: "2026-12-16",
    summary:
      "Send passwordless buyer links, copy accounts payable contacts, import customer CSVs, and scan folders of existing PDFs.",
    dashboardView: "customers",
    dashboardActionLabel: "Open Customers",
    keySteps: [
      "Send a buyer upload link by email or paste the copied portal URL into your own billing thread.",
      "Buyers can upload a signed PDF they already have or fill out and e-sign the official state form in their browser.",
      "Use Bulk Import (CSV) to add dozens of customers at once, with options to skip or update duplicates.",
      "Use Bulk PDFs to upload certificates from Google Drive or email folders and match them to customer records.",
    ],
    sections: [
      {
        heading: "How the passwordless buyer portal works",
        paragraphs: [
          "Each customer gets a private upload link that requires no account and no password. When your buyer opens it on a laptop or phone, they see your company name, the state form needed, and two choices: upload a PDF they already keep on file, or fill out and e-sign the official state form right on screen.",
          "If a buyer uploads a Form W-9, a blank template, or an unreadable scan by mistake, the portal catches it right away and asks for a signed state sales tax exemption certificate instead.",
        ],
      },
      {
        heading: "Copying accounts payable and tax contacts",
        paragraphs: [
          "Renewals often stall because your main sales contact is not the person in Accounts Payable who holds the tax certificate. Open any customer's side panel to add extra contacts or CC email addresses.",
          "When you click Email on a customer with extra contacts, you can send one combined email with everyone copied or separate emails to each person.",
        ],
      },
      {
        heading: "Importing existing spreadsheets and PDF folders",
        paragraphs: [
          "Moving over from a spreadsheet takes a few minutes. Open Customers and click Bulk Import to upload a CSV with company names, emails, states, and optional expiration dates or Tax IDs.",
          "If you already have a folder of signed certificate PDFs, click Bulk PDFs. The scanner reads each file, pulls out the buyer name, form number, Tax ID, and signature status, and lets you match each PDF to an existing customer or create a new record in Pending Review.",
        ],
        bullets: [
          "Download the sample CSV template inside Bulk Import so your column headers match.",
          "Pick Skip Duplicates or Update Existing Records when uploading a fresh customer export.",
          "Check the scanned PDF fields in one batch before saving them to your Certificates Vault.",
        ],
      },
    ],
    relatedSlugs: ["getting-started", "reviewing-and-approving", "forms-library-and-nexus"],
    relatedFaqIds: ["csv-customer-import", "bulk-pdf-upload", "multi-state-customers"],
  },
  {
    slug: "reviewing-and-approving",
    title: "Reviewing and approving certificates in good faith",
    shortTitle: "Reviewing and approving certificates",
    category: "Verification",
    topic: "Certificates & Exemptions",
    readTime: "5 min",
    readMinutes: 5,
    updatedAt: "2026-12-16",
    summary:
      "Walk through the 6-point good faith checklist, verify state permit numbers, and request fixes without starting over.",
    dashboardView: "certificates",
    dashboardActionLabel: "Open Certificates Vault",
    keySteps: [
      "Open the Certificates Vault and click any submission marked Pending Review.",
      "Compare the uploaded PDF side by side with the extracted buyer name, state, form number, and Tax ID.",
      "Work through the 6-point Good Faith checklist, including checking the permit number on the state's lookup site.",
      "Click Approve Certificate to mark the account Valid, or Request Correction to email a specific fix note with a fresh link.",
    ],
    sections: [
      {
        heading: "Why a quick human review protects you",
        paragraphs: [
          "Most states protect a seller from unpaid sales tax assessments if the seller accepted a properly filled-out exemption certificate in good faith. Automatic scanning saves typing, but a quick human check confirms the form is actually signed and complete before you stop charging tax.",
          "Every approval and correction request records the reviewer's name and timestamp in your Audit Trail.",
        ],
      },
      {
        heading: "The 6-point review checklist",
        paragraphs: [
          "Inside the Certificates Vault and the customer Review tab, you will see six checks next to the document preview:",
        ],
        bullets: [
          "The form matches the buyer's state, or is an accepted multi-state form like the MTC Uniform Certificate or SST Form F0003.",
          "The buyer's legal name and business address match the customer you invoice.",
          "The seller permit or Tax ID fits the state's format and checks out on the state's online lookup portal.",
          "An exemption reason is clearly selected (resale, direct-pay, nonprofit, government, or a state software exemption).",
          "An authorized buyer signature and date appear on the form.",
          "Effective and expiration dates follow the state's renewal rules.",
        ],
      },
      {
        heading: "Asking for a fix without starting over",
        paragraphs: [
          "If the signature is missing, the Tax ID is cut off, or the buyer uploaded a blank PDF, click Request Correction and write a short note explaining what needs to be fixed.",
          "SaaSTaxCalc generates a fresh upload link for security, switches the status to Fix Needed, and emails the buyer your exact note so they can send the corrected form in under a minute.",
        ],
        callout: {
          title: "Multi-state certificates",
          body: "When a buyer sends a multi-state certificate like an MTC Uniform form, you can log all covered states on their profile or split out state-by-state certificates inside the Certificates Vault.",
        },
      },
    ],
    relatedSlugs: ["collecting-certificates", "renewals-and-reminders", "audit-prep-and-exports"],
    relatedFaqIds: ["good-faith-checklist", "request-correction-flow", "blank-form-rejection"],
  },
  {
    slug: "forms-library-and-nexus",
    title: "Using the 50-state forms library and nexus tracker",
    shortTitle: "50-state forms library & nexus tracker",
    category: "Forms & compliance",
    topic: "Compliance & Audits",
    readTime: "4 min",
    readMinutes: 4,
    updatedAt: "2026-12-16",
    summary:
      "Find official exemption forms for all 50 states, check multi-state acceptance, and keep your nexus list current.",
    dashboardView: "forms",
    dashboardActionLabel: "Open Forms Library",
    keySteps: [
      "Open Forms Library from the left sidebar to search by state name, state code, or form number.",
      "Check whether the state uses its own form, accepts the MTC Uniform form, or accepts SST Form F0003.",
      "Download blank official PDFs or send buyers straight to the e-sign portal with the right form pre-selected.",
      "Open Compliance whenever you register in a new state so your nexus list and exposure counts stay accurate.",
    ],
    sections: [
      {
        heading: "Finding the right form for any state",
        paragraphs: [
          "Every state has its own resale and exemption paperwork. In the Forms Library, type a state name (like California or Florida) or a form number (like CDTFA-230, DR-13, or ST-120) to pull up the official form details.",
          "You can see which states accept multi-state forms such as the MTC Uniform Sales & Use Tax Certificate or Streamlined Sales Tax Form F0003, and which states require their own form.",
        ],
      },
      {
        heading: "Keeping your nexus list accurate",
        paragraphs: [
          "The Compliance page tracks the states where your business has a sales tax filing obligation. Keeping this list current does two things: it shows your real uncollected-tax exposure on the Dashboard, and it stops automatic reminders from emailing buyers in states where you do not have nexus.",
          "Whenever your sales cross a state's economic nexus threshold or you register for a new permit, add that state in Compliance. Any existing exempt customers in that state will immediately show up in your Needs Attention list if they are missing a certificate.",
        ],
      },
    ],
    relatedSlugs: ["getting-started", "free-2027-tax-calculators", "audit-prep-and-exports"],
    relatedFaqIds: ["nexus-states-setup", "multi-state-customers"],
  },
  {
    slug: "renewals-and-reminders",
    title: "Renewal schedules and automatic reminders",
    shortTitle: "Renewal schedules & auto reminders",
    category: "Automation",
    topic: "Automation & Reminders",
    readTime: "4 min",
    readMinutes: 4,
    updatedAt: "2026-12-16",
    summary:
      "Tell periodic renewal states apart from valid-until-revoked states, pick exact send times, and snooze accounts when needed.",
    dashboardView: "alerts",
    dashboardActionLabel: "Open Alerts & Reminders",
    keySteps: [
      "Open Alerts & Reminders to see every in-nexus customer whose certificate is missing, expiring soon, expired, or needs a fix.",
      "Click Automatic Reminders to turn scheduled follow-ups on or off and pick your warning intervals (90, 60, 30, 14, or 7 days).",
      "Choose the exact hour, minute, AM/PM, and time zone that match your buyers' business hours.",
      "Click Snooze on an individual customer row whenever a buyer is already working on paperwork.",
    ],
    sections: [
      {
        heading: "Periodic renewals vs. valid-until-revoked certificates",
        paragraphs: [
          "Some states put a hard expiration date on exemption certificates. Florida annual resale certificates (Form DR-13) expire every December 31, and several other states use 3- to 5-year renewal cycles.",
          "Other blanket certificates do not carry a fixed expiration date and stay on file until revoked or until the buyer's business details change. The tracker organizes your dates and reminders, but it does not decide whether a document is legally valid—always check the issuing state's current rule when you are unsure.",
        ],
      },
      {
        heading: "Setting your reminder schedule",
        paragraphs: [
          "Open Alerts & Reminders and click Automatic Reminders. You can switch automatic emails on or off, pick any mix of 90-, 60-, 30-, 14-, and 7-day reminders before expiration, and set the exact send time and time zone.",
          "Automatic reminders only go to customers inside your active Nexus States who still need action. Out-of-nexus customers are skipped.",
        ],
      },
      {
        heading: "Stopping duplicate emails with cooldowns and snooze",
        paragraphs: [
          "Batch reminders include a built-in 7-day cooldown so a customer you just emailed will not get another reminder the next morning.",
          "If a buyer's tax team tells you they will send the renewed form next month, click Snooze on their row in Alerts & Reminders. That pauses emails for just that customer while everyone else stays on schedule.",
        ],
      },
    ],
    relatedSlugs: ["reviewing-and-approving", "audit-prep-and-exports"],
    relatedFaqIds: ["reminder-schedule-snooze", "anti-spam-cooldown", "portal-email-branding"],
  },
  {
    slug: "audit-prep-and-exports",
    title: "Audit exports, spreadsheets, and read-only share rooms",
    shortTitle: "Audit exports & auditor share rooms",
    category: "Audits & reporting",
    topic: "Compliance & Audits",
    readTime: "4 min",
    readMinutes: 4,
    updatedAt: "2026-12-16",
    summary:
      "Download state-filtered Audit ZIP packets, export spreadsheets for your CPA, and share read-only audit links.",
    dashboardView: "reports",
    dashboardActionLabel: "Open Reports & Analytics",
    keySteps: [
      "Open Reports & Analytics, or click Export from the Dashboard Quick Actions panel.",
      "Pick a state and optional date range to download an Audit ZIP with signed PDFs, customer records, and activity logs.",
      "Export a formatted Excel workbook (.xlsx) or CSV when your accountant wants a quick summary table.",
      "Create a read-only Auditor Share Room link so an external CPA or state auditor can view certificates without logging in.",
    ],
    sections: [
      {
        heading: "What is inside an Audit ZIP packet",
        paragraphs: [
          "When a state auditor asks for proof of exempt sales, you do not have to dig through email folders. Generate an Audit ZIP filtered to the exact state and audit period requested.",
          "Each ZIP contains the signed certificate PDFs, a clean summary index of customer names, Tax IDs, form types, and dates, and the matching review timestamps from your Audit Trail.",
        ],
      },
      {
        heading: "Using read-only Auditor Share Rooms",
        paragraphs: [
          "If an auditor or outside CPA wants to inspect certificates directly without downloading a large ZIP file, create an Auditor Share Room link from Reports & Analytics.",
          "Share Room links are strictly read-only. Visitors can view and download the certificates you included, but they cannot edit customers, change settings, or see other workspaces.",
        ],
      },
      {
        heading: "Checking the Audit Trail",
        paragraphs: [
          "Every upload, approval, correction request, reminder email, and export is logged automatically in the Audit Trail page with the date, time, and team member who took the action. You can filter the log by customer or action type whenever you need to verify when a certificate was received.",
        ],
      },
    ],
    relatedSlugs: ["reviewing-and-approving", "renewals-and-reminders", "billing-plans-and-payments"],
    relatedFaqIds: ["audit-zip-contents", "export-before-cancel"],
  },
  {
    slug: "billing-plans-and-payments",
    title: "Plans, free trial, billing, and refunds explained",
    shortTitle: "Plans, trial, billing & refunds",
    category: "Billing & payments",
    topic: "Billing, Plans & Payments",
    readTime: "6 min",
    readMinutes: 6,
    updatedAt: "2026-12-16",
    summary:
      "Clear answers on the 14-day free trial, $29/$79/$149 plans, Dodo Payments checkout, invoices, upgrades, failed payments, cancellations, and the 7-day refund window.",
    dashboardView: "settings",
    dashboardActionLabel: "Open Plan & Billing",
    keySteps: [
      "Start a 14-day free trial with just your work email—no credit card is asked for and you are never charged automatically when the trial ends.",
      "When you are ready to subscribe, open Settings → Plan, Trial & Billing and pick Starter ($29/mo), Growth ($79/mo), or CPA / Firm ($149/mo).",
      "Complete checkout through Dodo Payments (our merchant of record), which processes the payment and sends your official receipt.",
      "Manage invoices, switch plans, update cards, or cancel anytime inside Settings → Plan, Trial & Billing → Manage Billing & Invoices.",
    ],
    sections: [
      {
        heading: "1. How the 14-day free trial works",
        paragraphs: [
          "Every new Exemption Certificate Manager workspace starts with a 14-day free trial. You do not enter a credit card to sign up, and $0 is charged today.",
          "If Day 14 ends and you have not completed a paid checkout, you are never billed automatically. Paid billing only starts when the workspace owner actively chooses a plan and finishes checkout.",
        ],
      },
      {
        heading: "2. Plans and exact prices (monthly vs. annual)",
        paragraphs: [
          "All plans are self-serve with no sales calls and no long-term contracts. Switching to annual billing saves roughly 20%:",
        ],
        bullets: [
          "Starter — $29/month or $279/year: Up to 100 active exemption certificates, 50-state forms library & PDF e-sign, automatic renewal reminders, AI assistant, state reports, Audit ZIP exports, 2 team seats, and 1 entity.",
          "Growth — $79/month or $749/year: Up to 500 active exemption certificates, everything in Starter plus custom buyer portal colors and email branding, Bulk CSV & PDF import, and 5 team seats (Owner, Reviewer, Staff roles).",
          "CPA / Firm — $149/month or $1,429/year: Unlimited active exemption certificates, unlimited team seats, multi-entity workspaces, white-label buyer portal, and a custom sending email domain.",
        ],
      },
      {
        heading: "3. Checkout, Dodo Payments, and receipts",
        paragraphs: [
          "Dodo Payments is the merchant of record for SaaSTaxCalc subscriptions. When you subscribe, Dodo hosts the secure checkout page, processes your card, handles any required transaction tax, and emails your official invoice and receipt.",
          "You can also download past receipts and view live billing history anytime from Settings → Plan, Trial & Billing → Manage Billing & Invoices.",
        ],
        callout: {
          title: "Seeing a pending charge on your bank statement?",
          body: "If a checkout did not finish or failed, your bank may show a temporary pending authorization hold. Check your billing status in Settings before trying the card again so you do not create a duplicate checkout.",
        },
      },
      {
        heading: "4. Upgrading, downgrading, and renewals",
        paragraphs: [
          "Workspace owners can upgrade, downgrade, or switch between monthly and annual billing directly in Settings → Plan, Trial & Billing. Always check the confirmation screen for the updated price and next renewal date before confirming.",
          "Monthly plans renew every month and annual plans renew every year until the owner cancels. If a renewal payment fails, your workspace enters a 5-day grace period so you can update your payment method without losing access right away. If it stays unpaid after 5 days, outbound buyer requests and paid actions may pause until payment clears.",
        ],
      },
      {
        heading: "5. Canceling your plan and requesting a refund",
        paragraphs: [
          "Only the workspace owner can cancel a subscription. Go to Dashboard → Settings → Plan, Trial & Billing → Manage Billing & Invoices and choose either end-of-period cancellation (keep access until your paid-through date) or immediate cancellation. If you cannot log in, email support@saastaxcalc.com from the owner's email address.",
          "You can request a full refund within 7 calendar days of your first paid charge or an accidental renewal charge. Verified duplicate charges or technical billing errors are eligible for a full refund even after 7 days. Keep in mind that asking for a refund does not automatically cancel future renewals, and canceling a subscription does not delete your workspace data—export your Audit ZIP and certificates first, and email support if you also want the workspace permanently deleted.",
        ],
      },
    ],
    relatedSlugs: ["team-branding-and-support", "audit-prep-and-exports"],
    relatedFaqIds: [
      "trial-no-card",
      "dodo-payments-receipts",
      "switch-plans-annual",
      "cancel-vs-delete",
      "refund-window-grace-period",
    ],
  },
  {
    slug: "team-branding-and-support",
    title: "Team roles, custom branding, and live support",
    shortTitle: "Team roles, branding & live support",
    category: "Team & workspace",
    topic: "Team, Portals & Support",
    readTime: "4 min",
    readMinutes: 4,
    updatedAt: "2026-12-16",
    summary:
      "Invite teammates with the right permissions, brand your buyer portal and emails, manage multiple entities, and reach support.",
    dashboardView: "settings",
    dashboardActionLabel: "Open Workspace Settings",
    keySteps: [
      "Invite colleagues in Settings → Team & Roles and assign Owner, Reviewer, or Staff permissions.",
      "On Growth and CPA / Firm plans, upload your logo and pick your brand color so the buyer portal matches your company.",
      "On CPA / Firm plans, create separate entity workspaces and configure a custom sending email domain.",
      "Use the in-app Help button or live support chat anytime you have a question about a certificate or your account.",
    ],
    sections: [
      {
        heading: "Team seats and permissions",
        paragraphs: [
          "Starter includes 2 seats, Growth includes 5 seats, and CPA / Firm includes unlimited seats. When you invite a teammate, they receive a clean invite link to join your workspace.",
          "Use roles to keep billing safe: only Owners can change plans, manage billing, or cancel a subscription. Reviewers can inspect and approve certificates, while Staff can add customers and send upload links.",
        ],
      },
      {
        heading: "Custom buyer portal branding and multi-entity workspaces",
        paragraphs: [
          "On the Growth plan, you can customize the buyer portal's colors and email branding so customers recognize your business immediately when they receive a certificate request.",
          "CPA firms and multi-entity groups on the CPA / Firm plan can run separate workspaces for each client or legal entity, turn on a white-label buyer portal, and send certificate requests from their own custom email domain.",
        ],
      },
      {
        heading: "Getting help inside the app",
        paragraphs: [
          "Click the Learn button in the top-right corner of the dashboard to open this Learning Center without leaving your page. You can also ask the draggable in-app assistant quick questions, open live support chat, or email support@saastaxcalc.com (we usually reply within 1 to 2 business days).",
        ],
      },
    ],
    relatedSlugs: ["billing-plans-and-payments", "getting-started"],
    relatedFaqIds: ["portal-email-branding", "team-roles-billing"],
  },
  {
    slug: "free-2027-tax-calculators",
    title: "Using the free 2027 California and Colorado tax tools",
    shortTitle: "Free 2027 CA & CO tax calculators",
    category: "Free website tools",
    topic: "State Rules & Free Tools",
    readTime: "5 min",
    readMinutes: 5,
    updatedAt: "2026-12-16",
    summary:
      "How to use every free calculator, city rate lookup, exemption checker, and readiness assessment on saastaxcalc.com without signing up.",
    dashboardView: "compliance",
    dashboardActionLabel: "Open Compliance View",
    keySteps: [
      "Open the California (SB 122) or Colorado (HB 26-1223) calculator to estimate 2027 SaaS sales tax by city and annual contract value.",
      "Check city-specific pages for local district taxes in flagship California and Colorado cities.",
      "Run the California $5M Direct-Pay Checker or Colorado Negotiated License Exemption Test on enterprise B2B deals.",
      "Take the 2-minute 2027 Readiness Check to get a tailored action list before January 1, 2027.",
    ],
    sections: [
      {
        heading: "California SB 122 & Colorado HB 26-1223 calculators",
        paragraphs: [
          "Both calculators are completely free and require no login. Pick your customer's city, enter the subscription or contract amount, and see the combined state, county, and local district rate alongside the estimated tax.",
          "If you sell into major tech hubs, you can also open individual city pages under California and Colorado City Rates to check exact local breakdowns.",
        ],
      },
      {
        heading: "Enterprise B2B exemption checkers",
        paragraphs: [
          "Two specialized tools help you check whether a large B2B contract qualifies for a statutory exemption before you invoice:",
        ],
        bullets: [
          "California SB 122 $5M Direct-Pay Checker (/california-sb-122-5m-direct-pay/): Helps you check whether an enterprise buyer may qualify for a California Direct-Pay permit and what paperwork to keep on file.",
          "Colorado Negotiated License Exemption Test (/colorado-negotiated-license-exemption/): Walks through the questions that determine whether a negotiated or customized software license is treated differently from standard off-the-shelf SaaS.",
        ],
      },
      {
        heading: "2027 Tax Readiness Check and 50-state blog guides",
        paragraphs: [
          "If you are not sure where to start, run the free Readiness Check (/readiness-check/). Answer a handful of plain questions about your revenue, customer states, and current exemption paperwork to get a clear readiness score and next steps.",
          "You can also browse the Blog (/blog/) for our 50-state SaaS sales tax guides, Florida DR-13 renewal instructions, and software comparisons.",
        ],
      },
    ],
    relatedSlugs: ["forms-library-and-nexus", "interactive-sandbox-and-workflows"],
    relatedFaqIds: ["free-tools-no-account", "nexus-states-setup"],
  },
  {
    slug: "interactive-sandbox-and-workflows",
    title: "Testing the sandbox and working alongside Stripe Tax",
    shortTitle: "Interactive sandbox & Stripe Tax workflow",
    category: "Getting started",
    topic: "Getting Started",
    readTime: "4 min",
    readMinutes: 4,
    updatedAt: "2026-12-16",
    summary:
      "Try the full Exemption Certificate Manager with sample data at /try/, and see how SaaSTaxCalc fits alongside Stripe Tax or QuickBooks.",
    dashboardView: "dashboard",
    dashboardActionLabel: "Open Dashboard",
    keySteps: [
      "Visit /try/ to test the live dashboard, review a sample certificate, and preview the buyer portal with zero signup.",
      "Keep your tax calculation tool (like Stripe Tax, QuickBooks, or Shopify) handling checkout rates while SaaSTaxCalc manages exemption paperwork.",
      "When you approve a certificate in SaaSTaxCalc, mark that customer tax-exempt in your billing tool and keep the signed PDF archived here.",
      "Download the free US Exemption Certificate Field Guide anytime you want an offline reference for your finance team.",
    ],
    sections: [
      {
        heading: "Trying the interactive sandbox first",
        paragraphs: [
          "Not ready to create an account yet? Open the Interactive Sandbox at /try/. It loads a pre-filled demo workspace with sample exempt customers, pending certificates, renewal alerts, and export previews.",
          "You can click through the review checklist, preview what a buyer sees on the upload portal, and test filters without entering an email address.",
        ],
      },
      {
        heading: "Using SaaSTaxCalc alongside Stripe Tax, QuickBooks, or Shopify",
        paragraphs: [
          "SaaSTaxCalc works alongside your existing billing and tax calculation tools—there is no automatic sync that touches your live Stripe settings without your approval.",
          "Most teams follow a simple two-step loop: collect, verify, and store the signed exemption certificate in SaaSTaxCalc, then toggle the customer's tax-exempt status in Stripe Tax, QuickBooks, or your invoicing system. When renewal time comes around, SaaSTaxCalc alerts you before the certificate expires so you never get caught with an expired exemption.",
        ],
      },
    ],
    relatedSlugs: ["getting-started", "free-2027-tax-calculators", "billing-plans-and-payments"],
    relatedFaqIds: ["sandbox-vs-trial", "stripe-tax-workflow"],
  },
];

export const OPERATIONAL_FAQS: OperationalFaq[] = [
  {
    id: "trial-no-card",
    category: "Exports, Team & Billing",
    topic: "Billing, Plans & Payments",
    question: "Do I need a credit card to start the 14-day free trial?",
    answer:
      "No. You only need your work email to start a 14-day free trial. Nothing is charged today, and if you do not complete a paid checkout by Day 14, you are never billed automatically.",
    relatedGuideSlug: "billing-plans-and-payments",
  },
  {
    id: "dodo-payments-receipts",
    category: "Exports, Team & Billing",
    topic: "Billing, Plans & Payments",
    question: "Who processes my payment, and where do I get invoices and receipts?",
    answer:
      "Dodo Payments is our merchant of record and handles checkout, payment processing, and receipts. Dodo emails your receipt after every payment, and you can also view live billing history and download invoices inside Settings → Plan, Trial & Billing → Manage Billing & Invoices.",
    relatedGuideSlug: "billing-plans-and-payments",
  },
  {
    id: "switch-plans-annual",
    category: "Exports, Team & Billing",
    topic: "Billing, Plans & Payments",
    question: "Can I upgrade, downgrade, or switch to annual billing later?",
    answer:
      "Yes. Workspace owners can switch between Starter ($29/mo or $279/yr), Growth ($79/mo or $749/yr), and CPA / Firm ($149/mo or $1,429/yr) anytime in Settings → Plan, Trial & Billing. Annual billing saves roughly 20% compared to paying monthly.",
    relatedGuideSlug: "billing-plans-and-payments",
  },
  {
    id: "cancel-vs-delete",
    category: "Exports, Team & Billing",
    topic: "Billing, Plans & Payments",
    question: "How do I cancel, and does canceling delete my certificates?",
    answer:
      "Workspace owners can cancel in two clicks under Settings → Plan, Trial & Billing → Manage Billing & Invoices, or by emailing support@saastaxcalc.com from the owner's email. Canceling stops future renewals, but it does not automatically delete your workspace. Export your Audit ZIP and certificates first, then email support if you want the workspace permanently deleted.",
    relatedGuideSlug: "billing-plans-and-payments",
  },
  {
    id: "refund-window-grace-period",
    category: "Exports, Team & Billing",
    topic: "Billing, Plans & Payments",
    question: "How do refunds and failed renewal payments work?",
    answer:
      "You can request a full refund within 7 calendar days of your initial paid charge or an accidental renewal by emailing support@saastaxcalc.com. Verified duplicate charges are refunded even after 7 days. If a renewal payment fails, your workspace gets a 5-day grace period to update the card before paid actions pause.",
    relatedGuideSlug: "billing-plans-and-payments",
  },
  {
    id: "team-roles-billing",
    category: "Exports, Team & Billing",
    topic: "Team, Portals & Support",
    question: "Can team members change or cancel our subscription?",
    answer:
      "No. Only a user with the Owner role can manage billing, switch plans, or cancel a workspace subscription. Reviewers and Staff can work with customers and certificates without having billing access.",
    relatedGuideSlug: "team-branding-and-support",
  },
  {
    id: "nexus-states-setup",
    category: "Setup & Imports",
    topic: "Getting Started",
    question: "Why should I select my Nexus States before adding customers?",
    answer:
      "Selecting your Nexus States under Compliance tells SaaSTaxCalc where you actually have a sales tax obligation. Out-of-nexus customers are separated from your audit exposure counts and excluded from automatic renewal reminders so you do not chase forms you do not need.",
    relatedGuideSlug: "getting-started",
  },
  {
    id: "csv-customer-import",
    category: "Setup & Imports",
    topic: "Certificates & Exemptions",
    question: "How do I import an existing customer list from a spreadsheet?",
    answer:
      "Go to Customers and click Bulk Import. Download the sample CSV template, fill in your customer names, emails, states, and optional Tax IDs or expiration dates, then upload the file. You can choose to skip duplicates or update existing records.",
    relatedGuideSlug: "collecting-certificates",
  },
  {
    id: "bulk-pdf-upload",
    category: "Setup & Imports",
    topic: "Certificates & Exemptions",
    question: "Can I upload a whole folder of signed PDF certificates at once?",
    answer:
      "Yes. On Growth and CPA / Firm plans, click Bulk PDFs in the Customers page. The scanner reads each PDF, extracts the buyer name, form type, Tax ID, and signature status, and lets you match every file to an existing or new customer in one review step.",
    relatedGuideSlug: "collecting-certificates",
  },
  {
    id: "sandbox-vs-trial",
    category: "Setup & Imports",
    topic: "Getting Started",
    question: "What is the difference between the /try/ sandbox and the 14-day free trial?",
    answer:
      "The /try/ sandbox lets you explore a pre-filled demo workspace immediately with no signup or email required. The 14-day free trial creates your own private workspace where you can add real customers, send real buyer upload links, and export your own Audit ZIPs.",
    relatedGuideSlug: "interactive-sandbox-and-workflows",
  },
  {
    id: "stripe-tax-workflow",
    category: "Setup & Imports",
    topic: "Getting Started",
    question: "Does SaaSTaxCalc connect automatically to Stripe Tax?",
    answer:
      "No—SaaSTaxCalc works alongside Stripe Tax, QuickBooks, and Shopify with no automatic sync. You collect, verify, and archive exemption certificates in SaaSTaxCalc, then mark verified customers tax-exempt in your billing tool.",
    relatedGuideSlug: "interactive-sandbox-and-workflows",
  },
  {
    id: "free-tools-no-account",
    category: "Setup & Imports",
    topic: "State Rules & Free Tools",
    question: "Are the California SB 122 and Colorado HB 26-1223 calculators really free?",
    answer:
      "Yes. All public calculators, city rate pages, the California $5M Direct-Pay Checker, the Colorado Negotiated License Exemption Test, and the 2027 Readiness Check are free to use without creating an account.",
    relatedGuideSlug: "free-2027-tax-calculators",
  },
  {
    id: "good-faith-checklist",
    category: "Review & Forms",
    topic: "Certificates & Exemptions",
    question: "What does the 6-point Good Faith review check?",
    answer:
      "It walks you through six essentials side by side with the PDF: right state or multi-state form, matching buyer legal name and address, valid permit or Tax ID number, clear exemption reason, buyer signature and date, and accurate effective/expiration dates.",
    relatedGuideSlug: "reviewing-and-approving",
  },
  {
    id: "request-correction-flow",
    category: "Review & Forms",
    topic: "Certificates & Exemptions",
    question: "What happens when I click Request Correction on a certificate?",
    answer:
      "You type a short note explaining what is missing or wrong. SaaSTaxCalc rotates the buyer's upload link for security, marks the account Fix Needed, and emails your note with the fresh link so the buyer can upload a corrected certificate right away.",
    relatedGuideSlug: "reviewing-and-approving",
  },
  {
    id: "blank-form-rejection",
    category: "Review & Forms",
    topic: "Certificates & Exemptions",
    question: "What if a buyer uploads a Form W-9 or a blank unsigned PDF?",
    answer:
      "The portal and certificate scanner flag W-9s, blank forms, and missing signatures right away as blockers so they are never mistakenly approved as valid sales tax exemption certificates.",
    relatedGuideSlug: "reviewing-and-approving",
  },
  {
    id: "multi-state-customers",
    category: "Review & Forms",
    topic: "Certificates & Exemptions",
    question: "How do I handle a customer with a multi-state certificate?",
    answer:
      "When a buyer submits a multi-state form like the MTC Uniform Certificate or SST Form F0003, you can record all covered states on their customer profile or split individual state certificates inside the Certificates Vault.",
    relatedGuideSlug: "reviewing-and-approving",
  },
  {
    id: "reminder-schedule-snooze",
    category: "Reminders & Portals",
    topic: "Automation & Reminders",
    question: "Can I pause reminders for one customer without turning off auto-reminders?",
    answer:
      "Yes. Open Alerts & Reminders and click Snooze on that customer's row. Their reminders pause temporarily while automatic reminders keep running for the rest of your in-nexus accounts.",
    relatedGuideSlug: "renewals-and-reminders",
  },
  {
    id: "anti-spam-cooldown",
    category: "Reminders & Portals",
    topic: "Automation & Reminders",
    question: "How does SaaSTaxCalc stop buyers from getting spammed with reminders?",
    answer:
      "Batch reminder runs enforce a 7-day cooldown per customer, so anyone who was just contacted is skipped automatically. You also control the exact send hour, minute, AM/PM, and time zone.",
    relatedGuideSlug: "renewals-and-reminders",
  },
  {
    id: "portal-email-branding",
    category: "Reminders & Portals",
    topic: "Team, Portals & Support",
    question: "Which plans include custom buyer portal branding and custom email domains?",
    answer:
      "Starter uses your company name and reply-to email. Growth adds custom buyer portal colors and email branding. CPA / Firm adds a white-label buyer portal, multi-entity workspaces, and a custom sending email domain.",
    relatedGuideSlug: "team-branding-and-support",
  },
  {
    id: "audit-zip-contents",
    category: "Exports, Team & Billing",
    topic: "Compliance & Audits",
    question: "What is included in an Audit ZIP export?",
    answer:
      "Each Audit ZIP is filtered by the state and date range you pick and bundles the signed certificate PDFs, a summary spreadsheet of customer and Tax ID details, and the matching review history from your Audit Trail.",
    relatedGuideSlug: "audit-prep-and-exports",
  },
  {
    id: "export-before-cancel",
    category: "Exports, Team & Billing",
    topic: "Compliance & Audits",
    question: "Can I export all my certificates if I ever decide to leave?",
    answer:
      "Yes. There is no lock-in. You can download your signed PDFs, Audit ZIP packets, Excel files, and CSVs anytime from Reports & Analytics before canceling.",
    relatedGuideSlug: "audit-prep-and-exports",
  },
];

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    id: "economic-nexus",
    term: "Economic Nexus",
    shortTag: "Compliance",
    topic: "Compliance & Audits",
    definition:
      "The sales volume or transaction count in a state that requires your business to register and collect sales tax there, even without an office or employee in that state.",
    example:
      "Many states set the threshold at $100,000 in annual sales into the state (California uses $500,000).",
    relatedGuideSlug: "forms-library-and-nexus",
  },
  {
    id: "exemption-certificate",
    term: "Exemption Certificate",
    shortTag: "Certificates",
    topic: "Certificates & Exemptions",
    definition:
      "A signed state or multi-state form a buyer gives you to prove a purchase is exempt from sales tax (for resale, direct-pay, nonprofit, government, or a statutory software exemption).",
    example:
      "Keep a valid certificate on file before you stop charging sales tax on an invoice.",
    relatedGuideSlug: "collecting-certificates",
  },
  {
    id: "good-faith-acceptance",
    term: "Good Faith Acceptance",
    shortTag: "Audits",
    topic: "Certificates & Exemptions",
    definition:
      "The legal standard in most states that protects a seller during a sales tax audit if the seller accepted a complete, properly signed exemption certificate without reason to doubt it.",
    example:
      "Checking the buyer's legal name, Tax ID, exemption reason, and signature before approving establishes good faith.",
    relatedGuideSlug: "reviewing-and-approving",
  },
  {
    id: "resale-certificate",
    term: "Resale Certificate",
    shortTag: "Certificates",
    topic: "Certificates & Exemptions",
    definition:
      "An exemption certificate used when a buyer purchases software or goods to resell to their own end customers rather than using them internally.",
    example:
      "Florida issues Form DR-13 Annual Resale Certificates, which expire every December 31.",
    relatedGuideSlug: "renewals-and-reminders",
  },
  {
    id: "blanket-certificate",
    term: "Blanket Certificate",
    shortTag: "Certificates",
    topic: "Certificates & Exemptions",
    definition:
      "A single exemption certificate that covers recurring invoices or multiple purchases with the same buyer over time, rather than just one transaction.",
    example:
      "Most B2B SaaS subscriptions use blanket certificates so you do not have to collect a new form every month.",
    relatedGuideSlug: "renewals-and-reminders",
  },
  {
    id: "valid-until-revoked",
    term: "Valid-Until-Revoked",
    shortTag: "Renewals",
    topic: "Automation & Reminders",
    definition:
      "A certificate that carries no fixed expiration date and stays active until the buyer revokes it, changes their business status, or the state updates its rules.",
    example:
      "Even when a certificate has no hard expiry date, many finance teams still review old certificates every 3 to 4 years.",
    relatedGuideSlug: "renewals-and-reminders",
  },
  {
    id: "direct-pay-permit",
    term: "Direct-Pay Permit (CA SB 122)",
    shortTag: "State Rules",
    topic: "State Rules & Free Tools",
    definition:
      "A state-issued permit allowing large qualifying buyers to buy taxable software without paying sales tax to the vendor and instead remit the tax directly to the state.",
    example:
      "Use the free California $5M Direct-Pay Checker on saastaxcalc.com to test whether a buyer qualifies.",
    relatedGuideSlug: "free-2027-tax-calculators",
  },
  {
    id: "negotiated-license-exemption",
    term: "Negotiated License Exemption (CO)",
    shortTag: "State Rules",
    topic: "State Rules & Free Tools",
    definition:
      "A Colorado sales tax distinction affecting whether heavily customized or individually negotiated software licenses are taxed the same way as standard prewritten SaaS.",
    example:
      "Run the free Colorado Negotiated License Exemption Test to review the key criteria before invoicing.",
    relatedGuideSlug: "free-2027-tax-calculators",
  },
  {
    id: "multijurisdiction-form",
    term: "Multijurisdiction Form (MTC / SST F0003)",
    shortTag: "Forms",
    topic: "Compliance & Audits",
    definition:
      "A standardized exemption form accepted by dozens of states so a buyer operating nationwide does not have to fill out a separate form for every state.",
    example:
      "Streamlined Sales Tax (SST) Form F0003 is accepted across all 24 SST member states.",
    relatedGuideSlug: "forms-library-and-nexus",
  },
  {
    id: "audit-zip-packet",
    term: "Audit ZIP Packet",
    shortTag: "Exports",
    topic: "Compliance & Audits",
    definition:
      "A single downloadable archive from SaaSTaxCalc containing state-filtered signed PDF certificates, a customer summary index, and matching Audit Trail timestamps.",
    example:
      "Generate an Audit ZIP by state and date range in Reports & Analytics whenever a CPA or state auditor asks for documentation.",
    relatedGuideSlug: "audit-prep-and-exports",
  },
  {
    id: "auditor-share-room",
    term: "Auditor Share Room",
    shortTag: "Exports",
    topic: "Compliance & Audits",
    definition:
      "A private, read-only link you can generate for an external CPA or state auditor so they can inspect and download selected certificates without needing a workspace login.",
    relatedGuideSlug: "audit-prep-and-exports",
  },
  {
    id: "merchant-of-record",
    term: "Merchant of Record (Dodo Payments)",
    shortTag: "Billing",
    topic: "Billing, Plans & Payments",
    definition:
      "The payment partner that legally processes your SaaSTaxCalc subscription, handles transaction taxes, and issues your official invoices and receipts.",
    example:
      "Your bank statement and email receipts will reference Dodo Payments alongside SaaSTaxCalc.",
    relatedGuideSlug: "billing-plans-and-payments",
  },
];

export function getLearningGuideBySlug(slug: string): LearningGuide | undefined {
  return LEARNING_GUIDES.find((g) => g.slug === slug);
}

export function getGuidesForDashboardView(view: LearningDashboardView): LearningGuide[] {
  return LEARNING_GUIDES.filter((g) => g.dashboardView === view);
}
