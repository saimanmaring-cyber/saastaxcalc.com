/**
 * Optimistic compare-and-swap (CAS) writer for `ecm_organizations.branding`.
 *
 * `branding` is one JSON document shared by many independent features (team invites, password
 * reset codes, support threads, AI scan counters, auditor links, scheduled follow-ups, billing
 * flags, workspace settings…). Reading it, changing one key and PATCHing the whole object back
 * silently discards whatever another request wrote in between.
 *
 * Every writer therefore goes through this helper: it re-reads the latest document, applies the
 * caller's `mutate` to that fresh copy and only commits if nobody else wrote in the meantime
 * (guarded by the monotonically increasing `_rev` counter). On a conflict it re-reads and
 * re-applies the mutation, so `mutate` must be a pure function of the document it is given.
 *
 * Rules for callers:
 *  - Put ONLY the change you intend inside `mutate` (set / delete specific keys on `current`).
 *    Never close over a branding object read earlier in the request and return that.
 *  - Return `null` from `mutate` to skip the write (nothing to change).
 *  - Use `extraColumns` when other columns must change in the same atomic statement.
 */

export type OrgBranding = Record<string, unknown>;

export interface AtomicBrandingPatchResult {
  ok: boolean;
  /** The branding document that was committed (or the current one when `mutate` returned null). */
  branding?: OrgBranding;
  /** HTTP status of the failing PostgREST call, when the write failed for a non-conflict reason. */
  status?: number;
  /** True when every attempt lost the race to a concurrent writer. */
  conflict?: boolean;
}

const DEFAULT_MAX_ATTEMPTS = 6;

function backoffMs(attempt: number): number {
  // Small jittered backoff so competing writers do not retry in lock-step
  return Math.min(250, 15 * 2 ** attempt) + Math.floor(Math.random() * 25);
}

export async function atomicPatchOrgBranding(params: {
  supabaseUrl: string;
  serviceKey: string;
  orgId: string;
  mutate: (current: OrgBranding) => OrgBranding | null;
  /** Other `ecm_organizations` columns to write in the same atomic PATCH. */
  extraColumns?: Record<string, unknown> | ((nextBranding: OrgBranding) => Record<string, unknown>);
  maxRetries?: number;
}): Promise<AtomicBrandingPatchResult> {
  const { supabaseUrl, serviceKey, orgId, mutate, extraColumns } = params;
  const maxAttempts = Math.max(1, params.maxRetries ?? DEFAULT_MAX_ATTEMPTS);
  const baseHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
  const orgFilter = `id=eq.${encodeURIComponent(orgId)}`;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let readRes: Response;
    try {
      readRes = await fetch(`${supabaseUrl}/rest/v1/ecm_organizations?${orgFilter}&select=branding&limit=1`, {
        headers: baseHeaders,
        cache: "no-store",
      });
    } catch {
      return { ok: false };
    }
    if (!readRes.ok) return { ok: false, status: readRes.status };
    const rows = (await readRes.json().catch(() => [])) as Array<{ branding?: unknown }>;
    if (!Array.isArray(rows) || rows.length === 0) return { ok: false, status: 404 };

    const current: OrgBranding =
      rows[0]?.branding && typeof rows[0].branding === "object" && !Array.isArray(rows[0].branding)
        ? { ...(rows[0].branding as OrgBranding) }
        : {};
    const prevRev = typeof current._rev === "number" && Number.isFinite(current._rev) ? current._rev : null;

    const mutated = mutate({ ...current });
    if (mutated === null) {
      return { ok: true, branding: current };
    }

    const nextBranding: OrgBranding = { ...mutated, _rev: (prevRev ?? 0) + 1 };
    const extra = typeof extraColumns === "function" ? extraColumns(nextBranding) : extraColumns || {};
    const body = JSON.stringify({ ...extra, branding: nextBranding });

    // Commit only if the document is still at the revision we read
    const revFilter =
      prevRev === null ? "branding->>_rev=is.null" : `branding->>_rev=eq.${encodeURIComponent(String(prevRev))}`;

    let patchRes: Response;
    try {
      patchRes = await fetch(`${supabaseUrl}/rest/v1/ecm_organizations?${orgFilter}&${revFilter}&select=id`, {
        method: "PATCH",
        headers: { ...baseHeaders, Prefer: "return=representation" },
        body,
      });
    } catch {
      return { ok: false };
    }

    if (!patchRes.ok) {
      const lastAttempt = attempt === maxAttempts - 1;
      if (!lastAttempt) {
        // Transient failure (or a deployment whose PostgREST rejects the JSON filter): try again
        await new Promise((resolve) => setTimeout(resolve, backoffMs(attempt)));
        continue;
      }
      // A rejected CAS filter is not permission to write without the guard.
      // Failing closed prevents concurrent changes to billing, security and support data from being lost.
      return { ok: false, status: patchRes.status };
    }

    const updatedRows = (await patchRes.json().catch(() => [])) as unknown[];
    if (Array.isArray(updatedRows) && updatedRows.length > 0) {
      return { ok: true, branding: nextBranding };
    }
    // 0 rows matched: a concurrent write bumped _rev. Re-read and re-apply on the fresh document.
    if (attempt < maxAttempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, backoffMs(attempt)));
    }
  }

  return { ok: false, conflict: true };
}

/** Returns a shallow copy of a nested object stored under `key`, or an empty object. */
export function cloneBrandingMap<T = unknown>(branding: OrgBranding, key: string): Record<string, T> {
  const value = branding[key];
  return value && typeof value === "object" && !Array.isArray(value) ? { ...(value as Record<string, T>) } : {};
}
