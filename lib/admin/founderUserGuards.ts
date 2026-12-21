import { FOUNDER_ADMIN_EMAIL } from "@/lib/admin/founderLocalGuard";
import { escapeLikePattern } from "@/lib/ecm/ecmServerAuth";
import type { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";

export type AdminSupabaseConfig = NonNullable<ReturnType<typeof getSupabaseServiceConfig>>;

export interface AuthUserLookupResult {
  ok: true;
  id: string;
  email: string;
}

export type AuthUserLookupOutcome =
  | AuthUserLookupResult
  | { ok: false; status: 404 | 500; error: string };

export function isFounderProtectedEmail(email: string | null | undefined): boolean {
  if (!FOUNDER_ADMIN_EMAIL) return false;
  const clean = (email || "").trim().toLowerCase();
  return Boolean(clean && clean === FOUNDER_ADMIN_EMAIL);
}

/**
 * Fetches the authoritative user record directly from Supabase Auth by ID
 * so safety guards never rely on client-supplied email fields.
 */
export async function fetchAuthUserById(
  cfg: AdminSupabaseConfig,
  userId: string
): Promise<AuthUserLookupOutcome> {
  const cleanId = userId.trim();
  if (!cleanId) {
    return { ok: false, status: 404, error: "User login not found." };
  }
  try {
    const res = await fetch(
      `${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(cleanId)}`,
      {
        headers: cfg.headers,
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      }
    );
    if (res.status === 404) {
      return { ok: false, status: 404, error: "User login not found." };
    }
    if (!res.ok) {
      return { ok: false, status: 500, error: "Could not verify user login record." };
    }
    const data = (await res.json().catch(() => null)) as {
      id?: string;
      email?: string;
    } | null;
    if (!data?.id) {
      return { ok: false, status: 404, error: "User login not found." };
    }
    return {
      ok: true,
      id: String(data.id),
      email: String(data.email || "").trim().toLowerCase(),
    };
  } catch {
    return { ok: false, status: 500, error: "Could not verify user login record." };
  }
}

export type OrphanCheckOutcome =
  | { ok: true; orphaned: true }
  | { ok: true; orphaned: false; reason: string }
  | { ok: false; error: string };

/**
 * Verifies on the server that a user login owns no organization and holds no
 * team seat (active or invited) before allowing permanent deletion.
 * Fails closed if any database check errors so an active account is never deleted blindly.
 */
export async function checkUserOrphanedForDeletion(
  cfg: AdminSupabaseConfig,
  userId: string,
  actualEmail: string
): Promise<OrphanCheckOutcome> {
  const cleanId = userId.trim();
  const cleanEmail = actualEmail.trim().toLowerCase();
  const escapedEmail = cleanEmail ? encodeURIComponent(escapeLikePattern(cleanEmail)) : "";

  const queries: Array<{ label: string; url: string }> = [
    {
      label: "owned_org_by_id",
      url: `${cfg.supabaseUrl}/rest/v1/ecm_organizations?owner_user_id=eq.${encodeURIComponent(cleanId)}&select=id,company_name&limit=1`,
    },
    {
      label: "team_seat_by_id",
      url: `${cfg.supabaseUrl}/rest/v1/ecm_team_members?user_id=eq.${encodeURIComponent(cleanId)}&select=id,org_id,role&limit=1`,
    },
  ];

  if (escapedEmail) {
    queries.push(
      {
        label: "owned_org_by_reply_email",
        url: `${cfg.supabaseUrl}/rest/v1/ecm_organizations?reply_to_email=ilike.${escapedEmail}&select=id,company_name&limit=1`,
      },
      {
        label: "owned_org_by_branding_email",
        url: `${cfg.supabaseUrl}/rest/v1/ecm_organizations?branding->>_ownerEmail=ilike.${escapedEmail}&select=id,company_name&limit=1`,
      },
      {
        label: "team_seat_by_email",
        url: `${cfg.supabaseUrl}/rest/v1/ecm_team_members?email=ilike.${escapedEmail}&select=id,org_id,role&limit=1`,
      }
    );
  }

  try {
    const results = await Promise.all(
      queries.map(async (q) => {
        const res = await fetch(q.url, {
          headers: cfg.headers,
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) {
          return { label: q.label, ok: false as const, rows: [] as Array<Record<string, unknown>> };
        }
        const rows = (await res.json().catch(() => null)) as Array<Record<string, unknown>> | null;
        if (!Array.isArray(rows)) {
          return { label: q.label, ok: false as const, rows: [] as Array<Record<string, unknown>> };
        }
        return { label: q.label, ok: true as const, rows };
      })
    );

    if (results.some((r) => !r.ok)) {
      return {
        ok: false,
        error: "Could not verify whether this login is linked to a company or team. Deletion blocked for safety.",
      };
    }

    for (const r of results) {
      if (r.rows.length > 0) {
        if (r.label.startsWith("owned_org")) {
          const companyName = String(r.rows[0].company_name || "").trim();
          return {
            ok: true,
            orphaned: false,
            reason: companyName
              ? `Cannot delete this login because it still owns "${companyName}". Delete the company first.`
              : "Cannot delete this login because it still owns a company. Delete the company first.",
          };
        }
        return {
          ok: true,
          orphaned: false,
          reason:
            "Cannot delete this login because it is still assigned to a team seat. Remove the team seat first.",
        };
      }
    }

    return { ok: true, orphaned: true };
  } catch {
    return {
      ok: false,
      error: "Could not verify whether this login is linked to a company or team. Deletion blocked for safety.",
    };
  }
}
