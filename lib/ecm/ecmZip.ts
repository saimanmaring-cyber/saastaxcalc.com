// Pure-TypeScript zero-dependency ZIP archive generator (PKZIP store method + CRC32)
// Produces real, standard .zip files directly in the browser for 1-click Audit Exports,
// bundling a Google Sheets / Excel (.xlsx) workbook, clean UTF-8 CSVs, and certificate files.

import {
  EcmAuditEvent,
  EcmCustomer,
  EcmEmailLog,
  EcmUserAccount,
  EXEMPTION_TYPE_LABELS,
  ALL_US_STATES_51,
  EcmCertificate,
  getCustomerAllStates,
  getCustomerCertificates,
} from "@/lib/ecm/ecmTypes";
import {
  computeCertificateLiveStatus,
  computeCustomerStatusForState,
  computeLiveCustomerStatus,
} from "@/lib/ecm/ecmValidator";
import {
  buildCleanCsv,
  buildXlsxBytes,
  formatAuditActor,
  formatAuditDetails,
  formatAuditRecordSource,
  formatFriendlyDateTime,
  formatFriendlySource,
  formatFriendlyStatus,
} from "@/lib/ecm/ecmExport";

export interface ZipEntry {
  path: string;
  bytes: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeUtf8(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

export function dataUrlToBytes(dataUrl: string): Uint8Array | null {
  try {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx === -1) return null;
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export function buildZipBlob(entries: ZipEntry[]): Blob {
  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(now.getFullYear(), 1980) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encodeUtf8(entry.path);
    const data = entry.bytes;
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    localParts.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += local.length + data.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const toExactSlice = (u: Uint8Array): ArrayBuffer =>
    u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
  const blobParts: BlobPart[] = [
    ...localParts.map(toExactSlice),
    ...centralParts.map(toExactSlice),
    toExactSlice(eocd),
  ];
  return new Blob(blobParts, { type: "application/zip" });
}

function sanitizeSegment(str: string): string {
  return str.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "record";
}

export interface AuditZipFailedFile {
  customer: string;
  fileName: string;
  reason: string;
}

function fetchWithTimeout(url: string, timeoutMs = 20_000): Promise<Response> {
  const signal =
    typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  return fetch(url, signal ? { signal } : undefined);
}

async function resolveCertificateBytes(
  cert: { fileDataUrl?: string; storagePath?: string; fileName?: string },
  resolveStorageUrl?: (storagePath: string) => Promise<string | null>
): Promise<{ bytes: Uint8Array | null; reason?: string }> {
  if (cert.fileDataUrl && cert.fileDataUrl.startsWith("data:")) {
    const decoded = dataUrlToBytes(cert.fileDataUrl);
    if (decoded && decoded.length > 0) return { bytes: decoded };
  }
  if (cert.fileDataUrl && (/^https?:\/\//i.test(cert.fileDataUrl) || cert.fileDataUrl.startsWith("/"))) {
    try {
      const res = await fetchWithTimeout(cert.fileDataUrl);
      if (res.ok) {
        const buf = new Uint8Array(await res.arrayBuffer());
        if (buf.length > 0) return { bytes: buf };
      }
    } catch {
      // Fall through to storagePath refresh if available
    }
  }
  if (cert.storagePath && resolveStorageUrl) {
    try {
      const freshUrl = await resolveStorageUrl(cert.storagePath);
      if (freshUrl) {
        const res = await fetchWithTimeout(freshUrl);
        if (res.ok) {
          const buf = new Uint8Array(await res.arrayBuffer());
          if (buf.length > 0) return { bytes: buf };
        }
        return { bytes: null, reason: `HTTP ${res.status} fetching storage file` };
      }
      return { bytes: null, reason: "Could not obtain signed download link" };
    } catch {
      return { bytes: null, reason: "Network error or timeout fetching storage file" };
    }
  }
  if (cert.fileDataUrl || cert.storagePath) {
    return { bytes: null, reason: "Certificate file could not be downloaded" };
  }
  return { bytes: null, reason: "No binary file attached" };
}

export async function generateAuditZip(
  org: EcmUserAccount,
  customers: EcmCustomer[],
  stateFilter: string = "ALL",
  auditEvents: EcmAuditEvent[] = [],
  emailLogs: EcmEmailLog[] = [],
  resolveStorageUrl?: (storagePath: string) => Promise<string | null>
): Promise<{ blob: Blob; filename: string; fileCount: number; certCount: number; failedFiles: AuditZipFailedFile[] }> {
  const scopeUpper = stateFilter.toUpperCase();
  const filtered =
    stateFilter === "ALL"
      ? customers
      : customers.filter((c) => getCustomerAllStates(c).includes(scopeUpper));

  const entries: ZipEntry[] = [];
  const usedZipPaths = new Set<string>();
  const uniqueZipPath = (rawPath: string): string => {
    if (!usedZipPaths.has(rawPath.toLowerCase())) {
      usedZipPaths.add(rawPath.toLowerCase());
      return rawPath;
    }
    const dotIdx = rawPath.lastIndexOf(".");
    const stem = dotIdx > 0 ? rawPath.slice(0, dotIdx) : rawPath;
    const ext = dotIdx > 0 ? rawPath.slice(dotIdx) : "";
    let n = 2;
    let candidate = `${stem}_${n}${ext}`;
    while (usedZipPaths.has(candidate.toLowerCase())) {
      n++;
      candidate = `${stem}_${n}${ext}`;
    }
    usedZipPaths.add(candidate.toLowerCase());
    return candidate;
  };
  const customerHeaders = [
    "Customer Code",
    "Company Name",
    "Contact Email",
    "Primary State",
    "Covered States",
    "Exemption Type",
    "Compliance Status",
    "Form Number",
    "Tax ID / Permit No.",
    "Signed",
    "Signed Date",
    "Expiration Date",
    "Validation Score",
    "Certificate File",
  ];
  const customerRows: (string | number)[][] = [];

  let certCount = 0;
  const failedFiles: AuditZipFailedFile[] = [];
  const certBytesCache = new Map<string, { bytes: Uint8Array | null; reason?: string }>();

  const isSingleState = scopeUpper !== "ALL";
  const getScopedCertsForCustomer = (c: EcmCustomer) => {
    const allCerts = getCustomerCertificates(c);
    if (!isSingleState) return allCerts;
    return allCerts.filter((cert) => {
      const certStates =
        cert.coveredStates && cert.coveredStates.length > 0
          ? cert.coveredStates.map((s) => s.toUpperCase())
          : [(cert.stateCode || c.stateCode).toUpperCase()];
      return certStates.includes(scopeUpper);
    });
  };

  // Pre-fetch only in-scope storage-hosted / URL certificate files in parallel batches of 6
  const certsToResolve: Array<{ key: string; cert: { fileDataUrl?: string; storagePath?: string; fileName?: string } }> = [];
  for (const c of filtered) {
    const scopedCerts = getScopedCertsForCustomer(c);
    for (const cert of scopedCerts) {
      const key = cert.id || `${c.id}_${cert.fileName || "cert"}`;
      if (!certBytesCache.has(key) && !certsToResolve.some((x) => x.key === key)) {
        certsToResolve.push({ key, cert });
      }
    }
  }
  const BATCH_CONCURRENCY = 6;
  for (let i = 0; i < certsToResolve.length; i += BATCH_CONCURRENCY) {
    const batch = certsToResolve.slice(i, i + BATCH_CONCURRENCY);
    const resolved = await Promise.all(
      batch.map(async (item) => ({
        key: item.key,
        result: await resolveCertificateBytes(item.cert, resolveStorageUrl),
      }))
    );
    for (const r of resolved) certBytesCache.set(r.key, r.result);
  }

  for (const c of filtered) {
    const scopedStatus = isSingleState
      ? computeCustomerStatusForState(c, scopeUpper)
      : computeLiveCustomerStatus(c);
    const allStates = getCustomerAllStates(c);
    const matchingCerts = getScopedCertsForCustomer(c);

    if (matchingCerts.length === 0) {
      customerRows.push([
        c.customerCode || "",
        c.companyName,
        c.contactEmail,
        isSingleState ? scopeUpper : c.stateCode,
        isSingleState ? scopeUpper : allStates.join(", "),
        EXEMPTION_TYPE_LABELS[c.exemptionType]?.label || c.exemptionType,
        formatFriendlyStatus(isSingleState ? "missing" : scopedStatus),
        c.expectedForm || "",
        "",
        "No",
        "",
        "",
        0,
        "Missing Certificate",
      ]);
      continue;
    }

    for (const cert of matchingCerts) {
      const certStates =
        cert.coveredStates && cert.coveredStates.length > 0
          ? cert.coveredStates.map((s) => s.toUpperCase())
          : [(cert.stateCode || c.stateCode).toUpperCase()];
      const targetStates = isSingleState
        ? [scopeUpper]
        : certStates.length > 0
          ? certStates
          : allStates;
      const certPaths: string[] = [];

      const extMatch = (cert.fileName || "").match(/\.([a-zA-Z0-9]+)$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : "txt";
      const expiryTag = sanitizeSegment(cert.expirationDate || "Blanket");

      const cacheKey = cert.id || `${c.id}_${cert.fileName || "cert"}`;
      const resolved = certBytesCache.get(cacheKey);
      let bytes = resolved?.bytes || null;
      let isFallbackRecord = false;
      if (!bytes) {
        isFallbackRecord = true;
        if (cert.fileDataUrl || cert.storagePath) {
          failedFiles.push({
            customer: c.companyName,
            fileName: cert.fileName || `${cert.formNumber || "Certificate"}.${ext}`,
            reason: resolved?.reason || "File download failed",
          });
        }
        bytes = encodeUtf8(
          [
            `EXEMPTION CERTIFICATE RECORD`,
            `Organization: ${org.companyName}`,
            `Customer: ${c.companyName} (${c.contactEmail})`,
            `Covered States: ${certStates.join(", ")}`,
            `Form: ${cert.formNumber}`,
            `Tax ID: ${cert.taxId}`,
            `Signed: ${cert.hasSignature ? "Yes" : "No"} (${cert.signedDate || "N/A"})`,
            `Expiration: ${cert.expirationDate || "Blanket (No Fixed Expiry)"}`,
            `Review Status: ${cert.reviewStatus}`,
            `Validation Score: ${cert.validationScore}/100`,
            `Original Filename: ${cert.fileName}`,
            ...(resolved?.reason ? [`Note: Original file unavailable (${resolved.reason})`] : []),
          ].join("\r\n")
        );
      }
      const outExt = isFallbackRecord ? "txt" : ext;
      const suffix = isFallbackRecord ? "_Record" : "";
      for (const st of targetStates) {
        const relPath = uniqueZipPath(
          `certificates/${st}/${sanitizeSegment(c.companyName)}_${sanitizeSegment(
            cert.formNumber || "Cert"
          )}_${expiryTag}${suffix}.${outExt}`
        );
        entries.push({ path: relPath, bytes });
        certPaths.push(relPath);
        certCount++;
      }

      customerRows.push([
        c.customerCode || "",
        c.companyName,
        c.contactEmail,
        isSingleState ? scopeUpper : c.stateCode,
        certStates.join(", "),
        EXEMPTION_TYPE_LABELS[c.exemptionType]?.label || c.exemptionType,
        formatFriendlyStatus(computeCertificateLiveStatus(cert)),
        cert.formNumber || c.expectedForm || "",
        cert.taxId || "",
        cert.hasSignature ? "Yes" : "No",
        cert.signedDate || "",
        cert.expirationDate || "Blanket (No Expiry)",
        cert.validationScore,
        certPaths.join("; "),
      ]);
    }
  }

  const nowIso = new Date().toISOString();
  const statusInScope = (c: EcmCustomer) =>
    isSingleState ? computeCustomerStatusForState(c, scopeUpper) : computeLiveCustomerStatus(c);
  const validCount = filtered.filter((c) => statusInScope(c) === "valid").length;
  const missingCount = filtered.filter((c) => statusInScope(c) === "missing").length;
  const actionCount = filtered.length - validCount;

  // Strictly isolate audit events and email logs to in-scope customers when exporting a single-state ZIP
  const inScopeIds = new Set(filtered.map((c) => c.id));
  const inScopeEmails = new Set(
    filtered.map((c) => (c.contactEmail || "").trim().toLowerCase()).filter(Boolean)
  );
  const inScopeCompanies = new Set(
    filtered.map((c) => (c.companyName || "").trim().toLowerCase()).filter(Boolean)
  );

  const scopedAuditEvents = isSingleState
    ? auditEvents.filter((ev) => {
        if (ev.customerId) return inScopeIds.has(ev.customerId);
        const detLower = (ev.details || "").toLowerCase();
        for (const comp of inScopeCompanies) {
          if (comp.length >= 3 && detLower.includes(comp)) return true;
        }
        const stateTokenRe = new RegExp(`\\(${scopeUpper}\\)|\\b${scopeUpper}\\b`, "i");
        return (
          (ev.action === "EXPORT_AUDIT_ZIP" || ev.action === "SETTINGS_UPDATED") &&
          stateTokenRe.test(ev.details || "")
        );
      })
    : auditEvents;

  const scopedEmailLogs = isSingleState
    ? emailLogs.filter((l) => {
        if (l.customerId) return inScopeIds.has(l.customerId);
        const recEmail = (l.recipientEmail || "").trim().toLowerCase();
        const recComp = (l.recipientCompany || "").trim().toLowerCase();
        return (recEmail && inScopeEmails.has(recEmail)) || (recComp && inScopeCompanies.has(recComp));
      })
    : emailLogs;

  const auditHeaders = ["Date & Time", "Action", "Team Member", "Details", "Record Source"];
  const auditRows = scopedAuditEvents.map((ev) => [
    formatFriendlyDateTime(ev.createdAt),
    ev.action
      .toLowerCase()
      .split("_")
      .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
      .join(" "),
    formatAuditActor(ev.actor),
    formatAuditDetails(ev.action, ev.details),
    formatAuditRecordSource(ev),
  ]);

  const emailHeaders = ["Date & Time", "Recipient Company", "Recipient Email", "Source", "Status", "Subject"];
  const emailRows = scopedEmailLogs.map((l) => [
    formatFriendlyDateTime(l.scheduledAt || l.sentAt),
    l.recipientCompany,
    l.recipientEmail,
    formatFriendlySource(l.source),
    l.deliveryStatus === "sent" ? "Sent" : l.deliveryStatus === "scheduled" ? "Scheduled" : l.deliveryStatus,
    l.subject,
  ]);

  const xlsxBytes = buildXlsxBytes([
    {
      name: "Summary",
      headers: ["Report Field", "Value"],
      rows: [
        ["Organization", org.companyName || org.fullName || "Organization"],
        ["Exported On", formatFriendlyDateTime(nowIso)],
        ["Jurisdiction Scope", stateFilter === "ALL" ? "All States" : stateFilter],
        ["Total Exempt Customers", filtered.length],
        ["Valid Certificates", validCount],
        ["Missing Certificates", missingCount],
        ["Action Needed", actionCount],
        ["Certificate Files Included", certCount],
        ["Failed / Unavailable Files", failedFiles.length],
        ["Audit Trail Events", auditRows.length],
        ["Emails Logged", emailRows.length],
      ],
    },
    { name: "Exempt Customers", headers: customerHeaders, rows: customerRows },
    ...(auditRows.length > 0 ? [{ name: "Audit Trail", headers: auditHeaders, rows: auditRows }] : []),
    ...(emailRows.length > 0 ? [{ name: "Email Activity", headers: emailHeaders, rows: emailRows }] : []),
  ]);

  const summaryTxt = [
    `SAASTAXCALC.COM — AUDIT-READY EXEMPTION CERTIFICATE PACKAGE`,
    `============================================================`,
    `Exported At: ${formatFriendlyDateTime(nowIso)}`,
    `Organization: ${org.companyName} (${org.replyToEmail})`,
    `Jurisdiction Scope: ${stateFilter === "ALL" ? "All States" : stateFilter}`,
    ``,
    `SUMMARY METRICS`,
    `- Total Exempt Customers in Scope: ${filtered.length}`,
    `- Valid / Approved Certificates:   ${validCount}`,
    `- Missing Certificates:            ${missingCount}`,
    `- Action Needed (Review/Fix/Exp):  ${actionCount}`,
    `- Certificate Files Bundled:       ${certCount}`,
    `- Failed / Unavailable Files:      ${failedFiles.length}`,
    ...(failedFiles.length > 0
      ? [
          ``,
          `UNAVAILABLE CERTIFICATE FILES`,
          ...failedFiles.map((f) => `- ${f.customer} (${f.fileName}): ${f.reason}`),
        ]
      : []),
    ``,
    `CONTENTS`,
    `- 01_Audit_Workbook_GoogleSheets.xlsx: Multi-tab workbook ready for Google Sheets & Excel.`,
    `- 02_Exempt_Customers_Index.csv: Clean UTF-8 CSV index of all exempt accounts.`,
    ...(auditRows.length > 0 ? [`- 03_Audit_Trail_Log.csv: Clean UTF-8 CSV of all compliance audit events.`] : []),
    `- certificates/<STATE>/: State-sorted certificate files ready for state auditor review.`,
    ``,
    `Disclaimer: Generated for operational compliance organization. Final legal/audit sign-off`,
    `remains the responsibility of your internal controller or SALT CPA.`,
  ].join("\r\n");

  const headerEntries: ZipEntry[] = [
    { path: "00_README_Summary.txt", bytes: encodeUtf8(summaryTxt) },
    { path: "01_Audit_Workbook_GoogleSheets.xlsx", bytes: xlsxBytes },
    { path: "02_Exempt_Customers_Index.csv", bytes: encodeUtf8(buildCleanCsv(customerHeaders, customerRows)) },
  ];
  if (auditRows.length > 0) {
    headerEntries.push({
      path: "03_Audit_Trail_Log.csv",
      bytes: encodeUtf8(buildCleanCsv(auditHeaders, auditRows)),
    });
  }

  entries.unshift(...headerEntries);

  const stamp = nowIso.slice(0, 10);
  const scopeSlug = stateFilter === "ALL" ? "All-States" : sanitizeSegment(stateFilter.toUpperCase());
  const orgSlug = sanitizeSegment(org.companyName || org.fullName || "SaaSTaxCalc").slice(0, 36) || "SaaSTaxCalc";
  return {
    blob: buildZipBlob(entries),
    filename: `${orgSlug}-${scopeSlug}-Audit-Package-${stamp}.zip`,
    fileCount: entries.length,
    certCount,
    failedFiles,
  };
}


// =========================================================================
// AUDITOR-GRADE FILTERED AUDIT EXPORT (State + Period + Customers + Status)
// =========================================================================

export type AuditExportStatusFilter = "approved_only" | "all_with_cert" | "all_including_missing";

export interface FilteredAuditExportOptions {
  org: EcmUserAccount;
  customers: EcmCustomer[];
  auditEvents: EcmAuditEvent[];
  emailLogs: EcmEmailLog[];
  stateFilter: string; // "ALL" or 2-letter state code e.g. "CA"
  periodStart?: string; // YYYY-MM-DD (inclusive)
  periodEnd?: string; // YYYY-MM-DD (inclusive)
  selectedCustomerIds?: string[]; // empty or undefined = all matching customers
  statusFilter: AuditExportStatusFilter;
  includeWorkbook: boolean;
  resolveStorageUrl?: (storagePath: string) => Promise<string | null>;
}

export interface FilteredAuditExportRow {
  customer: EcmCustomer;
  cert: EcmCertificate | null;
  stateCode: string;
  archiveFilePath: string;
}

export interface FilteredAuditExportPreview {
  rows: FilteredAuditExportRow[];
  certificateCount: number;
  customerCount: number;
  activityCount: number;
  scopedEvents: EcmAuditEvent[];
  suggestedFilename: string;
}

function isCertActiveInPeriod(
  cert: EcmCertificate,
  periodStart?: string,
  periodEnd?: string
): boolean {
  const start = (periodStart || "").trim();
  const end = (periodEnd || "").trim();
  if (!start && !end) return true;

  const effectiveDate = (cert.signedDate || cert.uploadedAt || "").slice(0, 10);
  const expDate = (cert.expirationDate || "").trim().slice(0, 10);

  // If effective date is after the audit period ended, it does not cover that period
  if (end && /^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) && effectiveDate > end) {
    return false;
  }
  // If certificate expired before the audit period started, it does not cover that period
  // (Blanket certificates with empty expirationDate remain valid across the period)
  if (start && /^\d{4}-\d{2}-\d{2}$/.test(expDate) && expDate < start) {
    return false;
  }
  return true;
}

function safeFileSlug(raw: string): string {
  return (raw || "Record")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 38) || "Record";
}

export function previewFilteredAuditExport(
  opts: FilteredAuditExportOptions
): FilteredAuditExportPreview {
  const stateUpper = (opts.stateFilter || "ALL").toUpperCase();
  const hasSelectedIds = Boolean(opts.selectedCustomerIds && opts.selectedCustomerIds.length > 0);
  const selectedIdSet = new Set(opts.selectedCustomerIds || []);

  const matchedCustomers = opts.customers.filter((c) => {
    if (hasSelectedIds && !selectedIdSet.has(c.id)) return false;
    if (stateUpper !== "ALL") {
      const states = getCustomerAllStates(c);
      if (!states.includes(stateUpper)) return false;
    }
    return true;
  });

  const rows: FilteredAuditExportRow[] = [];
  const usedPaths = new Set<string>();
  const includedCustomerIds = new Set<string>();

  for (const c of matchedCustomers) {
    const allCerts = getCustomerCertificates(c);
    const matchingCerts = allCerts.filter((cert) => {
      // State filter check
      if (stateUpper !== "ALL") {
        const covered =
          cert.coveredStates && cert.coveredStates.length > 0
            ? cert.coveredStates.map((s) => s.toUpperCase())
            : [cert.stateCode.toUpperCase()];
        if (!covered.includes(stateUpper)) return false;
      }
      // Status filter check
      if (opts.statusFilter === "approved_only" && cert.reviewStatus !== "approved") {
        return false;
      }
      // Period-active check (includes blanket certificates signed before period end)
      if (!isCertActiveInPeriod(cert, opts.periodStart, opts.periodEnd)) {
        return false;
      }
      return true;
    });

    if (matchingCerts.length > 0) {
      includedCustomerIds.add(c.id);
      for (const cert of matchingCerts) {
        const ext =
          cert.mimeType === "application/pdf"
            ? "pdf"
            : (cert.fileName.includes(".") ? cert.fileName.split(".").pop() : null) || "pdf";
        const baseName = `${safeFileSlug(c.companyName)}_${safeFileSlug(cert.formNumber || "Certificate")}`;
        let candidate = `Certificates/${baseName}.${ext}`;
        let n = 2;
        while (usedPaths.has(candidate)) {
          candidate = `Certificates/${baseName}_${n++}.${ext}`;
        }
        usedPaths.add(candidate);
        rows.push({
          customer: c,
          cert,
          stateCode: stateUpper === "ALL" ? cert.stateCode : stateUpper,
          archiveFilePath: candidate,
        });
      }
    } else if (opts.statusFilter === "all_including_missing") {
      includedCustomerIds.add(c.id);
      rows.push({
        customer: c,
        cert: null,
        stateCode: stateUpper === "ALL" ? c.stateCode : stateUpper,
        archiveFilePath: "Missing Certificate",
      });
    }
  }

  // Scope activity history strictly to included customers & optional period
  const isScoped =
    Boolean(opts.selectedCustomerIds?.length) ||
    (Boolean(opts.stateFilter) && opts.stateFilter.toUpperCase() !== "ALL");
  const scopedEvents = opts.auditEvents.filter((ev) => {
    if (isScoped) {
      if (!ev.customerId || !includedCustomerIds.has(ev.customerId)) return false;
    } else if (ev.customerId && !includedCustomerIds.has(ev.customerId)) {
      return false;
    }
    const evDate = (ev.createdAt || "").slice(0, 10);
    if (opts.periodStart && evDate && evDate < opts.periodStart) return false;
    if (opts.periodEnd && evDate && evDate > opts.periodEnd) return false;
    return true;
  });

  const stateName =
    stateUpper === "ALL"
      ? "All_States"
      : safeFileSlug(ALL_US_STATES_51.find((s) => s.code === stateUpper)?.name || stateUpper);
  const yearTag =
    opts.periodStart && opts.periodEnd && opts.periodStart.slice(0, 4) === opts.periodEnd.slice(0, 4)
      ? opts.periodStart.slice(0, 4)
      : new Date().toISOString().slice(0, 10);

  return {
    rows,
    certificateCount: rows.filter((r) => Boolean(r.cert)).length,
    customerCount: includedCustomerIds.size,
    activityCount: scopedEvents.length,
    scopedEvents,
    suggestedFilename: `${stateName}_Audit_Export_${yearTag}.zip`,
  };
}

export async function buildFilteredAuditZip(
  opts: FilteredAuditExportOptions
): Promise<{
  blob: Blob;
  filename: string;
  fileCount: number;
  certificateCount: number;
  /** Stored certificate / state-proof files that exist but could not be downloaded into the ZIP. */
  failedFileCount: number;
}> {
  const preview = previewFilteredAuditExport(opts);
  const entries: ZipEntry[] = [];
  let failedFileCount = 0;
  const usedPaths = new Set<string>(preview.rows.map((r) => r.archiveFilePath.toLowerCase()));
  const uniqueFallbackPath = (rawPath: string): string => {
    if (!usedPaths.has(rawPath.toLowerCase())) {
      usedPaths.add(rawPath.toLowerCase());
      return rawPath;
    }
    const dotIdx = rawPath.lastIndexOf(".");
    const stem = dotIdx > 0 ? rawPath.slice(0, dotIdx) : rawPath;
    const ext = dotIdx > 0 ? rawPath.slice(dotIdx) : "";
    let n = 2;
    let candidate = `${stem}_${n}${ext}`;
    while (usedPaths.has(candidate.toLowerCase())) {
      n++;
      candidate = `${stem}_${n}${ext}`;
    }
    usedPaths.add(candidate.toLowerCase());
    return candidate;
  };

  const indexHeaders = [
    "Customer Code",
    "Customer",
    "Contact Email",
    "State",
    "Covered States",
    "Exemption Type",
    "Form",
    "Permit / Tax ID",
    "Certificate Date",
    "Expiration",
    "Review Status",
    "Reviewer Notes",
    "Document Path",
  ];
  const indexRows: (string | number)[][] = [];

  for (const row of preview.rows) {
    const { customer: c, cert, stateCode, archiveFilePath } = row;
    let bundledPath = archiveFilePath;

    if (cert) {
      const resolved = await resolveCertificateBytes(cert, opts.resolveStorageUrl);
      const bytes = resolved.bytes;
      if (bytes) {
        entries.push({ path: archiveFilePath, bytes });
      } else {
        const hadStoredFile = Boolean(cert.fileDataUrl || cert.storagePath);
        if (hadStoredFile) failedFileCount++;
        // Store a clean metadata record if binary PDF wasn't attached or couldn't be downloaded
        const notePath = uniqueFallbackPath(archiveFilePath.replace(/\.[^.]+$/, "_Record.txt"));
        bundledPath = notePath;
        entries.push({
          path: notePath,
          bytes: encodeUtf8(
            [
              `Customer: ${c.companyName}`,
              `State: ${stateCode}`,
              `Form: ${cert.formNumber}`,
              `Tax ID: ${cert.taxId || "Not recorded"}`,
              `Certificate Date: ${cert.signedDate || "Not recorded"}`,
              `Expiration: ${cert.expirationDate || "Blanket (Valid Until Revoked)"}`,
              `Review Status: ${cert.reviewStatus}`,
              `Reviewer Notes: ${cert.reviewerNotes || ""}`,
              ...(hadStoredFile ? [`Note: Original file unavailable (${resolved.reason || "File download failed"})`] : []),
            ].join("\r\n")
          ),
        });
      }
    }

    const certType = cert?.exemptionType || c.exemptionType;
    indexRows.push([
      c.customerCode || "",
      c.companyName,
      c.contactEmail,
      stateCode,
      cert?.coveredStates?.length ? cert.coveredStates.join(", ") : stateCode,
      EXEMPTION_TYPE_LABELS[certType]?.label || certType,
      cert?.formNumber || c.expectedForm || "",
      cert?.taxId || "",
      cert?.signedDate || "",
      cert ? cert.expirationDate || "Blanket (Valid Until Revoked)" : "",
      cert
        ? cert.reviewStatus === "approved"
          ? "Approved"
          : cert.reviewStatus === "rejected"
          ? "Rejected"
          : "Pending Review"
        : "Missing",
      cert?.reviewerNotes || "",
      bundledPath,
    ]);
  }

  const activityHeaders = ["Date & Time", "Action", "Team Member", "Details", "Record Source"];
  const activityRows = preview.scopedEvents.map((ev) => [
    formatFriendlyDateTime(ev.createdAt),
    ev.action
      .toLowerCase()
      .split("_")
      .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
      .join(" "),
    formatAuditActor(ev.actor),
    formatAuditDetails(ev.action, ev.details),
    formatAuditRecordSource(ev),
  ]);

  const nowIso = new Date().toISOString();
  const periodLabel =
    opts.periodStart || opts.periodEnd
      ? `${opts.periodStart || "Beginning"} to ${opts.periodEnd || "Present"}`
      : "All Dates";

  const readmeTxt = [
    `SAASTAXCALC.COM — ORGANIZED AUDIT EXPORT PACKAGE`,
    `================================================`,
    `Generated: ${formatFriendlyDateTime(nowIso)}`,
    `Organization: ${opts.org.companyName || opts.org.fullName || "Organization"}`,
    `State Scope: ${opts.stateFilter === "ALL" ? "All States" : opts.stateFilter}`,
    `Audit Period: ${periodLabel}`,
    `Status Filter: ${
      opts.statusFilter === "approved_only"
        ? "Approved Certificates Only"
        : opts.statusFilter === "all_with_cert"
        ? "All Uploaded Certificates"
        : "All Accounts (Including Missing)"
    }`,
    `Customers Included: ${preview.customerCount}`,
    `Certificates Included: ${preview.certificateCount}`,
    `Failed / Unavailable Files: ${failedFileCount}`,
    `Activity History Events: ${preview.activityCount}`,
    ``,
    `PACKAGE CONTENTS`,
    `- Certificates/ : Cleanly named certificate files for each matching customer & form.`,
    `- audit_index.csv : Master index linking every buyer, state, form, dates, and file path.`,
    `- activity_history.csv : Scoped compliance activity log for the included customers.`,
    ...(opts.includeWorkbook
      ? [`- Audit_Workbook_GoogleSheets.xlsx : Multi-tab Excel / Google Sheets summary workbook.`]
      : []),
    ``,
    `Note: Prepared to help organize exemption documentation for faster audit preparation.`,
    `Final legal and audit review remains the responsibility of your controller or tax advisor.`,
  ].join("\r\n");

  const rootEntries: ZipEntry[] = [
    { path: "README_Audit_Scope.txt", bytes: encodeUtf8(readmeTxt) },
    { path: "audit_index.csv", bytes: encodeUtf8(buildCleanCsv(indexHeaders, indexRows)) },
    { path: "activity_history.csv", bytes: encodeUtf8(buildCleanCsv(activityHeaders, activityRows)) },
  ];

  if (opts.includeWorkbook) {
    const xlsxBytes = buildXlsxBytes([
      {
        name: "Audit Scope",
        headers: ["Field", "Value"],
        rows: [
          ["Organization", opts.org.companyName || opts.org.fullName || "Organization"],
          ["Generated", formatFriendlyDateTime(nowIso)],
          ["State Scope", opts.stateFilter === "ALL" ? "All States" : opts.stateFilter],
          ["Audit Period", periodLabel],
          ["Customers Included", preview.customerCount],
          ["Certificates Included", preview.certificateCount],
          ["Failed / Unavailable Files", failedFileCount],
          ["Activity Events", preview.activityCount],
        ],
      },
      { name: "Audit Index", headers: indexHeaders, rows: indexRows },
      ...(activityRows.length > 0
        ? [{ name: "Activity History", headers: activityHeaders, rows: activityRows }]
        : []),
    ]);
    rootEntries.push({ path: "Audit_Workbook_GoogleSheets.xlsx", bytes: xlsxBytes });
  }

  entries.unshift(...rootEntries);

  return {
    blob: buildZipBlob(entries),
    filename: preview.suggestedFilename,
    fileCount: entries.length,
    certificateCount: preview.certificateCount,
    failedFileCount,
  };
}
