import zlib from "zlib";
import { EcmExemptionType } from "@/lib/ecm/ecmTypes";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";

export interface ScannedCertificateFields {
  buyerCompanyName: string;
  buyerLegalName: string;
  buyerAddress?: string;
  signerName?: string;
  issuingJurisdiction?: string;
  documentType?: string;
  pageCount?: number;
  fieldConfidence?: Record<string, number>;
  isExemptionDocument: boolean;
  isInvalidW9: boolean;
  isBlankForm?: boolean;
  filledFieldCount?: number;
  totalFormFields?: number;
  contactEmail: string;
  stateCode: string;
  coveredStates: string[];
  exemptionType: EcmExemptionType;
  formNumber: string;
  taxId: string;
  signedDate: string;
  expirationDate: string;
  hasSignature: boolean;
  confidence: number;
  engine: "azure_document_intelligence" | "gemini_vision" | "openai_vision" | "heuristic_fallback";
  notes: string;
}

const VALID_STATES = new Set([
  "AL","AK","AZ","AR","CA","CO","CT","DE","DC","FL","GA","HI","ID","IL","IN","IA",
  "KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM",
  "NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA",
  "WV","WI","WY",
]);

const VALID_EXEMPTION_TYPES = new Set<EcmExemptionType>([
  "resale",
  "nonprofit",
  "government",
  "mpu_software",
  "ca_direct_pay_5m",
  "ca_rd_partial",
  "co_negotiated_msa",
]);

const OCR_SYSTEM_PROMPT = `You are a strict U.S. sales tax exemption certificate document parser.
Inspect ONLY the actual contents of the attached PDF or image and return ONLY a strict JSON object with these exact keys:
{
  "isExemptionDocument": true,
  "isInvalidW9": false,
  "isBlankForm": false,
  "buyerCompanyName": "Exact legal name filled in by the buyer/purchaser, or empty string if blank",
  "buyerLegalName": "Same as buyerCompanyName, or empty string if blank",
  "buyerAddress": "Buyer street/city/state/zip filled in on the form, or empty string if blank",
  "signerName": "Name of the person who signed the form, or empty string if blank",
  "contactEmail": "Buyer email if printed/filled on the form, otherwise empty string",
  "stateCode": "Primary 2-letter U.S. state code covered by the certificate (or empty string if not filled/specified)",
  "coveredStates": ["Array of all 2-letter U.S. state codes actually checked or listed by the buyer"],
  "exemptionType": "One of: resale, nonprofit, government, mpu_software, ca_direct_pay_5m, ca_rd_partial, co_negotiated_msa",
  "formNumber": "Exact form code printed on document, e.g. CDTFA-230, Form 01-339, ST-120, DR-13, SSTGB F0003, MTC Uniform",
  "taxId": "Buyer seller permit number, resale registration number, EIN, or exemption number actually filled in (or empty string if blank)",
  "signedDate": "YYYY-MM-DD date signed actually filled in (or empty string if missing)",
  "expirationDate": "YYYY-MM-DD expiration date if printed (empty string if blanket / no expiration)",
  "hasSignature": false,
  "confidence": 90,
  "notes": "One short sentence noting whether the form is blank/unfilled, missing a signature, missing required fields, or complete."
}
Rules:
- NEVER invent, guess, or copy buyer details from the filename or from printed template labels/instructions. Return empty string "" for any field that is blank or not filled in by the buyer.
- If the document is a blank/unfilled certificate template (only printed form headers, instructions, and empty fields, with no buyer name, no tax ID, and no signature filled in), you MUST set "isBlankForm": true, set "hasSignature": false, and leave buyerCompanyName, buyerLegalName, taxId, signedDate, and signerName as empty strings "".
- Only set "hasSignature": true if an actual signature, typed signer name in the signature block, or signed attestation is present — NEVER set hasSignature to true merely because the blank form prints a "Signature" label.
- If the document is an IRS Form W-9, set "isInvalidW9": true and "isExemptionDocument": false.
- If the form is an MTC Uniform Certificate or Streamlined Sales Tax (SSTGB F0003), only include states in coveredStates that the buyer actually filled in or selected — do not list every state printed in the form instructions.
- For dates, always convert to YYYY-MM-DD.
- If a contact email is not present in the document, leave contactEmail empty.`;

