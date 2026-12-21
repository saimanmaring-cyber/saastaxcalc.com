import usStatesMapRaw from "@/data/us_states_map.json";

export interface PdfReadinessAnswers {
  statesFocus: "ca" | "co" | "both" | "unsure";
  caRevenue: "under_100k" | "100k_500k" | "over_500k" | "over_5m";
  coRevenue: "none" | "under_100k" | "over_100k";
  customerMix: "b2b_only" | "mixed" | "b2c";
  contractType: "clickwrap" | "negotiated_msa" | "reseller_channel";
  certStatus: "none" | "scattered" | "automated";
  painPoints: string[];
}

export interface PdfPainSolutionItem {
  id: string;
  painLabel: string;
  howWeSolve: string;
  featureTag: string;
}

export interface PdfReadinessResult {
  score: number;
  riskLevel: "Low Risk" | "Moderate Risk" | "High Audit Exposure";
  pillars: {
    nexus: number;
    exemption: number;
    audit: number;
  };
  caStatus: string;
  coStatus: string;
  headline: string;
  findings: string[];
  actionSteps: string[];
  painSolutions: PdfPainSolutionItem[];
  recommendedPlan: "starter" | "growth" | "firm";
}

export interface AuditPdfInput {
  fullName: string;
  companyName: string;
  email: string;
  answers: PdfReadinessAnswers;
  result: PdfReadinessResult;
  downloadDate?: Date;
}

interface UsStateShape {
  code: string;
  d: string;
}

const US_SHAPES = usStatesMapRaw as UsStateShape[];
const CA_RAW_PATH = US_SHAPES.find((s) => s.code === "CA")?.d || "";
const CO_RAW_PATH = US_SHAPES.find((s) => s.code === "CO")?.d || "";

const REGISTER_HOST = "saastaxcalc.com";
const REGISTER_PATH = "/exemptions/signup/";
const REGISTER_DISPLAY = `${REGISTER_HOST}${REGISTER_PATH}`;
const REGISTER_URL = `https://${REGISTER_DISPLAY}`;

const PAIN_SHORT_SUBTITLES: Record<string, string> = {
  chasing_buyers: "Manual follow-ups, scattered files, and low response rates.",
  avalara_cost: "High annual contracts, onboarding fees, and surprise renewal hikes.",
  scattered_pdfs: "Unverified PDFs, missed expiration dates, and lost email threads.",
  new_2027_laws: "Complex, state-specific rules and new 2027 exemption forms.",
  audit_scramble: "Files in different folders, hard to compile quickly for auditors.",
};

const PAIN_SHORT_TITLES: Record<string, string> = {
  chasing_buyers: "Chasing customers over email for signed forms",
  avalara_cost: "Paying $8K-$15K/yr to legacy vendors like Avalara",
  scattered_pdfs: "Certificates scattered in Drive with missed renewals",
  new_2027_laws: "Navigating 2027 CA SB 122 & CO Negotiated MSAs",
  audit_scramble: "Scrambling to pull PDFs & Tax IDs when an auditor knocks",
};

const SOLUTION_SHORT_COPY: Record<string, string> = {
  chasing_buyers:
    "Send a branded upload link - buyers sign or upload their official state PDF in 45 seconds.",
  avalara_cost:
    "Self-serve collection, renewal reminders, and Audit ZIPs from $29-$149/mo with zero lock-in.",
  scattered_pdfs:
    "Centralize every PDF in one library with automatic 60, 30, and 7-day renewal reminders.",
  new_2027_laws:
    "Pre-configured workflows for CA CDTFA-230, $5M Direct-Pay, Colorado DR 5002, and MSAs.",
  audit_scramble:
    "A state-filtered package of available documents and activity records. Review tax IDs and source records separately; the export does not establish legal validity or completeness.",
};

interface StructuredAction {
  title: string;
  subtitle: string;
  priority: "High Priority" | "Medium Priority" | "Recommended";
}

