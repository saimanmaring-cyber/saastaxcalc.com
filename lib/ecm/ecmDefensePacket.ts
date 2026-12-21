/**
 * Generates a tamper-evident per-customer Auditor Defense Packet (.zip)
 * containing:
 *   01-defense-cover-sheet.pdf  (with statutory citation, ruleset version, & SHA-256 hash)
 *   02-certificate-*.*          (original certificate file if present)
 *   03-audit-trail.json         (chronological customer audit events + packet hash)
 *   04-manifest.txt             (plain-text verification manifest)
 */

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  EcmAuditEvent,
  EcmCertificate,
  EcmCustomer,
  EcmUserAccount,
  EXEMPTION_TYPE_LABELS,
  getCustomerAllStates,
  getCustomerCertificates,
} from "@/lib/ecm/ecmTypes";
import { computeCustomerStatusForState, computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";
import { buildZipBlob, dataUrlToBytes, ZipEntry } from "@/lib/ecm/ecmZip";
import {
  getStateTaxCitation,
  TAX_RULESET_EFFECTIVE_DATE,
  TAX_RULESET_VERSION,
} from "@/lib/tax/taxRuleset";

function sanitizeFileSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "customer"
  );
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  return "unavailable-in-non-secure-context";
}

function wrapText(text: string, maxChars: number): string[] {
  const words = (text || "").split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ["—"];
}

function pdfSafe(str: string): string {
  // Standard Helvetica in pdf-lib only supports WinAnsi; strip non-WinAnsi glyphs safely.
  return (str || "").replace(/[^\x20-\x7E\xA0-\xFF]/g, " ");
}

