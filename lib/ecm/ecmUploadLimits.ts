/**
 * Single source of truth for what may be stored in the private `ecm-certificates` bucket.
 * Imported by both the browser (pre-flight checks) and the server (authoritative checks), and
 * mirrored by the bucket-level limits in supabase/schema.sql.
 */

export const ALLOWED_UPLOAD_MIME_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
export type AllowedUploadMime = (typeof ALLOWED_UPLOAD_MIME_TYPES)[number];

const MB = 1024 * 1024;
/** Customer list PDF used by "import customers from PDF" (deleted right after extraction). */
export const PDF_IMPORT_MAX_BYTES = 12 * MB;
/** A certificate file uploaded directly to storage. */
export const CERTIFICATE_MAX_BYTES = 10 * MB;
/** State verification proof (screenshot / PDF) attached to a certificate. */
export const STATE_PROOF_MAX_BYTES = 6 * MB;
/** Hard ceiling enforced by the storage bucket itself; keep equal to the largest limit above. */
export const STORAGE_BUCKET_MAX_BYTES = PDF_IMPORT_MAX_BYTES;

/**
 * Support-chat attachments travel inside the JSON request as base64 (about 33% larger than the
 * file). Hosting rejects request bodies above 4.5 MB, so one message may carry 3 MB of files in
 * total: roughly 4 MB once encoded, leaving room for the message itself.
 */
export const SUPPORT_ATTACHMENT_MAX_BYTES = 3 * MB;
export const SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES = 3 * MB;
export const SUPPORT_ATTACHMENTS_MAX_COUNT = 4;

/** Temporary import files older than this are removed by the daily maintenance run. */
export const TEMP_UPLOAD_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Buyer portal upload links expire 90 days after the last customer/link update. */
export const PORTAL_TOKEN_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export function isPortalTokenExpired(row: {
  status?: unknown;
  updated_at?: unknown;
  created_at?: unknown;
}): boolean {
  const referenceIso = String(row.updated_at || row.created_at || "");
  const referenceMs = referenceIso ? Date.parse(referenceIso) : NaN;
  const status = String(row.status || "");
  const isOpenRequest =
    status === "missing" ||
    status === "needs_fix" ||
    status === "expired" ||
    status === "expiring_soon";
  return isOpenRequest && Number.isFinite(referenceMs) && Date.now() - referenceMs > PORTAL_TOKEN_MAX_AGE_MS;
}

/**
 * Identifies a file by its leading bytes ("magic number") instead of trusting its name or the
 * type reported by the browser. Returns null for anything that is not PDF / PNG / JPEG / WebP.
 */
export function sniffUploadMime(bytes: Uint8Array): AllowedUploadMime | null {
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
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && // "RIFF"
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 // "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}
