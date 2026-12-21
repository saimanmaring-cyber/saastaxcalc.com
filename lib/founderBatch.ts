export type BatchItemOutcome<R> =
  | { ok: true; value: R }
  | { ok: false; error: string };

export interface ControlledBatchOptions {
  /** Maximum number of items processed concurrently (clamped to 1..20, default 6). */
  concurrency?: number;
  /**
   * Optional pause in milliseconds between waves of `concurrency` items.
   * Useful for external APIs with per-second rate limits (e.g., Resend).
   */
  delayMsBetweenWaves?: number;
}

export interface ControlledBatchResult<R> {
  results: Array<BatchItemOutcome<R>>;
  succeededCount: number;
  failedCount: number;
  totalCount: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clampConcurrency(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 6;
  return Math.max(1, Math.min(20, Math.floor(value)));
}

/**
 * Runs an async worker across `items` with bounded concurrency and per-item
 * error isolation. Preserves input order in `results`.
 *
 * - When `delayMsBetweenWaves > 0`, processes discrete waves of size `concurrency`
 *   with a short pause between waves to respect per-second external API limits.
 * - When `delayMsBetweenWaves` is 0/omitted, uses a rolling worker pool so fast
 *   items are never blocked behind a slow straggler.
 *
 * The worker returns `{ ok: true, value }` or `{ ok: false, error }`; thrown
 * exceptions are caught per item and recorded as `{ ok: false, error }`.
 */
export async function runInControlledBatches<T, R>(
  items: readonly T[],
  worker: (item: T, index: number) => Promise<BatchItemOutcome<R>>,
  options?: ControlledBatchOptions
): Promise<ControlledBatchResult<R>> {
  const totalCount = items.length;
  if (totalCount === 0) {
    return { results: [], succeededCount: 0, failedCount: 0, totalCount: 0 };
  }

  const concurrency = Math.min(clampConcurrency(options?.concurrency), totalCount);
  const delayMs =
    typeof options?.delayMsBetweenWaves === "number" &&
    Number.isFinite(options.delayMsBetweenWaves) &&
    options.delayMsBetweenWaves > 0
      ? Math.floor(options.delayMsBetweenWaves)
      : 0;

  const results: Array<BatchItemOutcome<R>> = new Array(totalCount);

  const runSafe = async (item: T, index: number): Promise<void> => {
    try {
      const outcome = await worker(item, index);
      results[index] = outcome;
    } catch (err) {
      results[index] = {
        ok: false,
        error: err instanceof Error ? err.message : "Unexpected batch item error.",
      };
    }
  };

  if (delayMs > 0) {
    for (let start = 0; start < totalCount; start += concurrency) {
      if (start > 0) {
        await sleep(delayMs);
      }
      const waveEnd = Math.min(start + concurrency, totalCount);
      const waveTasks: Array<Promise<void>> = [];
      for (let i = start; i < waveEnd; i++) {
        waveTasks.push(runSafe(items[i], i));
      }
      await Promise.all(waveTasks);
    }
  } else {
    let nextIndex = 0;
    const workers = Array.from({ length: concurrency }, async () => {
      while (true) {
        const current = nextIndex++;
        if (current >= totalCount) break;
        await runSafe(items[current], current);
      }
    });
    await Promise.all(workers);
  }

  let succeededCount = 0;
  let failedCount = 0;
  for (const outcome of results) {
    if (outcome?.ok) succeededCount++;
    else failedCount++;
  }

  return { results, succeededCount, failedCount, totalCount };
}

export interface RetryFetchOptions {
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  maxRetryAfterMs?: number;
  fetchImpl?: typeof fetch;
}

function parseRetryAfterMs(headerVal: string | null, capMs: number): number | null {
  if (!headerVal) return null;
  const seconds = Number(headerVal.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1000), capMs);
  }
  const parsedDate = Date.parse(headerVal);
  if (!Number.isNaN(parsedDate)) {
    return Math.max(0, Math.min(parsedDate - Date.now(), capMs));
  }
  return null;
}

/**
 * Fetches an external HTTP endpoint with a per-attempt timeout and bounded
 * retries on transient HTTP 429 / 5xx responses or network errors.
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options?: RetryFetchOptions
): Promise<Response> {
  const timeoutMs = options?.timeoutMs ?? 8000;
  const maxRetries = Math.max(0, Math.min(4, options?.maxRetries ?? 2));
  const baseDelayMs = Math.max(50, options?.baseDelayMs ?? 400);
  const maxRetryAfterMs = Math.max(baseDelayMs, options?.maxRetryAfterMs ?? 3000);
  const doFetch = options?.fetchImpl ?? fetch;

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await doFetch(url, {
        ...init,
        signal: init.signal ?? AbortSignal.timeout(timeoutMs),
      });
      const retryable = res.status === 429 || (res.status >= 500 && res.status < 600);
      if (!retryable || attempt === maxRetries) {
        return res;
      }
      const retryAfter = parseRetryAfterMs(res.headers?.get("retry-after") ?? null, maxRetryAfterMs);
      const backoff = retryAfter ?? Math.min(baseDelayMs * Math.pow(2, attempt), maxRetryAfterMs);
      await sleep(backoff);
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries) {
        throw err;
      }
      const backoff = Math.min(baseDelayMs * Math.pow(2, attempt), maxRetryAfterMs);
      await sleep(backoff);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Request failed after retries.");
}

export function buildBulkPartialWarning(params: {
  succeededCount: number;
  failedCount: number;
  totalCount: number;
  verb: string;
  itemPlural: string;
}): string | undefined {
  if (params.failedCount <= 0 || params.succeededCount <= 0) return undefined;
  return `${params.verb} ${params.succeededCount} of ${params.totalCount} ${params.itemPlural}; ${params.failedCount} could not be completed and should be retried.`;
}

export function combineWarnings(...warnings: Array<string | undefined | null>): string | undefined {
  const clean = warnings
    .map((w) => (typeof w === "string" ? w.trim() : ""))
    .filter(Boolean);
  return clean.length > 0 ? clean.join(" ") : undefined;
}

/**
 * Wrapper around `fetch` that enforces a bounded timeout (default 10s)
 * unless the caller already passed an explicit `signal`.
 */
export function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 10000
): Promise<Response> {
  return fetch(url, {
    ...init,
    signal: init.signal ?? AbortSignal.timeout(timeoutMs),
  });
}

export function isTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name || "") : "";
  return name === "TimeoutError" || name === "AbortError";
}