function buildDynamicActions(answers: PdfReadinessAnswers, result: PdfReadinessResult): StructuredAction[] {
  const items: StructuredAction[] = [];

  if (answers.caRevenue === "over_5m") {
    items.push({
      title: "Collect CDTFA-400-DP Direct-Pay Permits for >$5M CA accounts",
      subtitle: "Document enterprise buyers shifting California use-tax liability before Jan 1, 2027.",
      priority: "High Priority",
    });
  } else if (answers.caRevenue === "over_500k") {
    items.push({
      title: "Register for a California Seller's Permit with CDTFA",
      subtitle: "Verify every exempt CA account has a signed CDTFA-230 on file.",
      priority: "High Priority",
    });
  } else if (answers.caRevenue === "100k_500k" && answers.statesFocus !== "co") {
    items.push({
      title: "Track trailing 12-month California sales against $500K nexus",
      subtitle: "Pre-collect CDTFA-230 resale certificates from top B2B accounts before crossing $500K.",
      priority: "Medium Priority",
    });
  }

  if (answers.coRevenue === "over_100k") {
    if (answers.contractType === "negotiated_msa") {
      items.push({
        title: "Archive countersigned Colorado MSAs",
        subtitle: "Keep negotiated enterprise contracts alongside Form DR 5002 in an audit-ready archive.",
        priority: "Medium Priority",
      });
    } else {
      items.push({
        title: "Register via Colorado SUTS & collect Form DR 5002",
        subtitle: "Prepare for destination-based state + home-rule tax on clickwrap SaaS invoices.",
        priority: "High Priority",
      });
    }
  } else if (answers.coRevenue === "under_100k" && answers.statesFocus !== "ca") {
    items.push({
      title: "Monitor Colorado's $100K economic nexus threshold",
      subtitle: "Review quarterly Colorado retail sales and retain signed MSAs for B2B buyers.",
      priority: "Recommended",
    });
  }

  if (answers.customerMix !== "b2c") {
    if (answers.certStatus === "none") {
      items.push({
        title: "Send 1-click upload links to all tax-exempt B2B customers",
        subtitle: "Replace informal billing toggles with signed state certificates to eliminate back-tax exposure.",
        priority: "High Priority",
      });
    } else if (answers.certStatus === "scattered") {
      items.push({
        title: "Centralize & validate scattered exemption PDFs",
        subtitle: "Audit existing Drive/email certificates for valid signatures, Tax IDs, and expiration dates.",
        priority: "Medium Priority",
      });
    }
  } else {
    items.push({
      title: "Verify destination tax rates for CA & CO B2C invoices",
      subtitle: "Confirm city and special-district rates are configured in your billing engine before Jan 1, 2027.",
      priority: "Medium Priority",
    });
  }

  if (answers.contractType === "reseller_channel") {
    items.push({
      title: "Collect MTC Uniform Resale Certificates from channel partners",
      subtitle: "Keep each reseller's certificate and supporting records together, then review them against current state requirements.",
      priority: "High Priority",
    });
  }

  if (items.length === 0) {
    items.push({
      title: "Review California ($500K) & Colorado ($100K) nexus quarterly",
      subtitle: "Maintain a clean exemption certificate library ahead of January 1, 2027 enforcement.",
      priority: "Recommended",
    });
  }

  // Keep top 2-3 most relevant items so the 1-page executive PDF stays balanced & uncluttered
  const maxItems = items.length >= 3 && result.painSolutions.length <= 2 ? 3 : Math.min(items.length, 3);
  return items.slice(0, maxItems);
}

/** Sanitize text for WinAnsi (Standard Helvetica) so pdf-lib never throws on exotic Unicode */
function safeText(raw: string): string {
  return (raw || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, " - ")
    .replace(/\u2013/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\u00A0/g, " ")
    .replace(/[^\x20-\x7E\xA1-\xFF]/g, "");
}

