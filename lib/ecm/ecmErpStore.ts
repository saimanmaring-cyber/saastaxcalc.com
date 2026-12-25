import crypto from "crypto";
import dns from "dns/promises";
import net from "net";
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

const ERP_SECRET_PREFIX = "enc:v1:";

function getErpEncryptionKey(): Buffer {
  const raw = (
    process.env.ECM_ERP_ENCRYPTION_KEY ||
    process.env.ECM_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  )
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Missing server encryption key in production environment.");
    }
    return crypto.createHash("sha256").update("saastaxcalc-local-dev-secret:ecm-erp-v1").digest();
  }
  return crypto.createHash("sha256").update(`${raw}:ecm-erp-v1`).digest();
}

function encryptErpSecret(plaintext: string | null | undefined): string | null | undefined {
  if (plaintext === undefined) return undefined;
  if (plaintext === null || plaintext === "") return plaintext;
  if (plaintext.startsWith(ERP_SECRET_PREFIX)) return plaintext;
  const key = getErpEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ERP_SECRET_PREFIX}${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

function decryptErpSecret(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (!stored.startsWith(ERP_SECRET_PREFIX)) {
    // Legacy plaintext value stored prior to encryption-at-rest rollout
    return stored;
  }
  const body = stored.slice(ERP_SECRET_PREFIX.length);
  const parts = body.split(".");
  if (parts.length !== 3) return null;
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const key = getErpEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

function decryptErpRow(row: ErpConnectionRow): ErpConnectionRow {
  return {
    ...row,
    access_token: decryptErpSecret(row.access_token),
    refresh_token: decryptErpSecret(row.refresh_token),
    webhook_secret: decryptErpSecret(row.webhook_secret),
  };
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
  return Array.isArray(rows) ? rows.map(decryptErpRow) : [];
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
  return Array.isArray(rows) && rows[0] ? decryptErpRow(rows[0]) : null;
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
  return Array.isArray(rows) && rows[0] ? decryptErpRow(rows[0]) : null;
}

export async function upsertErpConnection(
  orgId: string,
  provider: ErpProvider,
  patch: Partial<Omit<ErpConnectionRow, "id" | "org_id" | "provider" | "created_at">>
): Promise<boolean> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return false;
  const safePatch: Partial<Omit<ErpConnectionRow, "id" | "org_id" | "provider" | "created_at">> = {
    ...patch,
  };
  if ("access_token" in safePatch) {
    safePatch.access_token = encryptErpSecret(safePatch.access_token) ?? null;
  }
  if ("refresh_token" in safePatch) {
    safePatch.refresh_token = encryptErpSecret(safePatch.refresh_token) ?? null;
  }
  if ("webhook_secret" in safePatch) {
    safePatch.webhook_secret = encryptErpSecret(safePatch.webhook_secret) ?? null;
  }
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
        ...safePatch,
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

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b, c] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved
  return false;
}

function isBlockedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().split("%")[0];
  if (normalized === "::" || normalized === "::1") return true;
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) return isBlockedIpv4(mapped);
    return true;
  }
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // fc00::/7
  if (/^fe[89ab]/i.test(normalized)) return true; // fe80::/10 link-local
  if (normalized.startsWith("ff")) return true; // ff00::/8 multicast
  if (normalized.startsWith("2001:db8:")) return true; // documentation
  return false;
}

function isBlockedIpAddress(ip: string): boolean {
  const kind = net.isIP(ip);
  if (kind === 4) return isBlockedIpv4(ip);
  if (kind === 6) return isBlockedIpv6(ip);
  return true;
}

export async function validateSafeWebhookUrl(
  rawUrl: string
): Promise<{ ok: true; url: URL } | { ok: false; error: string }> {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Webhook URL is not a valid URL." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, error: "Webhook URL must use https://." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "Webhook URL must not include embedded credentials." };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !host ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata" ||
    host === "metadata.google.internal"
  ) {
    return { ok: false, error: "Webhook host is not allowed." };
  }

  const bareHost = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  if (net.isIP(bareHost)) {
    if (isBlockedIpAddress(bareHost)) {
      return { ok: false, error: "Webhook URL cannot target private or internal IP addresses." };
    }
    return { ok: true, url: parsed };
  }

  try {
    const records = await dns.lookup(bareHost, { all: true, verbatim: true });
    if (!records.length) {
      return { ok: false, error: "Webhook hostname could not be resolved." };
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        return { ok: false, error: "Webhook URL cannot resolve to a private or internal network." };
      }
    }
  } catch {
    return { ok: false, error: "Webhook hostname could not be resolved." };
  }

  return { ok: true, url: parsed };
}

export async function dispatchErpWebhook(params: {
  orgId: string;
  eventType: string;
  data: Record<string, unknown>;
}): Promise<{ delivered: boolean; status?: number; error?: string }> {
  const conn = await getErpConnection(params.orgId, "api_webhook");
  if (!conn?.webhook_url) {
    return { delivered: false, error: "No HTTPS webhook URL configured." };
  }

  const checked = await validateSafeWebhookUrl(conn.webhook_url);
  if (!checked.ok) {
    return { delivered: false, error: checked.error };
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
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(checked.url.toString(), {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(sig ? { "x-saastaxcalc-signature": `sha256=${sig}` } : {}),
      },
      body: payload,
      signal: controller.signal,
    });
    return { delivered: res.ok, status: res.status };
  } catch {
    return {
      delivered: false,
      error: "Webhook delivery failed (endpoint unreachable, timed out, or attempted a redirect).",
    };
  } finally {
    clearTimeout(timer);
  }
}
