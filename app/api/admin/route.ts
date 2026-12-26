import {
  SUPPORT_ATTACHMENT_MAX_BYTES,
  SUPPORT_ATTACHMENTS_MAX_COUNT,
  SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES,
  sniffUploadMime,
} from "@/lib/ecm/ecmUploadLimits";
import { describeNewPasswordProblem } from "@/lib/ecm/ecmPasswordPolicy";
import crypto from "crypto";
import { NextResponse } from "next/server";
import { FOUNDER_ADMIN_EMAIL, requireLocalFounder } from "@/lib/admin/founderLocalGuard";
import {
  checkUserOrphanedForDeletion,
  fetchAuthUserById,
  isFounderProtectedEmail,
} from "@/lib/admin/founderUserGuards";
import {
  matchesConfirmTarget,
  resolveCustomerConfirmTarget,
  resolveOrgConfirmTarget,
} from "@/lib/admin/founderConfirmGuard";
import { sendFounderTriggeredPasswordReset } from "@/lib/ecm/ecmPasswordReset";
import { resolveApprovedCustomerStatus } from "@/lib/ecm/ecmCertStatus";
import { fetchAllSupabaseRows, fetchSupabasePage } from "@/lib/admin/founderPagination";
import {
  buildBulkPartialWarning,
  combineWarnings,
  fetchWithTimeout,
  isTimeoutError,
  runInControlledBatches,
} from "@/lib/admin/founderBatch";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { enforceFounderWriteRateLimit } from "@/lib/admin/founderRateLimit";
import { requireSupportDeskFounder } from "@/lib/admin/supportDeskAuth";
import { getSupabaseServiceConfig, invalidateOrgContextByOrgId, normalizeRole } from "@/lib/ecm/ecmServerOrg";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { ECM_PLAN_LIMITS, getEffectivePlanLimits, getPlanPriceUsd } from "@/lib/ecm/ecmTypes";
import { readOrgBillingState, stripTypedBillingColumns } from "@/lib/ecm/ecmBillingState";
import { listResendLeads } from "@/lib/tax/readinessHelper";
import {
  AdminSupportThreadItem,
  normalizeSupportPriority,
  normalizeSupportStatus,
  readSupportThreadsFromBranding,
  SupportAttachment,
  SupportChatMessage,
  SupportThreadState,
  upsertSupportThread,
} from "@/lib/ecm/ecmSupportTypes";
import {
  hydrateSupportThreadsAttachments,
  uploadSupportAttachmentToStorage,
} from "@/lib/ecm/ecmSupportStorage";
import { sendFounderDirectEmail, sendSupportCustomerReplyEmail } from "@/lib/ecm/ecmSupportEmail";
import {
  findSupportThreadByTicketId,
  listAllAdminSupportThreadsFromTable,
  PUBLIC_CONTACT_ORG_ID,
  upsertSupportThreadToTable,
} from "@/lib/ecm/ecmSupportStore";
import {
  getSupportDeskSettings,
  saveSiteControlsAndAnnouncement,
} from "@/lib/ecm/ecmSupportSettings";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type PlanTier = "starter" | "growth" | "firm";
type SubStatus = "trialing" | "active" | "on_hold" | "cancelled" | "expired" | "pending_payment";

function calcOrgMrr(plan: string, status: string, interval: string, isComp: boolean): number {
  if (status !== "active" || isComp) return 0;
  const tier: PlanTier = plan === "growth" || plan === "firm" ? plan : "starter";
  if (interval === "annual") {
    return Math.round((getPlanPriceUsd(tier, "annual") / 12) * 100) / 100;
  }
  return getPlanPriceUsd(tier, "monthly");
}

