// lib/pdfGenerator.ts
import { PDFDocument, PDFName, PDFString, StandardFonts, rgb } from "pdf-lib";
import { CA_RATES, CO_RATES } from "@/lib/tax/taxData";

export interface AuditReportData {
  state: string;
  statute: string;
  city: string;
  county: string;
  invoiceAmount: number;
  annualSales: number | null;
  softwareType: string;
  singleBuyerOver5M: boolean;
  stateRate: number;
  districtRate: number;
  totalRate: number;
  taxAmount: number;
  nexusTriggered: boolean;
  nexusStatus?: "neutral" | "triggered" | "below";
  nexusThreshold: number;
  nexusPercentage: number;
  nexusLabel?: string;
  nexusDescription?: string;
  liabilityStatus: string;
  liabilityLabel?: string;
  liabilityNote: string;
}

const SOFTWARE_LABELS: Record<string, string> = {
  prewritten_saas: "Prewritten SaaS (review taxability)",
  custom_software: "Potential custom-software exclusion (verify)",
  co_negotiated: "CO negotiated-license exclusion (state-level review)",
  non_ca_deploy: "Use outside CA (verify sourcing)",
  exempt_digital: "Digital goods / infrastructure (verify)",
};

function safeText(raw: string): string {
  return (raw || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, " - ")
    .replace(/\u2013/g, "-")
    .replace(/\u2264/g, "<=")
    .replace(/\u2265/g, ">=")
    .replace(/\u2192/g, "->")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, "");
}

function fmtUsd(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
}

function fmtPct(rate: number): string {
  const pct = (Number.isFinite(rate) ? rate : 0) * 100;
  if (Math.abs(pct * 100 - Math.round(pct * 100)) < 0.001) {
    return `${pct.toFixed(2)}%`;
  }
  return `${Number(pct.toFixed(3))}%`;
}

function roundedRectSvg(w: number, h: number, r: number): string {
  const cr = Math.min(r, w / 2, h / 2);
  return [
    `M ${cr} 0`,
    `L ${w - cr} 0`,
    `Q ${w} 0 ${w} ${cr}`,
    `L ${w} ${h - cr}`,
    `Q ${w} ${h} ${w - cr} ${h}`,
    `L ${cr} ${h}`,
    `Q 0 ${h} 0 ${h - cr}`,
    `L 0 ${cr}`,
    `Q 0 0 ${cr} 0`,
    "Z",
  ].join(" ");
}

function topRoundedRectSvg(w: number, h: number, r: number): string {
  const cr = Math.min(r, w / 2, h);
  return [
    `M ${cr} 0`,
    `L ${w - cr} 0`,
    `Q ${w} 0 ${w} ${cr}`,
    `L ${w} ${h}`,
    `L 0 ${h}`,
    `L 0 ${cr}`,
    `Q 0 0 ${cr} 0`,
    "Z",
  ].join(" ");
}

function bottomRoundedRectSvg(w: number, h: number, r: number): string {
  const cr = Math.min(r, w / 2, h);
  return [
    `M 0 0`,
    `L ${w} 0`,
    `L ${w} ${h - cr}`,
    `Q ${w} ${h} ${w - cr} ${h}`,
    `L ${cr} ${h}`,
    `Q 0 ${h} 0 ${h - cr}`,
    "Z",
  ].join(" ");
}

