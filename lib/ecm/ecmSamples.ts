import { EcmCustomer, EcmWorkspaceState } from "@/lib/ecm/ecmTypes";
import { randomId, writeOrgWorkspace } from "@/lib/ecm/ecmSession";

export function loadSampleB2BAccounts(ws: EcmWorkspaceState): EcmWorkspaceState {
  const now = new Date();
  const fmt = (offsetDays: number) =>
    new Date(now.getTime() + offsetDays * 86400000).toISOString().slice(0, 10);
  const nowIso = now.toISOString();

  const samples: EcmCustomer[] = [
    {
      id: randomId("cust"),
      companyName: "Pacific Cloud Systems Inc.",
      contactName: "AP Operations",
      contactEmail: "ap@pacificcloud.example.com",
      stateCode: "CA",
      exemptionType: "ca_direct_pay_5m",
      expectedForm: "CDTFA-400-DP (Direct-Pay Permit)",
      uploadToken: randomId("req"),
      status: "valid",
      createdAt: nowIso,
      updatedAt: nowIso,
      certificate: {
        id: randomId("cert"),
        customerId: "",
        fileName: "PacificCloud_CDTFA-400-DP_2027.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 142800,
        formNumber: "CDTFA-400-DP",
        buyerLegalName: "Pacific Cloud Systems Inc.",
        stateCode: "CA",
        taxId: "CA-DEMO-230D-01",
        hasSignature: true,
        signedDate: fmt(-18),
        expirationDate: "2028-12-31",
        validationScore: 100,
        validationIssues: [],
        reviewStatus: "approved",
        reviewedAt: nowIso,
        uploadedAt: nowIso,
      },
    },
    {
      id: randomId("cust"),
      companyName: "Front Range Analytics Corp",
      contactName: "Tax Desk",
      contactEmail: "tax@frontrange.example.com",
      stateCode: "CO",
      exemptionType: "co_negotiated_msa",
      expectedForm: "Executed Enterprise MSA (HB 26-1223)",
      uploadToken: randomId("req"),
      status: "pending_review",
      createdAt: nowIso,
      updatedAt: nowIso,
      certificate: {
        id: randomId("cert"),
        customerId: "",
        fileName: "FrontRange_Signed_Enterprise_MSA.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 318400,
        formNumber: "Signed Enterprise MSA",
        buyerLegalName: "Front Range Analytics Corp",
        stateCode: "CO",
        taxId: "CO-MSA-DEMO-02",
        hasSignature: true,
        signedDate: fmt(-5),
        expirationDate: "2027-12-31",
        validationScore: 100,
        validationIssues: [],
        reviewStatus: "pending_review",
        uploadedAt: nowIso,
      },
    },
    {
      id: randomId("cust"),
      companyName: "Sunshine Managed IT LLC",
      contactName: "Billing Team",
      contactEmail: "billing@sunshinemsp.example.com",
      stateCode: "FL",
      exemptionType: "resale",
      expectedForm: "Form DR-13 (Annual Resale)",
      uploadToken: randomId("req"),
      status: "expiring_soon",
      createdAt: nowIso,
      updatedAt: nowIso,
      certificate: {
        id: randomId("cert"),
        customerId: "",
        fileName: "SunshineMSP_FL_DR13_2026.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 96400,
        formNumber: "DR-13",
        buyerLegalName: "Sunshine Managed IT LLC",
        stateCode: "FL",
        taxId: "FL-DEMO-DR13-03",
        hasSignature: true,
        signedDate: fmt(-90),
        expirationDate: fmt(24),
        validationScore: 95,
        validationIssues: [
          {
            severity: "warning",
            code: "EXPIRING_SOON",
            message: `Certificate expires in 24 day(s) (${fmt(24)}) — queue automated renewal outreach.`,
          },
        ],
        reviewStatus: "approved",
        reviewedAt: nowIso,
        uploadedAt: nowIso,
      },
    },
    {
      id: randomId("cust"),
      companyName: "Bay BioLabs R&D Inc.",
      contactName: "Finance Controller",
      contactEmail: "finance@baybiolabs.example.com",
      stateCode: "CA",
      exemptionType: "ca_rd_partial",
      expectedForm: "CDTFA-230-M (Reg. 1525.4)",
      uploadToken: randomId("req"),
      status: "needs_fix",
      createdAt: nowIso,
      updatedAt: nowIso,
      certificate: {
        id: randomId("cert"),
        customerId: "",
        fileName: "BayBioLabs_CDTFA-230-M_unsigned.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 112000,
        formNumber: "CDTFA-230-M",
        buyerLegalName: "Bay BioLabs R&D Inc.",
        stateCode: "CA",
        taxId: "CA-DEMO-230M-04",
        hasSignature: false,
        signedDate: "",
        expirationDate: "2028-06-30",
        validationScore: 55,
        validationIssues: [
          {
            severity: "error",
            code: "MISSING_SIGNATURE",
            message: "Authorized buyer signature is missing — state auditors automatically disallow unsigned certificates.",
          },
          {
            severity: "warning",
            code: "MISSING_SIGNED_DATE",
            message: "Execution / signed date was not provided.",
          },
        ],
        reviewStatus: "pending_review",
        uploadedAt: nowIso,
      },
    },
    {
      id: randomId("cust"),
      companyName: "Hudson Valley Health Network",
      contactName: "Accounts Payable",
      contactEmail: "ap@hudsonhealth.example.org",
      stateCode: "NY",
      exemptionType: "nonprofit",
      expectedForm: "Form ST-119.1 (Exempt Org)",
      uploadToken: randomId("req"),
      status: "missing",
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: randomId("cust"),
      companyName: "Lone Star Wholesale Distributors",
      contactName: "Tax Operations",
      contactEmail: "tax@lonestarwholesale.example.com",
      stateCode: "TX",
      exemptionType: "resale",
      expectedForm: "Form 01-339 (TX Resale)",
      uploadToken: randomId("req"),
      status: "expired",
      createdAt: nowIso,
      updatedAt: nowIso,
      certificate: {
        id: randomId("cert"),
        customerId: "",
        fileName: "LoneStar_TX_01-339_2025.pdf",
        mimeType: "application/pdf",
        fileSizeBytes: 88200,
        formNumber: "01-339",
        buyerLegalName: "Lone Star Wholesale Distributors",
        stateCode: "TX",
        taxId: "TX-DEMO-01339-06",
        hasSignature: true,
        signedDate: fmt(-390),
        expirationDate: fmt(-19),
        validationScore: 60,
        validationIssues: [
          {
            severity: "error",
            code: "CERTIFICATE_EXPIRED",
            message: `Certificate expired 19 day(s) ago on ${fmt(-19)}.`,
          },
        ],
        reviewStatus: "approved",
        reviewedAt: nowIso,
        uploadedAt: nowIso,
      },
    },
  ];

  const existingKeys = new Set(
    ws.customers.map((c) => (c.contactEmail || c.companyName || "").trim().toLowerCase()).filter(Boolean)
  );
  const deduped = samples.filter((s) => {
    const key = (s.contactEmail || s.companyName || "").trim().toLowerCase();
    return !key || !existingKeys.has(key);
  });

  if (deduped.length === 0) {
    return ws;
  }

  const linked = deduped.map((s) =>
    s.certificate ? { ...s, certificate: { ...s.certificate, customerId: s.id } } : s
  );

  const updatedWs: EcmWorkspaceState = {
    ...ws,
    customers: [...linked, ...ws.customers],
    auditEvents: [
      {
        id: randomId("aud"),
        actor: ws.org.email,
        action: "SAMPLE_DATASET_LOADED",
        details: `Loaded ${linked.length} sample B2B account${linked.length === 1 ? "" : "s"} (CA SB 122, CO HB 26-1223, FL, NY, TX) covering all compliance states.`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  writeOrgWorkspace(updatedWs);
  return updatedWs;
}
