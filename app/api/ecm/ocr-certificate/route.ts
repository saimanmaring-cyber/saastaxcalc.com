import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { requireUnlockedOrg, resolveRequestedOrgContext } from "@/lib/ecm/ecmServerOrg";
import {
  checkAndConsumeMonthlyAiScan,
  getMonthlyAiScanLimit,
  scanCertificateWithAi,
  type ScannedCertificateFields,
} from "@/lib/ecm/ecmAiScanner";
import {
  evaluateCertificateVerification,
  type CertificateVerificationResult,
  type ExtractedDocumentSnapshot,
} from "@/lib/ecm/ecmCertificateVerification";
import type { EcmExemptionType } from "@/lib/ecm/ecmTypes";

export type OcrExtractedCertificate = ScannedCertificateFields;

export const maxDuration = 30;
const MAX_DIRECT_FILE_BYTES = 4 * 1024 * 1024;
const MAX_DEMO_FILE_BYTES = 2 * 1024 * 1024;
const MAX_STORED_FILE_BYTES = 10 * 1024 * 1024;
const DEMO_MAX_SCANS_PER_DAY = 2;
const DEMO_WINDOW_MS = 24 * 60 * 60 * 1000;
const LEGACY_RESCAN_COOLDOWN_MS = 10 * 60 * 1000;
const ALLOWED_EXT_RE = /\.(pdf|png|jpe?g|webp)$/i;

