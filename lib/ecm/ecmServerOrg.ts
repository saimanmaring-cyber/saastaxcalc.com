import crypto from "crypto";
import { NextResponse } from "next/server";
import { ECM_ROLE_META, EcmRolePermissions, EcmTeamRole } from "@/lib/ecm/ecmTypes";
import { computeTrialStatus, TrialStatusSummary } from "@/lib/ecm/ecmTrial";
import { readOrgBillingState } from "@/lib/ecm/ecmBillingState";
import { redisDel, redisGetJson, scheduleRedisSetJson } from "@/lib/ecm/ecmRedisCache";

export interface ServerOrgRow {
  id: string;
  owner_user_id?: string | null;
  company_name?: string;
  reply_to_email: string;
  plan_tier?: string;
  subscription_status?: string;
  billing_interval?: string;
  dodo_customer_id?: string | null;
  dodo_subscription_id?: string | null;
  current_period_end?: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  trial_used?: boolean | null;
  on_hold_since?: string | null;
  cancel_at_period_end?: boolean | null;
  cancelled_at?: string | null;
  cancel_reason?: string | null;
  requires_card_setup?: boolean | null;
  last_billing_event_at?: string | null;
  payment_method_summary?: Record<string, unknown> | null;
  created_at?: string;
  branding?: Record<string, unknown> | null;
}

const COMPLIANCE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Returns the immutable primary workspace owner's login email.
 * Prefers `branding._ownerEmail` when stamped, falling back to `ecm_organizations.reply_to_email`.
 */
export function getOrgOwnerEmail(
  org: Pick<ServerOrgRow, "reply_to_email" | "branding"> | null | undefined,
  fallback = ""
): string {
  const branding =
    org?.branding && typeof org.branding === "object"
      ? (org.branding as Record<string, unknown>)
      : null;
  const stampedOwner =
    typeof branding?._ownerEmail === "string"
      ? branding._ownerEmail.trim().toLowerCase()
      : "";
  if (stampedOwner && COMPLIANCE_EMAIL_RE.test(stampedOwner)) {
    return stampedOwner;
  }
  const colEmail =
    typeof org?.reply_to_email === "string"
      ? org.reply_to_email.trim().toLowerCase()
      : "";
  return colEmail || fallback;
}

/**
 * Returns the organization's outgoing Reply-To compliance email.
 * Custom editable reply-to addresses are stored in `branding._replyToEmail`
 * so `ecm_organizations.reply_to_email` / `branding._ownerEmail` remains the immutable owner login email.
 */
export function getOrgComplianceReplyTo(
  org: Pick<ServerOrgRow, "reply_to_email" | "branding"> | null | undefined,
  fallback = ""
): string {
  const branding =
    org?.branding && typeof org.branding === "object"
      ? (org.branding as Record<string, unknown>)
      : null;
  const customReply =
    typeof branding?._replyToEmail === "string"
      ? branding._replyToEmail.trim().toLowerCase()
      : "";
  if (customReply && COMPLIANCE_EMAIL_RE.test(customReply)) {
    return customReply;
  }
  return getOrgOwnerEmail(org, fallback);
}

/** Computes the authoritative server-side trial/subscription status for an org row. */
export function getServerOrgTrialSummary(org: ServerOrgRow): TrialStatusSummary {
  const billing = readOrgBillingState(org);
  return computeTrialStatus({
    subscriptionStatus: billing.subscriptionStatus,
    dodoSubscriptionId: billing.dodoSubscriptionId,
    dodoCustomerId: billing.dodoCustomerId,
    currentPeriodEnd: billing.currentPeriodEnd,
    trialEndsAt: billing.trialEndsAt,
    createdAt: org.created_at,
    onHoldSince: billing.onHoldSince,
  });
}

/**
 * Returns a 402 Payment Required response if the org's 14-day trial has ended or
 * subscription is locked; returns null when the workspace is active or in an active trial.
 */
