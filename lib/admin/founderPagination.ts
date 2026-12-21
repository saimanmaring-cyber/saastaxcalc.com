/**
 * Shared pagination helpers for Founder Desk Supabase PostgREST queries.
 *
 * Supabase Cloud caps single PostgREST responses at 1,000 rows by default
 * (db-max-rows). Paginating in 1,000-row slices with `Prefer: count=exact`
 * ensures KPIs, revenue totals, and counts never silently truncate at 1,000
 * rows, and surfaces an explicit warning if the safety ceiling is ever reached.
 */

export const SUPABASE_PAGE_SIZE = 1000;
export const DEFAULT_MAX_PAGES = 50; // Up to 50,000 rows per table

export interface PaginatedFetchResult<T> {
  rows: T[];
  totalCount: number;
  truncated: boolean;
}

export interface SinglePageFetchResult<T> {
  ok: boolean;
  status?: number;
  rows: T[];
  totalCount: number | null;
}

/**
 * Parses a PostgREST `Content-Range` header (e.g. "0-999/2450" or "0-0/1" or "* /0")
 * and returns the exact total row count if present.
 */
export function parseContentRangeTotal(header: string | null): number | null {
  if (!header) return null;
  const slashIdx = header.lastIndexOf("/");
  if (slashIdx === -1) return null;
  const rawTotal = header.slice(slashIdx + 1).trim();
  if (!rawTotal || rawTotal === "*") return null;
  const parsed = Number(rawTotal);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * Fetches a single page from a Supabase PostgREST endpoint using limit/offset
 * and requests exact row counts via `Prefer: count=exact`.
 */
export async function fetchSupabasePage<T = Record<string, unknown>>(params: {
  baseUrl: string;
  headers: Record<string, string>;
  limit: number;
  offset: number;
  label?: string;
  warnings?: string[];
}): Promise<SinglePageFetchResult<T>> {
  const safeLimit = Math.max(1, Math.min(SUPABASE_PAGE_SIZE, Math.floor(params.limit)));
  const safeOffset = Math.max(0, Math.floor(params.offset));
  const sep = params.baseUrl.includes("?") ? "&" : "?";
  const url = `${params.baseUrl}${sep}limit=${safeLimit}&offset=${safeOffset}`;

  try {
    const res = await fetch(url, {
      headers: {
        ...params.headers,
        Prefer: "count=exact",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      if (params.warnings && params.label) {
        params.warnings.push(`${params.label} failed (HTTP ${res.status})`);
      }
      return { ok: false, status: res.status, rows: [], totalCount: null };
    }
    const json = await res.json();
    const rows = Array.isArray(json) ? (json as T[]) : [];
    const totalCount = parseContentRangeTotal(res.headers.get("content-range"));
    return { ok: true, status: res.status, rows, totalCount };
  } catch (err) {
    if (params.warnings && params.label) {
      params.warnings.push(
        `${params.label} error: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    return { ok: false, rows: [], totalCount: null };
  }
}

/**
 * Fetches all rows from a Supabase PostgREST query across multiple 1,000-row
 * pages so KPIs and lists are never silently capped by PostgREST's 1,000-row
 * default limit. Records an explicit warning if `maxPages` is ever reached.
 */
export async function fetchAllSupabaseRows<T = Record<string, unknown>>(params: {
  baseUrl: string;
  headers: Record<string, string>;
  label: string;
  warnings?: string[];
  pageSize?: number;
  maxPages?: number;
}): Promise<PaginatedFetchResult<T>> {
  const pageSize = Math.max(1, Math.min(SUPABASE_PAGE_SIZE, params.pageSize ?? SUPABASE_PAGE_SIZE));
  const maxPages = Math.max(1, params.maxPages ?? DEFAULT_MAX_PAGES);
  const all: T[] = [];
  let knownTotal: number | null = null;
  let truncated = false;

  for (let page = 0; page < maxPages; page++) {
    const offset = page * pageSize;
    const res = await fetchSupabasePage<T>({
      baseUrl: params.baseUrl,
      headers: params.headers,
      limit: pageSize,
      offset,
      label: page === 0 ? params.label : `${params.label} page ${page + 1}`,
      warnings: params.warnings,
    });
    if (!res.ok) {
      if (all.length > 0) truncated = true;
      break;
    }
    if (res.totalCount !== null) {
      knownTotal = res.totalCount;
    }
    all.push(...res.rows);

    if (res.rows.length < pageSize) {
      break;
    }
    if (knownTotal !== null && all.length >= knownTotal) {
      break;
    }
    if (page === maxPages - 1) {
      truncated = true;
      if (params.warnings) {
        const totalLabel =
          knownTotal !== null ? `${knownTotal.toLocaleString()} total` : "more rows in database";
        params.warnings.push(
          `${params.label} reached the ${all.length.toLocaleString()}-row safety limit (${totalLabel}).`
        );
      }
    }
  }

  return {
    rows: all,
    totalCount: knownTotal !== null ? Math.max(knownTotal, all.length) : all.length,
    truncated,
  };
}

/**
 * Clamps a 1-based page index cleanly within [1, totalPages].
 */
export function clampPageIndex(page: number, totalItems: number, pageSize: number): number {
  const totalPages = Math.max(1, Math.ceil(Math.max(0, totalItems) / Math.max(1, pageSize)));
  if (!Number.isFinite(page) || page < 1) return 1;
  return Math.min(Math.floor(page), totalPages);
}