function detectMagicMime(bytes: Buffer): string | null {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return "application/pdf";
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

export async function POST(req: Request) {
  try {
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > 6 * 1024 * 1024) {
      return NextResponse.json(
        { ok: false, error: "File exceeds the 4 MB maximum size limit." },
        { status: 413 }
      );
    }

    const session = getSessionFromRequest(req);

    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    let reqOrgId: string | undefined;
    let reqDocumentId: string | undefined;
    let reqCertificateId: string | undefined;
    let reqStoragePath: string | undefined;
    let forceRescan = false;
    let isDemoMode = false;
    let fileName = "certificate.pdf";
    let fileBytes: Buffer = Buffer.alloc(0);
    let rawInput = "";
    let shouldStoreFile = false;

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData().catch(() => null);
      if (!form) {
        return NextResponse.json({ ok: false, error: "Invalid multipart upload payload." }, { status: 400 });
      }
      const uploaded = form.get("file");
      if (!(uploaded instanceof File)) {
        return NextResponse.json({ ok: false, error: "Missing uploaded file." }, { status: 400 });
      }
      reqOrgId = typeof form.get("org_id") === "string" ? String(form.get("org_id")).trim() || undefined : undefined;
      reqDocumentId = typeof form.get("documentId") === "string" ? String(form.get("documentId")).trim() || undefined : undefined;
      const formCertId = form.get("certificateId") ?? form.get("certificate_id");
      reqCertificateId = typeof formCertId === "string" ? formCertId.trim() || undefined : undefined;
      forceRescan = String(form.get("forceRescan") || form.get("force_rescan") || "") === "true" || String(form.get("forceRescan") || "") === "1";
      isDemoMode = String(form.get("demoMode") || form.get("is_demo") || "") === "true" || String(form.get("demoMode") || "") === "1";
      shouldStoreFile = String(form.get("store_file") || "") === "1" || String(form.get("storeFile") || "") === "true";
      fileName = String(form.get("fileName") || uploaded.name || "certificate.pdf").trim();
      const arrBuf = await uploaded.arrayBuffer();
      fileBytes = Buffer.from(arrBuf);
    } else {
      const body = (await req.json().catch(() => ({}))) as {
        org_id?: string;
        documentId?: string;
        certificateId?: string;
        certificate_id?: string;
        storage_path?: string;
        storagePath?: string;
        forceRescan?: boolean;
        force_rescan?: boolean;
        demoMode?: boolean;
        is_demo?: boolean;
        fileName?: string;
        mimeType?: string;
        fileBase64?: string;
        storeFile?: boolean;
      };
      reqOrgId = body.org_id;
      reqDocumentId = body.documentId;
      reqCertificateId = body.certificateId || body.certificate_id;
      forceRescan = Boolean(body.forceRescan || body.force_rescan);
      isDemoMode = Boolean(body.demoMode || body.is_demo);
      const rawSp = String(body.storage_path || body.storagePath || "").trim();
      reqStoragePath = rawSp || undefined;
      shouldStoreFile = Boolean(body.storeFile);
      fileName = String(body.fileName || (rawSp ? rawSp.split("/").pop() : "") || "certificate.pdf").trim();
      if (!reqStoragePath) {
        rawInput = String(body.fileBase64 || "").trim();
        const base64Body = rawInput.includes(",") ? rawInput.slice(rawInput.indexOf(",") + 1) : rawInput;
        fileBytes = Buffer.from(base64Body, "base64");
      }
    }

    // Live AI certificate scanning requires an authenticated workspace session.
    // The public /try sandbox runs a 100% client-side mock drill with zero AI credits.
    if (!session?.email) {
      return NextResponse.json(
        {
          ok: false,
          code: isDemoMode ? "demo_scan_disabled" : "unauthorized",
          error: isDemoMode
            ? "Live AI scanning is disabled in the interactive sandbox. Start your 14-day free trial to scan your own certificates."
            : "Please log in to process certificates.",
        },
        { status: isDemoMode ? 403 : 401 }
      );
    }

    const memberCtx = await resolveRequestedOrgContext(session.email, reqOrgId, { sessionIat: session.iat });
    if (!memberCtx) {
      return NextResponse.json(
        { ok: false, error: "Workspace session expired or access denied. Please log in again." },
        { status: 401 }
      );
    }
    if (!memberCtx.perms.canManageCustomers && !memberCtx.perms.canReviewCerts) {
      return NextResponse.json(
        { ok: false, error: `Your role (${memberCtx.perms.label}) cannot import or scan certificates.` },
        { status: 403 }
      );
    }
    if (reqCertificateId && !memberCtx.perms.canReviewCerts) {
      return NextResponse.json(
        { ok: false, error: "Only workspace reviewers can run certificate verification on existing records." },
        { status: 403 }
      );
    }
    const lockErr = requireUnlockedOrg(memberCtx.org);
    if (lockErr) return lockErr;

    const isBulkImportScan = shouldStoreFile || (Boolean(reqDocumentId) && !reqCertificateId);
    const planTier = String(memberCtx.org.plan_tier || "starter").toLowerCase();
    if (isBulkImportScan && planTier !== "growth" && planTier !== "firm") {
      return NextResponse.json(
        {
          ok: false,
          code: "bulk_import_requires_growth",
          error: "Bulk PDF certificate import unlocks on the Growth ($79/mo) or CPA / Firm plan.",
        },
        { status: 402 }
      );
    }

    const rl = await checkRateLimitDistributed(
      `ecm_ocr:${memberCtx.memberEmail}:${getClientIp(req)}`,
      120,
      60 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many document extractions in one hour. Please try again shortly." },
        { status: 429 }
      );
    }

    const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

    if (reqStoragePath) {
      const cleanPath = reqStoragePath.replace(/^storage:/, "").trim();
      const belongsToOrg =
        cleanPath.startsWith(`org_${memberCtx.org.id}/`) ||
        cleanPath.startsWith(`${memberCtx.org.id}/`);
      if (!cleanPath || cleanPath.includes("..") || !belongsToOrg) {
        return NextResponse.json(
          { ok: false, error: "Invalid certificate storage path." },
          { status: 403 }
        );
      }
      if (!supabaseUrl || !serviceKey) {
        return NextResponse.json(
          { ok: false, error: "Storage configuration missing." },
          { status: 500 }
        );
      }
      const dlRes = await fetch(
        `${supabaseUrl}/storage/v1/object/ecm-certificates/${cleanPath}`,
        {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        }
      ).catch(() => null);
      if (!dlRes || !dlRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not load stored certificate file for verification." },
          { status: 404 }
        );
      }
      fileBytes = Buffer.from(await dlRes.arrayBuffer());
    }

    if (!ALLOWED_EXT_RE.test(fileName)) {
      return NextResponse.json(
        { ok: false, error: "Unsupported file format. Upload PDF, JPG, JPEG, PNG, or WebP files only." },
        { status: 400 }
      );
    }
    if (!fileBytes.length) {
      return NextResponse.json(
        { ok: false, error: "Uploaded file is empty or unreadable." },
        { status: 400 }
      );
    }
    const activeMaxBytes = reqStoragePath ? MAX_STORED_FILE_BYTES : MAX_DIRECT_FILE_BYTES;
    if (fileBytes.length > activeMaxBytes) {
      return NextResponse.json(
        {
          ok: false,
          error: reqStoragePath
            ? "Certificate exceeds the 10 MB maximum size limit."
            : "Direct upload exceeds the 4 MB limit. Save the certificate to storage first to verify files up to 10 MB.",
        },
        { status: 413 }
      );
    }
    const detectedMime = detectMagicMime(fileBytes);
    if (!detectedMime) {
      return NextResponse.json(
        { ok: false, error: "File contents do not match a valid PDF, JPG, PNG, or WebP document." },
        { status: 400 }
      );
    }
    if (!rawInput) {
      rawInput = `data:${detectedMime};base64,${fileBytes.toString("base64")}`;
    }
    const contentHash = createHash("sha256").update(fileBytes).digest("hex");
    const certId = String(reqCertificateId || "").trim();
    const isValidCertUuid =
      Boolean(certId) && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(certId);

    type DbCertRow = {
      id?: string;
      customer_id?: string | null;
      state_code?: string | null;
      covered_states?: string[] | null;
      exemption_type?: string | null;
      form_number?: string | null;
      buyer_legal_name?: string | null;
      tax_id?: string | null;
      signed_date?: string | null;
      expiration_date?: string | null;
      has_signature?: boolean | null;
      review_status?: string | null;
      validation_issues?: unknown;
    };
    type DbCustomerRow = {
      company_name?: string | null;
      state_code?: string | null;
      exemption_type?: string | null;
      expected_form?: string | null;
    };

    let dbCertRow: DbCertRow | null = null;
    let dbCustomerRow: DbCustomerRow | null = null;

    if (isValidCertUuid && supabaseUrl && serviceKey) {
      const certRes = await fetch(
        `${supabaseUrl}/rest/v1/ecm_certificates?id=eq.${encodeURIComponent(certId)}&org_id=eq.${encodeURIComponent(memberCtx.org.id)}&select=id,customer_id,state_code,covered_states,exemption_type,form_number,buyer_legal_name,tax_id,signed_date,expiration_date,has_signature,review_status,validation_issues&limit=1`,
        {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store",
        }
      ).catch(() => null);
      if (certRes?.ok) {
        const rows = (await certRes.json().catch(() => [])) as DbCertRow[];
        dbCertRow = rows[0] || null;
      }
      if (dbCertRow?.customer_id) {
        const custRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?id=eq.${encodeURIComponent(dbCertRow.customer_id)}&org_id=eq.${encodeURIComponent(memberCtx.org.id)}&select=company_name,state_code,exemption_type,expected_form&limit=1`,
          {
            headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
            cache: "no-store",
          }
        ).catch(() => null);
        if (custRes?.ok) {
          const cRows = (await custRes.json().catch(() => [])) as DbCustomerRow[];
          dbCustomerRow = cRows[0] || null;
        }
      }
    }

    const buildServerVerification = (
      extracted: ExtractedDocumentSnapshot,
      scannedAt?: string
    ): CertificateVerificationResult | undefined => {
      if (!dbCertRow) return undefined;
      return evaluateCertificateVerification({
        customer: {
          companyName: String(dbCustomerRow?.company_name || dbCertRow.buyer_legal_name || ""),
          stateCode: String(dbCustomerRow?.state_code || dbCertRow.state_code || "US"),
          exemptionType: (dbCustomerRow?.exemption_type || dbCertRow.exemption_type || "resale") as EcmExemptionType,
          expectedForm: dbCustomerRow?.expected_form || undefined,
        },
        cert: {
          stateCode: String(dbCertRow.state_code || dbCustomerRow?.state_code || "US"),
          coveredStates: Array.isArray(dbCertRow.covered_states) ? dbCertRow.covered_states : undefined,
          exemptionType: (dbCertRow.exemption_type || dbCustomerRow?.exemption_type || "resale") as EcmExemptionType,
          formNumber: String(dbCertRow.form_number || ""),
          buyerLegalName: dbCertRow.buyer_legal_name || undefined,
          taxId: dbCertRow.tax_id || undefined,
          signedDate: dbCertRow.signed_date || undefined,
          expirationDate: dbCertRow.expiration_date || undefined,
          hasSignature: dbCertRow.has_signature ?? undefined,
          hasUploadedFile: true,
          reviewStatus: (dbCertRow.review_status as "pending_review" | "approved" | "rejected") || "pending_review",
        },
        extracted: { ...extracted, scannedAt },
      });
    };

    // Return cached verification whenever a scan already exists:
    // - Always return cached when forceRescan is false.
    // - Even when forceRescan is true, block redundant paid re-scans of the exact same unchanged file
    //   (matched via SHA-256 content hash, or within a 10-minute cooldown for legacy records without a hash).
    if (dbCertRow) {
      const issues = Array.isArray(dbCertRow.validation_issues) ? dbCertRow.validation_issues : [];
      for (const iss of issues as Array<{ code?: string; message?: string }>) {
        if (iss?.code === "__CHECKLIST_META__" && typeof iss.message === "string") {
          try {
            const meta = JSON.parse(iss.message) as {
              aiExtracted?: ExtractedDocumentSnapshot;
              aiScannedAt?: string;
              aiContentHash?: string;
            };
            if (meta.aiExtracted && typeof meta.aiExtracted === "object") {
              const isSameFile = Boolean(meta.aiContentHash && meta.aiContentHash === contentHash);
              const scannedMs = meta.aiScannedAt ? Date.parse(meta.aiScannedAt) : NaN;
              const isWithinLegacyCooldown =
                !meta.aiContentHash &&
                Number.isFinite(scannedMs) &&
                Date.now() - scannedMs < LEGACY_RESCAN_COOLDOWN_MS;
              if (!forceRescan || isSameFile || isWithinLegacyCooldown) {
                const verification = buildServerVerification(meta.aiExtracted, meta.aiScannedAt);
                return NextResponse.json({
                  ok: true,
                  cached: true,
                  unchangedFile: Boolean(forceRescan && (isSameFile || isWithinLegacyCooldown)),
                  scannedAt: meta.aiScannedAt,
                  extracted: meta.aiExtracted,
                  ...(verification ? { verification } : {}),
                });
              }
            }
          } catch {
            // ignore malformed meta
          }
        }
      }
    }

    const scanLimit = getMonthlyAiScanLimit(memberCtx.org.plan_tier);
    const currentMonth = new Date().toISOString().slice(0, 7);
    const orgBranding =
      memberCtx.org.branding && typeof memberCtx.org.branding === "object"
        ? (memberCtx.org.branding as Record<string, unknown>)
        : {};
    const rawUsage =
      orgBranding._aiScanUsage && typeof orgBranding._aiScanUsage === "object"
        ? (orgBranding._aiScanUsage as { month?: string; count?: number })
        : {};
    const usedThisMonth = rawUsage.month === currentMonth ? Math.max(0, Number(rawUsage.count || 0)) : 0;
    if (usedThisMonth >= scanLimit) {
      return NextResponse.json(
        {
          ok: false,
          code: "monthly_ai_scan_limit",
          error: `You've reached your plan's monthly automatic verification limit (${scanLimit.toLocaleString()} documents/month). Upgrade in Settings for higher limits, or review fields manually.`,
          used: usedThisMonth,
          limit: scanLimit,
        },
        { status: 429 }
      );
    }

    const result = await scanCertificateWithAi({
      fileBase64: rawInput,
      fileName,
      timeoutMs: 22_000,
    });

    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }

    const quota = await checkAndConsumeMonthlyAiScan({
      supabaseUrl,
      serviceKey,
      orgId: memberCtx.org.id,
      planTier: memberCtx.org.plan_tier,
      existingBranding: memberCtx.org.branding,
    });

    const scannedAt = new Date().toISOString();
    const serverVerification = buildServerVerification(result.extracted, scannedAt);

    // Persist document verification metadata into ecm_certificates.validation_issues so reloads never re-scan
    if (isValidCertUuid && supabaseUrl && serviceKey) {
      try {
        const rawIssues = Array.isArray(dbCertRow?.validation_issues)
          ? (dbCertRow.validation_issues as Array<{ code?: string; message?: string }>)
          : [];
        let preservedMeta: Record<string, unknown> = {};
        for (const iss of rawIssues) {
          if (iss?.code === "__CHECKLIST_META__" && typeof iss.message === "string") {
            try {
              const parsed = JSON.parse(iss.message);
              if (parsed && typeof parsed === "object") preservedMeta = parsed as Record<string, unknown>;
            } catch {
              // Ignore malformed existing metadata
            }
          }
        }
        const existingIssues = rawIssues.filter(
          (i) =>
            i?.code !== "__CHECKLIST_META__" &&
            i?.code !== "BLANK_FORM_UPLOADED" &&
            i?.code !== "AI_VERIFICATION_BLOCKER"
        );
        const scanFlagIssues: Array<{ code: string; severity: string; message: string }> = [];
        if (serverVerification?.isBlankForm) {
          scanFlagIssues.push({
            code: "BLANK_FORM_UPLOADED",
            severity: "error",
            message:
              serverVerification.suggestedCorrectionReason ||
              "Uploaded certificate appears to be a blank or unfilled form template.",
          });
        } else if (serverVerification && serverVerification.blockerCount > 0) {
          scanFlagIssues.push({
            code: "AI_VERIFICATION_BLOCKER",
            severity: "error",
            message:
              serverVerification.suggestedCorrectionReason ||
              serverVerification.readinessSummary,
          });
        }
        const computedValidationScore = serverVerification?.isBlankForm
          ? 10
          : serverVerification && serverVerification.blockerCount > 0
            ? Math.min(35, result.extracted.confidence || 35)
            : serverVerification && serverVerification.warningCount > 0
              ? Math.min(79, result.extracted.confidence || 75)
              : Math.max(85, result.extracted.confidence || 85);
        const nextIssues = [
          ...existingIssues,
          ...scanFlagIssues,
          {
            code: "__CHECKLIST_META__",
            severity: "info",
            message: JSON.stringify({
              ...preservedMeta,
              aiExtracted: result.extracted,
              aiScannedAt: scannedAt,
              aiContentHash: contentHash,
              ...(serverVerification
                ? {
                    verificationSummary: {
                      readiness: serverVerification.readiness,
                      passedCount: serverVerification.passedCount,
                      warningCount: serverVerification.warningCount,
                      blockerCount: serverVerification.blockerCount,
                      totalCount: serverVerification.totalCount,
                    },
                  }
                : {}),
            }),
          },
        ];
        await fetch(
          `${supabaseUrl}/rest/v1/ecm_certificates?id=eq.${encodeURIComponent(certId)}&org_id=eq.${encodeURIComponent(memberCtx.org.id)}`,
          {
            method: "PATCH",
            headers: {
              apikey: serviceKey,
              Authorization: `Bearer ${serviceKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              validation_issues: nextIssues,
              validation_score: computedValidationScore,
            }),
          }
        );
      } catch {
        // Non-fatal persistence fallback
      }
    }

    // Optionally store the raw file in Supabase Storage right away so bulk commits stay tiny (<20 KB JSON)
    let storedFilePath: string | undefined;
    if (shouldStoreFile && supabaseUrl && serviceKey) {
      const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 90) || "certificate.pdf";
      const storagePath = `${memberCtx.org.id}/bulk-ocr/${Date.now()}_${contentHash.slice(0, 10)}_${safeName}`;
      try {
        const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/ecm-certificates/${storagePath}`, {
          method: "POST",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
            "Content-Type": detectedMime,
            "x-upsert": "true",
          },
          body: new Uint8Array(fileBytes),
        });
        if (uploadRes.ok) {
          storedFilePath = `storage:${storagePath}`;
        }
      } catch {
        // Non-fatal: caller will fall back to inline data URL if storage upload fails
      }
    }

    return NextResponse.json({
      ok: true,
      cached: false,
      scannedAt,
      documentId: reqDocumentId || `doc_${contentHash.slice(0, 12)}`,
      contentHash,
      detectedMime,
      fileSizeBytes: fileBytes.length,
      ...(storedFilePath ? { storedFilePath } : {}),
      extracted: result.extracted,
      ...(serverVerification ? { verification: serverVerification } : {}),
      quota: { used: quota.used, limit: quota.limit, month: quota.month },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message || "Unexpected document processing error." },
      { status: 500 }
    );
  }
}
