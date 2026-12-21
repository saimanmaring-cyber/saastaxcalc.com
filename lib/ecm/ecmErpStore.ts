import crypto from "crypto";
import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";
import { EcmCertificate, EcmCustomer, EcmCustomerStatus, EcmExemptionType, EcmFormFamily, ValidationIssue } from "@/lib/ecm/ecmTypes";

function mapDbCertRow(cr: Record<string, unknown>, customerId: string, companyName: string, fallbackState: string): EcmCertificate {
  return {
    id: String(cr.id || ""),
    customerId,
    fileName: String(cr.file_name || ""),
    mimeType: String(cr.mime_type || "application/pdf"),
    fileSizeBytes: Number(cr.file_size_bytes || 0),
    filePath: cr.file_path ? String(cr.file_path) : undefined,
    storagePath: cr.file_path ? String(cr.file_path) : undefined,
    hasStoredFile: Boolean(cr.file_path),
    formNumber: String(cr.form_number || "Certificate"),
    formFamily: (cr.form_family as EcmFormFamily) || undefined,
    exemptionType: (cr.exemption_type as EcmExemptionType) || undefined,
    buyerLegalName: String(cr.buyer_legal_name || companyName || ""),
    stateCode: String(cr.state_code || fallbackState || "CA"),
    coveredStates: Array.isArray(cr.covered_states) ? (cr.covered_states as string[]) : undefined,
    taxId: String(cr.tax_id || ""),
    hasSignature: Boolean(cr.has_signature),
    signedDate: String(cr.signed_date || ""),
    expirationDate: String(cr.expiration_date || ""),
    validationScore: Number(cr.validation_score || 0),
    validationIssues: Array.isArray(cr.validation_issues) ? (cr.validation_issues as ValidationIssue[]) : [],
    reviewStatus: (cr.review_status as EcmCertificate["reviewStatus"]) || "pending_review",
    reviewerNotes: cr.reviewer_notes ? String(cr.reviewer_notes) : undefined,
    reviewedAt: cr.reviewed_at ? String(cr.reviewed_at) : undefined,
    uploadedAt: String(cr.uploaded_at || new Date().toISOString()),
  };
}

export function mapDbRowToEcmCustomer(r: Record<string, unknown>): EcmCustomer {
  const customerId = String(r.id || "");
  const companyName = String(r.company_name || "");
  const stateCode = String(r.state_code || "CA").trim().toUpperCase();
  const additionalStates = Array.isArray(r.additional_states)
    ? (r.additional_states as string[]).map((s) => String(s || "").trim().toUpperCase()).filter(Boolean)
    : undefined;

  const rawCerts = Array.isArray(r.ecm_certificates)
    ? (r.ecm_certificates as Array<Record<string, unknown>>).sort(
        (a, b) => Date.parse(String(b.uploaded_at || 0)) - Date.parse(String(a.uploaded_at || 0))
      )
    : [];
  const certificates = rawCerts.map((cr) => mapDbCertRow(cr, customerId, companyName, stateCode));

  return {
    id: customerId,
    customerCode: r.customer_code ? String(r.customer_code) : undefined,
    companyName,
    contactName: String(r.contact_name || ""),
    contactEmail: String(r.contact_email || ""),
    exemptionType: (r.exemption_type as EcmExemptionType) || "resale",
    stateCode,
    additionalStates: additionalStates && additionalStates.length > 0 ? additionalStates : undefined,
    expectedForm: String(r.expected_form || "State Exemption Certificate"),
    uploadToken: String(r.upload_token || ""),
    status: (r.status as EcmCustomerStatus) || "missing",
    certificates,
    certificate: certificates[0],
    createdAt: String(r.created_at || new Date().toISOString()),
    updatedAt: String(r.updated_at || new Date().toISOString()),
  };
}

export type ErpProvider = "quickbooks" | "api_webhook" | "netsuite" | "sap" | "tally";