async function buildDefenseCoverSheetPdf(params: {
  org: EcmUserAccount;
  customer: EcmCustomer;
  certs: EcmCertificate[];
  customerEvents: EcmAuditEvent[];
  packetHash: string;
  generatedAtIso: string;
}): Promise<Uint8Array> {
  const { org, customer, certs, customerEvents, packetHash, generatedAtIso } = params;
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]); // US Letter
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await doc.embedFont(StandardFonts.Courier);

  const ink = rgb(0.11, 0.14, 0.12);
  const muted = rgb(0.36, 0.41, 0.38);
  const accent = rgb(0.12, 0.36, 0.27);
  const border = rgb(0.82, 0.85, 0.82);

  let y = 744;
  const left = 48;
  const right = 564;

  // Header band
  page.drawText("SAASTAXCALC.COM  |  AUDITOR DEFENSE PACKET", {
    x: left,
    y,
    size: 10,
    font: fontBold,
    color: accent,
  });
  y -= 22;
  page.drawText(pdfSafe(customer.companyName || "Customer Exemption Record"), {
    x: left,
    y,
    size: 18,
    font: fontBold,
    color: ink,
  });
  y -= 16;
  page.drawText(
    pdfSafe(
      `Prepared for: ${org.companyName || "Organization"}   |   Generated: ${generatedAtIso}`
    ),
    { x: left, y, size: 9, font: fontRegular, color: muted }
  );
  y -= 14;
  page.drawLine({ start: { x: left, y }, end: { x: right, y }, thickness: 1, color: border });
  y -= 18;

  const drawRow = (label: string, value: string) => {
    page.drawText(pdfSafe(label), { x: left, y, size: 9, font: fontBold, color: muted });
    const lines = wrapText(pdfSafe(value), 66);
    for (const line of lines) {
      page.drawText(line, { x: left + 150, y, size: 9.5, font: fontRegular, color: ink });
      y -= 13;
    }
    y -= 2;
  };

  const liveStatus = computeLiveCustomerStatus(customer);
  const states = getCustomerAllStates(customer);
  const primaryState = states[0] || "CA";
  const citation = getStateTaxCitation(primaryState, customer.exemptionType);

  page.drawText("1. CUSTOMER & EXEMPTION SUMMARY", {
    x: left,
    y,
    size: 10.5,
    font: fontBold,
    color: accent,
  });
  y -= 16;
  drawRow("Customer Legal Name", customer.companyName || "—");
  drawRow("Contact Email", customer.contactEmail || "—");
  drawRow("Live Audit Status", liveStatus.toUpperCase());
  drawRow(
    "Exemption Type",
    EXEMPTION_TYPE_LABELS[customer.exemptionType]?.label || customer.exemptionType || "—"
  );
  drawRow("Covered States", states.join(", ") || "—");

  y -= 6;
  page.drawText("2. STATUTORY CITATION & RULESET", {
    x: left,
    y,
    size: 10.5,
    font: fontBold,
    color: accent,
  });
  y -= 16;
  drawRow(
    "Ruleset Version",
    `${TAX_RULESET_VERSION} (Effective ${TAX_RULESET_EFFECTIVE_DATE})`
  );
  drawRow("Primary Statute", citation.statute);
  drawRow("Taxing Agency", citation.agency);
  drawRow("Accepted Form(s)", citation.primaryForm);
  drawRow("Agency Lookup", citation.verificationUrl);

  y -= 6;
  page.drawText(`3. CERTIFICATES ON FILE (${certs.length})`, {
    x: left,
    y,
    size: 10.5,
    font: fontBold,
    color: accent,
  });
  y -= 16;

  if (certs.length === 0) {
    drawRow("Certificates", "No certificate file attached yet.");
  } else {
    for (const cert of certs.slice(0, 4)) {
      const stateBadge = (cert.coveredStates && cert.coveredStates.length > 0
        ? cert.coveredStates
        : [cert.stateCode]
      ).join(", ");
      const stStatus = computeCustomerStatusForState(customer, cert.stateCode || primaryState);
      drawRow(
        `${cert.formNumber || "Certificate"} (${stateBadge})`,
        `Tax ID: ${cert.taxId || "—"} | Signed: ${cert.signedDate || "—"} | Expires: ${
          cert.expirationDate || "Blanket"
        } | Review: ${cert.reviewStatus} (${stStatus}) | Score: ${cert.validationScore}/100`
      );
    }
  }

  y -= 6;
  page.drawText(`4. TAMPER-EVIDENT VERIFICATION (${customerEvents.length} AUDIT EVENTS)`, {
    x: left,
    y,
    size: 10.5,
    font: fontBold,
    color: accent,
  });
  y -= 16;
  drawRow("SHA-256 Fingerprint", "");
  page.drawText(packetHash, { x: left, y: y + 12, size: 8, font: fontMono, color: ink });
  y -= 8;

  for (const ev of customerEvents.slice(0, 5)) {
    if (y < 76) break;
    const line = `${(ev.createdAt || "").slice(0, 16)}  [${ev.action}]  ${ev.details || ""}`;
    for (const wrapped of wrapText(pdfSafe(line), 86).slice(0, 2)) {
      page.drawText(wrapped, { x: left, y, size: 8, font: fontRegular, color: muted });
      y -= 11;
    }
  }

  page.drawLine({ start: { x: left, y: 54 }, end: { x: right, y: 54 }, thickness: 0.75, color: border });
  page.drawText(
    "SaaSTaxCalc.com ECM  |  SHA-256 covers 03-audit-trail.json and all bundled certificate binaries.",
    { x: left, y: 40, size: 8, font: fontRegular, color: muted }
  );

  return doc.save();
}

