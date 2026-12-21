import { NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { checkRateLimitDistributed, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { requireUnlockedOrg, resolveMemberOrgContext, ServerOrgRow } from "@/lib/ecm/ecmServerOrg";

export const dynamic = "force-dynamic";

const PUBLIC_FREE_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "protonmail.com",
  "proton.me",
  "zoho.com",
  "saastaxcalc.com",
]);

function isReservedOrPublicDomain(domain: string): boolean {
  const d = domain.trim().toLowerCase();
  if (PUBLIC_FREE_DOMAINS.has(d)) return true;
  if (d === "saastaxcalc.com" || d.endsWith(".saastaxcalc.com")) return true;
  const platformEmails = [process.env.ECM_FROM_EMAIL, process.env.ECM_AUTH_FROM_EMAIL, process.env.RESEND_FROM_EMAIL];
  for (const raw of platformEmails) {
    const m = raw ? /@([a-z0-9.-]+\.[a-z]{2,})/i.exec(raw) : null;
    if (m && (d === m[1].toLowerCase() || d.endsWith(`.${m[1].toLowerCase()}`))) {
      return true;
    }
  }
  return false;
}

interface ResendDnsRecord {
  record?: string;
  name?: string;
  type?: string;
  ttl?: string;
  status?: string;
  value?: string;
  priority?: number;
}

interface OrgRow {
  id: string;
  plan_tier?: string;
  company_name?: string;
  branding?: Record<string, unknown> | null;
}

function getSupabaseConfig() {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "")
    .trim()
    .replace(/\/$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return { supabaseUrl, serviceKey };
}

async function fetchAuthedOrg(
  email: string,
  sessionIat?: number
): Promise<{ org: OrgRow | null; rawOrg: ServerOrgRow | null; canManageTeam: boolean; error?: string }> {
  const ctx = await resolveMemberOrgContext(email, { sessionIat });
  if (!ctx) return { org: null, rawOrg: null, canManageTeam: false, error: "Organization not found." };
  return {
    org: {
      id: ctx.org.id,
      plan_tier: ctx.org.plan_tier,
      company_name: ctx.org.company_name,
      branding: ctx.org.branding,
    },
    rawOrg: ctx.org,
    canManageTeam: ctx.perms.canManageTeam,
  };
}

/** The only branding keys this route owns. Nothing else in the document is ever written from here. */
const DOMAIN_BRANDING_KEYS = [
  "_customDomain",
  "_customFromEmail",
  "_resendDomainId",
  "_customDomainStatus",
  "_customDomainRecords",
] as const;

/**
 * Persists the custom-domain keys from `branding` onto the latest stored document. Only those keys
 * are copied, so unrelated settings written by other requests in the meantime are preserved.
 */
async function patchOrgBranding(orgId: string, branding: Record<string, unknown>): Promise<boolean> {
  const { supabaseUrl, serviceKey } = getSupabaseConfig();
  if (!supabaseUrl || !serviceKey) return false;
  const res = await atomicPatchOrgBranding({
    supabaseUrl,
    serviceKey,
    orgId,
    mutate: (cur) => {
      for (const key of DOMAIN_BRANDING_KEYS) {
        if (key in branding) cur[key] = branding[key];
        else delete cur[key];
      }
      return cur;
    },
  });
  if (!res.ok) return false;
  const [{ invalidateOrgContextByOrgId }, { invalidateWorkspaceLoadCacheNow }] = await Promise.all([
    import("@/lib/ecm/ecmServerOrg"),
    import("@/lib/ecm/ecmRedisCache"),
  ]);
  await Promise.all([
    invalidateOrgContextByOrgId(orgId),
    invalidateWorkspaceLoadCacheNow(orgId),
  ]);
  return true;
}

