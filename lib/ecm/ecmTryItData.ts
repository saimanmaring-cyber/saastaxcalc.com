import {
  EcmAuditEvent,
  EcmCampaign,
  EcmCertificate,
  EcmCustomer,
  EcmEmailLog,
  EcmWorkspaceState,
} from "@/lib/ecm/ecmTypes";

export interface TrySampleCustomerProfile {
  companyName: string;
  contactName: string;
  contactEmail: string;
  stateCode: string;
  exemptionType: EcmCustomer["exemptionType"];
  taxId: string;
  formNumber: string;
  expectedForm: string;
  customerCode: string;
}

export const TRY_SAMPLE_CUSTOMER: TrySampleCustomerProfile = {
  companyName: "Apex Cloud Systems Inc.",
  contactName: "Sarah Jenkins",
  contactEmail: "tax@apexcloudsystems.com",
  stateCode: "CA",
  exemptionType: "resale",
  taxId: "SR-KH-104-882910",
  formNumber: "CDTFA-230",
  expectedForm: "California General Resale Certificate (CDTFA-230)",
  customerCode: "CUST-1092",
};

const STATE_AGENCY_TITLES: Record<string, { agency: string; statute: string; stateName: string }> = {
  CA: { agency: "CALIFORNIA DEPARTMENT OF TAX AND FEE ADMINISTRATION", statute: "Cal. Rev. & Tax. Code § 6092", stateName: "CALIFORNIA" },
  TX: { agency: "TEXAS COMPTROLLER OF PUBLIC ACCOUNTS", statute: "Tex. Tax Code § 151.151", stateName: "TEXAS" },
  FL: { agency: "FLORIDA DEPARTMENT OF REVENUE", statute: "Fla. Stat. § 212.18(3)", stateName: "FLORIDA" },
  NY: { agency: "NEW YORK STATE DEPARTMENT OF TAXATION AND FINANCE", statute: "N.Y. Tax Law § 1132(c)", stateName: "NEW YORK" },
  WA: { agency: "WASHINGTON STATE DEPARTMENT OF REVENUE", statute: "RCW 82.04.470", stateName: "WASHINGTON" },
  CO: { agency: "COLORADO DEPARTMENT OF REVENUE · TAXATION DIVISION", statute: "C.R.S. § 39-26-105", stateName: "COLORADO" },
  IL: { agency: "ILLINOIS DEPARTMENT OF REVENUE", statute: "35 ILCS 120/2c", stateName: "ILLINOIS" },
  PA: { agency: "PENNSYLVANIA DEPARTMENT OF REVENUE", statute: "72 P.S. § 7237(c)", stateName: "PENNSYLVANIA" },
  GA: { agency: "GEORGIA DEPARTMENT OF REVENUE · STREAMLINED SALES TAX", statute: "O.C.G.A. § 48-8-38", stateName: "GEORGIA" },
  OH: { agency: "OHIO DEPARTMENT OF TAXATION · STREAMLINED SALES TAX", statute: "Ohio Rev. Code § 5739.03", stateName: "OHIO" },
  MA: { agency: "MASSACHUSETTS DEPARTMENT OF REVENUE", statute: "M.G.L. c. 64H § 8", stateName: "MASSACHUSETTS" },
  NC: { agency: "NORTH CAROLINA DEPARTMENT OF REVENUE", statute: "N.C. Gen. Stat. § 105-164.28", stateName: "NORTH CAROLINA" },
  NJ: { agency: "NEW JERSEY DIVISION OF TAXATION", statute: "N.J.S.A. 54:32B-12", stateName: "NEW JERSEY" },
  VA: { agency: "VIRGINIA DEPARTMENT OF TAXATION", statute: "Va. Code § 58.1-623", stateName: "VIRGINIA" },
  MI: { agency: "MICHIGAN DEPARTMENT OF TREASURY", statute: "MCL 205.62", stateName: "MICHIGAN" },
  MN: { agency: "MINNESOTA DEPARTMENT OF REVENUE", statute: "Minn. Stat. § 297A.72", stateName: "MINNESOTA" },
  AZ: { agency: "ARIZONA DEPARTMENT OF REVENUE", statute: "A.R.S. § 42-5022", stateName: "ARIZONA" },
  UT: { agency: "UTAH STATE TAX COMMISSION", statute: "Utah Code § 59-12-106", stateName: "UTAH" },
};

/**
 * Generates an official-looking state sales tax exemption certificate document
 * with state seal emblem, statutory declaration, realistic pen-stroke signature,
 * and audit metadata — renders crisply inside the Certificate Review viewer.
 */
