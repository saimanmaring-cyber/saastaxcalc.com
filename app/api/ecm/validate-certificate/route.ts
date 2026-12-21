import { NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import {
  invalidateWorkspaceLoadCacheNow,
  redisGetJson,
  scheduleRedisSetJson,
} from "@/lib/ecm/ecmRedisCache";
import { cancelScheduledRemindersForCustomer } from "@/lib/ecm/ecmServerReminders";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { writeAuditEvent, writeAuditEvents, type AuditEventInput } from "@/lib/ecm/ecmAuditLog";
import {
  fetchOrgTeamMembers,
  getOrgComplianceReplyTo,
  getOrgOwnerEmail,
  invalidateOrgContextCache,
  invalidateOrgContextByOrgId,
  listChildEntitiesForOwner,
  requireUnlockedOrg,
  resolveRequestedOrgContext,
  ServerOrgRow,
} from "@/lib/ecm/ecmServerOrg";
import { readOrgBillingState } from "@/lib/ecm/ecmBillingState";
import { getDefaultTrialEndIso } from "@/lib/ecm/ecmTrial";
import {
  ALL_US_STATES_51,
  deriveReminderCcEmails,
  ECM_PLAN_LIMITS,
  ECM_ROLE_META,
  EcmCustomerContact,
  EcmExemptionType,
  EcmTeamRole,
  getEffectivePlanLimits,
  MAX_ASSOCIATED_USERS_PER_CUSTOMER,
  readCustomLimitsFromBranding,
} from "@/lib/ecm/ecmTypes";
import {
  ALLOWED_UPLOAD_MIME_TYPES,
  CERTIFICATE_MAX_BYTES,
  isPortalTokenExpired,
  PDF_IMPORT_MAX_BYTES,
  STATE_PROOF_MAX_BYTES,
  sniffUploadMime,
} from "@/lib/ecm/ecmUploadLimits";
import {
  checkAndConsumeMonthlyAiScan,
  extractTextWithAzureDocumentIntelligence,
  getMonthlyAiScanLimit,
  resolveAiVisionKeys,
  scanCertificateWithAi,
} from "@/lib/ecm/ecmAiScanner";
import { evaluateCertificateVerification } from "@/lib/ecm/ecmCertificateVerification";

interface ValidateRequest {
  action?:
    | "sync_workspace_save"
    | "save_settings"
    | "save_saved_reports"
    | "save_digest_settings"
    | "fast_delete_customers"
    | "sync_workspace_load"
    | "list_user_workspaces"
    | "load_email_logs"
    | "load_audit_events"
    | "create_storage_upload_url"
    | "extract_pdf_customers"
    | "create_portal_upload_url"
    | "lookup_portal_token"
    | "submit_portal_certificate"
    | "check_portal_token"
    | "get_certificate_file_url"
    | "log_audit_export"
    | "create_child_entity"
    | "delete_child_entity"
    | "validate_ocr";
  org_email?: string;
  settings_section?: "profile" | "branding";
  org_id?: string;
  target_org_id?: string;
  company_name?: string;
  entity_code?: string;
  reply_to_email?: string;
  workspace_json?: Record<string, unknown>;
  deleted_customer_ids?: string[];
  deleted_upload_tokens?: string[];
  customer_ids?: string[];
  upload_tokens?: string[];
  upload_token?: string;
  include_logs?: boolean;
  buyer_email?: string;
  buyer_name?: string;
  file_name?: string;
  mime_type?: string;
  file_size_bytes?: number;
  file_data_url?: string;
  storage_path?: string;
  upload_purpose?: "state_proof" | "pdf_import" | "org_logo";
  certificate_json?: Record<string, unknown>;
  file_base64?: string;
  expected_state?: string;
  expected_form?: string;
  saved_reports?: unknown;
  digest_cadence?: unknown;
  digest_recipient_email?: unknown;
  export_scope?: string;
  cert_count?: number;
  file_count?: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Every underscore-prefixed branding key is server-owned (auth, billing, trial,
// cancellation, custom domain DNS, founder notes, and entity hierarchy) and must
// never be exposed to clients or writable via client workspace payloads.
const EXPLICIT_SERVER_ONLY_BRANDING_KEYS = new Set<string>([
  "_authHash",
  "_resetCodeHash",
  "_resetExpiresAt",
  "_resetAttempts",
  "_aiScanUsage",
  "_customDomain",
  "_resendDomainId",
  "_customDomainRecords",
  "_customDomainStatus",
  "_customDomainName",
  "_customDomainDns",
  "_customFromEmail",
  "_teamInvites",
  "_trialStartedAt",
  "_trialEndsAt",
  "_trialUsed",
  "_onHoldSince",
  "_cancelAtPeriodEnd",
  "_cancelledAt",
  "_cancelReason",
  "_requiresCardSetup",
  "_founderComp",
  "_founderNote",
  "_passwordChangedAt",
  "_memberPasswordChangedAt",
  "_passwordResets",
  "_isChildEntity",
  "_parentOrgId",
  "_ownerEmail",
  "_replyToEmail",
]);

function isServerOnlyBrandingKey(key: string): boolean {
  return key.startsWith("_") || EXPLICIT_SERVER_ONLY_BRANDING_KEYS.has(key);
}

function resolveOwnerEmail(
  org: Pick<ServerOrgRow, "reply_to_email" | "branding"> | null | undefined,
  fallback = ""
): string {
  if (typeof getOrgOwnerEmail === "function") {
    return getOrgOwnerEmail(org, fallback);
  }
  const branding =
    org?.branding && typeof org.branding === "object"
      ? (org.branding as Record<string, unknown>)
      : null;
  const stamped =
    typeof branding?._ownerEmail === "string"
      ? branding._ownerEmail.trim().toLowerCase()
      : "";
  if (stamped && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(stamped)) {
    return stamped;
  }
  const col =
    typeof org?.reply_to_email === "string"
      ? org.reply_to_email.trim().toLowerCase()
      : "";
  return col || fallback.trim().toLowerCase();
}

function getSupabaseConfig() {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "")
    .trim()
    .replace(/\/$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();

  return { supabaseUrl, serviceKey };
}

function sanitizeFilename(raw: string, fallback = "document.pdf"): string {
  const base = (raw || fallback).split(/[\\/]/).pop() || fallback;
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
  return cleaned || fallback;
}

const CONTACT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function sanitizeAssociatedUsersList(
  raw: unknown,
  primaryEmail?: string
): EcmCustomerContact[] {
  if (!Array.isArray(raw)) return [];
  const primaryLower = (primaryEmail || "").trim().toLowerCase();
  const seen = new Set<string>();
  const out: EcmCustomerContact[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const u = item as Record<string, unknown>;
    const email = typeof u.email === "string" ? u.email.trim().toLowerCase() : "";
    if (!email || !CONTACT_EMAIL_RE.test(email) || email === primaryLower || seen.has(email)) {
      continue;
    }
    seen.add(email);
    const name =
      (typeof u.name === "string" && u.name.trim().slice(0, 120)) ||
      email.split("@")[0];
    const role =
      (typeof u.role === "string" && u.role.trim().slice(0, 60)) || "Finance";
    const assignedStates = Array.isArray(u.assignedStates)
      ? Array.from(
          new Set(
            u.assignedStates
              .map((s) => String(s || "").trim().toUpperCase())
              .filter((s) => /^[A-Z]{2}$/.test(s))
          )
        ).slice(0, 51)
      : undefined;
    const source =
      u.source === "portal_upload" || u.source === "csv" || u.source === "manual"
        ? u.source
        : undefined;
    out.push({
      id:
        typeof u.id === "string" && u.id.trim()
          ? u.id.trim().slice(0, 80)
          : `usr_${out.length}_${email.slice(0, 20)}`,
      name,
      email,
      role,
      receivesReminders: u.receivesReminders !== false,
      ...(assignedStates && assignedStates.length > 0 ? { assignedStates } : {}),
      ...(source ? { source } : {}),
      ...(typeof u.addedAt === "string" && u.addedAt ? { addedAt: u.addedAt.slice(0, 40) } : {}),
    });
    if (out.length >= MAX_ASSOCIATED_USERS_PER_CUSTOMER) break;
  }
  return out;
}

async function signCertificateStoragePath(
  supabaseUrl: string,
  headers: Record<string, string>,
  rawPath: string
): Promise<string | null> {
  const objectPath = rawPath.replace(/^storage:/, "").trim();
  if (
    !objectPath ||
    objectPath.includes("..") ||
    /[\\%?#]/.test(objectPath) ||
    objectPath === "portal_upload" ||
    objectPath === "data_url" ||
    objectPath === "dashboard_entry"
  ) {
    return null;
  }
  const encodedPath = objectPath
    .split("/")
    .filter((seg) => seg.length > 0 && seg !== "." && seg !== "..")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  if (!encodedPath) return null;
  try {
    const res = await fetch(
      `${supabaseUrl}/storage/v1/object/sign/ecm-certificates/${encodedPath}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ expiresIn: 300 }),
        cache: "no-store",
        signal: AbortSignal.timeout(4500),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { signedURL?: string; signedUrl?: string };
    const signed = data.signedURL || data.signedUrl || "";
    if (!signed) return null;
    return signed.startsWith("http")
      ? signed
      : `${supabaseUrl}/storage/v1${signed.startsWith("/") ? "" : "/"}${signed}`;
  } catch {
    return null;
  }
}

function sanitizeReviewerNotes(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("{") &&
    (trimmed.includes('"goodFaithChecks"') || trimmed.includes('"aiExtracted"'))
  ) {
    try {
      const parsed = JSON.parse(trimmed);
      if (
        parsed &&
        typeof parsed === "object" &&
        ("goodFaithChecks" in parsed || "aiExtracted" in parsed)
      ) {
        return null;
      }
    } catch {
      // Keep normal user text that happens to start with '{'
    }
  }
  return trimmed.slice(0, 2000);
}

function mapCertificateRow(certRow: Record<string, unknown>, customerId: string, fallbackCompany: string, fallbackState: string) {
  const rawPath = certRow.file_path ? String(certRow.file_path) : "";
  const storagePath =
    rawPath && rawPath !== "portal_upload" && rawPath !== "data_url" && rawPath !== "dashboard_entry"
      ? rawPath
      : undefined;
  const cleanReviewerNotes = sanitizeReviewerNotes(certRow.reviewer_notes);
  return {
    id: String(certRow.id),
    customerId,
    fileName: String(certRow.file_name || "certificate.pdf"),
    mimeType: String(certRow.mime_type || "application/pdf"),
    fileSizeBytes: Number(certRow.file_size_bytes || 0),
    storagePath,
    formNumber: String(certRow.form_number || ""),
    buyerLegalName: String(certRow.buyer_legal_name || fallbackCompany),
    stateCode: String(certRow.state_code || fallbackState),
    taxId: String(certRow.tax_id || ""),
    hasSignature: Boolean(certRow.has_signature),
    signedDate: String(certRow.signed_date || ""),
    expirationDate: certRow.expiration_date ? String(certRow.expiration_date) : undefined,
    validationScore: Number(certRow.validation_score || 85),
    validationIssues: Array.isArray(certRow.validation_issues) ? certRow.validation_issues : [],
    reviewStatus: String(certRow.review_status || "pending_review"),
    reviewerNotes: cleanReviewerNotes ?? undefined,
    reviewedAt: certRow.reviewed_at ? String(certRow.reviewed_at) : undefined,
    uploadedAt: String(certRow.uploaded_at || new Date().toISOString()),
  };
}

function mapEmailLogRow(r: Record<string, unknown>) {
  return {
    id: String(r.id),
    customerId: r.customer_id ? String(r.customer_id) : undefined,
    recipientEmail: String(r.recipient_email || ""),
    ccEmails: Array.isArray(r.cc_emails) ? r.cc_emails.map(String) : undefined,
    recipientCompany: String(r.recipient_company || ""),
    emailType: String(r.email_type || "initial_request"),
    subject: String(r.subject || ""),
    bodyText: String(r.body_preview || ""),
    providerMessageId: r.provider_message_id ? String(r.provider_message_id) : undefined,
    deliveryStatus: String(r.delivery_status || "sent"),
    sentAt: String(r.sent_at || new Date().toISOString()),
  };
}

function mapAuditEventRow(r: Record<string, unknown>) {
  const rawOutcome = r.outcome ? String(r.outcome).toLowerCase() : undefined;
  const outcome =
    rawOutcome === "success" || rawOutcome === "warning" || rawOutcome === "failed"
      ? rawOutcome
      : undefined;
  return {
    id: String(r.id),
    customerId: r.customer_id ? String(r.customer_id) : undefined,
    actor: String(r.actor || "System"),
    action: String(r.action || "WORKSPACE_EVENT"),
    details: String(r.details || ""),
    ...(outcome ? { outcome } : {}),
    ...(r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata)
      ? { metadata: r.metadata as Record<string, unknown> }
      : {}),
    ...(r.ip_address ? { ipAddress: String(r.ip_address) } : {}),
    ...(r.user_agent ? { userAgent: String(r.user_agent) } : {}),
    ...(r.event_hash ? { eventHash: String(r.event_hash) } : {}),
    source: "server" as const,
    createdAt: String(r.created_at || new Date().toISOString()),
  };
}

async function fetchAllRestRows(
  baseUrl: string,
  headers: Record<string, string>,
  options?: { pageSize?: number; maxRows?: number; timeoutMs?: number }
): Promise<{ ok: boolean; rows: Array<Record<string, unknown>> }> {
  const pageSize = options?.pageSize ?? 1000;
  const maxRows = options?.maxRows ?? 10000;
  const timeoutMs = options?.timeoutMs ?? 8000;
  const all: Array<Record<string, unknown>> = [];
  let offset = 0;
  while (all.length < maxRows) {
    const sep = baseUrl.includes("?") ? "&" : "?";
    const res = await fetch(`${baseUrl}${sep}limit=${pageSize}&offset=${offset}`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    if (!res || !res.ok) {
      return { ok: all.length > 0, rows: all };
    }
    const page = await res.json().catch(() => null);
    if (!Array.isArray(page)) {
      return { ok: all.length > 0, rows: all };
    }
    all.push(...(page as Array<Record<string, unknown>>));
    if (page.length < pageSize) break;
    offset += pageSize;
  }
  return { ok: true, rows: all.slice(0, maxRows) };
}

async function hydrateOrgWorkspace(params: {
  supabaseUrl: string;
  headers: Record<string, string>;
  orgRow: ServerOrgRow;
  role: string;
  memberEmail: string;
  memberName: string;
  includeLogs: boolean;
}): Promise<{ workspace: Record<string, unknown>; portalSubmissions: Array<Record<string, unknown>> }> {
  const { supabaseUrl, headers, orgRow, role, memberEmail, memberName, includeLogs } = params;
  const orgId = String(orgRow.id);

  const [custRes, teamMembers, snapshotRes, emailResult, auditResult] = await Promise.all([
    fetch(
      `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&select=*,ecm_certificates(*)&order=created_at.desc`,
      { headers, cache: "no-store" }
    ),
    fetchOrgTeamMembers(orgRow),
    fetch(
      `${supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_id=eq.${encodeURIComponent(orgId)}&select=workspace_json&order=updated_at.desc&limit=1`,
      { headers, cache: "no-store" }
    ),
    includeLogs
      ? fetchAllRestRows(
          `${supabaseUrl}/rest/v1/ecm_email_logs?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=sent_at.desc,id.desc`,
          headers
        )
      : Promise.resolve(null),
    includeLogs && Boolean(ECM_ROLE_META[role as EcmTeamRole]?.canExportAudit)
      ? fetchAllRestRows(
          `${supabaseUrl}/rest/v1/ecm_audit_events?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=created_at.desc,id.desc`,
          headers
        )
      : Promise.resolve(null),
  ]);



  const snapRows = snapshotRes.ok ? await snapshotRes.json().catch(() => []) : [];
  const snapJson =
    Array.isArray(snapRows) && snapRows[0]?.workspace_json && typeof snapRows[0].workspace_json === "object"
      ? (snapRows[0].workspace_json as Record<string, unknown>)
      : null;

  const contactsByToken =
    snapJson?.customerContactsByToken && typeof snapJson.customerContactsByToken === "object"
      ? (snapJson.customerContactsByToken as Record<string, unknown>)
      : {};
  const submittersByKey =
    snapJson?.certificateSubmittersByKey && typeof snapJson.certificateSubmittersByKey === "object"
      ? (snapJson.certificateSubmittersByKey as Record<string, { name?: string; email?: string }>)
      : {};

  const custRows = custRes.ok ? await custRes.json().catch(() => []) : [];
  const customersList = (Array.isArray(custRows) ? custRows : []).map((r: Record<string, unknown>) => {
    const uploadToken = String(r.upload_token || "");
    const primaryEmail = String(r.contact_email || "");
    const certList = Array.isArray(r.ecm_certificates)
      ? (r.ecm_certificates as Array<Record<string, unknown>>).sort(
          (a, b) =>
            Date.parse(String(b.uploaded_at || 0)) - Date.parse(String(a.uploaded_at || 0))
        )
      : [];
    const mappedCerts = certList.map((cr) => {
      const mapped = mapCertificateRow(
        cr,
        String(r.id),
        String(r.company_name || ""),
        String(r.state_code || "CA")
      );
      const subMeta =
        submittersByKey[mapped.id] ||
        submittersByKey[`${uploadToken}::${mapped.fileName}::${mapped.stateCode.toUpperCase()}`];
      return {
        ...mapped,
        ...(subMeta?.name ? { submittedByName: String(subMeta.name) } : {}),
        ...(subMeta?.email ? { submittedByEmail: String(subMeta.email) } : {}),
      };
    });
    const associatedUsers = sanitizeAssociatedUsersList(
      contactsByToken[uploadToken],
      primaryEmail
    );

    return {
      id: String(r.id),
      customerCode: r.customer_code ? String(r.customer_code) : undefined,
      companyName: String(r.company_name || ""),
      contactName: String(r.contact_name || ""),
      contactEmail: primaryEmail,
      ccEmails: Array.isArray(r.cc_emails) ? r.cc_emails : undefined,
      ...(associatedUsers.length > 0 ? { associatedUsers } : {}),
      stateCode: String(r.state_code || "CA"),
      additionalStates: Array.isArray(r.additional_states) ? r.additional_states : undefined,
      exemptionType: String(r.exemption_type || "resale"),
      expectedForm: String(r.expected_form || "State Exemption Certificate"),
      labels: Array.isArray(r.labels) ? r.labels : undefined,
      internalNotes: r.internal_notes ? String(r.internal_notes) : undefined,
      uploadToken,
      status: String(r.status || "missing"),
      lastRemindedAt: r.last_reminded_at ? String(r.last_reminded_at) : undefined,
      createdAt: String(r.created_at || new Date().toISOString()),
      updatedAt: String(r.updated_at || new Date().toISOString()),
      certificate: mappedCerts[0] || undefined,
      certificates: mappedCerts.length > 0 ? mappedCerts : undefined,
    };
  });

  // Hydrate Supabase Storage certificate paths with short-lived signed URLs so PDFs are immediately visible
  const pathsToSign = new Set<string>();
  for (const cust of customersList) {
    for (const cert of cust.certificates || []) {
      if (cert.storagePath) pathsToSign.add(cert.storagePath);
    }
  }
  if (pathsToSign.size > 0) {
    const signedMap = new Map<string, string>();
    const pathList = Array.from(pathsToSign);
    for (let i = 0; i < pathList.length; i += 25) {
      const batch = pathList.slice(i, i + 25);
      await Promise.all(
        batch.map(async (sp) => {
          const signedUrl = await signCertificateStoragePath(supabaseUrl, headers, sp);
          if (signedUrl) signedMap.set(sp, signedUrl);
        })
      );
    }
    for (const cust of customersList) {
      if (cust.certificates) {
        cust.certificates = cust.certificates.map((cert) =>
          cert.storagePath && signedMap.has(cert.storagePath)
            ? { ...cert, fileDataUrl: signedMap.get(cert.storagePath)! }
            : cert
        );
        cust.certificate = cust.certificates[0] || undefined;
      }
    }
  }

  const allTokens = Array.from(
    new Set(customersList.map((c) => c.uploadToken).filter(Boolean))
  );

  let portalSubmissions: Array<Record<string, unknown>> = [];
  if (allTokens.length > 0) {
    const tokenBatches: string[][] = [];
    for (let i = 0; i < allTokens.length; i += 100) {
      tokenBatches.push(allTokens.slice(i, i + 100));
    }
    const subResults = await Promise.all(
      tokenBatches.map(async (batch) => {
        const tokenIn = batch.map((t) => `"${t.replace(/"/g, "")}"`).join(",");
        const subRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_portal_submissions?upload_token=in.(${encodeURIComponent(tokenIn)})&select=upload_token,buyer_email,submitted_at,certificate_json,storage_path,file_name,mime_type,file_size_bytes`,
          { headers, cache: "no-store" }
        ).catch(() => null);
        if (!subRes || !subRes.ok) return [];
        const rows = await subRes.json().catch(() => []);
        return Array.isArray(rows) ? rows : [];
      })
    );
    portalSubmissions = subResults.flat().map((sr: Record<string, unknown>) => ({
      upload_token: String(sr.upload_token || ""),
      buyer_email: String(sr.buyer_email || ""),
      submitted_at: String(sr.submitted_at || new Date().toISOString()),
      certificate:
        sr.certificate_json && typeof sr.certificate_json === "object"
          ? {
              ...(sr.certificate_json as Record<string, unknown>),
              ...(sr.storage_path ? { storagePath: String(sr.storage_path) } : {}),
            }
          : null,
    }));
  }



  const emailRows = emailResult && emailResult.ok ? emailResult.rows : [];
  const auditRows = auditResult && auditResult.ok ? auditResult.rows : [];

  const rawBranding =
    orgRow.branding && typeof orgRow.branding === "object"
      ? (orgRow.branding as Record<string, unknown>)
      : {};
  const cleanBranding: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawBranding)) {
    if (!isServerOnlyBrandingKey(k)) cleanBranding[k] = v;
  }
  if (
    typeof cleanBranding.logoStoragePath === "string" &&
    cleanBranding.logoStoragePath.startsWith(`org_${orgId}/`) &&
    !cleanBranding.logoStoragePath.includes("..")
  ) {
    const signedLogo = await signCertificateStoragePath(supabaseUrl, headers, cleanBranding.logoStoragePath);
    if (signedLogo) cleanBranding.logoUrl = signedLogo;
  }

  const nexusStates = Array.isArray(rawBranding._nexusStates)
    ? rawBranding._nexusStates.map(String)
    : Array.isArray(snapJson?.nexusStates)
      ? (snapJson.nexusStates as unknown[]).map(String)
      : undefined;

  const campaigns = Array.isArray(snapJson?.campaigns) ? snapJson.campaigns : undefined;

  const billing = readOrgBillingState(orgRow);
  const trialEndsAt =
    billing.trialEndsAt ||
    getDefaultTrialEndIso(orgRow.created_at ? String(orgRow.created_at) : undefined);

  const orgWithExtras = orgRow as ServerOrgRow & { reminder_days?: unknown };
  const reminderDays = Array.isArray(orgWithExtras.reminder_days)
    ? orgWithExtras.reminder_days.map(Number).filter(Number.isFinite)
    : Array.isArray(snapJson?.reminderDays)
      ? (snapJson.reminderDays as unknown[]).map(Number).filter(Number.isFinite)
      : [60, 30, 7];

  const ownerLoginEmail = resolveOwnerEmail(orgRow, memberEmail);
  const hydratedWorkspace: Record<string, unknown> = {
    org: {
      id: orgId,
      email: ownerLoginEmail,
      parentEmail: ownerLoginEmail,
      isPrimaryEntity: rawBranding._isChildEntity !== true,
      fullName:
        (typeof rawBranding._ownerFullName === "string" && rawBranding._ownerFullName) ||
        String(orgRow.company_name || memberEmail.split("@")[0]),
      companyName: String(orgRow.company_name || "My Company"),
      replyToEmail: getOrgComplianceReplyTo(orgRow, memberEmail),
      planTier: billing.planTier,
      ...readCustomLimitsFromBranding(rawBranding),
      subscriptionStatus: orgRow.subscription_status
        ? billing.subscriptionStatus
        : billing.requiresCardSetup
          ? "pending_payment"
          : "trialing",
      billingInterval: billing.billingInterval,
      trialStartedAt: billing.trialStartedAt,
      trialEndsAt,
      trialUsed: billing.trialUsed,
      currentPeriodEnd: billing.currentPeriodEnd || trialEndsAt,
      dodoCustomerId: billing.dodoCustomerId,
      dodoSubscriptionId: billing.dodoSubscriptionId,
      onHoldSince: billing.onHoldSince,
      cancelAtPeriodEnd: billing.cancelAtPeriodEnd,
      cancelledAt: billing.cancelledAt,
      cancelReason: billing.cancelReason,
      requiresCardSetup: billing.requiresCardSetup,
      paymentMethodSummary: billing.paymentMethodSummary,
      createdAt: String(orgRow.created_at || new Date().toISOString()),
      memberRole: role,
      memberEmail,
      memberName,
      authMode: "supabase",
    },
    customers: customersList,
    emailLogs: Array.isArray(emailRows) ? emailRows.map(mapEmailLogRow) : [],
    auditEvents: Array.isArray(auditRows) ? auditRows.map(mapAuditEventRow) : [],
    reminderDays,
    ...(nexusStates ? { nexusStates } : {}),
    ...(campaigns ? { campaigns } : {}),
    branding: cleanBranding,
    teamMembers,
  };

  return { workspace: hydratedWorkspace, portalSubmissions };
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }
  try {
    const body: ValidateRequest = await req.json();
    const { supabaseUrl, serviceKey } = getSupabaseConfig();

    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { ok: false, error: "Database configuration missing." },
        { status: 500 }
      );
    }

    const headers = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    };

    const action = body.action;
    const clientIp = getClientIp(req);
    const userAgent = (req.headers.get("user-agent") || "").slice(0, 300) || undefined;
    const isPortalAction =
      action === "check_portal_token" ||
      action === "lookup_portal_token" ||
      action === "create_portal_upload_url" ||
      action === "submit_portal_certificate" ||
      action === "validate_ocr";
    const rateLimit = await checkRateLimitDistributed(
      isPortalAction ? `ecm_validate_portal:${clientIp}` : `ecm_validate_ws:${clientIp}`,
      isPortalAction ? 60 : 120,
      60_000
    );
    if (!rateLimit.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many requests. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    // =========================================================================
    // PUBLIC BUYER-PORTAL ACTIONS (TOKEN-SCOPED, NO SESSION REQUIRED)
    // =========================================================================

    if (action === "check_portal_token") {
      const token = body.upload_token?.trim();
      if (!token) return NextResponse.json({ ok: true, used: false });

      const [subRes, custRes] = await Promise.all([
        fetch(
          `${supabaseUrl}/rest/v1/ecm_portal_submissions?upload_token=eq.${encodeURIComponent(token)}&select=submitted_at&limit=1`,
          { headers, cache: "no-store" }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?upload_token=eq.${encodeURIComponent(token)}&select=status,updated_at&limit=1`,
          { headers, cache: "no-store" }
        ),
      ]);

      if (subRes.ok) {
        const subRows = await subRes.json().catch(() => []);
        if (Array.isArray(subRows) && subRows.length > 0) {
          return NextResponse.json({
            ok: true,
            used: true,
            submitted_at: subRows[0]?.submitted_at || null,
          });
        }
      }

      if (custRes.ok) {
        const rows = await custRes.json().catch(() => []);
        if (Array.isArray(rows) && rows.length > 0) {
          const st = rows[0]?.status;
          const isUsed = st === "pending_review" || st === "valid";
          return NextResponse.json({
            ok: true,
            used: isUsed,
            submitted_at: isUsed ? rows[0]?.updated_at : null,
          });
        }
      }

      return NextResponse.json({ ok: true, used: false });
    }

    if (action === "lookup_portal_token") {
      const token = body.upload_token?.trim();
      if (!token) {
        return NextResponse.json({ ok: false, error: "Missing upload token." }, { status: 400 });
      }
      const custRes = await fetch(
        `${supabaseUrl}/rest/v1/ecm_customers?upload_token=eq.${encodeURIComponent(token)}&select=id,org_id,company_name,contact_name,contact_email,cc_emails,state_code,additional_states,exemption_type,expected_form,status,created_at,updated_at&limit=1`,
        { headers, cache: "no-store" }
      );
      if (!custRes.ok) {
        return NextResponse.json({ ok: false, error: "Portal lookup failed." }, { status: 500 });
      }
      const rows = await custRes.json().catch(() => []);
      if (!Array.isArray(rows) || rows.length === 0) {
        return NextResponse.json({ ok: false, error: "Upload link not found." }, { status: 404 });
      }
      const customer = rows[0] as Record<string, unknown>;
      if (isPortalTokenExpired(customer)) {
        return NextResponse.json(
          { ok: false, expired: true, error: "This upload link has expired. Please request a fresh link from your vendor." },
          { status: 410 }
        );
      }
      const [orgRes, subRes] = await Promise.all([
        fetch(
          `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(String(customer.org_id))}&select=id,company_name,reply_to_email,branding&limit=1`,
          { headers, cache: "no-store" }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/ecm_portal_submissions?upload_token=eq.${encodeURIComponent(token)}&select=submitted_at&limit=1`,
          { headers, cache: "no-store" }
        ),
      ]);
      const orgRows = orgRes.ok ? await orgRes.json().catch(() => []) : [];
      const subRows = subRes.ok ? await subRes.json().catch(() => []) : [];
      const org = Array.isArray(orgRows) && orgRows[0] ? (orgRows[0] as Record<string, unknown>) : null;
      const rawBranding =
        org?.branding && typeof org.branding === "object" ? (org.branding as Record<string, unknown>) : {};
      if (rawBranding.portalEnabled === false) {
        return NextResponse.json(
          { ok: false, portal_disabled: true, error: "This customer upload portal is currently disabled by the vendor." },
          { status: 403 }
        );
      }
      const cleanBranding: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rawBranding)) {
        if (!isServerOnlyBrandingKey(k)) cleanBranding[k] = v;
      }
      if (
        typeof cleanBranding.logoStoragePath === "string" &&
        cleanBranding.logoStoragePath.startsWith(`org_${String(customer.org_id)}/`) &&
        !cleanBranding.logoStoragePath.includes("..")
      ) {
        const signedLogo = await signCertificateStoragePath(supabaseUrl, headers, cleanBranding.logoStoragePath);
        if (signedLogo) cleanBranding.logoUrl = signedLogo;
      }
      const alreadyUsed =
        (Array.isArray(subRows) && subRows.length > 0) ||
        customer.status === "pending_review" ||
        customer.status === "valid";

      return NextResponse.json({
        ok: true,
        already_used: alreadyUsed,
        customer: {
          id: String(customer.id),
          companyName: String(customer.company_name || ""),
          contactName: String(customer.contact_name || ""),
          contactEmail: String(customer.contact_email || ""),
          ccEmails: Array.isArray(customer.cc_emails) ? customer.cc_emails : [],
          stateCode: String(customer.state_code || "CA"),
          additionalStates: Array.isArray(customer.additional_states) ? customer.additional_states : [],
          exemptionType: String(customer.exemption_type || "resale"),
          expectedForm: String(customer.expected_form || "State Exemption Certificate"),
          status: String(customer.status || "missing"),
        },
        org: org
          ? {
              companyName: String(org.company_name || "Vendor"),
              replyToEmail: getOrgComplianceReplyTo(org as unknown as ServerOrgRow, ""),
              branding: cleanBranding,
            }
          : null,
      });
    }

    if (action === "create_portal_upload_url") {
      const token = body.upload_token?.trim();
      if (!token) {
        return NextResponse.json({ ok: false, error: "Missing upload token." }, { status: 400 });
      }
      const mime = (body.mime_type || "application/pdf").trim().toLowerCase();
      if (!ALLOWED_UPLOAD_MIME_TYPES.includes(mime as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
        return NextResponse.json(
          { ok: false, error: "Only PDF, PNG, JPG, or WebP files are allowed." },
          { status: 415 }
        );
      }
      const sizeBytes = Number(body.file_size_bytes || 0);
      if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > CERTIFICATE_MAX_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Certificate file must be under 10 MB." },
          { status: 413 }
        );
      }

      const [custRes, subRes] = await Promise.all([
        fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?upload_token=eq.${encodeURIComponent(token)}&select=id,org_id,status,created_at,updated_at&limit=1`,
          { headers, cache: "no-store" }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/ecm_portal_submissions?upload_token=eq.${encodeURIComponent(token)}&select=upload_token&limit=1`,
          { headers, cache: "no-store" }
        ),
      ]);
      const custRows = custRes.ok ? await custRes.json().catch(() => []) : [];
      const subRows = subRes.ok ? await subRes.json().catch(() => []) : [];
      if (!Array.isArray(custRows) || custRows.length === 0) {
        return NextResponse.json({ ok: false, error: "Upload link not found." }, { status: 404 });
      }
      const cust = custRows[0] as { id: string; org_id: string; status?: string; created_at?: string; updated_at?: string };
      if (isPortalTokenExpired(cust)) {
        return NextResponse.json(
          { ok: false, expired: true, error: "This upload link has expired. Please request a fresh link from your vendor." },
          { status: 410 }
        );
      }
      if (
        (Array.isArray(subRows) && subRows.length > 0) ||
        cust.status === "pending_review" ||
        cust.status === "valid"
      ) {
        return NextResponse.json(
          { ok: false, already_used: true, error: "This upload link has already been used." },
          { status: 409 }
        );
      }

      const orgRes = await fetch(
        `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(String(cust.org_id))}&select=branding&limit=1`,
        { headers, cache: "no-store" }
      );
      const orgRows = orgRes.ok ? await orgRes.json().catch(() => []) : [];
      const orgRow = Array.isArray(orgRows) && orgRows[0] ? (orgRows[0] as Record<string, unknown>) : null;
      const orgBranding =
        orgRow?.branding && typeof orgRow.branding === "object" ? (orgRow.branding as Record<string, unknown>) : {};
      if (orgBranding.portalEnabled === false) {
        return NextResponse.json(
          { ok: false, portal_disabled: true, error: "This customer upload portal is currently disabled by the vendor." },
          { status: 403 }
        );
      }

      const safeName = sanitizeFilename(body.file_name || "certificate.pdf");
      const storagePath = `org_${cust.org_id}/portal_${cust.id}_${Date.now()}_${safeName}`;
      const signRes = await fetch(
        `${supabaseUrl}/storage/v1/object/upload/sign/ecm-certificates/${storagePath}`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({}),
        }
      );
      const signData = (await signRes.json().catch(() => ({}))) as { url?: string; signedURL?: string };
      const rawUrl = signData?.url || signData?.signedURL || "";
      if (!signRes.ok || !rawUrl) {
        return NextResponse.json(
          { ok: false, error: "Could not initialize secure file upload." },
          { status: 500 }
        );
      }
      const fullUploadUrl = rawUrl.startsWith("http")
        ? rawUrl
        : `${supabaseUrl}/storage/v1${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;

      return NextResponse.json({
        ok: true,
        upload_url: fullUploadUrl,
        storage_path: storagePath,
      });
    }

    if (action === "submit_portal_certificate") {
      const token = body.upload_token?.trim();
      if (!token) {
        return NextResponse.json({ ok: false, error: "Missing upload token." }, { status: 400 });
      }

      const [custRes, subRes] = await Promise.all([
        fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?upload_token=eq.${encodeURIComponent(token)}&select=id,org_id,company_name,contact_email,state_code,exemption_type,expected_form,status,created_at,updated_at`,
          { headers, cache: "no-store" }
        ),
        fetch(
          `${supabaseUrl}/rest/v1/ecm_portal_submissions?upload_token=eq.${encodeURIComponent(token)}&select=upload_token&limit=1`,
          { headers, cache: "no-store" }
        ),
      ]);

      if (!custRes.ok) {
        return NextResponse.json({ ok: false, error: "Database lookup failed." }, { status: 500 });
      }

      const rows = await custRes.json().catch(() => []);
      if (!Array.isArray(rows) || rows.length === 0) {
        return NextResponse.json({ ok: false, error: "Customer not found." }, { status: 404 });
      }

      const customer = rows[0] as {
        id: string;
        org_id: string;
        company_name: string;
        contact_email?: string;
        state_code: string;
        exemption_type?: string;
        expected_form?: string;
        status?: string;
        created_at?: string;
        updated_at?: string;
      };
      if (isPortalTokenExpired(customer)) {
        return NextResponse.json(
          { ok: false, expired: true, error: "This upload link has expired. Please request a fresh link from your vendor." },
          { status: 410 }
        );
      }
      const existingSub = subRes.ok ? await subRes.json().catch(() => []) : [];
      if (
        (Array.isArray(existingSub) && existingSub.length > 0) ||
        customer.status === "pending_review" ||
        customer.status === "valid"
      ) {
        return NextResponse.json(
          { ok: false, already_used: true, error: "This upload link has already been used." },
          { status: 409 }
        );
      }

      const orgRes = await fetch(
        `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(String(customer.org_id))}&select=branding&limit=1`,
        { headers, cache: "no-store" }
      );
      const orgRows = orgRes.ok ? await orgRes.json().catch(() => []) : [];
      const orgRow = Array.isArray(orgRows) && orgRows[0] ? (orgRows[0] as Record<string, unknown>) : null;
      const orgBranding =
        orgRow?.branding && typeof orgRow.branding === "object" ? (orgRow.branding as Record<string, unknown>) : {};
      if (orgBranding.portalEnabled === false) {
        return NextResponse.json(
          { ok: false, portal_disabled: true, error: "This customer upload portal is currently disabled by the vendor." },
          { status: 403 }
        );
      }

      const rawStoragePath = (body.storage_path || "").trim();
      const cleanStoragePath = rawStoragePath.replace(/^storage:/, "").trim();
      if (rawStoragePath) {
        if (
          !cleanStoragePath ||
          cleanStoragePath.includes("..") ||
          !cleanStoragePath.startsWith(`org_${customer.org_id}/`)
        ) {
          return NextResponse.json(
            { ok: false, error: "Invalid certificate storage path." },
            { status: 403 }
          );
        }
      }
      const cleanMime = (body.mime_type || "application/pdf").trim().toLowerCase();
      if (!ALLOWED_UPLOAD_MIME_TYPES.includes(cleanMime as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
        return NextResponse.json(
          { ok: false, error: "Only PDF, PNG, JPG, or WebP files are allowed." },
          { status: 415 }
        );
      }
      const sizeBytes = Number(body.file_size_bytes || 0);
      if (!Number.isFinite(sizeBytes) || sizeBytes < 0 || sizeBytes > CERTIFICATE_MAX_BYTES) {
        return NextResponse.json(
          { ok: false, error: "Certificate file must be under 10 MB." },
          { status: 413 }
        );
      }
      if (!cleanStoragePath && body.file_data_url) {
        const cleanDataUrl = String(body.file_data_url).trim();
        if (cleanDataUrl.length > 6 * 1024 * 1024) {
          return NextResponse.json(
            { ok: false, error: "Certificate file exceeds the inline upload limit." },
            { status: 413 }
          );
        }
        if (!/^data:(application\/pdf|image\/(png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=\s]+$/i.test(cleanDataUrl)) {
          return NextResponse.json(
            { ok: false, error: "Only PDF, PNG, JPG, or WebP files are allowed." },
            { status: 415 }
          );
        }
      }
      const safeFileName = sanitizeFilename(
        body.file_name || "exemption-certificate.pdf",
        "exemption-certificate.pdf"
      );

      const certData = (body.certificate_json || {}) as Record<string, unknown>;
      const resolvedFilePath = cleanStoragePath
        ? cleanStoragePath
        : body.file_data_url
          ? "data_url"
          : "portal_upload";
      const nowIso = new Date().toISOString();

      const certInsertRes = await fetch(`${supabaseUrl}/rest/v1/ecm_certificates`, {
        method: "POST",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify({
          org_id: customer.org_id,
          customer_id: customer.id,
          file_name: safeFileName,
          file_path: resolvedFilePath,
          mime_type: cleanMime,
          file_size_bytes: sizeBytes,
          form_number: String(certData.formNumber || "State Certificate"),
          buyer_legal_name: String(certData.buyerLegalName || customer.company_name),
          state_code: String(certData.stateCode || customer.state_code),
          tax_id: String(certData.taxId || ""),
          has_signature: Boolean(certData.hasSignature),
          signed_date: String(certData.signedDate || nowIso.slice(0, 10)),
          expiration_date: certData.expirationDate ? String(certData.expirationDate) : null,
          validation_score: Number(certData.validationScore || 85),
          validation_issues: certData.validationIssues || [],
          review_status: "pending_review",
        }),
      });

      if (!certInsertRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not save submitted certificate." },
          { status: 500 }
        );
      }

      const insertedCertRows = (await certInsertRes.json().catch(() => [])) as Array<{ id?: string }>;
      const insertedCertId = Array.isArray(insertedCertRows) && insertedCertRows[0]?.id ? String(insertedCertRows[0].id) : "";

      const buyerActor = (
        body.buyer_email ||
        (typeof certData.submittedByEmail === "string" ? certData.submittedByEmail : "")
      ).trim().toLowerCase().slice(0, 160);
      const buyerName = (
        body.buyer_name ||
        (typeof certData.submittedByName === "string" ? certData.submittedByName : "")
      ).trim().slice(0, 120);
      const certStateCode = String(certData.stateCode || customer.state_code || "CA").toUpperCase();
      const enrichedCertData: Record<string, unknown> = {
        ...certData,
        ...(buyerName ? { submittedByName: buyerName } : {}),
        ...(buyerActor ? { submittedByEmail: buyerActor } : {}),
      };

      const [subInsertRes, custPatchRes, auditInsertRes] = await Promise.all([
        fetch(`${supabaseUrl}/rest/v1/ecm_portal_submissions`, {
          method: "POST",
          headers: { ...headers, Prefer: "resolution=ignore-duplicates" },
          body: JSON.stringify({
            upload_token: token,
            buyer_email: buyerActor || "portal@buyer",
            file_name: safeFileName,
            mime_type: cleanMime,
            file_size_bytes: sizeBytes,
            storage_path: cleanStoragePath || null,
            certificate_json: enrichedCertData,
            submitted_at: nowIso,
          }),
        }),
        fetch(`${supabaseUrl}/rest/v1/ecm_customers?id=eq.${encodeURIComponent(customer.id)}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify({
            status: "pending_review",
            updated_at: nowIso,
          }),
        }),
        writeAuditEvent(
          { supabaseUrl, headers },
          {
            orgId: customer.org_id,
            customerId: customer.id,
            actor: buyerName && buyerActor
              ? `Portal (${buyerName} <${buyerActor}>)`
              : buyerActor
                ? `Portal (${buyerActor})`
                : "Customer Portal",
            action: "CERTIFICATE_UPLOADED",
            details: `Uploaded ${safeFileName} via secure buyer portal${buyerName ? ` by ${buyerName}` : ""}.`,
            outcome: "success",
            metadata: { fileName: safeFileName, buyerName: buyerName || null, buyerEmail: buyerActor || null },
            ipAddress: clientIp,
            userAgent,
          }
        ),
      ]);

      // Record submitter metadata & auto-link portal submitter into customer's associated users snapshot
      if (buyerActor || buyerName) {
        try {
          const snapRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_id=eq.${encodeURIComponent(customer.org_id)}&select=org_email,workspace_json&order=updated_at.desc&limit=1`,
            { headers, cache: "no-store" }
          );
          const snapRows = snapRes.ok ? await snapRes.json().catch(() => []) : [];
          const existingSnap =
            Array.isArray(snapRows) && snapRows[0]?.workspace_json && typeof snapRows[0].workspace_json === "object"
              ? { ...(snapRows[0].workspace_json as Record<string, unknown>) }
              : {};
          const existingContactsMap =
            existingSnap.customerContactsByToken && typeof existingSnap.customerContactsByToken === "object"
              ? { ...(existingSnap.customerContactsByToken as Record<string, EcmCustomerContact[]>) }
              : {};
          const existingSubmittersMap =
            existingSnap.certificateSubmittersByKey && typeof existingSnap.certificateSubmittersByKey === "object"
              ? { ...(existingSnap.certificateSubmittersByKey as Record<string, { name?: string; email?: string }>) }
              : {};

          const submitterEntry = {
            ...(buyerName ? { name: buyerName } : {}),
            ...(buyerActor ? { email: buyerActor } : {}),
          };
          existingSubmittersMap[`${token}::${safeFileName}::${certStateCode}`] = submitterEntry;
          if (insertedCertId) {
            existingSubmittersMap[insertedCertId] = submitterEntry;
          }

          const primaryEmailLower = String(customer.contact_email || "").trim().toLowerCase();
          if (buyerActor && CONTACT_EMAIL_RE.test(buyerActor) && buyerActor !== primaryEmailLower) {
            const currentContacts = sanitizeAssociatedUsersList(existingContactsMap[token], primaryEmailLower);
            const alreadyPresent = currentContacts.some((c) => c.email.toLowerCase() === buyerActor);
            if (!alreadyPresent && currentContacts.length < MAX_ASSOCIATED_USERS_PER_CUSTOMER) {
              const activeReminderCount = currentContacts.filter((c) => c.receivesReminders !== false).length;
              currentContacts.push({
                id: `usr_portal_${Date.now()}`,
                name: buyerName || buyerActor.split("@")[0],
                email: buyerActor,
                role: "Portal Submitter",
                receivesReminders: activeReminderCount < 3,
                assignedStates: /^[A-Z]{2}$/.test(certStateCode) ? [certStateCode] : undefined,
                source: "portal_upload",
                addedAt: nowIso,
              });
              existingContactsMap[token] = currentContacts;
            }
          }

          existingSnap.customerContactsByToken = existingContactsMap;
          existingSnap.certificateSubmittersByKey = existingSubmittersMap;

          await fetch(`${supabaseUrl}/rest/v1/ecm_workspace_snapshots?on_conflict=org_email`, {
            method: "POST",
            headers: { ...headers, Prefer: "resolution=merge-duplicates" },
            body: JSON.stringify({
              org_email: `workspace:${customer.org_id}`,
              org_id: customer.org_id,
              workspace_json: existingSnap,
              updated_at: nowIso,
            }),
          }).catch(() => {});
        } catch {
          // Non-fatal: certificate & portal submission already saved
        }
      }

      if (!subInsertRes.ok || !custPatchRes.ok || !auditInsertRes) {
        return NextResponse.json(
          { ok: false, error: "Failed to finalize portal submission." },
          { status: 500 }
        );
      }

      // Auto-verify uploaded document on portal submission so blank/invalid PDFs are caught immediately
      let autoVerificationSummary: {
        readiness: string;
        isBlankForm: boolean;
        blockerCount: number;
        warningCount: number;
      } | null = null;
      if (insertedCertId) {
        try {
          const orgRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(customer.org_id)}&select=id,plan_tier,branding&limit=1`,
            { headers, cache: "no-store", signal: AbortSignal.timeout(4000) }
          ).catch(() => null);
          const orgRows = orgRes?.ok ? await orgRes.json().catch(() => []) : [];
          const orgRow = Array.isArray(orgRows) ? (orgRows[0] as { id?: string; plan_tier?: string; branding?: Record<string, unknown> } | undefined) : undefined;
          const planLimit = getMonthlyAiScanLimit(orgRow?.plan_tier);
          const currentMonth = new Date().toISOString().slice(0, 7);
          const rawUsage =
            orgRow?.branding && typeof orgRow.branding === "object" && orgRow.branding._aiScanUsage && typeof orgRow.branding._aiScanUsage === "object"
              ? (orgRow.branding._aiScanUsage as { month?: string; count?: number })
              : {};
          const usedThisMonth = rawUsage.month === currentMonth ? Math.max(0, Number(rawUsage.count || 0)) : 0;

          if (usedThisMonth < planLimit) {
            let scanPayloadBase64 = "";
            if (body.file_data_url && body.file_data_url.length <= 6 * 1024 * 1024) {
              scanPayloadBase64 = body.file_data_url.trim();
            } else if (cleanStoragePath) {
              const dlRes = await fetch(
                `${supabaseUrl}/storage/v1/object/ecm-certificates/${cleanStoragePath}`,
                {
                  headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
                  cache: "no-store",
                  signal: AbortSignal.timeout(8000),
                }
              ).catch(() => null);
              if (dlRes?.ok) {
                const buf = Buffer.from(await dlRes.arrayBuffer());
                if (buf.length > 0 && buf.length <= 6 * 1024 * 1024) {
                  scanPayloadBase64 = `data:${cleanMime};base64,${buf.toString("base64")}`;
                }
              }
            }

            if (scanPayloadBase64) {
              const autoScan = await scanCertificateWithAi({
                fileBase64: scanPayloadBase64,
                fileName: safeFileName,
                timeoutMs: 14_000,
              }).catch(() => null);

              if (autoScan && autoScan.ok && autoScan.extracted.engine !== "heuristic_fallback") {
                await checkAndConsumeMonthlyAiScan({
                  supabaseUrl,
                  serviceKey,
                  orgId: customer.org_id,
                  planTier: orgRow?.plan_tier,
                  existingBranding: orgRow?.branding || null,
                }).catch(() => {});

                const autoScannedAt = new Date().toISOString();
                const autoVer = evaluateCertificateVerification({
                  customer: {
                    companyName: customer.company_name,
                    stateCode: customer.state_code,
                    exemptionType: (customer.exemption_type || "resale") as EcmExemptionType,
                    expectedForm: customer.expected_form || undefined,
                  },
                  cert: {
                    stateCode: certStateCode,
                    exemptionType: (customer.exemption_type || "resale") as EcmExemptionType,
                    formNumber: String(certData.formNumber || customer.expected_form || ""),
                    buyerLegalName: String(certData.buyerLegalName || customer.company_name),
                    taxId: String(certData.taxId || ""),
                    signedDate: String(certData.signedDate || ""),
                    expirationDate: certData.expirationDate ? String(certData.expirationDate) : undefined,
                    hasSignature: Boolean(certData.hasSignature),
                    hasUploadedFile: true,
                    reviewStatus: "pending_review",
                  },
                  extracted: { ...autoScan.extracted, scannedAt: autoScannedAt },
                });

                const baseIssues = Array.isArray(certData.validationIssues)
                  ? (certData.validationIssues as Array<{ code?: string; severity?: string; message?: string }>).filter(
                      (i) => i?.code !== "__CHECKLIST_META__" && i?.code !== "BLANK_FORM_UPLOADED" && i?.code !== "AI_VERIFICATION_BLOCKER"
                    )
                  : [];
                const autoFlagIssues: Array<{ code: string; severity: string; message: string }> = [];
                if (autoVer.isBlankForm) {
                  autoFlagIssues.push({
                    code: "BLANK_FORM_UPLOADED",
                    severity: "error",
                    message:
                      autoVer.suggestedCorrectionReason ||
                      "Uploaded certificate appears to be a blank or unfilled form template.",
                  });
                } else if (autoVer.blockerCount > 0) {
                  autoFlagIssues.push({
                    code: "AI_VERIFICATION_BLOCKER",
                    severity: "error",
                    message: autoVer.suggestedCorrectionReason || autoVer.readinessSummary,
                  });
                }

                const autoScore = autoVer.isBlankForm
                  ? 10
                  : autoVer.blockerCount > 0
                    ? Math.min(35, autoScan.extracted.confidence || 35)
                    : autoVer.warningCount > 0
                      ? Math.min(79, autoScan.extracted.confidence || 75)
                      : Math.max(85, autoScan.extracted.confidence || 85);

                const updatedIssues = [
                  ...baseIssues,
                  ...autoFlagIssues,
                  {
                    code: "__CHECKLIST_META__",
                    severity: "info",
                    message: JSON.stringify({
                      aiExtracted: autoScan.extracted,
                      aiScannedAt: autoScannedAt,
                      verificationSummary: {
                        readiness: autoVer.readiness,
                        passedCount: autoVer.passedCount,
                        warningCount: autoVer.warningCount,
                        blockerCount: autoVer.blockerCount,
                        totalCount: autoVer.totalCount,
                      },
                    }),
                  },
                ];

                await fetch(
                  `${supabaseUrl}/rest/v1/ecm_certificates?id=eq.${encodeURIComponent(insertedCertId)}&org_id=eq.${encodeURIComponent(customer.org_id)}`,
                  {
                    method: "PATCH",
                    headers,
                    body: JSON.stringify({
                      validation_issues: updatedIssues,
                      validation_score: autoScore,
                    }),
                  }
                ).catch(() => {});

                if (autoVer.isBlankForm || autoVer.blockerCount > 0) {
                  await fetch(
                    `${supabaseUrl}/rest/v1/ecm_customers?id=eq.${encodeURIComponent(customer.id)}&org_id=eq.${encodeURIComponent(customer.org_id)}`,
                    {
                      method: "PATCH",
                      headers,
                      body: JSON.stringify({
                        status: "needs_fix",
                        updated_at: autoScannedAt,
                      }),
                    }
                  ).catch(() => {});
                }

                await writeAuditEvent(
                  { supabaseUrl, headers },
                  {
                    orgId: customer.org_id,
                    customerId: customer.id,
                    actor: "Automated Verification",
                    action: "CERTIFICATE_AUTO_VERIFIED",
                    details: autoVer.isBlankForm
                      ? `Flagged ${safeFileName} as a blank/unfilled form template on upload.`
                      : autoVer.blockerCount > 0
                        ? `Auto-verification flagged ${autoVer.blockerCount} blocker(s) on ${safeFileName}: ${autoVer.readinessSummary}`
                        : `Auto-verified ${safeFileName} (${autoVer.passedCount}/${autoVer.totalCount} checks matched).`,
                    outcome: autoVer.isBlankForm || autoVer.blockerCount > 0 ? "warning" : "success",
                    metadata: {
                      fileName: safeFileName,
                      readiness: autoVer.readiness,
                      isBlankForm: Boolean(autoVer.isBlankForm),
                      blockerCount: autoVer.blockerCount,
                      warningCount: autoVer.warningCount,
                    },
                    ipAddress: clientIp,
                    userAgent,
                  }
                ).catch(() => {});

                autoVerificationSummary = {
                  readiness: autoVer.readiness,
                  isBlankForm: Boolean(autoVer.isBlankForm),
                  blockerCount: autoVer.blockerCount,
                  warningCount: autoVer.warningCount,
                };
              }
            }
          }
        } catch {
          // Non-fatal: portal upload already succeeded; reviewer can still run manual verification
        }
      }

      try {
        await cancelScheduledRemindersForCustomer({
          cfg: { supabaseUrl, headers },
          orgId: customer.org_id,
          customerId: customer.id,
          reason: "certificate_uploaded",
          actor: buyerActor ? `Portal (${buyerActor})` : "Customer Portal",
        });
      } catch {
        // Non-fatal: portal submission already succeeded
      }

      await invalidateWorkspaceLoadCacheNow(customer.org_id).catch(() => {});
      return NextResponse.json({
        ok: true,
        ...(autoVerificationSummary ? { auto_verification: autoVerificationSummary } : {}),
      });
    }

    if (action === "validate_ocr") {
      const fileBase64 = (body.file_base64 || "").trim();
      const fileName = sanitizeFilename(body.file_name || "certificate.pdf", "certificate.pdf");
      if (!fileBase64) {
        return NextResponse.json({ ok: false, error: "Missing certificate file data." }, { status: 400 });
      }
      const b64Match = fileBase64.match(/^data:([^;]+);base64,([\s\S]+)$/);
      const rawPayload = (b64Match ? b64Match[2] : fileBase64).replace(/\s+/g, "");
      const fileBuf = Buffer.from(rawPayload, "base64");
      if (!fileBuf.length) {
        return NextResponse.json({ ok: false, error: "Certificate file is empty or unreadable." }, { status: 400 });
      }
      if (fileBuf.length > 4 * 1024 * 1024) {
        return NextResponse.json(
          { ok: false, error: "Certificate file exceeds the 4 MB direct scan limit." },
          { status: 413 }
        );
      }
      const detectedMime = sniffUploadMime(fileBuf);
      if (
        !detectedMime ||
        !ALLOWED_UPLOAD_MIME_TYPES.includes(detectedMime as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])
      ) {
        return NextResponse.json(
          { ok: false, error: "File contents do not match a valid PDF, PNG, JPG, or WebP document." },
          { status: 415 }
        );
      }

      const session = getSessionFromRequest(req);

      if (session?.email) {
        const ctx = await resolveRequestedOrgContext(session.email, body.org_id, {
          sessionIat: session.iat,
        });
        if (!ctx) {
          return NextResponse.json({ ok: false, error: "Workspace not found or access denied." }, { status: 401 });
        }
        if (!ctx.perms.canManageCustomers && !ctx.perms.canReviewCerts) {
          return NextResponse.json({ ok: false, error: "Your role cannot scan certificates." }, { status: 403 });
        }
        const locked = requireUnlockedOrg(ctx.org);
        if (locked) return locked;
        const quota = await checkAndConsumeMonthlyAiScan({
          supabaseUrl,
          serviceKey,
          orgId: ctx.org.id,
          planTier: ctx.org.plan_tier,
          existingBranding: ctx.org.branding,
        });
        if (!quota.allowed) {
          return NextResponse.json(
            {
              ok: false,
              error: `Monthly AI scan allowance reached (${quota.used}/${quota.limit}). Upgrade your plan or enter fields manually.`,
            },
            { status: 429 }
          );
        }
      } else if (body.upload_token?.trim()) {
        const cleanToken = body.upload_token.trim();
        const portalOcrRl = await checkRateLimitDistributed(
          `ecm_portal_ocr:${cleanToken}:${clientIp}`,
          5,
          60 * 60 * 1000
        );
        if (!portalOcrRl.allowed) {
          return NextResponse.json(
            {
              ok: false,
              error: "Too many AI scans for this upload link. Please enter fields manually or try again later.",
            },
            { status: 429 }
          );
        }
        const [tokRes, subRes] = await Promise.all([
          fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?upload_token=eq.${encodeURIComponent(cleanToken)}&select=id,org_id,status,created_at,updated_at&limit=1`,
            { headers, cache: "no-store" }
          ),
          fetch(
            `${supabaseUrl}/rest/v1/ecm_portal_submissions?upload_token=eq.${encodeURIComponent(cleanToken)}&select=upload_token&limit=1`,
            { headers, cache: "no-store" }
          ),
        ]);
        const tokRows = tokRes.ok ? await tokRes.json().catch(() => []) : [];
        const subRows = subRes.ok ? await subRes.json().catch(() => []) : [];
        if (!Array.isArray(tokRows) || tokRows.length === 0) {
          return NextResponse.json({ ok: false, error: "Invalid portal upload token." }, { status: 403 });
        }
        const portalCust = tokRows[0] as {
          id: string;
          org_id: string;
          status?: string;
          created_at?: string;
          updated_at?: string;
        };
        if (isPortalTokenExpired(portalCust)) {
          return NextResponse.json(
            { ok: false, expired: true, error: "This upload link has expired. Please request a fresh link from your vendor." },
            { status: 410 }
          );
        }
        if (
          (Array.isArray(subRows) && subRows.length > 0) ||
          portalCust.status === "pending_review" ||
          portalCust.status === "valid"
        ) {
          return NextResponse.json(
            { ok: false, already_used: true, error: "This upload link has already been used." },
            { status: 409 }
          );
        }
        const orgRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(String(portalCust.org_id))}&select=id,plan_tier,branding,subscription_status,created_at,current_period_end&limit=1`,
          { headers, cache: "no-store" }
        );
        const orgRows = orgRes.ok ? await orgRes.json().catch(() => []) : [];
        const portalOrg = Array.isArray(orgRows) ? (orgRows[0] as ServerOrgRow | undefined) : undefined;
        if (!portalOrg) {
          return NextResponse.json({ ok: false, error: "Vendor workspace not found." }, { status: 404 });
        }
        const locked = requireUnlockedOrg(portalOrg);
        if (locked) return locked;
        const quota = await checkAndConsumeMonthlyAiScan({
          supabaseUrl,
          serviceKey,
          orgId: portalOrg.id,
          planTier: portalOrg.plan_tier,
          existingBranding: portalOrg.branding,
        });
        if (!quota.allowed) {
          return NextResponse.json(
            {
              ok: false,
              error: "Automatic document scan is temporarily unavailable. Please enter your certificate fields manually.",
            },
            { status: 429 }
          );
        }
      } else {
        return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
      }

      const scan = await scanCertificateWithAi({ fileBase64, fileName });
      if (!scan.ok) {
        return NextResponse.json({ ok: false, error: scan.error }, { status: scan.status });
      }
      return NextResponse.json({ ok: true, extracted: scan.extracted });
    }

    // =========================================================================
    // AUTHENTICATED WORKSPACE ACTIONS (SESSION + ORG CONTEXT REQUIRED)
    // =========================================================================

    const session = getSessionFromRequest(req);
    if (!session?.email) {
      return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
    }

    const ctx = await resolveRequestedOrgContext(session.email, body.org_id, {
      sessionIat: session.iat,
    });
    if (!ctx) {
      return NextResponse.json({ ok: false, error: "Workspace not found or access denied." }, { status: 401 });
    }

    const orgId = ctx.org.id;

    // Settings are committed as one organization-row CAS, without replaying
    // a potentially stale snapshot of customers, certificates, or campaigns.
    if (action === "save_settings") {
      if (!ctx.perms.canManageTeam) {
        return NextResponse.json({ ok: false, error: "Only an administrator can change settings." }, { status: 403 });
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;
      const section = body.settings_section;
      const ws = body.workspace_json as { org?: { companyName?: unknown; fullName?: unknown; replyToEmail?: unknown }; branding?: Record<string, unknown> } | undefined;
      if (!ws || (section !== "profile" && section !== "branding")) {
        return NextResponse.json({ ok: false, error: "Invalid settings request." }, { status: 400 });
      }
      const allowCustomBranding = ctx.org.plan_tier === "growth" || ctx.org.plan_tier === "firm";
      const brand = ws.branding && typeof ws.branding === "object" ? ws.branding : {};
      const keys = [
        "logoUrl",
        "logoStoragePath",
        "accentColor",
        "portalHeadline",
        "portalNote",
        "emailSubjectTemplate",
        "emailIntroTemplate",
        "emailFooterSignature",
        "senderDisplayFormat",
      ] as const;
      if (section === "branding" && brand.portalEnabled !== undefined && typeof brand.portalEnabled !== "boolean") {
        return NextResponse.json({ ok: false, error: "Invalid portal status value." }, { status: 400 });
      }
      const hasCustomBrandingKeys = keys.some((key) => brand[key] !== undefined);
      if (section === "branding" && hasCustomBrandingKeys && !allowCustomBranding) {
        return NextResponse.json({ ok: false, error: "Custom branding requires a Growth or Firm plan." }, { status: 403 });
      }
      const rawName = typeof ws.org?.companyName === "string" ? ws.org.companyName.trim() : "";
      const fullName = typeof ws.org?.fullName === "string" ? ws.org.fullName.trim() : "";
      const replyTo = typeof ws.org?.replyToEmail === "string" ? ws.org.replyToEmail.trim().toLowerCase() : "";
      if (section === "profile" && (!rawName || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(replyTo))) {
        return NextResponse.json({ ok: false, error: "Enter a company name and a valid reply-to email." }, { status: 400 });
      }
      if (section === "branding" && allowCustomBranding) {
        for (const key of keys) {
          const value = brand[key];
          if (value !== undefined && value !== null && typeof value !== "string") {
            return NextResponse.json({ ok: false, error: "Invalid branding value." }, { status: 400 });
          }
          if (typeof value === "string" && value.length > (key === "logoUrl" ? 550_000 : 5000)) {
            return NextResponse.json({ ok: false, error: "Branding value is too long." }, { status: 400 });
          }
        }
        const logo = typeof brand.logoUrl === "string" ? brand.logoUrl.trim() : "";
        if (logo && !/^https:\/\/[^\s<>"{}|\\^`]+$/i.test(logo) && !/^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(logo)) {
          return NextResponse.json({ ok: false, error: "Invalid logo image." }, { status: 400 });
        }
        const logoPath = typeof brand.logoStoragePath === "string" ? brand.logoStoragePath.trim() : "";
        if (logoPath && (!logoPath.startsWith(`org_${orgId}/`) || logoPath.includes("..") || logoPath.length > 300)) {
          return NextResponse.json({ ok: false, error: "Invalid logo storage path." }, { status: 400 });
        }
        if (brand.senderDisplayFormat && brand.senderDisplayFormat !== "direct" && brand.senderDisplayFormat !== "via_platform") {
          return NextResponse.json({ ok: false, error: "Invalid sender format." }, { status: 400 });
        }
      }
      const prevBranding =
        ctx.org.branding && typeof ctx.org.branding === "object"
          ? (ctx.org.branding as Record<string, unknown>)
          : {};
      const prevCompanyName = String(ctx.org.company_name || "");
      const prevFullName = typeof prevBranding._ownerFullName === "string" ? prevBranding._ownerFullName : "";
      const prevReplyTo = getOrgComplianceReplyTo(ctx.org);

      const saved = await atomicPatchOrgBranding({
        supabaseUrl, serviceKey: headers.apikey, orgId,
        extraColumns: section === "profile" ? { company_name: rawName.slice(0, 140) } : {},
        mutate: (cur) => {
          if (section === "profile") {
            const ownerLoginEmail = resolveOwnerEmail(ctx.org);
            if (ownerLoginEmail && !cur._ownerEmail) cur._ownerEmail = ownerLoginEmail;
            if (fullName) cur._ownerFullName = fullName.slice(0, 120);
            if (replyTo === ownerLoginEmail) delete cur._replyToEmail;
            else cur._replyToEmail = replyTo;
          } else {
            if (typeof brand.portalEnabled === "boolean") {
              cur.portalEnabled = brand.portalEnabled;
            }
            if (allowCustomBranding) {
              for (const key of keys) {
                const value = brand[key];
                if (typeof value === "string" && value.trim()) cur[key] = value.trim();
                else delete cur[key];
              }
              if (cur.logoStoragePath && typeof brand.logoUrl !== "string") {
                delete cur.logoUrl;
              }
            }
          }
          return cur;
        },
      });
      if (!saved.ok) return NextResponse.json({ ok: false, error: "Could not save settings. Please try again." }, { status: 500 });

      const actor = ctx.memberName ? `${ctx.memberName} (${ctx.memberEmail})` : ctx.memberEmail || session.email;
      if (
        section === "profile" &&
        (rawName.slice(0, 140) !== prevCompanyName ||
          (fullName && fullName.slice(0, 120) !== prevFullName) ||
          replyTo !== prevReplyTo)
      ) {
        await writeAuditEvent(
          { supabaseUrl, headers },
          {
            orgId,
            actor,
            action: "ORG_PROFILE_UPDATED",
            details: `Updated organization profile (${rawName.slice(0, 140)}, reply-to: ${replyTo}).`,
            outcome: "success",
            metadata: { companyName: rawName.slice(0, 140), replyTo },
            ipAddress: clientIp,
            userAgent,
          },
          { skipCacheInvalidation: true }
        ).catch(() => {});
      } else if (section === "branding") {
        const portalChanged =
          typeof brand.portalEnabled === "boolean" &&
          (prevBranding.portalEnabled !== false) !== brand.portalEnabled;
        if (portalChanged) {
          await writeAuditEvent(
            { supabaseUrl, headers },
            {
              orgId,
              actor,
              action: "CUSTOMER_PORTAL_TOGGLED",
              details: brand.portalEnabled ? "Enabled customer upload portal." : "Disabled customer upload portal.",
              outcome: "success",
              metadata: { portalEnabled: Boolean(brand.portalEnabled) },
              ipAddress: clientIp,
              userAgent,
            },
            { skipCacheInvalidation: true }
          ).catch(() => {});
        }
        const brandChanged =
          allowCustomBranding &&
          keys.some((k) => {
            const prevVal = typeof prevBranding[k] === "string" ? String(prevBranding[k]).trim() : "";
            const nextRaw = brand[k];
            const nextVal = typeof nextRaw === "string" ? nextRaw.trim() : "";
            return prevVal !== nextVal;
          });
        if (brandChanged) {
          await writeAuditEvent(
            { supabaseUrl, headers },
            {
              orgId,
              actor,
              action: "BRANDING_UPDATED",
              details: "Updated buyer portal & email branding.",
              outcome: "success",
              ipAddress: clientIp,
              userAgent,
            },
            { skipCacheInvalidation: true }
          ).catch(() => {});
        }
      }

      const parentOrgId =
        ctx.org.branding?._isChildEntity === true && typeof ctx.org.branding?._parentOrgId === "string"
          ? ctx.org.branding._parentOrgId
          : "";
      await Promise.all([
        invalidateWorkspaceLoadCacheNow(orgId).catch(() => {}),
        invalidateOrgContextByOrgId(orgId).catch(() => {}),
        ...(parentOrgId ? [invalidateWorkspaceLoadCacheNow(parentOrgId).catch(() => {})] : []),
      ]);
      return NextResponse.json({ ok: true, org_id: orgId });
    }

    if (action === "save_saved_reports") {
      if (!ctx.perms.canExportAudit) {
        return NextResponse.json(
          { ok: false, error: "Your role cannot save compliance report runs." },
          { status: 403 }
        );
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;
      if (!Array.isArray(body.saved_reports)) {
        return NextResponse.json(
          { ok: false, error: "Invalid saved reports payload." },
          { status: 400 }
        );
      }

      const sanitized = body.saved_reports
        .slice(0, 20)
        .flatMap((item, idx) => {
          if (!item || typeof item !== "object") return [];
          const raw = item as Record<string, unknown>;
          const reportId = typeof raw.reportId === "string" ? raw.reportId.trim().slice(0, 60) : "";
          const title = typeof raw.title === "string" ? raw.title.trim().slice(0, 140) : "";
          if (!reportId || !title) return [];
          const idRaw = typeof raw.id === "string" ? raw.id.trim().slice(0, 80) : "";
          const scopeRaw = typeof raw.scope === "string" ? raw.scope.trim().slice(0, 24) : "";
          const fmtRaw = raw.format;
          const format: "csv" | "xlsx" | "zip" =
            fmtRaw === "xlsx" || fmtRaw === "zip" || fmtRaw === "csv" ? fmtRaw : "csv";
          const recordCount =
            typeof raw.recordCount === "number" && Number.isFinite(raw.recordCount)
              ? Math.max(0, Math.floor(raw.recordCount))
              : 0;
          const createdAt =
            typeof raw.createdAt === "string" && !Number.isNaN(Date.parse(raw.createdAt))
              ? new Date(raw.createdAt).toISOString()
              : new Date().toISOString();
          return [
            {
              id: idRaw || `rep_${Date.now()}_${idx}`,
              reportId,
              title,
              scope: scopeRaw || "ALL",
              format,
              recordCount,
              createdAt,
            },
          ];
        });

      const saved = await atomicPatchOrgBranding({
        supabaseUrl,
        serviceKey: headers.apikey,
        orgId,
        mutate: (cur) => ({ ...cur, savedReports: sanitized }),
      });
      if (!saved.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not save report history. Please try again." },
          { status: 500 }
        );
      }

      const parentOrgId =
        ctx.org.branding?._isChildEntity === true && typeof ctx.org.branding?._parentOrgId === "string"
          ? ctx.org.branding._parentOrgId
          : "";
      await Promise.all([
        invalidateWorkspaceLoadCacheNow(orgId).catch(() => {}),
        invalidateOrgContextByOrgId(orgId).catch(() => {}),
        ...(parentOrgId ? [invalidateWorkspaceLoadCacheNow(parentOrgId).catch(() => {})] : []),
      ]);
      return NextResponse.json({ ok: true, org_id: orgId, saved_reports: sanitized });
    }

    if (action === "save_digest_settings") {
      if (!ctx.perms.canManageTeam) {
        return NextResponse.json(
          { ok: false, error: "Owner / Admin permission is required to update scheduled compliance digests." },
          { status: 403 }
        );
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;

      const rawCadence = typeof body.digest_cadence === "string" ? body.digest_cadence.trim().toLowerCase() : "";
      if (rawCadence !== "off" && rawCadence !== "weekly" && rawCadence !== "monthly") {
        return NextResponse.json(
          { ok: false, error: "Invalid digest schedule. Choose off, weekly, or monthly." },
          { status: 400 }
        );
      }
      const cadence: "off" | "weekly" | "monthly" = rawCadence;

      const rawEmail =
        typeof body.digest_recipient_email === "string"
          ? body.digest_recipient_email.trim().toLowerCase()
          : "";
      if (rawEmail.length > 160) {
        return NextResponse.json(
          { ok: false, error: "Recipient email must be 160 characters or fewer." },
          { status: 400 }
        );
      }
      if (cadence !== "off" && (!rawEmail || !CONTACT_EMAIL_RE.test(rawEmail))) {
        return NextResponse.json(
          { ok: false, error: "Please enter a valid recipient email address for the compliance digest." },
          { status: 400 }
        );
      }
      if (cadence === "off" && rawEmail && !CONTACT_EMAIL_RE.test(rawEmail)) {
        return NextResponse.json(
          { ok: false, error: "Please enter a valid recipient email address." },
          { status: 400 }
        );
      }

      const prevBranding = (ctx.org.branding || {}) as Record<string, unknown>;
      const prevCadence = String(prevBranding.digestCadence || "off").trim().toLowerCase();
      const prevEmail = String(prevBranding.digestRecipientEmail || "").trim().toLowerCase();
      const fallbackEmail = String(ctx.org.reply_to_email || ctx.memberEmail || session.email || "").trim().toLowerCase();
      const finalRecipientEmail = rawEmail || prevEmail || fallbackEmail;

      const saved = await atomicPatchOrgBranding({
        supabaseUrl,
        serviceKey: headers.apikey,
        orgId,
        mutate: (cur) => ({
          ...cur,
          digestCadence: cadence,
          digestRecipientEmail: finalRecipientEmail,
        }),
      });
      if (!saved.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not save compliance digest settings. Please try again." },
          { status: 500 }
        );
      }

      if (prevCadence !== cadence || prevEmail !== finalRecipientEmail) {
        const actor = ctx.memberName ? `${ctx.memberName} (${ctx.memberEmail})` : ctx.memberEmail || session.email;
        await writeAuditEvent(
          { supabaseUrl, headers },
          {
            orgId,
            actor,
            action: "DIGEST_SETTINGS_UPDATED",
            details:
              cadence === "off"
                ? "Paused scheduled compliance digest."
                : `Scheduled ${cadence} compliance digest to ${finalRecipientEmail}.`,
            outcome: "success",
            metadata: { cadence, recipientEmail: finalRecipientEmail },
            ipAddress: clientIp,
            userAgent,
          }
        ).catch(() => {});
      }

      const parentOrgId =
        ctx.org.branding?._isChildEntity === true && typeof ctx.org.branding?._parentOrgId === "string"
          ? ctx.org.branding._parentOrgId
          : "";
      await Promise.all([
        invalidateWorkspaceLoadCacheNow(orgId).catch(() => {}),
        invalidateOrgContextByOrgId(orgId).catch(() => {}),
        ...(parentOrgId ? [invalidateWorkspaceLoadCacheNow(parentOrgId).catch(() => {})] : []),
      ]);
      return NextResponse.json({
        ok: true,
        org_id: orgId,
        digest_cadence: cadence,
        digest_recipient_email: finalRecipientEmail,
      });
    }

    // 1. SAVE WORKSPACE & CUSTOMERS DIRECTLY TO SUPABASE POSTGRESQL
    if (action === "sync_workspace_save") {
      if (ctx.role === "viewer" || (!ctx.perms.canManageCustomers && !ctx.perms.canReviewCerts)) {
        return NextResponse.json({ ok: false, error: "Your role cannot modify workspace data." }, { status: 403 });
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;

      const ws = body.workspace_json as {
        org?: { companyName?: string; replyToEmail?: string; fullName?: string; email?: string };
        customers?: Array<{
          id?: string;
          companyName: string;
          contactName?: string;
          contactEmail: string;
          ccEmails?: string[];
          associatedUsers?: EcmCustomerContact[];
          stateCode: string;
          additionalStates?: string[];
          customerCode?: string;
          exemptionType: string;
          expectedForm: string;
          labels?: string[];
          internalNotes?: string;
          uploadToken: string;
          status: string;
          lastRemindedAt?: string;
          certificate?: Record<string, unknown>;
          certificates?: Array<Record<string, unknown>>;
        }>;
        reminderDays?: number[];
        nexusStates?: string[];
        branding?: Record<string, unknown>;
        campaigns?: Array<Record<string, unknown>>;
      } | null;

      if (!ws) {
        return NextResponse.json({ ok: false, error: "Missing workspace payload." }, { status: 400 });
      }

      const OPERATIONAL_BRANDING_KEYS = new Set([
        "portalEnabled",
        "autoRemindersEnabled",
        "autoReminderHour",
        "autoReminderMinute",
        "autoReminderMeridiem",
        "autoReminderTimeZone",
        "snoozedCustomers",
        "nexusDetails",
        "followUpRules",
      ]);

      const sanitizeFollowUpRules = (raw: unknown) => {
        if (!Array.isArray(raw)) return undefined;
        const clean: Array<Record<string, unknown>> = [];
        for (const item of raw) {
          if (!item || typeof item !== "object") continue;
          const r = item as Record<string, unknown>;
          const mode = r.mode === "weekly" || r.mode === "monthly" ? r.mode : "follow_up";
          const delayDays = Math.min(90, Math.max(1, Math.round(Number(r.delayDays) || 7)));
          const remainingRuns = Math.min(12, Math.max(0, Math.round(Number(r.remainingRuns) || 0)));
          const nextRunAt =
            typeof r.nextRunAt === "string" && Number.isFinite(Date.parse(r.nextRunAt))
              ? r.nextRunAt
              : "";
          const customerIds = Array.isArray(r.customerIds)
            ? Array.from(
                new Set(r.customerIds.map((id) => String(id || "").trim()).filter(Boolean))
              ).slice(0, 500)
            : [];
          if (!nextRunAt || remainingRuns <= 0 || customerIds.length === 0) continue;
          clean.push({
            id:
              typeof r.id === "string" && r.id.trim()
                ? r.id.trim().slice(0, 80)
                : `fup_${Date.now()}_${clean.length}`,
            campaignId: typeof r.campaignId === "string" ? r.campaignId.trim().slice(0, 80) : "",
            customerIds,
            mode,
            delayDays,
            nextRunAt,
            remainingRuns,
            autoStopOnUpload: r.autoStopOnUpload !== false,
            skipRecentlyEmailed: r.skipRecentlyEmailed !== false,
            ...(typeof r.timeZone === "string" && r.timeZone.trim()
              ? { timeZone: r.timeZone.trim().slice(0, 64) }
              : {}),
            createdAt:
              typeof r.createdAt === "string" && Number.isFinite(Date.parse(r.createdAt))
                ? r.createdAt
                : new Date().toISOString(),
          });
          if (clean.length >= 50) break;
        }
        return clean;
      };

      // Only admins/owners (canManageTeam) may modify organization profile, branding, nexus states, or reminder schedules.
      // Operators and reviewers can still save customers, certificate reviews, and campaign followUpRules without mutating org-level settings.
      const pendingAuditEvents: AuditEventInput[] = [];
      const syncActor = ctx.memberName ? `${ctx.memberName} (${ctx.memberEmail})` : ctx.memberEmail || session.email;
      const existingBranding =
        ctx.org.branding && typeof ctx.org.branding === "object"
          ? { ...ctx.org.branding }
          : {};
      if (ctx.perms.canManageTeam) {
        const allowCustomBranding = ctx.org.plan_tier === "growth" || ctx.org.plan_tier === "firm";
        const isSafeLogoUrl = (val: unknown): val is string => {
          if (typeof val !== "string") return false;
          const clean = val.trim();
          if (!clean || clean.length > 550_000) return false;
          if (/^https:\/\/[^\s<>"{}|\\^`]+$/i.test(clean)) return true;
          return /^data:image\/(png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(clean);
        };

        // Update allowed org settings ONLY (never overwrite billing columns or owner login reply_to_email)
        const orgExtraColumns: Record<string, unknown> = {};
        if (ws.org?.companyName?.trim()) {
          orgExtraColumns.company_name = ws.org.companyName.trim().slice(0, 140);
        }
        const rawReply = ws.org?.replyToEmail?.trim().toLowerCase() || "";
        if (Array.isArray(ws.reminderDays) && ws.reminderDays.length > 0) {
          orgExtraColumns.reminder_days = ws.reminderDays.map(Number).filter(Number.isFinite);
        }

        const brandingPatch = await atomicPatchOrgBranding({
          supabaseUrl,
          serviceKey: headers.apikey,
          orgId,
          mutate: (cur) => {
            const nextBranding: Record<string, unknown> = { ...cur };
            if (ws.branding && typeof ws.branding === "object") {
              for (const [k, v] of Object.entries(ws.branding)) {
                if (isServerOnlyBrandingKey(k) || v === undefined) continue;
                const isOperational = OPERATIONAL_BRANDING_KEYS.has(k);
                if (!isOperational && !allowCustomBranding) continue;
                if (k === "logoUrl") {
                  if (isSafeLogoUrl(v)) nextBranding.logoUrl = v.trim();
                  else if (v === "") delete nextBranding.logoUrl;
                  continue;
                }
                if (k === "logoStoragePath") {
                  if (typeof v === "string" && v.trim() === "") {
                    delete nextBranding.logoStoragePath;
                  } else if (
                    typeof v === "string" &&
                    v.trim().startsWith(`org_${orgId}/`) &&
                    !v.includes("..") &&
                    v.length <= 300
                  ) {
                    nextBranding.logoStoragePath = v.trim();
                    if (ws.branding.logoUrl === undefined) delete nextBranding.logoUrl;
                  }
                  continue;
                }
                if (k === "followUpRules") {
                  const sanitized = sanitizeFollowUpRules(v);
                  if (sanitized !== undefined) nextBranding.followUpRules = sanitized;
                  continue;
                }
                if (k === "nexusDetails") {
                  if (v && typeof v === "object" && !Array.isArray(v)) {
                    const validCodes = new Set(ALL_US_STATES_51.map((s) => s.code));
                    const cleanDetails: Record<string, Record<string, unknown>> = {};
                    for (const [rawCode, rawDet] of Object.entries(v as Record<string, unknown>)) {
                      const code = String(rawCode || "").trim().toUpperCase();
                      if (!validCodes.has(code) || !rawDet || typeof rawDet !== "object" || Array.isArray(rawDet)) continue;
                      const d = rawDet as Record<string, unknown>;
                      const reg =
                        d.registration === "permit_active" ||
                        d.registration === "in_progress" ||
                        d.registration === "not_registered"
                          ? d.registration
                          : d.registered === false
                            ? "not_registered"
                            : "permit_active";
                      const effDate =
                        typeof d.effectiveDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.effectiveDate.trim())
                          ? d.effectiveDate.trim()
                          : "";
                      const taxId = typeof d.taxId === "string" ? d.taxId.trim().slice(0, 64) : "";
                      const notes = typeof d.notes === "string" ? d.notes.trim().slice(0, 300) : undefined;
                      const thresholdRevenue =
                        typeof d.thresholdRevenue === "number" && Number.isFinite(d.thresholdRevenue) && d.thresholdRevenue >= 0
                          ? d.thresholdRevenue
                          : undefined;
                      const thresholdTransactions =
                        typeof d.thresholdTransactions === "number" && Number.isFinite(d.thresholdTransactions) && d.thresholdTransactions >= 0
                          ? d.thresholdTransactions
                          : undefined;
                      cleanDetails[code] = {
                        physical: Boolean(d.physical),
                        economic: d.economic !== undefined ? Boolean(d.economic) : !d.physical,
                        registration: reg,
                        registered: reg === "permit_active",
                        effectiveDate: effDate,
                        taxId,
                        ...(notes ? { notes } : {}),
                        ...(thresholdRevenue !== undefined ? { thresholdRevenue } : {}),
                        ...(thresholdTransactions !== undefined ? { thresholdTransactions } : {}),
                      };
                    }
                    nextBranding.nexusDetails = cleanDetails;
                  }
                  continue;
                }
                nextBranding[k] = v;
              }
            }
            if (Array.isArray(ws.nexusStates)) {
              const validCodes = new Set(ALL_US_STATES_51.map((s) => s.code));
              nextBranding._nexusStates = Array.from(
                new Set(
                  ws.nexusStates
                    .map((s) => String(s || "").trim().toUpperCase())
                    .filter((s) => validCodes.has(s))
                )
              ).sort();
            }
            if (ws.org?.fullName && ws.org.fullName.trim()) {
              nextBranding._ownerFullName = ws.org.fullName.trim().slice(0, 120);
            }
            const ownerLoginEmail = resolveOwnerEmail(ctx.org);
            if (ownerLoginEmail && !nextBranding._ownerEmail) {
              nextBranding._ownerEmail = ownerLoginEmail;
            }
            if (rawReply && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawReply)) {
              if (rawReply !== ownerLoginEmail) {
                nextBranding._replyToEmail = rawReply;
              } else {
                delete nextBranding._replyToEmail;
              }
            }
            return nextBranding;
          },
          extraColumns: orgExtraColumns,
        });
        if (!brandingPatch.ok) {
          return NextResponse.json(
            { ok: false, error: "Failed to save organization settings." },
            { status: 500 }
          );
        }

        // Diff org profile, branding, nexus states, reminders, digest, and follow-up rules
        const prevCompanyName = String(ctx.org.company_name || "");
        const prevFullName = typeof existingBranding._ownerFullName === "string" ? existingBranding._ownerFullName : "";
        const prevReplyTo = getOrgComplianceReplyTo(ctx.org);
        const nextCompanyName = ws.org?.companyName?.trim() ? ws.org.companyName.trim().slice(0, 140) : prevCompanyName;
        const nextFullName = ws.org?.fullName?.trim() ? ws.org.fullName.trim().slice(0, 120) : prevFullName;
        const nextReplyTo = rawReply && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(rawReply) ? rawReply : prevReplyTo;
        if (nextCompanyName !== prevCompanyName || nextFullName !== prevFullName || nextReplyTo !== prevReplyTo) {
          pendingAuditEvents.push({
            orgId,
            actor: syncActor,
            action: "ORG_PROFILE_UPDATED",
            details: `Updated organization profile (${nextCompanyName}, reply-to: ${nextReplyTo}).`,
          });
        }

        if (allowCustomBranding && ws.branding && typeof ws.branding === "object") {
          const brandKeys = [
            "logoUrl",
            "logoStoragePath",
            "accentColor",
            "portalHeadline",
            "portalNote",
            "emailSubjectTemplate",
            "emailIntroTemplate",
            "emailFooterSignature",
            "senderDisplayFormat",
          ] as const;
          const brandChanged = brandKeys.some((k) => {
            const prevVal = typeof existingBranding[k] === "string" ? String(existingBranding[k]).trim() : "";
            const nextRaw = ws.branding?.[k];
            const nextVal = typeof nextRaw === "string" ? nextRaw.trim() : "";
            return prevVal !== nextVal;
          });
          if (brandChanged) {
            pendingAuditEvents.push({
              orgId,
              actor: syncActor,
              action: "BRANDING_UPDATED",
              details: `Updated portal branding & email templates for ${nextCompanyName}.`,
            });
          }
        }

        if (Array.isArray(ws.nexusStates)) {
          const prevNexus = Array.isArray(existingBranding._nexusStates)
            ? existingBranding._nexusStates.map((s) => String(s).trim().toUpperCase()).filter(Boolean).sort().join(",")
            : "";
          const nextNexusList = Array.from(
            new Set(ws.nexusStates.map((s) => String(s).trim().toUpperCase()).filter((s) => /^[A-Z]{2}$/.test(s)))
          ).sort();
          if (nextNexusList.join(",") !== prevNexus) {
            pendingAuditEvents.push({
              orgId,
              actor: syncActor,
              action: "NEXUS_STATES_UPDATED",
              details:
                nextNexusList.length === 0
                  ? "Cleared custom Nexus States (tracking all 45 sales-tax states + AK/DC)."
                  : `Set ${nextNexusList.length} active Nexus state(s): ${nextNexusList.join(", ")}.`,
            });
          }
        }

        if (ws.branding && typeof ws.branding === "object" && ws.branding.nexusDetails && typeof ws.branding.nexusDetails === "object" && !Array.isArray(ws.branding.nexusDetails)) {
          const prevDetails =
            existingBranding.nexusDetails && typeof existingBranding.nexusDetails === "object" && !Array.isArray(existingBranding.nexusDetails)
              ? (existingBranding.nexusDetails as Record<string, Record<string, unknown>>)
              : {};
          const nextDetails = ws.branding.nexusDetails as Record<string, Record<string, unknown>>;
          const allPermitStates = Array.from(
            new Set([...Object.keys(prevDetails), ...Object.keys(nextDetails)])
          )
            .map((s) => s.trim().toUpperCase())
            .filter((s) => /^[A-Z]{2}$/.test(s))
            .sort();
          const changedPermitStates = allPermitStates.filter((st) => {
            const p = prevDetails[st] || {};
            const n = nextDetails[st] || {};
            return (
              String(p.registration ?? "") !== String(n.registration ?? "") ||
              String(p.taxId ?? "").trim() !== String(n.taxId ?? "").trim() ||
              String(p.effectiveDate ?? "").trim() !== String(n.effectiveDate ?? "").trim() ||
              Boolean(p.physical) !== Boolean(n.physical) ||
              Boolean(p.economic) !== Boolean(n.economic)
            );
          });
          if (changedPermitStates.length > 0) {
            pendingAuditEvents.push({
              orgId,
              actor: syncActor,
              action: "NEXUS_PERMITS_UPDATED",
              details: `Updated sales tax permit / nexus details for ${changedPermitStates.length} state(s): ${changedPermitStates.slice(0, 12).join(", ")}${changedPermitStates.length > 12 ? ` +${changedPermitStates.length - 12} more` : ""}.`,
            });
          }
        }

        const orgWithDays = ctx.org as ServerOrgRow & { reminder_days?: unknown };
        const prevDays = Array.isArray(orgWithDays.reminder_days)
          ? orgWithDays.reminder_days.map(Number).filter(Number.isFinite).join(",")
          : "";
        const nextDays = Array.isArray(ws.reminderDays) && ws.reminderDays.length > 0
          ? ws.reminderDays.map(Number).filter(Number.isFinite).join(",")
          : prevDays;
        const autoKeys = ["autoRemindersEnabled", "autoReminderHour", "autoReminderMinute", "autoReminderMeridiem", "autoReminderTimeZone"] as const;
        const autoChanged =
          (Boolean(nextDays) && nextDays !== prevDays) ||
          (ws.branding && typeof ws.branding === "object" &&
            autoKeys.some((k) => String(existingBranding[k] ?? "") !== String(ws.branding?.[k] ?? "")));
        if (autoChanged) {
          const enabled = ws.branding?.autoRemindersEnabled !== false;
          pendingAuditEvents.push({
            orgId,
            actor: syncActor,
            action: "AUTO_REMINDERS_UPDATED",
            details: enabled
              ? `Updated automatic renewal reminders (${(nextDays || "60,30,7").replace(/,/g, "/")}d before expiry).`
              : "Paused automatic renewal reminders.",
          });
        }

        if (ws.branding && typeof ws.branding === "object") {
          if (Array.isArray(ws.branding.followUpRules)) {
            const prevRuleIds = new Set(
              Array.isArray(existingBranding.followUpRules)
                ? (existingBranding.followUpRules as Array<Record<string, unknown>>).map((r) => String(r?.id || ""))
                : []
            );
            const sanitized = sanitizeFollowUpRules(ws.branding.followUpRules) || [];
            const addedRules = sanitized.filter((r) => !prevRuleIds.has(String(r.id || "")));
            for (const rule of addedRules) {
              const count = Array.isArray(rule.customerIds) ? rule.customerIds.length : 0;
              pendingAuditEvents.push({
                orgId,
                actor: syncActor,
                action: "REMINDER_FOLLOWUP_SCHEDULED",
                details: `Scheduled ${String(rule.mode || "follow_up")} reminder rule (${String(rule.delayDays || 7)}d delay) for ${count} recipient(s).`,
              });
            }
          }
        }
      } else if (
        ctx.perms.canSendEmails &&
        ws.branding &&
        typeof ws.branding === "object" &&
        Array.isArray(ws.branding.followUpRules)
      ) {
        const sanitizedRules = sanitizeFollowUpRules(ws.branding.followUpRules);
        if (sanitizedRules !== undefined) {
          const prevRuleIds = new Set(
            Array.isArray(existingBranding.followUpRules)
              ? (existingBranding.followUpRules as Array<Record<string, unknown>>).map((r) => String(r?.id || ""))
              : []
          );
          await atomicPatchOrgBranding({
            supabaseUrl,
            serviceKey: headers.apikey,
            orgId,
            mutate: (cur) => ({ ...cur, followUpRules: sanitizedRules }),
          }).catch(() => {});
          for (const rule of sanitizedRules) {
            if (!prevRuleIds.has(String(rule.id || ""))) {
              const count = Array.isArray(rule.customerIds) ? rule.customerIds.length : 0;
              pendingAuditEvents.push({
                orgId,
                actor: syncActor,
                action: "REMINDER_FOLLOWUP_SCHEDULED",
                details: `Scheduled ${String(rule.mode || "follow_up")} reminder rule (${String(rule.delayDays || 7)}d delay) for ${count} recipient(s).`,
              });
            }
          }
        }
      }

      // Handle explicit customer deletions (only if caller has delete permission)
      if (ctx.perms.canDeleteCustomers) {
        const delIds = (body.deleted_customer_ids || []).filter((id) => UUID_RE.test(id));
        const deletedMatches: Array<{ id: string; company_name: string }> = [];
        if (delIds.length > 0) {
          const preDelRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&id=in.(${delIds.join(",")})&select=id,company_name`,
            { headers, cache: "no-store" }
          ).catch(() => null);
          if (preDelRes?.ok) {
            const rows = (await preDelRes.json().catch(() => [])) as Array<{ id?: string; company_name?: string }>;
            for (const r of Array.isArray(rows) ? rows : []) {
              if (r?.id) deletedMatches.push({ id: String(r.id), company_name: String(r.company_name || "Customer") });
            }
          }
          const delByIdRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&id=in.(${delIds.join(",")})`,
            { method: "DELETE", headers }
          );
          if (!delByIdRes.ok) {
            return NextResponse.json(
              { ok: false, error: "Failed to delete selected customers." },
              { status: 500 }
            );
          }
        }
        const delTokens = (body.deleted_upload_tokens || []).map((t) => t.trim()).filter(Boolean);
        if (delTokens.length > 0) {
          const tokenIn = delTokens.map((t) => `"${t.replace(/"/g, "")}"`).join(",");
          const preTokDelRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&upload_token=in.(${encodeURIComponent(tokenIn)})&select=id,company_name`,
            { headers, cache: "no-store" }
          ).catch(() => null);
          if (preTokDelRes?.ok) {
            const rows = (await preTokDelRes.json().catch(() => [])) as Array<{ id?: string; company_name?: string }>;
            const seenDel = new Set(deletedMatches.map((m) => m.id));
            for (const r of Array.isArray(rows) ? rows : []) {
              if (r?.id && !seenDel.has(String(r.id))) {
                seenDel.add(String(r.id));
                deletedMatches.push({ id: String(r.id), company_name: String(r.company_name || "Customer") });
              }
            }
          }
          const delByTokenRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&upload_token=in.(${encodeURIComponent(tokenIn)})`,
            { method: "DELETE", headers }
          );
          if (!delByTokenRes.ok) {
            return NextResponse.json(
              { ok: false, error: "Failed to delete selected customers." },
              { status: 500 }
            );
          }
        }
        if (deletedMatches.length > 0) {
          const namesPreview = deletedMatches.slice(0, 4).map((m) => m.company_name).join(", ");
          const extraSuffix = deletedMatches.length > 4 ? ` + ${deletedMatches.length - 4} more` : "";
          pendingAuditEvents.push({
            orgId,
            ...(deletedMatches.length === 1 ? { customerId: deletedMatches[0].id } : {}),
            actor: syncActor,
            action: deletedMatches.length === 1 ? "CUSTOMER_DELETED" : "CUSTOMERS_DELETED",
            details: `Deleted ${deletedMatches.length} customer record(s): ${namesPreview}${extraSuffix}.`,
          });
        }
      }

      // Upsert customers into ecm_customers and sync certificate review state
      const customers = Array.isArray(ws.customers) ? ws.customers : [];
      const existingCustomerStatusByToken = new Map<string, string>();
      if (!ctx.perms.canReviewCerts && customers.length > 0) {
        const tokensToCheck = Array.from(
          new Set(customers.map((c) => (c.uploadToken || "").trim()).filter(Boolean))
        );
        for (let i = 0; i < tokensToCheck.length; i += 100) {
          const batch = tokensToCheck.slice(i, i + 100);
          const tokenIn = batch.map((t) => `"${t.replace(/"/g, "")}"`).join(",");
          const stRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&upload_token=in.(${encodeURIComponent(tokenIn)})&select=upload_token,status`,
            { headers, cache: "no-store" }
          );
          if (!stRes.ok) {
            return NextResponse.json(
              { ok: false, error: "Could not verify customer review statuses." },
              { status: 500 }
            );
          }
          const stRows = (await stRes.json().catch(() => [])) as Array<{
            upload_token?: string;
            status?: string;
          }>;
          for (const row of Array.isArray(stRows) ? stRows : []) {
            if (row?.upload_token && row?.status) {
              existingCustomerStatusByToken.set(String(row.upload_token), String(row.status));
            }
          }
        }
      }
      const dedupedCustomersByToken = new Map<string, (typeof customers)[number]>();
      for (const c of customers) {
        const cleanToken = (c.uploadToken || "").trim();
        if (!cleanToken || !c.companyName || !c.contactEmail) continue;
        dedupedCustomersByToken.set(cleanToken, { ...c, uploadToken: cleanToken });
      }
      const validCustomers = Array.from(dedupedCustomersByToken.values());

      const nowSaveIso = new Date().toISOString();
      const customerPayloads = validCustomers.map((c) => {
        let safeStatus = c.status || "missing";
        const hasAnyCert = Boolean(
          c.certificate || (Array.isArray(c.certificates) && c.certificates.length > 0)
        );
        if (!ctx.perms.canReviewCerts) {
          const existingStatus = existingCustomerStatusByToken.get(c.uploadToken);
          if (existingStatus) {
            safeStatus =
              (existingStatus === "missing" || existingStatus === "needs_fix") &&
              hasAnyCert &&
              c.status === "pending_review"
                ? "pending_review"
                : existingStatus;
          } else {
            safeStatus =
              hasAnyCert && c.status === "pending_review"
                ? "pending_review"
                : "missing";
          }
        }

        return {
          org_id: orgId,
          company_name: c.companyName,
          contact_name: c.contactName || null,
          contact_email: c.contactEmail.toLowerCase(),
          cc_emails: Array.isArray(c.associatedUsers)
            ? deriveReminderCcEmails(c.associatedUsers, c.contactEmail).slice(0, 25)
            : (c.ccEmails || []).slice(0, 25),
          state_code: (c.stateCode || "CA").toUpperCase(),
          additional_states: c.additionalStates || [],
          customer_code: c.customerCode || null,
          exemption_type: c.exemptionType || "resale",
          expected_form: c.expectedForm || "State Exemption Certificate",
          labels: c.labels || [],
          internal_notes: c.internalNotes || null,
          upload_token: c.uploadToken,
          status: safeStatus,
          ...(c.lastRemindedAt ? { last_reminded_at: c.lastRemindedAt } : {}),
          updated_at: nowSaveIso,
        };
      });

      const prevCustomerByToken = new Map<string, Record<string, unknown>>();
      if (customerPayloads.length > 0) {
        const tokensToFetch = customerPayloads.map((p) => p.upload_token);
        for (let i = 0; i < tokensToFetch.length; i += 100) {
          const batch = tokensToFetch.slice(i, i + 100);
          const tokenIn = batch.map((t) => `"${t.replace(/"/g, "")}"`).join(",");
          const prevRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&upload_token=in.(${encodeURIComponent(tokenIn)})&select=id,company_name,contact_name,contact_email,cc_emails,state_code,additional_states,customer_code,exemption_type,expected_form,labels,internal_notes,upload_token`,
            { headers, cache: "no-store" }
          ).catch(() => null);
          if (prevRes?.ok) {
            const rows = (await prevRes.json().catch(() => [])) as Array<Record<string, unknown>>;
            for (const row of Array.isArray(rows) ? rows : []) {
              if (row?.upload_token) prevCustomerByToken.set(String(row.upload_token), row);
            }
          }
        }
      }

      const planLimits = getEffectivePlanLimits(ctx.org.plan_tier, { branding: ctx.org.branding });
      const newInsertCount = customerPayloads.filter((p) => !prevCustomerByToken.has(p.upload_token)).length;
      const isUnlimitedCerts = !planLimits.customMaxCerts && planLimits.maxCerts >= 999999;
      if (newInsertCount > 0 && !isUnlimitedCerts) {
        const countRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&select=id`,
          {
            headers: { ...headers, Prefer: "count=exact", Range: "0-0" },
            cache: "no-store",
          }
        ).catch(() => null);
        if (!countRes || (!countRes.ok && countRes.status !== 206 && countRes.status !== 416)) {
          return NextResponse.json(
            {
              ok: false,
              code: "quota_check_unavailable",
              error: "Could not verify your workspace certificate quota right now. Please try again.",
            },
            { status: 503 }
          );
        }
        let existingCount = 0;
        const contentRange = countRes.headers.get("content-range") || "";
        const rangeMatch = /\/(\d+)$/.exec(contentRange.trim());
        if (rangeMatch) {
          existingCount = Number(rangeMatch[1]);
        } else {
          const existingRows = (await countRes.json().catch(() => [])) as Array<{ id?: string }>;
          existingCount = Array.isArray(existingRows) ? existingRows.length : 0;
        }
        if (existingCount + newInsertCount > planLimits.maxCerts) {
          return NextResponse.json(
            {
              ok: false,
              code: "plan_limit_reached",
              error: `Your ${planLimits.label} plan includes up to ${planLimits.maxCerts.toLocaleString()} active certificates. Upgrade in Plan & Billing to add more.`,
            },
            { status: 403 }
          );
        }
      }

      const normArr = (v: unknown) =>
        Array.isArray(v) ? v.map((x) => String(x || "").trim()).filter(Boolean).join("|") : "";
      const normStr = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

      const addedCustomers: Array<{ id: string; companyName: string; stateCode: string; expectedForm: string }> = [];
      const updatedCustomers: Array<{ id: string; companyName: string; stateCode: string; expectedForm: string }> = [];

      const custIdByToken = new Map<string, string>();
      // Never merge on the globally unique upload token: a token belonging to a
      // different workspace must not be able to move that row into this org.
      // Scoped PATCH followed by plain INSERT also fails safely on races/collisions.
      for (let i = 0; i < customerPayloads.length; i += 15) {
        const results = await Promise.all(customerPayloads.slice(i, i + 15).map(async (payload) => {
          const customerUrl = `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&upload_token=eq.${encodeURIComponent(payload.upload_token)}&select=id,upload_token`;
          // Staff must not replay a stale review status over a concurrent approval.
          const updatePayload: Partial<typeof payload> = { ...payload };
          if (!ctx.perms.canReviewCerts) delete updatePayload.status;
          const update = await fetch(customerUrl, {
            method: "PATCH",
            headers: { ...headers, Prefer: "return=representation" },
            body: JSON.stringify(updatePayload),
          });
          if (!update.ok) {
            return { error: "Failed to save customer records.", status: 500 } as const;
          }
          let rows = (await update.json().catch(() => null)) as Array<{ id?: string; upload_token?: string }> | null;
          if (!Array.isArray(rows)) {
            return { error: "Could not verify customer records.", status: 500 } as const;
          }
          let wasInserted = false;
          if (rows.length === 0) {
            wasInserted = true;
            const insert = await fetch(`${supabaseUrl}/rest/v1/ecm_customers?select=id,upload_token`, {
              method: "POST",
              headers: { ...headers, Prefer: "return=representation" },
              body: JSON.stringify(ctx.perms.canReviewCerts ? payload : { ...payload, status: "missing" }),
            });
            if (!insert.ok) {
              return { error: "Could not create customer record. Refresh and try again.", status: insert.status === 409 ? 409 : 500 } as const;
            }
            rows = (await insert.json().catch(() => null)) as Array<{ id?: string; upload_token?: string }> | null;
          }
          if (!Array.isArray(rows) || rows.length !== 1 || !rows[0]?.id || rows[0].upload_token !== payload.upload_token) {
            return { error: "Could not verify customer records.", status: 500 } as const;
          }
          return { token: payload.upload_token, id: rows[0].id, wasInserted, payload } as const;
        }));
        for (const result of results) {
          if ("error" in result) return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
          custIdByToken.set(result.token, result.id);
          if (result.wasInserted) {
            addedCustomers.push({
              id: result.id,
              companyName: result.payload.company_name,
              stateCode: result.payload.state_code,
              expectedForm: result.payload.expected_form,
            });
          } else {
            const prev = prevCustomerByToken.get(result.token);
            if (prev) {
              const changed =
                normStr(prev.company_name) !== normStr(result.payload.company_name) ||
                normStr(prev.contact_name) !== normStr(result.payload.contact_name) ||
                normStr(prev.contact_email).toLowerCase() !== normStr(result.payload.contact_email).toLowerCase() ||
                normArr(prev.cc_emails) !== normArr(result.payload.cc_emails) ||
                normStr(prev.state_code).toUpperCase() !== normStr(result.payload.state_code).toUpperCase() ||
                normArr(prev.additional_states) !== normArr(result.payload.additional_states) ||
                normStr(prev.customer_code) !== normStr(result.payload.customer_code) ||
                normStr(prev.exemption_type) !== normStr(result.payload.exemption_type) ||
                normStr(prev.expected_form) !== normStr(result.payload.expected_form) ||
                normArr(prev.labels) !== normArr(result.payload.labels) ||
                normStr(prev.internal_notes) !== normStr(result.payload.internal_notes);
              if (changed) {
                updatedCustomers.push({
                  id: result.id,
                  companyName: result.payload.company_name,
                  stateCode: result.payload.state_code,
                  expectedForm: result.payload.expected_form,
                });
              }
            }
          }
        }
      }

      for (const ac of addedCustomers) {
        pendingAuditEvents.push({
          orgId,
          customerId: ac.id,
          actor: syncActor,
          action: "CUSTOMER_ADDED",
          details: `Added exempt customer ${ac.companyName} (${ac.stateCode} — ${ac.expectedForm}).`,
        });
      }
      if (updatedCustomers.length > 3) {
        const namesPreview = updatedCustomers.slice(0, 4).map((u) => u.companyName).join(", ");
        const extra = updatedCustomers.length > 4 ? ` + ${updatedCustomers.length - 4} more` : "";
        pendingAuditEvents.push({
          orgId,
          actor: syncActor,
          action: "CUSTOMERS_BULK_UPDATED",
          details: `Bulk updated ${updatedCustomers.length} customer(s): ${namesPreview}${extra}.`,
        });
      } else {
        for (const uc of updatedCustomers) {
          pendingAuditEvents.push({
            orgId,
            customerId: uc.id,
            actor: syncActor,
            action: "CUSTOMER_UPDATED",
            details: `Updated ${uc.companyName} (${uc.stateCode} — ${uc.expectedForm}).`,
          });
        }
      }

      const certEntries: Array<{
        customer: (typeof validCustomers)[number];
        dbCustId: string;
        certId: string | null;
        baseCertPayload: Record<string, unknown>;
        reviewFields: Record<string, unknown>;
      }> = [];
      const custIdsNeedingCertLookup = new Set<string>();
      const canReview = ctx.perms.canReviewCerts;

      for (const c of validCustomers) {
        const dbCustId = custIdByToken.get(c.uploadToken);
        if (!dbCustId || !UUID_RE.test(dbCustId)) continue;
        const rawCerts: Array<Record<string, unknown>> = [];
        if (Array.isArray(c.certificates) && c.certificates.length > 0) {
          for (const item of c.certificates) {
            if (item && typeof item === "object") rawCerts.push(item);
          }
        }
        if (c.certificate && typeof c.certificate === "object") {
          const primaryId = typeof c.certificate.id === "string" ? c.certificate.id : "";
          const primaryFile = String(c.certificate.fileName || "");
          const primaryState = String(c.certificate.stateCode || c.stateCode || "CA").toUpperCase();
          const alreadyIncluded = rawCerts.some((rc) => {
            const rcId = typeof rc.id === "string" ? rc.id : "";
            const rcFile = String(rc.fileName || "");
            const rcState = String(rc.stateCode || c.stateCode || "CA").toUpperCase();
            return (primaryId && rcId === primaryId) || (primaryFile && rcFile === primaryFile && rcState === primaryState);
          });
          if (!alreadyIncluded) rawCerts.unshift(c.certificate);
        }
        if (rawCerts.length === 0) continue;

        const seenCertKeys = new Set<string>();
        for (const cert of rawCerts) {
          const certId = typeof cert.id === "string" && UUID_RE.test(cert.id) ? cert.id : null;
          const fileName = String(cert.fileName || "certificate.pdf");
          const stateCode = String(cert.stateCode || c.stateCode || "CA").toUpperCase();
          const dedupeKey = certId ? `id:${certId}` : `fs:${fileName}::${stateCode}`;
          if (seenCertKeys.has(dedupeKey)) continue;
          seenCertKeys.add(dedupeKey);

          const rawStoragePath = typeof cert.storagePath === "string" ? cert.storagePath.trim() : "";
          const cleanStoragePath = rawStoragePath.replace(/^storage:/, "").trim();
          const isPlaceholderPath =
            !cleanStoragePath ||
            cleanStoragePath === "portal_upload" ||
            cleanStoragePath === "data_url" ||
            cleanStoragePath === "dashboard_entry";
          if (!isPlaceholderPath) {
            const belongsToOrg =
              cleanStoragePath.startsWith(`org_${orgId}/`) ||
              cleanStoragePath.startsWith(`${orgId}/`);
            if (cleanStoragePath.includes("..") || !belongsToOrg) {
              return NextResponse.json(
                { ok: false, error: "Invalid certificate storage path." },
                { status: 403 }
              );
            }
          }

          const baseCertPayload: Record<string, unknown> = {
            org_id: orgId,
            customer_id: dbCustId,
            file_name: sanitizeFilename(fileName, "certificate.pdf"),
            file_path: !isPlaceholderPath
              ? cleanStoragePath
              : cert.fileDataUrl
                ? "data_url"
                : "dashboard_entry",
            mime_type: String(cert.mimeType || "application/pdf"),
            file_size_bytes: Number(cert.fileSizeBytes || 0),
            form_number: String(cert.formNumber || c.expectedForm || "State Certificate"),
            buyer_legal_name: String(cert.buyerLegalName || c.companyName),
            state_code: stateCode,
            tax_id: String(cert.taxId || ""),
            has_signature: Boolean(cert.hasSignature),
            signed_date: String(cert.signedDate || nowSaveIso.slice(0, 10)),
            expiration_date: cert.expirationDate ? String(cert.expirationDate) : null,
            validation_score: Number(cert.validationScore || 85),
            validation_issues: cert.validationIssues || [],
          };
          const reviewFields = canReview
            ? {
                review_status: String(cert.reviewStatus || "pending_review"),
                reviewer_notes: sanitizeReviewerNotes(cert.reviewerNotes),
                reviewed_at: cert.reviewedAt ? String(cert.reviewedAt) : null,
              }
            : {};
          if (!certId) custIdsNeedingCertLookup.add(dbCustId);
          certEntries.push({ customer: c, dbCustId, certId, baseCertPayload, reviewFields });
        }
      }

      const existingCertIdByCustFileState = new Map<string, string>();
      const existingCertIdByCustAndFile = new Map<string, string>();
      if (custIdsNeedingCertLookup.size > 0) {
        const lookupIds = Array.from(custIdsNeedingCertLookup);
        for (let i = 0; i < lookupIds.length; i += 100) {
          const batchIds = lookupIds.slice(i, i + 100);
          const existCertRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_certificates?org_id=eq.${encodeURIComponent(orgId)}&customer_id=in.(${batchIds.join(",")})&select=id,customer_id,file_name,state_code`,
            { headers, cache: "no-store" }
          );
          if (!existCertRes.ok) {
            return NextResponse.json(
              { ok: false, error: "Could not verify existing certificates." },
              { status: 500 }
            );
          }
          const existCerts = (await existCertRes.json().catch(() => [])) as Array<{
            id?: string;
            customer_id?: string;
            file_name?: string;
            state_code?: string;
          }>;
          for (const ec of Array.isArray(existCerts) ? existCerts : []) {
            if (ec?.id && ec?.customer_id && ec?.file_name) {
              const st = String(ec.state_code || "").toUpperCase();
              existingCertIdByCustFileState.set(
                `${String(ec.customer_id)}::${String(ec.file_name)}::${st}`,
                String(ec.id)
              );
              existingCertIdByCustAndFile.set(
                `${String(ec.customer_id)}::${String(ec.file_name)}`,
                String(ec.id)
              );
            }
          }
        }
      }

      const certsToInsert: Array<Record<string, unknown>> = [];
      const certsToPatch: Array<{ id: string; payload: Record<string, unknown>; companyName: string }> = [];

      for (const entry of certEntries) {
        const entryFile = String(entry.baseCertPayload.file_name);
        const entryState = String(entry.baseCertPayload.state_code || "").toUpperCase();
        const resolvedCertId =
          entry.certId ||
          existingCertIdByCustFileState.get(`${entry.dbCustId}::${entryFile}::${entryState}`) ||
          existingCertIdByCustAndFile.get(`${entry.dbCustId}::${entryFile}`) ||
          null;
        if (resolvedCertId) {
          // An operator may add a certificate for review, but must not alter the
          // evidence underlying an existing approval through a workspace save.
          if (!canReview) continue;
          certsToPatch.push({
            id: resolvedCertId,
            payload: { ...entry.baseCertPayload, ...entry.reviewFields },
            companyName: entry.customer.companyName,
          });
        } else {
          certsToInsert.push(
            canReview
              ? { ...entry.baseCertPayload, ...entry.reviewFields }
              : {
                  ...entry.baseCertPayload,
                  review_status: "pending_review",
                  reviewer_notes: null,
                  reviewed_at: null,
                }
          );
        }
      }

      const prevReviewStatusByCertId = new Map<string, string>();
      if (canReview && certsToPatch.length > 0) {
        const patchIds = certsToPatch.map((p) => p.id).filter((id) => UUID_RE.test(id));
        for (let i = 0; i < patchIds.length; i += 100) {
          const batchIds = patchIds.slice(i, i + 100);
          const prevCertRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_certificates?org_id=eq.${encodeURIComponent(orgId)}&id=in.(${batchIds.join(",")})&select=id,review_status`,
            { headers, cache: "no-store" }
          ).catch(() => null);
          if (prevCertRes?.ok) {
            const rows = (await prevCertRes.json().catch(() => [])) as Array<{
              id?: string;
              review_status?: string;
            }>;
            for (const row of Array.isArray(rows) ? rows : []) {
              if (row?.id) prevReviewStatusByCertId.set(String(row.id), String(row.review_status || ""));
            }
          }
        }
      }

      for (let i = 0; i < certsToInsert.length; i += 100) {
        const batch = certsToInsert.slice(i, i + 100);
        const insRes = await fetch(`${supabaseUrl}/rest/v1/ecm_certificates`, {
          method: "POST",
          headers,
          body: JSON.stringify(batch),
        });
        if (!insRes.ok) {
          return NextResponse.json(
            { ok: false, error: "Failed to save new certificates." },
            { status: 500 }
          );
        }
      }
      for (const inserted of certsToInsert) {
        const custId = String(inserted.customer_id || "");
        const formNumber = String(inserted.form_number || "Certificate");
        const buyerName = String(inserted.buyer_legal_name || "Customer");
        const stCode = String(inserted.state_code || "");
        const fileName = String(inserted.file_name || "certificate.pdf");
        pendingAuditEvents.push({
          orgId,
          ...(UUID_RE.test(custId) ? { customerId: custId } : {}),
          actor: syncActor,
          action: "CERTIFICATE_UPLOADED",
          details: `Added ${formNumber} (${fileName}) covering ${stCode || "US"} for ${buyerName}.`,
        });
      }

      for (let i = 0; i < certsToPatch.length; i += 15) {
        const chunk = certsToPatch.slice(i, i + 15);
        const results = await Promise.all(
          chunk.map((item) =>
            fetch(
              `${supabaseUrl}/rest/v1/ecm_certificates?id=eq.${encodeURIComponent(item.id)}&org_id=eq.${encodeURIComponent(orgId)}`,
              {
                method: "PATCH",
                headers,
                body: JSON.stringify(item.payload),
              }
            ).then((r) => ({ ok: r.ok, companyName: item.companyName }))
          )
        );
        const failed = results.find((r) => !r.ok);
        if (failed) {
          return NextResponse.json(
            { ok: false, error: `Failed to save certificate for "${failed.companyName}".` },
            { status: 500 }
          );
        }
      }
      if (canReview) {
        for (const item of certsToPatch) {
          const prevStatus = prevReviewStatusByCertId.get(item.id);
          const nextStatus = String(item.payload.review_status || "");
          if (!prevStatus || prevStatus === nextStatus) continue;
          const custId = String(item.payload.customer_id || "");
          const formNumber = String(item.payload.form_number || "Certificate");
          const stateCode = String(item.payload.state_code || "");
          if (nextStatus === "approved") {
            pendingAuditEvents.push({
              orgId,
              ...(UUID_RE.test(custId) ? { customerId: custId } : {}),
              actor: syncActor,
              action: "CERTIFICATE_APPROVED",
              details: `Approved ${formNumber} for ${item.companyName}${stateCode ? ` (${stateCode})` : ""}.`,
            });
          } else if (nextStatus === "rejected") {
            const notes = typeof item.payload.reviewer_notes === "string" && item.payload.reviewer_notes
              ? item.payload.reviewer_notes
              : "Correction requested.";
            pendingAuditEvents.push({
              orgId,
              ...(UUID_RE.test(custId) ? { customerId: custId } : {}),
              actor: syncActor,
              action: "FIX_REQUESTED",
              details: `Requested fix from ${item.companyName}: ${notes}`,
            });
          }
        }
      }

      // After a new certificate is saved, staff can move only missing/rejected
      // customers to pending review. The database condition prevents a stale
      // snapshot from overwriting a concurrent approval.
      if (!canReview && certsToInsert.length > 0) {
        const pendingIds = certsToInsert
          .map((cert) => String(cert.customer_id || ""))
          .filter((id) => UUID_RE.test(id));
        for (let i = 0; i < pendingIds.length; i += 100) {
          const ids = pendingIds.slice(i, i + 100).join(",");
          const pendingRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&id=in.(${ids})&status=in.(missing,needs_fix)`,
            { method: "PATCH", headers, body: JSON.stringify({ status: "pending_review", updated_at: nowSaveIso }) }
          );
          if (!pendingRes.ok) {
            return NextResponse.json({ ok: false, error: "Certificates were saved, but review status could not be updated. Please retry." }, { status: 500 });
          }
        }
      }

      // Persist lean snapshot in ecm_workspace_snapshots (strip inline data URLs to keep it fast)
      // Derive the key from the authorized org, never from a caller-supplied email.
      // Legacy email-keyed snapshots remain readable until this first new write.
      const snapshotKey = `workspace:${orgId}`;
      const orgWithReminderDays = ctx.org as ServerOrgRow & { reminder_days?: unknown };
      const customerContactsByToken: Record<string, EcmCustomerContact[]> = {};
      const certificateSubmittersByKey: Record<string, { name?: string; email?: string }> = {};
      for (const c of validCustomers) {
        const sanitizedContacts = sanitizeAssociatedUsersList(c.associatedUsers, c.contactEmail);
        if (sanitizedContacts.length > 0) {
          customerContactsByToken[c.uploadToken] = sanitizedContacts;
        }
        const certItems: Array<Record<string, unknown>> = [];
        if (Array.isArray(c.certificates)) certItems.push(...c.certificates);
        if (c.certificate && typeof c.certificate === "object") certItems.push(c.certificate);
        for (const cert of certItems) {
          const subName = typeof cert.submittedByName === "string" ? cert.submittedByName.trim().slice(0, 120) : "";
          const subEmail = typeof cert.submittedByEmail === "string" ? cert.submittedByEmail.trim().toLowerCase().slice(0, 160) : "";
          if (!subName && !subEmail) continue;
          const entry = {
            ...(subName ? { name: subName } : {}),
            ...(subEmail ? { email: subEmail } : {}),
          };
          if (typeof cert.id === "string" && UUID_RE.test(cert.id)) {
            certificateSubmittersByKey[cert.id] = entry;
          }
          const fn = sanitizeFilename(String(cert.fileName || "certificate.pdf"), "certificate.pdf");
          const st = String(cert.stateCode || c.stateCode || "CA").toUpperCase();
          certificateSubmittersByKey[`${c.uploadToken}::${fn}::${st}`] = entry;
        }
      }

      const leanSnapshot = {
        nexusStates: ctx.perms.canManageTeam
          ? ws.nexusStates || []
          : Array.isArray(existingBranding._nexusStates)
            ? existingBranding._nexusStates
            : [],
        campaigns: Array.isArray(ws.campaigns) ? ws.campaigns.slice(0, 40) : [],
        reminderDays: ctx.perms.canManageTeam
          ? ws.reminderDays || [60, 30, 7]
          : Array.isArray(orgWithReminderDays.reminder_days)
            ? orgWithReminderDays.reminder_days
            : [60, 30, 7],
        customerContactsByToken,
        certificateSubmittersByKey,
      };
      const snapshotSave = await fetch(`${supabaseUrl}/rest/v1/ecm_workspace_snapshots?on_conflict=org_email`, {
        method: "POST",
        headers: { ...headers, Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({
          org_email: snapshotKey,
          org_id: orgId,
          workspace_json: leanSnapshot,
          updated_at: new Date().toISOString(),
        }),
      }).catch(() => null);
      if (!snapshotSave?.ok) {
        return NextResponse.json({ ok: false, error: "Some changes were saved, but workspace preferences could not be saved. Please retry." }, { status: 500 });
      }

      if (pendingAuditEvents.length > 0) {
        const enrichedAuditEvents = pendingAuditEvents.map((ev) => ({
          ...ev,
          outcome: ev.outcome ?? "success",
          ipAddress: ev.ipAddress ?? clientIp,
          userAgent: ev.userAgent ?? userAgent,
        }));
        await writeAuditEvents({ supabaseUrl, headers }, enrichedAuditEvents, {
          skipCacheInvalidation: true,
        }).catch(() => {});
      }

      const parentOrgId =
        existingBranding._isChildEntity === true && typeof existingBranding._parentOrgId === "string"
          ? existingBranding._parentOrgId
          : "";
      await Promise.all([
        invalidateWorkspaceLoadCacheNow(orgId).catch(() => {}),
        ...(parentOrgId ? [invalidateWorkspaceLoadCacheNow(parentOrgId).catch(() => {})] : []),
        ctx.perms.canManageTeam
          ? invalidateOrgContextByOrgId(orgId).catch(() => {})
          : invalidateOrgContextCache(resolveOwnerEmail(ctx.org)).catch(() => {}),
      ]);

      return NextResponse.json({ ok: true, org_id: orgId });
    }

    // 2. FAST DELETE CUSTOMERS
    if (action === "fast_delete_customers") {
      if (!ctx.perms.canDeleteCustomers) {
        return NextResponse.json(
          { ok: false, error: "Owner / Admin permission is required to delete customers." },
          { status: 403 }
        );
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;

      const rawIds = Array.isArray(body.customer_ids) ? body.customer_ids : [];
      const rawTokens = Array.isArray(body.upload_tokens) ? body.upload_tokens : [];
      const uuidIds = rawIds.filter((id) => UUID_RE.test(String(id)));
      const cleanTokens = rawTokens.map((t) => String(t || "").trim()).filter(Boolean);

      if (uuidIds.length === 0 && cleanTokens.length === 0) {
        return NextResponse.json({ ok: false, error: "No valid customer IDs supplied." }, { status: 400 });
      }

      const deletedMatches: Array<{ id: string; company_name: string }> = [];
      if (uuidIds.length > 0) {
        const preRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&id=in.(${uuidIds.join(",")})&select=id,company_name`,
          { headers, cache: "no-store" }
        ).catch(() => null);
        if (preRes?.ok) {
          const rows = (await preRes.json().catch(() => [])) as Array<{ id?: string; company_name?: string }>;
          for (const r of Array.isArray(rows) ? rows : []) {
            if (r?.id) deletedMatches.push({ id: String(r.id), company_name: String(r.company_name || "Customer") });
          }
        }
        const delRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&id=in.(${uuidIds.join(",")})`,
          { method: "DELETE", headers }
        );
        if (!delRes.ok) {
          return NextResponse.json({ ok: false, error: "Could not delete customers from database." }, { status: 500 });
        }
      }

      if (cleanTokens.length > 0) {
        const tokenIn = cleanTokens.map((t) => `"${t.replace(/"/g, "")}"`).join(",");
        const preTokRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&upload_token=in.(${encodeURIComponent(tokenIn)})&select=id,company_name`,
          { headers, cache: "no-store" }
        ).catch(() => null);
        if (preTokRes?.ok) {
          const rows = (await preTokRes.json().catch(() => [])) as Array<{ id?: string; company_name?: string }>;
          const seenIds = new Set(deletedMatches.map((m) => m.id));
          for (const r of Array.isArray(rows) ? rows : []) {
            if (r?.id && !seenIds.has(String(r.id))) {
              seenIds.add(String(r.id));
              deletedMatches.push({ id: String(r.id), company_name: String(r.company_name || "Customer") });
            }
          }
        }
        await fetch(
          `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&upload_token=in.(${encodeURIComponent(tokenIn)})`,
          { method: "DELETE", headers }
        );
      }

      const deletedCount = deletedMatches.length || uuidIds.length || cleanTokens.length;
      const actor = ctx.memberName ? `${ctx.memberName} (${ctx.memberEmail})` : ctx.memberEmail || session.email;
      const namesPreview = deletedMatches.slice(0, 4).map((m) => m.company_name).join(", ");
      const extraSuffix = deletedMatches.length > 4 ? ` + ${deletedMatches.length - 4} more` : "";
      await writeAuditEvent(
        { supabaseUrl, headers },
        {
          orgId,
          ...(deletedMatches.length === 1 ? { customerId: deletedMatches[0].id } : {}),
          actor,
          action: deletedCount === 1 ? "CUSTOMER_DELETED" : "CUSTOMERS_DELETED",
          details:
            deletedMatches.length > 0
              ? `Deleted ${deletedCount} customer record(s): ${namesPreview}${extraSuffix}.`
              : `Deleted ${deletedCount} customer record(s).`,
          outcome: "warning",
          metadata: { deletedCount, deletedIds: deletedMatches.map((m) => m.id) },
          ipAddress: clientIp,
          userAgent,
        },
        { skipCacheInvalidation: true }
      ).catch(() => {});

      const parentOrgId =
        ctx.org.branding?._isChildEntity === true && typeof ctx.org.branding?._parentOrgId === "string"
          ? ctx.org.branding._parentOrgId
          : "";
      await Promise.all([
        invalidateWorkspaceLoadCacheNow(orgId).catch(() => {}),
        ...(parentOrgId ? [invalidateWorkspaceLoadCacheNow(parentOrgId).catch(() => {})] : []),
      ]);
      return NextResponse.json({ ok: true, deleted_count: uuidIds.length || cleanTokens.length });
    }

    // 2B. CREATE CHILD ENTITY (CPA / Firm owner only)
    if (action === "create_child_entity") {
      if (!ctx.isOrgOwner || ctx.org.plan_tier !== "firm") {
        return NextResponse.json(
          { ok: false, error: "Multi-entity client workspaces require the CPA / Firm plan and owner access." },
          { status: 403 }
        );
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;

      const cleanName = (body.company_name || "").trim().slice(0, 120);
      if (!cleanName) {
        return NextResponse.json({ ok: false, error: "Enter a client or subsidiary entity name." }, { status: 400 });
      }
      const entityCode = (body.entity_code || "").trim().toUpperCase().slice(0, 32) || undefined;
      const ctxBranding =
        ctx.org.branding && typeof ctx.org.branding === "object"
          ? (ctx.org.branding as Record<string, unknown>)
          : {};
      const rootOrgId =
        ctxBranding._isChildEntity === true && typeof ctxBranding._parentOrgId === "string"
          ? ctxBranding._parentOrgId
          : ctx.org.id;

      const existingChildren = await listChildEntitiesForOwner({
        ...ctx.org,
        id: rootOrgId,
      });
      if (
        existingChildren.some(
          (c) => String(c.company_name || "").trim().toLowerCase() === cleanName.toLowerCase()
        )
      ) {
        return NextResponse.json(
          { ok: false, error: `An entity named "${cleanName}" already exists.` },
          { status: 409 }
        );
      }

      const ownerEmail = resolveOwnerEmail(ctx.org, session.email);
      const requestedReplyTo = (body.reply_to_email || "").trim().toLowerCase();
      const customChildReplyTo =
        requestedReplyTo &&
        /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(requestedReplyTo) &&
        requestedReplyTo !== ownerEmail
          ? requestedReplyTo
          : "";
      const insertRes = await fetch(`${supabaseUrl}/rest/v1/ecm_organizations`, {
        method: "POST",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify({
          owner_user_id: ctx.org.owner_user_id,
          company_name: cleanName,
          reply_to_email: ownerEmail,
          plan_tier: "firm",
          subscription_status: ctx.org.subscription_status || "active",
          branding: {
            _isChildEntity: true,
            _parentOrgId: rootOrgId,
            _ownerEmail: ownerEmail,
            ...(entityCode ? { _entityCode: entityCode } : {}),
            ...(customChildReplyTo ? { _replyToEmail: customChildReplyTo } : {}),
            ...(typeof ctxBranding._ownerFullName === "string" && ctxBranding._ownerFullName
              ? { _ownerFullName: ctxBranding._ownerFullName }
              : {}),
          },
        }),
      });
      if (!insertRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not create client entity in database." },
          { status: 500 }
        );
      }
      const insertedRows = (await insertRes.json().catch(() => [])) as Array<Record<string, unknown>>;
      const createdRow = Array.isArray(insertedRows) ? insertedRows[0] : null;
      if (!createdRow?.id) {
        return NextResponse.json(
          { ok: false, error: "Database did not return the created entity." },
          { status: 500 }
        );
      }

      const actor = ctx.memberName ? `${ctx.memberName} (${ctx.memberEmail})` : ctx.memberEmail || session.email;
      await writeAuditEvent(
        { supabaseUrl, headers },
        {
          orgId: rootOrgId,
          actor,
          action: "CHILD_ENTITY_CREATED",
          details: `Created client entity "${String(createdRow.company_name || cleanName)}"${entityCode ? ` (${entityCode})` : ""}.`,
          outcome: "success",
          metadata: { childOrgId: String(createdRow.id), entityCode: entityCode || null },
          ipAddress: clientIp,
          userAgent,
        },
        { skipCacheInvalidation: true }
      ).catch(() => {});

      await Promise.all([
        invalidateWorkspaceLoadCacheNow(rootOrgId).catch(() => {}),
        invalidateOrgContextByOrgId(rootOrgId).catch(() => {}),
        invalidateOrgContextCache(session.email).catch(() => {}),
        invalidateOrgContextCache(ownerEmail).catch(() => {}),
      ]);

      return NextResponse.json({
        ok: true,
        entity: {
          id: String(createdRow.id),
          email: ownerEmail,
          parentEmail: ownerEmail,
          entityCode,
          isPrimaryEntity: false,
          fullName:
            (typeof ctxBranding._ownerFullName === "string" && ctxBranding._ownerFullName) ||
            String(ctx.org.company_name || ownerEmail.split("@")[0]),
          companyName: String(createdRow.company_name || cleanName),
          replyToEmail: customChildReplyTo || ownerEmail,
          planTier: "firm",
          createdAt: String(createdRow.created_at || new Date().toISOString()),
          authMode: "supabase",
        },
      });
    }

    // 2C. DELETE CHILD ENTITY (CPA / Firm owner only)
    if (action === "delete_child_entity") {
      if (!ctx.isOrgOwner || ctx.org.plan_tier !== "firm") {
        return NextResponse.json(
          { ok: false, error: "Multi-entity deletion requires the CPA / Firm plan and owner access." },
          { status: 403 }
        );
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;

      const targetOrgId = (body.target_org_id || "").trim();
      if (!UUID_RE.test(targetOrgId)) {
        return NextResponse.json({ ok: false, error: "Invalid entity ID." }, { status: 400 });
      }
      const ctxBranding =
        ctx.org.branding && typeof ctx.org.branding === "object"
          ? (ctx.org.branding as Record<string, unknown>)
          : {};
      const rootOrgId =
        ctxBranding._isChildEntity === true && typeof ctxBranding._parentOrgId === "string"
          ? ctxBranding._parentOrgId
          : ctx.org.id;

      if (targetOrgId === rootOrgId) {
        return NextResponse.json(
          { ok: false, error: "Primary root workspace cannot be deleted." },
          { status: 400 }
        );
      }

      const targetRes = await fetch(
        `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(targetOrgId)}&select=id,company_name,branding&limit=1`,
        { headers, cache: "no-store" }
      );
      const targetRows = targetRes.ok ? await targetRes.json().catch(() => []) : [];
      const targetRow = Array.isArray(targetRows) ? (targetRows[0] as Record<string, unknown> | undefined) : undefined;
      if (!targetRow?.id) {
        return NextResponse.json({ ok: false, error: "Entity not found." }, { status: 404 });
      }
      const targetBranding =
        targetRow.branding && typeof targetRow.branding === "object"
          ? (targetRow.branding as Record<string, unknown>)
          : {};
      if (targetBranding._isChildEntity !== true || targetBranding._parentOrgId !== rootOrgId) {
        return NextResponse.json({ ok: false, error: "Access denied for this entity." }, { status: 403 });
      }

      const delRes = await fetch(
        `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(targetOrgId)}`,
        { method: "DELETE", headers }
      );
      if (!delRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not delete client entity from database." },
          { status: 500 }
        );
      }

      const actor = ctx.memberName ? `${ctx.memberName} (${ctx.memberEmail})` : ctx.memberEmail || session.email;
      const deletedName = String(targetRow.company_name || "Client Entity");
      await writeAuditEvent(
        { supabaseUrl, headers },
        {
          orgId: rootOrgId,
          actor,
          action: "CHILD_ENTITY_DELETED",
          details: `Deleted client entity "${deletedName}".`,
          outcome: "warning",
          metadata: { childOrgId: targetOrgId, companyName: deletedName },
          ipAddress: clientIp,
          userAgent,
        },
        { skipCacheInvalidation: true }
      ).catch(() => {});

      await Promise.all([
        invalidateWorkspaceLoadCacheNow(targetOrgId).catch(() => {}),
        invalidateWorkspaceLoadCacheNow(rootOrgId).catch(() => {}),
        invalidateOrgContextCache(session.email).catch(() => {}),
        invalidateOrgContextByOrgId(rootOrgId).catch(() => {}),
      ]);

      return NextResponse.json({ ok: true, deleted_org_id: targetOrgId });
    }

    // 3. LOAD WORKSPACE(S) FROM SUPABASE POSTGRESQL (WITH UPSTASH REDIS CACHE)
    if (action === "sync_workspace_load" || action === "list_user_workspaces") {
      const includeLogs = Boolean(body.include_logs);
      const loadSuffix = includeLogs ? "full" : "lite";
      const wsLoadCacheKey = `ecm:wsload:v1:${orgId}:${ctx.role}:${loadSuffix}`;
      const isFirmList = action === "list_user_workspaces" && ctx.isOrgOwner && ctx.org.plan_tier === "firm";
      const wsListCacheKey = `ecm:wslist:v1:${orgId}:${ctx.role}:${loadSuffix}`;

      if (isFirmList) {
        const cachedList = await redisGetJson<Array<Record<string, unknown>>>(wsListCacheKey);
        if (Array.isArray(cachedList) && cachedList.length > 0 && cachedList[0]?.org) {
          return NextResponse.json({
            ok: true,
            cached: true,
            workspace_json: cachedList[0],
            workspaces: cachedList,
            portal_submissions: [],
          });
        }
      } else {
        const cachedWs = await redisGetJson<Record<string, unknown>>(wsLoadCacheKey);
        if (cachedWs && typeof cachedWs === "object" && cachedWs.org) {
          return NextResponse.json({
            ok: true,
            cached: true,
            workspace_json: cachedWs,
            workspaces: [cachedWs],
            portal_submissions: [],
          });
        }
      }

      const { workspace, portalSubmissions } = await hydrateOrgWorkspace({
        supabaseUrl,
        headers,
        orgRow: ctx.org,
        role: ctx.role,
        memberEmail: ctx.memberEmail,
        memberName: ctx.memberName,
        includeLogs,
      });

      scheduleRedisSetJson(wsLoadCacheKey, workspace, 180);

      const workspaces = [workspace];
      if (isFirmList) {
        const childOrgs = await listChildEntitiesForOwner(ctx.org);
        const childResults = await Promise.all(
          childOrgs.map((child) =>
            hydrateOrgWorkspace({
              supabaseUrl,
              headers,
              orgRow: child,
              role: ctx.role,
              memberEmail: ctx.memberEmail,
              memberName: ctx.memberName,
              includeLogs: false,
            })
          )
        );
        for (const childHydrated of childResults) {
          workspaces.push(childHydrated.workspace);
        }
        scheduleRedisSetJson(wsListCacheKey, workspaces, 180);
      }

      return NextResponse.json({
        ok: true,
        workspace_json: workspace,
        workspaces,
        portal_submissions: portalSubmissions,
      });
    }

    // 4. LOAD EMAIL LOGS (WITH UPSTASH REDIS CACHE)
    if (action === "load_email_logs") {
      const cacheKey = `ecm:emaillogs:v1:${orgId}`;
      const cached = await redisGetJson<Array<Record<string, unknown>>>(cacheKey);
      if (Array.isArray(cached)) {
        return NextResponse.json({ ok: true, cached: true, emailLogs: cached });
      }
      const result = await fetchAllRestRows(
        `${supabaseUrl}/rest/v1/ecm_email_logs?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=sent_at.desc,id.desc`,
        headers
      );
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: "Could not load email logs." }, { status: 500 });
      }
      const emailLogs = result.rows.map(mapEmailLogRow);
      scheduleRedisSetJson(cacheKey, emailLogs, 180);
      return NextResponse.json({ ok: true, emailLogs });
    }

    // 5. LOAD AUDIT EVENTS (WITH UPSTASH REDIS CACHE)
    if (action === "load_audit_events") {
      if (!ctx.perms.canExportAudit) {
        return NextResponse.json(
          { ok: false, error: "Your role does not have permission to view the audit trail." },
          { status: 403 }
        );
      }
      const cacheKey = `ecm:auditevents:v1:${orgId}`;
      const cached = await redisGetJson<Array<Record<string, unknown>>>(cacheKey);
      if (Array.isArray(cached)) {
        return NextResponse.json({ ok: true, cached: true, auditEvents: cached });
      }
      const result = await fetchAllRestRows(
        `${supabaseUrl}/rest/v1/ecm_audit_events?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=created_at.desc,id.desc`,
        headers
      );
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: "Could not load audit events." }, { status: 500 });
      }
      const auditEvents = result.rows.map(mapAuditEventRow);
      scheduleRedisSetJson(cacheKey, auditEvents, 180);
      return NextResponse.json({ ok: true, auditEvents });
    }

    // 6. CREATE SIGNED STORAGE UPLOAD URL (PDF IMPORT / STATE PROOF / CERT / ORG LOGO)
    if (action === "create_storage_upload_url") {
      const purpose = body.upload_purpose || "pdf_import";
      const uploadPlanLimits =
        ECM_PLAN_LIMITS[(ctx.org.plan_tier as keyof typeof ECM_PLAN_LIMITS) || "starter"] ||
        ECM_PLAN_LIMITS.starter;
      if (purpose === "org_logo") {
        if (!ctx.perms.canManageTeam) {
          return NextResponse.json({ ok: false, error: "Only an administrator can upload an organization logo." }, { status: 403 });
        }
        if (!uploadPlanLimits.customBranding) {
          return NextResponse.json({ ok: false, error: "Custom logo upload requires a Growth or Firm plan." }, { status: 403 });
        }
      } else if (!ctx.perms.canManageCustomers && !ctx.perms.canReviewCerts) {
        return NextResponse.json({ ok: false, error: "Permission denied." }, { status: 403 });
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;
      if (purpose === "pdf_import" && !uploadPlanLimits.bulkImport) {
        return NextResponse.json(
          {
            ok: false,
            code: "bulk_import_requires_growth",
            error: "Bulk PDF certificate import unlocks on the Growth ($79/mo) or CPA / Firm plan.",
          },
          { status: 402 }
        );
      }

      const mime = (body.mime_type || "application/pdf").trim().toLowerCase();
      if (purpose === "org_logo") {
        const allowedLogoMimes = new Set(["image/png", "image/jpeg", "image/jpg", "image/gif", "image/webp"]);
        if (!allowedLogoMimes.has(mime)) {
          return NextResponse.json({ ok: false, error: "Please choose a PNG, JPG, GIF, or WebP logo image." }, { status: 415 });
        }
      } else if (!ALLOWED_UPLOAD_MIME_TYPES.includes(mime as (typeof ALLOWED_UPLOAD_MIME_TYPES)[number])) {
        return NextResponse.json({ ok: false, error: "Unsupported file type." }, { status: 415 });
      }
      const maxBytes =
        purpose === "org_logo"
          ? 512 * 1024
          : purpose === "pdf_import"
            ? PDF_IMPORT_MAX_BYTES
            : purpose === "state_proof"
              ? STATE_PROOF_MAX_BYTES
              : CERTIFICATE_MAX_BYTES;
      const sizeBytes = Number(body.file_size_bytes || 0);
      if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxBytes) {
        return NextResponse.json(
          {
            ok: false,
            error:
              purpose === "org_logo"
                ? "Logo exceeds maximum allowed size (512 KB)."
                : `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
          },
          { status: 413 }
        );
      }

      const safeName = sanitizeFilename(body.file_name || "upload.pdf");
      const storagePath = `org_${orgId}/${purpose}_${Date.now()}_${safeName}`;
      const signRes = await fetch(
        `${supabaseUrl}/storage/v1/object/upload/sign/ecm-certificates/${storagePath}`,
        {
          method: "POST",
          headers,
          body: JSON.stringify({}),
        }
      );
      const signData = (await signRes.json().catch(() => ({}))) as { url?: string; signedURL?: string };
      const rawUrl = signData?.url || signData?.signedURL || "";
      if (!signRes.ok || !rawUrl) {
        return NextResponse.json({ ok: false, error: "Could not create signed upload URL." }, { status: 500 });
      }
      const fullUploadUrl = rawUrl.startsWith("http")
        ? rawUrl
        : `${supabaseUrl}/storage/v1${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;

      return NextResponse.json({
        ok: true,
        upload_url: fullUploadUrl,
        storage_path: storagePath,
      });
    }

    // 7. EXTRACT CUSTOMER ROWS FROM PDF
    if (action === "extract_pdf_customers") {
      if (!ctx.perms.canManageCustomers) {
        return NextResponse.json({ ok: false, error: "Permission denied." }, { status: 403 });
      }
      const locked = requireUnlockedOrg(ctx.org);
      if (locked) return locked;

      let rawBase64 = "";
      const storagePath = body.storage_path?.trim();
      if (storagePath) {
        if (!storagePath.startsWith(`org_${orgId}/`)) {
          return NextResponse.json({ ok: false, error: "Invalid storage path." }, { status: 403 });
        }
        const dlRes = await fetch(
          `${supabaseUrl}/storage/v1/object/ecm-certificates/${storagePath}`,
          { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
        );
        if (!dlRes.ok) {
          return NextResponse.json({ ok: false, error: "Could not read uploaded PDF from storage." }, { status: 400 });
        }
        const buf = Buffer.from(await dlRes.arrayBuffer());
        if (sniffUploadMime(buf) !== "application/pdf") {
          return NextResponse.json({ ok: false, error: "Uploaded file is not a valid PDF." }, { status: 415 });
        }
        rawBase64 = buf.toString("base64");
        // Clean up temporary import PDF
        void fetch(`${supabaseUrl}/storage/v1/object/ecm-certificates/${storagePath}`, {
          method: "DELETE",
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
        }).catch(() => {});
      } else if (body.file_base64) {
        const m = body.file_base64.match(/^data:([^;]+);base64,([\s\S]+)$/);
        rawBase64 = (m ? m[2] : body.file_base64).replace(/\s+/g, "");
        const buf = Buffer.from(rawBase64, "base64");
        if (sniffUploadMime(buf) !== "application/pdf") {
          return NextResponse.json({ ok: false, error: "Uploaded file is not a valid PDF." }, { status: 415 });
        }
      } else {
        return NextResponse.json({ ok: false, error: "Missing PDF payload." }, { status: 400 });
      }

      let csvText = "";
      const { geminiKey } = resolveAiVisionKeys();
      if (geminiKey) {
        const prompt = `Extract every customer row from this PDF into clean CSV with exact header:
Company Name,Contact Name,Email,State,Customer ID,Tax Status
Rules:
- Output ONLY valid CSV lines (no markdown fences, no commentary).
- State must be 2-letter US state code when visible.
- Tax Status should be "exempt" unless marked taxable.`;
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(22000),
            body: JSON.stringify({
              contents: [
                {
                  role: "user",
                  parts: [
                    { text: prompt },
                    { inline_data: { mime_type: "application/pdf", data: rawBase64 } },
                  ],
                },
              ],
              generationConfig: { temperature: 0.1 },
            }),
          }
        ).catch(() => null);
        if (gRes && gRes.ok) {
          const gj = (await gRes.json().catch(() => ({}))) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          csvText = (gj.candidates?.[0]?.content?.parts?.[0]?.text || "")
            .replace(/^```csv\s*/i, "")
            .replace(/^```\s*/i, "")
            .replace(/```\s*$/i, "")
            .trim();
        }
      }

      if (!csvText) {
        const az = await extractTextWithAzureDocumentIntelligence({ rawBase64 });
        if (az.ok && az.content) {
          const lines = az.content
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean);
          const rows: string[] = ["Company Name,Contact Name,Email,State,Customer ID,Tax Status"];
          for (const line of lines) {
            const emailMatch = line.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
            if (!emailMatch) continue;
            const email = emailMatch[1].toLowerCase();
            const stateMatch = line.match(/\b([A-Z]{2})\b/);
            const state = stateMatch ? stateMatch[1] : "CA";
            const company = line
              .replace(emailMatch[0], "")
              .replace(/\b[A-Z]{2}\b/, "")
              .replace(/[,;|]+/g, " ")
              .trim()
              .slice(0, 80) || email.split("@")[0];
            rows.push(`"${company.replace(/"/g, '""')}",,"${email}",${state},,exempt`);
          }
          if (rows.length > 1) csvText = rows.join("\n");
        }
      }

      if (!csvText) {
        return NextResponse.json(
          { ok: false, error: "Could not extract customer rows from that PDF." },
          { status: 422 }
        );
      }

      return NextResponse.json({ ok: true, csvText });
    }

    // Intentionally omits requireUnlockedOrg so paused/expired trial accounts can still
    // download and view their existing exemption certificates.
    if (action === "get_certificate_file_url") {
      if (
        !ctx.perms.canExportAudit &&
        !ctx.perms.canReviewCerts &&
        !ctx.perms.canManageCustomers
      ) {
        return NextResponse.json({ ok: false, error: "Your role cannot access certificate files." }, { status: 403 });
      }
      const rawPath = (body.storage_path || "").trim();
      const cleanPath = rawPath.replace(/^storage:/, "").trim();
      if (
        !cleanPath ||
        cleanPath.includes("..") ||
        /[\\%?#]/.test(cleanPath) ||
        (!cleanPath.startsWith(`org_${orgId}/`) && !cleanPath.startsWith(`${orgId}/`))
      ) {
        return NextResponse.json({ ok: false, error: "Invalid certificate storage path." }, { status: 403 });
      }
      // Verify the storage path belongs to an active certificate or portal submission in this org
      const filePathIn = `"${cleanPath.replace(/"/g, "")}","storage:${cleanPath.replace(/"/g, "")}"`;
      const certOwnRes = await fetch(
        `${supabaseUrl}/rest/v1/ecm_certificates?org_id=eq.${encodeURIComponent(orgId)}&file_path=in.(${encodeURIComponent(filePathIn)})&select=id&limit=1`,
        { headers, cache: "no-store" }
      );
      const certOwnRows = certOwnRes.ok ? await certOwnRes.json().catch(() => []) : [];
      let isOwnedByOrg = Array.isArray(certOwnRows) && certOwnRows.length > 0;
      if (!isOwnedByOrg) {
        const subRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_portal_submissions?storage_path=eq.${encodeURIComponent(cleanPath)}&select=upload_token&limit=1`,
          { headers, cache: "no-store" }
        );
        const subRows = subRes.ok ? await subRes.json().catch(() => []) : [];
        const uploadToken = Array.isArray(subRows) && subRows[0]?.upload_token ? String(subRows[0].upload_token) : "";
        if (uploadToken) {
          const custRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&upload_token=eq.${encodeURIComponent(uploadToken)}&select=id&limit=1`,
            { headers, cache: "no-store" }
          );
          const custRows = custRes.ok ? await custRes.json().catch(() => []) : [];
          isOwnedByOrg = Array.isArray(custRows) && custRows.length > 0;
        }
      }
      if (!isOwnedByOrg) {
        return NextResponse.json({ ok: false, error: "Certificate file not found in this organization." }, { status: 403 });
      }
      const signedUrl = await signCertificateStoragePath(supabaseUrl, headers, cleanPath);
      if (!signedUrl) {
        return NextResponse.json({ ok: false, error: "Could not generate PDF preview link." }, { status: 404 });
      }
      return NextResponse.json({ ok: true, file_url: signedUrl, url: signedUrl });
    }

    // Intentionally omits requireUnlockedOrg so paused/expired trial accounts can still
    // export their existing audit packets and record the export in the audit trail.
    if (action === "log_audit_export") {
      if (!ctx.perms.canExportAudit) {
        return NextResponse.json(
          { ok: false, error: "Your role cannot export audit packages." },
          { status: 403 }
        );
      }
      const rawScope = String(body.export_scope || "ALL").trim().toUpperCase();
      const scope = rawScope === "ALL" || /^[A-Z]{2}$/.test(rawScope) ? rawScope : "ALL";
      const certCount = Math.max(0, Math.floor(Number(body.cert_count || 0) || 0));
      const fileCount = Math.max(0, Math.floor(Number(body.file_count || 0) || 0));
      const actor = ctx.memberName ? `${ctx.memberName} (${ctx.memberEmail})` : ctx.memberEmail || session.email;
      await writeAuditEvent(
        { supabaseUrl, headers },
        {
          orgId,
          actor,
          action: "EXPORT_AUDIT_ZIP",
          details: `Exported ${scope === "ALL" ? "full workspace" : `${scope} state`} audit ZIP package (${certCount} certificate${certCount === 1 ? "" : "s"}, ${fileCount} attached file${fileCount === 1 ? "" : "s"}).`,
          outcome: "success",
          metadata: { scope, certCount, fileCount },
          ipAddress: clientIp,
          userAgent,
        }
      ).catch(() => {});
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ ok: false, error: "Invalid or unsupported action." }, { status: 400 });
  } catch (err) {
    console.error("[validate-certificate] Unexpected error:", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error." },
      { status: 500 }
    );
  }
}
