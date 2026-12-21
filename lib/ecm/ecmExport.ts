// Pure-TypeScript zero-dependency Clean CSV & Google Sheets / Excel (.xlsx) exporter
// Produces properly structured, UTF-8 BOM CSV files and styled multi-tab .xlsx workbooks
// that open cleanly in Google Sheets, Microsoft Excel, and Apple Numbers.

import {
  EcmAuditEvent,
  EcmWorkspaceState,
  evaluateCustomerNexus,
  EXEMPTION_TYPE_LABELS,
  getCustomerAllStates,
  getCustomerCertificates,
  isLocalAuditEvent,
} from "@/lib/ecm/ecmTypes";
import {
  computeCertificateLiveStatus,
  computeCustomerStatusForState,
  computeLiveCustomerStatus,
} from "@/lib/ecm/ecmValidator";

export interface XlsxSheet {
  name: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  freezeHeader?: boolean;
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

function buildZipBytes(entries: { path: string; bytes: Uint8Array }[]): Uint8Array {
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

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 2500);
}

export function formatFriendlyDateTime(iso?: string): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  return new Date(ms).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatFriendlyStatus(status: string): string {
  switch (status) {
    case "valid":
      return "Valid";
    case "missing":
      return "Missing Certificate";
    case "pending_review":
      return "Pending Review";
    case "expiring_soon":
      return "Expiring Soon";
    case "expired":
      return "Expired";
    case "needs_fix":
      return "Fix Requested";
    default:
      return status || "Unknown";
  }
}

export function formatFriendlyNexus(status: string): string {
  if (status === "in_nexus") return "In Nexus";
  if (status === "no_nexus") return "Out of Nexus";
  return status || "In Nexus";
}

export function formatFriendlySource(source?: string): string {
  if (source === "auto") return "Auto";
  if (source === "ai_chat") return "AI Chat";
  return "Manual";
}