export function requireUnlockedOrg(org: ServerOrgRow): NextResponse | null {
  const summary = getServerOrgTrialSummary(org);
  if (!summary.isLocked) return null;
  const message =
    summary.state === "expired"
      ? "Your 14-day free trial has ended. Subscribe to a plan in Plan & Billing to continue."
      : summary.state === "cancelled"
        ? "Your subscription is cancelled. Reactivate or subscribe in Plan & Billing to continue."
        : summary.state === "on_hold"
          ? "Your payment is overdue. Update your billing method in Plan & Billing to continue."
          : "An active subscription is required. Please subscribe in Plan & Billing to continue.";
  return NextResponse.json(
    {
      ok: false,
      code: "subscription_required",
      trial_state: summary.state,
      error: message,
    },
    { status: 402 }
  );
}

export interface ServerTeamMemberRow {
  id: string;
  org_id: string;
  user_id?: string | null;
  name: string;
  email: string;
  role: EcmTeamRole;
  status: "active" | "invited";
  added_at?: string;
}

export interface ResolvedMemberOrgContext {
  org: ServerOrgRow;
  role: EcmTeamRole;
  perms: EcmRolePermissions;
  isOrgOwner: boolean;
  member: ServerTeamMemberRow | null;
  memberEmail: string;
  memberName: string;
}

export function getSupabaseServiceConfig(): {
  supabaseUrl: string;
  serviceKey: string;
  anonKey: string;
  headers: Record<string, string>;
} | null {
  const cleanEnv = (v: string | undefined) =>
    (v || "").trim().replace(/^["']|["']$/g, "").trim();
  const supabaseUrl = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL).replace(/\/$/, "");
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const anonKey = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!supabaseUrl || !serviceKey) return null;
  return {
    supabaseUrl,
    serviceKey,
    anonKey,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
  };
}

export function normalizeRole(raw?: string | null): EcmTeamRole {
  if (raw === "owner" || raw === "reviewer" || raw === "operator" || raw === "viewer") {
    return raw;
  }
  // Unknown / legacy role strings fail CLOSED to the least-privileged seat, never upward.
  return "viewer";
}

function getInviteSigningSecret(): string {
  const configured = (
    process.env.ECM_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Missing invite signing secret in production environment.");
    }
    return "saastaxcalc-local-dev-secret";
  }
  return configured;
}

export function hashInviteToken(email: string, token: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim();
  return crypto
    .createHmac("sha256", getInviteSigningSecret())
    .update(`team_invite:${cleanEmail}:${cleanToken}`)
    .digest("hex");
}

export function verifyInviteToken(email: string, token: string, storedHash: string): boolean {
  if (!storedHash || !token) return false;
  const candidate = hashInviteToken(email, token);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Resolves a signed-in user email to their organization + authoritative team role.
 * 1. Checks if the email is the primary owner of an ecm_organizations row.
 * 2. Otherwise checks ecm_team_members for an active (or invited, when allowInvited=true) seat
 *    and loads the parent organization.
 */
export function getOrgContextCacheKey(email: string): string {
  return `ecm:orgctx:v1:${email.trim().toLowerCase()}`;
}

export async function invalidateOrgContextCache(email: string): Promise<void> {
  const clean = email.trim().toLowerCase();
  if (!clean) return;
  await redisDel(getOrgContextCacheKey(clean));
}

export async function invalidateOrgContextByOrgId(orgId: string): Promise<void> {
  const cleanOrgId = orgId.trim();
  const cfg = getSupabaseServiceConfig();
  if (!cleanOrgId || !cfg) return;
  try {
    const [orgRes, memRes] = await Promise.all([
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(cleanOrgId)}&select=reply_to_email,branding&limit=1`,
        { headers: cfg.headers, cache: "no-store" }
      ),
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_team_members?org_id=eq.${encodeURIComponent(cleanOrgId)}&select=email`,
        { headers: cfg.headers, cache: "no-store" }
      ),
    ]);
    const keys: string[] = [];
    if (orgRes.ok) {
      const orgRows = (await orgRes.json().catch(() => [])) as Array<{
        reply_to_email?: string | null;
        branding?: Record<string, unknown> | null;
      }>;
      const colEmail = orgRows[0]?.reply_to_email?.trim().toLowerCase();
      if (colEmail) keys.push(getOrgContextCacheKey(colEmail));
      const stampedOwner = getOrgOwnerEmail(orgRows[0] as Pick<ServerOrgRow, "reply_to_email" | "branding">);
      if (stampedOwner) keys.push(getOrgContextCacheKey(stampedOwner));
    }
    if (memRes.ok) {
      const memRows = (await memRes.json().catch(() => [])) as Array<{ email?: string | null }>;
      for (const row of memRows) {
        const memEmail = row.email?.trim().toLowerCase();
        if (memEmail) keys.push(getOrgContextCacheKey(memEmail));
      }
    }
    if (keys.length > 0) {
      await redisDel(...Array.from(new Set(keys)));
    }
  } catch {
    // Fail-open
  }
}