export interface ErpConnectionRow {
  id: string;
  org_id: string;
  provider: ErpProvider;
  status: string;
  realm_id: string | null;
  company_name: string | null;
  access_token: string | null;
  refresh_token: string | null;
  token_expires_at: string | null;
  api_key_hash: string | null;
  api_key_prefix: string | null;
  webhook_url: string | null;
  webhook_secret: string | null;
  last_synced_at: string | null;
  last_sync_summary: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface ErpSyncLogRow {
  id: string;
  org_id: string;
  provider: string;
  direction: string;
  status: string;
  customers_pulled: number;
  customers_pushed: number;
  flagged_count: number;
  summary: string;
  details: Record<string, unknown> | null;
  created_at: string;
}

export async function listErpConnections(orgId: string): Promise<ErpConnectionRow[]> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return [];
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_erp_connections?org_id=eq.${encodeURIComponent(orgId)}&select=*`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!res.ok) return [];
  const rows = (await res.json().catch(() => [])) as ErpConnectionRow[];
  return Array.isArray(rows) ? rows : [];
}

export async function getErpConnection(
  orgId: string,
  provider: ErpProvider
): Promise<ErpConnectionRow | null> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_erp_connections?org_id=eq.${encodeURIComponent(orgId)}&provider=eq.${encodeURIComponent(provider)}&select=*&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => [])) as ErpConnectionRow[];
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

export async function findErpConnectionByApiKeyHash(
  keyHash: string
): Promise<ErpConnectionRow | null> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_erp_connections?api_key_hash=eq.${encodeURIComponent(keyHash)}&provider=eq.api_webhook&select=*&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => [])) as ErpConnectionRow[];
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

export async function upsertErpConnection(
  orgId: string,
  provider: ErpProvider,
  patch: Partial<Omit<ErpConnectionRow, "id" | "org_id" | "provider" | "created_at">>
): Promise<boolean> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return false;
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_erp_connections?on_conflict=org_id,provider`,
    {
      method: "POST",
      headers: {
        ...cfg.headers,
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        org_id: orgId,
        provider,
        ...patch,
        updated_at: new Date().toISOString(),
      }),
    }
  );
  return res.ok;
}

export async function listErpSyncLogs(orgId: string, limit = 12): Promise<ErpSyncLogRow[]> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return [];
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_erp_sync_logs?org_id=eq.${encodeURIComponent(orgId)}&order=created_at.desc&limit=${limit}&select=*`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!res.ok) return [];
  const rows = (await res.json().catch(() => [])) as ErpSyncLogRow[];
  return Array.isArray(rows) ? rows : [];
}

export async function insertErpSyncLog(entry: {
  orgId: string;
  provider: string;
  direction: string;
  status: string;
  customersPulled: number;
  customersPushed: number;
  flaggedCount: number;
  summary: string;
  details?: Record<string, unknown>;
}): Promise<boolean> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return false;
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_erp_sync_logs`, {
    method: "POST",
    headers: cfg.headers,
    body: JSON.stringify({
      org_id: entry.orgId,
      provider: entry.provider,
      direction: entry.direction,
      status: entry.status,
      customers_pulled: entry.customersPulled,
      customers_pushed: entry.customersPushed,
      flagged_count: entry.flaggedCount,
      summary: entry.summary,
      details: entry.details || {},
    }),
  });
  return res.ok;
}

export async function dispatchErpWebhook(params: {
  orgId: string;
  eventType: string;
  data: Record<string, unknown>;
}): Promise<{ delivered: boolean; status?: number; error?: string }> {
  const conn = await getErpConnection(params.orgId, "api_webhook");
  if (!conn?.webhook_url || !/^https:\/\/.+/i.test(conn.webhook_url)) {
    return { delivered: false, error: "No HTTPS webhook URL configured." };
  }
  const payload = JSON.stringify({
    event: params.eventType,
    orgId: params.orgId,
    timestamp: new Date().toISOString(),
    data: params.data,
  });
  const sig = conn.webhook_secret
    ? crypto.createHmac("sha256", conn.webhook_secret).update(payload).digest("hex")
    : "";
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(conn.webhook_url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(sig ? { "x-saastaxcalc-signature": `sha256=${sig}` } : {}),
      },
      body: payload,
      signal: controller.signal,
    });
    clearTimeout(timer);
    return { delivered: res.ok, status: res.status };
  } catch (err) {
    return {
      delivered: false,
      error: err instanceof Error ? err.message : "Webhook delivery failed.",
    };
  }
}