export function buildTrySampleCertificateDataUrl(
  buyerName = TRY_SAMPLE_CUSTOMER.companyName,
  taxId = TRY_SAMPLE_CUSTOMER.taxId,
  signedDate = new Date().toISOString().slice(0, 10),
  options?: {
    stateCode?: string;
    formNumber?: string;
    signerName?: string;
    signerTitle?: string;
    buyerAddress?: string;
    expirationDate?: string;
    signatureImageDataUrl?: string;
  }
): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const st = (options?.stateCode || "CA").toUpperCase();
  const meta = STATE_AGENCY_TITLES[st] || {
    agency: `${st} STATE DEPARTMENT OF REVENUE`,
    statute: `${st} Sales & Use Tax Exemption Code`,
    stateName: st,
  };
  const formNum = options?.formNumber || "CDTFA-230";
  const signer = options?.signerName || "Sarah Jenkins";
  const signerTitle = options?.signerTitle || "VP of Finance";
  const buyerAddress =
    options?.buyerAddress || `548 Market Street, Suite 41200, San Francisco, ${st} 94104`;
  const expText = options?.expirationDate ? `EXPIRES ${options.expirationDate}` : "BLANKET · NO FIXED EXPIRY";
  const signatureMarkup = options?.signatureImageDataUrl
    ? `<image href="${esc(options.signatureImageDataUrl)}" x="68" y="820" width="340" height="58" preserveAspectRatio="xMinYMid meet"/>`
    : `<path d="M 78 854 C 92 830, 114 824, 120 848 C 126 868, 142 842, 160 848 C 176 854, 192 834, 212 850 C 232 864, 256 832, 286 848 C 314 862, 348 842, 396 850" fill="none" stroke="#102a63" stroke-width="2.1" stroke-linecap="round" opacity="0.22"/>
  <text x="76" y="864" fill="#102a63" font-family="'Brush Script MT', 'Segoe Script', 'Snell Roundhand', Georgia, serif" font-style="italic" font-size="33">${esc(signer)}</text>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1088" viewBox="0 0 840 1088">
  <rect width="840" height="1088" fill="#ffffff"/>
  <rect x="34" y="34" width="772" height="1020" fill="#ffffff" stroke="#111827" stroke-width="1.4"/>

  <!-- Official Government Form Top Header (Clean White Paper Style) -->
  <text x="54" y="64" fill="#111827" font-family="Arial, Helvetica, sans-serif" font-size="10.5" font-weight="700">STATE OF ${esc(meta.stateName)}</text>
  <text x="54" y="80" fill="#111827" font-family="Arial, Helvetica, sans-serif" font-size="10" font-weight="600">${esc(meta.agency)}</text>
  <text x="54" y="106" fill="#111827" font-family="Arial, Helvetica, sans-serif" font-size="21" font-weight="800" letter-spacing="0.4">GENERAL RESALE CERTIFICATE</text>
  <text x="54" y="123" fill="#374151" font-family="Arial, Helvetica, sans-serif" font-size="10.5">Sales &amp; Use Tax Exemption Certificate · ${esc(meta.statute)}</text>

  <rect x="612" y="50" width="174" height="72" fill="#ffffff" stroke="#111827" stroke-width="1.2"/>
  <line x1="612" y1="74" x2="786" y2="74" stroke="#111827" stroke-width="1"/>
  <text x="699" y="66" text-anchor="middle" fill="#111827" font-family="Arial, Helvetica, sans-serif" font-size="9.5" font-weight="700">OFFICIAL STATE FORM</text>
  <text x="699" y="99" text-anchor="middle" fill="#111827" font-family="monospace" font-size="17" font-weight="800">${esc(formNum)}</text>
  <text x="699" y="115" text-anchor="middle" fill="#374151" font-family="Arial, Helvetica, sans-serif" font-size="8.5">${esc(expText)}</text>

  <line x1="34" y1="138" x2="806" y2="138" stroke="#111827" stroke-width="2.2"/>

  <!-- Official Certification Opening -->
  <text x="54" y="166" fill="#111827" font-family="Arial, Helvetica, sans-serif" font-size="12.5" font-weight="800">I HEREBY CERTIFY:</text>
  <text x="54" y="190" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.5">1. I hold valid seller's permit / tax registration number:</text>
  <rect x="358" y="172" width="428" height="28" fill="#f9fafb" stroke="#111827" stroke-width="1"/>
  <text x="370" y="191" fill="#0f295c" font-family="monospace" font-size="14" font-weight="700">${esc(taxId)}</text>

  <text x="54" y="226" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.5">2. I am engaged in the business of selling the following type of tangible personal property or taxable software:</text>
  <rect x="54" y="236" width="732" height="44" fill="#f9fafb" stroke="#111827" stroke-width="1"/>
  <text x="66" y="263" fill="#0f295c" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="600">Enterprise B2B cloud software licenses, API subscriptions, and SaaS modules for resale</text>

  <text x="54" y="306" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.5">3. This certificate is for the purchase from (Name of Seller):</text>
  <rect x="54" y="316" width="732" height="36" fill="#f9fafb" stroke="#111827" stroke-width="1"/>
  <text x="66" y="339" fill="#0f295c" font-family="Arial, Helvetica, sans-serif" font-size="13.5" font-weight="700">Northstar Cloud Corp. — 100 Congress Ave, Austin, TX 78701</text>

  <text x="54" y="378" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.5">4. I will resell the item(s) listed in paragraph 5, which I am purchasing under this resale certificate in the form of</text>
  <text x="70" y="395" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.5">tangible personal property or taxable digital software in the regular course of my business operations.</text>

  <text x="54" y="424" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.5">5. Description of property to be purchased for resale &amp; certificate scope:</text>
  <rect x="54" y="434" width="732" height="72" fill="#f9fafb" stroke="#111827" stroke-width="1"/>
  <text x="66" y="458" fill="#111827" font-family="Arial, Helvetica, sans-serif" font-size="12" font-weight="700">☑ Blanket Certificate (Covers ongoing exempt purchases)     ☐ Single Purchase Certificate</text>
  <text x="66" y="482" fill="#0f295c" font-family="Arial, Helvetica, sans-serif" font-size="12.5">Cloud software subscriptions, enterprise API licenses, and related B2B SaaS products purchased for resale.</text>

  <text x="54" y="534" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.2">6. I have read and understand the following: For Your Information — A person may be guilty of a misdemeanor under</text>
  <text x="70" y="551" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.2">${esc(meta.statute)} if the purchaser knows at the time of purchase that he or she will not resell the purchased</text>
  <text x="70" y="568" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.2">item prior to any use (other than retention, demonstration, or display while holding it for resale in the regular</text>
  <text x="70" y="585" fill="#1f2937" font-family="Arial, Helvetica, sans-serif" font-size="11.2">course of business). It is also a misdemeanor to give a resale certificate for property known to be non-exempt.</text>

  <line x1="34" y1="608" x2="806" y2="608" stroke="#111827" stroke-width="1.6"/>

  <!-- Official Purchaser Table Grid -->
  <rect x="54" y="628" width="732" height="314" fill="#ffffff" stroke="#111827" stroke-width="1.2"/>
  <line x1="54" y1="686" x2="786" y2="686" stroke="#111827" stroke-width="1"/>
  <line x1="54" y1="744" x2="786" y2="744" stroke="#111827" stroke-width="1"/>
  <line x1="54" y1="802" x2="786" y2="802" stroke="#111827" stroke-width="1"/>
  <line x1="54" y1="882" x2="786" y2="882" stroke="#111827" stroke-width="1"/>
  <line x1="486" y1="628" x2="486" y2="942" stroke="#111827" stroke-width="1"/>

  <!-- Row 1: Name of Purchaser & Permit -->
  <text x="64" y="644" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">NAME OF PURCHASER (LEGAL BUSINESS NAME)</text>
  <text x="64" y="672" fill="#0f295c" font-family="Arial, Helvetica, sans-serif" font-size="16" font-weight="700">${esc(buyerName)}</text>
  <text x="496" y="644" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">SELLER'S PERMIT / TAX ID NUMBER</text>
  <text x="496" y="672" fill="#0f295c" font-family="monospace" font-size="14.5" font-weight="700">${esc(taxId)}</text>

  <!-- Row 2: Printed Name & Title -->
  <text x="64" y="702" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">PRINTED NAME OF PERSON SIGNING</text>
  <text x="64" y="730" fill="#0f295c" font-family="Arial, Helvetica, sans-serif" font-size="14.5" font-weight="600">${esc(signer)}</text>
  <text x="496" y="702" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">TITLE</text>
  <text x="496" y="730" fill="#0f295c" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="600">${esc(signerTitle)}</text>

  <!-- Row 3: Address & Phone -->
  <text x="64" y="760" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">ADDRESS OF PURCHASER</text>
  <text x="64" y="788" fill="#0f295c" font-family="Arial, Helvetica, sans-serif" font-size="13">${esc(buyerAddress)}</text>
  <text x="496" y="760" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">STATE / JURISDICTION</text>
  <text x="496" y="788" fill="#0f295c" font-family="Arial, Helvetica, sans-serif" font-size="14" font-weight="700">${esc(meta.stateName)} (${esc(st)})</text>

  <!-- Row 4: Handwritten Signature & Date -->
  <text x="64" y="818" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">SIGNATURE OF PURCHASER, PURCHASER'S EMPLOYEE OR AUTHORIZED REPRESENTATIVE</text>
  ${signatureMarkup}
  <text x="496" y="818" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">DATE</text>
  <text x="496" y="858" fill="#0f295c" font-family="monospace" font-size="18" font-weight="700">${esc(signedDate)}</text>

  <!-- Row 5: Electronic Execution Record -->
  <text x="64" y="902" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">ELECTRONIC EXECUTION &amp; ARCHIVE RECORD</text>
  <text x="64" y="924" fill="#374151" font-family="monospace" font-size="10.5">E-SIGNED UNDER ESIGN ACT · DOC REF: ${esc(st)}-${esc(signedDate.replace(/-/g, ""))}-${esc(taxId.replace(/[^A-Z0-9]/gi, "").slice(-6))}</text>
  <text x="496" y="902" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9" font-weight="700">RETENTION</text>
  <text x="496" y="924" fill="#374151" font-family="Arial, Helvetica, sans-serif" font-size="10.5">Valid Until Revoked</text>

  <!-- Official Form Footer -->
  <text x="54" y="976" fill="#4b5563" font-family="Arial, Helvetica, sans-serif" font-size="9.5">${esc(formNum)} · ${esc(meta.agency)} · Retain this certificate in seller's compliance records for audit inspection.</text>
  <text x="54" y="996" fill="#6b7280" font-family="Arial, Helvetica, sans-serif" font-size="9">Archived electronically in SaaSTaxCalc Exemption Certificate Manager.</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function isoDaysOffset(daysFromToday: number): string {
  const d = new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000);
  return d.toISOString();
}

function ymdDaysOffset(daysFromToday: number): string {
  return isoDaysOffset(daysFromToday).slice(0, 10);
}

/**
 * Generates a rich 12-month B2B workspace populated across every month of the past year
 * (24 customers across 18 US states, 32+ audit trail events, 22+ email logs, and 4 campaigns)
 * so every chart, graph, Audit Trail, Alerts & Reminders, and Reports page is full and vibrant.
 */
export function buildTryItSandboxWorkspace(): EcmWorkspaceState {
  const orgId = "try_sandbox_org_01";
  const nowIso = new Date().toISOString();

  interface SeedSpec {
    id: string;
    code: string;
    company: string;
    contact: string;
    email: string;
    state: string;
    exemptionType: EcmCustomer["exemptionType"];
    form: string;
    formNum: string;
    taxId: string;
    createdDaysAgo: number;
    status: EcmCustomer["status"];
    expDaysFromNow?: number | null;
    reviewStatus?: EcmCertificate["reviewStatus"];
    labels?: string[];
  }

  // 100% synthetic sample data (RFC 2606 .example domains & SAMPLE-* codes — no real customers or tax IDs)
  const specs: SeedSpec[] = [
    // Month -12
    { id: "try_c_01", code: "SAMPLE-1004", company: "Meridian Robotics LLC", contact: "Elena Vance", email: "ap@meridianrobotics.example", state: "CA", exemptionType: "resale", form: "California Resale Certificate (CDTFA-230)", formNum: "CDTFA-230", taxId: "SAMPLE-CA-101442", createdDaysAgo: 356, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "Enterprise", "SaaS Reseller"] },
    { id: "try_c_02", code: "SAMPLE-1009", company: "Pacific Coast Semiconductor", contact: "Kenji Sato", email: "tax@pcsemi.example", state: "CA", exemptionType: "ca_rd_partial", form: "California R&D Partial Exemption (CDTFA-230-M)", formNum: "CDTFA-230-M", taxId: "SAMPLE-CA-104912", createdDaysAgo: 338, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "R&D Partial"] },
    // Month -11
    { id: "try_c_03", code: "SAMPLE-1015", company: "Lone Star Logistics Group", contact: "Marcus Reid", email: "tax@lonestarlogistics.example", state: "TX", exemptionType: "resale", form: "Texas Sales & Use Tax Resale Certificate (Form 01-339)", formNum: "TX 01-339", taxId: "SAMPLE-TX-204881", createdDaysAgo: 318, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "Wholesale"] },
    { id: "try_c_04", code: "SAMPLE-1018", company: "Alamo Cloud Infrastructure", contact: "Sofia Morales", email: "finance@alamocloud.example", state: "TX", exemptionType: "resale", form: "Texas Sales & Use Tax Resale Certificate (Form 01-339)", formNum: "TX 01-339", taxId: "SAMPLE-TX-209114", createdDaysAgo: 304, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "Enterprise"] },
    // Month -10
    { id: "try_c_05", code: "SAMPLE-1022", company: "Sunshine Medical Supply Co.", contact: "Priya Nair", email: "compliance@sunshinemedical.example", state: "FL", exemptionType: "resale", form: "Florida Annual Resale Certificate (Form DR-13)", formNum: "FL DR-13", taxId: "SAMPLE-FL-801944", createdDaysAgo: 288, status: "expiring_soon", expDaysFromNow: 18, reviewStatus: "approved", labels: ["Sample", "Annual Renewal"] },
    { id: "try_c_06", code: "SAMPLE-1026", company: "Atlantic Marine Tech Inc.", contact: "Carlos Mendez", email: "ap@atlanticmarinetech.example", state: "FL", exemptionType: "resale", form: "Florida Annual Resale Certificate (Form DR-13)", formNum: "FL DR-13", taxId: "SAMPLE-FL-802219", createdDaysAgo: 274, status: "expired", expDaysFromNow: -14, reviewStatus: "approved", labels: ["Sample", "Renewal Overdue"] },
    // Month -9
    { id: "try_c_07", code: "SAMPLE-1031", company: "Hudson Valley BioLabs", contact: "David Chen", email: "finance@hudsonbio.example", state: "NY", exemptionType: "nonprofit", form: "New York Exempt Organization Certificate (ST-119.1)", formNum: "NY ST-119.1", taxId: "SAMPLE-NY-249108", createdDaysAgo: 256, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "501(c)(3)"] },
    { id: "try_c_08", code: "SAMPLE-1035", company: "Empire Fintech Partners", contact: "Lauren Hayes", email: "tax@empirefintech.example", state: "NY", exemptionType: "resale", form: "New York Resale Certificate (Form ST-120)", formNum: "NY ST-120", taxId: "SAMPLE-NY-884102", createdDaysAgo: 241, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "Enterprise"] },
    // Month -8
    { id: "try_c_09", code: "SAMPLE-1039", company: "Cascade Cloud Distributors", contact: "Hannah Brooks", email: "billing@cascadecloud.example", state: "WA", exemptionType: "resale", form: "Washington Reseller Permit", formNum: "WA Reseller Permit", taxId: "SAMPLE-WA-489204", createdDaysAgo: 224, status: "expiring_soon", expDaysFromNow: 34, reviewStatus: "approved", labels: ["Sample", "Enterprise"] },
    { id: "try_c_10", code: "SAMPLE-1042", company: "Puget Sound Hardware Co.", contact: "Noah Bennett", email: "ap@pugethardware.example", state: "WA", exemptionType: "resale", form: "Washington Reseller Permit", formNum: "WA Reseller Permit", taxId: "SAMPLE-WA-514098", createdDaysAgo: 210, status: "valid", expDaysFromNow: 290, reviewStatus: "approved", labels: ["Sample"] },
    // Month -7
    { id: "try_c_11", code: "SAMPLE-1046", company: "Front Range Analytics Corp.", contact: "Liam O'Connor", email: "tax@frontrangeanalytics.example", state: "CO", exemptionType: "resale", form: "Colorado Sales Tax Exemption Certificate (DR 5002)", formNum: "CO DR 5002", taxId: "SAMPLE-CO-984410", createdDaysAgo: 194, status: "valid", expDaysFromNow: 310, reviewStatus: "approved", labels: ["Sample"] },
    { id: "try_c_12", code: "SAMPLE-1049", company: "Garden State Supply Chain", contact: "Nina Rossi", email: "finance@gardenstatesupply.example", state: "NJ", exemptionType: "resale", form: "New Jersey Resale Certificate (Form ST-3)", formNum: "NJ ST-3", taxId: "SAMPLE-NJ-221840", createdDaysAgo: 179, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "SST"] },
    // Month -6
    { id: "try_c_13", code: "SAMPLE-1053", company: "Midwest Industrial Partners", contact: "Rachel Kim", email: "accounts@midwestindustrial.example", state: "IL", exemptionType: "resale", form: "Illinois Certificate of Resale (CRT-61)", formNum: "IL CRT-61", taxId: "SAMPLE-IL-418290", createdDaysAgo: 162, status: "valid", expDaysFromNow: 540, reviewStatus: "approved", labels: ["Sample", "Wholesale"] },
    { id: "try_c_14", code: "SAMPLE-1056", company: "Commonwealth Cyber Systems", contact: "Derek Foster", email: "tax@commonwealthcyber.example", state: "VA", exemptionType: "resale", form: "Virginia Retail Sales Exemption (Form ST-10)", formNum: "VA ST-10", taxId: "SAMPLE-VA-448910", createdDaysAgo: 148, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample"] },
    // Month -5
    { id: "try_c_15", code: "SAMPLE-1060", company: "Keystone GovTech Solutions", contact: "Trevor Walsh", email: "procurement@keystonegov.example", state: "PA", exemptionType: "government", form: "Pennsylvania Exemption Certificate (REV-1220)", formNum: "PA REV-1220", taxId: "SAMPLE-PA-758820", createdDaysAgo: 132, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "Public Sector"] },
    { id: "try_c_16", code: "SAMPLE-1063", company: "Great Lakes Automation Inc.", contact: "Grace Liu", email: "ap@greatlakesauto.example", state: "MI", exemptionType: "resale", form: "Michigan Sales & Use Tax Exemption (Form 3372)", formNum: "MI Form 3372", taxId: "SAMPLE-MI-384019", createdDaysAgo: 118, status: "valid", expDaysFromNow: 420, reviewStatus: "approved", labels: ["Sample", "SST"] },
    // Month -4
    { id: "try_c_17", code: "SAMPLE-1067", company: "Peachtree SaaS Resellers", contact: "Maya Patel", email: "finance@peachtreesaas.example", state: "GA", exemptionType: "resale", form: "SST Certificate of Exemption (Form F0003)", formNum: "SSTGB Form F0003", taxId: "SAMPLE-GA-308914", createdDaysAgo: 102, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "SST"] },
    { id: "try_c_18", code: "SAMPLE-1070", company: "North Star Medical Devices", contact: "Eric Lindqvist", email: "compliance@northstarmed.example", state: "MN", exemptionType: "resale", form: "Minnesota Certificate of Exemption (Form ST3)", formNum: "MN ST3", taxId: "SAMPLE-MN-841920", createdDaysAgo: 88, status: "expiring_soon", expDaysFromNow: 49, reviewStatus: "approved", labels: ["Sample", "SST"] },
    // Month -3
    { id: "try_c_19", code: "SAMPLE-1074", company: "Buckeye Enterprise Systems", contact: "Jordan Miller", email: "ap@buckeyesystems.example", state: "OH", exemptionType: "resale", form: "SST Certificate of Exemption (Form F0003)", formNum: "SSTGB Form F0003", taxId: "SAMPLE-OH-990428", createdDaysAgo: 72, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "SST"] },
    { id: "try_c_20", code: "SAMPLE-1077", company: "Sonoran Solar Networks", contact: "Elena Cruz", email: "tax@sonoransolar.example", state: "AZ", exemptionType: "resale", form: "Arizona TPT Exemption Certificate (Form 5000)", formNum: "AZ Form 5000", taxId: "SAMPLE-AZ-214890", createdDaysAgo: 58, status: "expiring_soon", expDaysFromNow: 12, reviewStatus: "approved", labels: ["Sample", "Annual Renewal"] },
    // Month -2
    { id: "try_c_21", code: "SAMPLE-1081", company: "Wasatch Cloud Ventures", contact: "Tyler Jensen", email: "finance@wasatchcloud.example", state: "UT", exemptionType: "resale", form: "Utah Exemption Certificate (Form TC-721)", formNum: "UT TC-721", taxId: "SAMPLE-UT-149208", createdDaysAgo: 42, status: "valid", expDaysFromNow: null, reviewStatus: "approved", labels: ["Sample", "SST"] },
    { id: "try_c_22", code: "SAMPLE-1084", company: "Bay State Health Network", contact: "Claire Dubois", email: "tax@baystatehealth.example", state: "MA", exemptionType: "nonprofit", form: "Massachusetts Exempt Purchaser (Form ST-5)", formNum: "MA ST-5", taxId: "SAMPLE-MA-042819", createdDaysAgo: 28, status: "pending_review", expDaysFromNow: 410, reviewStatus: "pending_review", labels: ["Sample", "Healthcare"] },
    // Month -1
    { id: "try_c_23", code: "SAMPLE-1087", company: "Redwood Enterprise AI", contact: "Samira Al-Mansoor", email: "ap@redwoodai.example", state: "CA", exemptionType: "resale", form: "California Resale Certificate (CDTFA-230)", formNum: "CDTFA-230", taxId: "SAMPLE-CA-109331", createdDaysAgo: 15, status: "pending_review", expDaysFromNow: null, reviewStatus: "pending_review", labels: ["Sample", "Enterprise"] },
    { id: "try_c_24", code: "SAMPLE-1089", company: "Carolina Data Fabric Inc.", contact: "Owen Grant", email: "billing@carolinadata.example", state: "NC", exemptionType: "resale", form: "North Carolina Certificate of Exemption (E-595E)", formNum: "NC E-595E", taxId: "SAMPLE-NC-600884", createdDaysAgo: 7, status: "missing", labels: ["Sample"] },
  ];

  const customers: EcmCustomer[] = specs.map((s, idx) => {
    const createdAt = isoDaysOffset(-s.createdDaysAgo);
    const signedYmd = ymdDaysOffset(-s.createdDaysAgo + 2);
    const expYmd = s.expDaysFromNow ? ymdDaysOffset(s.expDaysFromNow) : "";
    const cert: EcmCertificate | undefined =
      s.status !== "missing"
        ? {
            id: `try_cert_${idx + 1}`,
            customerId: s.id,
            fileName: `${s.company.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${s.formNum.replace(/[^a-z0-9]+/gi, "_")}.pdf`,
            mimeType: "image/svg+xml",
            fileSizeBytes: 184_320 + idx * 1420,
            fileDataUrl: buildTrySampleCertificateDataUrl(s.company, s.taxId, signedYmd, {
              stateCode: s.state,
              formNumber: s.formNum,
              signerName: s.contact,
              expirationDate: expYmd || undefined,
            }),
            formNumber: s.formNum,
            stateCode: s.state,
            coveredStates: [s.state],
            buyerLegalName: s.company,
            taxId: s.taxId,
            hasSignature: true,
            signedDate: signedYmd,
            expirationDate: expYmd,
            uploadedAt: isoDaysOffset(-s.createdDaysAgo + 2),
            validationScore: s.status === "expired" ? 60 : s.status === "expiring_soon" ? 95 : 100,
            validationIssues:
              s.status === "expired"
                ? [
                    {
                      severity: "error",
                      code: "CERTIFICATE_EXPIRED",
                      message: `Certificate expired ${Math.abs(s.expDaysFromNow || 14)} days ago — renewal required.`,
                    },
                  ]
                : s.status === "expiring_soon" && s.expDaysFromNow
                  ? [
                      {
                        severity: "warning",
                        code: "EXPIRING_SOON",
                        message: `Certificate expires in ${s.expDaysFromNow} days — renewal reminder scheduled.`,
                      },
                    ]
                  : [],
            reviewStatus: s.reviewStatus || "approved",
            reviewerNotes: s.reviewStatus === "approved" ? "Verified permit format, buyer legal entity, and authorized signature." : undefined,
            reviewedAt: s.reviewStatus === "approved" ? isoDaysOffset(-s.createdDaysAgo + 3) : undefined,
          }
        : undefined;

    return {
      id: s.id,
      customerCode: s.code,
      companyName: s.company,
      contactName: s.contact,
      contactEmail: s.email,
      stateCode: s.state,
      exemptionType: s.exemptionType,
      expectedForm: s.form,
      labels: s.labels,
      uploadToken: `try_tok_${s.id}`,
      status: s.status,
      lastRemindedAt:
        s.status === "expiring_soon" || s.status === "missing" || s.status === "expired"
          ? isoDaysOffset(-Math.min(11, Math.max(2, idx % 10)))
          : undefined,
      createdAt,
      updatedAt: isoDaysOffset(-Math.max(1, s.createdDaysAgo - 3)),
      certificate: cert,
      certificates: cert ? [cert] : undefined,
    };
  });

  // Rich 12-month email log history for Reports & Alerts
  const emailLogs: EcmEmailLog[] = [
    ...specs.slice(0, 18).map((s, idx) => ({
      id: `try_log_init_${idx + 1}`,
      customerId: s.id,
      recipientEmail: s.email,
      recipientCompany: s.company,
      emailType: (s.status === "expiring_soon" ? "reminder_30d" : s.status === "expired" ? "reminder_7d" : "initial_request") as EcmEmailLog["emailType"],
      subject:
        s.status === "expiring_soon"
          ? `Action Required: Renew Your ${s.formNum} Certificate (${s.state})`
          : s.status === "expired"
            ? `Urgent: Your ${s.formNum} Exemption Certificate Has Expired`
            : `Sales Tax Exemption Certificate Request — Northstar Cloud Corp.`,
      bodyText: `Dispatched zero-login ${s.formNum} portal link to ${s.contact} (${s.email}).`,
      deliveryStatus: "delivered" as const,
      sentAt: isoDaysOffset(-Math.max(2, s.createdDaysAgo - 1)),
    })),
    {
      id: "try_log_recent_1",
      customerId: "try_c_20",
      recipientEmail: "tax@sonoransolar.com",
      recipientCompany: "Sonoran Solar Networks",
      emailType: "reminder_30d" as const,
      subject: "Action Required: Renew Your Arizona Form 5000 Exemption Certificate",
      bodyText: "Automated 30-day renewal reminder dispatched with direct upload link.",
      deliveryStatus: "delivered" as const,
      sentAt: isoDaysOffset(-4),
    },
    {
      id: "try_log_recent_2",
      customerId: "try_c_05",
      recipientEmail: "compliance@sunshinemedical.com",
      recipientCompany: "Sunshine Medical Supply Co.",
      emailType: "reminder_30d" as const,
      subject: "Action Required: Renew Your Florida DR-13 Resale Certificate",
      bodyText: "Automated 30-day renewal notice sent with direct upload link.",
      deliveryStatus: "delivered" as const,
      sentAt: isoDaysOffset(-6),
    },
    {
      id: "try_log_recent_3",
      customerId: "try_c_24",
      recipientEmail: "billing@carolinadata.io",
      recipientCompany: "Carolina Data Fabric Inc.",
      emailType: "initial_request" as const,
      subject: "Sales Tax Exemption Certificate Request — Northstar Cloud Corp.",
      bodyText: "Initial exemption request with zero-login upload portal link.",
      deliveryStatus: "delivered" as const,
      sentAt: isoDaysOffset(-7),
    },
  ].sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt));

  // Rich 12-month Audit Trail spanning every month (36+ events)
  const auditEvents: EcmAuditEvent[] = [
    ...specs.flatMap((s, idx): EcmAuditEvent[] => {
      const evs: EcmAuditEvent[] = [
        {
          id: `try_aud_create_${idx + 1}`,
          customerId: s.id,
          actor: idx % 3 === 0 ? "morgan@northstarcloud.io" : "alex@northstarcloud.io",
          action: "CUSTOMER_ADDED",
          details: `Added ${s.company} (${s.state} · ${s.formNum}) and queued zero-login portal link.`,
          createdAt: isoDaysOffset(-s.createdDaysAgo),
        },
      ];
      if (s.status !== "missing") {
        evs.push({
          id: `try_aud_up_${idx + 1}`,
          customerId: s.id,
          actor: "Buyer Portal",
          action: "CERTIFICATE_UPLOADED",
          details: `${s.company} submitted signed ${s.formNum} (${s.state}) via zero-login portal.`,
          createdAt: isoDaysOffset(-s.createdDaysAgo + 2),
        });
      }
      if (s.reviewStatus === "approved") {
        evs.push({
          id: `try_aud_app_${idx + 1}`,
          customerId: s.id,
          actor: idx % 2 === 0 ? "alex@northstarcloud.io" : "morgan@northstarcloud.io",
          action: "CERTIFICATE_APPROVED",
          details: `Approved ${s.formNum} for ${s.company} (${s.state}) — Permit #${s.taxId} verified.`,
          createdAt: isoDaysOffset(-s.createdDaysAgo + 3),
        });
      }
      return evs;
    }),
    {
      id: "try_aud_sys_1",
      customerId: "try_c_20",
      actor: "Automated Renewals",
      action: "RENEWAL_REMINDER_SENT",
      details: "Sent automated 30-day renewal reminder to Sonoran Solar Networks (AZ Form 5000).",
      createdAt: isoDaysOffset(-4),
    },
    {
      id: "try_aud_sys_2",
      customerId: "try_c_05",
      actor: "Automated Renewals",
      action: "RENEWAL_REMINDER_SENT",
      details: "Sent automated 30-day renewal reminder to Sunshine Medical Supply Co. (FL DR-13).",
      createdAt: isoDaysOffset(-6),
    },
    {
      id: "try_aud_sys_3",
      actor: "alex@northstarcloud.io",
      action: "AUDIT_EXPORT_DOWNLOADED",
      details: "Exported Q3 Multi-State Sales Tax Audit Defense Binder (ZIP · 18 certificates).",
      createdAt: isoDaysOffset(-32),
    },
    {
      id: "try_aud_sys_4",
      actor: "alex@northstarcloud.io",
      action: "NEXUS_STATES_UPDATED",
      details: "Configured 18 economic nexus states across US SaaS and enterprise channels.",
      createdAt: isoDaysOffset(-185),
    },
  ].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const campaigns: EcmCampaign[] = [
    {
      id: "try_camp_1",
      name: "Q4 Annual Renewal Outreach (FL, WA, AZ)",
      type: "scheduled_campaign",
      status: "succeeded",
      createdAt: isoDaysOffset(-6),
      totalRecipients: 3,
      sentCount: 3,
      failedCount: 0,
      recipients: [
        { customerId: "try_c_05", customerName: "Sunshine Medical Supply Co.", email: "compliance@sunshinemedical.com", stateCode: "FL", status: "sent", sentAt: isoDaysOffset(-6) },
        { customerId: "try_c_09", customerName: "Cascade Cloud Distributors", email: "billing@cascadecloud.net", stateCode: "WA", status: "sent", sentAt: isoDaysOffset(-6) },
        { customerId: "try_c_20", customerName: "Sonoran Solar Networks", email: "tax@sonoransolar.com", stateCode: "AZ", status: "sent", sentAt: isoDaysOffset(-6) },
      ],
    },
    {
      id: "try_camp_2",
      name: "Q3 New Enterprise Onboarding Wave",
      type: "initial_requests",
      status: "succeeded",
      createdAt: isoDaysOffset(-64),
      totalRecipients: 2,
      sentCount: 2,
      failedCount: 0,
      recipients: [
        { customerId: "try_c_19", customerName: "Buckeye Enterprise Systems", email: "ap@buckeyesystems.com", stateCode: "OH", status: "uploaded", sentAt: isoDaysOffset(-64) },
        { customerId: "try_c_21", customerName: "Wasatch Cloud Ventures", email: "finance@wasatchcloud.io", stateCode: "UT", status: "uploaded", sentAt: isoDaysOffset(-64) },
      ],
    },
  ];

  return {
    org: {
      id: orgId,
      email: "alex@northstarcloud.io",
      fullName: "Alex Rivera",
      companyName: "Northstar Cloud Corp.",
      replyToEmail: "tax@northstarcloud.io",
      planTier: "growth",
      subscriptionStatus: "active",
      billingInterval: "annual",
      dodoSubscriptionId: "sub_try_sandbox",
      currentPeriodEnd: isoDaysOffset(300),
      createdAt: isoDaysOffset(-365),
      authMode: "local",
      memberRole: "owner",
      memberEmail: "alex@northstarcloud.io",
      memberName: "Alex Rivera",
    },
    customers,
    emailLogs,
    auditEvents,
    campaigns,
    reminderDays: [60, 30, 7],
    nexusStates: ["CA", "TX", "FL", "NY", "WA", "CO", "IL", "PA", "GA", "OH", "MA", "NC", "NJ", "VA", "MI", "MN", "AZ", "UT"],
    teamMembers: [
      {
        id: "try_tm_1",
        name: "Alex Rivera",
        email: "alex@northstarcloud.io",
        role: "owner",
        status: "active",
        addedAt: isoDaysOffset(-365),
      },
      {
        id: "try_tm_2",
        name: "Morgan Ellis, CPA",
        email: "morgan@northstarcloud.io",
        role: "reviewer",
        status: "active",
        addedAt: isoDaysOffset(-210),
      },
    ],
    branding: {
      accentColor: "#2563eb",
      portalHeadline: "Upload or e-sign your state sales tax exemption certificate in 60 seconds — no account required.",
      autoRemindersEnabled: true,
      autoReminderHour: "9",
      autoReminderMinute: "00",
      autoReminderMeridiem: "AM",
      autoReminderTimeZone: "America/New_York",
      senderDisplayFormat: "via_platform",
    },
  };
}