function parseJsonSafely(text: string): Record<string, unknown> | null {
  const cleaned = text
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        const parsed = JSON.parse(match[0]);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

function parseBoolean(value: unknown, defaultValue: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  const normalized = String(value ?? "").trim().toLowerCase();
  if (["true", "yes", "y", "1", "selected", "checked", "present", "signed"].includes(normalized)) {
    return true;
  }
  if (["false", "no", "n", "0", "unselected", "unchecked", "absent", "unsigned"].includes(normalized)) {
    return false;
  }
  return defaultValue;
}

function normalizeExtracted(
  raw: Record<string, unknown>,
  engine: ScannedCertificateFields["engine"],
  formFieldMeta?: { filledFieldCount?: number; totalFormFields?: number }
): ScannedCertificateFields {
  const rawStates: string[] = Array.isArray(raw.coveredStates)
    ? raw.coveredStates.map((s) => String(s || "").trim().toUpperCase()).filter((s) => VALID_STATES.has(s))
    : [];
  let primaryState = String(raw.stateCode || "").trim().toUpperCase();
  if (!VALID_STATES.has(primaryState)) {
    primaryState = rawStates[0] || "";
  }
  const coveredStates = Array.from(new Set([primaryState, ...rawStates].filter(Boolean)));
  const rawType = String(raw.exemptionType || "resale").trim() as EcmExemptionType;
  const exemptionType: EcmExemptionType = VALID_EXEMPTION_TYPES.has(rawType) ? rawType : "resale";

  const isoDate = (val: unknown) => {
    const s = String(val || "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
  };

  const confidenceNum = Number(raw.confidence);
  const confidence = Number.isFinite(confidenceNum)
    ? Math.max(0, Math.min(100, Math.round(confidenceNum)))
    : 82;

  const buyerName = String(raw.buyerLegalName || raw.buyerCompanyName || "").trim().slice(0, 140);
  const buyerAddress = String(raw.buyerAddress || "").trim().slice(0, 160);
  const signerName = String(raw.signerName || "").trim().slice(0, 100);
  const formNumber = String(raw.formNumber || "").trim().slice(0, 80);
  const taxId = String(raw.taxId || "").trim().slice(0, 60);
  const signedDate = isoDate(raw.signedDate);
  const expirationDate = isoDate(raw.expirationDate);
  const formStr = formNumber.toUpperCase();
  const isW9 = parseBoolean(raw.isInvalidW9, formStr.includes("W-9") || formStr.includes("W9"));
  const isExemptionDoc = parseBoolean(raw.isExemptionDocument, !isW9);
  const hasSignature = parseBoolean(raw.hasSignature, false);

  const hasAnyBuyerData = Boolean(
    buyerName || taxId || signedDate || signerName || hasSignature || buyerAddress
  );
  const pdfHasEmptyInteractiveForm =
    typeof formFieldMeta?.totalFormFields === "number" &&
    formFieldMeta.totalFormFields >= 4 &&
    formFieldMeta.filledFieldCount === 0;
  const aiMarkedBlank = parseBoolean(raw.isBlankForm, false);
  const isBlankForm =
    !isW9 &&
    (aiMarkedBlank ||
      (pdfHasEmptyInteractiveForm && !hasAnyBuyerData) ||
      (isExemptionDoc && !hasAnyBuyerData && Boolean(formNumber)));

  const rawNotes = String(raw.notes || "").trim().slice(0, 240);
  const notes = isBlankForm
    ? rawNotes ||
      "Uploaded form appears blank or unfilled — no buyer information, tax ID, or signature was found."
    : rawNotes;

  return {
    buyerCompanyName: buyerName,
    buyerLegalName: buyerName,
    buyerAddress: buyerAddress || undefined,
    signerName: signerName || undefined,
    isExemptionDocument: isExemptionDoc,
    isInvalidW9: isW9,
    isBlankForm,
    filledFieldCount: formFieldMeta?.filledFieldCount,
    totalFormFields: formFieldMeta?.totalFormFields,
    contactEmail: String(raw.contactEmail || "").trim().toLowerCase().slice(0, 140),
    stateCode: primaryState,
    coveredStates,
    exemptionType,
    formNumber,
    taxId,
    signedDate,
    expirationDate,
    hasSignature: isBlankForm ? false : hasSignature,
    confidence,
    engine,
    notes,
  };
}

export function fallbackExtractFromFilename(
  fileName: string,
  reasonNote?: string
): ScannedCertificateFields {
  const base = fileName.replace(/\.[^.]+$/, "");
  const upper = base.toUpperCase();
  let stateCode = "";
  const tokens = upper.split(/[^A-Z0-9]+/).filter(Boolean);
  for (const tok of tokens) {
    if (tok.length === 2 && VALID_STATES.has(tok)) {
      stateCode = tok;
      break;
    }
  }
  const formMatch = upper.match(
    /(CDTFA[-\s]?230|BOE[-\s]?230|ST[-\s]?\d{2,4}[A-Z]?|DR[-\s]?\d{2,4}|01[-\s]?339|F0003|MTC|REV[-\s]?1220)/
  );
  const isW9 = upper.includes("W-9") || upper.includes("W9");

  return {
    buyerCompanyName: "",
    buyerLegalName: "",
    isExemptionDocument: !isW9,
    isInvalidW9: isW9,
    isBlankForm: false,
    contactEmail: "",
    stateCode,
    coveredStates: stateCode ? [stateCode] : [],
    exemptionType: /nonprofit|501c3/i.test(base)
      ? "nonprofit"
      : /gov|municipal|school/i.test(base)
        ? "government"
        : "resale",
    formNumber: formMatch ? formMatch[1].replace(/\s+/g, "-") : "",
    taxId: "",
    signedDate: "",
    expirationDate: "",
    hasSignature: false,
    confidence: 35,
    engine: "heuristic_fallback",
    notes:
      reasonNote ||
      "Automatic scan could not read text from this file — please open the document and verify every field manually.",
  };
}

export function resolveAiVisionKeys() {
  const geminiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.GOOGLE_AI_API_KEY ||
    process.env.GOOGLE_GENERATIVE_AI_API_KEY ||
    process.env.GOOGLE_API_KEY ||
    ""
  ).trim();
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();
  return { geminiKey, openaiKey };
}

function resolveAzureOpenAIConfig() {
  const endpoint = (process.env.AZURE_OPENAI_ENDPOINT || "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.AZURE_OPENAI_API_KEY || "").trim();
  const deployment = (process.env.AZURE_OPENAI_DEPLOYMENT || "").trim();
  const apiVersion = (process.env.AZURE_OPENAI_API_VERSION || "2025-04-01-preview").trim();
  if (!endpoint || !apiKey || !deployment) return { configured: false as const };
  return { configured: true as const, endpoint, apiKey, deployment, apiVersion };
}

function parseToUnicodeCMap(cmapStr: string, map: Map<number, string>) {
  const decodeHex = (hex: string): string => {
    let out = "";
    for (let i = 0; i + 3 < hex.length; i += 4) {
      const code = parseInt(hex.slice(i, i + 4), 16);
      if (Number.isFinite(code) && code > 0) out += String.fromCharCode(code);
    }
    if (!out && hex.length === 2) {
      const code = parseInt(hex, 16);
      if (Number.isFinite(code) && code > 0) out = String.fromCharCode(code);
    }
    return out;
  };
  const bfCharBlockRe = /beginbfchar\s*([\s\S]*?)\s*endbfchar/g;
  let bm: RegExpExecArray | null;
  while ((bm = bfCharBlockRe.exec(cmapStr)) !== null) {
    const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let pm: RegExpExecArray | null;
    while ((pm = pairRe.exec(bm[1])) !== null) {
      const src = parseInt(pm[1], 16);
      const dst = decodeHex(pm[2]);
      if (Number.isFinite(src) && dst) map.set(src, dst);
    }
  }
  const bfRangeBlockRe = /beginbfrange\s*([\s\S]*?)\s*endbfrange/g;
  while ((bm = bfRangeBlockRe.exec(cmapStr)) !== null) {
    const rangeRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
    let rm: RegExpExecArray | null;
    while ((rm = rangeRe.exec(bm[1])) !== null) {
      const start = parseInt(rm[1], 16);
      const end = parseInt(rm[2], 16);
      let dstCode = parseInt(rm[3], 16);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end - start > 512) continue;
      for (let c = start; c <= end; c++, dstCode++) {
        map.set(c, String.fromCharCode(dstCode));
      }
    }
  }
}

export async function extractPdfTextWithCMap(bytes: Buffer): Promise<{
  text: string;
  pageCount: number;
  totalFormFields: number;
  filledFieldCount: number;
}> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pageCount = Math.max(1, doc.getPageCount());
  const cmap = new Map<number, string>();
  const contentStreams: string[] = [];

  let totalFormFields = 0;
  let filledFieldCount = 0;
  const filledFormEntries: string[] = [];
  try {
    const form = doc.getForm();
    const fields = form.getFields();
    totalFormFields = fields.length;
    for (const field of fields) {
      const name = field.getName();
      const fAny = field as unknown as {
        getText?: () => string | undefined;
        isChecked?: () => boolean;
        getSelected?: () => string | string[] | undefined;
      };
      if (typeof fAny.getText === "function") {
        const val = String(fAny.getText() || "").trim();
        if (val) {
          filledFieldCount += 1;
          filledFormEntries.push(`${name}: ${val}`);
        }
      } else if (typeof fAny.isChecked === "function") {
        if (fAny.isChecked()) {
          filledFieldCount += 1;
          filledFormEntries.push(`${name}: [checked]`);
        }
      } else if (typeof fAny.getSelected === "function") {
        const sel = fAny.getSelected();
        const val = Array.isArray(sel)
          ? sel
              .map((v) => String(v || "").trim())
              .filter((v) => v && !/^(-+|select|none|n\/a)$/i.test(v))
              .join(", ")
          : String(sel || "").trim();
        if (val && !/^(-+|select|none|n\/a)$/i.test(val)) {
          filledFieldCount += 1;
          filledFormEntries.push(`${name}: ${val}`);
        }
      }
    }
  } catch {
    // PDF has no interactive AcroForm or uses unsupported field types
  }

  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    let data: Uint8Array = obj.contents;
    const filter = obj.dict.get(PDFName.of("Filter"));
    if (filter && filter.toString().includes("FlateDecode")) {
      try {
        data = zlib.inflateSync(data);
      } catch {
        continue;
      }
    }
    const s = Buffer.from(data).toString("latin1");
    if (s.includes("beginbfchar") || s.includes("beginbfrange")) {
      parseToUnicodeCMap(s, cmap);
    }
    if (s.includes("BT") && (s.includes("Tj") || s.includes("TJ"))) {
      contentStreams.push(s);
    }
  }

  const decodeLiteral = (raw: string): string => {
    const unescaped = raw.replace(/\\([()\\nrtbf])/g, (_, ch) => {
      if (ch === "n") return "\n";
      if (ch === "r") return "\r";
      if (ch === "t") return "\t";
      return ch;
    });
    let mapped = "";
    let usedCmap = false;
    for (let i = 0; i < unescaped.length; i++) {
      const code = unescaped.charCodeAt(i);
      const ch = cmap.get(code);
      if (ch) {
        mapped += ch;
        usedCmap = true;
      } else {
        mapped += unescaped[i];
      }
    }
    return usedCmap ? mapped : unescaped;
  };

  const decodeHexString = (hex: string): string => {
    const clean = hex.replace(/\s+/g, "");
    if (!clean) return "";
    let out = "";
    const step = clean.length % 4 === 0 && cmap.size > 0 ? 4 : 2;
    for (let i = 0; i + step <= clean.length; i += step) {
      const code = parseInt(clean.slice(i, i + step), 16);
      const mapped = cmap.get(code);
      if (mapped) out += mapped;
      else if (code >= 32 && code <= 126) out += String.fromCharCode(code);
    }
    return out;
  };

  const lines: string[] = [];
  for (const s of contentStreams) {
    const opRe = /\((?:\\.|[^\\()])*\)\s*Tj|<[0-9A-Fa-f\s]+>\s*Tj|\[[^\[\]]*\]\s*TJ/g;
    let m: RegExpExecArray | null;
    while ((m = opRe.exec(s)) !== null) {
      const token = m[0];
      if (token.endsWith("TJ")) {
        const inner = token.slice(1, token.lastIndexOf("]"));
        const partRe = /\((?:\\.|[^\\()])*\)|<([0-9A-Fa-f\s]+)>/g;
        let pm: RegExpExecArray | null;
        let line = "";
        while ((pm = partRe.exec(inner)) !== null) {
          if (pm[1] !== undefined) line += decodeHexString(pm[1]);
          else line += decodeLiteral(pm[0].slice(1, -1));
        }
        if (line.trim()) lines.push(line.trim());
      } else if (token.startsWith("<")) {
        const hex = token.slice(1, token.indexOf(">"));
        const decoded = decodeHexString(hex);
        if (decoded.trim()) lines.push(decoded.trim());
      } else {
        const raw = token.slice(1, token.lastIndexOf(")"));
        const decoded = decodeLiteral(raw);
        if (decoded.trim()) lines.push(decoded.trim());
      }
    }
  }

  let combinedText = lines.join("\n");
  if (totalFormFields > 0) {
    if (filledFieldCount === 0) {
      combinedText += `\n\n[INTERACTIVE PDF FORM FIELDS: 0 of ${totalFormFields} fields filled — ALL INTERACTIVE FORM FIELDS ARE EMPTY]`;
    } else {
      combinedText += `\n\n[INTERACTIVE PDF FORM FIELDS: ${filledFieldCount} of ${totalFormFields} fields filled]\n${filledFormEntries.join("\n")}`;
    }
  }
  return { text: combinedText, pageCount, totalFormFields, filledFieldCount };
}

