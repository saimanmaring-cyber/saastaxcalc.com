/**
 * Scheduled follow-up / recurring reminder rules (`branding._scheduledFollowUps`).
 *
 * The server copy is the single source of truth: the daily cron advances `nextRunAt` on recurring
 * rules and removes rules once they have run. Browsers only ever hold a partial, possibly stale
 * copy (the list is not sent to the client on workspace load), so a workspace save must never be
 * allowed to replace the server list — doing so silently dropped other people's scheduled
 * reminders, and could re-queue reminders that had already been sent.
 *
 * A save can therefore only ADD rules. An incoming rule is accepted when it is not already on the
 * server and is still due in the future; everything already on the server is kept untouched.
 */

export interface ScheduledFollowUpRule {
  id: string;
  customerIds: string[];
  nextRunAt: string;
  repeatMode: "once" | "weekly" | "monthly";
  followUpDays: number;
  createdAt: string;
}

export const MAX_SCHEDULED_FOLLOW_UPS = 50;
const MAX_CUSTOMERS_PER_RULE = 200;

function normalizeRule(raw: unknown, nowMs: number): ScheduledFollowUpRule | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const id = String(item.id || "").trim().slice(0, 64);
  if (!id) return null;
  const customerIds = Array.isArray(item.customerIds)
    ? Array.from(new Set(item.customerIds.map((cid) => String(cid || "").trim()).filter(Boolean))).slice(
        0,
        MAX_CUSTOMERS_PER_RULE
      )
    : [];
  if (customerIds.length === 0) return null;
  const nextRunAt = String(item.nextRunAt || "");
  if (!Number.isFinite(Date.parse(nextRunAt))) return null;
  const followUpDays = Number(item.followUpDays);
  const createdAt = String(item.createdAt || "");
  return {
    id,
    customerIds,
    nextRunAt,
    repeatMode: item.repeatMode === "weekly" || item.repeatMode === "monthly" ? item.repeatMode : "once",
    followUpDays: Number.isFinite(followUpDays) && followUpDays >= 1 ? Math.min(Math.floor(followUpDays), 365) : 7,
    createdAt: Number.isFinite(Date.parse(createdAt)) ? createdAt : new Date(nowMs).toISOString(),
  };
}

/**
 * Merges rules submitted by a browser into the authoritative server list.
 *
 * @param existing rules currently stored on the server (kept as-is, never removed or rewound)
 * @param incoming rules sent by the client with a workspace save (may be stale or partial)
 */
export function mergeScheduledFollowUps(
  existing: unknown,
  incoming: unknown,
  nowMs: number = Date.now()
): ScheduledFollowUpRule[] {
  const serverRules: ScheduledFollowUpRule[] = [];
  const seenIds = new Set<string>();
  for (const raw of Array.isArray(existing) ? existing : []) {
    const rule = normalizeRule(raw, nowMs);
    if (!rule || seenIds.has(rule.id)) continue;
    seenIds.add(rule.id);
    serverRules.push(rule);
  }

  const additions: ScheduledFollowUpRule[] = [];
  for (const raw of Array.isArray(incoming) ? incoming : []) {
    const rule = normalizeRule(raw, nowMs);
    if (!rule || seenIds.has(rule.id)) continue;
    // A rule the server no longer has and whose run time has passed has already been processed
    // (or expired). Accepting it again would send the same reminder twice.
    if (Date.parse(rule.nextRunAt) <= nowMs) continue;
    seenIds.add(rule.id);
    additions.push(rule);
  }

  // Newest first, as before; the cap only ever trims the oldest entries.
  return [...additions, ...serverRules].slice(0, MAX_SCHEDULED_FOLLOW_UPS);
}
