/**
 * Durable writer for the organization audit trail (`ecm_audit_events`).
 *
 * Audit events are the product's compliance record, so a failed insert must never vanish
 * silently the way a bare `fetch(...).catch(() => {})` allowed. Every write goes through
 * this helper: it retries once and, on final failure, logs loudly to the server log so the
 * gap is at least attributable. Callers should `await` it (but may ignore the boolean when
 * the surrounding action must not fail because the log write failed).
 */

import { after } from "next/server";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";

export interface AuditEventInput {
  orgId: string;
  actor: string;
  action: string;
  details: string;
  customerId?: string | null;
  outcome?: "success" | "warning" | "failed";
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface AuditLogConfig {
  supabaseUrl: string;
  headers: Record<string, string>;
}

function serializeAuditEvent(event: AuditEventInput) {
  return {
    org_id: event.orgId,
    ...(event.customerId ? { customer_id: event.customerId } : {}),
    actor: event.actor || "System",
    action: event.action,
    details: event.details,
    ...(event.outcome ? { outcome: event.outcome } : {}),
    ...(event.metadata ? { metadata: event.metadata } : {}),
    ...(event.ipAddress ? { ip_address: event.ipAddress } : {}),
    ...(event.userAgent ? { user_agent: event.userAgent.slice(0, 500) } : {}),
  };
}

export async function writeAuditEvent(
  cfg: AuditLogConfig,
  event: AuditEventInput,
  options?: { maxAttempts?: number; skipCacheInvalidation?: boolean }
): Promise<boolean> {
  if (!cfg?.supabaseUrl || !event?.orgId) return false;
  const attempts = Math.max(1, options?.maxAttempts ?? 2);
  const body = JSON.stringify(serializeAuditEvent(event));

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_audit_events`, {
        method: "POST",
        headers: cfg.headers,
        body,
      });
      if (res.ok) {
        if (!options?.skipCacheInvalidation) {
          try {
            after(() => invalidateWorkspaceLoadCacheNow(event.orgId));
          } catch {
            void invalidateWorkspaceLoadCacheNow(event.orgId);
          }
        }
        return true;
      }
      const errText = await res.text().catch(() => "");
      console.error(
        `[ecmAuditLog] audit write failed for "${event.action}" (HTTP ${res.status}, attempt ${attempt + 1}/${attempts}): ${errText.slice(0, 300)}`
      );
    } catch (err) {
      console.error(
        `[ecmAuditLog] audit write failed for "${event.action}" (attempt ${attempt + 1}/${attempts}):`,
        err
      );
    }
  }
  return false;
}

export async function writeAuditEvents(
  cfg: AuditLogConfig,
  events: AuditEventInput[],
  options?: { maxAttempts?: number; skipCacheInvalidation?: boolean }
): Promise<boolean> {
  if (!cfg?.supabaseUrl || !Array.isArray(events) || events.length === 0) return true;
  const valid = events.filter((e) => Boolean(e?.orgId && e?.action));
  if (valid.length === 0) return true;

  const attempts = Math.max(1, options?.maxAttempts ?? 2);
  const body = JSON.stringify(valid.map(serializeAuditEvent));

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const res = await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_audit_events`, {
        method: "POST",
        headers: cfg.headers,
        body,
      });
      if (res.ok) {
        if (!options?.skipCacheInvalidation) {
          const uniqueOrgIds = Array.from(new Set(valid.map((e) => e.orgId)));
          for (const orgId of uniqueOrgIds) {
            try {
              after(() => invalidateWorkspaceLoadCacheNow(orgId));
            } catch {
              void invalidateWorkspaceLoadCacheNow(orgId);
            }
          }
        }
        return true;
      }
      const errText = await res.text().catch(() => "");
      console.error(
        `[ecmAuditLog] batch audit write failed for ${valid.length} events (HTTP ${res.status}, attempt ${attempt + 1}/${attempts}): ${errText.slice(0, 300)}`
      );
    } catch (err) {
      console.error(
        `[ecmAuditLog] batch audit write failed for ${valid.length} events (attempt ${attempt + 1}/${attempts}):`,
        err
      );
    }
  }
  return false;
}