async function parseCertificateWithAzureOpenAI(params: {
  text?: string;
  imageBase64?: string;
  mimeType: string;
  fileName: string;
  pageCount?: number;
  totalFormFields?: number;
  filledFieldCount?: number;
  timeoutMs: number;
}): Promise<ScannedCertificateFields | null> {
  const cfg = resolveAzureOpenAIConfig();
  if (!cfg.configured) return null;
  const url = `${cfg.endpoint}/openai/deployments/${encodeURIComponent(cfg.deployment)}/chat/completions?api-version=${encodeURIComponent(cfg.apiVersion)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  try {
    const formFieldHint =
      typeof params.totalFormFields === "number" && params.totalFormFields > 0
        ? params.filledFieldCount === 0
          ? `\nPDF AcroForm inspection: 0 of ${params.totalFormFields} interactive fields are filled (all form fields are empty). Unless buyer data is visibly printed in the text body, mark isBlankForm: true.`
          : `\nPDF AcroForm inspection: ${params.filledFieldCount} of ${params.totalFormFields} interactive fields are filled.`
        : "";

    const userContent: Array<Record<string, unknown>> = [];
    if (params.text && params.text.trim()) {
      userContent.push({
        type: "text",
        text: `${OCR_SYSTEM_PROMPT}\n\nFilename: ${params.fileName}${formFieldHint}\nAlso include "buyerAddress" and "signerName" if present in the text.\n\nExtracted Document Text:\n${params.text.slice(0, 18000)}`,
      });
    } else if (params.imageBase64 && params.mimeType.startsWith("image/")) {
      userContent.push({
        type: "text",
        text: `${OCR_SYSTEM_PROMPT}\n\nFilename: ${params.fileName}${formFieldHint}\nAlso include "buyerAddress" and "signerName" if present.`,
      });
      userContent.push({
        type: "image_url",
        image_url: { url: `data:${params.mimeType};base64,${params.imageBase64}` },
      });
    } else {
      return null;
    }

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": cfg.apiKey },
      signal: controller.signal,
      body: JSON.stringify({
        messages: [{ role: "user", content: userContent }],
        max_completion_tokens: 900,
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const raw = json.choices?.[0]?.message?.content || "";
    const parsed = parseJsonSafely(raw);
    if (!parsed) return null;
    const normalized = normalizeExtracted(parsed, "azure_document_intelligence", {
      filledFieldCount: params.filledFieldCount,
      totalFormFields: params.totalFormFields,
    });
    return {
      ...normalized,
      buyerAddress: normalized.buyerAddress || String(parsed.buyerAddress || "").trim().slice(0, 160) || undefined,
      signerName: normalized.signerName || String(parsed.signerName || "").trim().slice(0, 100) || undefined,
      pageCount: params.pageCount || 1,
      documentType: normalized.isInvalidW9
        ? "IRS Form W-9"
        : /F0003|MTC/i.test(normalized.formNumber)
          ? "Multi-State Exemption Certificate"
          : "Resale Certificate",
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

type AzureDocumentField = {
  content?: string;
  confidence?: number;
  valueArray?: AzureDocumentField[];
  valueBoolean?: boolean;
  valueDate?: string;
  valueSelectionMark?: string;
  valueSignature?: string;
  valueString?: string;
};

type AzureDocumentFields = Record<string, AzureDocumentField>;

function azureValue(fields: AzureDocumentFields, names: string[]): unknown {
  for (const name of names) {
    const field = fields[name];
    if (!field) continue;
    if (typeof field.valueString === "string") return field.valueString;
    if (typeof field.valueDate === "string") return field.valueDate;
    if (typeof field.valueBoolean === "boolean") return field.valueBoolean;
    if (typeof field.valueSelectionMark === "string") return field.valueSelectionMark;
    if (typeof field.valueSignature === "string") return field.valueSignature;
    if (Array.isArray(field.valueArray)) {
      return field.valueArray.map((item) => item.valueString || item.content || "").filter(Boolean);
    }
    if (typeof field.content === "string") return field.content;
  }
  return undefined;
}

function azureExemptionType(value: unknown): string {
  const normalized = String(value || "").trim().toLowerCase().replace(/[_-]+/g, " ");
  if (normalized.includes("nonprofit") || normalized.includes("non profit") || normalized.includes("501")) {
    return "nonprofit";
  }
  if (normalized.includes("government") || normalized.includes("federal") || normalized.includes("municipal")) {
    return "government";
  }
  if (normalized.includes("direct pay") || normalized.includes("direct payment")) return "ca_direct_pay_5m";
  if (normalized.includes("research") || normalized.includes("development")) return "ca_rd_partial";
  if (normalized.includes("negotiated") || normalized.includes("msa")) return "co_negotiated_msa";
  if (normalized.includes("multi") || normalized.includes("prewritten") || normalized.includes("software")) {
    return "mpu_software";
  }
  return "resale";
}

function azureStates(value: unknown): string[] {
  const values = Array.isArray(value) ? value.map(String) : [String(value || "")];
  const matches = values.flatMap((item) => item.toUpperCase().match(/\b[A-Z]{2}\b/g) || []);
  return Array.from(new Set(matches.filter((state) => VALID_STATES.has(state))));
}

function normalizeAzureFields(fields: AzureDocumentFields): ScannedCertificateFields {
  const confidenceValues = Object.values(fields)
    .map((field) => field.confidence)
    .filter((value): value is number => Number.isFinite(value));
  const confidence = confidenceValues.length
    ? Math.round((confidenceValues.reduce((sum, value) => sum + value, 0) / confidenceValues.length) * 100)
    : 70;
  const rawCoveredStates = azureValue(fields, ["coveredStates", "jurisdictions"]);
  const coveredStates = azureStates(rawCoveredStates);
  const rawStateCode = String(azureValue(fields, ["stateCode", "state", "primaryState"]) || "").toUpperCase();
  const formNumber = String(azureValue(fields, ["formNumber", "formCode", "certificateNumber"]) || "");
  const isW9 = /W-?9/i.test(formNumber);
  const signature = azureValue(fields, ["hasSignature", "signature", "signaturePresent"]);

  return normalizeExtracted(
    {
      buyerCompanyName: azureValue(fields, ["buyerCompanyName", "buyerLegalName", "purchaserName", "businessName"]),
      buyerLegalName: azureValue(fields, ["buyerLegalName", "buyerCompanyName", "purchaserName", "businessName"]),
      isExemptionDocument: azureValue(fields, ["isExemptionDocument", "isExemptionCertificate"]),
      isInvalidW9: azureValue(fields, ["isInvalidW9", "isW9"]) ?? isW9,
      contactEmail: azureValue(fields, ["contactEmail", "email"]),
      stateCode: rawStateCode,
      coveredStates,
      exemptionType: azureExemptionType(azureValue(fields, ["exemptionType", "exemptionReason", "reason"])),
      formNumber,
      taxId: azureValue(fields, ["taxId", "permitNumber", "registrationNumber", "ein"]),
      signedDate: azureValue(fields, ["signedDate", "signatureDate", "dateSigned"]),
      expirationDate: azureValue(fields, ["expirationDate", "expiryDate", "validThrough"]),
      hasSignature: signature,
      confidence,
      notes: azureValue(fields, ["notes", "reviewNotes"]) || "Document scanned. Please verify the extracted fields.",
    },
    "azure_document_intelligence"
  );
}

function resolveAzureDocumentIntelligenceConfig() {
  const endpoint = (process.env.AZURE_DOCUMENT_INTELLIGENCE_ENDPOINT || "").trim().replace(/\/+$/, "");
  const key = (process.env.AZURE_DOCUMENT_INTELLIGENCE_KEY || "").trim();
  const modelId = (process.env.AZURE_DOCUMENT_INTELLIGENCE_MODEL_ID || "prebuilt-read").trim();
  const tier = (process.env.AZURE_DOCUMENT_INTELLIGENCE_TIER || "F0").trim().toUpperCase();
  if (!endpoint || !key) return { configured: false as const };
  try {
    if (new URL(endpoint).protocol !== "https:") {
      return { configured: true as const, error: "Azure Document Intelligence endpoint must use HTTPS." };
    }
  } catch {
    return { configured: true as const, error: "Azure Document Intelligence endpoint is not a valid URL." };
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._~-]{1,63}$/.test(modelId)) {
    return { configured: true as const, error: "Azure Document Intelligence model ID has an invalid format." };
  }
  return { configured: true as const, endpoint, key, modelId, tier };
}

export function resolveAzureDocIntelConfig() {
  const cfg = resolveAzureDocumentIntelligenceConfig();
  if (!cfg.configured || "error" in cfg) {
    return { configured: false as const, endpoint: "", key: "", modelId: "prebuilt-read", tier: "F0" };
  }
  return cfg;
}

export async function extractTextWithAzureDocumentIntelligence(params: {
  rawBase64: string;
  timeoutMs?: number;
}): Promise<{ ok: true; content: string; pageCount: number } | { ok: false; error: string }> {
  const cfg = resolveAzureDocIntelConfig();
  if (!cfg.configured) {
    return { ok: false, error: "Document text extraction is not configured." };
  }
  const deadline = Date.now() + (params.timeoutMs || 20_000);
  const endpointsToTry = [
    `${cfg.endpoint}/documentintelligence/documentModels/prebuilt-read:analyze?api-version=2024-11-30`,
    `${cfg.endpoint}/formrecognizer/documentModels/prebuilt-read:analyze?api-version=2023-07-31`,
  ];

  let operationLocation = "";
  let lastErr = "Document scanner could not analyze this file.";

  for (const url of endpointsToTry) {
    try {
      const remaining = Math.max(3000, deadline - Date.now());
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), Math.min(remaining, 12_000));
      const submitRes = await fetch(url, {
        method: "POST",
        headers: {
          "Ocp-Apim-Subscription-Key": cfg.key,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({ base64Source: params.rawBase64 }),
      });
      clearTimeout(timer);
      if (submitRes.status === 202 || submitRes.ok) {
        operationLocation = submitRes.headers.get("operation-location") || "";
        if (operationLocation) break;
      } else if (submitRes.status === 404) {
        continue;
      } else if (submitRes.status === 401 || submitRes.status === 403) {
        return { ok: false, error: "Document extraction credentials were rejected on the server." };
      } else {
        lastErr = `Document scan error (${submitRes.status}).`;
      }
    } catch {
      lastErr = "Document extraction request timed out.";
    }
  }

  if (!operationLocation) {
    return { ok: false, error: lastErr };
  }

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 650));
    try {
      const pollRes = await fetch(operationLocation, {
        method: "GET",
        headers: { "Ocp-Apim-Subscription-Key": cfg.key },
        cache: "no-store",
      });
      if (!pollRes.ok) continue;
      const data = (await pollRes.json().catch(() => null)) as {
        status?: string;
        analyzeResult?: { content?: string; pages?: unknown[] };
      } | null;
      if (data?.status === "succeeded") {
        const content = String(data.analyzeResult?.content || "").trim();
        const pageCount = Array.isArray(data.analyzeResult?.pages) ? data.analyzeResult.pages.length : 1;
        if (content) return { ok: true, content, pageCount };
        return { ok: false, error: "Document scanner found no readable text in this file." };
      }
      if (data?.status === "failed") {
        return { ok: false, error: "Document scanner could not read this file." };
      }
    } catch {
      // Keep polling until deadline
    }
  }

  return { ok: false, error: "Document extraction timed out while reading this file." };
}

async function scanWithAzureDocumentIntelligence(params: {
  endpoint: string;
  key: string;
  modelId: string;
  rawBase64: string;
  bytes: Buffer;
  mimeType: string;
  fileName: string;
  timeoutMs: number;
}): Promise<{ ok: true; extracted: ScannedCertificateFields } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs);
  const headers = { "Content-Type": "application/json", "Ocp-Apim-Subscription-Key": params.key };
  const modelId = encodeURIComponent(params.modelId);
  const apiVersion = "2024-11-30";
  const analyzeUrl = `${params.endpoint}/documentintelligence/documentModels/${modelId}:analyze?api-version=${apiVersion}`;

  let detectedPageCount = 1;
  try {
    if (params.mimeType === "application/pdf") {
      try {
        const pdf = await PDFDocument.load(params.bytes, { ignoreEncryption: false });
        detectedPageCount = Math.max(1, pdf.getPageCount());
      } catch (pdfErr) {
        const msg = pdfErr instanceof Error ? pdfErr.message : "";
        if (/encrypt|password/i.test(msg)) {
          return { ok: false, error: "This PDF is password-protected. Remove the password and upload again." };
        }
        try {
          const pdfFallback = await PDFDocument.load(params.bytes, { ignoreEncryption: true });
          detectedPageCount = Math.max(1, pdfFallback.getPageCount());
        } catch {
          return { ok: false, error: "This PDF appears corrupted or unreadable. Please re-export and upload again." };
        }
      }
    }

    if (params.bytes.length > 4 * 1024 * 1024 && (process.env.AZURE_DOCUMENT_INTELLIGENCE_TIER || "F0").toUpperCase() === "F0") {
      return { ok: false, error: "Document exceeds the current 4 MB automatic extraction limit. Compress the file or enter fields manually." };
    }

    const response = await fetch(analyzeUrl, {
      method: "POST",
      headers,
      signal: controller.signal,
      body: JSON.stringify({ base64Source: params.rawBase64 }),
    });
    if (response.status === 429) {
      return { ok: false, error: "Extraction service is temporarily busy. Please retry this document in a moment." };
    }
    if (response.status !== 202) {
      return {
        ok: false,
        error: response.status === 401 || response.status === 403
          ? "Document extraction service credentials need to be checked on the server."
          : `Could not process this document right now (HTTP ${response.status}).`,
      };
    }

    const operationLocation = response.headers.get("operation-location");
    if (!operationLocation) return { ok: false, error: "Document extraction did not return a status link. Please retry." };
    const operationUrl = new URL(operationLocation);
    if (operationUrl.protocol !== "https:" || operationUrl.host !== new URL(params.endpoint).host) {
      return { ok: false, error: "Unexpected extraction service response. Please retry." };
    }

    const deadline = Date.now() + params.timeoutMs;
    while (Date.now() < deadline) {
      const poll = await fetch(operationUrl, { headers: { "Ocp-Apim-Subscription-Key": params.key }, signal: controller.signal });
      if (poll.status === 429) {
        await new Promise((resolve) => setTimeout(resolve, 1100));
        continue;
      }
      if (!poll.ok) return { ok: false, error: `Document analysis status check failed (HTTP ${poll.status}).` };

      const result = await poll.json() as {
        status?: string;
        error?: { message?: string };
        analyzeResult?: {
          content?: string;
          documents?: Array<{ fields?: AzureDocumentFields }>;
        };
      };
      if (result.status === "succeeded") {
        const fields = result.analyzeResult?.documents?.[0]?.fields;
        if (fields && Object.keys(fields).length > 0) {
          return { ok: true, extracted: normalizeAzureFields(fields) };
        }
        const rawText = String(result.analyzeResult?.content || "").trim();
        if (!rawText) {
          return { ok: false, error: "Document scan finished but found no readable text in this file." };
        }
        const trimmedText = rawText.slice(0, 18_000);
        const aiStructured = await parseCertificateWithAzureOpenAI({
          text: trimmedText,
          mimeType: params.mimeType,
          fileName: params.fileName,
          pageCount: detectedPageCount,
          timeoutMs: Math.min(12_000, params.timeoutMs),
        });
        if (
          aiStructured &&
          (aiStructured.isBlankForm ||
            aiStructured.isInvalidW9 ||
            aiStructured.isExemptionDocument === false ||
            aiStructured.buyerCompanyName ||
            aiStructured.taxId ||
            aiStructured.formNumber)
        ) {
          return { ok: true, extracted: aiStructured };
        }

        // Azure-only deterministic parser (fast fallback when Azure OpenAI is unavailable)
        const base = fallbackExtractFromFilename(
          params.fileName,
          "Document text extracted."
        );
        const upper = trimmedText.toUpperCase();
        const formMatch = upper.match(
          /(CDTFA[-\s]?230|BOE[-\s]?230|FORM\s*01[-\s]?339|01[-\s]?339|ST[-\s]?(?:120|119|105|10|5|3)\b|ST3\b|DR[-\s]?(?:0563|5002|13)\b|FORM\s*5000|CRT[-\s]?61|E[-\s]?595E|F0003|MTC\s*UNIFORM|REV[-\s]?1220)/
        );
        const taxMatch = trimmedText.match(
          /(?:seller'?s?\s*permit|permit\s*(?:no|number|#)|sales\s+tax\s+identification\s+number\s+is|taxpayer\s*(?:no|number|#)|tax\s*(?:id|number|#)|registration\s*(?:no|number|#)|tpt\s*(?:no|number|#)|fein|ein)(?:\s*\([^)]*\))?\s*[:#\n]?\s*([A-Z0-9][A-Z0-9-]{5,22})/i
        ) || trimmedText.match(/\b(\d{2}-\d{6,8}|\d{11})\b/);
        const isW9 = /\bFORM\s+W-?9\b|REQUEST\s+FOR\s+TAXPAYER\s+IDENTIFICATION/i.test(trimmedText);
        const detectedForm = formMatch ? formMatch[1].replace(/\s+/g, " ") : base.formNumber;
        const formUpper = detectedForm.toUpperCase();

        const STATE_NAME_MAP: Array<[RegExp, string]> = [
          [/\bTEXAS\b/, "TX"],
          [/\bCALIFORNIA\b/, "CA"],
          [/\bARIZONA\b/, "AZ"],
          [/\bCOLORADO\b/, "CO"],
          [/\bNEW\s+YORK\b/, "NY"],
          [/\bPENNSYLVANIA\b/, "PA"],
          [/\bFLORIDA\b/, "FL"],
          [/\bILLINOIS\b/, "IL"],
          [/\bGEORGIA\b/, "GA"],
          [/\bNEW\s+JERSEY\b/, "NJ"],
          [/\bNORTH\s+CAROLINA\b/, "NC"],
          [/\bINDIANA\b/, "IN"],
          [/\bOHIO\b/, "OH"],
          [/\bMICHIGAN\b/, "MI"],
          [/\bMINNESOTA\b/, "MN"],
          [/\bVIRGINIA\b/, "VA"],
          [/\bWASHINGTON\b/, "WA"],
          [/\bMASSACHUSETTS\b/, "MA"],
          [/\bTENNESSEE\b/, "TN"],
          [/\bMISSOURI\b/, "MO"],
          [/\bMARYLAND\b/, "MD"],
          [/\bWISCONSIN\b/, "WI"],
          [/\bOREGON\b/, "OR"],
          [/\bUTAH\b/, "UT"],
          [/\bNEVADA\b/, "NV"],
        ];

        let detectedState = base.stateCode;
        if (/\b01[-\s]?339\b/.test(formUpper)) detectedState = "TX";
        else if (/\b(CDTFA|BOE)[-\s]?230\b/.test(formUpper)) detectedState = "CA";
        else if (/\bFORM\s*5000\b/.test(formUpper)) detectedState = "AZ";
        else if (/\bDR[-\s]?(0563|5002)\b/.test(formUpper)) detectedState = "CO";
        else if (/\bDR[-\s]?13\b/.test(formUpper)) detectedState = "FL";
        else if (/\bST[-\s]?(120|119)\b/.test(formUpper)) detectedState = "NY";
        else if (/\bREV[-\s]?1220\b/.test(formUpper)) detectedState = "PA";
        else if (/\bCRT[-\s]?61\b/.test(formUpper)) detectedState = "IL";
        else if (/\bE[-\s]?595E\b/.test(formUpper)) detectedState = "NC";
        else {
          for (const [re, code] of STATE_NAME_MAP) {
            if (re.test(upper)) {
              detectedState = code;
              break;
            }
          }
        }

        const buyerLineMatch = trimmedText.match(
          /(?:name\s+of\s+firm\s*\(?buyer\)?|name\s+of\s+purchaser[^:\n]*|purchaser(?:'s)?\s+(?:firm\s+or\s+)?name|buyer(?:'s)?\s+(?:legal\s+)?name)\s*[:\n]\s*([^\n]{3,90})/i
        );
        const cleanedBuyer = buyerLineMatch?.[1]?.trim() || "";

        const addressMatch = trimmedText.match(
          /(?:address\s*(?:\([^)]*\))?|street\s+address|business\s+address)\s*[:\n]\s*([^\n]{5,120})/i
        );
        const buyerAddress = addressMatch?.[1]?.trim() || "";

        const signerMatch = trimmedText.match(
          /(?:printed\s+name|name\s+of\s+signer|signed\s+by|authorized\s+person|print\s+name)\s*[:\n]\s*([A-Za-z][A-Za-z .'-]{2,60})/i
        );
        const signerName = signerMatch?.[1]?.trim() || "";

        const expMatch = trimmedText.match(
          /(?:expir(?:ation|es|y)\s*(?:date)?|valid\s+through|good\s+until)\s*[:\s]*(\d{1,2}[\/-]\d{1,2}[\/-]\d{4}|\d{4}-\d{2}-\d{2})/i
        );
        let parsedExpirationDate = "";
        if (expMatch?.[1]) {
          const rawExp = expMatch[1].trim();
          if (/^\d{4}-\d{2}-\d{2}$/.test(rawExp)) {
            parsedExpirationDate = rawExp;
          } else {
            const parts = rawExp.split(/[\/-]/);
            if (parts.length === 3) {
              const mm = parts[0].padStart(2, "0");
              const dd = parts[1].padStart(2, "0");
              const yyyy = parts[2];
              if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
                parsedExpirationDate = `${yyyy}-${mm}-${dd}`;
              }
            }
          }
        }

        const dateMatch = trimmedText.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})\b/);
        let parsedSignedDate = "";
        if (dateMatch) {
          const mm = dateMatch[1].padStart(2, "0");
          const dd = dateMatch[2].padStart(2, "0");
          const yyyy = dateMatch[3];
          if (Number(mm) >= 1 && Number(mm) <= 12 && Number(dd) >= 1 && Number(dd) <= 31) {
            parsedSignedDate = `${yyyy}-${mm}-${dd}`;
          }
        }
        const hasSig =
          /(?:sign\s*here|signature|authorized\s+signature|signed\s+by)/i.test(trimmedText) &&
          Boolean(parsedSignedDate || signerName);

        const extractedTaxId = taxMatch ? taxMatch[1].trim() : "";
        const isMultiState = /\b(F0003|MTC\s*UNIFORM)\b/i.test(detectedForm);
        const isBlankForm =
          !isW9 &&
          Boolean(formMatch) &&
          !cleanedBuyer &&
          !extractedTaxId &&
          !parsedSignedDate &&
          !signerName &&
          !hasSig;
        const documentType = isW9
          ? "IRS Form W-9"
          : isMultiState
            ? "Multi-State Exemption Certificate"
            : /resale/i.test(trimmedText)
              ? "Resale Certificate"
              : "Sales Tax Exemption Certificate";

        const fieldConfidence: Record<string, number> = {
          buyerLegalName: buyerLineMatch ? 91 : 20,
          buyerAddress: buyerAddress ? 86 : 20,
          stateCode: formMatch ? 95 : detectedState ? 84 : 20,
          formNumber: formMatch ? 94 : detectedForm ? 70 : 20,
          taxId: taxMatch ? 92 : 20,
          exemptionType: 84,
          signerName: signerName ? 86 : 20,
          signature: hasSig ? 82 : 25,
          signedDate: dateMatch ? 88 : 20,
          expirationDate: expMatch ? 88 : 75,
        };

        return {
          ok: true,
          extracted: {
            ...base,
            buyerCompanyName: cleanedBuyer,
            buyerLegalName: cleanedBuyer,
            buyerAddress,
            signerName,
            issuingJurisdiction: isMultiState ? "Multi-State" : detectedState,
            documentType,
            pageCount: detectedPageCount,
            fieldConfidence,
            stateCode: detectedState,
            coveredStates: detectedState ? [detectedState] : [],
            isExemptionDocument: !isW9,
            isInvalidW9: isW9,
            isBlankForm,
            formNumber: detectedForm,
            taxId: extractedTaxId,
            signedDate: parsedSignedDate,
            expirationDate: parsedExpirationDate,
            hasSignature: isBlankForm ? false : hasSig,
            confidence: isBlankForm ? 85 : taxMatch && formMatch ? 88 : 74,
            engine: "azure_document_intelligence",
            notes: isBlankForm
              ? "Uploaded form appears blank or unfilled — no buyer information, tax ID, or signature was found."
              : "Document scanned. Please verify the extracted fields.",
          },
        };
      }
      if (result.status === "failed") {
        return { ok: false, error: "Could not read this document. Please check that the file is clear and not corrupted." };
      }

      const retryAfter = Number(poll.headers.get("retry-after") || 1);
      await new Promise((resolve) => setTimeout(resolve, Math.max(1000, retryAfter * 1000)));
    }
    return { ok: false, error: "Document extraction took too long. Please retry or review the fields manually." };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error && error.name === "AbortError"
        ? "Document extraction timed out. Please retry or review the fields manually."
        : "Automatic document extraction is temporarily unavailable. Please review the fields manually.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function scanCertificateWithAi(params: {
  fileBase64: string;
  fileName: string;
  timeoutMs?: number;
}): Promise<{ ok: true; extracted: ScannedCertificateFields } | { ok: false; status: number; error: string }> {
  const rawInput = (params.fileBase64 || "").trim();
  const fileName = (params.fileName || "certificate.pdf").trim().slice(0, 180);
  const timeoutMs = params.timeoutMs || 22_000;

  if (!rawInput) {
    return { ok: false, status: 400, error: "Missing certificate file payload." };
  }

  const dataUrlMatch = rawInput.match(/^data:([^;]+);base64,([\s\S]+)$/);
  const rawBase64 = (dataUrlMatch ? dataUrlMatch[2] : rawInput).replace(/\s+/g, "");
  const bytes = Buffer.from(rawBase64, "base64");
  if (bytes.length === 0 || bytes.length > 8 * 1024 * 1024) {
    return { ok: false, status: 413, error: "File must be a valid PDF or image under 8 MB." };
  }

  const isPdf = bytes.length >= 4 && bytes.subarray(0, 4).toString("ascii") === "%PDF";
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp =
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP";

  if (!isPdf && !isPng && !isJpeg && !isWebp) {
    return { ok: false, status: 415, error: "Only PDF, PNG, JPG, or WebP certificate files are supported." };
  }

  const mimeType = isPdf
    ? "application/pdf"
    : isPng
      ? "image/png"
      : isJpeg
        ? "image/jpeg"
        : "image/webp";

  const azureConfig = resolveAzureDocumentIntelligenceConfig();
  if (azureConfig.configured) {
    if ("error" in azureConfig) {
      console.warn("[ecmAiScanner] Azure Document Intelligence config invalid, falling back to Vision:", azureConfig.error);
    } else {
      const azureResult = await scanWithAzureDocumentIntelligence({
        endpoint: azureConfig.endpoint,
        key: azureConfig.key,
        modelId: azureConfig.modelId,
        rawBase64,
        bytes,
        mimeType,
        fileName,
        timeoutMs,
      });
      if (azureResult.ok) return azureResult;
      console.warn("[ecmAiScanner] Azure scan failed/timed out, falling back to Vision:", azureResult.error);
    }
  }

  const azureOpenAiCfg = resolveAzureOpenAIConfig();
  if (azureOpenAiCfg.configured) {
    try {
      let extractedText = "";
      let pageCount = 1;
      let totalFormFields: number | undefined;
      let filledFieldCount: number | undefined;
      if (isPdf) {
        const pdfParsed = await extractPdfTextWithCMap(bytes).catch(() => ({
          text: "",
          pageCount: 1,
          totalFormFields: 0,
          filledFieldCount: 0,
        }));
        extractedText = pdfParsed.text;
        pageCount = pdfParsed.pageCount;
        totalFormFields = pdfParsed.totalFormFields;
        filledFieldCount = pdfParsed.filledFieldCount;
      }
      const aoaiResult = await parseCertificateWithAzureOpenAI({
        text: extractedText || undefined,
        imageBase64: !isPdf ? rawBase64 : undefined,
        mimeType,
        fileName,
        pageCount,
        totalFormFields,
        filledFieldCount,
        timeoutMs,
      });
      if (
        aoaiResult &&
        (aoaiResult.isBlankForm ||
          aoaiResult.isInvalidW9 ||
          aoaiResult.isExemptionDocument === false ||
          aoaiResult.buyerCompanyName ||
          aoaiResult.taxId ||
          aoaiResult.formNumber)
      ) {
        return { ok: true, extracted: aoaiResult };
      }
    } catch {
      // Fall through to Gemini/OpenAI/heuristic fallback
    }
  }

  const { geminiKey, openaiKey } = resolveAiVisionKeys();
  let lastProviderError = "";

  // 1. Primary: Gemini Flash (natively reads multi-page PDFs + PNG/JPG/WebP scans)
  if (geminiKey) {
    const models = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];
    for (const model of models) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    { text: `${OCR_SYSTEM_PROMPT}\n\nFilename: ${fileName}` },
                    {
                      inline_data: {
                        mime_type: mimeType,
                        data: rawBase64,
                      },
                    },
                  ],
                },
              ],
              generationConfig: {
                temperature: 0.1,
                responseMimeType: "application/json",
              },
            }),
          }
        );
        clearTimeout(timer);
        if (res.ok) {
          const json = (await res.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
          const parsed = parseJsonSafely(text);
          if (parsed) {
            return {
              ok: true,
              extracted: normalizeExtracted(parsed, "gemini_vision"),
            };
          }
          lastProviderError = "AI returned an unreadable response — please verify fields manually.";
        } else {
          lastProviderError =
            res.status === 429
              ? "AI scanner is temporarily busy — please verify fields manually."
              : res.status === 401 || res.status === 403
                ? "AI vision service rejected credentials — please check your server configuration."
                : "AI scanner could not process this document — please verify fields manually.";
        }
      } catch {
        lastProviderError = "AI scan timed out — please verify fields manually.";
      }
    }
  }

  // 2. Secondary: OpenAI Vision (for PNG/JPG/WebP images)
  if (openaiKey && mimeType.startsWith("image/")) {
    try {
      const visionModel = (process.env.OPENAI_VISION_MODEL || "gpt-6-luna").trim();
      const isReasoningOrNextGen = /^(o[134]|gpt-[56])/i.test(visionModel);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${openaiKey}`,
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: visionModel,
          ...(isReasoningOrNextGen
            ? { max_completion_tokens: 900 }
            : { temperature: 0.1, max_tokens: 900 }),
          response_format: { type: "json_object" },
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: `${OCR_SYSTEM_PROMPT}\n\nFilename: ${fileName}` },
                {
                  type: "image_url",
                  image_url: { url: `data:${mimeType};base64,${rawBase64}` },
                },
              ],
            },
          ],
        }),
      });
      clearTimeout(timer);
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = json.choices?.[0]?.message?.content || "";
        const parsed = parseJsonSafely(text);
        if (parsed) {
          return {
            ok: true,
            extracted: normalizeExtracted(parsed, "openai_vision"),
          };
        }
      }
    } catch {
      // Fall through to graceful fallback
    }
  }

  const fallbackReason =
    !geminiKey && !openaiKey
      ? "Automatic document scanning is not active on this server yet — please verify fields manually."
      : lastProviderError ||
        "Automatic scan could not read text from this file — please verify fields manually.";

  return {
    ok: true,
    extracted: fallbackExtractFromFilename(fileName, fallbackReason),
  };
}

