import { NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import {
  applyClearSessionCookies,
  checkRateLimitDistributed,
  getClientIp,
  getSessionFromRequest,
} from "@/lib/ecm/ecmServerAuth";
import {
  getOrgOwnerEmail,
  getSupabaseServiceConfig,
  invalidateOrgContextCache,
  listChildEntitiesForOwner,
  resolveMemberOrgContext,
  type ServerOrgRow,
} from "@/lib/ecm/ecmServerOrg";
import { readOrgBillingState } from "@/lib/ecm/ecmBillingState";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import {
  matchesConfirmTarget,
  resolveOrgConfirmTarget,
} from "@/lib/admin/founderConfirmGuard";
import {
  checkUserOrphanedForDeletion,
  isFounderProtectedEmail,
} from "@/lib/admin/founderUserGuards";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STORAGE_BUCKET = "ecm-certificates";
const STORAGE_BATCH_SIZE = 100;
const TOKEN_BATCH_SIZE = 50;

function jsonNoStore(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function deleteStoragePathsInBatches(
  cfg: NonNullable<ReturnType<typeof getSupabaseServiceConfig>>,
  paths: string[]
): Promise<{ ok: boolean; removedCount: number }> {
  const uniquePaths = Array.from(
    new Set(
      paths
        .map((p) => (typeof p === "string" ? p.trim().replace(/^storage:/, "") : ""))
        .filter((p) => p.length > 0 && !p.startsWith("http://") && !p.startsWith("https://"))
    )
  );
  if (uniquePaths.length === 0) {
    return { ok: true, removedCount: 0 };
  }

  let removedCount = 0;
  for (let i = 0; i < uniquePaths.length; i += STORAGE_BATCH_SIZE) {
    const batch = uniquePaths.slice(i, i + STORAGE_BATCH_SIZE);
    try {
      const res = await fetch(
        `${cfg.supabaseUrl}/storage/v1/object/${STORAGE_BUCKET}`,
        {
          method: "DELETE",
          headers: cfg.headers,
          body: JSON.stringify({ prefixes: batch }),
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        }
      );
      if (res.ok) {
        removedCount += batch.length;
      }
    } catch {
      // Best-effort per batch; database deletion still proceeds cleanly
    }
  }
  return { ok: true, removedCount };
}

function extractAttachmentPaths(attachments: unknown): string[] {
  if (!Array.isArray(attachments)) return [];
  const found: string[] = [];
  for (const item of attachments) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    if (typeof obj.storagePath === "string" && obj.storagePath.trim()) {
      found.push(obj.storagePath.trim());
    } else if (typeof obj.url === "string" && obj.url.startsWith("storage:")) {
      found.push(obj.url.slice("storage:".length).trim());
    }
  }
  return found;
}

export async function POST(req: Request) {
  try {
    if (!isTrustedRequestOrigin(req)) {
      return jsonNoStore(
        { ok: false, error: "Cross-site requests are not allowed." },
        403
      );
    }

    const ip = getClientIp(req);
    const rl = await checkRateLimitDistributed(
      `delete_workspace:${ip}`,
      5,
      15 * 60_000
    );
    if (!rl.allowed) {
      return jsonNoStore(
        {
          ok: false,
          error: "Too many deletion attempts. Please wait a few minutes and try again.",
        },
        429
      );
    }

    const session = getSessionFromRequest(req);
    if (!session?.email) {
      return jsonNoStore(
        { ok: false, error: "Sign in to delete your workspace." },
        401
      );
    }

    const cfg = getSupabaseServiceConfig();
    if (!cfg) {
      return jsonNoStore(
        { ok: false, error: "Server database configuration is unavailable." },
        503
      );
    }

    const body = (await req.json().catch(() => null)) as {
      confirmText?: string;
      deleteAuthUser?: boolean;
    } | null;

    const confirmText = typeof body?.confirmText === "string" ? body.confirmText : "";
    const deleteAuthUser = body?.deleteAuthUser === true;

    const ctx = await resolveMemberOrgContext(session.email, {
      sessionIat: session.iat,
      skipCache: true,
    });
    if (!ctx?.org?.id) {
      return jsonNoStore(
        { ok: false, error: "Workspace not found." },
        404
      );
    }

    if (!ctx.isOrgOwner || ctx.role !== "owner") {
      return jsonNoStore(
        {
          ok: false,
          code: "owner_required",
          error: "Only the workspace owner can permanently delete this workspace.",
        },
        403
      );
    }

    const orgId = ctx.org.id;

    // Fetch fresh authoritative organization row directly from Supabase
    const orgRes = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=*&limit=1`,
      { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
    );
    if (!orgRes.ok) {
      return jsonNoStore(
        { ok: false, error: "Could not verify workspace details. Please try again." },
        503
      );
    }
    const orgRows = (await orgRes.json().catch(() => [])) as ServerOrgRow[];
    const org = Array.isArray(orgRows) ? orgRows[0] : null;
    if (!org?.id) {
      return jsonNoStore({ ok: false, error: "Workspace not found." }, 404);
    }

    const ownerEmail = getOrgOwnerEmail(org, session.email).trim().toLowerCase();
    if (
      isFounderProtectedEmail(ownerEmail) ||
      isFounderProtectedEmail(session.email)
    ) {
      return jsonNoStore(
        {
          ok: false,
          code: "founder_protected",
          error: "Protected founder accounts cannot be deleted from self-serve settings.",
        },
        403
      );
    }

    const expectedCompanyName = resolveOrgConfirmTarget(org.company_name);
    if (!matchesConfirmTarget(confirmText, expectedCompanyName)) {
      return jsonNoStore(
        {
          ok: false,
          code: "confirm_mismatch",
          error: `Type "${expectedCompanyName}" to confirm permanent workspace deletion.`,
        },
        400
      );
    }

    // Prevent deleting a parent firm workspace while child client entities still exist
    if (org.plan_tier === "firm") {
      const childEntities = await listChildEntitiesForOwner(org);
      if (childEntities.length > 0) {
        return jsonNoStore(
          {
            ok: false,
            code: "child_entities_exist",
            error: `Remove your ${childEntities.length} client ${
              childEntities.length === 1 ? "entity" : "entities"
            } first so each client's certificates can be exported before deletion.`,
          },
          409
        );
      }
    }

    // Block deletion if an active auto-renewing paid subscription is still running
    const branding =
      org.branding && typeof org.branding === "object"
        ? (org.branding as Record<string, unknown>)
        : {};
    const isFounderComp = branding._founderComp === true;
    const billing = readOrgBillingState(org);
    const hasAutoRenewingSubscription =
      Boolean(billing.dodoSubscriptionId) &&
      !isFounderComp &&
      !billing.cancelAtPeriodEnd &&
      (billing.subscriptionStatus === "active" ||
        billing.subscriptionStatus === "trialing");

    if (hasAutoRenewingSubscription) {
      return jsonNoStore(
        {
          ok: false,
          code: "active_subscription",
          error:
            "Cancel your active subscription in Plan & Billing before deleting your workspace so you are not billed again.",
        },
        409
      );
    }

    // Gather all related records, team member emails (for cache invalidation), and storage paths
    const [customersRes, certsRes, teamRes, threadsRes] = await Promise.all([
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&select=id,upload_token`,
        { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
      ),
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_certificates?org_id=eq.${encodeURIComponent(orgId)}&select=id,file_path`,
        { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
      ),
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_team_members?org_id=eq.${encodeURIComponent(orgId)}&select=email`,
        { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
      ),
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_support_threads?org_id=eq.${encodeURIComponent(orgId)}&select=id`,
        { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
      ),
    ]);

    const customers = customersRes.ok
      ? ((await customersRes.json().catch(() => [])) as Array<{
          id?: string;
          upload_token?: string | null;
        }>)
      : [];
    const certs = certsRes.ok
      ? ((await certsRes.json().catch(() => [])) as Array<{
          id?: string;
          file_path?: string | null;
        }>)
      : [];
    const teamRows = teamRes.ok
      ? ((await teamRes.json().catch(() => [])) as Array<{ email?: string | null }>)
      : [];
    const threadRows = threadsRes.ok
      ? ((await threadsRes.json().catch(() => [])) as Array<{ id?: string }>)
      : [];

    const storagePaths: string[] = [];
    for (const cert of certs) {
      if (typeof cert.file_path === "string" && cert.file_path.trim()) {
        storagePaths.push(cert.file_path.trim());
      }
    }
    if (typeof branding.logoStoragePath === "string" && branding.logoStoragePath.trim()) {
      storagePaths.push(branding.logoStoragePath.trim());
    }

    // Legacy support ticket attachments stored in branding JSONB
    if (Array.isArray(branding._supportTickets)) {
      for (const ticket of branding._supportTickets) {
        if (!ticket || typeof ticket !== "object") continue;
        const msgs = (ticket as { messages?: unknown }).messages;
        if (Array.isArray(msgs)) {
          for (const msg of msgs) {
            if (msg && typeof msg === "object") {
              storagePaths.push(
                ...extractAttachmentPaths((msg as { attachments?: unknown }).attachments)
              );
            }
          }
        }
      }
    }

    // Dedicated support message attachments in ecm_support_messages
    const threadIds = threadRows
      .map((t) => (typeof t.id === "string" ? t.id.trim() : ""))
      .filter(Boolean);
    if (threadIds.length > 0) {
      for (let i = 0; i < threadIds.length; i += TOKEN_BATCH_SIZE) {
        const batch = threadIds.slice(i, i + TOKEN_BATCH_SIZE);
        const inClause = batch.map((id) => encodeURIComponent(id)).join(",");
        const msgRes = await fetch(
          `${cfg.supabaseUrl}/rest/v1/ecm_support_messages?thread_id=in.(${inClause})&select=attachments`,
          { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
        ).catch(() => null);
        if (msgRes?.ok) {
          const msgs = (await msgRes.json().catch(() => [])) as Array<{
            attachments?: unknown;
          }>;
          for (const m of msgs) {
            storagePaths.push(...extractAttachmentPaths(m.attachments));
          }
        }
      }
    }

    // Portal submissions linked to this org's customer upload tokens
    const uploadTokens = Array.from(
      new Set(
        customers
          .map((c) => (typeof c.upload_token === "string" ? c.upload_token.trim() : ""))
          .filter(Boolean)
      )
    );
    if (uploadTokens.length > 0) {
      for (let i = 0; i < uploadTokens.length; i += TOKEN_BATCH_SIZE) {
        const batch = uploadTokens.slice(i, i + TOKEN_BATCH_SIZE);
        const inClause = batch.map((t) => encodeURIComponent(t)).join(",");
        const subRes = await fetch(
          `${cfg.supabaseUrl}/rest/v1/ecm_portal_submissions?upload_token=in.(${inClause})&select=storage_path`,
          { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
        ).catch(() => null);
        if (subRes?.ok) {
          const subs = (await subRes.json().catch(() => [])) as Array<{
            storage_path?: string | null;
          }>;
          for (const s of subs) {
            if (typeof s.storage_path === "string" && s.storage_path.trim()) {
              storagePaths.push(s.storage_path.trim());
            }
          }
        }
      }
    }

    // 1. Purge uploaded files from private Supabase Storage bucket
    const storageResult = await deleteStoragePathsInBatches(cfg, storagePaths);

    // 2. Delete portal submission rows (not FK-linked to ecm_organizations)
    if (uploadTokens.length > 0) {
      for (let i = 0; i < uploadTokens.length; i += TOKEN_BATCH_SIZE) {
        const batch = uploadTokens.slice(i, i + TOKEN_BATCH_SIZE);
        const inClause = batch.map((t) => encodeURIComponent(t)).join(",");
        await fetch(
          `${cfg.supabaseUrl}/rest/v1/ecm_portal_submissions?upload_token=in.(${inClause})`,
          { method: "DELETE", headers: cfg.headers, cache: "no-store" }
        ).catch(() => {});
      }
    }

    // 3. Delete workspace sync snapshots (not FK-linked to ecm_organizations)
    const snapshotDeletes: Promise<unknown>[] = [
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_id=eq.${encodeURIComponent(orgId)}`,
        { method: "DELETE", headers: cfg.headers, cache: "no-store" }
      ).catch(() => {}),
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_email=eq.${encodeURIComponent(`workspace:${orgId}`)}`,
        { method: "DELETE", headers: cfg.headers, cache: "no-store" }
      ).catch(() => {}),
    ];
    if (ownerEmail) {
      snapshotDeletes.push(
        fetch(
          `${cfg.supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_email=eq.${encodeURIComponent(ownerEmail)}`,
          { method: "DELETE", headers: cfg.headers, cache: "no-store" }
        ).catch(() => {})
      );
    }
    await Promise.all(snapshotDeletes);

    // 4. Delete the organization row (ON DELETE CASCADE removes all tenant tables including audit logs)
    const delOrgRes = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}`,
      {
        method: "DELETE",
        headers: cfg.headers,
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      }
    );
    if (!delOrgRes.ok) {
      return jsonNoStore(
        {
          ok: false,
          error: "Could not complete workspace deletion. Please try again or contact support.",
        },
        500
      );
    }

    // 5. Invalidate Redis caches for the owner, all team members, and the workspace
    const emailsToInvalidate = new Set<string>([session.email.trim().toLowerCase()]);
    if (ownerEmail) emailsToInvalidate.add(ownerEmail);
    if (org.reply_to_email) emailsToInvalidate.add(org.reply_to_email.trim().toLowerCase());
    for (const row of teamRows) {
      if (typeof row.email === "string" && row.email.trim()) {
        emailsToInvalidate.add(row.email.trim().toLowerCase());
      }
    }
    await Promise.all([
      invalidateWorkspaceLoadCacheNow(orgId).catch(() => {}),
      ...Array.from(emailsToInvalidate).map((e) =>
        invalidateOrgContextCache(e).catch(() => {})
      ),
    ]);

    // 6. Optionally remove the Supabase Auth login if orphaned (no other orgs or team seats)
    let authUserDeleted = false;
    if (deleteAuthUser && org.owner_user_id) {
      const orphanCheck = await checkUserOrphanedForDeletion(
        cfg,
        org.owner_user_id,
        ownerEmail
      );
      if (orphanCheck.ok && orphanCheck.orphaned) {
        const delAuthRes = await fetch(
          `${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(org.owner_user_id)}`,
          {
            method: "DELETE",
            headers: cfg.headers,
            cache: "no-store",
            signal: AbortSignal.timeout(8000),
          }
        ).catch(() => null);
        if (delAuthRes?.ok || delAuthRes?.status === 404) {
          authUserDeleted = true;
          if (ownerEmail) {
            await fetch(
              `${cfg.supabaseUrl}/rest/v1/ecm_verification_codes?email=eq.${encodeURIComponent(ownerEmail)}`,
              { method: "DELETE", headers: cfg.headers, cache: "no-store" }
            ).catch(() => {});
          }
        }
      }
    }

    // 7. Record non-PII deletion proof in ecm_workspace_deletion_logs (non-fatal pre-migration)
    await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_workspace_deletion_logs`, {
      method: "POST",
      headers: { ...cfg.headers, Prefer: "return=minimal" },
      body: JSON.stringify({
        deleted_org_id: orgId,
        deleted_by_role: "owner",
        deletion_source: "self_serve",
        customers_removed: customers.length,
        certificates_removed: certs.length,
        storage_objects_removed: storageResult.removedCount,
        auth_user_deleted: authUserDeleted,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    }).catch(() => {});

    const res = jsonNoStore({
      ok: true,
      deletedOrgId: orgId,
      customersRemoved: customers.length,
      certificatesRemoved: certs.length,
      storageObjectsRemoved: storageResult.removedCount,
      authUserDeleted,
    });
    applyClearSessionCookies(res.headers);
    return res;
  } catch {
    return jsonNoStore(
      { ok: false, error: "Unexpected error while deleting workspace. Please try again." },
      500
    );
  }
}
