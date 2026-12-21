import { NextResponse } from "next/server";
import {
  checkRateLimitDistributed,
  getClientIp,
  verifyPassword,
} from "@/lib/ecm/ecmServerAuth";
import { getServerOrgTrialSummary, getSupabaseServiceConfig, invalidateOrgContextByOrgId, ServerOrgRow } from "@/lib/ecm/ecmServerOrg";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { daysUntilDate } from "@/lib/ecm/ecmValidator";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import type { StoredAuditorShareLink } from "../route";

const TOKEN_RE = /^[a-f0-9]{64}$/;

interface OrgWithBranding {
  id: string;
  company_name?: string | null;
  plan_tier?: string | null;
  subscription_status?: string | null;
  current_period_end?: string | null;
  created_at?: string | null;
  branding?: Record<string, unknown> | null;
}

interface ValidCustomerRow {
  id: string;
  company_name: string;
  state_code: string;
  additional_states?: string[] | null;
  exemption_type?: string | null;
  expected_form?: string | null;
  status: string;
}

interface CertRow {
  id: string;
  customer_id: string;
  state_code?: string | null;
  file_name?: string | null;
  file_path?: string | null;
  mime_type?: string | null;
  review_status?: string | null;
  tax_id?: string | null;
  form_number?: string | null;
  signed_date?: string | null;
  expiration_date?: string | null;
  validation_score?: number | null;
  uploaded_at?: string | null;
}

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