export async function resolveMemberOrgContext(
  email: string,
  options?: { allowInvited?: boolean; sessionIat?: number; skipCache?: boolean }
): Promise<ResolvedMemberOrgContext | null> {
  const cfg = getSupabaseServiceConfig();
  const cleanEmail = email.trim().toLowerCase();
  if (!cfg || !cleanEmail) return null;

  const cacheKey = getOrgContextCacheKey(cleanEmail);
  if (!options?.allowInvited && !options?.skipCache) {
    const cached = await redisGetJson<{
      ctx: ResolvedMemberOrgContext;
      passwordChangedAt: number;
    }>(cacheKey);
    if (cached?.ctx?.org?.id) {
      if (
        cached.passwordChangedAt > 0 &&
        typeof options?.sessionIat === "number" &&
        options.sessionIat < cached.passwordChangedAt
      ) {
        return null;
      }
      return cached.ctx;
    }
  }

  // 1. Primary organization owner lookup (skip child client entities so owner always resolves to their root firm org)
  // Uses select=* so typed billing columns are hydrated automatically once migrated without failing pre-migration.
  const orgSelect = "*";
  const [orgRes, stampedRes] = await Promise.all([
    fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?reply_to_email=eq.${encodeURIComponent(cleanEmail)}&select=${orgSelect}&order=created_at.asc&limit=10`,
      { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(6000) }
    ).catch(() => null),
    fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?branding->>_ownerEmail=eq.${encodeURIComponent(cleanEmail)}&select=${orgSelect}&order=created_at.asc&limit=10`,
      { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(6000) }
    ).catch(() => null),
  ]);
  let ownerOrgs: ServerOrgRow[] = orgRes?.ok
    ? (((await orgRes.json().catch(() => [])) as ServerOrgRow[]) || [])
    : [];
  if ((!Array.isArray(ownerOrgs) || ownerOrgs.length === 0) && stampedRes?.ok) {
    ownerOrgs = ((await stampedRes.json().catch(() => [])) as ServerOrgRow[]) || [];
  }
  if (Array.isArray(ownerOrgs) && ownerOrgs.length > 0) {
    const orgs = ownerOrgs;
    const primaryOrg =
      (orgs.find((o) => {
        const b = o?.branding && typeof o.branding === "object" ? (o.branding as Record<string, unknown>) : {};
        return b._isChildEntity !== true;
      }) || orgs[0]) || null;
    if (primaryOrg?.id) {
      const org = primaryOrg;
      const branding =
        org.branding && typeof org.branding === "object"
          ? (org.branding as Record<string, unknown>)
          : {};
      const passwordChangedAt =
        typeof branding._passwordChangedAt === "number" ? branding._passwordChangedAt : 0;
      if (passwordChangedAt > 0 && typeof options?.sessionIat === "number" && options.sessionIat < passwordChangedAt) {
        return null;
      }
      const ownerName =
        (typeof branding._ownerFullName === "string" && branding._ownerFullName.trim()) ||
        org.company_name ||
        cleanEmail.split("@")[0];
      const resolvedOwnerCtx: ResolvedMemberOrgContext = {
        org,
        role: "owner",
        perms: ECM_ROLE_META.owner,
        isOrgOwner: true,
        member: null,
        memberEmail: cleanEmail,
        memberName: ownerName,
      };
      if (!options?.allowInvited) {
        scheduleRedisSetJson(cacheKey, { ctx: resolvedOwnerCtx, passwordChangedAt }, 600);
      }
      return resolvedOwnerCtx;
    }
  }

  // 2. Team member lookup in ecm_team_members
  const memRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_team_members?email=eq.${encodeURIComponent(cleanEmail)}&select=id,org_id,user_id,name,email,role,status,added_at&order=added_at.desc&limit=5`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!memRes.ok) return null;
  const rows = (await memRes.json().catch(() => [])) as ServerTeamMemberRow[];
  if (!Array.isArray(rows) || rows.length === 0) return null;

  const matched =
    rows.find((r) => r.status === "active") ||
    (options?.allowInvited ? rows[0] : null);
  if (!matched || !matched.org_id) return null;

  const parentOrgRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(matched.org_id)}&select=*&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!parentOrgRes.ok) return null;
  const parentOrgs = (await parentOrgRes.json().catch(() => [])) as ServerOrgRow[];
  if (!Array.isArray(parentOrgs) || parentOrgs.length === 0 || !parentOrgs[0]?.id) {
    return null;
  }

  const parentOrg = parentOrgs[0];
  const parentBranding =
    parentOrg.branding && typeof parentOrg.branding === "object"
      ? (parentOrg.branding as Record<string, unknown>)
      : {};
  const memberChangedMap =
    parentBranding._memberPasswordChangedAt && typeof parentBranding._memberPasswordChangedAt === "object"
      ? (parentBranding._memberPasswordChangedAt as Record<string, unknown>)
      : {};
  const memberPasswordChangedAt =
    typeof memberChangedMap[cleanEmail] === "number" ? (memberChangedMap[cleanEmail] as number) : 0;
  if (memberPasswordChangedAt > 0 && typeof options?.sessionIat === "number" && options.sessionIat < memberPasswordChangedAt) {
    return null;
  }

  const role = normalizeRole(matched.role);
  const isPrimaryOwner =
    cleanEmail === getOrgOwnerEmail(parentOrg) ||
    Boolean(matched.user_id && parentOrg.owner_user_id && matched.user_id === parentOrg.owner_user_id);
  const resolvedMemberCtx: ResolvedMemberOrgContext = {
    org: parentOrg,
    role,
    perms: ECM_ROLE_META[role],
    isOrgOwner: isPrimaryOwner,
    member: {
      ...matched,
      role,
      status: matched.status === "invited" ? "invited" : "active",
    },
    memberEmail: cleanEmail,
    memberName: matched.name || cleanEmail.split("@")[0],
  };
  if (!options?.allowInvited && matched.status === "active") {
    scheduleRedisSetJson(cacheKey, { ctx: resolvedMemberCtx, passwordChangedAt: memberPasswordChangedAt }, 600);
  }
  return resolvedMemberCtx;
}

/** Fetches the full authoritative team list for an org (including primary owner fallback). */
export async function fetchOrgTeamMembers(org: ServerOrgRow): Promise<
  Array<{
    id: string;
    userId?: string | null;
    name: string;
    email: string;
    role: EcmTeamRole;
    status: "active" | "invited";
    addedAt: string;
  }>
> {
  const teamCacheKey = `ecm:teammembers:v1:${org.id}`;
  const cachedTeam = await redisGetJson<Array<{
    id: string;
    userId?: string | null;
    name: string;
    email: string;
    role: EcmTeamRole;
    status: "active" | "invited";
    addedAt: string;
  }>>(teamCacheKey);
  if (Array.isArray(cachedTeam) && cachedTeam.length > 0) {
    return cachedTeam;
  }

  const cfg = getSupabaseServiceConfig();
  const branding =
    org.branding && typeof org.branding === "object"
      ? (org.branding as Record<string, unknown>)
      : {};
  const ownerEmail = getOrgOwnerEmail(org);
  const ownerName =
    (typeof branding._ownerFullName === "string" && branding._ownerFullName.trim()) ||
    org.company_name ||
    ownerEmail.split("@")[0];

  const fallbackOwner = {
    id: `mem_owner_${org.id}`,
    userId: org.owner_user_id || null,
    name: ownerName,
    email: ownerEmail,
    role: "owner" as EcmTeamRole,
    status: "active" as const,
    addedAt: org.created_at || new Date().toISOString(),
  };

  if (!cfg) return [fallbackOwner];

  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_team_members?org_id=eq.${encodeURIComponent(org.id)}&select=id,user_id,name,email,role,status,added_at&order=added_at.asc`,
    { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(5000) }
  );
  if (!res.ok) return [fallbackOwner];
  const rows = (await res.json().catch(() => [])) as ServerTeamMemberRow[];
  if (!Array.isArray(rows) || rows.length === 0) return [fallbackOwner];

  const mapped = rows.map((r) => ({
    id: r.id,
    userId: r.user_id || null,
    name: r.name,
    email: r.email.trim().toLowerCase(),
    role: normalizeRole(r.role),
    status: (r.status === "invited" ? "invited" : "active") as "active" | "invited",
    addedAt: r.added_at || new Date().toISOString(),
  }));

  if (!mapped.some((m) => m.email === ownerEmail)) {
    mapped.unshift(fallbackOwner);
  }
  scheduleRedisSetJson(teamCacheKey, mapped, 300);
  return mapped;
}