export async function downloadCustomerDefensePacket(params: {
  org: EcmUserAccount;
  customer: EcmCustomer;
  auditEvents: EcmAuditEvent[];
}): Promise<{ fileName: string; sha256: string }> {
  const { org, customer, auditEvents } = params;
  const certs = getCustomerCertificates(customer);
  const customerEvents = auditEvents
    .filter((ev) => ev.customerId === customer.id)
    .sort((a, b) => Date.parse(b.createdAt || "0") - Date.parse(a.createdAt || "0"));

  const generatedAtIso = new Date().toISOString();
  const states = getCustomerAllStates(customer);
  const citations = (states.length > 0 ? states : ["CA"]).map((st) =>
    getStateTaxCitation(st, customer.exemptionType)
  );

  const entries: ZipEntry[] = [];
  const certBytesList: Uint8Array[] = [];

  for (let i = 0; i < certs.length; i++) {
    const cert = certs[i];
    const bytes = cert.fileDataUrl ? dataUrlToBytes(cert.fileDataUrl) : null;
    if (bytes) {
      certBytesList.push(bytes);
      const ext = cert.fileName?.includes(".")
        ? cert.fileName.split(".").pop()
        : cert.mimeType?.includes("png")
          ? "png"
          : cert.mimeType?.includes("jpeg") || cert.mimeType?.includes("jpg")
            ? "jpg"
            : "pdf";
      entries.push({
        path: `02-certificate-${i + 1}-${sanitizeFileSlug(cert.formNumber || cert.id)}.${ext}`,
        bytes,
      });
    }
  }

  const trailPayload = {
    rulesetVersion: TAX_RULESET_VERSION,
    rulesetEffectiveDate: TAX_RULESET_EFFECTIVE_DATE,
    generatedAt: generatedAtIso,
    organization: {
      id: org.id,
      companyName: org.companyName,
    },
    customer: {
      id: customer.id,
      companyName: customer.companyName,
      contactEmail: customer.contactEmail,
      exemptionType: customer.exemptionType,
      coveredStates: states,
      liveStatus: computeLiveCustomerStatus(customer),
    },
    statutoryCitations: citations,
    certificates: certs.map((c) => ({
      id: c.id,
      formNumber: c.formNumber,
      stateCode: c.stateCode,
      coveredStates: c.coveredStates,
      taxId: c.taxId,
      hasSignature: c.hasSignature,
      signedDate: c.signedDate,
      expirationDate: c.expirationDate,
      reviewStatus: c.reviewStatus,
      validationScore: c.validationScore,
      validationIssues: c.validationIssues,
      uploadedAt: c.uploadedAt,
      reviewedAt: c.reviewedAt,
    })),
    auditEvents: customerEvents,
  };

  const trailJsonStr = JSON.stringify(trailPayload, null, 2);
  const trailBytes = new TextEncoder().encode(trailJsonStr);

  // Hash canonical JSON + certificate binary bytes together
  const totalLen =
    trailBytes.byteLength + certBytesList.reduce((sum, b) => sum + b.byteLength, 0);
  const combined = new Uint8Array(totalLen);
  combined.set(trailBytes, 0);
  let cursor = trailBytes.byteLength;
  for (const b of certBytesList) {
    combined.set(b, cursor);
    cursor += b.byteLength;
  }
  const packetHash = await sha256Hex(combined);

  const coverPdfBytes = await buildDefenseCoverSheetPdf({
    org,
    customer,
    certs,
    customerEvents,
    packetHash,
    generatedAtIso,
  });

  const manifestText = [
    "SAASTAXCALC AUDITOR DEFENSE PACKET",
    `Generated: ${generatedAtIso}`,
    `Ruleset: ${TAX_RULESET_VERSION} (Effective ${TAX_RULESET_EFFECTIVE_DATE})`,
    `Customer: ${customer.companyName} (${customer.contactEmail})`,
    `SHA-256 (03-audit-trail.json + certificates): ${packetHash}`,
    "",
    "Files included:",
    "- 01-defense-cover-sheet.pdf",
    ...entries.map((e) => `- ${e.path}`),
    "- 03-audit-trail.json",
    "- 04-manifest.txt",
  ].join("\n");

  const finalEntries: ZipEntry[] = [
    { path: "01-defense-cover-sheet.pdf", bytes: coverPdfBytes },
    ...entries,
    { path: "03-audit-trail.json", bytes: trailBytes },
    { path: "04-manifest.txt", bytes: new TextEncoder().encode(manifestText) },
  ];

  const blob = buildZipBlob(finalEntries);
  const dateStamp = generatedAtIso.slice(0, 10);
  const fileName = `${sanitizeFileSlug(customer.companyName)}-defense-packet-${dateStamp}.zip`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);

  return { fileName, sha256: packetHash };
}