/** Shift an absolute M/L/Z SVG path so its top-left bounding box starts at (0, 0) */
function normalizeSvgPath(d: string): { path: string; width: number; height: number } {
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  if (nums.length < 2) return { path: "", width: 1, height: 1 };
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < nums.length; i += 2) {
    const x = nums[i];
    const y = nums[i + 1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  let idx = 0;
  const shifted = d.replace(/-?\d+(?:\.\d+)?/g, (token) => {
    const val = parseFloat(token);
    const out = idx % 2 === 0 ? val - minX : val - minY;
    idx += 1;
    return out.toFixed(2);
  });
  return {
    path: shifted,
    width: Math.max(1, maxX - minX),
    height: Math.max(1, maxY - minY),
  };
}

/** Build an SVG rounded-rectangle path with origin at top-left (0, 0) */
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

/** Word-wrap text to fit maxWidth in points */
function wrapText(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  fontSize: number,
  maxWidth: number,
  maxLines = 3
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
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function generateReportId(email: string, date: Date): string {
  const seed = `${email}-${date.getFullYear()}-${date.getMonth()}-${date.getDate()}-${date.getMinutes()}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 90000;
  }
  const num = String(10000 + Math.abs(hash)).slice(0, 5);
  return `STC-2027-${num}`;
}

export async function generateAuditReportPdf(input: AuditPdfInput): Promise<Uint8Array> {
  const { PDFDocument, PDFName, PDFString, StandardFonts, rgb } = await import("pdf-lib");

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("2027 SaaS Sales Tax Audit Report — SaaSTaxCalc.com");
  pdfDoc.setAuthor("SaaSTaxCalc.com");

  const pageW = 612;
  const pageH = 792;
  const margin = 28;
  const contentW = pageW - margin * 2; // 556pt
  const page = pdfDoc.addPage([pageW, pageH]);

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Unified SaaSTaxCalc Sage-Cream & Deep Forest Green Brand Theme
  const C = {
    navy: rgb(0.137, 0.259, 0.169), // #23422B (Deep Forest Green)
    navyMid: rgb(0.286, 0.416, 0.318), // #496A51 (Mid Sage)
    headerMuted: rgb(0.79, 0.87, 0.80),
    white: rgb(1, 1, 1),
    textDark: rgb(0.067, 0.102, 0.086), // #111A16
    textBody: rgb(0.23, 0.29, 0.24), // #3B493E
    textMuted: rgb(0.39, 0.46, 0.41), // #647468
    iceBg: rgb(0.929, 0.953, 0.906), // #EDF3E7 (Soft Sage Surface)
    iceBorder: rgb(0.82, 0.867, 0.804), // #D1DDCD
    slateBg: rgb(0.961, 0.973, 0.945), // #F5F8F1 (Sage-Cream Surface)
    slateBorder: rgb(0.86, 0.895, 0.845),
    pillBlueBg: rgb(0.875, 0.918, 0.855), // #DFEAD9
    redBg: rgb(0.992, 0.949, 0.949), // #FDF2F2
    redBorder: rgb(0.96, 0.84, 0.84),
    redText: rgb(0.6, 0.11, 0.11), // #991B1B
    redPillBg: rgb(0.996, 0.886, 0.886),
    greenBg: rgb(0.933, 0.976, 0.937), // #EEF9EF
    greenBorder: rgb(0.76, 0.88, 0.78),
    greenText: rgb(0.086, 0.396, 0.204), // #166534
    greenBar: rgb(0.18, 0.62, 0.31), // #2E9E4F
    greenPillBg: rgb(0.863, 0.988, 0.906),
    amberPillBg: rgb(0.996, 0.945, 0.78),
    amberText: rgb(0.573, 0.251, 0.055),
    amberBar: rgb(0.85, 0.56, 0.08),
    blueBar: rgb(0.286, 0.416, 0.318), // Mid Sage for mid-range bars
    barTrack: rgb(0.88, 0.91, 0.865),
    linkBlue: rgb(0.15, 0.39, 0.24),
  };

  // Subtle warm sage-cream page backdrop
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: rgb(0.984, 0.988, 0.976) });

  const now = input.downloadDate || new Date();
  const formattedDate = now.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const reportId = generateReportId(input.email, now);

  // Helper to draw a rounded rectangle with top-left at (x, topY)
  const drawCard = (
    x: number,
    topY: number,
    w: number,
    h: number,
    r: number,
    fill: ReturnType<typeof rgb>,
    border?: ReturnType<typeof rgb>,
    borderWidth = 0.8
  ) => {
    page.drawSvgPath(roundedRectSvg(w, h, r), {
      x,
      y: topY,
      color: fill,
      borderColor: border,
      borderWidth: border ? borderWidth : 0,
    });
  };

  // =========================================================================
  // 1. TOP DARK NAVY HEADER BAR (height 64pt)
  // =========================================================================
  const headerH = 64;
  page.drawRectangle({ x: 0, y: pageH - headerH, width: pageW, height: headerH, color: C.navy });

  page.drawText("SaaSTaxCalc.com", {
    x: margin,
    y: pageH - 38,
    size: 16.5,
    font: fontBold,
    color: C.white,
  });

  // Vertical divider
  page.drawLine({
    start: { x: 186, y: pageH - 14 },
    end: { x: 186, y: pageH - 50 },
    thickness: 0.9,
    color: rgb(0.28, 0.4, 0.58),
  });

  page.drawText("AUDIT REPORT", {
    x: 202,
    y: pageH - 24,
    size: 7.5,
    font: fontBold,
    color: C.headerMuted,
  });
  page.drawText("2027 SaaS Sales Tax Audit Report", {
    x: 202,
    y: pageH - 44,
    size: 15,
    font: fontBold,
    color: C.white,
  });

  // Calendar icon (crisp vector) + Dynamic Download Date on right
  const calX = 492;
  const calTopY = pageH - 22;
  page.drawSvgPath("M 2 3 L 14 3 L 14 14 L 2 14 Z M 2 6.5 L 14 6.5 M 5 1.5 L 5 4.2 M 11 1.5 L 11 4.2", {
    x: calX,
    y: calTopY,
    scale: 1.0,
    borderColor: C.headerMuted,
    borderWidth: 1.1,
  });

  page.drawText("Report Date", {
    x: 514,
    y: pageH - 24,
    size: 7.5,
    font: fontReg,
    color: C.headerMuted,
  });
  page.drawText(safeText(formattedDate), {
    x: 514,
    y: pageH - 38,
    size: 9.5,
    font: fontBold,
    color: C.white,
  });

  // =========================================================================
  // 2. PREPARED-FOR SUB-BAR (height 32pt)
  // =========================================================================
  const subBarTop = pageH - headerH;
  const subBarH = 32;
  page.drawRectangle({
    x: 0,
    y: subBarTop - subBarH,
    width: pageW,
    height: subBarH,
    color: C.slateBg,
  });
  page.drawLine({
    start: { x: 0, y: subBarTop - subBarH },
    end: { x: pageW, y: subBarTop - subBarH },
    thickness: 0.75,
    color: C.slateBorder,
  });

  const namePart = safeText(input.fullName.trim() || "Finance Team");
  const companyPart = safeText(input.companyName.trim());
  const identityStr = companyPart ? `${namePart} - ${companyPart}` : namePart;
  const emailPart = safeText(input.email.trim());

  let cursorX = margin;
  const subTextY = subBarTop - 20;
  const prepLabel = "Prepared for: ";
  page.drawText(prepLabel, { x: cursorX, y: subTextY, size: 9, font: fontBold, color: C.textDark });
  cursorX += fontBold.widthOfTextAtSize(prepLabel, 9);

  page.drawText(identityStr, { x: cursorX, y: subTextY, size: 9, font: fontBold, color: C.textDark });
  cursorX += fontBold.widthOfTextAtSize(identityStr, 9) + 6;

  if (emailPart) {
    const emailDisplay = `(${emailPart})`;
    const maxEmailW = 438 - cursorX;
    if (maxEmailW > 40) {
      const clipped =
        fontReg.widthOfTextAtSize(emailDisplay, 8.5) <= maxEmailW
          ? emailDisplay
          : `${emailDisplay.slice(0, 26)}...)`;
      page.drawText(clipped, { x: cursorX, y: subTextY, size: 8.5, font: fontReg, color: C.linkBlue });
    }
  }

  // Report ID pill on right
  const ridText = `Report ID: ${reportId}`;
  const ridW = fontBold.widthOfTextAtSize(ridText, 7.8) + 18;
  drawCard(pageW - margin - ridW, subBarTop - 6, ridW, 20, 10, C.pillBlueBg, C.iceBorder, 0.7);
  page.drawText(ridText, {
    x: pageW - margin - ridW + 9,
    y: subBarTop - 19,
    size: 7.8,
    font: fontBold,
    color: C.navyMid,
  });

  // =========================================================================
  // 3. ROW 1: COMPLIANCE SCORE CARD + 3 PILLAR PROGRESS BARS
  // =========================================================================
  let y = subBarTop - subBarH - 16; // 680
  const scoreCardH = 98;
  const leftCardW = 210;
  const rightCardW = contentW - leftCardW - 14; // 332
  const rightCardX = margin + leftCardW + 14;

  // Left Score Card
  drawCard(margin, y, leftCardW, scoreCardH, 10, C.iceBg, C.iceBorder, 0.9);
  page.drawText("Compliance Score", {
    x: margin + 16,
    y: y - 22,
    size: 11.5,
    font: fontBold,
    color: C.navy,
  });

  const scoreStr = String(input.result.score);
  page.drawText(scoreStr, {
    x: margin + 16,
    y: y - 56,
    size: 30,
    font: fontBold,
    color: C.navy,
  });
  const scoreNumW = fontBold.widthOfTextAtSize(scoreStr, 30);
  page.drawText(" / 100", {
    x: margin + 16 + scoreNumW + 2,
    y: y - 55,
    size: 20,
    font: fontBold,
    color: C.navy,
  });

  // Dynamic Risk Pill
  const riskLevel = input.result.riskLevel;
  const isLow = riskLevel === "Low Risk";
  const isMod = riskLevel === "Moderate Risk";
  const pillBg = isLow ? C.greenPillBg : isMod ? C.amberPillBg : C.redPillBg;
  const pillFg = isLow ? C.greenText : isMod ? C.amberText : C.redText;
  const riskLabel = safeText(riskLevel);
  const riskPillW = fontBold.widthOfTextAtSize(riskLabel, 9.2) + 32;

  drawCard(margin + 16, y - 68, riskPillW, 20, 10, pillBg);
  // Small circle icon inside risk pill
  page.drawCircle({
    x: margin + 27,
    y: y - 78,
    size: 5.2,
    borderColor: pillFg,
    borderWidth: 1.1,
  });
  if (isLow) {
    page.drawSvgPath("M 0 2.5 L 2 4.5 L 5.5 0.5", {
      x: margin + 24.3,
      y: y - 75.5,
      borderColor: pillFg,
      borderWidth: 1.15,
    });
  } else {
    page.drawLine({
      start: { x: margin + 27, y: y - 74.8 },
      end: { x: margin + 27, y: y - 78.6 },
      thickness: 1.2,
      color: pillFg,
    });
    page.drawCircle({ x: margin + 27, y: y - 80.5, size: 0.8, color: pillFg });
  }
  page.drawText(riskLabel, {
    x: margin + 37,
    y: y - 81.2,
    size: 9.2,
    font: fontBold,
    color: pillFg,
  });

  // Right Pillars Card
  drawCard(rightCardX, y, rightCardW, scoreCardH, 10, C.slateBg, C.slateBorder, 0.9);
  const pillars = [
    { label: "Nexus Exposure", score: input.result.pillars.nexus, icon: "user" as const },
    { label: "Exemption Defense", score: input.result.pillars.exemption, icon: "shield" as const },
    { label: "Audit Readiness", score: input.result.pillars.audit, icon: "check" as const },
  ];

  pillars.forEach((p, idx) => {
    const rowTopY = y - 14 - idx * 29;
    const midY = rowTopY - 9;

    // Row icon
    const ix = rightCardX + 14;
    if (p.icon === "user") {
      page.drawCircle({ x: ix + 5, y: midY + 3, size: 2.6, borderColor: C.navy, borderWidth: 1.0 });
      page.drawSvgPath("M 0.5 7.5 Q 5 3.5 9.5 7.5", {
        x: ix,
        y: midY + 2,
        borderColor: C.navy,
        borderWidth: 1.0,
      });
    } else if (p.icon === "shield") {
      page.drawSvgPath("M 5 0 L 9.5 2 L 9.5 5.5 C 9.5 8.2 7.5 10.2 5 11 C 2.5 10.2 0.5 8.2 0.5 5.5 L 0.5 2 Z", {
        x: ix,
        y: midY + 5.5,
        borderColor: C.navy,
        borderWidth: 1.0,
      });
      page.drawSvgPath("M 2.8 5.6 L 4.4 7.2 L 7.4 3.8", {
        x: ix,
        y: midY + 5.5,
        borderColor: C.navy,
        borderWidth: 1.0,
      });
    } else {
      page.drawCircle({ x: ix + 5, y: midY, size: 5.2, borderColor: C.navy, borderWidth: 1.0 });
      page.drawSvgPath("M 2.5 5.2 L 4.3 7.0 L 7.5 3.4", {
        x: ix,
        y: midY + 5.2,
        borderColor: C.navy,
        borderWidth: 1.0,
      });
    }

    page.drawText(p.label, {
      x: rightCardX + 32,
      y: midY - 3,
      size: 9.2,
      font: fontBold,
      color: C.textDark,
    });

    const valStr = `${p.score} / 100`;
    page.drawText(valStr, {
      x: rightCardX + 148,
      y: midY - 3,
      size: 9.2,
      font: fontBold,
      color: C.navy,
    });

    // Progress bar
    const barX = rightCardX + 200;
    const barW = 116;
    const barH = 7;
    const pct = Math.max(0.06, Math.min(1, p.score / 100));
    const barColor = p.score >= 75 ? C.greenBar : p.score >= 48 ? C.blueBar : C.amberBar;
    drawCard(barX, midY + 3.5, barW, barH, 3.5, C.barTrack);
    drawCard(barX, midY + 3.5, Math.max(7, barW * pct), barH, 3.5, barColor);

    if (idx < 2) {
      page.drawLine({
        start: { x: rightCardX + 14, y: rowTopY - 22 },
        end: { x: rightCardX + rightCardW - 14, y: rowTopY - 22 },
        thickness: 0.6,
        color: C.slateBorder,
      });
    }
  });

  // =========================================================================
  // 4. STATE SNAPSHOT (Real Official U.S. Census Bureau CA & CO Maps)
  // =========================================================================
  y -= scoreCardH + 22;
  page.drawText("State Snapshot", {
    x: margin,
    y,
    size: 13,
    font: fontBold,
    color: C.navy,
  });

  y -= 10;
  const stateCardH = 54;
  const stateCardW = (contentW - 12) / 2; // 272pt
  const caNorm = normalizeSvgPath(CA_RAW_PATH);
  const coNorm = normalizeSvgPath(CO_RAW_PATH);

  // California Card
  drawCard(margin, y, stateCardW, stateCardH, 9, C.iceBg, C.iceBorder, 0.9);
  if (caNorm.path) {
    const targetH = 34;
    const scale = targetH / caNorm.height;
    const drawnW = caNorm.width * scale;
    const mapX = margin + 16 + (28 - drawnW) / 2;
    const mapTopY = y - (stateCardH - targetH) / 2;
    page.drawSvgPath(caNorm.path, {
      x: mapX,
      y: mapTopY,
      scale,
      borderColor: C.navy,
      borderWidth: 1.15 / scale,
    });
  }
  page.drawText("California (SB 122)", {
    x: margin + 56,
    y: y - 22,
    size: 10.5,
    font: fontBold,
    color: C.navy,
  });
  const caDisplayStatus =
    input.answers.statesFocus === "co" && input.answers.caRevenue === "under_100k"
      ? "Not Active in California"
      : input.result.caStatus;
  page.drawText(safeText(caDisplayStatus), {
    x: margin + 56,
    y: y - 37,
    size: 8.6,
    font: fontReg,
    color: C.textBody,
  });

  // Colorado Card
  const coCardX = margin + stateCardW + 12;
  drawCard(coCardX, y, stateCardW, stateCardH, 9, C.iceBg, C.iceBorder, 0.9);
  if (coNorm.path) {
    const targetW = 30;
    const scale = targetW / coNorm.width;
    const drawnH = coNorm.height * scale;
    const mapX = coCardX + 16;
    const mapTopY = y - (stateCardH - drawnH) / 2;
    page.drawSvgPath(coNorm.path, {
      x: mapX,
      y: mapTopY,
      scale,
      borderColor: C.navy,
      borderWidth: 1.15 / scale,
    });
  }
  page.drawText("Colorado (HB 26-1223)", {
    x: coCardX + 58,
    y: y - 22,
    size: 10.5,
    font: fontBold,
    color: C.navy,
  });
  const coDisplayStatus =
    input.answers.coRevenue === "none" ? "Not Active in Colorado" : input.result.coStatus;
  page.drawText(safeText(coDisplayStatus), {
    x: coCardX + 58,
    y: y - 37,
    size: 8.6,
    font: fontReg,
    color: C.textBody,
  });

  // =========================================================================
  // 5. YOUR CHALLENGES & HOW SAASTAXCALC ECM SOLVES THEM (100% Dynamic)
  // =========================================================================
  y -= stateCardH + 24;
  page.drawText("Your Challenges & How SaaSTaxCalc ECM Solves Them", {
    x: margin,
    y,
    size: 13,
    font: fontBold,
    color: C.navy,
  });

  y -= 10;
  const challengeList = input.result.painSolutions.slice(0, 3);
  const pairCardW = 264;
  const arrowGap = contentW - pairCardW * 2; // 28pt
  const pairH = 66;
  const pairGapY = 9;

  challengeList.forEach((ps) => {
    // Left Challenge Card (soft red)
    drawCard(margin, y, pairCardW, pairH, 9, C.redBg, C.redBorder, 0.85);
    // Red warning triangle vector
    const tx = margin + 12;
    const ty = y - 14;
    page.drawSvgPath("M 6.5 0.5 L 12.5 11.5 L 0.5 11.5 Z", {
      x: tx,
      y: ty,
      borderColor: C.redText,
      borderWidth: 1.15,
    });
    page.drawLine({
      start: { x: tx + 6.5, y: ty - 4.3 },
      end: { x: tx + 6.5, y: ty - 7.8 },
      thickness: 1.15,
      color: C.redText,
    });
    page.drawCircle({ x: tx + 6.5, y: ty - 9.7, size: 0.75, color: C.redText });

    const painTitle = PAIN_SHORT_TITLES[ps.id] || ps.painLabel;
    const painSub = PAIN_SHORT_SUBTITLES[ps.id] || "Manual compliance bottleneck creating audit exposure.";
    const painTitleLines = wrapText(painTitle, fontBold, 9.4, pairCardW - 44, 2);
    let leftTextY = y - 20;
    for (const line of painTitleLines) {
      page.drawText(line, { x: margin + 33, y: leftTextY, size: 9.4, font: fontBold, color: C.redText });
      leftTextY -= 11.5;
    }
    const painSubLines = wrapText(painSub, fontReg, 8.1, pairCardW - 44, 2);
    leftTextY -= 1;
    for (const line of painSubLines) {
      page.drawText(line, { x: margin + 33, y: leftTextY, size: 8.1, font: fontReg, color: C.textBody });
      leftTextY -= 10.5;
    }

    // Center Arrow
    const ax = margin + pairCardW + arrowGap / 2;
    const ay = y - pairH / 2;
    page.drawLine({
      start: { x: ax - 5.5, y: ay },
      end: { x: ax + 4.5, y: ay },
      thickness: 1.15,
      color: C.textBody,
    });
    page.drawLine({
      start: { x: ax + 1.5, y: ay + 3.2 },
      end: { x: ax + 5.0, y: ay },
      thickness: 1.15,
      color: C.textBody,
    });
    page.drawLine({
      start: { x: ax + 1.5, y: ay - 3.2 },
      end: { x: ax + 5.0, y: ay },
      thickness: 1.15,
      color: C.textBody,
    });

    // Right Solution Card (soft green)
    const rx = margin + pairCardW + arrowGap;
    drawCard(rx, y, pairCardW, pairH, 9, C.greenBg, C.greenBorder, 0.85);
    // Green check-circle vector
    page.drawCircle({
      x: rx + 18.5,
      y: y - 20,
      size: 6.2,
      borderColor: C.greenText,
      borderWidth: 1.15,
    });
    page.drawSvgPath("M 0 3.2 L 2.2 5.4 L 6.2 0.8", {
      x: rx + 15.3,
      y: y - 16.8,
      borderColor: C.greenText,
      borderWidth: 1.2,
    });

    const solTitleLines = wrapText(ps.featureTag, fontBold, 9.6, pairCardW - 44, 1);
    page.drawText(solTitleLines[0] || safeText(ps.featureTag), {
      x: rx + 33,
      y: y - 21,
      size: 9.6,
      font: fontBold,
      color: C.navy,
    });

    const solBody = SOLUTION_SHORT_COPY[ps.id] || ps.howWeSolve;
    const solLines = wrapText(solBody, fontReg, 8.2, pairCardW - 44, 3);
    let rightTextY = y - 34;
    for (const line of solLines) {
      page.drawText(line, { x: rx + 33, y: rightTextY, size: 8.2, font: fontReg, color: C.textBody });
      rightTextY -= 10.8;
    }

    y -= pairH + pairGapY;
  });

  // =========================================================================
  // 6. PRIORITY ACTION PLAN BEFORE JANUARY 1, 2027 (100% Dynamic)
  // =========================================================================
  y -= 14;
  page.drawText("Priority Action Plan Before January 1, 2027", {
    x: margin,
    y,
    size: 13,
    font: fontBold,
    color: C.navy,
  });

  y -= 10;
  const actions = buildDynamicActions(input.answers, input.result);
  const actionCardH = actions.length >= 3 ? 42 : 46;
  const actionGap = 8;

  actions.forEach((act, idx) => {
    // Prevent overlapping footer CTA
    if (y - actionCardH < 84) return;
    drawCard(margin, y, contentW, actionCardH, 9, C.slateBg, C.slateBorder, 0.85);

    // Number badge circle
    const badgeX = margin + 22;
    const badgeY = y - actionCardH / 2;
    page.drawCircle({ x: badgeX, y: badgeY, size: 10.5, color: C.navyMid });
    const numStr = String(idx + 1);
    const numW = fontBold.widthOfTextAtSize(numStr, 9.5);
    page.drawText(numStr, {
      x: badgeX - numW / 2,
      y: badgeY - 3.3,
      size: 9.5,
      font: fontBold,
      color: C.white,
    });

    // Priority pill on right
    const pBg =
      act.priority === "High Priority"
        ? C.redPillBg
        : act.priority === "Medium Priority"
        ? C.amberPillBg
        : C.pillBlueBg;
    const pFg =
      act.priority === "High Priority"
        ? C.redText
        : act.priority === "Medium Priority"
        ? C.amberText
        : C.linkBlue;
    const pW = fontBold.widthOfTextAtSize(act.priority, 8.0) + 18;
    const pX = margin + contentW - pW - 14;
    drawCard(pX, badgeY + 9, pW, 18, 9, pBg);
    page.drawText(act.priority, {
      x: pX + 9,
      y: badgeY - 3,
      size: 8.0,
      font: fontBold,
      color: pFg,
    });

    // Action title & subtitle
    const maxActW = pX - (margin + 44) - 12;
    const titleLines = wrapText(act.title, fontBold, 9.6, maxActW, 1);
    const subLines = wrapText(act.subtitle, fontReg, 8.2, maxActW, 1);
    page.drawText(titleLines[0] || "", {
      x: margin + 44,
      y: badgeY + 3,
      size: 9.6,
      font: fontBold,
      color: C.navy,
    });
    page.drawText(subLines[0] || "", {
      x: margin + 44,
      y: badgeY - 10,
      size: 8.2,
      font: fontReg,
      color: C.textBody,
    });

    y -= actionCardH + actionGap;
  });

  // =========================================================================
  // 7. BOTTOM DARK NAVY CTA BANNER + CLICKABLE REGISTER LINK
  // =========================================================================
  const ctaH = 44;
  const ctaTopY = 24 + ctaH; // 68pt from bottom
  drawCard(margin, ctaTopY, contentW, ctaH, 10, C.navy);

  // Rocket vector icon
  page.drawSvgPath(
    "M 9 1 C 6 2 4 4.5 3.5 7.5 L 1 9.5 L 3.8 10.2 L 5.8 12.2 L 6.5 15 L 8.5 12.5 C 11.5 12 14 10 15 7 C 15.5 4.5 14.5 2 13 1 C 11.5 0.5 10 0.7 9 1 Z",
    {
      x: margin + 12,
      y: ctaTopY - 14,
      borderColor: C.white,
      borderWidth: 1.1,
    }
  );

  page.drawText("Get started with SaaSTaxCalc ECM", {
    x: margin + 32,
    y: ctaTopY - 25.5,
    size: 9.2,
    font: fontBold,
    color: C.white,
  });

  // Vertical divider
  page.drawLine({
    start: { x: margin + 161, y: ctaTopY - 11 },
    end: { x: margin + 161, y: ctaTopY - 33 },
    thickness: 0.8,
    color: rgb(0.32, 0.44, 0.62),
  });

  page.drawText("$0 today • Starter $29/mo • Growth $79/mo • Firm $149/mo", {
    x: margin + 169,
    y: ctaTopY - 25,
    size: 7.1,
    font: fontReg,
    color: rgb(0.84, 0.9, 0.98),
  });

  // White pill button with proper website register link
  const btnText = REGISTER_DISPLAY;
  const btnW = fontBold.widthOfTextAtSize(btnText, 7.6) + 18;
  const btnH = 24;
  const btnX = margin + contentW - btnW - 10;
  const btnTopY = ctaTopY - (ctaH - btnH) / 2;
  drawCard(btnX, btnTopY, btnW, btnH, 7, C.white);
  page.drawText(btnText, {
    x: btnX + 9,
    y: btnTopY - 15,
    size: 7.6,
    font: fontBold,
    color: C.navy,
  });

  // Attach a real clickable PDF URI link annotation on the white register pill button
  const linkAnnot = pdfDoc.context.obj({
    Type: "Annot",
    Subtype: "Link",
    Rect: [btnX, btnTopY - btnH, btnX + btnW, btnTopY],
    Border: [0, 0, 0],
    A: {
      Type: "Action",
      S: "URI",
      URI: PDFString.of(REGISTER_URL),
    },
  });
  const linkAnnotRef = pdfDoc.context.register(linkAnnot);
  page.node.set(PDFName.of("Annots"), pdfDoc.context.obj([linkAnnotRef]));

  return pdfDoc.save();
}
