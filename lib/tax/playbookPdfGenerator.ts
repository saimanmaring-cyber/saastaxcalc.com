/**
 * The US Exemption Certificate Playbook — 14-page 2027 compliance handbook.
 *
 * Page layout (deterministic — tests assert exactly 14 pages):
 *   p1  Cover + what's inside + disclaimer
 *   p2  Section 1 — Why exemption certificates decide sales tax audits
 *   p3  Section 2 — California SB 122 (effective January 1, 2027)
 *   p4  Section 3 — Colorado HB 26-1223 (effective January 1, 2027)
 *   p5  Section 4 — Multi-state certificates & key expiration rules
 *   p6  Section 5 — The certificate collection workflow
 *   p7  Section 6 — Audit-defense playbook & the 15-minute checklist
 *   p8  Section 7 — Your 2027 action plan
 *   p9  Worksheet 1 — Exemption certificate inventory tracker
 *   p10 Worksheet 2 — Certificate renewal calendar (60/30/7)
 *   p11 Worksheet 3 — California SB 122 readiness checklist
 *   p12 Worksheet 4 — Colorado negotiated-license evidence log
 *   p13 Worksheet 5 — Audit-response document request log
 *   p14 Worksheet 6 — 2027 quarterly compliance planner
 *
 * Isomorphic: runs in the browser (assessment results download) and in
 * route handlers / email attachments. Uses only pdf-lib + plain ASCII text.
 */