const COMPLIANCE_UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function verifySavedCustomerRecipient(params: {
  orgId: string;
  recipientEmail: string;
  token?: string;
  customerId?: string;
  orgBranding?: Record<string, unknown> | null;
}): Promise<
  | { ok: true; allowedCcEmails: Set<string>; customerId: string }
  | { ok: false; status: number; code?: string; error: string }
> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return { ok: false, status: 500, error: "Database configuration missing." };
  }

  const qs = new URLSearchParams();
  qs.set("org_id", `eq.${params.orgId}`);
  qs.set("select", "id,contact_email,cc_emails,upload_token");
  qs.set("limit", "1");

  const cleanToken = typeof params.token === "string" ? params.token.trim() : "";
  const cleanCustomerId = typeof params.customerId === "string" ? params.customerId.trim() : "";
  if (cleanToken && cleanToken.length <= 160) {
    qs.set("upload_token", `eq.${cleanToken}`);
  } else if (cleanCustomerId && COMPLIANCE_UUID_RE.test(cleanCustomerId)) {
    qs.set("id", `eq.${cleanCustomerId}`);
  } else {
    const escapedEmail = params.recipientEmail.replace(/[\\%_]/g, "\\$&");
    qs.set("contact_email", `ilike.${escapedEmail}`);
  }

  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_customers?${qs.toString()}`, {
    headers: cfg.headers,
    cache: "no-store",
  });
  if (!res.ok) {
    return {
      ok: false,
      status: 503,
      error: "Could not verify customer recipient. Please try again.",
    };
  }

  const rows = (await res.json().catch(() => [])) as Array<{
    id: string;
    contact_email?: string | null;
    cc_emails?: string[] | null;
    upload_token?: string | null;
  }>;
  const saved = Array.isArray(rows) ? rows[0] : undefined;
  if (!saved) {
    return {
      ok: false,
      status: 403,
      code: "customer_not_saved",
      error: "Recipient must be a saved customer in your workspace before sending compliance emails.",
    };
  }

  const savedEmails = new Set<string>();
  if (typeof saved.contact_email === "string" && saved.contact_email.trim()) {
    savedEmails.add(saved.contact_email.trim().toLowerCase());
  }
  if (Array.isArray(saved.cc_emails)) {
    for (const cc of saved.cc_emails) {
      if (typeof cc === "string" && cc.trim()) {
        savedEmails.add(cc.trim().toLowerCase());
      }
    }
  }
  // Also allow saved Associated Users stored on this customer's upload token
  const assocMap =
    params.orgBranding &&
    typeof params.orgBranding === "object" &&
    params.orgBranding._associatedUsersMap &&
    typeof params.orgBranding._associatedUsersMap === "object"
      ? (params.orgBranding._associatedUsersMap as Record<string, Array<{ email?: string }>>)
      : null;
  const lookupToken = (saved.upload_token || cleanToken || "").trim();
  if (assocMap && lookupToken && Array.isArray(assocMap[lookupToken])) {
    for (const u of assocMap[lookupToken]) {
      if (typeof u?.email === "string" && u.email.trim()) {
        savedEmails.add(u.email.trim().toLowerCase());
      }
    }
  }

  // Also check ecm_workspace_snapshots.workspace_json.customerContactsByToken so ALL saved
  // associated users (including opted-out contacts or contacts added by Operators) are authorized.
  if (lookupToken) {
    try {
      const snapRes = await fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_id=eq.${encodeURIComponent(params.orgId)}&select=workspace_json&order=updated_at.desc&limit=1`,
        { headers: cfg.headers, cache: "no-store" }
      );
      if (snapRes.ok) {
        const snapRows = (await snapRes.json().catch(() => [])) as Array<{
          workspace_json?: {
            customerContactsByToken?: Record<string, Array<{ email?: string }>>;
          };
        }>;
        const contactsForToken = snapRows?.[0]?.workspace_json?.customerContactsByToken?.[lookupToken];
        if (Array.isArray(contactsForToken)) {
          for (const u of contactsForToken) {
            if (typeof u?.email === "string" && u.email.trim()) {
              savedEmails.add(u.email.trim().toLowerCase());
            }
          }
        }
      }
    } catch {
      // Fail open on snapshot read — primary & cc_emails already loaded above
    }
  }

  if (!savedEmails.has(params.recipientEmail)) {
    return {
      ok: false,
      status: 403,
      code: "recipient_mismatch",
      error: "You can only send compliance emails to the saved email addresses on this customer's record.",
    };
  }

  return { ok: true, allowedCcEmails: savedEmails, customerId: saved.id };
}