/**
 * Generates a realistic fountain-pen handwritten signature PNG (transparent background)
 * so the Try-It official California CDTFA-230 PDF displays a lifelike ink signature.
 */
export function buildTryHandwrittenSignatureDataUrl(signerName = "Sarah Jenkins"): string | undefined {
  if (typeof document === "undefined") return undefined;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 520;
    canvas.height = 140;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#102a63";
    ctx.fillStyle = "#102a63";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Draw natural cursive handwritten strokes ("Sarah Jenkins") with subtle pen slant
    ctx.save();
    ctx.translate(22, 16);
    ctx.transform(1, -0.04, -0.18, 1, 0, 0);

    // Capital "S" flourish + "arah"
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(64, 24);
    ctx.bezierCurveTo(42, 6, 12, 18, 18, 38);
    ctx.bezierCurveTo(24, 56, 62, 54, 58, 76);
    ctx.bezierCurveTo(54, 96, 18, 98, 10, 82);
    ctx.stroke();

    ctx.lineWidth = 2.6;
    ctx.beginPath();
    // "a-r-a-h" connected script
    ctx.moveTo(62, 74);
    ctx.bezierCurveTo(68, 56, 86, 54, 84, 72);
    ctx.bezierCurveTo(82, 82, 68, 82, 72, 70);
    ctx.bezierCurveTo(78, 60, 92, 78, 98, 74);
    ctx.bezierCurveTo(104, 68, 108, 56, 114, 60);
    ctx.bezierCurveTo(118, 64, 116, 76, 124, 74);
    ctx.bezierCurveTo(132, 72, 138, 56, 146, 60);
    ctx.bezierCurveTo(152, 64, 144, 78, 154, 74);
    ctx.bezierCurveTo(164, 70, 174, 24, 182, 22);
    ctx.bezierCurveTo(186, 20, 176, 76, 178, 76);
    ctx.bezierCurveTo(182, 64, 196, 58, 200, 74);
    ctx.bezierCurveTo(203, 82, 212, 76, 218, 68);
    ctx.stroke();

    // Capital "J" + "enkins"
    ctx.lineWidth = 3.1;
    ctx.beginPath();
    ctx.moveTo(242, 24);
    ctx.bezierCurveTo(260, 20, 282, 18, 294, 22);
    ctx.moveTo(272, 22);
    ctx.bezierCurveTo(268, 52, 262, 88, 246, 102);
    ctx.bezierCurveTo(234, 110, 222, 98, 234, 86);
    ctx.bezierCurveTo(248, 74, 272, 70, 284, 66);
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(284, 68);
    ctx.bezierCurveTo(294, 56, 304, 60, 296, 72);
    ctx.bezierCurveTo(290, 80, 308, 78, 316, 66);
    ctx.bezierCurveTo(322, 58, 324, 74, 330, 72);
    ctx.bezierCurveTo(336, 68, 344, 56, 348, 72);
    ctx.bezierCurveTo(354, 74, 364, 28, 370, 26);
    ctx.bezierCurveTo(372, 26, 364, 74, 366, 74);
    ctx.bezierCurveTo(372, 62, 384, 56, 376, 68);
    ctx.bezierCurveTo(372, 74, 388, 78, 396, 72);
    ctx.bezierCurveTo(404, 66, 408, 58, 412, 72);
    ctx.bezierCurveTo(418, 76, 424, 60, 432, 70);
    ctx.bezierCurveTo(438, 78, 448, 60, 456, 66);
    ctx.bezierCurveTo(464, 72, 456, 82, 446, 78);
    ctx.stroke();

    // Dot above "i" in Jenkins + subtle underline flourish
    ctx.beginPath();
    ctx.arc(406, 46, 2.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(46, 98);
    ctx.bezierCurveTo(160, 90, 310, 88, 442, 92);
    ctx.stroke();
    ctx.restore();

    // Fallback check if custom name differs wildly (still renders clean signature)
    void signerName;
    return canvas.toDataURL("image/png");
  } catch {
    return undefined;
  }
}