function neutralizeSpreadsheetFormula(raw: string): string {
  // Neutralize spreadsheet formula injection (CWE-1236): prefix leading =, +, -, @, tab, or CR
  if (/^[=+\-@\t\r]/.test(raw) || /^\s+[=+\-@]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

function escapeCsvCell(val: string | number | boolean | null | undefined): string {
  const raw = val === null || val === undefined ? "" : String(val);
  const cleaned = neutralizeSpreadsheetFormula(
    raw.replace(/\r\n/g, " ").replace(/[\r\n]/g, " ")
  );
  if (/[",\r\n]/.test(cleaned)) {
    return `"${cleaned.replace(/"/g, '""')}"`;
  }
  return cleaned;
}

export function buildCleanCsv(
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): string {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  return "\uFEFF" + lines.join("\r\n");
}

function escapeXml(val: string): string {
  return val
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colIndexToLetters(index: number): string {
  let n = index + 1;
  let letters = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function sanitizeSheetName(name: string, fallbackIdx: number): string {
  const clean = name.replace(/[\\/*?:\[\]]/g, " ").trim().slice(0, 31);
  return clean || `Sheet${fallbackIdx + 1}`;
}

function buildWorksheetXml(sheet: XlsxSheet): string {
  const colCount = Math.max(sheet.headers.length, ...sheet.rows.map((r) => r.length), 1);
  const colWidths = new Array<number>(colCount).fill(14);

  sheet.headers.forEach((h, i) => {
    colWidths[i] = Math.max(colWidths[i], Math.min(44, h.length + 5));
  });
  for (const row of sheet.rows) {
    row.forEach((cell, i) => {
      if (i < colCount && cell !== null && cell !== undefined) {
        const len = String(cell).length;
        colWidths[i] = Math.max(colWidths[i], Math.min(52, len + 3));
      }
    });
  }

  const colsXml = colWidths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`
    )
    .join("");

  const xmlRows: string[] = [];

  const headerCells = sheet.headers
    .map((h, cIdx) => {
      const ref = `${colIndexToLetters(cIdx)}1`;
      return `<c r="${ref}" t="inlineStr" s="1"><is><t>${escapeXml(neutralizeSpreadsheetFormula(h))}</t></is></c>`;
    })
    .join("");
  xmlRows.push(`<row r="1" ht="24" customHeight="1">${headerCells}</row>`);

  sheet.rows.forEach((row, rIdx) => {
    const rowNum = rIdx + 2;
    const styleId = rIdx % 2 === 1 ? 2 : 0;
    const cellsXml = row
      .map((val, cIdx) => {
        const ref = `${colIndexToLetters(cIdx)}${rowNum}`;
        if (val === null || val === undefined || val === "") {
          return `<c r="${ref}" s="${styleId}"/>`;
        }
        if (typeof val === "number" && Number.isFinite(val)) {
          return `<c r="${ref}" s="${styleId}"><v>${val}</v></c>`;
        }
        return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t>${escapeXml(neutralizeSpreadsheetFormula(String(val)))}</t></is></c>`;
      })
      .join("");
    xmlRows.push(`<row r="${rowNum}" ht="20" customHeight="1">${cellsXml}</row>`);
  });

  const lastCol = colIndexToLetters(Math.max(sheet.headers.length - 1, 0));
  const lastRow = sheet.rows.length + 1;
  const freezePane =
    sheet.freezeHeader !== false
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  return [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`,
    freezePane,
    `<sheetFormatPr defaultRowHeight="20"/>`,
    `<cols>${colsXml}</cols>`,
    `<sheetData>${xmlRows.join("")}</sheetData>`,
    `<autoFilter ref="A1:${lastCol}${lastRow}"/>`,
    `</worksheet>`,
  ].join("");
}

export function buildXlsxBytes(sheets: XlsxSheet[]): Uint8Array {
  const usedSheetNames = new Set<string>();
  const safeSheets = sheets.map((s, i) => {
    const base = sanitizeSheetName(s.name, i);
    let candidate = base;
    let suffix = 2;
    while (usedSheetNames.has(candidate.toLowerCase())) {
      const tag = ` (${suffix++})`;
      candidate = `${base.slice(0, Math.max(1, 31 - tag.length))}${tag}`;
    }
    usedSheetNames.add(candidate.toLowerCase());
    return { ...s, name: candidate };
  });

  const contentTypesXml = [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`,
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`,
    `<Default Extension="xml" ContentType="application/xml"/>`,
    `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>`,
    `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>`,
    ...safeSheets.map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    ),
    `</Types>`,
  ].join("");

  const rootRelsXml = [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`,
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>`,
    `</Relationships>`,
  ].join("");

  const workbookXml = [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`,
    `<sheets>`,
    ...safeSheets.map(
      (s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    ),
    `</sheets>`,
    `</workbook>`,
  ].join("");

  const wbRelsXml = [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`,
    ...safeSheets.map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    ),
    `<Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    `</Relationships>`,
  ].join("");

  const stylesXml = [
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`,
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`,
    `<fonts count="2">`,
    `<font><sz val="10"/><color rgb="FF1E293B"/><name val="Arial"/></font>`,
    `<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Arial"/></font>`,
    `</fonts>`,
    `<fills count="4">`,
    `<fill><patternFill patternType="none"/></fill>`,
    `<fill><patternFill patternType="gray125"/></fill>`,
    `<fill><patternFill patternType="solid"><fgColor rgb="FF0B2247"/><bgColor indexed="64"/></patternFill></fill>`,
    `<fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>`,
    `</fills>`,
    `<borders count="2">`,
    `<border><left/><right/><top/><bottom/><diagonal/></border>`,
    `<border><left style="thin"><color rgb="FFDCE4EF"/></left><right style="thin"><color rgb="FFDCE4EF"/></right><top style="thin"><color rgb="FFDCE4EF"/></top><bottom style="thin"><color rgb="FFDCE4EF"/></bottom><diagonal/></border>`,
    `</borders>`,
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>`,
    `<cellXfs count="3">`,
    `<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`,
    `<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left"/></xf>`,
    `<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>`,
    `</cellXfs>`,
    `</styleSheet>`,
  ].join("");

  const entries: { path: string; bytes: Uint8Array }[] = [
    { path: "[Content_Types].xml", bytes: encodeUtf8(contentTypesXml) },
    { path: "_rels/.rels", bytes: encodeUtf8(rootRelsXml) },
    { path: "xl/workbook.xml", bytes: encodeUtf8(workbookXml) },
    { path: "xl/_rels/workbook.xml.rels", bytes: encodeUtf8(wbRelsXml) },
    { path: "xl/styles.xml", bytes: encodeUtf8(stylesXml) },
    ...safeSheets.map((s, i) => ({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      bytes: encodeUtf8(buildWorksheetXml(s)),
    })),
  ];

  return buildZipBytes(entries);
}

export function buildXlsxBlob(sheets: XlsxSheet[]): Blob {
  const bytes = buildXlsxBytes(sheets);
  return new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export interface ExportDateRange {
  start?: string;
  end?: string;
}

export function isDateInExportRange(isoOrYmd?: string, range?: ExportDateRange): boolean {
  if (!range || (!range.start && !range.end)) return true;
  if (!isoOrYmd) return false;
  const trimmed = isoOrYmd.trim();
  // Compare pure YYYY-MM-DD dates in UTC consistently so boundary days never shift across timezones
  const normalizedYmd = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? trimmed
    : (() => {
        const ms = Date.parse(trimmed);
        return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null;
      })();
  if (!normalizedYmd) return false;
  if (range.start && normalizedYmd < range.start) return false;
  if (range.end && normalizedYmd > range.end) return false;
  return true;
}

export function formatExportDateRangeLabel(range?: ExportDateRange): string {
  if (!range || (!range.start && !range.end)) return "All Dates";
  if (range.start && range.end) return `${range.start} to ${range.end}`;
  if (range.start) return `From ${range.start}`;
  return `Up to ${range.end}`;
}

export function buildCustomerExportRows(
  ws: EcmWorkspaceState,
  stateScope: string = "ALL",
  dateRange?: ExportDateRange
) {
  const scopeUpper = stateScope.toUpperCase();
  const hasDateFilter = Boolean(dateRange && (dateRange.start || dateRange.end));
  const stateFiltered =
    scopeUpper === "ALL"
      ? ws.customers
      : ws.customers.filter((c) => getCustomerAllStates(c).includes(scopeUpper));

  const headers = [
    "Customer Code",
    "Company Name",
    "Contact Name",
    "Contact Email",
    "Primary State",
    "All Covered States",
    "Nexus Status",
    "Exemption Type",
    "Compliance Status",
    "Form Number",
    "Tax ID / Permit No.",
    "Signed",
    "Signed Date",
    "Expiration Date",
    "Validation Score",
    "Last Reminded",
  ];

  const rows: (string | number)[][] = [];
  let matchedCustomers = 0;

  const isSingleState = scopeUpper !== "ALL";
  const nexusSet = new Set((ws.nexusStates || []).map((s) => s.toUpperCase()));

  for (const c of stateFiltered) {
    const scopedLive = isSingleState
      ? computeCustomerStatusForState(c, scopeUpper)
      : computeLiveCustomerStatus(c);
    const nexusLabel = isSingleState
      ? nexusSet.size === 0 || nexusSet.has(scopeUpper)
        ? "In Nexus"
        : "Out of Nexus"
      : formatFriendlyNexus(evaluateCustomerNexus(c, ws.nexusStates).status);
    const allCerts = getCustomerCertificates(c);
    // Strictly isolate certificates to the requested jurisdiction so a single-state
    // export never leaks documents filed for other states.
    const scopedCerts = isSingleState
      ? allCerts.filter((cert) => {
          const certStates =
            cert.coveredStates && cert.coveredStates.length > 0
              ? cert.coveredStates.map((s) => s.toUpperCase())
              : [(cert.stateCode || c.stateCode).toUpperCase()];
          return certStates.includes(scopeUpper);
        })
      : allCerts;

    if (scopedCerts.length === 0) {
      if (
        hasDateFilter &&
        !isDateInExportRange(c.updatedAt || c.createdAt || c.lastRemindedAt, dateRange)
      ) {
        continue;
      }
      matchedCustomers++;
      rows.push([
        c.customerCode || "",
        c.companyName,
        c.contactName || "",
        c.contactEmail,
        isSingleState ? scopeUpper : c.stateCode,
        isSingleState ? scopeUpper : getCustomerAllStates(c).join(", "),
        nexusLabel,
        EXEMPTION_TYPE_LABELS[c.exemptionType]?.label || c.exemptionType,
        formatFriendlyStatus(isSingleState ? "missing" : scopedLive),
        c.expectedForm || "",
        "",
        "No",
        "",
        "",
        0,
        formatFriendlyDateTime(c.lastRemindedAt),
      ]);
    } else {
      const matchingCerts = hasDateFilter
        ? scopedCerts.filter((cert) =>
            isDateInExportRange(
              cert.signedDate || cert.uploadedAt || c.updatedAt || c.createdAt,
              dateRange
            )
          )
        : scopedCerts;
      if (matchingCerts.length === 0) continue;
      matchedCustomers++;
      for (const cert of matchingCerts) {
        const covered = cert.coveredStates?.length ? cert.coveredStates.join(", ") : cert.stateCode;
        const certType = cert.exemptionType || c.exemptionType;
        const certLiveStatus = computeCertificateLiveStatus(cert);
        rows.push([
          c.customerCode || "",
          c.companyName,
          c.contactName || "",
          c.contactEmail,
          isSingleState ? scopeUpper : cert.stateCode || c.stateCode,
          covered,
          nexusLabel,
          EXEMPTION_TYPE_LABELS[certType]?.label || certType,
          formatFriendlyStatus(certLiveStatus),
          cert.formNumber || c.expectedForm || "",
          cert.taxId || "",
          cert.hasSignature ? "Yes" : "No",
          cert.signedDate || "",
          cert.expirationDate || "Blanket (No Expiry)",
          cert.validationScore,
          formatFriendlyDateTime(c.lastRemindedAt),
        ]);
      }
    }
  }

  return { headers, rows, count: matchedCustomers };
}

const PLAN_DISPLAY_NAMES: Record<string, string> = {
  starter: "Starter",
  growth: "Growth",
  firm: "CPA / Firm",
};

const EXEMPTION_PLAIN_NAMES: Record<string, string> = {
  resale: "Resale",
  nonprofit: "Nonprofit",
  government: "Government",
  manufacturing: "Manufacturing",
  rd_software: "R&D / Software",
  agricultural: "Agricultural",
  direct_pay: "Direct-Pay Permit",
};

export function formatAuditActor(rawActor?: string): string {
  const actor = (rawActor || "").trim();
  if (!actor) return "System";
  if (/dodo\s+payments\s+webhook/i.test(actor)) return "Billing System";
  if (/cron/i.test(actor)) return "Automatic Reminders";
  return actor;
}

export function formatAuditDetails(rawAction: string, rawDetails?: string): string {
  const details = (rawDetails || "").trim();
  if (!details) return "Activity recorded.";

  if (details.startsWith("{") && details.endsWith("}")) {
    try {
      const parsed = JSON.parse(details) as Record<string, unknown>;
      const planRaw = typeof parsed.plan_tier === "string" ? parsed.plan_tier.toLowerCase() : "";
      const planName = PLAN_DISPLAY_NAMES[planRaw] || (planRaw ? planRaw.charAt(0).toUpperCase() + planRaw.slice(1) : "");
      const interval = typeof parsed.billing_interval === "string" ? parsed.billing_interval.toLowerCase() : "";
      const status = typeof parsed.subscription_status === "string" ? parsed.subscription_status.toLowerCase() : "";
      const planPhrase = planName ? `${planName} plan${interval ? ` (${interval})` : ""}` : "subscription";

      if (status === "trialing") {
        return `Started ${planPhrase} with a 14-day free trial.`;
      }
      if (status === "active") {
        return `Activated ${planPhrase} — subscription is now active.`;
      }
      if (status === "on_hold") {
        return `Payment issue detected for ${planPhrase} — account entered 5-day grace period.`;
      }
      if (status === "cancelled" || status === "expired") {
        return `Subscription ended for ${planPhrase}.`;
      }
      if (rawAction.toUpperCase().includes("PAYMENT_SUCCEEDED")) {
        return `Payment received for ${planPhrase}.`;
      }
      if (rawAction.toUpperCase().includes("PLAN_CHANGED")) {
        return `Upgraded to ${planPhrase}.`;
      }
      return `Updated billing details for ${planPhrase}.`;
    } catch {
      return "Updated subscription and billing status.";
    }
  }

  const emailLoggedMatch = details.match(/^Automated email logged for ([^:]+):\s*"(.+)"$/i);
  if (emailLoggedMatch) {
    const recipient = emailLoggedMatch[1].trim();
    const subject = emailLoggedMatch[2].trim();
    const cleanSubject = subject
      .replace(/^Action Required:\s*/i, "")
      .replace(/\s*[—-]\s*[^—-]+$/, "")
      .trim();
    return `Sent "${cleanSubject || subject}" email to ${recipient}.`;
  }

  const bulkMatch = details.match(/^Bulk updated (\d+) customer\(s\)\s*\(([^)]+)\)\.?$/i);
  if (bulkMatch) {
    const count = Number(bulkMatch[1]);
    const changesRaw = bulkMatch[2];
    const readableChanges = changesRaw
      .split(",")
      .map((part) => {
        const [k, v] = part.split("=").map((s) => s.trim());
        if (!v) return part.trim();
        if (k.toLowerCase() === "type") {
          return `exemption type to ${EXEMPTION_PLAIN_NAMES[v.toLowerCase()] || v}`;
        }
        if (k.toLowerCase() === "state") {
          return `state to ${v.toUpperCase()}`;
        }
        if (k.toLowerCase() === "label" || k.toLowerCase() === "labels") {
          return `label to "${v}"`;
        }
        return `${k} to ${v}`;
      })
      .join(" and ");
    return `Updated ${count} customer${count === 1 ? "" : "s"}: changed ${readableChanges}.`;
  }

  const regMatch = details.match(/^Registered (.+?) \(([^,]+),\s*([^)]+)\) in Supabase Auth.*$/i);
  if (regMatch) {
    const company = regMatch[1].trim();
    const plan = PLAN_DISPLAY_NAMES[regMatch[2].trim().toLowerCase()] || regMatch[2].trim();
    const interval = regMatch[3].trim().toLowerCase();
    return `Created account for ${company} on the ${plan} plan (${interval}) — ready for 14-day free trial.`;
  }

  const wsMatch = details.match(/^Created Exemption Certificate Manager workspace for (.+?) \(([^)]+) plan\)\.?$/i);
  if (wsMatch) {
    const company = wsMatch[1].trim();
    const plan = PLAN_DISPLAY_NAMES[wsMatch[2].trim().toLowerCase()] || wsMatch[2].trim();
    return `Set up workspace for ${company} on the ${plan} plan.`;
  }

  return details
    .replace(/\bSupabase Auth\b/gi, "account registration")
    .replace(/\bDodo Payments Webhook\b/gi, "Billing System")
    .replace(/\bcustomer\(s\)/gi, "customers");
}

export function formatAuditRecordSource(ev: Pick<EcmAuditEvent, "id" | "source">): string {
  return isLocalAuditEvent(ev) ? "Local device (not in server log)" : "Server log";
}

export function buildAuditExportRows(
  events: EcmAuditEvent[],
  formatAction: (raw: string) => { label: string; category: string },
  dateRange?: ExportDateRange
) {
  const categoryLabels: Record<string, string> = {
    reviews: "Approvals & Reviews",
    emails: "Emails & Reminders",
    customers: "Customer Records",
    settings: "Settings & Billing",
  };

  const scopedEvents = dateRange && (dateRange.start || dateRange.end)
    ? events.filter((ev) => isDateInExportRange(ev.createdAt, dateRange))
    : events;

  // The "Record Source" column keeps device-only annotations distinguishable from the
  // immutable server log inside every auditor-facing export.
  const headers = ["Date & Time", "Category", "Action", "Team Member", "Details", "Record Source"];
  const rows = scopedEvents.map((ev) => {
    const meta = formatAction(ev.action);
    return [
      formatFriendlyDateTime(ev.createdAt),
      categoryLabels[meta.category] || "General",
      meta.label,
      formatAuditActor(ev.actor),
      formatAuditDetails(ev.action, ev.details),
      formatAuditRecordSource(ev),
    ];
  });
  return { headers, rows, count: scopedEvents.length };
}

export function buildEmailActivityExportRows(ws: EcmWorkspaceState, dateRange?: ExportDateRange) {
  const nowMs = Date.now();
  const headers = ["Date & Time", "Recipient Company", "Recipient Email", "Source", "Type", "Status", "Subject"];
  const logs = dateRange && (dateRange.start || dateRange.end)
    ? (ws.emailLogs || []).filter((log) => isDateInExportRange(log.scheduledAt || log.sentAt, dateRange))
    : ws.emailLogs || [];
  const rows = logs.map((log) => {
    const targetTime = log.scheduledAt || log.sentAt;
    const isUpcoming =
      log.deliveryStatus === "scheduled" &&
      Number.isFinite(Date.parse(targetTime)) &&
      Date.parse(targetTime) > nowMs;
    const effStatus = isUpcoming
      ? "Scheduled"
      : log.deliveryStatus === "scheduled" || log.deliveryStatus === "sent"
        ? "Sent"
        : log.deliveryStatus === "delivered"
          ? "Delivered"
          : log.deliveryStatus === "failed"
            ? "Failed"
            : log.deliveryStatus;
    const typeLabel =
      log.emailType === "initial_request"
        ? "Initial Request"
        : log.emailType === "fix_requested"
          ? "Fix Requested"
          : log.emailType === "approved_confirmation"
            ? "Approved Confirmation"
            : "Renewal Reminder";
    return [
      formatFriendlyDateTime(targetTime),
      log.recipientCompany || "",
      log.recipientEmail || "",
      formatFriendlySource(log.source),
      typeLabel,
      effStatus,
      log.subject || "",
    ];
  });
  return { headers, rows, count: rows.length };
}

export function buildComplianceWorkbookSheets(
  ws: EcmWorkspaceState,
  stateScope: string,
  formatAction: (raw: string) => { label: string; category: string },
  dateRange?: ExportDateRange
): XlsxSheet[] {
  const scopeUpper = (stateScope || "ALL").trim().toUpperCase() || "ALL";
  const isSingleState = scopeUpper !== "ALL";
  const cust = buildCustomerExportRows(ws, scopeUpper, dateRange);

  // Compute Summary totals strictly from the filtered scope (state + date range), not unfiltered workspace totals
  const scopedCustomers = ws.customers.filter((c) => {
    if (isSingleState && !getCustomerAllStates(c).includes(scopeUpper)) return false;
    if (dateRange && (dateRange.start || dateRange.end)) {
      const allCerts = getCustomerCertificates(c);
      const certs = isSingleState
        ? allCerts.filter((cert) => {
            const certStates =
              cert.coveredStates && cert.coveredStates.length > 0
                ? cert.coveredStates.map((s) => s.toUpperCase())
                : [(cert.stateCode || c.stateCode).toUpperCase()];
            return certStates.includes(scopeUpper);
          })
        : allCerts;
      if (certs.length === 0) {
        const refDate = c.updatedAt || c.createdAt || c.lastRemindedAt;
        if (!isDateInExportRange(refDate, dateRange)) return false;
      } else {
        const anyCertInRange = certs.some((cert) =>
          isDateInExportRange(
            cert.signedDate || cert.uploadedAt || c.updatedAt || c.createdAt,
            dateRange
          )
        );
        if (!anyCertInRange) return false;
      }
    }
    return true;
  });

  // Strictly isolate Audit Trail and Email Activity tabs to in-scope customers when exporting a single state
  const inScopeIds = new Set(scopedCustomers.map((c) => c.id));
  const inScopeEmails = new Set(
    scopedCustomers.map((c) => (c.contactEmail || "").trim().toLowerCase()).filter(Boolean)
  );
  const inScopeCompanies = new Set(
    scopedCustomers.map((c) => (c.companyName || "").trim().toLowerCase()).filter(Boolean)
  );
  const stateTokenRe = isSingleState ? new RegExp(`\\(${scopeUpper}\\)|\\b${scopeUpper}\\b`, "i") : null;
  const scopedAuditEvents = isSingleState
    ? (ws.auditEvents || []).filter((ev) => {
        if (ev.customerId) return inScopeIds.has(ev.customerId);
        const detLower = (ev.details || "").toLowerCase();
        for (const comp of inScopeCompanies) {
          if (comp.length >= 3 && detLower.includes(comp)) return true;
        }
        return Boolean(
          (ev.action === "EXPORT_AUDIT_ZIP" || ev.action === "SETTINGS_UPDATED") &&
            stateTokenRe?.test(ev.details || "")
        );
      })
    : ws.auditEvents || [];
  const scopedEmailLogs = isSingleState
    ? (ws.emailLogs || []).filter((l) => {
        if (l.customerId) return inScopeIds.has(l.customerId);
        const recEmail = (l.recipientEmail || "").trim().toLowerCase();
        const recComp = (l.recipientCompany || "").trim().toLowerCase();
        return (recEmail && inScopeEmails.has(recEmail)) || (recComp && inScopeCompanies.has(recComp));
      })
    : ws.emailLogs || [];

  const audit = buildAuditExportRows(scopedAuditEvents, formatAction, dateRange);
  const emails = buildEmailActivityExportRows({ ...ws, emailLogs: scopedEmailLogs }, dateRange);

  const statusOf = (c: EcmWorkspaceState["customers"][number]) =>
    isSingleState ? computeCustomerStatusForState(c, scopeUpper) : computeLiveCustomerStatus(c);
  const validCount = scopedCustomers.filter((c) => statusOf(c) === "valid").length;
  const missingCount = scopedCustomers.filter((c) => statusOf(c) === "missing").length;
  const pendingCount = scopedCustomers.filter((c) => statusOf(c) === "pending_review").length;
  const expiredCount = scopedCustomers.filter((c) => statusOf(c) === "expired").length;
  const expiringCount = scopedCustomers.filter((c) => statusOf(c) === "expiring_soon").length;
  const needsFixCount = scopedCustomers.filter((c) => statusOf(c) === "needs_fix").length;
  const rate = scopedCustomers.length > 0 ? `${Math.round((validCount / scopedCustomers.length) * 100)}%` : "N/A";

  const summarySheet: XlsxSheet = {
    name: "Summary",
    headers: ["Report Field", "Value"],
    rows: [
      ["Organization", ws.org.companyName || ws.org.fullName || "Organization"],
      ["Exported On", formatFriendlyDateTime(new Date().toISOString())],
      ["Date Range", formatExportDateRangeLabel(dateRange)],
      ["Jurisdiction Scope", isSingleState ? scopeUpper : "All States"],
      ["Total Exempt Customers", cust.count],
      ["Valid Certificates", validCount],
      ["Pending Review", pendingCount],
      ["Missing Certificates", missingCount],
      ["Expiring Soon", expiringCount],
      ["Expired Certificates", expiredCount],
      ["Fix Requested", needsFixCount],
      ["Overall Compliance Rate", rate],
      ["Total Audit Trail Events", audit.count],
      ["Total Emails Logged", emails.count],
    ],
  };

  return [
    summarySheet,
    { name: "Exempt Customers", headers: cust.headers, rows: cust.rows },
    { name: "Audit Trail", headers: audit.headers, rows: audit.rows },
    { name: "Email Activity", headers: emails.headers, rows: emails.rows },
  ];
}
