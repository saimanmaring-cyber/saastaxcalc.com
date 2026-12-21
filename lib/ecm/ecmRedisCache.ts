import { after } from "next/server";

/**
 * Lightweight Upstash Redis REST client with fail-open semantics and short timeouts.
 * Never throws or blocks user requests if Redis is unconfigured or temporarily unreachable.
 */

function getUpstashConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.UPSTASH_KV_REST_API_URL ||
    ""
  )
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim()
    .replace(/\/$/, "");
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.UPSTASH_KV_REST_API_TOKEN ||
    ""
  )
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!url || !token) return null;
  return { url, token };
}

export async function redisGetJson<T>(key: string): Promise<T | null> {
  const cfg = getUpstashConfig();
  if (!cfg || !key) return null;
  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(key)}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${cfg.token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(600),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { result?: string | null } | null;
    if (!data || typeof data.result !== "string" || !data.result) return null;
    return JSON.parse(data.result) as T;
  } catch {
    return null;
  }
}

export async function redisSetJson(key: string, value: unknown, ttlSec: number): Promise<void> {
  const cfg = getUpstashConfig();
  if (!cfg || !key) return;
  try {
    const serialized = JSON.stringify(value);
    const safeTtl = Math.max(1, Math.floor(ttlSec));
    // Use Upstash POST command body so large workspace payloads never hit URL length limits
    await fetch(`${cfg.url}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SET", key, serialized, "EX", safeTtl]),
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Fail-open: never block app writes on cache failure
  }
}

/**
 * Schedules a non-blocking Redis cache write using Next.js after() so Vercel keeps
 * the function alive long enough to finish saving without delaying the HTTP response.
 */
export function scheduleRedisSetJson(key: string, value: unknown, ttlSec: number): void {
  try {
    after(() => redisSetJson(key, value, ttlSec));
  } catch {
    void redisSetJson(key, value, ttlSec);
  }
}

export async function redisDel(...keys: string[]): Promise<void> {
  const cfg = getUpstashConfig();
  const validKeys = keys.map((k) => k.trim()).filter(Boolean);
  if (!cfg || validKeys.length === 0) return;
  try {
    await fetch(`${cfg.url}/del/${validKeys.map((k) => encodeURIComponent(k)).join("/")}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${cfg.token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(800),
    });
  } catch {
    // Fail-open
  }
}

/**
 * Immediately deletes all cached workspace-load, version, email-log, and audit-event keys for an org.
 * Use when the caller needs immediate consistency before responding (billing, admin, mutations).
 */
export async function invalidateWorkspaceLoadCacheNow(targetOrgId: string): Promise<void> {
  const orgId = targetOrgId.trim();
  if (!orgId) return;
  await redisDel(
    `ecm:wsver:v1:${orgId}`,
    `ecm:emaillogs:v1:${orgId}`,
    `ecm:auditevents:v1:${orgId}`,
    `ecm:auditarchive:v1:${orgId}`,
    `ecm:billinghistory:v1:${orgId}`,
    `ecm:teammembers:v1:${orgId}`,
    `ecm:childorgs:v1:${orgId}`,
    `ecm:wsload:v1:${orgId}:owner:full`,
    `ecm:wsload:v1:${orgId}:owner:lite`,
    `ecm:wsload:v1:${orgId}:reviewer:full`,
    `ecm:wsload:v1:${orgId}:reviewer:lite`,
    `ecm:wsload:v1:${orgId}:operator:full`,
    `ecm:wsload:v1:${orgId}:operator:lite`,
    `ecm:wsload:v1:${orgId}:viewer:full`,
    `ecm:wsload:v1:${orgId}:viewer:lite`,
    `ecm:wslist:v1:${orgId}:owner:full`,
    `ecm:wslist:v1:${orgId}:owner:lite`,
    `ecm:wslist:v1:${orgId}:reviewer:full`,
    `ecm:wslist:v1:${orgId}:reviewer:lite`,
    `ecm:wslist:v1:${orgId}:operator:full`,
    `ecm:wslist:v1:${orgId}:operator:lite`,
    `ecm:wslist:v1:${orgId}:viewer:full`,
    `ecm:wslist:v1:${orgId}:viewer:lite`
  );
}

/**
 * Invalidates all cached workspace-load, version, email-log, and audit-event keys for an org.
 * Schedules the deletion via Next.js after() so responses are not delayed.
 */
export function invalidateWorkspaceLoadCache(targetOrgId: string): void {
  const orgId = targetOrgId.trim();
  if (!orgId) return;
  const runDel = () => invalidateWorkspaceLoadCacheNow(orgId);
  try {
    after(runDel);
  } catch {
    void runDel();
  }
}

/**
 * Atomic fixed-window distributed rate limiter backed by Upstash Redis REST pipeline.
 * Returns null if Redis is not configured or temporarily unreachable so callers can
 * fall back to local in-memory limiting without breaking requests.
 */
export async function redisRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSec: number } | null> {
  const cfg = getUpstashConfig();
  if (!cfg || !key) return null;

  const safeWindowMs = Math.max(1000, Math.floor(windowMs));
  const safeMax = Math.max(1, Math.floor(maxRequests));
  const bucket = Math.floor(Date.now() / safeWindowMs);
  const redisKey = `rl:v1:${key}:${bucket}`;

  try {
    const res = await fetch(`${cfg.url}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["PEXPIRE", redisKey, safeWindowMs, "NX"],
        ["PTTL", redisKey],
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(600),
    });

    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as Array<{
      result?: number | string | null;
      error?: string;
    }> | null;
    if (!Array.isArray(data) || data.length < 3 || data[0]?.error) {
      return null;
    }

    const count = Number(data[0]?.result);
    const pttlMs = Number(data[2]?.result);
    if (!Number.isFinite(count)) return null;

    if (count > safeMax) {
      const remainingMs = Number.isFinite(pttlMs) && pttlMs > 0 ? pttlMs : safeWindowMs;
      return {
        allowed: false,
        retryAfterSec: Math.max(1, Math.ceil(remainingMs / 1000)),
      };
    }

    return { allowed: true, retryAfterSec: 0 };
  } catch {
    return null;
  }
}