function wrapText(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  fontSize: number,
  maxWidth: number,
  maxLines = 2
): string[] {
  const clean = safeText(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

export async function generateCFOAuditPDF(data: AuditReportData): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("2027 SaaS Sales Tax & Nexus Statement — SaaSTaxCalc.com");
  pdfDoc.setAuthor("SaaSTaxCalc.com");

  // Compact US Letter (612 x 792 pt) — 1-page perfect fit
  const pageW = 612;
  const pageH = 792;
  const margin = 22;
  const contentW = pageW - margin * 2; // 568pt
  const page = pdfDoc.addPage([pageW, pageH]);

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Unified SaaSTaxCalc Sage-Cream & Deep Forest Green Brand Theme
  const C = {
    forest: rgb(0.137, 0.259, 0.169), // #23422B (primary brand dark green)
    forestDark: rgb(0.086, 0.173, 0.11), // #162C1C
    sage: rgb(0.286, 0.416, 0.318), // #496A51
    sageLight: rgb(0.929, 0.953, 0.906), // #EDF3E7
    sagePale: rgb(0.961, 0.973, 0.945), // #F5F8F1
    sageTintStrong: rgb(0.875, 0.918, 0.855), // #DFEAD9
    border: rgb(0.82, 0.867, 0.804), // #D1DDCD
    borderSoft: rgb(0.882, 0.914, 0.867), // #E1E9DD
    headerMuted: rgb(0.79, 0.87, 0.80),
    white: rgb(1, 1, 1),
    ink: rgb(0.067, 0.102, 0.086), // #111A16
    body: rgb(0.23, 0.29, 0.24), // #3B493E
    muted: rgb(0.39, 0.46, 0.41), // #647468
    link: rgb(0.15, 0.39, 0.24), // #26633D
    redBg: rgb(0.996, 0.886, 0.886), // #FEE2E2
    redText: rgb(0.65, 0.11, 0.11), // #A61C1C
    greenBg: rgb(0.863, 0.988, 0.906), // #DCFCE7
    greenText: rgb(0.086, 0.396, 0.204), // #166534
    greenCheck: rgb(0.18, 0.62, 0.31), // #2E9E4F
    amberBg: rgb(0.996, 0.953, 0.78), // #FEF3C7
    amberText: rgb(0.573, 0.251, 0.055), // #92400E
    neutralBg: rgb(0.91, 0.933, 0.902),
    neutralText: rgb(0.25, 0.31, 0.27),
  };

  const linksToAttach: Array<{ rect: [number, number, number, number]; uri: string }> = [];

  const drawCard = (
    x: number,
    topY: number,
    w: number,
    h: number,
    r: number,
    fill: ReturnType<typeof rgb>,
    border?: ReturnType<typeof rgb>,
    borderWidth = 0.85
  ) => {
    page.drawSvgPath(roundedRectSvg(w, h, r), {
      x,
      y: topY,
      color: fill,
      borderColor: border,
      borderWidth: border ? borderWidth : 0,
    });
  };

  const drawTopHeader = (x: number, topY: number, w: number, h: number, r: number) => {
    page.drawSvgPath(topRoundedRectSvg(w, h, r), {
      x,
      y: topY,
      color: C.forest,
    });
  };

  const drawBottomBar = (x: number, topY: number, w: number, h: number, r: number) => {
    page.drawSvgPath(bottomRoundedRectSvg(w, h, r), {
      x,
      y: topY,
      color: C.forest,
    });
  };

  // Subtle warm sage-cream page background
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(0.984, 0.988, 0.976) });

  // =========================================================================
  // 1. TOP DARK FOREST-GREEN HEADER BANNER (height 50pt)
  // =========================================================================
  const headerH = 50;
  page.drawRectangle({ x: 0, y: pageH - headerH, width: pageW, height: headerH, color: C.forest });

  page.drawText("SaaSTaxCalc.com", {
    x: margin,
    y: pageH - 31,
    size: 16,
    font: fontBold,
    color: C.white,
  });

  // Vertical divider
  page.drawLine({
    start: { x: 184, y: pageH - 12 },
    end: { x: 184, y: pageH - 38 },
    thickness: 0.8,
    color: rgb(0.38, 0.52, 0.41),
  });

  page.drawText("Sales Tax & Nexus Statement", {
    x: 200,
    y: pageH - 22,
    size: 11.5,
    font: fontBold,
    color: C.white,
  });
  page.drawText("2027 SaaS Compliance Report", {
    x: 200,
    y: pageH - 36,
    size: 8.8,
    font: fontReg,
    color: C.headerMuted,
  });

  // Right outlined statute pill badge
  const pillText = "CA SB 122  |  CO HB 26-1223";
  const pillW = fontBold.widthOfTextAtSize(pillText, 8.2) + 20;
  const pillX = pageW - margin - pillW;
  drawCard(pillX, pageH - 14, pillW, 22, 6, C.forestDark, rgb(0.55, 0.68, 0.58), 0.75);
  page.drawText(pillText, {
    x: pillX + 10,
    y: pageH - 28,
    size: 8.2,
    font: fontBold,
    color: C.white,
  });

  // =========================================================================
  // 2. TITLE & COMBINED RATE ROW
  // =========================================================================
  const isCA = data.state === "CA" || data.state.toLowerCase().includes("california");
  const stateFull = isCA ? "California" : "Colorado";
  const statuteShort = data.statute || (isCA ? "CA SB 122" : "CO HB 26-1223");
  const countyDisplay = data.county ? `${data.county}${data.county.toLowerCase().includes("county") ? "" : " County"}` : `${stateFull} Jurisdiction`;

  let y = pageH - headerH - 24;
  page.drawText("2027 SaaS Sales Tax & Nexus Statement", {
    x: margin,
    y,
    size: 17.5,
    font: fontBold,
    color: C.forestDark,
  });

  const subMeta = `${safeText(data.city)}, ${stateFull}   |   ${safeText(countyDisplay)}   |   ${safeText(statuteShort)}`;
  page.drawText(subMeta, {
    x: margin,
    y: y - 15,
    size: 9.2,
    font: fontReg,
    color: C.body,
  });

  // Combined Rate Pill on Right
  const rateStr = fmtPct(data.totalRate);
  const crLbl = "Combined Rate";
  const crLblW = fontReg.widthOfTextAtSize(crLbl, 8.8);
  const crValW = fontBold.widthOfTextAtSize(rateStr, 13);
  const crBoxW = crLblW + crValW + 26;
  const crBoxX = pageW - margin - crBoxW;
  drawCard(crBoxX, y + 11, crBoxW, 26, 7, C.sageLight, C.border, 0.8);
  page.drawText(crLbl, {
    x: crBoxX + 10,
    y: y - 5,
    size: 8.8,
    font: fontReg,
    color: C.body,
  });
  page.drawText(rateStr, {
    x: crBoxX + 16 + crLblW,
    y: y - 6,
    size: 13,
    font: fontBold,
    color: C.forestDark,
  });

  // =========================================================================
  // 3. 4-COLUMN KPI SUMMARY STRIP
  // =========================================================================
  y -= 28;
  const kpiH = 50;
  drawCard(margin, y, contentW, kpiH, 9, C.white, C.border, 0.85);

  const totalInvoice = (Number.isFinite(data.invoiceAmount) ? data.invoiceAmount : 0) + (Number.isFinite(data.taxAmount) ? data.taxAmount : 0);
  const annualSalesStr = data.annualSales !== null && Number.isFinite(data.annualSales) ? fmtUsd(data.annualSales) : "Not Entered";

  const kpis = [
    { label: "Illustrative Total", value: fmtUsd(totalInvoice), icon: "layers" as const },
    { label: "Estimated Tax", value: fmtUsd(data.taxAmount), icon: "receipt" as const },
    { label: "Effective Tax Rate", value: rateStr, icon: "percent" as const },
    { label: "Annual Sales", value: annualSalesStr, icon: "layers" as const },
  ];

  const colW = contentW / 4;
  kpis.forEach((kpi, idx) => {
    const cx = margin + idx * colW;
    if (idx > 0) {
      page.drawLine({
        start: { x: cx, y: y - 10 },
        end: { x: cx, y: y - kpiH + 10 },
        thickness: 0.7,
        color: C.borderSoft,
      });
    }

    // Crisp vector icon on left
    const ix = cx + 12;
    const iy = y - 16;
    if (kpi.icon === "layers") {
      page.drawSvgPath("M 8 1 L 15 4.8 L 8 8.6 L 1 4.8 Z M 1 8.5 L 8 12.3 L 15 8.5 M 1 12.2 L 8 16 L 15 12.2", {
        x: ix,
        y: iy,
        borderColor: C.forest,
        borderWidth: 1.15,
      });
    } else if (kpi.icon === "receipt") {
      page.drawSvgPath("M 2 1 L 13 1 L 13 15 L 11 13.5 L 9 15 L 7.5 13.5 L 6 15 L 4 13.5 L 2 15 Z M 4.8 5 L 10.2 5 M 4.8 8.2 L 10.2 8.2", {
        x: ix,
        y: iy,
        borderColor: C.forest,
        borderWidth: 1.1,
      });
    } else {
      page.drawCircle({ x: ix + 8, y: iy - 8, size: 7.5, borderColor: C.forest, borderWidth: 1.15 });
      page.drawText("%", { x: ix + 4.3, y: iy - 11.2, size: 8.5, font: fontBold, color: C.forest });
    }

    page.drawText(kpi.label, {
      x: cx + 34,
      y: y - 19,
      size: 7.8,
      font: fontReg,
      color: C.muted,
    });
    const valSize = kpi.value.length > 11 ? 11.5 : 13.5;
    page.drawText(safeText(kpi.value), {
      x: cx + 34,
      y: y - 36,
      size: valSize,
      font: fontBold,
      color: C.forestDark,
    });
  });

  // =========================================================================
  // 4. TWO-COLUMN MAIN GRID (Calculation Inputs | Estimated SaaS Tax 2027)
  // =========================================================================
  y -= kpiH + 12;
  const gridGap = 12;
  const leftW = 278;
  const rightW = contentW - leftW - gridGap; // 278
  const rightX = margin + leftW + gridGap;
  const mainCardH = 262;
  const cardHdrH = 25;

  // --- LEFT CARD: Calculation Inputs ---
  drawCard(margin, y, leftW, mainCardH, 8, C.white, C.border, 0.9);
  drawTopHeader(margin, y, leftW, cardHdrH, 8);
  page.drawText("Calculation Inputs", {
    x: margin + 12,
    y: y - 16.5,
    size: 10.5,
    font: fontBold,
    color: C.white,
  });
  const statTagW = fontReg.widthOfTextAtSize(safeText(statuteShort), 8.2);
  page.drawText(safeText(statuteShort), {
    x: margin + leftW - statTagW - 12,
    y: y - 16,
    size: 8.2,
    font: fontReg,
    color: C.headerMuted,
  });

  // Key-value inputs table
  const tblX = margin + 9;
  const tblW = leftW - 18;
  const tblTopY = y - cardHdrH - 9;
  const rowH = 19;
  const swDisplay = SOFTWARE_LABELS[data.softwareType] || data.softwareType || "Prewritten SaaS (Taxable)";
  const inputRows: Array<[string, string]> = [
    ["State Law", `${stateFull} (${isCA ? "SB 122" : "HB 26-1223"})`],
    ["Customer City", safeText(data.city)],
    ["County", safeText(countyDisplay)],
    ["Invoice Amount", fmtUsd(data.invoiceAmount)],
    ["Annual Sales", annualSalesStr],
    ["Software Type", safeText(swDisplay)],
    [isCA ? "Buyer > $5M?" : "Local filing treatment", isCA ? (data.singleBuyerOver5M ? "Review threshold result" : "No") : "Confirm with DOR and municipality"],
  ];
  const tblH = inputRows.length * rowH;
  const lblColW = 104;

  // Outer rounded table border + tinted left label column
  drawCard(tblX, tblTopY, tblW, tblH, 6, C.white, C.border, 0.75);
  page.drawRectangle({
    x: tblX + 1,
    y: tblTopY - tblH + 1,
    width: lblColW,
    height: tblH - 2,
    color: C.sagePale,
  });

  inputRows.forEach(([lbl, val], idx) => {
    const ry = tblTopY - idx * rowH;
    if (idx > 0) {
      page.drawLine({
        start: { x: tblX, y: ry },
        end: { x: tblX + tblW, y: ry },
        thickness: 0.55,
        color: C.borderSoft,
      });
    }
    page.drawText(lbl, {
      x: tblX + 8,
      y: ry - 12.8,
      size: 8.1,
      font: fontBold,
      color: C.ink,
    });
    const clippedVal = fontReg.widthOfTextAtSize(val, 8.1) <= tblW - lblColW - 14 ? val : `${val.slice(0, 27)}...`;
    page.drawText(clippedVal, {
      x: tblX + lblColW + 8,
      y: ry - 12.8,
      size: 8.1,
      font: fontReg,
      color: C.body,
    });
  });

  // Invoice Summary sub-card inside Left Card
  const invTopY = tblTopY - tblH - 9;
  const invH = 82;
  drawCard(tblX, invTopY, tblW, invH, 6, C.white, C.border, 0.8);
  page.drawSvgPath(topRoundedRectSvg(tblW, 20, 6), { x: tblX, y: invTopY, color: C.sageLight });
  page.drawText("Invoice Summary", {
    x: tblX + 9,
    y: invTopY - 13.5,
    size: 8.8,
    font: fontBold,
    color: C.forestDark,
  });

  // Subtotal row
  page.drawText("Invoice Subtotal", { x: tblX + 9, y: invTopY - 33, size: 8.2, font: fontReg, color: C.body });
  const subValStr = fmtUsd(data.invoiceAmount);
  page.drawText(subValStr, {
    x: tblX + tblW - 9 - fontReg.widthOfTextAtSize(subValStr, 8.2),
    y: invTopY - 33,
    size: 8.2,
    font: fontReg,
    color: C.ink,
  });
  page.drawLine({ start: { x: tblX, y: invTopY - 39 }, end: { x: tblX + tblW, y: invTopY - 39 }, thickness: 0.55, color: C.borderSoft });

  // Tax row
  page.drawText(`Estimated Tax (${rateStr})`, { x: tblX + 9, y: invTopY - 51.5, size: 8.2, font: fontReg, color: C.body });
  const taxValStr = fmtUsd(data.taxAmount);
  page.drawText(taxValStr, {
    x: tblX + tblW - 9 - fontReg.widthOfTextAtSize(taxValStr, 8.2),
    y: invTopY - 51.5,
    size: 8.2,
    font: fontReg,
    color: C.ink,
  });

  // Bottom dark forest-green total bar
  drawBottomBar(tblX, invTopY - 58, tblW, 24, 6);
  page.drawText("Illustrative Total", { x: tblX + 9, y: invTopY - 73.5, size: 9, font: fontBold, color: C.white });
  const totInvStr = fmtUsd(totalInvoice);
  page.drawText(totInvStr, {
    x: tblX + tblW - 9 - fontBold.widthOfTextAtSize(totInvStr, 9.5),
    y: invTopY - 73.5,
    size: 9.5,
    font: fontBold,
    color: C.white,
  });

  // --- RIGHT CARD: Estimated SaaS Tax (2027) ---
  drawCard(rightX, y, rightW, mainCardH, 8, C.white, C.border, 0.9);
  drawTopHeader(rightX, y, rightW, cardHdrH, 8);
  page.drawText("Illustrative SaaS Tax Amount (2027)", {
    x: rightX + 12,
    y: y - 16.5,
    size: 10.5,
    font: fontBold,
    color: C.white,
  });

  const rxInner = rightX + 9;
  const rwInner = rightW - 18;
  let ry = y - cardHdrH - 9;

  // Highlighted Total Tax box
  const hiH = 48;
  drawCard(rxInner, ry, rwInner, hiH, 6, C.sageLight, C.sage, 0.85);
  page.drawText("Total Tax", {
    x: rxInner + 11,
    y: ry - 14.5,
    size: 8.5,
    font: fontBold,
    color: C.forestDark,
  });
  const bigTaxStr = fmtUsd(data.taxAmount);
  page.drawText(bigTaxStr, {
    x: rxInner + 11,
    y: ry - 37.5,
    size: 20,
    font: fontBold,
    color: C.forestDark,
  });
  const bigTaxW = fontBold.widthOfTextAtSize(bigTaxStr, 20);
  page.drawText(`(${rateStr})`, {
    x: rxInner + 18 + bigTaxW,
    y: ry - 35.5,
    size: 11,
    font: fontReg,
    color: C.body,
  });

  // Rate Breakdown sub-card
  ry -= hiH + 8;
  const rbH = 74;
  drawCard(rxInner, ry, rwInner, rbH, 6, C.white, C.border, 0.8);
  page.drawSvgPath(topRoundedRectSvg(rwInner, 19, 6), { x: rxInner, y: ry, color: C.sageLight });
  page.drawText("Rate Breakdown", {
    x: rxInner + 9,
    y: ry - 13,
    size: 8.8,
    font: fontBold,
    color: C.forestDark,
  });

  const stateTaxAmt = data.invoiceAmount * data.stateRate;
  const distTaxAmt = data.invoiceAmount * data.districtRate;
  const rbRows = [
    { name: `${stateFull} State Tax`, pct: fmtPct(data.stateRate), amt: fmtUsd(stateTaxAmt), bold: false },
    { name: `${safeText(data.city)} ${isCA ? "District" : "Local / District"}`, pct: fmtPct(data.districtRate), amt: fmtUsd(distTaxAmt), bold: false },
    { name: "Total Rate", pct: rateStr, amt: fmtUsd(data.taxAmount), bold: true },
  ];

  rbRows.forEach((row, idx) => {
    const rowTop = ry - 19 - idx * 18.3;
    if (row.bold) {
      page.drawSvgPath(bottomRoundedRectSvg(rwInner, 18.4, 6), { x: rxInner, y: rowTop, color: C.sageTintStrong });
    } else if (idx > 0) {
      page.drawLine({ start: { x: rxInner, y: rowTop }, end: { x: rxInner + rwInner, y: rowTop }, thickness: 0.55, color: C.borderSoft });
    }
    const fnt = row.bold ? fontBold : fontReg;
    const txtY = rowTop - 12.2;
    page.drawText(row.name, { x: rxInner + 9, y: txtY, size: 8.1, font: fnt, color: C.ink });
    const pctW = fnt.widthOfTextAtSize(row.pct, 8.1);
    page.drawText(row.pct, { x: rxInner + rwInner - 72 - pctW, y: txtY, size: 8.1, font: fnt, color: C.ink });
    const amtW = fnt.widthOfTextAtSize(row.amt, 8.1);
    page.drawText(row.amt, { x: rxInner + rwInner - 9 - amtW, y: txtY, size: 8.1, font: fnt, color: C.ink });
  });

  // Nexus & Liability sub-card
  ry -= rbH + 8;
  const nlH = 90;
  drawCard(rxInner, ry, rwInner, nlH, 6, C.white, C.border, 0.8);
  page.drawSvgPath(topRoundedRectSvg(rwInner, 19, 6), { x: rxInner, y: ry, color: C.sageLight });
  page.drawText("Nexus & Liability", {
    x: rxInner + 9,
    y: ry - 13,
    size: 8.8,
    font: fontBold,
    color: C.forestDark,
  });

  // Nexus Row
  const nStatus = data.nexusStatus || (data.nexusTriggered ? "triggered" : data.annualSales !== null ? "below" : "neutral");
  const nBadgeLabel = (data.nexusLabel || (nStatus === "triggered" ? "TRIGGERED" : nStatus === "below" ? "BELOW THRESHOLD" : "ENTER SALES")).toUpperCase();
  const nBg = nStatus === "triggered" ? C.redBg : nStatus === "below" ? C.greenBg : C.neutralBg;
  const nFg = nStatus === "triggered" ? C.redText : nStatus === "below" ? C.greenText : C.neutralText;

  const nRowY = ry - 32;
  page.drawText("Economic Nexus", { x: rxInner + 9, y: nRowY, size: 8.3, font: fontBold, color: C.ink });
  const nLblW = fontBold.widthOfTextAtSize("Economic Nexus", 8.3);
  const nPillW = fontBold.widthOfTextAtSize(nBadgeLabel, 7) + 12;
  drawCard(rxInner + 15 + nLblW, nRowY + 8.5, nPillW, 13, 6.5, nBg);
  page.drawText(nBadgeLabel, { x: rxInner + 21 + nLblW, y: nRowY - 0.5, size: 7, font: fontBold, color: nFg });

  const nDesc =
    data.nexusDescription ||
    (data.annualSales !== null
      ? `${fmtUsd(data.annualSales).replace(".00", "")} vs. ${isCA ? "CA $500,000" : "CO $100,000"} threshold (${data.nexusPercentage}%).`
      : `Enter annual ${isCA ? "California" : "Colorado"} sales to test the ${isCA ? "$500K" : "$100K"} threshold.`);
  const nDescLines = wrapText(nDesc, fontReg, 7.4, rwInner - 18, 2);
  nDescLines.forEach((line, i) => {
    page.drawText(line, { x: rxInner + 9, y: nRowY - 10.5 - i * 9, size: 7.4, font: fontReg, color: C.body });
  });

  // Divider between Nexus and Liability
  page.drawLine({ start: { x: rxInner + 8, y: ry - 54 }, end: { x: rxInner + rwInner - 8, y: ry - 54 }, thickness: 0.55, color: C.borderSoft });

  // Liability Row
  const lTitle = `Liability (${isCA ? "CA SB 122" : "CO HB 26-1223"})`;
  const lBadgeLabel = (data.liabilityLabel || data.liabilityStatus || "VENDOR COLLECTS").toUpperCase();
  const isDirectPay = data.liabilityStatus === "buyer_direct_pay";
  const isExempt = data.liabilityStatus === "exempt" || lBadgeLabel.includes("EXEMPT");
  const isReview = data.liabilityStatus === "review" || data.liabilityStatus === "review_direct_pay" || data.liabilityStatus === "no_nexus";
  const lBg = isDirectPay || isReview ? C.amberBg : isExempt ? C.neutralBg : C.greenBg;
  const lFg = isDirectPay || isReview ? C.amberText : isExempt ? C.neutralText : C.greenText;

  const lRowY = ry - 66;
  page.drawText(lTitle, { x: rxInner + 9, y: lRowY, size: 8.1, font: fontBold, color: C.ink });
  const lLblW = fontBold.widthOfTextAtSize(lTitle, 8.1);
  const lPillW = fontBold.widthOfTextAtSize(safeText(lBadgeLabel), 6.8) + 11;
  drawCard(rxInner + 14 + lLblW, lRowY + 8.3, Math.min(lPillW, rwInner - lLblW - 22), 12.5, 6.2, lBg);
  page.drawText(safeText(lBadgeLabel), { x: rxInner + 19.5 + lLblW, y: lRowY - 0.5, size: 6.8, font: fontBold, color: lFg });

  const lDesc = data.liabilityNote || (isCA ? "Single-buyer sales <= $5M. Vendor collects and remits via CDTFA." : "Vendor collects state and local tax via Colorado SUTS.");
  const lDescLines = wrapText(lDesc, fontReg, 7.4, rwInner - 18, 2);
  lDescLines.forEach((line, i) => {
    page.drawText(line, { x: rxInner + 9, y: lRowY - 10 - i * 9, size: 7.4, font: fontReg, color: C.body });
  });

  // =========================================================================
  // 5. SECONDARY TWO-COLUMN GRID (Key Thresholds | Compliance Checklist)
  // =========================================================================
  y -= mainCardH + 12;
  const secCardH = 148;
  const secLeftW = 264;
  const secRightW = contentW - secLeftW - gridGap; // 292
  const secRightX = margin + secLeftW + gridGap;

  // --- LEFT: Key Thresholds (2027) ---
  drawCard(margin, y, secLeftW, secCardH, 8, C.white, C.border, 0.9);
  drawTopHeader(margin, y, secLeftW, cardHdrH, 8);
  page.drawText("Key Thresholds (2027)", {
    x: margin + 12,
    y: y - 16.5,
    size: 10.2,
    font: fontBold,
    color: C.white,
  });

  const ktX = margin + 9;
  const ktW = secLeftW - 18;
  const ktTopY = y - cardHdrH - 8;
  const ktRowH = 17.8;
  const ktRows: Array<{ label: string; value: string; url?: string }> = [
    { label: "CA Economic Nexus", value: "$500,000 / year" },
    { label: "CA Direct-Pay (CDTFA)", value: "> $5,000,000 (single buyer)" },
    { label: "CO Economic Nexus", value: "$100,000 / year" },
    { label: "CO Negotiated License", value: "Individually negotiated (exempt)" },
    { label: "CA Rate Portal", value: "cdtfa.ca.gov/taxes-and-fees/rates.aspx", url: "https://www.cdtfa.ca.gov/taxes-and-fees/rates.aspx" },
    { label: "CO Rate Portal", value: "tax.colorado.gov/DR1002", url: "https://tax.colorado.gov/DR1002" },
  ];
  const ktH = ktRows.length * ktRowH;
  const ktLblW = 105;

  drawCard(ktX, ktTopY, ktW, ktH, 5, C.white, C.border, 0.75);
  page.drawRectangle({ x: ktX + 1, y: ktTopY - ktH + 1, width: ktLblW, height: ktH - 2, color: C.sagePale });

  ktRows.forEach((row, idx) => {
    const rTop = ktTopY - idx * ktRowH;
    if (idx > 0) {
      page.drawLine({ start: { x: ktX, y: rTop }, end: { x: ktX + ktW, y: rTop }, thickness: 0.55, color: C.borderSoft });
    }
    page.drawText(row.label, { x: ktX + 6, y: rTop - 12, size: 7.4, font: fontBold, color: C.ink });
    const valX = ktX + ktLblW + 6;
    const valY = rTop - 12;
    const valSize = row.url ? 6.8 : 7.4;
    page.drawText(row.value, {
      x: valX,
      y: valY,
      size: valSize,
      font: fontReg,
      color: row.url ? C.link : C.body,
    });
    if (row.url) {
      const vw = fontReg.widthOfTextAtSize(row.value, valSize);
      page.drawLine({ start: { x: valX, y: valY - 1.5 }, end: { x: valX + vw, y: valY - 1.5 }, thickness: 0.45, color: C.link });
      linksToAttach.push({ rect: [valX, valY - 3, valX + vw, valY + 9], uri: row.url });
    }
  });

  // --- RIGHT: Compliance Checklist & Verification Notes ---
  drawCard(secRightX, y, secRightW, secCardH, 8, C.white, C.border, 0.9);
  drawTopHeader(secRightX, y, secRightW, cardHdrH, 8);
  page.drawText("Compliance Checklist & Verification Notes", {
    x: secRightX + 12,
    y: y - 16.5,
    size: 10.2,
    font: fontBold,
    color: C.white,
  });

  const checks = [
    "Verify street-level address: CA district tax lines often split 5-digit ZIP codes; confirm edge addresses via CDTFA.",
    "Check physical presence: Even 1 remote W-2 employee in California creates nexus below the $500,000 threshold.",
    "Archive certificates: Keep signed CDTFA Use Tax Direct Pay Permits (> $5M buyers) or resale certificates before $0-tax invoicing.",
    "Separate invoice SKUs: Keep exempt custom software or non-CA seat deployments on separate lines from prewritten SaaS.",
  ];

  let cy = y - cardHdrH - 11;
  checks.forEach((note, idx) => {
    const cx = secRightX + 12;
    // Green rounded square checkbox
    drawCard(cx, cy + 1, 12, 12, 3, C.greenCheck);
    page.drawSvgPath("M 2.6 6.2 L 5.0 8.6 L 9.4 3.4", {
      x: cx,
      y: cy + 1,
      borderColor: C.white,
      borderWidth: 1.35,
    });

    const lines = wrapText(note, fontReg, 7.6, secRightW - 38, 2);
    lines.forEach((line, li) => {
      page.drawText(line, { x: cx + 18, y: cy - 6 - li * 9.5, size: 7.6, font: fontReg, color: C.body });
    });

    if (idx < checks.length - 1) {
      page.drawLine({
        start: { x: secRightX + 12, y: cy - 21.5 },
        end: { x: secRightX + secRightW - 12, y: cy - 21.5 },
        thickness: 0.5,
        color: C.borderSoft,
      });
    }
    cy -= 28.5;
  });

  // =========================================================================
  // 6. BOTTOM BENCHMARK CARD: 2027 Major City Benchmark Rates
  // =========================================================================
  y -= secCardH + 12;
  const benchH = 78;
  drawCard(margin, y, contentW, benchH, 8, C.white, C.border, 0.9);
  drawTopHeader(margin, y, contentW, 23, 8);
  page.drawText("2027 Major City Benchmark Rates (California SB 122 & Colorado HB 26-1223)", {
    x: margin + 12,
    y: y - 15,
    size: 9.8,
    font: fontBold,
    color: C.white,
  });
  const verTxt = "Verified 2027 Rates";
  const verW = fontReg.widthOfTextAtSize(verTxt, 7.8);
  page.drawText(verTxt, {
    x: margin + contentW - verW - 12,
    y: y - 14.8,
    size: 7.8,
    font: fontReg,
    color: C.headerMuted,
  });

  const lookupRate = (list: typeof CA_RATES, city: string, fallback: number) =>
    list.find((c) => c.city === city)?.totalRate ?? fallback;

  const benchGrid = [
    [
      { label: "San Francisco, CA", city: "San Francisco", state: "CA", rate: lookupRate(CA_RATES, "San Francisco", 0.08625) },
      { label: "Los Angeles, CA", city: "Los Angeles", state: "CA", rate: lookupRate(CA_RATES, "Los Angeles", 0.1025) },
      { label: "San Jose, CA", city: "San Jose", state: "CA", rate: lookupRate(CA_RATES, "San Jose", 0.10) },
      { label: "Oakland, CA", city: "Oakland", state: "CA", rate: lookupRate(CA_RATES, "Oakland", 0.1075) },
    ],
    [
      { label: "Denver, CO", city: "Denver", state: "CO", rate: lookupRate(CO_RATES, "Denver", 0.0915) },
      { label: "Boulder, CO", city: "Boulder", state: "CO", rate: lookupRate(CO_RATES, "Boulder", 0.09195) },
      { label: "Colorado Springs, CO", city: "Colorado Springs", state: "CO", rate: lookupRate(CO_RATES, "Colorado Springs", 0.082) },
      { label: "Aurora, CO", city: "Aurora", state: "CO", rate: lookupRate(CO_RATES, "Aurora", 0.08) },
    ],
  ];

  const bTblX = margin + 9;
  const bTblW = contentW - 18;
  const bTblTop = y - 30;
  const bRowH = 20;
  const bColW = bTblW / 4;

  drawCard(bTblX, bTblTop, bTblW, bRowH * 2, 5, C.white, C.borderSoft, 0.75);
  page.drawLine({ start: { x: bTblX, y: bTblTop - bRowH }, end: { x: bTblX + bTblW, y: bTblTop - bRowH }, thickness: 0.6, color: C.borderSoft });

  benchGrid.forEach((row, rIdx) => {
    const rTop = bTblTop - rIdx * bRowH;
    row.forEach((cell, cIdx) => {
      const cx = bTblX + cIdx * bColW;
      const isSelected = cell.city.toLowerCase() === data.city.toLowerCase() && ((cell.state === "CA") === isCA);
      if (isSelected) {
        page.drawRectangle({ x: cx + 1, y: rTop - bRowH + 1, width: bColW - 2, height: bRowH - 2, color: C.sageTintStrong });
      }
      if (cIdx > 0) {
        page.drawLine({ start: { x: cx, y: rTop }, end: { x: cx, y: rTop - bRowH }, thickness: 0.55, color: C.borderSoft });
      }
      const rateLabel = fmtPct(cell.rate);
      const rW = fontBold.widthOfTextAtSize(rateLabel, 8);
      page.drawText(cell.label, {
        x: cx + 7,
        y: rTop - 13,
        size: 7.7,
        font: isSelected ? fontBold : fontReg,
        color: isSelected ? C.forestDark : C.ink,
      });
      page.drawText(rateLabel, {
        x: cx + bColW - 7 - rW,
        y: rTop - 13,
        size: 8,
        font: fontBold,
        color: C.forestDark,
      });
    });
  });

  // =========================================================================
  // 7. FOOTER DISCLAIMER + CLICKABLE WEBSITE LINK
  // =========================================================================
  const footLineY = 44;
  page.drawLine({ start: { x: margin, y: footLineY }, end: { x: pageW - margin, y: footLineY }, thickness: 0.7, color: C.border });

  // (i) circle icon
  page.drawCircle({ x: margin + 7, y: 27, size: 6.2, borderColor: C.sage, borderWidth: 0.9 });
  page.drawText("i", { x: margin + 5.6, y: 24.3, size: 7.5, font: fontBold, color: C.sage });

  page.drawText("© 2027 SaaSTaxCalc.com - Educational estimate only (not CPA or legal advice).", {
    x: margin + 19,
    y: 29.5,
    size: 7.4,
    font: fontBold,
    color: C.ink,
  });
  page.drawText("Verify final rates with CDTFA or Colorado DOR.", {
    x: margin + 19,
    y: 19.5,
    size: 7.3,
    font: fontReg,
    color: C.muted,
  });

  // Vertical divider + clickable URL on right
  const urlTxt = "https://saastaxcalc.com";
  const urlW = fontBold.widthOfTextAtSize(urlTxt, 8.2);
  const urlX = pageW - margin - urlW;
  page.drawLine({ start: { x: urlX - 16, y: 36 }, end: { x: urlX - 16, y: 17 }, thickness: 0.7, color: C.border });
  page.drawText(urlTxt, { x: urlX, y: 24.5, size: 8.2, font: fontBold, color: C.link });
  page.drawLine({ start: { x: urlX, y: 22.8 }, end: { x: urlX + urlW, y: 22.8 }, thickness: 0.55, color: C.link });
  linksToAttach.push({ rect: [urlX, 18, urlX + urlW, 35], uri: "https://saastaxcalc.com" });

  // Attach all clickable PDF URI link annotations
  if (linksToAttach.length > 0) {
    const annotRefs = linksToAttach.map((lnk) => {
      const annot = pdfDoc.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: lnk.rect,
        Border: [0, 0, 0],
        A: {
          Type: "Action",
          S: "URI",
          URI: PDFString.of(lnk.uri),
        },
      });
      return pdfDoc.context.register(annot);
    });
    page.node.set(PDFName.of("Annots"), pdfDoc.context.obj(annotRefs));
  }

  return await pdfDoc.save();
}

