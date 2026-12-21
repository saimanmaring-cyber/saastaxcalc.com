export interface SampleCertificate {
  code: string;
  stateName: string;
  buyer: string;
  formName: string;
  issue: string;
  expires: string;
  badgeType: "warn" | "err";
}

export const SAMPLE_CERTS: SampleCertificate[] = [
  {
    code: "CA",
    stateName: "California",
    buyer: "Acme Cloud Inc.",
    formName: "CDTFA-230 Resale",
    issue: "Missing buyer signature",
    expires: "No statutory expiry",
    badgeType: "err",
  },
  {
    code: "NY",
    stateName: "New York",
    buyer: "Northstar SaaS LLC",
    formName: "Form ST-120",
    issue: "Unverified PDF attachment",
    expires: "Dec 2027",
    badgeType: "warn",
  },
  {
    code: "TX",
    stateName: "Texas",
    buyer: "LoneStar Ops Co.",
    formName: "Form 01-339",
    issue: "Expiring in 24 days",
    expires: "Jan 2027",
    badgeType: "warn",
  },
  {
    code: "CO",
    stateName: "Colorado",
    buyer: "Peak Analytics Corp.",
    formName: "Form DR 5002",
    issue: "Unchecked exemption box",
    expires: "Nov 2027",
    badgeType: "err",
  },
];

export const STATE_FORM_NOTES: Record<string, { form: string; rule: string }> = {
  CA: { form: "CDTFA-230", rule: "Valid indefinitely unless revoked; $5M Direct-Pay applies in 2027." },
  NY: { form: "Form ST-120", rule: "Requires Certificate of Authority ID and buyer signature." },
  TX: { form: "Form 01-339", rule: "11-digit Texas taxpayer number required for resale." },
  CO: { form: "Form DR 5002", rule: "Covers state-collected tax; check home-rule cities." },
  FL: { form: "DR-13 Annual Resale", rule: "Expires every December 31 — auto-renewed annually." },
  IL: { form: "Form CRT-61", rule: "Recommended 3-year renewal cycle for audit defense." },
  WA: { form: "Reseller Permit", rule: "Verified against WA Department of Revenue permit dates." },
};

export const WORKFLOW_STEPS = [
  {
    id: 0,
    label: "Step 01 · Collect",
    title: "Send a zero-login magic link to your buyer",
    desc: "Buyers never create a password. They open your branded link, fill the official state PDF, draw their signature, and submit in under 60 seconds.",
    tag: "Buyer Experience",
    headline: "Branded Buyer Portal · Zero Login",
    bullets: [
      "Pre-selects the right state form (CA CDTFA-230, TX 01-339, NY ST-120, SSTGB F0003)",
      "Works on desktop or phone with drawn e-signature",
      "Saves a timestamped audit trail automatically",
    ],
  },
  {
    id: 1,
    label: "Step 02 · Verify",
    title: "Catch missing signatures and wrong forms before an audit",
    desc: "Every uploaded or submitted certificate is checked for required tax IDs, signatures, reason codes, and state-specific expiration rules.",
    tag: "Verification Engine",
    headline: "4 / 4 Required Fields Checked",
    bullets: [
      "Flags blank signatures, missing tax IDs, and outdated forms immediately",
      "Tracks each state's exact expiration rule automatically",
      "Highlights only the accounts that actually need your attention",
    ],
  },
  {
    id: 2,
    label: "Step 03 · Renew & Export",
    title: "Auto-remind at 60, 30, and 7 days — export audit ZIP in 1 click",
    desc: "Stop digging through old email threads when an auditor knocks. Automated reminders keep certificates fresh, and one click packages everything into a clean ZIP.",
    tag: "Audit Defense",
    headline: "Audit_Package_2027.zip · 142 Valid PDFs",
    bullets: [
      "Automatic 60 / 30 / 7-day renewal emails sent to buyers",
      "Organized folders by state and customer with an Excel summary index",
      "Works cleanly alongside Stripe Tax or your existing billing tool",
    ],
  },
];

export const ECM_FAQS = [
  {
    q: "How is SaaSTaxCalc ECM different from legacy enterprise tools?",
    a: "Legacy tools lock you into annual sales calls, setup fees, and complicated interfaces. SaaSTaxCalc ECM gives you 50-state fillable PDFs, zero-login buyer magic links, automated renewal reminders, and 1-click audit ZIP exports starting at $29/month with a 14-day free trial.",
  },
  {
    q: "Do my customers need to create an account to send a certificate?",
    a: "No. You send a secure magic link, and your buyer fills out the official state form and draws their signature right in their browser with zero login required.",
  },
  {
    q: "Does it work if we already use Stripe Tax?",
    a: "Yes. SaaSTaxCalc ECM works alongside Stripe Tax as your dedicated place to collect, verify, store, and renew buyer exemption certificates without manual spreadsheets.",
  },
  {
    q: "Can I still use the free 2027 CA & CO SaaS sales tax calculators?",
    a: "Yes! Our free California SB 122, Colorado HB 26-1223, $5M Direct-Pay, and Negotiated License Exemption tools remain 100% free and linked right from the homepage.",
  },
];
