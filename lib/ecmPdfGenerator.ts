import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

export interface GenerateCertificatePdfInput {
  sellerCompanyName: string;
  sellerEmail: string;
  buyerLegalName: string;
  buyerAddress: string;
  buyerCity: string;
  buyerState: string;
  buyerZip: string;
  buyerTaxId: string;
  exemptionType: string;
  exemptionReason: string;
  signerName: string;
  signerTitle: string;
  signedDate: string;
  expirationDate?: string;
  signatureDataUrl?: string;
}

function sanitizeText(text: string): string {
  return (text || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .trim();
}

export async function generateExemptionCertificatePdf(
  input: GenerateCertificatePdfInput
): Promise<{ pdfBytes: Uint8Array; dataUrl: string; fileName: string }> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]); // Standard US Letter

  const fontHelvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontHelveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontHelveticaOblique = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

  const primaryColor = rgb(0.137, 0.259, 0.169); // #23422B Deep Forest Green
  const textColor = rgb(0.067, 0.102, 0.086); // #111A16
  const mutedColor = rgb(0.39, 0.46, 0.41); // #647468
  const borderColor = rgb(0.78, 0.835, 0.765); // Sage Border
  const sageSurface = rgb(0.929, 0.953, 0.906); // #EDF3E7

  // Subtle warm sage-cream backdrop
  page.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: rgb(0.984, 0.988, 0.976) });

  let y = 750;

  // Header Box
  page.drawRectangle({
    x: 40,
    y: 710,
    width: 532,
    height: 48,
    color: sageSurface,
    borderColor: primaryColor,
    borderWidth: 1.5,
  });

  page.drawText("UNIFORM SALES & USE TAX EXEMPTION CERTIFICATE", {
    x: 52,
    y: 738,
    size: 13,
    font: fontHelveticaBold,
    color: primaryColor,
  });

  page.drawText(
    `Multi-Jurisdiction / State Tax Exemption Claim - State of ${input.buyerState.toUpperCase()}`,
    {
      x: 52,
      y: 720,
      size: 9.5,
      font: fontHelvetica,
      color: mutedColor,
    }
  );

  y = 690;

  // Section 1: Parties
  const drawFieldBox = (label: string, value: string, x: number, width: number) => {
    page.drawText(label.toUpperCase(), {
      x,
      y: y + 2,
      size: 7.5,
      font: fontHelveticaBold,
      color: mutedColor,
    });
    page.drawRectangle({
      x,
      y: y - 22,
      width,
      height: 20,
      borderColor,
      borderWidth: 1,
    });
    page.drawText(sanitizeText(value) || "-", {
      x: x + 6,
      y: y - 16,
      size: 9.5,
      font: fontHelvetica,
      color: textColor,
    });
  };

  // Row 1: Seller Info
  drawFieldBox("Seller / Vendor Legal Name", input.sellerCompanyName, 40, 260);
  drawFieldBox("Seller Email / Account", input.sellerEmail, 310, 262);

  y -= 42;

  // Row 2: Buyer Info
  drawFieldBox("Buyer / Purchaser Legal Entity Name", input.buyerLegalName, 40, 260);
  drawFieldBox(`State Tax ID / Permit # (${input.buyerState.toUpperCase()})`, input.buyerTaxId, 310, 262);

  y -= 42;

  // Row 3: Buyer Address
  drawFieldBox("Buyer Street Address", input.buyerAddress, 40, 320);
  drawFieldBox("City", input.buyerCity, 370, 100);
  drawFieldBox("ZIP Code", input.buyerZip, 480, 92);

  y -= 42;

  // Section 2: Exemption Classification
  page.drawRectangle({
    x: 40,
    y: y - 5,
    width: 532,
    height: 18,
    color: sageSurface,
  });

  page.drawText("SECTION 2: EXEMPTION CLASSIFICATION & BASIS", {
    x: 46,
    y: y,
    size: 8.5,
    font: fontHelveticaBold,
    color: primaryColor,
  });

  y -= 26;

  drawFieldBox("Exemption Category / Statute", input.exemptionType, 40, 260);
  drawFieldBox("Effective Expiration Date", input.expirationDate || "Until Revoked", 310, 262);

  y -= 42;

  // Exemption description
  page.drawText("REASON FOR EXEMPTION CLAIM / INTENDED USE:", {
    x: 40,
    y: y + 2,
    size: 7.5,
    font: fontHelveticaBold,
    color: mutedColor,
  });

  page.drawRectangle({
    x: 40,
    y: y - 36,
    width: 532,
    height: 34,
    borderColor,
    borderWidth: 1,
  });

  page.drawText(sanitizeText(input.exemptionReason).slice(0, 180) || "Tax-exempt purchase for qualifying business operations.", {
    x: 48,
    y: y - 20,
    size: 9,
    font: fontHelveticaOblique,
    color: textColor,
  });

  y -= 60;

  // Section 3: Legal Attestation
  page.drawRectangle({
    x: 40,
    y: y - 5,
    width: 532,
    height: 18,
    color: sageSurface,
  });

  page.drawText("SECTION 3: LEGAL ATTESTATION & PENALTY DECLARATION", {
    x: 46,
    y: y,
    size: 8.5,
    font: fontHelveticaBold,
    color: primaryColor,
  });

  y -= 20;

  const declarationLines = [
    "I declare, under penalty of perjury under the laws of the applicable jurisdiction, that I am authorized to sign",
    "on behalf of the purchaser named above; that the exempt status claimed herein is valid under applicable statutes;",
    "and that if the tangible personal property, software license, or taxable digital service purchased under this certificate",
    "is subsequently used in a non-exempt manner, the purchaser assumes direct liability for all uncollected sales or use tax,",
    "penalties, and statutory interest due to the state or local taxing authority.",
  ];

  for (const line of declarationLines) {
    page.drawText(line, {
      x: 42,
      y,
      size: 7.8,
      font: fontHelvetica,
      color: textColor,
    });
    y -= 11;
  }

  y -= 14;

  // Section 4: Signature Block
  drawFieldBox("Authorized Signer Printed Name", input.signerName, 40, 260);
  drawFieldBox("Signer Title / Capacity", input.signerTitle, 310, 130);
  drawFieldBox("Date Signed", input.signedDate, 450, 122);

  y -= 52;

  // Signature box
  page.drawText("DIGITAL SIGNATURE OF AUTHORIZED PURCHASER:", {
    x: 40,
    y: y + 2,
    size: 7.5,
    font: fontHelveticaBold,
    color: mutedColor,
  });

  page.drawRectangle({
    x: 40,
    y: y - 55,
    width: 532,
    height: 52,
    borderColor: primaryColor,
    borderWidth: 1,
    color: rgb(0.99, 0.99, 1.0),
  });

  // If a signature image was drawn on the canvas, embed it!
  if (input.signatureDataUrl && input.signatureDataUrl.startsWith("data:image/png;base64,")) {
    try {
      const base64Data = input.signatureDataUrl.replace(/^data:image\/png;base64,/, "");
      const binaryString = atob(base64Data);
      const imgBytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        imgBytes[i] = binaryString.charCodeAt(i);
      }
      const embeddedSig = await pdfDoc.embedPng(imgBytes);
      const sigDims = embeddedSig.scaleToFit(200, 42);
      page.drawImage(embeddedSig, {
        x: 50,
        y: y - 48,
        width: sigDims.width,
        height: sigDims.height,
      });
    } catch {
      page.drawText(sanitizeText(input.signerName), {
        x: 52,
        y: y - 30,
        size: 16,
        font: fontHelveticaBold,
        color: primaryColor,
      });
    }
  } else {
    page.drawText(sanitizeText(input.signerName), {
      x: 52,
      y: y - 30,
      size: 16,
      font: fontHelveticaBold,
      color: primaryColor,
    });
  }

  page.drawText(`Digitally executed via SaaSTaxCalc ECM on ${input.signedDate}`, {
    x: 320,
    y: y - 48,
    size: 8,
    font: fontHelveticaOblique,
    color: mutedColor,
  });

  // Footer Audit Trail
  page.drawText(
    `Official Audit Record ID: STC-EX-${input.buyerState}-${Date.now().toString(36).toUpperCase()} | Retain for 4 years`,
    {
      x: 40,
      y: 25,
      size: 8,
      font: fontHelvetica,
      color: mutedColor,
    }
  );

  const rawBytes = await pdfDoc.save();
  const pdfBytes = new Uint8Array(rawBytes.buffer as ArrayBuffer);

  // Convert to Data URL
  let binary = "";
  for (let i = 0; i < pdfBytes.length; i++) {
    binary += String.fromCharCode(pdfBytes[i]);
  }
  const base64 = btoa(binary);
  const dataUrl = `data:application/pdf;base64,${base64}`;

  const safeCompany = input.buyerLegalName.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 24);
  const fileName = `${input.buyerState}_Exemption_Certificate_${safeCompany}.pdf`;

  return { pdfBytes, dataUrl, fileName };
}