export interface TaxSummaryPdfInput {
  state: string;
  cityRate: { city: string; county?: string; totalRate?: number; stateRate?: number; districtRate?: number };
  invoiceAmount: number;
  annualSales: number | null;
  softwareType: string;
  exceedsFiveMillion: boolean;
  result: {
    totalTax?: number;
    taxAmount?: number;
    estimatedTax?: number;
    effectiveRate?: number;
    stateRate?: number;
    localRate?: number;
    nexusStatus?: "neutral" | "triggered" | "below";
    nexusLabel?: string;
    nexusDescription?: string;
    liabilityStatus?: string;
    liabilityLabel?: string;
    liabilityDescription?: string;
    explanation?: string;
  };
}

export async function generateTaxSummaryPdf(input: TaxSummaryPdfInput): Promise<Uint8Array> {
  const isCA = input.state === "CA";
  const threshold = isCA ? 500_000 : 100_000;
  const sales = input.annualSales;
  const nexusPct = sales !== null ? Math.round((sales / threshold) * 100) : 0;
  const nexusTriggered =
    input.result.nexusStatus === "triggered" || (sales !== null && sales > threshold);

  return generateCFOAuditPDF({
    state: input.state,
    statute: isCA ? "CA SB 122" : "CO HB 26-1223",
    city: input.cityRate.city,
    county: input.cityRate.county || "",
    invoiceAmount: input.invoiceAmount,
    annualSales: sales,
    softwareType: input.softwareType,
    singleBuyerOver5M: input.exceedsFiveMillion,
    stateRate: input.result.stateRate ?? input.cityRate.stateRate ?? 0,
    districtRate: input.result.localRate ?? input.cityRate.districtRate ?? 0,
    totalRate: input.result.effectiveRate ?? input.cityRate.totalRate ?? 0,
    taxAmount: input.result.totalTax ?? input.result.taxAmount ?? input.result.estimatedTax ?? 0,
    nexusTriggered,
    nexusStatus: input.result.nexusStatus,
    nexusThreshold: threshold,
    nexusPercentage: nexusPct,
    nexusLabel: input.result.nexusLabel,
    nexusDescription: input.result.nexusDescription,
    liabilityStatus: input.result.liabilityStatus || "vendor",
    liabilityLabel: input.result.liabilityLabel,
    liabilityNote: input.result.liabilityDescription || input.result.explanation || "",
  });
}
