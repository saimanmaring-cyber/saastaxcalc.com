import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";

export type FounderRateLimitResult = Awaited<ReturnType<typeof checkRateLimitDistributed>>;
export type FounderWriteTier = "destructive" | "bulk_or_email" | "general_write";

const DESTRUCTIVE_ACTIONS = new Set<string>([
  "delete_org",
  "clear_org_data",
  "delete_customer",
  "delete_auth_user",
  "toggle_user_ban",
]);

const BULK_OR_EMAIL_ACTIONS = new Set<string>([
  "send_founder_email",
  "bulk_send_password_reset",
  "send_password_reset",
  "bulk_update_orgs",
  "bulk_review_certificates",
  "bulk_confirm_user_emails",
  "bulk_support_action",
]);

export const FOUNDER_WRITE_TIER_LIMITS: Record<
  FounderWriteTier,
  { maxRequests: number; windowMs: number }
> = {
  destructive: { maxRequests: 15, windowMs: 5 * 60 * 1000 },
  bulk_or_email: { maxRequests: 25, windowMs: 5 * 60 * 1000 },
  general_write: { maxRequests: 120, windowMs: 60 * 1000 },
};

export function classifyFounderWriteTier(action: string): FounderWriteTier {
  const clean = (action || "").trim();
  if (DESTRUCTIVE_ACTIONS.has(clean)) return "destructive";
  if (BULK_OR_EMAIL_ACTIONS.has(clean)) return "bulk_or_email";
  return "general_write";
}

export async function enforceFounderWriteRateLimit(
  req: Request,
  action: string,
  limiterImpl: (
    key: string,
    maxRequests: number,
    windowMs: number
  ) => Promise<FounderRateLimitResult> = checkRateLimitDistributed
): Promise<FounderRateLimitResult & { tier: FounderWriteTier }> {
  const tier = classifyFounderWriteTier(action);
  const { maxRequests, windowMs } = FOUNDER_WRITE_TIER_LIMITS[tier];
  const ip = getClientIp(req);
  const res = await limiterImpl(`founder_write:${tier}:${ip}`, maxRequests, windowMs);
  return { ...res, tier };
}