export async function generatePlaybookPdf(): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle("The US Exemption Certificate Playbook - SaaSTaxCalc.com");
  pdfDoc.setAuthor("SaaSTaxCalc.com");
  pdfDoc.setSubject("2027 US Sales Tax Exemption Certificate Compliance Handbook with 6 Worksheets");

  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pageW = 612;
  const pageH = 792;
  const margin = 42;
  const contentW = pageW - margin * 2;

  const C = {
    navy: rgb(0.137, 0.259, 0.169), // #23422B Deep Forest Green
    sage: rgb(0.286, 0.416, 0.318), // #496A51 Mid Sage
    cream: rgb(0.929, 0.953, 0.906), // #EDF3E7 Soft Sage Header
    pageBg: rgb(0.984, 0.988, 0.976),
    border: rgb(0.82, 0.867, 0.804),
    textBody: rgb(0.23, 0.29, 0.24),
    white: rgb(1, 1, 1),
  };

  const wrap = (text: string, size: number, maxW: number, useBold = false): string[] => {
    const f = useBold ? fontBold : fontReg;
    const words = text.split(/\s+/);
    const lines: string[] = [];
    let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (f.widthOfTextAtSize(next, size) <= maxW) {
        cur = next;
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  };

  // ---------------------------------------------------------------- helpers
  let page = pdfDoc.addPage([pageW, pageH]);
  let y = 0;

  const startPage = (headerLabel: string) => {
    page.drawRectangle({ x: 0, y: pageH - 52, width: pageW, height: 52, color: C.navy });
    page.drawText(headerLabel, {
      x: margin,
      y: pageH - 33,
      size: 10,
      font: fontBold,
      color: rgb(0.78, 0.86, 0.8),
    });
    y = pageH - 78;
  };

  const drawSectionTitle = (title: string) => {
    page.drawRectangle({
      x: margin,
      y: y - 8,
      width: contentW,
      height: 26,
      color: C.cream,
      borderColor: C.border,
      borderWidth: 0.75,
    });
    page.drawText(title, {
      x: margin + 10,
      y: y,
      size: 11.5,
      font: fontBold,
      color: C.navy,
    });
    y -= 40;
  };

  const drawBullets = (bullets: string[]) => {
    for (const bullet of bullets) {
      const lines = wrap(bullet, 9.8, contentW - 24);
      page.drawCircle({ x: margin + 6, y: y + 3, size: 2.2, color: C.sage });
      for (const line of lines) {
        page.drawText(line, {
          x: margin + 16,
          y,
          size: 9.8,
          font: fontReg,
          color: C.textBody,
        });
        y -= 13.5;
      }
      y -= 6;
    }
    y -= 4;
  };

  const drawCallout = (text: string) => {
    const lines = wrap(text, 9.3, contentW - 28, true);
    const boxH = lines.length * 13 + 18;
    page.drawRectangle({
      x: margin,
      y: y - boxH + 10,
      width: contentW,
      height: boxH,
      color: C.cream,
      borderColor: C.sage,
      borderWidth: 0.9,
    });
    let cy = y - 2;
    for (const line of lines) {
      page.drawText(line, {
        x: margin + 14,
        y: cy,
        size: 9.3,
        font: fontBold,
        color: C.navy,
      });
      cy -= 13;
    }
    y -= boxH + 12;
  };

  const drawCheckboxLine = (label: string, indent = 0) => {
    page.drawRectangle({
      x: margin + indent,
      y: y - 1,
      width: 10,
      height: 10,
      borderColor: C.sage,
      borderWidth: 1,
    });
    const lines = wrap(label, 9.6, contentW - 30 - indent);
    let cy = y + 1;
    for (const line of lines) {
      page.drawText(line, {
        x: margin + indent + 18,
        y: cy,
        size: 9.6,
        font: fontReg,
        color: C.textBody,
      });
      cy -= 13.5;
    }
    y = cy - 6;
  };

  const drawNotesLines = (count: number, label = "Notes:") => {
    page.drawText(label, {
      x: margin,
      y,
      size: 9.5,
      font: fontBold,
      color: C.sage,
    });
    y -= 18;
    for (let i = 0; i < count; i += 1) {
      page.drawLine({
        start: { x: margin, y: y - 3 },
        end: { x: pageW - margin, y: y - 3 },
        thickness: 0.6,
        color: C.border,
      });
      y -= 22;
    }
  };

  const drawTable = (headers: string[], colWidths: number[], rowCount: number) => {
    const rowH = 24;
    const drawRow = (cells: string[], yy: number, isHeader: boolean) => {
      let x = margin;
      page.drawRectangle({
        x: margin,
        y: yy - rowH,
        width: contentW,
        height: rowH,
        color: isHeader ? C.navy : C.white,
        borderColor: C.border,
        borderWidth: 0.75,
      });
      cells.forEach((cell, i) => {
        if (i > 0) {
          page.drawLine({
            start: { x, y: yy },
            end: { x, y: yy - rowH },
            thickness: 0.6,
            color: C.border,
          });
        }
        page.drawText(cell, {
          x: x + 6,
          y: yy - 16,
          size: 8.4,
          font: isHeader ? fontBold : fontReg,
          color: isHeader ? C.white : C.textBody,
        });
        x += colWidths[i];
      });
    };
    drawRow(headers, y, true);
    y -= rowH;
    for (let r = 0; r < rowCount; r += 1) {
      drawRow(headers.map(() => ""), y, false);
      y -= rowH;
    }
  };

  // ================================================================ p1 cover
  page.drawRectangle({ x: 0, y: pageH - 150, width: pageW, height: 150, color: C.navy });
  page.drawText("SAASTAXCALC.COM  |  2027 COMPLIANCE HANDBOOK", {
    x: margin,
    y: pageH - 42,
    size: 9,
    font: fontBold,
    color: rgb(0.75, 0.84, 0.76),
  });
  page.drawText("The US Exemption Certificate Playbook", {
    x: margin,
    y: pageH - 86,
    size: 24,
    font: fontBold,
    color: C.white,
  });
  page.drawText("50-State Resale Rules, California SB 122 & Colorado HB 26-1223", {
    x: margin,
    y: pageH - 112,
    size: 11.5,
    font: fontReg,
    color: rgb(0.86, 0.91, 0.87),
  });

  // Badge
  page.drawRectangle({
    x: margin,
    y: pageH - 192,
    width: 320,
    height: 26,
    color: C.cream,
    borderColor: C.sage,
    borderWidth: 1,
  });
  page.drawText("INCLUDES 6 REUSABLE COMPLIANCE WORKSHEETS", {
    x: margin + 12,
    y: pageH - 184,
    size: 10,
    font: fontBold,
    color: C.navy,
  });

  // What's inside - two columns
  let cy = pageH - 230;
  page.drawText("WHAT'S INSIDE", { x: margin, y: cy, size: 10, font: fontBold, color: C.sage });
  page.drawText("WORKSHEETS", { x: margin + 288, y: cy, size: 10, font: fontBold, color: C.sage });
  cy -= 20;
  const tocLeft = [
    "1. Why certificates decide audits",
    "2. California SB 122 (Jan 1, 2027)",
    "3. Colorado HB 26-1223 (Jan 1, 2027)",
    "4. Multi-state certificates & expirations",
    "5. The collection workflow",
    "6. Audit-defense playbook & checklist",
    "7. Your 2027 action plan",
  ];
  const tocRight = [
    "1. Certificate inventory tracker",
    "2. Renewal calendar (60/30/7)",
    "3. CA SB 122 readiness checklist",
    "4. CO negotiated-license evidence log",
    "5. Audit-response document log",
    "6. 2027 quarterly compliance planner",
  ];
  for (let i = 0; i < tocLeft.length; i += 1) {
    page.drawText(tocLeft[i], { x: margin, y: cy, size: 9.5, font: fontReg, color: C.textBody });
    if (i < tocRight.length) {
      page.drawText(tocRight[i], {
        x: margin + 288,
        y: cy,
        size: 9.5,
        font: fontReg,
        color: C.textBody,
      });
    }
    cy -= 16;
  }

  // How to use
  cy -= 8;
  page.drawText("HOW TO USE THIS PLAYBOOK", {
    x: margin,
    y: cy,
    size: 10,
    font: fontBold,
    color: C.sage,
  });
  cy -= 18;
  for (const t of [
    "Read Sections 1-7 once to map your exposure, then work the worksheets in order - each one is designed to be filled in by hand or pasted into your own tracker.",
    "Everything here is built around the January 1, 2027 changes (California SB 122 and Colorado HB 26-1223), so start with Worksheets 3 and 4 if you sell into CA or CO.",
  ]) {
    const lines = wrap(t, 9.5, contentW - 16);
    for (const line of lines) {
      page.drawText(line, { x: margin + 8, y: cy, size: 9.5, font: fontReg, color: C.textBody });
      cy -= 13;
    }
    cy -= 4;
  }

  // Disclaimer
  const disc =
    "Disclaimer: This playbook provides general information about U.S. sales and use tax certificate practices and 2027 legislation. It is not legal or tax advice. This playbook is a research starting point, not a complete or currently verified legal survey. Thresholds, forms, and rates change - verify current rules with CDTFA, Colorado SUTS, your state's department of revenue, or your CPA or counsel before acting.";
  const discLines = wrap(disc, 8.5, contentW - 28);
  const discH = discLines.length * 11 + 18;
  page.drawRectangle({
    x: margin,
    y: 60,
    width: contentW,
    height: discH,
    color: C.cream,
    borderColor: C.border,
    borderWidth: 0.75,
  });
  let dy = 60 + discH - 14;
  for (const line of discLines) {
    page.drawText(line, { x: margin + 14, y: dy, size: 8.5, font: fontReg, color: C.sage });
    dy -= 11;
  }

  // ====================================================== p2 - sections 1-7
  const sectionPage = (headerLabel: string, title: string, bullets: string[], callout?: string) => {
    page = pdfDoc.addPage([pageW, pageH]);
    startPage(headerLabel);
    drawSectionTitle(title);
    drawBullets(bullets);
    if (callout) drawCallout(callout);
  };

  sectionPage(
    "THE US EXEMPTION CERTIFICATE PLAYBOOK  |  SECTION 1 OF 7",
    "1. Why Exemption Certificates Decide Sales Tax Audits",
    [
      "When a state auditor reviews your B2B SaaS or wholesale invoices, any tax-exempt customer without a valid, signed certificate on file creates direct back-tax liability for the seller - often plus 10% to 25% penalties and interest.",
      "A tax-exempt status in billing software does not replace supporting records. Depending on the state and exemption, retain the applicable certificate and evidence, and review the buyer, tax ID, reason, and timing against current requirements.",
      "Good Faith Acceptance: Most states protect sellers who collect a complete, properly signed certificate at or within 90 days of the sale, provided the claimed exemption matches the buyer's business.",
      "Common gaps reviewers flag: missing certificates, expired certificates, and forms that do not match the exemption being claimed.",
      "Certificate hygiene is revenue protection: every invalid certificate is a potential exposure sitting on your books until a review finds it.",
    ],
    "Rule of thumb: if you cannot produce a legible, signed certificate quickly when a reviewer asks, assume the sale will be treated as taxable."
  );

  sectionPage(
    "THE US EXEMPTION CERTIFICATE PLAYBOOK  |  SECTION 2 OF 7",
    "2. California SB 122 (Effective January 1, 2027)",
    [
      "Economic Nexus Threshold: $500,000 in California sales under the applicable statutory test. The statewide base rate is 7.25%; district rates vary by destination. Confirm the current test and address-specific rate with CDTFA.",
      "Resale Certificates (Form CDTFA-230): Required for B2B partners or resellers purchasing SaaS or prewritten software for resale.",
      "$5M Large-Purchaser Direct-Pay Shift (Form CDTFA-400-DP): When a single California buyer's digital-product purchases exceed $5,000,000 in 2027, remittance shifts to the buyer - but only once the buyer issues a signed Use Tax Direct Payment Exemption Certificate.",
      "Multiple Points of Use (MPU): Enterprise buyers with seats inside and outside California can allocate tax strictly to California-based seats.",
    ],
    "What to do now: review your California customer list for resellers without CDTFA-230 on file, and add a purchase-volume monitor for accounts approaching the $5M direct-pay line (Worksheet 3)."
  );

  sectionPage(
    "THE US EXEMPTION CERTIFICATE PLAYBOOK  |  SECTION 3 OF 7",
    "3. Colorado HB 26-1223 (Effective January 1, 2027)",
    [
      "Economic Nexus Threshold: $100,000 in Colorado retail sales under the applicable statutory test. The state rate is 2.90%; combined rates and home-rule treatment vary by address. Confirm current rates with Colorado tax resources.",
      "Click-Through vs. Negotiated Licenses: Standard online click-through Terms of Service are taxable at the 2.90% state rate plus local taxes. Individually negotiated, mutually signed written license agreements (MSAs) qualify for state-level exemption.",
      "Colorado local tax administration varies by jurisdiction. Check the current Department of Revenue directory and applicable city rules; SUTS covers participating jurisdictions.",
      "Exemption Documentation: Keep Form DR 5002 for exempt entities/resellers and countersigned MSAs with redline history for negotiated enterprise deals.",
    ],
    "What to do now: split your Colorado book into clickwrap vs. negotiated-MSA revenue. Without the countersigned agreement you cannot support the exemption position (Worksheet 4)."
  );

  // p5 Section 4 - bullets + quick-reference table
  page = pdfDoc.addPage([pageW, pageH]);
  startPage("THE US EXEMPTION CERTIFICATE PLAYBOOK  |  SECTION 4 OF 7");
  drawSectionTitle("4. Multi-State Certificates & Key State Expiration Rules");
  drawBullets([
    "SSTGB Form F0003 (Streamlined Sales Tax): Accepted across the SST states (23 full members plus associate-member Tennessee) with no expiration date unless the underlying business relationship changes.",
    "MTC Uniform Sales & Use Tax Certificate: Widely accepted for multi-state resale exemptions across 35+ states (check state-specific footnotes).",
    "States With Mandatory Renewal Cycles: Florida (DR-13 expires annually on December 31), Washington (Reseller Permits renew every 2-4 years), Illinois (CRT-61 every 3 years), and Maryland/Pennsylvania (periodic renewal).",
    "SaaS taxability is not uniform and depends on the product and transaction. A downloadable client or agent can change the treatment of a cloud product.",
  ]);
  for (const line of wrap(
    "Illustrative tendencies only - a research starting point, not a verified legal survey. Confirm each state's current official guidance before relying on a row.",
    8.8,
    contentW - 4
  )) {
    page.drawText(line, { x: margin, y, size: 8.8, font: fontBold, color: C.sage });
    y -= 12;
  }
  y -= 6;
  drawTable(
    ["State", "Pure-Cloud SaaS (Tendency)", "What To Verify"],
    [70, 130, 328],
    0
  );
  const quickRows: Array<[string, string, string]> = [
    ["Georgia", "Often outside the tax base", "SaaS without download treatment - check current GA guidance."],
    ["Indiana", "Often outside the tax base", "Information Bulletin #8 - confirm the current bulletin."],
    ["Kansas", "Often outside the tax base", "Cloud access without code download - verify current rules."],
    ["Maine", "Often outside the tax base", "Pure cloud treatment - verify current guidance."],
    ["N. Carolina", "Often outside the tax base", "Check the current nexus test and guidance."],
    ["Oklahoma", "Often outside the tax base", "No-download delivery - verify current rules."],
    ["Rhode Island", "Can be taxable", "Vendor-hosted software rules - confirm with RI DOR."],
    ["Wisconsin", "Often outside the tax base", "Downloadable agents can change the treatment."],
  ];
  let ty = y;
  for (const [st, tax, note] of quickRows) {
    page.drawRectangle({
      x: margin,
      y: ty - 22,
      width: contentW,
      height: 22,
      color: C.white,
      borderColor: C.border,
      borderWidth: 0.6,
    });
    page.drawText(st, { x: margin + 6, y: ty - 15, size: 8.3, font: fontBold, color: C.navy });
    page.drawText(tax, { x: margin + 76, y: ty - 15, size: 8.3, font: fontReg, color: C.textBody });
    page.drawText(note, { x: margin + 206, y: ty - 15, size: 8.3, font: fontReg, color: C.textBody });
    ty -= 22;
  }
  y = ty - 10;
  drawCallout(
    "Recommended Renewal Cadence: automated buyer reminders at 60 days, 30 days, and 7 days before any certificate expires (Worksheet 2)."
  );

  sectionPage(
    "THE US EXEMPTION CERTIFICATE PLAYBOOK  |  SECTION 5 OF 7",
    "5. The Certificate Collection Workflow",
    [
      "Step 1 - Identify every exempt or reseller buyer in your billing system (Stripe Tax, Chargebee, or your ERP) and flag any account without a current certificate.",
      "Step 2 - Request the correct state form. Confirm which form each state accepts for the exemption claimed (for example California's CDTFA-230 for resale).",
      "Step 3 - Collect a signed certificate showing the buyer's legal name, Tax ID, exemption reason, and signature date.",
      "Step 4 - Review that the claimed exemption reasonably matches the buyer's business before accepting it.",
      "Step 5 - Store the PDF in a searchable repository and trigger renewal reminders at 60, 30, and 7 days before expiry.",
      "Zero-login buyer links cut collection time dramatically: buyers upload or e-sign without creating an account, and every submission lands in your audit-ready repository.",
    ],
    "Common rejection reasons in reviews: unsigned forms, missing Tax IDs, and entity names that differ from the invoiced name. Build the collection flow to prevent all three."
  );

  sectionPage(
    "THE US EXEMPTION CERTIFICATE PLAYBOOK  |  SECTION 6 OF 7",
    "6. Audit-Defense Playbook & the 15-Minute Checklist",
    [
      "What reviewers commonly request: a customer list with exemption flags, every certificate behind those flags, invoices for the sampled exempt period, and evidence for any direct-pay arrangement.",
      "Common review flags: exemption percentages that swing year over year, certificates signed well after the invoice date, and entity-name mismatches between certificate and invoice.",
      "15-Minute Checklist - Step 1: Export all tax-exempt customers from Stripe Tax, Chargebee, or your ERP. Step 2: Match each customer against a signed state certificate PDF with a verified Tax ID and signature date.",
      "Step 3: Send 1-click zero-login magic links to any buyer with a missing or expired form. Step 4: Archive California $5M Direct-Pay certificates and Colorado signed MSAs separately for quick retrieval.",
      "Step 5: Export and review the records you have collected. Ask your CPA or finance team whether the package contains the evidence needed for your circumstances. If an assessment or notice arrives, respond promptly - interest can accrue, and relief programs may exist depending on the state.",
    ],
    "Practice the drill before you need it: request your own certificate set the way a reviewer would, and time how long retrieval takes."
  );

  sectionPage(
    "THE US EXEMPTION CERTIFICATE PLAYBOOK  |  SECTION 7 OF 7",
    "7. Your 2027 Action Plan",
    [
      "Q4 2026 - inventory every exempt customer (Worksheet 1) and close certificate gaps before January 1. Gaps left open across the year boundary draw the closest review.",
      "January 1, 2027 - California SB 122 and Colorado HB 26-1223 are scheduled to take effect. Confirm final requirements, thresholds, and forms with CDTFA and the Colorado Department of Revenue as the date approaches.",
      "Q1 2027 - collect CDTFA-400-DP certificates for accounts near the $5M line, re-paper Colorado MSAs (Worksheet 4), and update invoicing for MPU allocation.",
      "Quarterly - run the 15-minute checklist, export your collected records for review, and refresh the renewal calendar (Worksheet 2).",
      "2027 is the year certificate hygiene stops being paperwork and starts being revenue protection.",
    ],
    "Take the free 50-State Audit Readiness Check at saastaxcalc.com/readiness-check/ - your score, a custom PDF report, and this playbook arrive in about 2 minutes."
  );

  // ========================================================= p9-p14 worksheets
  const worksheetPage = (headerLabel: string, title: string, instruction: string) => {
    page = pdfDoc.addPage([pageW, pageH]);
    startPage(headerLabel);
    drawSectionTitle(title);
    const ins = wrap(instruction, 9.3, contentW - 4);
    for (const line of ins) {
      page.drawText(line, { x: margin, y, size: 9.3, font: fontReg, color: C.sage });
      y -= 12.5;
    }
    y -= 12;
  };

  worksheetPage(
    "WORKSHEET 1 OF 6  |  EXEMPTION CERTIFICATE INVENTORY TRACKER",
    "Worksheet 1 - Exemption Certificate Inventory Tracker",
    "List every exempt or reseller account. If any row cannot show a valid signed certificate, mark it and use Worksheet 2 to schedule the fix."
  );
  drawTable(
    ["Customer / Account", "State", "Form #", "Tax ID OK", "Signed", "Expires", "Status"],
    [126, 50, 82, 70, 70, 70, 60],
    13
  );
  y -= 8;
  drawNotesLines(2);

  worksheetPage(
    "WORKSHEET 2 OF 6  |  CERTIFICATE RENEWAL CALENDAR",
    "Worksheet 2 - Certificate Renewal Calendar (60 / 30 / 7)",
    "For each expiring certificate, schedule reminders at 60, 30, and 7 days before expiry. Florida DR-13 certificates expire every December 31."
  );
  drawTable(
    ["Customer / Account", "Expires", "60-day", "30-day", "7-day", "Renewed?"],
    [170, 80, 70, 70, 70, 68],
    13
  );
  y -= 8;
  drawNotesLines(2);

  worksheetPage(
    "WORKSHEET 3 OF 6  |  CALIFORNIA SB 122 READINESS CHECKLIST",
    "Worksheet 3 - California SB 122 Readiness Checklist",
    "Work through every item before January 1, 2027. Check the box only when the evidence is stored and retrievable."
  );
  for (const item of [
    "Confirmed California sales against the applicable $500,000 economic nexus test (confirm the current statutory test with CDTFA).",
    "CDTFA-230 resale certificates collected from every California reseller and distributor.",
    "Purchase-volume monitor in place for California accounts approaching $5,000,000 in digital-product purchases.",
    "CDTFA-400-DP Use Tax Direct Payment certificates collected wherever the $5M trigger is met.",
    "MPU (Multiple Points of Use) allocation language added to enterprise contracts with California and non-California seats.",
    "California district tax rates verified for each ship-to location (statewide base 7.25%; district rates vary by destination).",
    "2027 invoicing and tax-mapping updated in the billing system for SB 122 rules.",
    "CPA or counsel briefed on SB 122 direct-pay mechanics.",
  ]) {
    drawCheckboxLine(item);
  }
  y -= 4;
  drawNotesLines(3);

  worksheetPage(
    "WORKSHEET 4 OF 6  |  COLORADO NEGOTIATED-LICENSE EVIDENCE LOG",
    "Worksheet 4 - Colorado Negotiated-License Evidence Log",
    "The negotiated-MSA exemption only exists on paper you can produce. Log every Colorado deal and where its evidence lives."
  );
  drawTable(
    ["Deal / Account", "Contract", "Countersigned", "Redlines Stored", "Home-Rule City", "Treatment"],
    [130, 90, 85, 85, 75, 63],
    12
  );
  y -= 8;
  drawNotesLines(2);

  worksheetPage(
    "WORKSHEET 5 OF 6  |  AUDIT-RESPONSE DOCUMENT REQUEST LOG",
    "Worksheet 5 - Audit-Response Document Request Log",
    "When an auditor requests documents, log every item here. Track what was requested, who owns it, where the file lives, and when it was delivered."
  );
  drawTable(
    ["#", "Auditor Request Item", "Received", "Owner", "File Location", "Sent"],
    [30, 190, 85, 80, 100, 43],
    12
  );
  y -= 8;
  drawNotesLines(2);

  worksheetPage(
    "WORKSHEET 6 OF 6  |  2027 QUARTERLY COMPLIANCE PLANNER",
    "Worksheet 6 - 2027 Quarterly Compliance Planner",
    "Keep this page visible. Tick each task in the quarter it is completed."
  );
  const quarters: Array<[string, string[]]> = [
    [
      "Q1 2027",
      [
        "Re-paper Colorado negotiated MSAs (Worksheet 4).",
        "Collect CDTFA-400-DP certificates near the $5M line.",
        "Refresh the renewal calendar (Worksheet 2).",
      ],
    ],
    [
      "Q2 2027",
      [
        "Mid-year certificate audit against Worksheet 1.",
        "Review home-rule city filings via Colorado SUTS.",
        "Verify MPU allocations on enterprise contracts.",
      ],
    ],
    [
      "Q3 2027",
      [
        "Export the state-sorted Audit ZIP for the quarter.",
        "Chase certificates inside the 90-day good-faith window.",
        "Test buyer upload links and magic-link delivery.",
      ],
    ],
    [
      "Q4 2027",
      [
        "Launch the pre-2028 inventory push (Worksheet 1).",
        "File Florida DR-13 renewals before December 31.",
        "Run the year-end audit-response drill (Worksheet 5).",
      ],
    ],
  ];
  for (const [label, tasks] of quarters) {
    page.drawRectangle({
      x: margin,
      y: y - 6,
      width: contentW,
      height: 22,
      color: C.cream,
      borderColor: C.border,
      borderWidth: 0.75,
    });
    page.drawText(label, { x: margin + 10, y: y + 1, size: 10.5, font: fontBold, color: C.navy });
    y -= 32;
    for (const task of tasks) {
      drawCheckboxLine(task, 10);
    }
    y -= 6;
  }
  drawNotesLines(2);

  // ============================================================ footers (all)
  const pages = pdfDoc.getPages();
  pages.forEach((p, i) => {
    if (i === 0) return;
    p.drawLine({
      start: { x: margin, y: 42 },
      end: { x: pageW - margin, y: 42 },
      thickness: 0.75,
      color: C.border,
    });
    p.drawText(
      `Page ${i + 1} of ${pages.length}  |  SaaSTaxCalc.com  |  14-day free trial: saastaxcalc.com/signup/`,
      {
        x: margin,
        y: 26,
        size: 8.5,
        font: fontBold,
        color: C.sage,
      }
    );
  });

  return pdfDoc.save();
}
