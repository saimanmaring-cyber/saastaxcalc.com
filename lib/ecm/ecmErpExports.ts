import { buildCleanCsv } from "@/lib/ecm/ecmExport";
import { EcmCustomer, getCustomerAllStates, getCustomerCertificates } from "@/lib/ecm/ecmTypes";
import { computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";

function triggerTextDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function escapeXml(value: string): string {
  return (value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function downloadQuickBooksCustomersCsv(customers: EcmCustomer[]) {
  const headers = [
    "Name",
    "Company",
    "Email",
    "Taxable",
    "Resale Number",
    "Exemption Status",
    "States",
    "Expiration Date",
  ];
  const rows = customers.map((c) => {
    const status = computeLiveCustomerStatus(c);
    const cert = getCustomerCertificates(c)[0];
    return [
      c.companyName,
      c.companyName,
      c.contactEmail,
      status === "valid" ? "N" : "Y",
      cert?.taxId || cert?.formNumber || "",
      status,
      getCustomerAllStates(c).join("|"),
      cert?.expirationDate || "Blanket",
    ];
  });
  const csv = buildCleanCsv(headers, rows);
  triggerTextDownload(
    `quickbooks-tax-exemptions-${new Date().toISOString().slice(0, 10)}.csv`,
    csv,
    "text/csv;charset=utf-8"
  );
}

export function downloadNetSuiteEntitiesCsv(customers: EcmCustomer[]) {
  const headers = [
    "ExternalId",
    "CompanyName",
    "Email",
    "Taxable",
    "ResaleNumber",
    "ExemptionCertificateStatus",
    "CoveredStates",
    "CertificateExpiration",
  ];
  const rows = customers.map((c) => {
    const status = computeLiveCustomerStatus(c);
    const cert = getCustomerCertificates(c)[0];
    return [
      c.id,
      c.companyName,
      c.contactEmail,
      status === "valid" ? "No" : "Yes",
      cert?.taxId || cert?.formNumber || "",
      status,
      getCustomerAllStates(c).join(";"),
      cert?.expirationDate || "",
    ];
  });
  const csv = buildCleanCsv(headers, rows);
  triggerTextDownload(
    `netsuite-tax-exemptions-${new Date().toISOString().slice(0, 10)}.csv`,
    csv,
    "text/csv;charset=utf-8"
  );
}

export function downloadTallyLedgersXml(customers: EcmCustomer[]) {
  const ledgers = customers
    .map((c) => {
      const status = computeLiveCustomerStatus(c);
      const cert = getCustomerCertificates(c)[0];
      const regType = status === "valid" ? "Exempt" : "Regular";
      return `        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <LEDGER NAME="${escapeXml(c.companyName)}" ACTION="Alter">
            <NAME>${escapeXml(c.companyName)}</NAME>
            <PARENT>Sundry Debtors</PARENT>
            <EMAIL>${escapeXml(c.contactEmail)}</EMAIL>
            <GSTREGISTRATIONTYPE>${regType}</GSTREGISTRATIONTYPE>
            <PARTYGSTIN>${escapeXml(cert?.taxId || "")}</PARTYGSTIN>
            <NARRATION>${escapeXml(`SaaSTaxCalc Status: ${status} | Form: ${cert?.formNumber || "None"} | States: ${getCustomerAllStates(c).join(",")}`)}</NARRATION>
          </LEDGER>
        </TALLYMESSAGE>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER>
    <TALLYREQUEST>Import Data</TALLYREQUEST>
  </HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
      </REQUESTDESC>
      <REQUESTDATA>
${ledgers}
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

  triggerTextDownload(
    `tallyprime-tax-exemptions-${new Date().toISOString().slice(0, 10)}.xml`,
    xml,
    "application/xml;charset=utf-8"
  );
}