export function isTrustedPortalUrl(raw: string): boolean {
  if (!raw || /\s/.test(raw)) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    const configured = (process.env.NEXT_PUBLIC_APP_URL || "").trim();
    let baseHost = ["saastaxcalc", "com"].join(".");
    if (configured) {
      try {
        baseHost = new URL(configured).hostname.toLowerCase().replace(/^(www|app)\./, "");
      } catch {
        // ignore invalid env url
      }
    }
    return host === baseHost || host === `www.${baseHost}` || host === `app.${baseHost}`;
  } catch {
    return false;
  }
}

const SERVER_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves either the user's primary organization OR a verified child client entity
 * belonging to that CPA / Firm owner. Never falls back to the primary org when an
 * explicit invalid/foreign org_id is supplied (prevents cross-entity overwrites).
 */
export async function resolveRequestedOrgContext(
  email: string,
  requestedOrgId?: string | null,
  options?: { allowInvited?: boolean; sessionIat?: number; skipCache?: boolean }
): Promise<ResolvedMemberOrgContext | null> {
  const baseCtx = await resolveMemberOrgContext(email, options);
  if (!baseCtx) return null;

  const cleanRequested = (requestedOrgId || "").trim();
  if (!cleanRequested || cleanRequested === baseCtx.org.id) {
    return baseCtx;
  }

  // Only CPA / Firm primary owners may target a child client entity UUID
  if (!baseCtx.isOrgOwner || baseCtx.org.plan_tier !== "firm" || !SERVER_UUID_RE.test(cleanRequested)) {
    return null;
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;

  const childRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(cleanRequested)}&select=*&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!childRes.ok) return null;
  const rows = (await childRes.json().catch(() => [])) as ServerOrgRow[];
  const child = Array.isArray(rows) ? rows[0] : null;
  if (!child?.id) return null;

  const childBranding =
    child.branding && typeof child.branding === "object"
      ? (child.branding as Record<string, unknown>)
      : {};
  if (childBranding._isChildEntity !== true || childBranding._parentOrgId !== baseCtx.org.id) {
    return null;
  }

  const parentBranding =
    baseCtx.org.branding && typeof baseCtx.org.branding === "object"
      ? (baseCtx.org.branding as Record<string, unknown>)
      : {};
  const inheritedBranding: Record<string, unknown> = { ...childBranding };
  if (
    inheritedBranding._customDomainStatus !== "verified" &&
    parentBranding._customDomainStatus === "verified" &&
    typeof parentBranding._customFromEmail === "string" &&
    parentBranding._customFromEmail.includes("@")
  ) {
    inheritedBranding._customDomainStatus = parentBranding._customDomainStatus;
    inheritedBranding._customFromEmail = parentBranding._customFromEmail;
  }

  // Child entity inherits live subscription, plan status, Dodo IDs, typed billing state, and verified Firm custom sending domain
  const inheritedOrg: ServerOrgRow = {
    ...child,
    plan_tier: baseCtx.org.plan_tier,
    subscription_status: baseCtx.org.subscription_status,
    billing_interval: baseCtx.org.billing_interval,
    dodo_customer_id: baseCtx.org.dodo_customer_id || child.dodo_customer_id,
    dodo_subscription_id: baseCtx.org.dodo_subscription_id || child.dodo_subscription_id,
    current_period_end: baseCtx.org.current_period_end,
    trial_started_at: baseCtx.org.trial_started_at,
    trial_ends_at: baseCtx.org.trial_ends_at,
    trial_used: baseCtx.org.trial_used,
    on_hold_since: baseCtx.org.on_hold_since,
    cancel_at_period_end: baseCtx.org.cancel_at_period_end,
    cancelled_at: baseCtx.org.cancelled_at,
    cancel_reason: baseCtx.org.cancel_reason,
    requires_card_setup: baseCtx.org.requires_card_setup,
    last_billing_event_at: baseCtx.org.last_billing_event_at,
    payment_method_summary: baseCtx.org.payment_method_summary,
    branding: inheritedBranding,
  };

  return {
    ...baseCtx,
    org: inheritedOrg,
  };
}

export async function listChildEntitiesForOwner(parentOrg: ServerOrgRow): Promise<ServerOrgRow[]> {
  if (!parentOrg?.id || parentOrg.plan_tier !== "firm") return [];
  const childCacheKey = `ecm:childorgs:v1:${parentOrg.id}`;
  const cachedChildren = await redisGetJson<ServerOrgRow[]>(childCacheKey);
  if (Array.isArray(cachedChildren)) {
    return cachedChildren;
  }
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return [];
  try {
    const res = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?branding->>_parentOrgId=eq.${encodeURIComponent(parentOrg.id)}&select=*&order=created_at.asc&limit=200`,
      { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(5000) }
    );
    if (!res.ok) return [];
    const rows = (await res.json().catch(() => [])) as ServerOrgRow[];
    const valid = Array.isArray(rows) ? rows.filter((r) => Boolean(r?.id)) : [];
    scheduleRedisSetJson(childCacheKey, valid, 300);
    return valid;
  } catch {
    return [];
  }
}