async function fetchJsonResult<T>(
  url: string,
  headers: Record<string, string>,
  label: string,
  warnings: string[]
): Promise<T | null> {
  try {
    const res = await fetchWithTimeout(url, { headers, cache: "no-store" });
    if (!res.ok) {
      warnings.push(`${label} failed (HTTP ${res.status})`);
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    warnings.push(`${label} error: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

async function fetchJson<T>(url: string, headers: Record<string, string>): Promise<T | null> {
  try {
    const res = await fetchWithTimeout(url, { headers, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function fetchAllAuthUsers(
  cfg: NonNullable<ReturnType<typeof getSupabaseServiceConfig>>,
  warnings: string[]
): Promise<Array<Record<string, unknown>>> {
  const all: Array<Record<string, unknown>> = [];
  const perPage = 1000;
  const maxPages = 50;
  for (let page = 1; page <= maxPages; page++) {
    const res = await fetchJsonResult<{ users?: Array<Record<string, unknown>> }>(
      `${cfg.supabaseUrl}/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
      cfg.headers,
      `auth.users page ${page}`,
      warnings
    );
    const batch = Array.isArray(res?.users) ? res.users : [];
    all.push(...batch);
    if (batch.length < perPage) break;
    if (page === maxPages) {
      warnings.push(`auth.users reached the ${all.length.toLocaleString()}-row safety limit.`);
    }
  }
  return all;
}

async function invalidateAdminOrgCaches(orgId: string, _orgEmail?: string | null) {
  void _orgEmail;
  await Promise.all([
    invalidateOrgContextByOrgId(orgId).catch(() => {}),
    invalidateWorkspaceLoadCacheNow(orgId).catch(() => {}),
  ]);
}

async function deleteStoragePaths(
  cfg: NonNullable<ReturnType<typeof getSupabaseServiceConfig>>,
  paths: string[]
) {
  const cleanPaths = paths.map((p) => p.trim()).filter(Boolean);
  if (cleanPaths.length === 0) return;
  await fetchWithTimeout(`${cfg.supabaseUrl}/storage/v1/object/ecm-certificates`, {
    method: "DELETE",
    headers: cfg.headers,
    body: JSON.stringify({ prefixes: cleanPaths }),
  }).catch(() => {});
}


async function logFounderAudit(
  cfg: NonNullable<ReturnType<typeof getSupabaseServiceConfig>>,
  orgId: string,
  action: string,
  details: string,
  customerId?: string | null
) {
  await writeAuditEvent(cfg, {
    orgId,
    customerId: customerId || null,
    actor: `${FOUNDER_ADMIN_EMAIL} (Founder Admin)`,
    action,
    details,
  });
}

async function requireFounderSession(req: Request) {
  const deskAuth = await requireSupportDeskFounder(req);
  if (deskAuth.ok) return deskAuth;
  return requireLocalFounder(req);
}

export async function GET(req: Request) {
  const auth = await requireFounderSession(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json(
      { ok: false, error: "Supabase service credentials missing." },
      { status: 500 }
    );
  }

  const reqUrl = new URL(req.url);
  if (reqUrl.searchParams.get("scope") === "preview_org") {
    const orgId = String(reqUrl.searchParams.get("orgId") || "").trim();
    if (!orgId) {
      return NextResponse.json({ ok: false, error: "orgId required." }, { status: 400 });
    }
    const [orgRows, custRes, certRes, teamRes, auditRows, emailRows] = await Promise.all([
      fetchJson<Array<Record<string, unknown>>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=*&limit=1`,
        cfg.headers
      ),
      fetchAllSupabaseRows({
        baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=created_at.desc`,
        headers: cfg.headers,
        label: "preview ecm_customers",
      }),
      fetchAllSupabaseRows({
        baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_certificates?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=uploaded_at.desc`,
        headers: cfg.headers,
        label: "preview ecm_certificates",
      }),
      fetchAllSupabaseRows({
        baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_team_members?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=added_at.asc`,
        headers: cfg.headers,
        label: "preview ecm_team_members",
      }),
      fetchJson<Array<Record<string, unknown>>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_audit_events?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=created_at.desc&limit=120`,
        cfg.headers
      ),
      fetchJson<Array<Record<string, unknown>>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?org_id=eq.${encodeURIComponent(orgId)}&select=*&order=sent_at.desc&limit=60`,
        cfg.headers
      ),
    ]);
    const custRows = custRes.rows;
    const certRows = certRes.rows;
    const teamRows = teamRes.rows;
    const orgRow = orgRows?.[0];
    if (!orgRow) {
      return NextResponse.json({ ok: false, error: "Organization not found." }, { status: 404 });
    }
    const branding =
      orgRow.branding && typeof orgRow.branding === "object"
        ? (orgRow.branding as Record<string, unknown>)
        : {};
    const billing = readOrgBillingState(orgRow);
    const planLimit = ECM_PLAN_LIMITS[billing.planTier];
    const certsList = Array.isArray(certRows) ? certRows : [];
    const certByCustomer = new Map<string, Record<string, unknown>>();
    for (const ct of certsList) {
      const cid = String(ct.customer_id || "");
      if (cid && !certByCustomer.has(cid)) certByCustomer.set(cid, ct);
    }
    const customersList = (Array.isArray(custRows) ? custRows : []).map((c) => {
      const cid = String(c.id || "");
      const latestCert = certByCustomer.get(cid) || null;
      return {
        id: cid,
        customerCode: c.customer_code ? String(c.customer_code) : "",
        companyName: String(c.company_name || ""),
        contactName: String(c.contact_name || ""),
        contactEmail: String(c.contact_email || ""),
        stateCode: String(c.state_code || ""),
        status: String(c.status || "missing"),
        createdAt: String(c.created_at || ""),
        certificate: latestCert
          ? {
              id: String(latestCert.id || ""),
              formNumber: String(latestCert.form_number || ""),
              taxId: String(latestCert.tax_id || ""),
              fileName: String(latestCert.file_name || ""),
              filePath: String(latestCert.file_path || ""),
              reviewStatus: String(latestCert.review_status || "pending_review"),
              expirationDate: latestCert.expiration_date ? String(latestCert.expiration_date) : null,
              uploadedAt: String(latestCert.uploaded_at || ""),
            }
          : null,
      };
    });
    return NextResponse.json(
      {
        ok: true,
        preview: {
          org: {
            id: String(orgRow.id),
            companyName: String(orgRow.company_name || "Workspace"),
            replyToEmail: String(orgRow.reply_to_email || ""),
            planTier: billing.planTier,
            planLabel: planLimit.label,
            subscriptionStatus: billing.subscriptionStatus,
            billingInterval: billing.billingInterval,
            trialEndsAt: billing.trialEndsAt || null,
            currentPeriodEnd: billing.currentPeriodEnd || null,
            nexusStates: Array.isArray(branding._nexusStates) ? branding._nexusStates : [],
            autoRemindersEnabled: branding.autoRemindersEnabled !== false,
            reminderDays: Array.isArray(orgRow.reminder_days) ? orgRow.reminder_days : [60, 30, 7],
          },
          customers: customersList,
          teamMembers: (Array.isArray(teamRows) ? teamRows : []).map((m) => ({
            id: String(m.id || ""),
            name: String(m.name || ""),
            email: String(m.email || ""),
            role: normalizeRole(String(m.role || "operator")),
            status: m.status === "invited" ? "invited" : "active",
          })),
          auditEvents: (Array.isArray(auditRows) ? auditRows : []).map((a) => ({
            id: String(a.id || ""),
            actor: String(a.actor || ""),
            action: String(a.action || ""),
            details: String(a.details || ""),
            createdAt: String(a.created_at || ""),
          })),
          emailLogs: (Array.isArray(emailRows) ? emailRows : []).map((e) => ({
            id: String(e.id || ""),
            recipientEmail: String(e.recipient_email || ""),
            recipientCompany: String(e.recipient_company || ""),
            subject: String(e.subject || ""),
            deliveryStatus: String(e.delivery_status || ""),
            sentAt: String(e.sent_at || ""),
          })),
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  if (reqUrl.searchParams.get("scope") === "support") {
    const tableRes = await listAllAdminSupportThreadsFromTable();
    let allThreads: AdminSupportThreadItem[] = [];
    if (tableRes.ok) {
      allThreads = tableRes.threads;
    } else {
      const orgRes = await fetchAllSupabaseRows({
        baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_organizations?select=id,company_name,reply_to_email,plan_tier,subscription_status,branding&order=created_at.desc`,
        headers: cfg.headers,
        label: "support fallback ecm_organizations",
      });
      const orgRows = orgRes.rows;
      for (const org of Array.isArray(orgRows) ? orgRows : []) {
        const branding =
          org.branding && typeof org.branding === "object"
            ? (org.branding as Record<string, unknown>)
            : {};
        const list = readSupportThreadsFromBranding(branding);
        for (const item of list) {
          allThreads.push({
            ...item,
            orgId: String(org.id || item.orgId || ""),
            companyName: String(org.company_name || item.companyName || "Workspace"),
            planTier: String(org.plan_tier || "starter"),
            subscriptionStatus: String(org.subscription_status || "trialing"),
          });
        }
      }
    }
    const hydratedAdminThreads = await hydrateSupportThreadsAttachments(allThreads);
    allThreads.splice(0, allThreads.length, ...hydratedAdminThreads);
    allThreads.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    const unreadCount = allThreads.reduce((sum, t) => sum + (t.unreadByAdmin || 0), 0);
    const ratedThreads = allThreads.filter((t) => typeof t.rating === "number" && t.rating >= 1);
    const avgRating =
      ratedThreads.length > 0
        ? Math.round(
            (ratedThreads.reduce((sum, t) => sum + (t.rating || 0), 0) / ratedThreads.length) * 10
          ) / 10
        : null;
    return NextResponse.json(
      {
        ok: true,
        threads: allThreads,
        unreadCount,
        reviewCount: ratedThreads.length,
        avgRating,
        serverTime: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  // On-demand pagination for large tables (certificates, email_logs, audit_events, webhook_events, org_customers)
  if (reqUrl.searchParams.get("scope") === "page") {
    const table = String(reqUrl.searchParams.get("table") || "").trim();
    const rawOffset = Number(reqUrl.searchParams.get("offset") ?? 0);
    const rawLimit = Number(reqUrl.searchParams.get("limit") ?? 250);
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(500, Math.floor(rawLimit))) : 250;
    const orgIdParam = String(reqUrl.searchParams.get("orgId") || "").trim();

    const pageEndpoints: Record<string, string> = {
      certificates: `${cfg.supabaseUrl}/rest/v1/ecm_certificates?select=*&order=uploaded_at.desc`,
      email_logs: `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?select=*&order=sent_at.desc`,
      audit_events: `${cfg.supabaseUrl}/rest/v1/ecm_audit_events?select=*&order=created_at.desc`,
      webhook_events: `${cfg.supabaseUrl}/rest/v1/ecm_webhook_events?select=*&order=processed_at.desc`,
    };

    let targetUrl = pageEndpoints[table] || "";
    if (table === "org_customers") {
      if (!orgIdParam) {
        return NextResponse.json({ ok: false, error: "orgId required for org_customers." }, { status: 400 });
      }
      targetUrl = `${cfg.supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(orgIdParam)}&select=*&order=created_at.desc`;
    }
    if (!targetUrl) {
      return NextResponse.json({ ok: false, error: `Unsupported page table: ${table}` }, { status: 400 });
    }

    const pageRes = await fetchSupabasePage({
      baseUrl: targetUrl,
      headers: cfg.headers,
      limit,
      offset,
    });
    if (!pageRes.ok) {
      return NextResponse.json(
        { ok: false, error: `Could not load ${table} page (HTTP ${pageRes.status ?? 500}).` },
        { status: 500 }
      );
    }

    const orgNameMap = new Map<string, string>();
    if (table !== "org_customers" && pageRes.rows.length > 0) {
      const uniqueOrgIds = Array.from(
        new Set(pageRes.rows.map((r) => String(r.org_id || "").trim()).filter(Boolean))
      );
      if (uniqueOrgIds.length > 0) {
        const orgNameRows = await fetchJson<Array<{ id: string; company_name?: string; reply_to_email?: string }>>(
          `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=in.(${uniqueOrgIds.map(encodeURIComponent).join(",")})&select=id,company_name,reply_to_email`,
          cfg.headers
        );
        for (const o of Array.isArray(orgNameRows) ? orgNameRows : []) {
          if (o?.id) orgNameMap.set(o.id, String(o.company_name || o.reply_to_email || "Unknown"));
        }
      }
    }

    let items: unknown[] = [];
    if (table === "certificates") {
      items = pageRes.rows.map((ct) => ({
        id: String(ct.id),
        orgId: String(ct.org_id),
        orgName: orgNameMap.get(String(ct.org_id)) || "Unknown",
        customerId: String(ct.customer_id),
        buyerLegalName: String(ct.buyer_legal_name || ""),
        stateCode: String(ct.state_code || ""),
        formNumber: String(ct.form_number || ""),
        fileName: String(ct.file_name || ""),
        filePath: String(ct.file_path || ""),
        fileSizeBytes: Number(ct.file_size_bytes || 0),
        taxId: String(ct.tax_id || ""),
        reviewStatus: String(ct.review_status || "pending_review"),
        validationScore: Number(ct.validation_score || 0),
        expirationDate: ct.expiration_date ? String(ct.expiration_date) : null,
        uploadedAt: String(ct.uploaded_at || ""),
      }));
    } else if (table === "email_logs") {
      items = pageRes.rows.map((e) => ({
        id: String(e.id),
        orgId: String(e.org_id),
        orgName: orgNameMap.get(String(e.org_id)) || "Unknown",
        recipientEmail: String(e.recipient_email || ""),
        recipientCompany: String(e.recipient_company || ""),
        emailType: String(e.email_type || ""),
        subject: String(e.subject || ""),
        deliveryStatus: String(e.delivery_status || ""),
        sentAt: String(e.sent_at || ""),
      }));
    } else if (table === "audit_events") {
      items = pageRes.rows.map((a) => ({
        id: String(a.id),
        orgId: String(a.org_id),
        orgName: orgNameMap.get(String(a.org_id)) || "Unknown",
        actor: String(a.actor || ""),
        action: String(a.action || ""),
        details: String(a.details || ""),
        createdAt: String(a.created_at || ""),
      }));
    } else if (table === "webhook_events") {
      items = pageRes.rows.map((w) => ({
        webhookId: String(w.webhook_id || ""),
        eventType: String(w.event_type || ""),
        status: String(w.status || "processed"),
        orgId: w.org_id ? String(w.org_id) : null,
        orgName: w.org_id ? orgNameMap.get(String(w.org_id)) || null : null,
        errorMessage: w.error_message ? String(w.error_message) : null,
        processedAt: String(w.processed_at || ""),
      }));
    } else if (table === "org_customers") {
      items = pageRes.rows.map((c) => ({
        id: String(c.id),
        customerCode: c.customer_code ? String(c.customer_code) : "",
        companyName: String(c.company_name || ""),
        contactName: String(c.contact_name || ""),
        contactEmail: String(c.contact_email || ""),
        stateCode: String(c.state_code || ""),
        status: String(c.status || "missing"),
        createdAt: String(c.created_at || ""),
      }));
    }

    return NextResponse.json(
      {
        ok: true,
        table,
        items,
        offset,
        limit,
        totalCount: pageRes.totalCount ?? offset + items.length,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  const warnings: string[] = [];
  const [
    orgsRes,
    customersRes,
    certsRes,
    teamRes,
    emailsRes,
    auditsRes,
    webhooksRes,
    authUsers,
  ] = await Promise.all([
    fetchAllSupabaseRows({
      baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_organizations?select=*&order=created_at.desc`,
      headers: cfg.headers,
      label: "ecm_organizations",
      warnings,
    }),
    fetchAllSupabaseRows({
      baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_customers?select=*&order=created_at.desc`,
      headers: cfg.headers,
      label: "ecm_customers",
      warnings,
    }),
    fetchAllSupabaseRows({
      baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_certificates?select=*&order=uploaded_at.desc`,
      headers: cfg.headers,
      label: "ecm_certificates",
      warnings,
    }),
    fetchAllSupabaseRows({
      baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_team_members?select=*&order=added_at.desc`,
      headers: cfg.headers,
      label: "ecm_team_members",
      warnings,
    }),
    fetchAllSupabaseRows({
      baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?select=*&order=sent_at.desc`,
      headers: cfg.headers,
      label: "ecm_email_logs",
      warnings,
    }),
    fetchSupabasePage({
      baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_audit_events?select=*&order=created_at.desc`,
      headers: cfg.headers,
      limit: 250,
      offset: 0,
      label: "ecm_audit_events",
      warnings,
    }),
    fetchSupabasePage({
      baseUrl: `${cfg.supabaseUrl}/rest/v1/ecm_webhook_events?select=*&order=processed_at.desc`,
      headers: cfg.headers,
      limit: 200,
      offset: 0,
      label: "ecm_webhook_events",
      warnings,
    }),
    fetchAllAuthUsers(cfg, warnings),
  ]);
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  const marketingLeads = resendKey ? await listResendLeads(resendKey) : [];

  const orgs = orgsRes.rows;
  const customers = customersRes.rows;
  const certs = certsRes.rows;
  const team = teamRes.rows;
  const emails = emailsRes.rows;
  const audits = auditsRes.rows;
  const webhooks = webhooksRes.rows;

  const authById = new Map<string, Record<string, unknown>>();
  for (const u of authUsers) {
    if (typeof u.id === "string") authById.set(u.id, u);
  }

  const orgNameById = new Map<string, string>();
  for (const o of orgs) {
    if (typeof o.id === "string") {
      orgNameById.set(o.id, String(o.company_name || o.reply_to_email || "Unknown"));
    }
  }

  const customersByOrg = new Map<string, Array<Record<string, unknown>>>();
  for (const c of customers) {
    const oid = String(c.org_id || "");
    const list = customersByOrg.get(oid) || [];
    list.push(c);
    customersByOrg.set(oid, list);
  }

  const certsByOrg = new Map<string, Array<Record<string, unknown>>>();
  for (const ct of certs) {
    const oid = String(ct.org_id || "");
    const list = certsByOrg.get(oid) || [];
    list.push(ct);
    certsByOrg.set(oid, list);
  }

  const teamByOrg = new Map<string, Array<Record<string, unknown>>>();
  for (const m of team) {
    const oid = String(m.org_id || "");
    const list = teamByOrg.get(oid) || [];
    list.push(m);
    teamByOrg.set(oid, list);
  }

  const emailsByOrg = new Map<string, Array<Record<string, unknown>>>();
  for (const e of emails) {
    const oid = String(e.org_id || "");
    const list = emailsByOrg.get(oid) || [];
    list.push(e);
    emailsByOrg.set(oid, list);
  }

  let totalMrr = 0;
  let activePaidCount = 0;
  let compCount = 0;
  let trialingCount = 0;
  let onHoldCount = 0;
  let cancelledCount = 0;
  let pendingPaymentCount = 0;
  const planCounts: Record<PlanTier, number> = { starter: 0, growth: 0, firm: 0 };

  const enrichedOrgs = orgs.map((o) => {
    const id = String(o.id);
    const billing = readOrgBillingState(o);
    const planTier: PlanTier = billing.planTier;
    const status = billing.subscriptionStatus;
    const interval = billing.billingInterval;
    const branding = (o.branding && typeof o.branding === "object"
      ? o.branding
      : {}) as Record<string, unknown>;
    const isComp = Boolean(branding._founderComp);
    const mrr = calcOrgMrr(planTier, status, interval, isComp);

    planCounts[planTier]++;
    totalMrr += mrr;
    if (status === "active") {
      if (isComp) compCount++;
      else activePaidCount++;
    } else if (status === "trialing") trialingCount++;
    else if (status === "on_hold") onHoldCount++;
    else if (status === "pending_payment") pendingPaymentCount++;
    else cancelledCount++;

    const orgCustomers = customersByOrg.get(id) || [];
    const orgCerts = certsByOrg.get(id) || [];
    const orgTeam = teamByOrg.get(id) || [];
    const orgEmails = emailsByOrg.get(id) || [];
    const authUser = o.owner_user_id ? authById.get(String(o.owner_user_id)) : null;

    const statusCounts = {
      valid: 0,
      pending_review: 0,
      expiring_soon: 0,
      expired: 0,
      needs_fix: 0,
      missing: 0,
    };
    for (const c of orgCustomers) {
      const st = String(c.status || "missing");
      if (st in statusCounts) {
        statusCounts[st as keyof typeof statusCounts]++;
      }
    }

    const storageBytes = orgCerts.reduce((sum, ct) => sum + Number(ct.file_size_bytes || 0), 0);
    const effectiveLimits = getEffectivePlanLimits(planTier, { branding });
    const planLimit = effectiveLimits;
    const customMaxCerts = effectiveLimits.customMaxCerts;
    const customMaxSeats = effectiveLimits.customMaxSeats;
    const effectiveMaxCerts = effectiveLimits.maxCerts;
    const effectiveMaxSeats = effectiveLimits.maxSeats;
    const lastSignInIso = authUser?.last_sign_in_at ? String(authUser.last_sign_in_at) : null;
    const emailConfirmedIso = authUser?.email_confirmed_at ? String(authUser.email_confirmed_at) : null;

    let healthScore = 50;
    const healthReasons: string[] = [];
    if (status === "active") {
      healthScore += 20;
    } else if (status === "trialing") {
      healthScore += 10;
      healthReasons.push("Active trial");
    } else if (status === "on_hold") {
      healthScore -= 35;
      healthReasons.push("Account on hold");
    } else if (status === "pending_payment") {
      healthScore -= 15;
      healthReasons.push("Pending payment");
    } else {
      healthScore -= 40;
      healthReasons.push("Cancelled or expired");
    }
    if (lastSignInIso) {
      const daysSinceSignIn = (Date.now() - Date.parse(lastSignInIso)) / 86400000;
      if (daysSinceSignIn <= 7) {
        healthScore += 15;
      } else if (daysSinceSignIn <= 30) {
        healthScore += 5;
      } else {
        healthScore -= 15;
        healthReasons.push("Inactive 30+ days");
      }
    } else {
      healthScore -= 15;
      healthReasons.push("Has not signed in yet");
    }
    if (orgCerts.length > 0) {
      healthScore += 15;
    } else {
      healthScore -= 10;
      healthReasons.push("No certificates uploaded yet");
    }
    if (emailConfirmedIso) {
      healthScore += 5;
    } else {
      healthScore -= 10;
      healthReasons.push("Email not confirmed");
    }
    healthScore = Math.max(0, Math.min(100, healthScore));
    const healthBand: "healthy" | "watch" | "at_risk" =
      healthScore >= 70 ? "healthy" : healthScore >= 45 ? "watch" : "at_risk";
    const upgradeReady =
      ((customMaxCerts !== null || effectiveMaxCerts < 999999) &&
        orgCustomers.length / effectiveMaxCerts >= 0.75) ||
      ((customMaxSeats !== null || effectiveMaxSeats < 999) &&
        Math.max(1, orgTeam.length) >= effectiveMaxSeats);

    const customDomain = branding.customDomain && typeof branding.customDomain === "object"
      ? branding.customDomain
      : null;

    return {
      id,
      ownerUserId: o.owner_user_id ? String(o.owner_user_id) : null,
      companyName: String(o.company_name || "Unnamed Company"),
      replyToEmail: String(o.reply_to_email || ""),
      planTier,
      planLabel: planLimit.label,
      maxCerts: effectiveMaxCerts,
      maxSeats: effectiveMaxSeats,
      customMaxCerts,
      customMaxSeats,
      healthScore,
      healthBand,
      upgradeReady,
      healthReasons,
      subscriptionStatus: status,
      billingInterval: interval,
      isComp,
      mrr,
      dodoCustomerId: billing.dodoCustomerId || null,
      dodoSubscriptionId: billing.dodoSubscriptionId || null,
      currentPeriodEnd: billing.currentPeriodEnd || null,
      trialEndsAt: billing.trialEndsAt || null,
      trialUsed: billing.trialUsed,
      onHoldSince: billing.onHoldSince || null,
      cancelAtPeriodEnd: billing.cancelAtPeriodEnd,
      cancelledAt: billing.cancelledAt || null,
      cancelReason: billing.cancelReason || null,
      requiresCardSetup: billing.requiresCardSetup,
      paymentMethodSummary: billing.paymentMethodSummary || null,
      reminderDays: Array.isArray(o.reminder_days) ? o.reminder_days : [60, 30, 7],
      autoRemindersEnabled: branding.autoRemindersEnabled !== false,
      nexusStates: Array.isArray(branding._nexusStates) ? branding._nexusStates : [],
      customDomain,
      founderNote: typeof branding._founderNote === "string" ? branding._founderNote : "",
      createdAt: String(o.created_at || ""),
      lastSignInAt: authUser?.last_sign_in_at ? String(authUser.last_sign_in_at) : null,
      emailConfirmedAt: authUser?.email_confirmed_at ? String(authUser.email_confirmed_at) : null,
      customerCount: orgCustomers.length,
      certificateCount: orgCerts.length,
      storageBytes,
      statusCounts,
      teamCount: Math.max(1, orgTeam.length),
      emailCount: orgEmails.length,
      teamMembers: orgTeam.map((m) => ({
        id: String(m.id),
        name: String(m.name || ""),
        email: String(m.email || ""),
        role: normalizeRole(String(m.role || "operator")),
        status: m.status === "invited" ? "invited" : "active",
        addedAt: String(m.added_at || ""),
      })),
      customers: orgCustomers.slice(0, 200).map((c) => ({
        id: String(c.id),
        customerCode: c.customer_code ? String(c.customer_code) : "",
        companyName: String(c.company_name || ""),
        contactName: String(c.contact_name || ""),
        contactEmail: String(c.contact_email || ""),
        stateCode: String(c.state_code || ""),
        status: String(c.status || "missing"),
        createdAt: String(c.created_at || ""),
      })),
    };
  });

  // Monthly trends (last 12 months)
  const now = new Date();
  const monthlyMap = new Map<
    string,
    { month: string; label: string; newOrgs: number; newCustomers: number; certsUploaded: number; emailsSent: number }
  >();
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("en-US", { month: "short" });
    monthlyMap.set(key, {
      month: key,
      label,
      newOrgs: 0,
      newCustomers: 0,
      certsUploaded: 0,
      emailsSent: 0,
    });
  }
  const addToMonth = (iso: unknown, field: "newOrgs" | "newCustomers" | "certsUploaded" | "emailsSent") => {
    if (typeof iso !== "string" || iso.length < 7) return;
    const key = iso.slice(0, 7);
    const bucket = monthlyMap.get(key);
    if (bucket) bucket[field]++;
  };
  orgs.forEach((o) => addToMonth(o.created_at, "newOrgs"));
  customers.forEach((c) => addToMonth(c.created_at, "newCustomers"));
  certs.forEach((ct) => addToMonth(ct.uploaded_at, "certsUploaded"));
  emails.forEach((e) => addToMonth(e.sent_at, "emailsSent"));

  // Email summary
  const emailStats = {
    total: emails.length,
    delivered: 0,
    opened: 0,
    uploaded: 0,
    failed: 0,
    sent: 0,
  };
  for (const e of emails) {
    const st = String(e.delivery_status || "sent");
    if (st === "delivered") emailStats.delivered++;
    else if (st === "opened") emailStats.opened++;
    else if (st === "uploaded") emailStats.uploaded++;
    else if (st === "failed") emailStats.failed++;
    else emailStats.sent++;
  }

  const totalStorageBytes = certs.reduce((sum, ct) => sum + Number(ct.file_size_bytes || 0), 0);

  const initialCertificates = certs.slice(0, 250).map((ct) => ({
    id: String(ct.id),
    orgId: String(ct.org_id),
    orgName: orgNameById.get(String(ct.org_id)) || "Unknown",
    customerId: String(ct.customer_id),
    buyerLegalName: String(ct.buyer_legal_name || ""),
    stateCode: String(ct.state_code || ""),
    formNumber: String(ct.form_number || ""),
    fileName: String(ct.file_name || ""),
    filePath: String(ct.file_path || ""),
    fileSizeBytes: Number(ct.file_size_bytes || 0),
    taxId: String(ct.tax_id || ""),
    reviewStatus: String(ct.review_status || "pending_review"),
    validationScore: Number(ct.validation_score || 0),
    expirationDate: ct.expiration_date ? String(ct.expiration_date) : null,
    uploadedAt: String(ct.uploaded_at || ""),
  }));
  const initialEmailLogs = emails.slice(0, 250).map((e) => ({
    id: String(e.id),
    orgId: String(e.org_id),
    orgName: orgNameById.get(String(e.org_id)) || "Unknown",
    recipientEmail: String(e.recipient_email || ""),
    recipientCompany: String(e.recipient_company || ""),
    emailType: String(e.email_type || ""),
    subject: String(e.subject || ""),
    deliveryStatus: String(e.delivery_status || ""),
    sentAt: String(e.sent_at || ""),
  }));
  const initialAuditEvents = audits.slice(0, 250).map((a) => ({
    id: String(a.id),
    orgId: String(a.org_id),
    orgName: orgNameById.get(String(a.org_id)) || "Unknown",
    actor: String(a.actor || ""),
    action: String(a.action || ""),
    details: String(a.details || ""),
    createdAt: String(a.created_at || ""),
  }));
  const initialWebhookEvents = webhooks.map((w) => ({
    webhookId: String(w.webhook_id || ""),
    eventType: String(w.event_type || ""),
    status: String(w.status || "processed"),
    orgId: w.org_id ? String(w.org_id) : null,
    orgName: w.org_id ? orgNameById.get(String(w.org_id)) || null : null,
    errorMessage: w.error_message ? String(w.error_message) : null,
    processedAt: String(w.processed_at || ""),
  }));

  return NextResponse.json(
    {
      ok: true,
      generatedAt: new Date().toISOString(),
      founderEmail: auth.email,
      kpis: {
        totalOrgs: orgsRes.totalCount,
        totalAuthUsers: authUsers.length,
        activePaidCount,
        compCount,
        trialingCount,
        onHoldCount,
        cancelledCount,
        pendingPaymentCount,
        mrr: Math.round(totalMrr * 100) / 100,
        arr: Math.round(totalMrr * 12 * 100) / 100,
        planCounts,
        totalCustomers: customersRes.totalCount,
        totalCertificates: certsRes.totalCount,
        totalStorageBytes,
        totalTeamSeats: teamRes.totalCount,
        emailStats,
      },
      pagination: {
        totalOrgs: orgsRes.totalCount,
        totalCustomers: customersRes.totalCount,
        totalCertificates: certsRes.totalCount,
        loadedCertificates: initialCertificates.length,
        totalEmailLogs: emailsRes.totalCount,
        loadedEmailLogs: initialEmailLogs.length,
        totalAuditEvents: auditsRes.totalCount ?? initialAuditEvents.length,
        loadedAuditEvents: initialAuditEvents.length,
        totalWebhookEvents: webhooksRes.totalCount ?? initialWebhookEvents.length,
        loadedWebhookEvents: initialWebhookEvents.length,
      },
      monthlyTrends: Array.from(monthlyMap.values()),
      organizations: enrichedOrgs,
      certificates: initialCertificates,
      emailLogs: initialEmailLogs,
      auditEvents: initialAuditEvents,
      webhookEvents: initialWebhookEvents,
    authUsers: authUsers
      .map((u) => {
        const uid = String(u.id || "");
        const email = String(u.email || "").trim().toLowerCase();
        const ownedOrg =
          enrichedOrgs.find((o) => o.ownerUserId === uid) ||
          enrichedOrgs.find((o) => email && o.replyToEmail.toLowerCase() === email) ||
          null;
        let linkedOrg = ownedOrg;
        let role: string = ownedOrg ? "owner" : "none";
        if (!linkedOrg && email) {
          for (const o of enrichedOrgs) {
            const seat = o.teamMembers.find((m) => m.email.toLowerCase() === email);
            if (seat) {
              linkedOrg = o;
              role = seat.role;
              break;
            }
          }
        }
        const appMeta =
          u.app_metadata && typeof u.app_metadata === "object"
            ? (u.app_metadata as Record<string, unknown>)
            : {};
        const providers = Array.isArray(appMeta.providers)
          ? appMeta.providers.map((p) => String(p))
          : typeof appMeta.provider === "string"
            ? [appMeta.provider]
            : ["email"];
        const bannedUntil = u.banned_until ? String(u.banned_until) : null;
        const isBanned = Boolean(bannedUntil && Date.parse(bannedUntil) > Date.now());
        return {
          id: uid,
          email,
          createdAt: u.created_at ? String(u.created_at) : "",
          lastSignInAt: u.last_sign_in_at ? String(u.last_sign_in_at) : null,
          emailConfirmedAt: u.email_confirmed_at ? String(u.email_confirmed_at) : null,
          bannedUntil,
          isBanned,
          providers,
          orgId: linkedOrg ? linkedOrg.id : null,
          companyName: linkedOrg ? linkedOrg.companyName : null,
          planLabel: linkedOrg ? linkedOrg.planLabel : null,
          subscriptionStatus: linkedOrg ? linkedOrg.subscriptionStatus : null,
          role,
        };
      })
      .sort((a, b) => Date.parse(b.createdAt || "0") - Date.parse(a.createdAt || "0")),
      marketingLeads,
      siteSettings: await getSupportDeskSettings(),
      warnings,
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }

  const auth = await requireFounderSession(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json(
      { ok: false, error: "Supabase service credentials missing." },
      { status: 500 }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const action = String(body.action || "");
  const rateLimit = await enforceFounderWriteRateLimit(req, action);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Too many founder actions in a short time. Please wait ${rateLimit.retryAfterSec} seconds and try again.`,
      },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSec) } }
    );
  }

  try {
  // 0. Live Support & Tickets Actions (real-time sync with customer Support Center)
  if (action === "reply_support" || action === "update_support_status" || action === "mark_support_read") {
    const orgId = String(body.orgId || "").trim();
    const ticketId = String(body.ticketId || "").trim();
    if (!orgId || !ticketId) {
      return NextResponse.json({ ok: false, error: "orgId and ticketId are required." }, { status: 400 });
    }
    const isPublicContact = orgId === PUBLIC_CONTACT_ORG_ID;
    let initialTarget: SupportThreadState | undefined;

    if (isPublicContact) {
      const found = await findSupportThreadByTicketId(ticketId);
      if (!found.ok || !found.thread) {
        return NextResponse.json({ ok: false, error: "Support conversation not found." }, { status: 404 });
      }
      initialTarget = found.thread;
    } else {
      const orgRows = await fetchJson<Array<Record<string, unknown>>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=id,company_name,reply_to_email,plan_tier,subscription_status,branding&limit=1`,
        cfg.headers
      );
      const org = orgRows?.[0];
      if (!org) {
        return NextResponse.json({ ok: false, error: "Organization not found." }, { status: 404 });
      }
      const branding =
        org.branding && typeof org.branding === "object"
          ? { ...(org.branding as Record<string, unknown>) }
          : {};
      const list = readSupportThreadsFromBranding(branding);
      initialTarget = list.find((t) => t.ticketId === ticketId);
      if (!initialTarget) {
        const fromTable = await findSupportThreadByTicketId(ticketId);
        if (fromTable.ok && fromTable.thread && fromTable.thread.orgId === orgId) {
          initialTarget = fromTable.thread;
        }
      }
      if (!initialTarget) {
        return NextResponse.json({ ok: false, error: "Support conversation not found." }, { status: 404 });
      }
    }

    const nowIso = new Date().toISOString();
    let replyMsg: SupportChatMessage | null = null;
    const statusSysMsgId = `sys_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

    if (action === "reply_support") {
      const cleanText = String(body.message || "").trim().slice(0, 4000);
      const rawAtts = Array.isArray(body.attachments)
        ? (body.attachments as Array<Record<string, unknown>>)
        : [];
      // Same limits and file-type check as the customer-side support chat
      // (lib/ecmUploadLimits.ts), so both directions of a conversation follow one rule. The
      // total cap also bounds what can end up stored inline if the file store is unavailable.
      const attachments: SupportAttachment[] = [];
      const checkedAttachments: Array<{ fileName: string; mimeType: string; buf: Buffer }> = [];
      let attachmentBytesTotal = 0;
      if (rawAtts.length > SUPPORT_ATTACHMENTS_MAX_COUNT) {
        return NextResponse.json(
          { ok: false, error: `A reply can carry at most ${SUPPORT_ATTACHMENTS_MAX_COUNT} attachments.` },
          { status: 400 }
        );
      }
      for (const a of rawAtts) {
        const rawDataUrl = typeof a?.dataUrl === "string" ? a.dataUrl.trim() : "";
        if (!rawDataUrl) continue;
        const m = /^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(rawDataUrl);
        if (!m) {
          return NextResponse.json(
            { ok: false, error: "Invalid attachment format. Only PDF, PNG, JPEG, or WebP files are allowed." },
            { status: 400 }
          );
        }
        const buf = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
        if (buf.length === 0 || buf.length > SUPPORT_ATTACHMENT_MAX_BYTES) {
          return NextResponse.json(
            { ok: false, error: "Each attachment must be 3 MB or smaller." },
            { status: 413 }
          );
        }
        attachmentBytesTotal += buf.length;
        if (attachmentBytesTotal > SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES) {
          return NextResponse.json(
            { ok: false, error: "Attachments on one reply can total at most 3 MB." },
            { status: 413 }
          );
        }
        // Identify the file by its leading bytes, never by its name or reported type.
        const detectedMime = sniffUploadMime(buf);
        if (!detectedMime) {
          return NextResponse.json(
            { ok: false, error: "Unsupported attachment file type. Only PDF, PNG, JPEG, or WebP files are allowed." },
            { status: 415 }
          );
        }
        const cleanAttName = String(a.fileName || "attachment").replace(/[^\w.\- ()]/g, "_").slice(0, 120);
        checkedAttachments.push({ fileName: cleanAttName, mimeType: detectedMime, buf });
      }
      // Store files only after every attachment has passed, so a rejected reply leaves nothing behind.
      for (const checked of checkedAttachments) {
        const storagePath = await uploadSupportAttachmentToStorage(orgId, checked.fileName, checked.mimeType, checked.buf);
        attachments.push({
          id: `att_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
          fileName: checked.fileName,
          mimeType: checked.mimeType,
          sizeBytes: checked.buf.length,
          dataUrl: storagePath ? "" : `data:${checked.mimeType};base64,${checked.buf.toString("base64")}`,
          ...(storagePath ? { storagePath } : {}),
        });
      }
      if (!cleanText && attachments.length === 0) {
        return NextResponse.json({ ok: false, error: "Enter a reply message or attach a file." }, { status: 400 });
      }
      replyMsg = {
        id: `msg_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        sender: "support",
        senderName: String(body.agentName || "SaaSTaxCalc Support").trim() || "SaaSTaxCalc Support",
        text: cleanText || `Attached ${attachments.map((a) => a.fileName).join(", ")}`,
        ...(attachments.length > 0 ? { attachments } : {}),
        createdAt: nowIso,
      };
    }

    // Recompute the ticket update inside mutate(cur) on every CAS attempt so concurrent customer messages are preserved
    let finalUpdated: SupportThreadState = initialTarget;
    let notFound = false;

    const applyThreadAction = (curTarget: SupportThreadState): SupportThreadState => {
      if (action === "mark_support_read") {
        return { ...curTarget, unreadByAdmin: 0 };
      }
      if (action === "update_support_status") {
        const nextStatus = body.status ? normalizeSupportStatus(body.status) : curTarget.status;
        const nextPriority = body.priority ? normalizeSupportPriority(body.priority) : curTarget.priority;
        const statusChanged = nextStatus !== curTarget.status;
        const statusMsg: SupportChatMessage = {
          id: statusSysMsgId,
          sender: "system",
          senderName: "System",
          text: `Status updated to ${nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1)}.`,
          createdAt: nowIso,
        };
        const nextMsgs =
          statusChanged && !curTarget.messages.some((m) => m.id === statusSysMsgId)
            ? [...curTarget.messages, statusMsg].slice(-100)
            : curTarget.messages;
        return {
          ...curTarget,
          status: nextStatus,
          priority: nextPriority,
          unreadByAdmin: 0,
          closedAt: nextStatus === "resolved" ? nowIso : undefined,
          updatedAt: nowIso,
          messages: nextMsgs,
        };
      }
      if (action === "reply_support" && replyMsg) {
        const nextStatus = body.status
          ? normalizeSupportStatus(body.status)
          : curTarget.status === "resolved"
          ? "open"
          : curTarget.status;
        const nextMsgs = curTarget.messages.some((m) => m.id === replyMsg!.id)
          ? curTarget.messages
          : [...curTarget.messages, replyMsg].slice(-100);
        return {
          ...curTarget,
          status: nextStatus,
          closedAt: nextStatus === "resolved" ? nowIso : undefined,
          unreadByAdmin: 0,
          unreadByUser: (curTarget.unreadByUser || 0) + 1,
          updatedAt: nowIso,
          messages: nextMsgs,
        };
      }
      return curTarget;
    };

    if (isPublicContact) {
      finalUpdated = applyThreadAction(initialTarget);
      const saved = await upsertSupportThreadToTable({
        thread: finalUpdated,
        source: "public_contact",
        newMessages: finalUpdated.messages,
        ...(action === "reply_support" ? { firstResponseAt: nowIso } : {}),
      });
      if (!saved.ok) {
        return NextResponse.json({ ok: false, error: "Failed to save support update." }, { status: 500 });
      }
    } else {
      const patchRes = await atomicPatchOrgBranding({
        supabaseUrl: cfg.supabaseUrl,
        serviceKey: cfg.serviceKey,
        orgId,
        mutate: (cur) => {
          notFound = false;
          const freshList = readSupportThreadsFromBranding(cur);
          const curTarget = freshList.find((t) => t.ticketId === ticketId);
          if (!curTarget) {
            notFound = true;
            return null;
          }
          const nextThread = applyThreadAction(curTarget);
          finalUpdated = nextThread;
          cur._supportThread = nextThread;
          cur._supportTickets = upsertSupportThread(freshList, nextThread);
          return cur;
        },
      });
      if (notFound) {
        // Fallback if thread only exists in normalized table
        finalUpdated = applyThreadAction(initialTarget);
        const saved = await upsertSupportThreadToTable({
          thread: finalUpdated,
          source: "workspace",
          newMessages: finalUpdated.messages,
          ...(action === "reply_support" ? { firstResponseAt: nowIso } : {}),
        });
        if (!saved.ok) {
          return NextResponse.json({ ok: false, error: "Support conversation not found." }, { status: 404 });
        }
      } else if (!patchRes.ok) {
        return NextResponse.json({ ok: false, error: "Failed to save support update." }, { status: 500 });
      } else {
        await upsertSupportThreadToTable({
          thread: finalUpdated,
          source: "workspace",
          newMessages: finalUpdated.messages,
          ...(action === "reply_support" ? { firstResponseAt: nowIso } : {}),
        });
      }
      void invalidateOrgContextByOrgId(orgId);
      void invalidateWorkspaceLoadCacheNow(orgId);
    }

    // Email the customer when an agent replies (non-blocking)
    let customerEmailed = false;
    if (action === "reply_support" && replyMsg && finalUpdated.userEmail) {
      const emailRes = await sendSupportCustomerReplyEmail({
        ticketId: finalUpdated.ticketId,
        toEmail: finalUpdated.userEmail,
        toName: finalUpdated.userName,
        subject: finalUpdated.subject,
        agentName: replyMsg.senderName,
        replyText: replyMsg.text,
        isPublicContact,
      });
      customerEmailed = emailRes.ok;
    }

    const [hydratedUpdated] = await hydrateSupportThreadsAttachments([finalUpdated]);
    return NextResponse.json({ ok: true, customerEmailed, thread: hydratedUpdated || finalUpdated });
  }

  // 1. Update Organization Subscription / Plan / Trial / Comp Access
  if (action === "update_subscription") {
    const orgId = String(body.orgId || "").trim();
    if (!orgId) return NextResponse.json({ ok: false, error: "orgId required" }, { status: 400 });

    const orgRows = await fetchJson<Array<Record<string, unknown>>>(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=*&limit=1`,
      cfg.headers
    );
    const org = orgRows?.[0];
    if (!org) return NextResponse.json({ ok: false, error: "Organization not found." }, { status: 404 });

    const planTier: PlanTier =
      body.planTier === "growth" || body.planTier === "firm" || body.planTier === "starter"
        ? body.planTier
        : (org.plan_tier as PlanTier) || "starter";

    const validStatuses: SubStatus[] = [
      "trialing",
      "active",
      "on_hold",
      "cancelled",
      "expired",
      "pending_payment",
    ];
    const subscriptionStatus: SubStatus = validStatuses.includes(body.subscriptionStatus as SubStatus)
      ? (body.subscriptionStatus as SubStatus)
      : (org.subscription_status as SubStatus) || "trialing";

    const billingInterval =
      body.billingInterval === "annual" || body.billingInterval === "monthly"
        ? body.billingInterval
        : (org.billing_interval as string) || "monthly";

    const currentPeriodEnd =
      body.currentPeriodEnd === null || body.currentPeriodEnd === ""
        ? null
        : typeof body.currentPeriodEnd === "string" && body.currentPeriodEnd.trim()
          ? body.currentPeriodEnd.trim()
          : (org.current_period_end as string | null) || null;

    const linkedDodoSubId =
      typeof org.dodo_subscription_id === "string" && org.dodo_subscription_id.trim()
        ? org.dodo_subscription_id.trim()
        : null;
    const nowIso = new Date().toISOString();

    const prevBilling = readOrgBillingState(org);
    const typedExtraColumns: Record<string, unknown> = {
      plan_tier: planTier,
      subscription_status: subscriptionStatus,
      billing_interval: billingInterval,
      current_period_end: currentPeriodEnd,
      last_billing_event_at: nowIso,
    };
    if (subscriptionStatus === "active" || subscriptionStatus === "trialing") {
      typedExtraColumns.on_hold_since = null;
      typedExtraColumns.requires_card_setup = false;
      typedExtraColumns.cancel_at_period_end = false;
      typedExtraColumns.cancelled_at = null;
      typedExtraColumns.cancel_reason = null;
      if (subscriptionStatus === "trialing" && currentPeriodEnd) {
        typedExtraColumns.trial_ends_at = currentPeriodEnd;
      }
    } else if (subscriptionStatus === "on_hold") {
      typedExtraColumns.on_hold_since = prevBilling.onHoldSince || nowIso;
    } else if (subscriptionStatus === "cancelled") {
      typedExtraColumns.cancelled_at = prevBilling.cancelledAt || nowIso;
    }

    const mutateAdminBranding = (cur: Record<string, unknown>) => {
      if (typeof body.isComp === "boolean") cur._founderComp = body.isComp;
      if (typeof body.founderNote === "string") cur._founderNote = body.founderNote.trim();

      if (subscriptionStatus === "active" || subscriptionStatus === "trialing") {
        delete cur._onHoldSince;
        delete cur._requiresCardSetup;
        delete cur._cancelAtPeriodEnd;
        delete cur._cancelledAt;
        delete cur._cancelReason;
        if (subscriptionStatus === "trialing" && currentPeriodEnd) {
          cur._trialEndsAt = currentPeriodEnd;
        }
      } else if (subscriptionStatus === "on_hold") {
        if (!cur._onHoldSince) cur._onHoldSince = nowIso;
      } else if (subscriptionStatus === "cancelled") {
        if (!cur._cancelledAt) cur._cancelledAt = nowIso;
      }

      return cur;
    };

    let patchRes = await atomicPatchOrgBranding({
      supabaseUrl: cfg.supabaseUrl,
      serviceKey: cfg.serviceKey,
      orgId,
      mutate: mutateAdminBranding,
      extraColumns: typedExtraColumns,
    });
    // Graceful fallback if the Task 2 typed billing columns migration has not been applied yet
    if (!patchRes.ok && patchRes.status === 400) {
      patchRes = await atomicPatchOrgBranding({
        supabaseUrl: cfg.supabaseUrl,
        serviceKey: cfg.serviceKey,
        orgId,
        mutate: mutateAdminBranding,
        extraColumns: stripTypedBillingColumns(typedExtraColumns),
      });
    }
    if (!patchRes.ok) {
      return NextResponse.json(
        { ok: false, error: `Update failed (${patchRes.status ?? "write conflict"}).` },
        { status: 500 }
      );
    }
    const existingBranding: Record<string, unknown> = patchRes.branding || {};

    // Sync Supabase Auth metadata if owner_user_id exists
    if (org.owner_user_id) {
      await fetchWithTimeout(
        `${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(String(org.owner_user_id))}`,
        {
          method: "PUT",
          headers: cfg.headers,
          body: JSON.stringify({
            user_metadata: {
              plan_tier: planTier,
              subscription_status: subscriptionStatus,
            },
          }),
        }
      ).catch(() => {});
    }

    await invalidateAdminOrgCaches(orgId, String(org.reply_to_email || ""));

    const dodoDriftWarning = linkedDodoSubId
      ? `Workspace is linked to live Dodo subscription ${linkedDodoSubId}. Database-only overrides may be overwritten by future Dodo webhooks unless updated in Dodo Payments.`
      : undefined;

    await logFounderAudit(
      cfg,
      orgId,
      "FOUNDER_PLAN_UPDATED",
      `Updated subscription to ${planTier.toUpperCase()} (${billingInterval}) · status: ${subscriptionStatus}${existingBranding._founderComp ? " [COMP]" : ""}${currentPeriodEnd ? ` · period end: ${currentPeriodEnd.slice(0, 10)}` : ""}${linkedDodoSubId ? ` · linked Dodo sub: ${linkedDodoSubId} (DB override)` : ""}.`
    );

    return NextResponse.json({
      ok: true,
      ...(dodoDriftWarning ? { warning: dodoDriftWarning } : {}),
    });
  }

  // 2. Update Organization Profile / Settings / Nexus States
  if (action === "update_org_profile") {
    const orgId = String(body.orgId || "").trim();
    if (!orgId) return NextResponse.json({ ok: false, error: "orgId required" }, { status: 400 });

    const orgRows = await fetchJson<Array<Record<string, unknown>>>(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=*&limit=1`,
      cfg.headers
    );
    const org = orgRows?.[0];
    if (!org) return NextResponse.json({ ok: false, error: "Organization not found." }, { status: 404 });

    const companyName =
      typeof body.companyName === "string" && body.companyName.trim()
        ? body.companyName.trim()
        : String(org.company_name || "");
    const nexusStatesInput = Array.isArray(body.nexusStates)
      ? body.nexusStates.map((s) => String(s).trim().toUpperCase()).filter((s) => s.length === 2)
      : null;
    const patchRes = await atomicPatchOrgBranding({
      supabaseUrl: cfg.supabaseUrl,
      serviceKey: cfg.serviceKey,
      orgId,
      mutate: (cur) => {
        if (typeof body.autoRemindersEnabled === "boolean") cur.autoRemindersEnabled = body.autoRemindersEnabled;
        if (nexusStatesInput) cur._nexusStates = nexusStatesInput;
        if (typeof body.founderNote === "string") cur._founderNote = body.founderNote.trim();
        return cur;
      },
      extraColumns: { company_name: companyName },
    });
    if (!patchRes.ok) {
      return NextResponse.json(
        { ok: false, error: `Profile update failed (${patchRes.status ?? "write conflict"}).` },
        { status: 500 }
      );
    }
    const existingBranding: Record<string, unknown> = patchRes.branding || {};

    await invalidateAdminOrgCaches(orgId, String(org.reply_to_email || ""));

    await logFounderAudit(
      cfg,
      orgId,
      "FOUNDER_ORG_UPDATED",
      `Updated company profile settings for ${companyName}.`
    );

    return NextResponse.json({ ok: true });
  }

  // 3. Create New Organization + Auth User Directly from Admin
  if (action === "create_org") {
    const companyName = String(body.companyName || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "").trim();
    const planTier: PlanTier =
      body.planTier === "growth" || body.planTier === "firm" ? body.planTier : "starter";
    const subscriptionStatus: SubStatus =
      body.subscriptionStatus === "active" || body.subscriptionStatus === "trialing"
        ? body.subscriptionStatus
        : "active";
    const billingInterval = body.billingInterval === "annual" ? "annual" : "monthly";
    const isComp = Boolean(body.isComp);

    if (!companyName || !email || !email.includes("@")) {
      return NextResponse.json(
        { ok: false, error: "Company name and a valid email are required." },
        { status: 400 }
      );
    }
    const initialPasswordProblem = describeNewPasswordProblem(password, email);
    if (initialPasswordProblem) {
      return NextResponse.json({ ok: false, error: initialPasswordProblem }, { status: 400 });
    }

    // Create Auth user
    const authRes = await fetchWithTimeout(`${cfg.supabaseUrl}/auth/v1/admin/users`, {
      method: "POST",
      headers: cfg.headers,
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: { company_name: companyName, plan_tier: planTier },
      }),
    });
    const authJson = (await authRes.json().catch(() => ({}))) as { id?: string; msg?: string; message?: string };
    if (!authRes.ok || !authJson.id) {
      return NextResponse.json(
        { ok: false, error: authJson.msg || authJson.message || "Could not create user login." },
        { status: 400 }
      );
    }

    const periodEnd = new Date(
      Date.now() + (subscriptionStatus === "trialing" ? 14 : 365) * 24 * 60 * 60 * 1000
    ).toISOString();

    const orgRes = await fetchWithTimeout(`${cfg.supabaseUrl}/rest/v1/ecm_organizations`, {
      method: "POST",
      headers: { ...cfg.headers, Prefer: "return=representation" },
      body: JSON.stringify({
        owner_user_id: authJson.id,
        company_name: companyName,
        reply_to_email: email,
        plan_tier: planTier,
        subscription_status: subscriptionStatus,
        billing_interval: billingInterval,
        current_period_end: periodEnd,
        branding: {
          _founderComp: isComp,
          autoRemindersEnabled: true,
        },
      }),
    });
    const insertedOrgs = (await orgRes.json().catch(() => [])) as Array<{ id: string }>;
    const newOrgId = insertedOrgs?.[0]?.id;
    if (!orgRes.ok || !newOrgId) {
      // Roll back auth user if org insert fails
      await fetchWithTimeout(`${cfg.supabaseUrl}/auth/v1/admin/users/${authJson.id}`, {
        method: "DELETE",
        headers: cfg.headers,
      }).catch(() => {});
      return NextResponse.json(
        { ok: false, error: "Could not create organization record." },
        { status: 500 }
      );
    }

    // Ensure owner seat exists in ecm_team_members for consistent RBAC & seat counts
    await fetchWithTimeout(`${cfg.supabaseUrl}/rest/v1/ecm_team_members?on_conflict=org_id,email`, {
      method: "POST",
      headers: { ...cfg.headers, Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({
        org_id: newOrgId,
        user_id: authJson.id,
        name: companyName,
        email,
        role: "owner",
        status: "active",
      }),
    }).catch(() => {});

    await logFounderAudit(
      cfg,
      newOrgId,
      "FOUNDER_ORG_CREATED",
      `Created organization ${companyName} (${email}) on ${planTier.toUpperCase()} (${subscriptionStatus}${isComp ? ", COMP" : ""}).`
    );

    return NextResponse.json({ ok: true, orgId: newOrgId });
  }

  // 4. Team Member Controls (Add / Update Role / Remove)
  if (action === "update_team_role") {
    const memberId = String(body.memberId || "").trim();
    const orgId = String(body.orgId || "").trim();
    const role = normalizeRole(String(body.role || "operator"));
    if (!memberId || !orgId) {
      return NextResponse.json({ ok: false, error: "memberId and orgId required." }, { status: 400 });
    }
    const res = await fetchWithTimeout(
      `${cfg.supabaseUrl}/rest/v1/ecm_team_members?id=eq.${encodeURIComponent(memberId)}&org_id=eq.${encodeURIComponent(orgId)}`,
      {
        method: "PATCH",
        headers: cfg.headers,
        body: JSON.stringify({ role }),
      }
    );
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: "Failed to update team role." }, { status: 500 });
    }
    await invalidateAdminOrgCaches(orgId);
    await logFounderAudit(cfg, orgId, "FOUNDER_TEAM_ROLE_UPDATED", `Changed team seat role to ${role}.`);
    return NextResponse.json({ ok: true });
  }

  if (action === "remove_team_member") {
    const memberId = String(body.memberId || "").trim();
    const orgId = String(body.orgId || "").trim();
    if (!memberId || !orgId) {
      return NextResponse.json({ ok: false, error: "memberId and orgId required." }, { status: 400 });
    }
    const delRes = await fetchWithTimeout(
      `${cfg.supabaseUrl}/rest/v1/ecm_team_members?id=eq.${encodeURIComponent(memberId)}&org_id=eq.${encodeURIComponent(orgId)}`,
      { method: "DELETE", headers: cfg.headers }
    );
    if (!delRes.ok) {
      return NextResponse.json({ ok: false, error: "Failed to remove team member." }, { status: 500 });
    }
    await invalidateAdminOrgCaches(orgId);
    await logFounderAudit(cfg, orgId, "FOUNDER_TEAM_REMOVED", `Removed team member seat ${memberId}.`);
    return NextResponse.json({ ok: true });
  }

  // 5. Certificate Controls (Signed URL / Approve / Reject)
  if (action === "get_certificate_url") {
    const filePath = String(body.filePath || "").trim();
    if (
      !filePath ||
      filePath.startsWith("/") ||
      filePath.includes("..") ||
      filePath.includes("?") ||
      filePath.includes("#")
    ) {
      return NextResponse.json({ ok: false, error: "Invalid filePath." }, { status: 400 });
    }

    const signRes = await fetchWithTimeout(
      `${cfg.supabaseUrl}/storage/v1/object/sign/ecm-certificates/${filePath
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      {
        method: "POST",
        headers: cfg.headers,
        body: JSON.stringify({ expiresIn: 300 }),
      }
    );
    if (!signRes.ok) {
      return NextResponse.json({ ok: false, error: "Could not generate preview link." }, { status: 500 });
    }
    const signJson = (await signRes.json()) as { signedURL?: string };
    const signedUrl = signJson.signedURL
      ? `${cfg.supabaseUrl}/storage/v1${signJson.signedURL}`
      : null;
    return NextResponse.json(
      { ok: true, url: signedUrl },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  if (action === "review_certificate") {
    const certId = String(body.certId || "").trim();
    const customerId = String(body.customerId || "").trim();
    const orgId = String(body.orgId || "").trim();
    const decision = body.decision === "approved" ? "approved" : "rejected";
    const notes = String(body.notes || "").trim();

    if (!certId || !customerId || !orgId) {
      return NextResponse.json({ ok: false, error: "certId, customerId, orgId required." }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    let nextCustomerStatus: "valid" | "expiring_soon" | "expired" | "needs_fix" = "needs_fix";
    if (decision === "approved") {
      const certRows = await fetchJson<Array<{ expiration_date?: string | null }>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_certificates?id=eq.${encodeURIComponent(certId)}&org_id=eq.${encodeURIComponent(orgId)}&select=expiration_date&limit=1`,
        cfg.headers
      );
      nextCustomerStatus = resolveApprovedCustomerStatus(certRows?.[0]?.expiration_date);
    }
    const [certPatchRes, custPatchRes] = await Promise.all([
      fetchWithTimeout(
        `${cfg.supabaseUrl}/rest/v1/ecm_certificates?id=eq.${encodeURIComponent(certId)}&org_id=eq.${encodeURIComponent(orgId)}`,
        {
          method: "PATCH",
          headers: cfg.headers,
          body: JSON.stringify({
            review_status: decision,
            reviewer_notes: notes || (decision === "approved" ? "Approved by Founder Admin." : "Revision requested by Founder Admin."),
            reviewed_at: nowIso,
          }),
        }
      ),
      fetchWithTimeout(
        `${cfg.supabaseUrl}/rest/v1/ecm_customers?id=eq.${encodeURIComponent(customerId)}&org_id=eq.${encodeURIComponent(orgId)}`,
        {
          method: "PATCH",
          headers: cfg.headers,
          body: JSON.stringify({
            status: nextCustomerStatus,
            updated_at: nowIso,
          }),
        }
      ),
    ]);

    if (!certPatchRes.ok || !custPatchRes.ok) {
      return NextResponse.json(
        { ok: false, error: "Failed to update certificate or customer review status." },
        { status: 500 }
      );
    }

    await invalidateAdminOrgCaches(orgId);

    await logFounderAudit(
      cfg,
      orgId,
      decision === "approved" ? "FOUNDER_CERT_APPROVED" : "FOUNDER_CERT_REJECTED",
      `Founder Admin marked certificate ${decision} (customer status: ${nextCustomerStatus})${notes ? `: ${notes}` : "."}`,
      customerId
    );

    return NextResponse.json({ ok: true, customerStatus: nextCustomerStatus });
  }

  // 6. Delete a Single Customer
  if (action === "delete_customer") {
    const customerId = String(body.customerId || "").trim();
    const orgId = String(body.orgId || "").trim();
    const confirmText = String(body.confirmText || "");
    if (!customerId || !orgId) {
      return NextResponse.json({ ok: false, error: "customerId and orgId required." }, { status: 400 });
    }

    const [custRows, certRows] = await Promise.all([
      fetchJson<Array<{ id: string; company_name?: string; contact_email?: string; customer_code?: string }>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_customers?id=eq.${encodeURIComponent(customerId)}&org_id=eq.${encodeURIComponent(orgId)}&select=id,company_name,contact_email,customer_code&limit=1`,
        cfg.headers
      ),
      fetchJson<Array<{ file_path?: string }>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_certificates?customer_id=eq.${encodeURIComponent(customerId)}&org_id=eq.${encodeURIComponent(orgId)}&select=file_path`,
        cfg.headers
      ),
    ]);
    const customer = custRows?.[0];
    if (!customer) {
      return NextResponse.json({ ok: false, error: "Customer not found." }, { status: 404 });
    }
    const expectedCustomerConfirm = resolveCustomerConfirmTarget(
      customer.company_name,
      customer.contact_email,
      customer.customer_code
    );
    if (!matchesConfirmTarget(confirmText, expectedCustomerConfirm)) {
      return NextResponse.json(
        { ok: false, error: "Confirmation text must match this buyer's name before removing." },
        { status: 400 }
      );
    }

    if (Array.isArray(certRows) && certRows.length > 0) {
      await deleteStoragePaths(cfg, certRows.map((r) => String(r.file_path || "")));
    }

    const delRes = await fetchWithTimeout(
      `${cfg.supabaseUrl}/rest/v1/ecm_customers?id=eq.${encodeURIComponent(customerId)}&org_id=eq.${encodeURIComponent(orgId)}`,
      { method: "DELETE", headers: cfg.headers }
    );
    if (!delRes.ok) {
      return NextResponse.json({ ok: false, error: "Failed to delete customer." }, { status: 500 });
    }

    await invalidateAdminOrgCaches(orgId);

    await logFounderAudit(cfg, orgId, "FOUNDER_CUSTOMER_DELETED", `Deleted customer record ${customerId}.`);
    return NextResponse.json({ ok: true });
  }

  // 7. Clear Org Data (Keep account, wipe customers/certs/logs)
  if (action === "clear_org_data") {
    const orgId = String(body.orgId || "").trim();
    const confirmText = String(body.confirmText || "");
    if (!orgId) return NextResponse.json({ ok: false, error: "orgId required." }, { status: 400 });

    const [orgRows, certRows] = await Promise.all([
      fetchJson<Array<{ id: string; company_name?: string; reply_to_email: string }>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=id,company_name,reply_to_email&limit=1`,
        cfg.headers
      ),
      fetchJson<Array<{ file_path?: string }>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_certificates?org_id=eq.${encodeURIComponent(orgId)}&select=file_path`,
        cfg.headers
      ),
    ]);
    const org = orgRows?.[0];
    if (!org) return NextResponse.json({ ok: false, error: "Organization not found." }, { status: 404 });
    if (!matchesConfirmTarget(confirmText, resolveOrgConfirmTarget(org.company_name))) {
      return NextResponse.json(
        { ok: false, error: "Confirmation text must match this company's name before wiping data." },
        { status: 400 }
      );
    }
    const orgEmail = org.reply_to_email || "";

    if (Array.isArray(certRows) && certRows.length > 0) {
      await deleteStoragePaths(cfg, certRows.map((r) => String(r.file_path || "")));
    }

    const tables = ["ecm_certificates", "ecm_email_logs", "ecm_customers"];
    const deleteResults = await Promise.all(
      tables.map((tbl) =>
        fetchWithTimeout(`${cfg.supabaseUrl}/rest/v1/${tbl}?org_id=eq.${encodeURIComponent(orgId)}`, {
          method: "DELETE",
          headers: cfg.headers,
        })
      )
    );
    if (deleteResults.some((r) => !r.ok)) {
      return NextResponse.json({ ok: false, error: "Failed to clear all organization data." }, { status: 500 });
    }

    await invalidateAdminOrgCaches(orgId, orgEmail);
    await logFounderAudit(cfg, orgId, "FOUNDER_ORG_DATA_CLEARED", "Cleared all customers, certificates, and logs for this organization.");
    return NextResponse.json({ ok: true });
  }

  // 8. Delete Organization Completely (and optionally its Auth user)
  if (action === "delete_org") {
    const orgId = String(body.orgId || "").trim();
    const deleteAuthUser = Boolean(body.deleteAuthUser);
    const confirmText = String(body.confirmText || "");
    if (!orgId) return NextResponse.json({ ok: false, error: "orgId required." }, { status: 400 });

    const [orgRows, certRows] = await Promise.all([
      fetchJson<Array<{ id: string; company_name?: string; owner_user_id?: string; reply_to_email: string; branding?: Record<string, unknown> | null }>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=id,company_name,owner_user_id,reply_to_email,branding&limit=1`,
        cfg.headers
      ),
      fetchJson<Array<{ file_path?: string }>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_certificates?org_id=eq.${encodeURIComponent(orgId)}&select=file_path`,
        cfg.headers
      ),
    ]);
    const org = orgRows?.[0];
    if (!org) return NextResponse.json({ ok: false, error: "Organization not found." }, { status: 404 });
    if (!matchesConfirmTarget(confirmText, resolveOrgConfirmTarget(org.company_name))) {
      return NextResponse.json(
        { ok: false, error: "Confirmation text must match this company's name before deleting." },
        { status: 400 }
      );
    }

    const brandingOwnerEmail =
      org.branding && typeof org.branding === "object" && typeof org.branding._ownerEmail === "string"
        ? org.branding._ownerEmail
        : "";
    let ownerAuthEmail = "";
    if (org.owner_user_id) {
      const ownerLookup = await fetchAuthUserById(cfg, org.owner_user_id);
      if (ownerLookup.ok) ownerAuthEmail = ownerLookup.email;
    }
    // Prevent accidental deletion of founder account itself (check reply-to, stamped owner email, and real Auth owner)
    if (
      isFounderProtectedEmail(org.reply_to_email) ||
      isFounderProtectedEmail(brandingOwnerEmail) ||
      isFounderProtectedEmail(ownerAuthEmail)
    ) {
      return NextResponse.json(
        { ok: false, error: "Safety guard: cannot delete the founder admin account." },
        { status: 400 }
      );
    }

    if (Array.isArray(certRows) && certRows.length > 0) {
      await deleteStoragePaths(cfg, certRows.map((r) => String(r.file_path || "")));
    }

    await fetchWithTimeout(
      `${cfg.supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_id=eq.${encodeURIComponent(orgId)}`,
      { method: "DELETE", headers: cfg.headers }
    ).catch(() => {});
    if (org.reply_to_email) {
      await fetchWithTimeout(
        `${cfg.supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_email=eq.${encodeURIComponent(org.reply_to_email.toLowerCase())}`,
        { method: "DELETE", headers: cfg.headers }
      ).catch(() => {});
    }

    const delOrgRes = await fetchWithTimeout(`${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}`, {
      method: "DELETE",
      headers: cfg.headers,
    });
    if (!delOrgRes.ok) {
      return NextResponse.json({ ok: false, error: "Failed to delete organization." }, { status: 500 });
    }

    await invalidateAdminOrgCaches(orgId, org.reply_to_email);

    let authDeleteWarning: string | undefined;
    if (deleteAuthUser && org.owner_user_id) {
      try {
        const authDelRes = await fetchWithTimeout(
          `${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(org.owner_user_id)}`,
          {
            method: "DELETE",
            headers: cfg.headers,
          }
        );
        if (!authDelRes.ok && authDelRes.status !== 404) {
          console.error(`[admin] delete_org auth user deletion failed (HTTP ${authDelRes.status})`);
          authDeleteWarning =
            "The company and its data were deleted, but the owner login could not be removed automatically. Please delete it manually from Users & Logins.";
        }
      } catch (err) {
        console.error("[admin] delete_org auth user deletion error:", err);
        authDeleteWarning =
          "The company and its data were deleted, but the owner login could not be removed automatically. Please delete it manually from Users & Logins.";
      }
    }

    return NextResponse.json({
      ok: true,
      ...(authDeleteWarning ? { warning: authDeleteWarning } : {}),
    });
  }

  // 9. Update Custom Certificate / Seat Limit Overrides for an Organization
  if (action === "update_custom_limits") {
    const orgId = String(body.orgId || "").trim();
    if (!orgId) return NextResponse.json({ ok: false, error: "orgId required" }, { status: 400 });

    const rawMaxCerts = body.customMaxCerts;
    const rawMaxSeats = body.customMaxSeats;
    let nextMaxCerts: number | null = null;
    if (rawMaxCerts !== null && rawMaxCerts !== "" && rawMaxCerts !== undefined) {
      const parsed = Number(rawMaxCerts);
      if (!Number.isFinite(parsed) || parsed < 1) {
        return NextResponse.json(
          { ok: false, error: "Custom max certificates must be a positive number." },
          { status: 400 }
        );
      }
      nextMaxCerts = Math.max(1, Math.min(100000, Math.round(parsed)));
    }
    let nextMaxSeats: number | null = null;
    if (rawMaxSeats !== null && rawMaxSeats !== "" && rawMaxSeats !== undefined) {
      const parsed = Number(rawMaxSeats);
      if (!Number.isFinite(parsed) || parsed < 1) {
        return NextResponse.json(
          { ok: false, error: "Custom max team seats must be a positive number." },
          { status: 400 }
        );
      }
      nextMaxSeats = Math.max(1, Math.min(500, Math.round(parsed)));
    }

    const patchRes = await atomicPatchOrgBranding({
      supabaseUrl: cfg.supabaseUrl,
      serviceKey: cfg.serviceKey,
      orgId,
      mutate: (cur) => {
        if (nextMaxCerts === null && nextMaxSeats === null) {
          delete cur._customLimits;
        } else {
          cur._customLimits = {
            ...(nextMaxCerts !== null ? { maxCerts: nextMaxCerts } : {}),
            ...(nextMaxSeats !== null ? { maxSeats: nextMaxSeats } : {}),
          };
        }
        return cur;
      },
    });
    if (!patchRes.ok) {
      return NextResponse.json({ ok: false, error: "Could not save custom limits." }, { status: 500 });
    }
    await invalidateAdminOrgCaches(orgId);
    await logFounderAudit(
      cfg,
      orgId,
      "FOUNDER_LIMITS_UPDATED",
      `Updated custom limits: certs=${nextMaxCerts ?? "plan default"}, seats=${nextMaxSeats ?? "plan default"}.`
    );
    return NextResponse.json({ ok: true });
  }

  // 10. Bulk Update Multiple Organizations
  if (action === "bulk_update_orgs") {
    const rawIds = Array.isArray(body.orgIds) ? body.orgIds : [];
    const orgIds = Array.from(new Set(rawIds.map((x) => String(x || "").trim()).filter(Boolean))).slice(0, 100);
    const bulkOp = String(body.bulkOp || "").trim();
    if (orgIds.length === 0) {
      return NextResponse.json({ ok: false, error: "Select at least one company." }, { status: 400 });
    }
    if (
      bulkOp !== "extend_trial_14" &&
      bulkOp !== "set_plan" &&
      bulkOp !== "set_status" &&
      bulkOp !== "set_comp"
    ) {
      return NextResponse.json({ ok: false, error: "Unsupported bulk operation." }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const plus14Iso = new Date(Date.now() + 14 * 86400000).toISOString();
    const validStatuses: SubStatus[] = ["trialing", "active", "on_hold", "cancelled", "expired", "pending_payment"];
    const targetPlanTier: PlanTier =
      body.planTier === "growth" || body.planTier === "firm" ? body.planTier : "starter";
    const targetStatus: SubStatus = validStatuses.includes(body.subscriptionStatus as SubStatus)
      ? (body.subscriptionStatus as SubStatus)
      : "on_hold";
    const targetIsComp = Boolean(body.isComp);

    // Preload owner_user_id + current plan/status + Dodo linkage for auth metadata sync & drift warning
    const orgMetaRows = await fetchJson<
      Array<{
        id: string;
        owner_user_id?: string | null;
        plan_tier?: string | null;
        subscription_status?: string | null;
        dodo_subscription_id?: string | null;
      }>
    >(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=in.(${orgIds.map(encodeURIComponent).join(",")})&select=id,owner_user_id,plan_tier,subscription_status,dodo_subscription_id`,
      cfg.headers
    );
    const orgMetaById = new Map<string, NonNullable<typeof orgMetaRows>[number]>();
    for (const row of Array.isArray(orgMetaRows) ? orgMetaRows : []) {
      if (row?.id) orgMetaById.set(row.id, row);
    }

    let dodoLinkedCount = 0;

    const batch = await runInControlledBatches(
      orgIds,
      async (orgId) => {
        const extraCols: Record<string, unknown> = { last_billing_event_at: nowIso };
        let auditSummary = "";
        const mutateFn = (cur: Record<string, unknown>) => {
          if (bulkOp === "extend_trial_14") {
            cur._trialEndsAt = plus14Iso;
            delete cur._onHoldSince;
          } else if (bulkOp === "set_status" && targetStatus === "on_hold") {
            if (!cur._onHoldSince) cur._onHoldSince = nowIso;
          } else if (bulkOp === "set_status" && (targetStatus === "active" || targetStatus === "trialing")) {
            delete cur._onHoldSince;
            delete cur._cancelledAt;
          } else if (bulkOp === "set_comp") {
            cur._founderComp = targetIsComp;
          }
          return cur;
        };

        if (bulkOp === "extend_trial_14") {
          extraCols.subscription_status = "trialing";
          extraCols.current_period_end = plus14Iso;
          extraCols.trial_ends_at = plus14Iso;
          extraCols.on_hold_since = null;
          auditSummary = "Bulk action: extended trial by 14 days.";
        } else if (bulkOp === "set_plan") {
          extraCols.plan_tier = targetPlanTier;
          auditSummary = `Bulk action: changed plan to ${targetPlanTier.toUpperCase()}.`;
        } else if (bulkOp === "set_status") {
          extraCols.subscription_status = targetStatus;
          if (targetStatus === "on_hold") extraCols.on_hold_since = nowIso;
          if (targetStatus === "active" || targetStatus === "trialing") extraCols.on_hold_since = null;
          auditSummary = `Bulk action: set status to ${targetStatus}.`;
        } else {
          auditSummary = `Bulk action: set free comp=${targetIsComp}.`;
        }

        let patchRes = await atomicPatchOrgBranding({
          supabaseUrl: cfg.supabaseUrl,
          serviceKey: cfg.serviceKey,
          orgId,
          mutate: mutateFn,
          extraColumns: extraCols,
        });
        if (!patchRes.ok && patchRes.status === 400) {
          patchRes = await atomicPatchOrgBranding({
            supabaseUrl: cfg.supabaseUrl,
            serviceKey: cfg.serviceKey,
            orgId,
            mutate: mutateFn,
            extraColumns: stripTypedBillingColumns(extraCols),
          });
        }
        if (!patchRes.ok) {
          return { ok: false, error: `Update failed for ${orgId}` };
        }

        const meta = orgMetaById.get(orgId);
        if (meta?.dodo_subscription_id && bulkOp !== "set_comp") {
          dodoLinkedCount++;
        }

        const postTasks: Array<Promise<unknown>> = [
          invalidateAdminOrgCaches(orgId),
          logFounderAudit(cfg, orgId, "FOUNDER_BULK_UPDATE", auditSummary),
        ];
        if (meta?.owner_user_id && bulkOp !== "set_comp") {
          const syncedPlanTier = String(extraCols.plan_tier || meta.plan_tier || "starter");
          const syncedSubStatus = String(
            extraCols.subscription_status || meta.subscription_status || "trialing"
          );
          postTasks.push(
            fetchWithTimeout(
              `${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(meta.owner_user_id)}`,
              {
                method: "PUT",
                signal: AbortSignal.timeout(8000),
                headers: cfg.headers,
                body: JSON.stringify({
                  user_metadata: {
                    plan_tier: syncedPlanTier,
                    subscription_status: syncedSubStatus,
                  },
                }),
              }
            ).catch(() => {})
          );
        }
        await Promise.all(postTasks);
        return { ok: true, value: orgId };
      },
      { concurrency: 6 }
    );

    const updatedCount = batch.succeededCount;
    const failedCount = batch.failedCount;
    if (updatedCount === 0 && failedCount > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not update any of the selected accounts.",
          updatedCount: 0,
          failedCount,
          totalCount: batch.totalCount,
        },
        { status: 500 }
      );
    }

    const partialWarning = buildBulkPartialWarning({
      succeededCount: updatedCount,
      failedCount,
      totalCount: batch.totalCount,
      verb: "Updated",
      itemPlural: "accounts",
    });
    const bulkDodoWarning =
      dodoLinkedCount > 0
        ? `${dodoLinkedCount} updated workspace${dodoLinkedCount === 1 ? " is" : "s are"} linked to live Dodo Payments subscriptions. Database-only overrides may be overwritten by future Dodo webhooks unless updated in Dodo Payments.`
        : undefined;
    const warning = combineWarnings(partialWarning, bulkDodoWarning);

    return NextResponse.json({
      ok: true,
      updatedCount,
      failedCount,
      totalCount: batch.totalCount,
      ...(warning ? { warning } : {}),
    });
  }

  // 11. Bulk Approve or Reject Certificates
  if (action === "bulk_review_certificates") {
    const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
    const decision = body.decision === "approved" ? "approved" : "rejected";
    const notes = String(body.notes || "").trim();
    const seenCertIds = new Set<string>();
    const items: Array<{ certId: string; customerId: string; orgId: string }> = [];
    for (const i of rawItems) {
      const certId = String(i.certId || "").trim();
      const customerId = String(i.customerId || "").trim();
      const orgId = String(i.orgId || "").trim();
      if (!certId || !customerId || !orgId || seenCertIds.has(certId)) continue;
      seenCertIds.add(certId);
      items.push({ certId, customerId, orgId });
      if (items.length >= 100) break;
    }

    if (items.length === 0) {
      return NextResponse.json({ ok: false, error: "Select at least one certificate." }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const expiryByCertId = new Map<string, string | null>();
    if (decision === "approved") {
      const certIds = Array.from(new Set(items.map((i) => i.certId)));
      const certRows = await fetchJson<Array<{ id: string; expiration_date?: string | null }>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_certificates?id=in.(${certIds.map(encodeURIComponent).join(",")})&select=id,expiration_date`,
        cfg.headers
      );
      for (const row of Array.isArray(certRows) ? certRows : []) {
        if (row?.id) expiryByCertId.set(row.id, row.expiration_date ?? null);
      }
    }
    const touchedOrgs = new Set<string>();

    const batch = await runInControlledBatches(
      items,
      async (item) => {
        const nextCustomerStatus =
          decision === "approved"
            ? resolveApprovedCustomerStatus(expiryByCertId.get(item.certId))
            : "needs_fix";
        const [certPatchRes, custPatchRes] = await Promise.all([
          fetchWithTimeout(
            `${cfg.supabaseUrl}/rest/v1/ecm_certificates?id=eq.${encodeURIComponent(item.certId)}&org_id=eq.${encodeURIComponent(item.orgId)}`,
            {
              method: "PATCH",
              signal: AbortSignal.timeout(8000),
              headers: cfg.headers,
              body: JSON.stringify({
                review_status: decision,
                reviewer_notes: notes || (decision === "approved" ? "Bulk approved by Founder." : "Bulk flagged for revision by Founder."),
                reviewed_at: nowIso,
              }),
            }
          ),
          fetchWithTimeout(
            `${cfg.supabaseUrl}/rest/v1/ecm_customers?id=eq.${encodeURIComponent(item.customerId)}&org_id=eq.${encodeURIComponent(item.orgId)}`,
            {
              method: "PATCH",
              signal: AbortSignal.timeout(8000),
              headers: cfg.headers,
              body: JSON.stringify({ status: nextCustomerStatus, updated_at: nowIso }),
            }
          ),
        ]);
        if (!certPatchRes.ok || !custPatchRes.ok) {
          return { ok: false, error: `Could not update certificate ${item.certId}` };
        }
        touchedOrgs.add(item.orgId);
        await logFounderAudit(
          cfg,
          item.orgId,
          decision === "approved" ? "FOUNDER_CERT_APPROVED" : "FOUNDER_CERT_REJECTED",
          `Bulk ${decision} certificate ${item.certId} (customer status: ${nextCustomerStatus}).`,
          item.customerId
        );
        return { ok: true, value: item.certId };
      },
      { concurrency: 6 }
    );

    await runInControlledBatches(
      Array.from(touchedOrgs),
      async (oid) => {
        await invalidateAdminOrgCaches(oid);
        return { ok: true, value: oid };
      },
      { concurrency: 6 }
    );

    const updatedCount = batch.succeededCount;
    const failedCount = batch.failedCount;
    if (updatedCount === 0 && failedCount > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not update any of the selected certificates.",
          updatedCount: 0,
          failedCount,
          totalCount: batch.totalCount,
        },
        { status: 500 }
      );
    }

    const warning = buildBulkPartialWarning({
      succeededCount: updatedCount,
      failedCount,
      totalCount: batch.totalCount,
      verb: decision === "approved" ? "Approved" : "Flagged",
      itemPlural: "certificates",
    });

    return NextResponse.json({
      ok: true,
      updatedCount,
      failedCount,
      totalCount: batch.totalCount,
      ...(warning ? { warning } : {}),
    });
  }

  // 12. Send Targeted Founder Email / Mini-Broadcast
  if (action === "send_founder_email") {
    const rawRecipients = Array.isArray(body.recipients) ? (body.recipients as Array<Record<string, unknown>>) : [];
    const seenEmails = new Set<string>();
    const recipients: Array<{ email: string; name: string }> = [];
    for (const r of rawRecipients) {
      const email = String(r.email || "").trim().toLowerCase();
      const name = String(r.name || "").trim();
      if (!email || !email.includes("@") || seenEmails.has(email)) continue;
      seenEmails.add(email);
      recipients.push({ email, name });
      if (recipients.length >= 50) break;
    }
    const subject = String(body.subject || "").trim().slice(0, 180);
    const message = String(body.message || "").trim().slice(0, 6000);

    if (recipients.length === 0 || !subject || !message) {
      return NextResponse.json(
        { ok: false, error: "Recipients, subject, and message are required." },
        { status: 400 }
      );
    }

    const batch = await runInControlledBatches(
      recipients,
      async (r) => {
        const ok = await sendFounderDirectEmail({
          toEmail: r.email,
          toName: r.name,
          subject,
          message,
        });
        return ok
          ? { ok: true, value: r.email }
          : { ok: false, error: `Failed to email ${r.email}` };
      },
      { concurrency: 2, delayMsBetweenWaves: 550 }
    );

    const sentCount = batch.succeededCount;
    const failedCount = batch.failedCount;
    if (sentCount === 0 && failedCount > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not deliver any of the selected emails.",
          sentCount: 0,
          failedCount,
          totalCount: batch.totalCount,
        },
        { status: 500 }
      );
    }

    const warning = buildBulkPartialWarning({
      succeededCount: sentCount,
      failedCount,
      totalCount: batch.totalCount,
      verb: "Sent",
      itemPlural: "emails",
    });

    return NextResponse.json({
      ok: true,
      sentCount,
      failedCount,
      totalCount: batch.totalCount,
      ...(warning ? { warning } : {}),
    });
  }

  // 13. Confirm Unverified User Email in Supabase Auth
  if (action === "confirm_user_email") {
    const userId = String(body.userId || "").trim();
    const orgId = String(body.orgId || "").trim();
    if (!userId) return NextResponse.json({ ok: false, error: "userId required." }, { status: 400 });
    const res = await fetchWithTimeout(`${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: "PUT",
      headers: cfg.headers,
      body: JSON.stringify({ email_confirm: true }),
    });
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: "Could not confirm user email." }, { status: 500 });
    }
    if (orgId) {
      await logFounderAudit(cfg, orgId, "FOUNDER_EMAIL_CONFIRMED", `Confirmed owner login email (${userId}).`);
    }
    return NextResponse.json({ ok: true });
  }

  // 14. Send Password Reset to a User (always uses live public website URL, never localhost)
  if (action === "send_password_reset") {
    const email = String(body.email || "").trim().toLowerCase();
    const orgId = String(body.orgId || "").trim();
    if (!email || !email.includes("@")) {
      return NextResponse.json({ ok: false, error: "Valid email required." }, { status: 400 });
    }
    const resetRes = await sendFounderTriggeredPasswordReset(cfg, email);
    if (!resetRes.ok) {
      return NextResponse.json({ ok: false, error: resetRes.error }, { status: 500 });
    }
    if (orgId) {
      await logFounderAudit(cfg, orgId, "FOUNDER_PASSWORD_RESET_SENT", `Sent password reset email to ${email}.`);
    }
    return NextResponse.json({ ok: true });
  }

  // 15. Lock or Unlock a User Login (Supabase Auth ban_duration)
  if (action === "toggle_user_ban") {
    const userId = String(body.userId || "").trim();
    const orgId = String(body.orgId || "").trim();
    const ban = Boolean(body.ban);
    if (!userId) return NextResponse.json({ ok: false, error: "userId required." }, { status: 400 });

    // Always look up the authoritative auth user by ID rather than trusting client-supplied email
    const authLookup = await fetchAuthUserById(cfg, userId);
    if (!authLookup.ok) {
      return NextResponse.json({ ok: false, error: authLookup.error }, { status: authLookup.status });
    }
    if (ban && isFounderProtectedEmail(authLookup.email)) {
      return NextResponse.json(
        { ok: false, error: "Safety guard: cannot suspend the founder admin login." },
        { status: 400 }
      );
    }
    const res = await fetchWithTimeout(`${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: "PUT",
      headers: cfg.headers,
      body: JSON.stringify({ ban_duration: ban ? "876000h" : "none" }),
    });
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: "Could not update user login status." }, { status: 500 });
    }
    if (orgId) {
      await logFounderAudit(
        cfg,
        orgId,
        ban ? "FOUNDER_USER_SUSPENDED" : "FOUNDER_USER_UNSUSPENDED",
        `${ban ? "Suspended" : "Restored"} login access for ${authLookup.email || userId}.`
      );
    }
    return NextResponse.json({ ok: true });
  }

  // 16. Bulk Confirm Unverified User Emails
  if (action === "bulk_confirm_user_emails") {
    const rawIds = Array.isArray(body.userIds) ? body.userIds : [];
    const userIds = Array.from(new Set(rawIds.map((x) => String(x || "").trim()).filter(Boolean))).slice(0, 100);
    if (userIds.length === 0) {
      return NextResponse.json({ ok: false, error: "Select at least one user." }, { status: 400 });
    }
    const batch = await runInControlledBatches(
      userIds,
      async (userId) => {
        const res = await fetchWithTimeout(`${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
          method: "PUT",
          signal: AbortSignal.timeout(8000),
          headers: cfg.headers,
          body: JSON.stringify({ email_confirm: true }),
        });
        return res.ok
          ? { ok: true, value: userId }
          : { ok: false, error: `Could not confirm ${userId}` };
      },
      { concurrency: 6 }
    );
    const confirmedCount = batch.succeededCount;
    const failedCount = batch.failedCount;
    if (confirmedCount === 0 && failedCount > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not confirm any of the selected user emails.",
          confirmedCount: 0,
          failedCount,
          totalCount: batch.totalCount,
        },
        { status: 500 }
      );
    }
    const warning = buildBulkPartialWarning({
      succeededCount: confirmedCount,
      failedCount,
      totalCount: batch.totalCount,
      verb: "Confirmed",
      itemPlural: "user emails",
    });
    return NextResponse.json({
      ok: true,
      confirmedCount,
      failedCount,
      totalCount: batch.totalCount,
      ...(warning ? { warning } : {}),
    });
  }

  // 17. Bulk Send Password Reset Emails (always uses live public website URL, never localhost)
  if (action === "bulk_send_password_reset") {
    const rawEmails = Array.isArray(body.emails) ? body.emails : [];
    const emails = Array.from(
      new Set(rawEmails.map((x) => String(x || "").trim().toLowerCase()).filter((e) => e.includes("@")))
    ).slice(0, 50);
    if (emails.length === 0) {
      return NextResponse.json({ ok: false, error: "Select at least one user email." }, { status: 400 });
    }
    const batch = await runInControlledBatches(
      emails,
      async (email) => {
        const resetRes = await sendFounderTriggeredPasswordReset(cfg, email);
        return resetRes.ok
          ? { ok: true, value: email }
          : { ok: false, error: resetRes.error || `Failed for ${email}` };
      },
      { concurrency: 2, delayMsBetweenWaves: 550 }
    );
    const sentCount = batch.succeededCount;
    const failedCount = batch.failedCount;
    if (sentCount === 0 && failedCount > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not send any password reset emails.",
          sentCount: 0,
          failedCount,
          totalCount: batch.totalCount,
        },
        { status: 500 }
      );
    }
    const warning = buildBulkPartialWarning({
      succeededCount: sentCount,
      failedCount,
      totalCount: batch.totalCount,
      verb: "Sent",
      itemPlural: "password reset emails",
    });
    return NextResponse.json({
      ok: true,
      sentCount,
      failedCount,
      totalCount: batch.totalCount,
      ...(warning ? { warning } : {}),
    });
  }

  // 18. Delete an Orphaned Auth User (no organization or team seat attached)
  if (action === "delete_auth_user") {
    const userId = String(body.userId || "").trim();
    const confirmText = String(body.confirmText || "");
    if (!userId) return NextResponse.json({ ok: false, error: "userId required." }, { status: 400 });

    // Always look up the authoritative auth user by ID rather than trusting client-supplied email
    const authLookup = await fetchAuthUserById(cfg, userId);
    if (!authLookup.ok) {
      return NextResponse.json({ ok: false, error: authLookup.error }, { status: authLookup.status });
    }
    if (isFounderProtectedEmail(authLookup.email)) {
      return NextResponse.json(
        { ok: false, error: "Safety guard: cannot delete the founder admin login." },
        { status: 400 }
      );
    }
    if (!matchesConfirmTarget(confirmText, authLookup.email)) {
      return NextResponse.json(
        { ok: false, error: "Confirmation text must match this login's email address before deleting." },
        { status: 400 }
      );
    }

    // Enforce server-side that this login owns no company and holds no team seat
    const orphanCheck = await checkUserOrphanedForDeletion(cfg, userId, authLookup.email);
    if (!orphanCheck.ok) {
      return NextResponse.json({ ok: false, error: orphanCheck.error }, { status: 500 });
    }
    if (!orphanCheck.orphaned) {
      return NextResponse.json({ ok: false, error: orphanCheck.reason }, { status: 409 });
    }

    const res = await fetchWithTimeout(`${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
      method: "DELETE",
      headers: cfg.headers,
    });
    if (!res.ok) {
      return NextResponse.json({ ok: false, error: "Could not delete user login." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  // 19. Save Live Site Controls & Customer Dashboard Announcement
  if (action === "save_site_controls") {
    const next = await saveSiteControlsAndAnnouncement({
      announcement:
        body.announcement && typeof body.announcement === "object"
          ? (body.announcement as Record<string, unknown>)
          : undefined,
      siteControls:
        body.siteControls && typeof body.siteControls === "object"
          ? (body.siteControls as Record<string, unknown>)
          : undefined,
      availability:
        body.availability && typeof body.availability === "object"
          ? (body.availability as Record<string, unknown>)
          : undefined,
    });
    return NextResponse.json({ ok: true, siteSettings: next });
  }

  return NextResponse.json({ ok: false, error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    if (isTimeoutError(err)) {
      return NextResponse.json(
        { ok: false, error: "A database or upstream service timed out. Please try again." },
        { status: 504 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "Could not complete that action. Please try again." },
      { status: 500 }
    );
  }
}