function extractDomainState(branding: Record<string, unknown>) {
  return {
    domain: typeof branding._customDomain === "string" ? branding._customDomain : "",
    fromEmail: typeof branding._customFromEmail === "string" ? branding._customFromEmail : "",
    resendDomainId: typeof branding._resendDomainId === "string" ? branding._resendDomainId : "",
    status: typeof branding._customDomainStatus === "string" ? branding._customDomainStatus : "not_configured",
    records: Array.isArray(branding._customDomainRecords)
      ? (branding._customDomainRecords as ResendDnsRecord[])
      : [],
  };
}

export async function GET(req: Request) {
  const session = getSessionFromRequest(req);
  if (!session?.email) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  const { org, canManageTeam, error } = await fetchAuthedOrg(session.email, session.iat);
  if (!org) {
    return NextResponse.json({ ok: false, error: error || "Organization not found." }, { status: 404 });
  }
  if (!canManageTeam) {
    return NextResponse.json(
      { ok: false, error: "Only Workspace Owners can view custom sending domain settings." },
      { status: 403 }
    );
  }
  const tier = String(org.plan_tier || "starter");
  if (tier !== "firm") {
    return NextResponse.json({
      ok: true,
      planTier: tier,
      domainState: { domain: "", fromEmail: "", resendDomainId: "", status: "not_configured", records: [] },
    });
  }
  const branding = (org.branding && typeof org.branding === "object" ? { ...org.branding } : {}) as Record<
    string,
    unknown
  >;
  const state = extractDomainState(branding);

  // Refresh live status from Resend when pending or when explicitly requested via ?refresh=1
  const urlObj = new URL(req.url);
  const forceRefresh = urlObj.searchParams.get("refresh") === "1";
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (resendKey && state.resendDomainId && (state.status !== "verified" || forceRefresh)) {
    try {
      const r = await fetch(`https://api.resend.com/domains/${encodeURIComponent(state.resendDomainId)}`, {
        headers: { Authorization: `Bearer ${resendKey}` },
        cache: "no-store",
      });
      if (r.ok) {
        const live = await r.json().catch(() => null);
        if (live?.status) {
          branding._customDomainStatus = String(live.status);
          if (Array.isArray(live.records)) {
            branding._customDomainRecords = live.records;
          }
          await patchOrgBranding(org.id, branding);
          return NextResponse.json({
            ok: true,
            planTier: org.plan_tier || "starter",
            domainState: extractDomainState(branding),
          });
        }
      }
    } catch {
      // Return cached state if Resend lookup fails
    }
  }

  return NextResponse.json({
    ok: true,
    planTier: org.plan_tier || "starter",
    domainState: state,
  });
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }
  const session = getSessionFromRequest(req);
  if (!session?.email) {
    return NextResponse.json({ ok: false, error: "Please log in again." }, { status: 401 });
  }

  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (!resendKey) {
    return NextResponse.json({ ok: false, error: "RESEND_API_KEY is not configured on the server." }, { status: 500 });
  }

  const { org, rawOrg, canManageTeam, error } = await fetchAuthedOrg(session.email, session.iat);
  if (!org || !rawOrg) {
    return NextResponse.json({ ok: false, error: error || "Organization not found." }, { status: 404 });
  }
  const lockedRes = requireUnlockedOrg(rawOrg);
  if (lockedRes) return lockedRes;
  if (!canManageTeam) {
    return NextResponse.json(
      { ok: false, error: "Only Workspace Owners can configure custom sending domains." },
      { status: 403 }
    );
  }
  const domainLimit = await checkRateLimitDistributed(`domains_org:${org.id}`, 15, 60 * 60 * 1000);
  if (!domainLimit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many domain configuration requests. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(domainLimit.retryAfterSec) } }
    );
  }

  const tier = String(org.plan_tier || "starter");
  if (tier !== "firm") {
    return NextResponse.json(
      { ok: false, error: "Custom sending domains require the CPA / Firm ($149/mo) plan." },
      { status: 402 }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?: "create" | "verify" | "delete";
    from_email?: string;
  };
  const branding = (org.branding && typeof org.branding === "object" ? { ...org.branding } : {}) as Record<
    string,
    unknown
  >;

  // 1. CREATE / REGISTER DOMAIN IN RESEND
  if (body.action === "create") {
    const rawFrom = (body.from_email || "").trim().toLowerCase();
    const emailMatch = /^[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})$/i.exec(rawFrom);
    if (!emailMatch) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid sender email on your company domain (e.g. tax@yourcompany.com)." },
        { status: 400 }
      );
    }
    const domain = emailMatch[1].toLowerCase();
    if (isReservedOrPublicDomain(domain)) {
      return NextResponse.json(
        {
          ok: false,
          error: `Public or platform domains like ${domain} cannot be verified. Use your own business domain (e.g. tax@yourcompany.com).`,
        },
        { status: 400 }
      );
    }

    // Defense in depth: ensure no other organization already owns this domain
    const { supabaseUrl, serviceKey } = getSupabaseConfig();
    if (supabaseUrl && serviceKey) {
      const conflictRes = await fetch(
        `${supabaseUrl}/rest/v1/ecm_organizations?branding->>_customDomain=eq.${encodeURIComponent(domain)}&id=neq.${encodeURIComponent(org.id)}&select=id&limit=1`,
        {
          headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          cache: "no-store",
        }
      );
      if (conflictRes.ok) {
        const conflicts = (await conflictRes.json().catch(() => [])) as Array<{ id?: string }>;
        if (Array.isArray(conflicts) && conflicts.length > 0) {
          return NextResponse.json(
            {
              ok: false,
              error: "This domain is already registered with another workspace. Please contact support if you own this domain.",
            },
            { status: 409 }
          );
        }
      }
    }

    // If THIS workspace already owns this domain in Resend, just refresh its status and update the from-email
    const existingOwnDomain = typeof branding._customDomain === "string" ? branding._customDomain.toLowerCase() : "";
    const existingOwnId = typeof branding._resendDomainId === "string" ? branding._resendDomainId : "";
    let domainData: Record<string, unknown> = {};

    if (existingOwnDomain === domain && existingOwnId) {
      const detailRes = await fetch(`https://api.resend.com/domains/${encodeURIComponent(existingOwnId)}`, {
        headers: { Authorization: `Bearer ${resendKey}` },
        cache: "no-store",
      });
      if (detailRes.ok) {
        domainData = (await detailRes.json().catch(() => ({}))) as Record<string, unknown>;
      } else {
        domainData = {
          id: existingOwnId,
          status: branding._customDomainStatus || "not_started",
          records: branding._customDomainRecords || [],
        };
      }
    } else {
      // Create domain in Resend — never bind an existing domain on 409 (prevents cross-tenant domain takeover)
      const createRes = await fetch("https://api.resend.com/domains", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name: domain }),
      });
      domainData = (await createRes.json().catch(() => ({}))) as Record<string, unknown>;

      if (!createRes.ok) {
        const errMsg = String(domainData?.message || "");
        if (errMsg.toLowerCase().includes("already") || createRes.status === 409) {
          return NextResponse.json(
            {
              ok: false,
              error: "This domain is already registered with another workspace or email service. Please contact support if you own this domain.",
            },
            { status: 409 }
          );
        }
        return NextResponse.json(
          { ok: false, error: errMsg || `Resend domain creation failed (HTTP ${createRes.status}).` },
          { status: createRes.status >= 400 ? createRes.status : 400 }
        );
      }

      // Clean up any previously registered Resend domain for this workspace so old domains don't leak quota
      if (existingOwnId && existingOwnDomain && existingOwnDomain !== domain) {
        let oldShared = false;
        if (supabaseUrl && serviceKey) {
          const sharedRes = await fetch(
            `${supabaseUrl}/rest/v1/ecm_organizations?branding->>_resendDomainId=eq.${encodeURIComponent(existingOwnId)}&id=neq.${encodeURIComponent(org.id)}&select=id&limit=1`,
            { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, cache: "no-store" }
          ).catch(() => null);
          if (sharedRes?.ok) {
            const rows = (await sharedRes.json().catch(() => [])) as Array<{ id?: string }>;
            oldShared = Array.isArray(rows) && rows.length > 0;
          }
        }
        if (!oldShared) {
          await fetch(`https://api.resend.com/domains/${encodeURIComponent(existingOwnId)}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${resendKey}` },
          }).catch(() => {});
        }
      }
    }

    branding._customDomain = domain;
    branding._customFromEmail = rawFrom;
    branding._resendDomainId = String(domainData.id || "");
    branding._customDomainStatus = String(domainData.status || "not_started");
    branding._customDomainRecords = Array.isArray(domainData.records) ? domainData.records : [];
    const saved = await patchOrgBranding(org.id, branding);
    if (!saved) {
      return NextResponse.json({ ok: false, error: "Could not save custom domain settings." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      domainState: extractDomainState(branding),
    });
  }

  // 2. TRIGGER DNS VERIFICATION IN RESEND
  if (body.action === "verify") {
    const domainId = typeof branding._resendDomainId === "string" ? branding._resendDomainId : "";
    if (!domainId) {
      return NextResponse.json({ ok: false, error: "No custom domain configured yet." }, { status: 400 });
    }

    await fetch(`https://api.resend.com/domains/${encodeURIComponent(domainId)}/verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}` },
    }).catch(() => {});

    const detailRes = await fetch(`https://api.resend.com/domains/${encodeURIComponent(domainId)}`, {
      headers: { Authorization: `Bearer ${resendKey}` },
      cache: "no-store",
    });
    if (!detailRes.ok) {
      return NextResponse.json(
        { ok: false, error: `Resend domain verification check failed (HTTP ${detailRes.status}).` },
        { status: 502 }
      );
    }
    const detail = await detailRes.json().catch(() => null);
    if (detail?.status) {
      branding._customDomainStatus = String(detail.status);
      if (Array.isArray(detail.records)) {
        branding._customDomainRecords = detail.records;
      }
      const saved = await patchOrgBranding(org.id, branding);
      if (!saved) {
        return NextResponse.json({ ok: false, error: "Could not save domain verification status." }, { status: 500 });
      }
    }

    return NextResponse.json({
      ok: true,
      domainState: extractDomainState(branding),
    });
  }

  // 3. REMOVE CUSTOM DOMAIN
  if (body.action === "delete") {
    const domainId = typeof branding._resendDomainId === "string" ? branding._resendDomainId : "";
    if (domainId) {
      // Verify no other org references this Resend domain ID before deleting
      let sharedWithOtherOrg = false;
      const { supabaseUrl, serviceKey } = getSupabaseConfig();
      if (supabaseUrl && serviceKey) {
        const checkRes = await fetch(
          `${supabaseUrl}/rest/v1/ecm_organizations?branding->>_resendDomainId=eq.${encodeURIComponent(domainId)}&id=neq.${encodeURIComponent(org.id)}&select=id&limit=1`,
          { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }, cache: "no-store" }
        ).catch(() => null);
        if (checkRes?.ok) {
          const rows = (await checkRes.json().catch(() => [])) as Array<{ id?: string }>;
          sharedWithOtherOrg = Array.isArray(rows) && rows.length > 0;
        }
      }
      if (!sharedWithOtherOrg) {
        await fetch(`https://api.resend.com/domains/${encodeURIComponent(domainId)}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${resendKey}` },
        }).catch(() => {});
      }
    }
    delete branding._customDomain;
    delete branding._customFromEmail;
    delete branding._resendDomainId;
    delete branding._customDomainStatus;
    delete branding._customDomainRecords;
    const saved = await patchOrgBranding(org.id, branding);
    if (!saved) {
      return NextResponse.json({ ok: false, error: "Could not remove custom domain settings." }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      domainState: extractDomainState(branding),
    });
  }

  return NextResponse.json({ ok: false, error: "Unsupported action." }, { status: 400 });
}