async function createShortLivedSignedUrl(
  supabaseUrl: string,
  authHeaders: Record<string, string>,
  filePath: string | null | undefined
): Promise<string | null> {
  if (!filePath || filePath === "portal_upload" || filePath === "data_url") return null;
  if (filePath.startsWith("data:")) return filePath;
  const encodedPath = filePath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  try {
    const res = await fetch(
      `${supabaseUrl}/storage/v1/object/sign/ecm-certificates/${encodedPath}`,
      {
        method: "POST",
        headers: {
          ...authHeaders,
          "Content-Type": "application/json",
        },
        // Short 30-minute expiry for external read-only auditor links
        body: JSON.stringify({ expiresIn: 1800 }),
      }
    );
    if (res.ok) {
      const data = (await res.json().catch(() => ({}))) as { signedURL?: string };
      if (data.signedURL) {
        return data.signedURL.startsWith("http")
          ? data.signedURL
          : `${supabaseUrl}/storage/v1${data.signedURL}`;
      }
    }
  } catch {
    // Ignore storage sign errors
  }
  return null;
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const ipLimit = await checkRateLimitDistributed(`auditor_view_ip:${ip}`, 30, 10 * 60 * 1000);
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    token?: string;
    passcode?: string;
  };
  const token = String(body.token || "").trim().toLowerCase();
  const passcode = typeof body.passcode === "string" ? body.passcode.trim() : "";

  if (!TOKEN_RE.test(token)) {
    return NextResponse.json({ ok: false, error: "Invalid or expired auditor link." }, { status: 404 });
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json({ ok: false, error: "Audit room service unavailable." }, { status: 500 });
  }

  // Direct JSONB containment lookup in PostgREST (scales cleanly past 500+ organizations)
  const containmentFilter = encodeURIComponent(JSON.stringify({ _auditorShareLinks: [{ token }] }));
  const orgRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_organizations?branding=cs.${containmentFilter}&select=id,company_name,plan_tier,subscription_status,current_period_end,created_at,branding&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!orgRes.ok) {
    return NextResponse.json({ ok: false, error: "Could not load audit room." }, { status: 500 });
  }
  const orgs = (await orgRes.json().catch(() => [])) as OrgWithBranding[];

  let matchedOrg: OrgWithBranding | null = null;
  let matchedLink: StoredAuditorShareLink | null = null;
  for (const org of orgs) {
    const b = org.branding && typeof org.branding === "object" ? org.branding : null;
    const links = b && Array.isArray(b._auditorShareLinks) ? (b._auditorShareLinks as StoredAuditorShareLink[]) : [];
    const found = links.find((l) => l.token === token);
    if (found) {
      matchedOrg = org;
      matchedLink = found;
      break;
    }
  }

  if (!matchedOrg || !matchedLink) {
    return NextResponse.json({ ok: false, error: "This auditor link does not exist." }, { status: 404 });
  }

  // Enforce active subscription / trial lock — CPA/Firm child client workspaces inherit billing from their parent Firm org
  let billingOrgForLockCheck: OrgWithBranding = matchedOrg;
  const matchedBrandingObj =
    matchedOrg.branding && typeof matchedOrg.branding === "object" ? matchedOrg.branding : null;
  const parentOrgId =
    matchedBrandingObj?._isChildEntity === true && typeof matchedBrandingObj._parentOrgId === "string"
      ? matchedBrandingObj._parentOrgId.trim()
      : "";
  if (parentOrgId) {
    const parentRes = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(parentOrgId)}&select=id,company_name,plan_tier,subscription_status,current_period_end,created_at,branding&limit=1`,
      { headers: cfg.headers, cache: "no-store" }
    ).catch(() => null);
    if (parentRes?.ok) {
      const parentRows = (await parentRes.json().catch(() => [])) as OrgWithBranding[];
      if (parentRows[0]) {
        billingOrgForLockCheck = parentRows[0];
      }
    }
  }
  if (getServerOrgTrialSummary(billingOrgForLockCheck as unknown as ServerOrgRow).isLocked) {
    return NextResponse.json(
      { ok: false, error: "This workspace's subscription or trial is currently inactive. Ask the workspace administrator to reactivate access." },
      { status: 402 }
    );
  }

  if (matchedLink.revoked) {
    return NextResponse.json(
      { ok: false, error: "This auditor link has been revoked by the workspace administrator." },
      { status: 410 }
    );
  }

  if (Date.now() > Date.parse(matchedLink.expiresAt)) {
    return NextResponse.json(
      { ok: false, error: "This auditor link has expired. Please request a fresh link." },
      { status: 410 }
    );
  }

  const orgName = String(matchedOrg.company_name || "Organization");

  // Enforce passcode gate BEFORE returning any customer or certificate records.
  // Only the minimum context needed to render the passcode screen is revealed first.
  if (matchedLink.passcodeHash) {
    if (!passcode) {
      return NextResponse.json({
        ok: true,
        requiresPasscode: true,
        orgName,
        label: matchedLink.label,
        expiresAt: matchedLink.expiresAt,
      });
    }

    const passLimit = await checkRateLimitDistributed(`auditor_pass_fail:${token.slice(0, 16)}:${ip}`, 5, 15 * 60 * 1000);
    if (!passLimit.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many passcode attempts. Please wait 15 minutes." },
        { status: 429, headers: { "Retry-After": String(passLimit.retryAfterSec) } }
      );
    }
    // The limit above is per network address. This one is per link, so guesses spread across
    // many addresses are capped as well.
    const linkPassLimit = await checkRateLimitDistributed(`auditor_pass_link:${token.slice(0, 16)}`, 40, 15 * 60 * 1000);
    if (!linkPassLimit.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many passcode attempts on this link. Please wait 15 minutes." },
        { status: 429, headers: { "Retry-After": String(linkPassLimit.retryAfterSec) } }
      );
    }

    if (!verifyPassword(passcode, matchedLink.passcodeHash)) {
      return NextResponse.json(
        { ok: false, error: "Incorrect passcode. Please check with the CPA or company administrator." },
        { status: 403 }
      );
    }
  }

  // Strictly read ONLY approved/valid customers scoped to this org + optional states filter (including multi-state buyers).
  // `expiring_soon` customers are included too: their certificates are still valid and must
  // not silently disappear from audit coverage.
  const custRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(matchedOrg.id)}&select=id,company_name,state_code,additional_states,exemption_type,expected_form,status&order=company_name.asc&limit=2000`,
    { headers: cfg.headers, cache: "no-store" }
  );
  const allValidCustomers = custRes.ok
    ? ((await custRes.json().catch(() => [])) as ValidCustomerRow[])
    : [];

  const getRowStates = (c: ValidCustomerRow): string[] => {
    const list = [String(c.state_code || "").trim().toUpperCase()];
    if (Array.isArray(c.additional_states)) {
      for (const s of c.additional_states) {
        const norm = String(s || "").trim().toUpperCase();
        if (norm && !list.includes(norm)) list.push(norm);
      }
    }
    return list.filter(Boolean);
  };

  const allowedStateSet =
    matchedLink.states.length > 0 ? new Set(matchedLink.states.map((s) => s.toUpperCase())) : null;
  const scopedCustomers = allowedStateSet
    ? allValidCustomers.filter((c) => getRowStates(c).some((st) => allowedStateSet.has(st)))
    : allValidCustomers;

  const customerIds = scopedCustomers.map((c) => c.id);
  const allCerts: CertRow[] = [];
  if (customerIds.length > 0) {
    const chunkSize = 100;
    const chunks: string[][] = [];
    for (let i = 0; i < customerIds.length; i += chunkSize) {
      chunks.push(customerIds.slice(i, i + chunkSize));
    }
    const chunkResults = await Promise.all(
      chunks.map(async (ids) => {
        const inFilter = ids.map((id) => encodeURIComponent(id)).join(",");
        // Only APPROVED certificates belong in an audit room. Pending-review documents must
        // never be presented to an auditor as approved evidence.
        const certRes = await fetch(
          `${cfg.supabaseUrl}/rest/v1/ecm_certificates?org_id=eq.${encodeURIComponent(matchedOrg.id)}&customer_id=in.(${inFilter})&review_status=eq.approved&select=id,customer_id,state_code,file_name,file_path,mime_type,review_status,tax_id,form_number,signed_date,expiration_date,validation_score,uploaded_at&order=uploaded_at.desc&limit=1000`,
          { headers: cfg.headers, cache: "no-store" }
        );
        if (!certRes.ok) {
          const errText = await certRes.text().catch(() => "");
          console.error("[auditor-links/view] ecm_certificates query failed:", certRes.status, errText);
          throw new Error(`Certificate query failed (HTTP ${certRes.status})`);
        }
        return (await certRes.json().catch(() => [])) as CertRow[];
      })
    ).catch((err) => {
      console.error("[auditor-links/view] Failed loading certificates:", err);
      return null;
    });
    if (!chunkResults) {
      return NextResponse.json(
        { ok: false, error: "Could not load exemption certificates for this audit room. Please try again." },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }
    for (const rows of chunkResults) {
      allCerts.push(...rows);
    }
  }

  // Map latest approved (or non-rejected) certificate per (customer_id, state_code) so multi-state certificates are preserved
  const customerById = new Map(scopedCustomers.map((c) => [c.id, c]));
  const certsByCustomerAndState = new Map<string, Map<string, CertRow>>();
  for (const cert of allCerts) {
    const daysLeft = cert.expiration_date ? daysUntilDate(cert.expiration_date) : null;
    if (daysLeft !== null && daysLeft < 0) continue;
    const cust = customerById.get(cert.customer_id);
    const certState = String(cert.state_code || cust?.state_code || "").trim().toUpperCase() || "US";
    let stateMap = certsByCustomerAndState.get(cert.customer_id);
    if (!stateMap) {
      stateMap = new Map<string, CertRow>();
      certsByCustomerAndState.set(cert.customer_id, stateMap);
    }
    const existing = stateMap.get(certState);
    if (!existing || (existing.review_status !== "approved" && cert.review_status === "approved")) {
      stateMap.set(certState, cert);
    }
  }

  const expandedEntries: Array<{ cust: ValidCustomerRow; stateCode: string; cert: CertRow }> = [];
  for (const cust of scopedCustomers) {
    const stateMap = certsByCustomerAndState.get(cust.id);
    if (stateMap && stateMap.size > 0) {
      const matchingCertEntries = Array.from(stateMap.entries()).filter(
        ([st]) => !allowedStateSet || allowedStateSet.has(st)
      );
      if (matchingCertEntries.length > 0) {
        for (const [st, cert] of matchingCertEntries) {
          expandedEntries.push({ cust, stateCode: st, cert });
        }
      }
    }
  }

  const records = await Promise.all(
    expandedEntries.map(async ({ cust, stateCode, cert }) => {
      const fileUrl = cert?.file_path
        ? await createShortLivedSignedUrl(cfg.supabaseUrl, cfg.headers, cert.file_path)
        : null;
      return {
        id: cert?.id ? `${cust.id}_${cert.id}` : `${cust.id}_${stateCode}`,
        companyName: cust.company_name,
        stateCode,
        exemptionType: cust.exemption_type || "resale",
        formNumber: cert?.form_number || cust.expected_form || "Exemption Certificate",
        taxId: cert?.tax_id || "On File",
        signedDate: cert?.signed_date || null,
        expirationDate: cert?.expiration_date || null,
        completenessScore: typeof cert?.validation_score === "number" ? cert.validation_score : null,
        reviewStatus: cert?.review_status || null,
        hasFile: Boolean(cert?.file_path),
        fileName: cert?.file_name || `${cust.company_name.replace(/[^a-zA-Z0-9_-]/g, "_")}_${stateCode}.pdf`,
        mimeType: cert?.mime_type || "application/pdf",
        fileUrl,
      };
    })
  );

  // Update access counter & log a server audit event for EVERY view. The compliance trail
  // must show who opened the room and when; the counter bump is throttled separately so a
  // hot link does not rewrite branding on every request.
  const nowIso = new Date().toISOString();
  const lastAccessedMs = matchedLink.lastAccessedAt ? Date.parse(matchedLink.lastAccessedAt) : 0;
  const shouldBumpCounter = !lastAccessedMs || Date.now() - lastAccessedMs > 60 * 1000;

  // Bump the access counter on the latest stored list. This endpoint is reachable without a login,
  // so it must never write back the copy read earlier: that could undo a revocation made meanwhile.
  if (shouldBumpCounter) {
    await atomicPatchOrgBranding({
      supabaseUrl: cfg.supabaseUrl,
      serviceKey: cfg.serviceKey,
      orgId: matchedOrg.id,
      maxRetries: 3,
      mutate: (cur) => {
        const links = Array.isArray(cur._auditorShareLinks) ? (cur._auditorShareLinks as StoredAuditorShareLink[]) : [];
        if (!links.some((l) => l.token === token && !l.revoked)) return null;
        cur._auditorShareLinks = links.map((l) =>
          l.token === token
            ? {
                ...l,
                accessCount: (typeof l.accessCount === "number" ? l.accessCount : 0) + 1,
                lastAccessedAt: nowIso,
              }
            : l
        );
        return cur;
      },
    }).catch(() => null);
  }

  await writeAuditEvent(cfg, {
    orgId: matchedOrg.id,
    actor: `External Auditor (Share Link) · IP ${ip}`,
    action: "AUDITOR_LINK_ACCESSED",
    details: `Read-only audit room "${matchedLink.label}" accessed (${records.length} approved certificates shown).`,
  });

  await invalidateOrgContextByOrgId(matchedOrg.id).catch(() => {});
  await invalidateWorkspaceLoadCacheNow(matchedOrg.id).catch(() => {});

  return NextResponse.json(
    {
      ok: true,
      requiresPasscode: false,
      orgName,
      label: matchedLink.label,
      states: matchedLink.states,
      expiresAt: matchedLink.expiresAt,
      generatedAt: nowIso,
      records,
    },
    { headers: NO_STORE_HEADERS }
  );
}
