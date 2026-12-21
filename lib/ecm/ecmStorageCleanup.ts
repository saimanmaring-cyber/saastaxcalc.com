import { TEMP_UPLOAD_MAX_AGE_MS } from "@/lib/ecm/ecmUploadLimits";

const BUCKET = "ecm-certificates";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_OBJECT_NAME_RE = /^[a-zA-Z0-9._-]{1,200}$/;

/**
 * Removes temporary "import customers from PDF" uploads that were never processed
 * (for example the browser tab was closed between the upload and the import).
 *
 * Processed imports are deleted immediately by the import itself; this is the safety net, run
 * from the daily maintenance job. Only objects directly inside `<orgId>/tmp-imports/` that are
 * older than the retention window are touched. Returns the number of files removed.
 * Never throws: storage housekeeping must not fail the job that calls it.
 */
export async function sweepStaleTempImports(params: {
  supabaseUrl: string;
  serviceKey: string;
  orgId: string;
  nowMs?: number;
  maxAgeMs?: number;
}): Promise<number> {
  const { supabaseUrl, serviceKey, orgId } = params;
  if (!supabaseUrl || !serviceKey || !UUID_RE.test(orgId)) return 0;
  const cutoffMs = (params.nowMs ?? Date.now()) - (params.maxAgeMs ?? TEMP_UPLOAD_MAX_AGE_MS);
  const folder = `${orgId}/tmp-imports`;
  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };

  try {
    const listRes = await fetch(`${supabaseUrl}/storage/v1/object/list/${BUCKET}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ prefix: folder, limit: 100, offset: 0, sortBy: { column: "created_at", order: "asc" } }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!listRes.ok) return 0;
    const entries = (await listRes.json().catch(() => [])) as Array<{
      name?: string;
      id?: string | null;
      created_at?: string | null;
    }>;
    if (!Array.isArray(entries)) return 0;

    const stale = entries
      .filter((entry) => {
        if (!entry?.id || typeof entry.name !== "string" || !SAFE_OBJECT_NAME_RE.test(entry.name)) return false;
        const createdMs = entry.created_at ? Date.parse(entry.created_at) : NaN;
        return Number.isFinite(createdMs) && createdMs < cutoffMs;
      })
      .map((entry) => `${folder}/${entry.name}`);
    if (stale.length === 0) return 0;

    const delRes = await fetch(`${supabaseUrl}/storage/v1/object/${BUCKET}`, {
      method: "DELETE",
      headers,
      body: JSON.stringify({ prefixes: stale }),
      signal: AbortSignal.timeout(8000),
    });
    return delRes.ok ? stale.length : 0;
  } catch {
    return 0;
  }
}
