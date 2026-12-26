import crypto from "crypto";
import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";
import type { SupportAttachment, SupportThreadState } from "@/lib/ecm/ecmSupportTypes";

/**
 * Uploads a validated support attachment directly to Supabase Storage so
 * branding._supportTickets never stores multi-megabyte inline base64 strings.
 */
export async function uploadSupportAttachmentToStorage(
  orgId: string,
  fileName: string,
  mimeType: string,
  bytes: Buffer
): Promise<string | null> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg || !orgId || !bytes.length) return null;
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 90) || "attachment";
  const storagePath = `${orgId}/support-attachments/${Date.now()}_${crypto.randomBytes(4).toString("hex")}_${safeName}`;
  try {
    const res = await fetch(
      `${cfg.supabaseUrl}/storage/v1/object/ecm-certificates/${storagePath}`,
      {
        method: "POST",
        headers: {
          apikey: cfg.serviceKey,
          Authorization: `Bearer ${cfg.serviceKey}`,
          "Content-Type": mimeType,
          "x-upsert": "true",
        },
        body: new Uint8Array(bytes),
        signal: AbortSignal.timeout(10000),
      }
    );
    if (!res.ok) return null;
    return `storage:${storagePath}`;
  } catch {
    return null;
  }
}

async function signStoragePath(
  supabaseUrl: string,
  headers: Record<string, string>,
  storagePath: string
): Promise<string | null> {
  const objectPath = storagePath.replace(/^storage:/, "");
  if (!objectPath || objectPath.includes("..")) return null;
  try {
    const res = await fetch(
      `${supabaseUrl}/storage/v1/object/sign/ecm-certificates/${objectPath}`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ expiresIn: 3600 }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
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

/**
 * Hydrates `storage:...` support attachments with short-lived signed URLs for UI rendering
 * without mutating or bloating the stored branding._supportTickets JSON in Postgres/Redis.
 */
export async function hydrateSupportThreadsAttachments<T extends SupportThreadState>(
  threads: T[]
): Promise<T[]> {
  if (!Array.isArray(threads) || threads.length === 0) return threads;
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return threads;

  const uniquePaths = new Set<string>();
  for (const t of threads) {
    for (const m of t.messages || []) {
      for (const a of m.attachments || []) {
        if (a.storagePath && a.storagePath.startsWith("storage:")) {
          uniquePaths.add(a.storagePath);
        }
      }
    }
  }
  if (uniquePaths.size === 0) return threads;

  const signedMap = new Map<string, string>();
  await Promise.all(
    Array.from(uniquePaths).map(async (sp) => {
      const url = await signStoragePath(cfg.supabaseUrl, cfg.headers, sp);
      if (url) signedMap.set(sp, url);
    })
  );

  return threads.map((t) => ({
    ...t,
    messages: (t.messages || []).map((m) => {
      if (!m.attachments || m.attachments.length === 0) return m;
      const hydratedAtts: SupportAttachment[] = m.attachments.map((a) => {
        if (a.storagePath && signedMap.has(a.storagePath)) {
          return { ...a, dataUrl: signedMap.get(a.storagePath)! };
        }
        return a;
      });
      return { ...m, attachments: hydratedAtts };
    }),
  }));
}
