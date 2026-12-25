import { NextResponse } from "next/server";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { getErpConnection, insertErpSyncLog, mapDbRowToEcmCustomer, upsertErpConnection } from "@/lib/ecm/ecmErpStore";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import {
  getIntuitConfig,
  pushQboCustomerExemption,
  queryQboCustomers,
  refreshQboAccessToken,
} from "@/lib/ecm/ecmQbo";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { getSupabaseServiceConfig, resolveRequestedOrgContext } from "@/lib/ecm/ecmServerOrg";
import { computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";
import { EcmCustomer } from "@/lib/ecm/ecmTypes";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as { orgId?: string; mode?: "live" | "preview" };
  const memberCtx = await resolveRequestedOrgContext(session.email, body.orgId, {
    sessionIat: session.iat,
  });
  if (!memberCtx) {
    return NextResponse.json({ ok: false, error: "Workspace session not found." }, { status: 401 });
  }
  if (!memberCtx.perms.canManageCustomers) {
    return NextResponse.json(
      { ok: false, error: "Your role does not have permission to run ERP sync." },
      { status: 403 }
    );
  }

  const rl = await checkRateLimitDistributed(`qbo_sync:${getClientIp(req)}:${memberCtx.org.id}`, 10, 5 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many sync requests. Please wait a few minutes and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json({ ok: false, error: "Database configuration missing." }, { status: 500 });
  }

  // Load workspace customers with certificates for matching & status evaluation
  const custRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(memberCtx.org.id)}&select=*,ecm_certificates(*)&limit=2000`,
    { headers: cfg.headers, cache: "no-store" }
  );
  const dbRows = custRes.ok ? ((await custRes.json().catch(() => [])) as Array<Record<string, unknown>>) : [];
  const vaultCustomers: EcmCustomer[] = dbRows.map(mapDbRowToEcmCustomer);

  const qboConn = await getErpConnection(memberCtx.org.id, "quickbooks");
  const reqUrl = new URL(req.url);
  const intuit = getIntuitConfig(reqUrl.origin);

  // If not connected or preview requested, run a transparent dry-run preview against vault customers
  if (!qboConn || qboConn.status !== "connected" || !qboConn.realm_id || !qboConn.access_token || !intuit.configured || body.mode === "preview") {
    let validCount = 0;
    let flaggedCount = 0;
    const flaggedNames: string[] = [];
    for (const c of vaultCustomers) {
      const live = computeLiveCustomerStatus(c);
      if (live === "valid") {
        validCount++;
      } else {
        flaggedCount++;
        if (flaggedNames.length < 5 && c.companyName) flaggedNames.push(c.companyName);
      }
    }
    const summary = `Dry-run preview: ${validCount} verified exempt customers ready to push to QuickBooks; ${flaggedCount} customers flagged for missing/expired certificates.`;
    await insertErpSyncLog({
      orgId: memberCtx.org.id,
      provider: "quickbooks",
      direction: "preview",
      status: "success",
      customersPulled: 0,
      customersPushed: validCount,
      flaggedCount,
      summary,
      details: { flaggedSample: flaggedNames },
    });
    return NextResponse.json({
      ok: true,
      mode: "preview",
      customersPulled: 0,
      customersPushed: validCount,
      flaggedCount,
      summary,
      flaggedSample: flaggedNames,
    });
  }

  // Live QuickBooks Online two-way sync
  try {
    let accessToken = qboConn.access_token;
    const expiresMs = qboConn.token_expires_at ? Date.parse(qboConn.token_expires_at) : 0;
    if (qboConn.refresh_token && (!expiresMs || expiresMs - Date.now() < 120_000)) {
      const refreshed = await refreshQboAccessToken({
        refreshToken: qboConn.refresh_token,
        clientId: intuit.clientId,
        clientSecret: intuit.clientSecret,
      });
      accessToken = refreshed.access_token;
      await upsertErpConnection(memberCtx.org.id, "quickbooks", {
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token || qboConn.refresh_token,
        token_expires_at: new Date(Date.now() + Math.max(60, refreshed.expires_in) * 1000).toISOString(),
      });
    }

    const qboCustomers = await queryQboCustomers({
      apiBase: intuit.apiBase,
      realmId: qboConn.realm_id,
      accessToken,
      maxResults: 200,
    });

    const vaultByEmail = new Map<string, EcmCustomer>();
    const vaultByName = new Map<string, EcmCustomer>();
    for (const vc of vaultCustomers) {
      if (vc.contactEmail) vaultByEmail.set(vc.contactEmail.trim().toLowerCase(), vc);
      if (vc.companyName) vaultByName.set(vc.companyName.trim().toLowerCase(), vc);
    }

    let customersPulled = 0;
    let customersPushed = 0;
    let flaggedCount = 0;
    const flaggedSample: string[] = [];

    for (const qc of qboCustomers) {
      const email = (qc.PrimaryEmailAddr?.Address || "").trim().toLowerCase();
      const name = (qc.CompanyName || qc.DisplayName || "").trim();
      if (!name && !email) continue;

      const matched =
        (email && vaultByEmail.get(email)) ||
        (name && vaultByName.get(name.toLowerCase())) ||
        null;

      if (!matched) {
        // Import missing QBO customer into ECM vault so controller can request a cert
        const stateCode = (qc.BillAddr?.CountrySubDivisionCode || "CA").trim().toUpperCase().slice(0, 2);
        const uploadToken = `pt_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
        const createRes = await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_customers`, {
          method: "POST",
          headers: cfg.headers,
          body: JSON.stringify({
            org_id: memberCtx.org.id,
            customer_code: `QBO-${qc.Id}`,
            company_name: name || email,
            contact_name: qc.DisplayName || name || "",
            contact_email: email,
            state_code: stateCode || "CA",
            exemption_type: "resale",
            expected_form: "State Exemption Certificate",
            status: "missing",
            upload_token: uploadToken,
          }),
        });
        if (createRes.ok) {
          customersPulled++;
          flaggedCount++;
          if (flaggedSample.length < 5) flaggedSample.push(name || email);
        }
        continue;
      }

      const live = computeLiveCustomerStatus(matched);
      if (live === "valid") {
        const primaryCert = matched.certificates?.find((c) => c.reviewStatus === "approved") || matched.certificates?.[0];
        const resaleNum = primaryCert?.taxId || primaryCert?.formNumber || "EXEMPT";
        const ok = await pushQboCustomerExemption({
          apiBase: intuit.apiBase,
          realmId: qboConn.realm_id,
          accessToken,
          customer: qc,
          resaleNum,
          taxable: false,
        });
        if (ok) customersPushed++;
      } else {
        flaggedCount++;
        if (flaggedSample.length < 5) flaggedSample.push(matched.companyName || name);
      }
    }

    const summary = `QuickBooks sync complete: pulled ${customersPulled} new customers, pushed ${customersPushed} verified exemptions, flagged ${flaggedCount} needing valid certificates.`;
    const nowIso = new Date().toISOString();

    await Promise.all([
      upsertErpConnection(memberCtx.org.id, "quickbooks", {
        last_synced_at: nowIso,
        last_sync_summary: { customersPulled, customersPushed, flaggedCount, summary },
      }),
      insertErpSyncLog({
        orgId: memberCtx.org.id,
        provider: "quickbooks",
        direction: "two_way",
        status: "success",
        customersPulled,
        customersPushed,
        flaggedCount,
        summary,
        details: { flaggedSample },
      }),
      writeAuditEvent(cfg, {
        orgId: memberCtx.org.id,
        actor: session.email,
        action: "qbo_sync_completed",
        details: summary,
        outcome: "success",
      }),
    ]);

    return NextResponse.json({
      ok: true,
      mode: "live",
      customersPulled,
      customersPushed,
      flaggedCount,
      summary,
      flaggedSample,
    });
  } catch (err) {
    console.error("[qbo/sync] failed:", err);
    await insertErpSyncLog({
      orgId: memberCtx.org.id,
      provider: "quickbooks",
      direction: "two_way",
      status: "failed",
      customersPulled: 0,
      customersPushed: 0,
      flaggedCount: 0,
      summary: "QuickBooks sync failed. Check server logs for details.",
    });
    return NextResponse.json(
      { ok: false, error: "QuickBooks sync failed. Please try again shortly." },
      { status: 500 }
    );
  }
}