export const ECM_MONTHLY_AI_SCAN_LIMITS: Record<string, number> = {
  starter: 150,
  growth: 600,
  firm: 2500,
};

export function getMonthlyAiScanLimit(planTier?: string | null): number {
  const key = String(planTier || "starter").trim().toLowerCase();
  return ECM_MONTHLY_AI_SCAN_LIMITS[key] || ECM_MONTHLY_AI_SCAN_LIMITS.starter;
}

/**
 * Atomically checks the workspace's monthly AI-scan allowance and consumes one scan.
 *
 * The counter lives in the shared `branding` document, so it is updated through the
 * compare-and-swap writer: parallel scans each see the latest count (the allowance cannot be
 * exceeded by sending requests at the same time) and no other setting is overwritten.
 * `existingBranding` is accepted for backwards compatibility but intentionally not trusted,
 * because a copy read earlier in the request may already be out of date.
 */
export async function checkAndConsumeMonthlyAiScan(params: {
  supabaseUrl: string;
  serviceKey: string;
  orgId: string;
  planTier?: string | null;
  existingBranding?: Record<string, unknown> | null;
}): Promise<{ allowed: boolean; used: number; limit: number; month: string }> {
  const limit = getMonthlyAiScanLimit(params.planTier);
  const currentMonth = new Date().toISOString().slice(0, 7);

  const readUsed = (branding: Record<string, unknown> | null | undefined): number => {
    const raw =
      branding && branding._aiScanUsage && typeof branding._aiScanUsage === "object"
        ? (branding._aiScanUsage as { month?: string; count?: number })
        : {};
    const count = Number(raw.count || 0);
    return raw.month === currentMonth && Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
  };

  if (!params.supabaseUrl || !params.serviceKey || !params.orgId) {
    // No database configured (local development): evaluate against the supplied snapshot only
    const used = readUsed(params.existingBranding);
    return used >= limit
      ? { allowed: false, used, limit, month: currentMonth }
      : { allowed: true, used: used + 1, limit, month: currentMonth };
  }

  let allowed = false;
  let used = 0;
  const result = await atomicPatchOrgBranding({
    supabaseUrl: params.supabaseUrl,
    serviceKey: params.serviceKey,
    orgId: params.orgId,
    mutate: (cur) => {
      const usedNow = readUsed(cur);
      if (usedNow >= limit) {
        allowed = false;
        used = usedNow;
        return null;
      }
      allowed = true;
      used = usedNow + 1;
      cur._aiScanUsage = { month: currentMonth, count: used };
      return cur;
    },
  });

  if (!result.ok) {
    // The scan could not be counted, so it is not allowed to run: an unmetered AI call would let
    // the plan allowance (and the provider bill) be exceeded. The caller reports "limit reached".
    console.error("[ai-scan quota] Could not record usage", result.status ?? "conflict");
    return { allowed: false, used: readUsed(params.existingBranding), limit, month: currentMonth };
  }

  if (allowed) {
    const [{ invalidateOrgContextByOrgId }, { invalidateWorkspaceLoadCache }] = await Promise.all([
      import("@/lib/ecm/ecmServerOrg"),
      import("@/lib/ecm/ecmRedisCache"),
    ]);
    await invalidateOrgContextByOrgId(params.orgId).catch(() => {});
    invalidateWorkspaceLoadCache(params.orgId);
  }

  return { allowed, used, limit, month: currentMonth };
}
