import { NextResponse } from "next/server";
import { findErpConnectionByApiKeyHash, mapDbRowToEcmCustomer } from "@/lib/ecm/ecmErpStore";
import { hashApiKey } from "@/lib/ecm/ecmQbo";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";
import { EcmCustomer } from "@/lib/ecm/ecmTypes";
import { computeCustomerStatusForState, computeLiveCustomerStatus } from "@/lib/ecm/ecmValidator";
import {
  getStateTaxCitation,
  TAX_RULESET_EFFECTIVE_DATE,
  TAX_RULESET_VERSION,
} from "@/lib/tax/taxRuleset";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitDistributed(`v1_exemptions_check:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Rate limit exceeded." },
      { status: 429 }
    );
  }

  const rawKey =
    req.headers.get("x-api-key") ||
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();

  if (!rawKey) {
    return NextResponse.json(
      { ok: false, error: "Missing x-api-key header." },
      { status: 401 }
    );
  }

  const conn = await findErpConnectionByApiKeyHash(hashApiKey(rawKey));
  if (!conn) {
    return NextResponse.json({ ok: false, error: "Invalid API key." }, { status: 401 });
  }

  const url = new URL(req.url);
  const email = (url.searchParams.get("customer_email") || "").trim().toLowerCase();
  const company = (url.searchParams.get("company_name") || "").trim().toLowerCase();
  const state = (url.searchParams.get("state") || "CA").trim().toUpperCase().slice(0, 2);

  if (!email && !company) {
    return NextResponse.json(
      { ok: false, error: "Provide customer_email or company_name query parameter." },
      { status: 400 }
    );
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json({ ok: false, error: "Database not configured." }, { status: 500 });
  }

  const escapeIlike = (val: string) => val.replace(/[\\%_*]/g, "\\$&");
  const filter = email
    ? `contact_email=ilike.${encodeURIComponent(escapeIlike(email))}`
    : `company_name=ilike.${encodeURIComponent(escapeIlike(company))}`;

  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_customers?org_id=eq.${encodeURIComponent(conn.org_id)}&${filter}&select=*,ecm_certificates(*)&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  );
  const rows = res.ok ? ((await res.json().catch(() => [])) as Array<Record<string, unknown>>) : [];
  const row = rows[0];
  const citation = getStateTaxCitation(state);

  if (!row) {
    return NextResponse.json({
      ok: true,
      found: false,
      exempt: false,
      status: "missing",
      state,
      ruleset: {
        version: TAX_RULESET_VERSION,
        effectiveDate: TAX_RULESET_EFFECTIVE_DATE,
        statute: citation.statute,
        agency: citation.agency,
      },
    });
  }

  const customer = mapDbRowToEcmCustomer(row);

  const liveStatus = state
    ? computeCustomerStatusForState(customer, state)
    : computeLiveCustomerStatus(customer);
  const cert =
    customer.certificates?.find((c) => c.reviewStatus === "approved") ||
    customer.certificates?.[0] ||
    null;

  return NextResponse.json({
    ok: true,
    found: true,
    exempt: liveStatus === "valid",
    status: liveStatus,
    state,
    customer: {
      id: customer.id,
      companyName: customer.companyName,
      email: customer.contactEmail,
      exemptionType: customer.exemptionType,
    },
    certificate: cert
      ? {
          id: cert.id,
          formNumber: cert.formNumber,
          taxId: cert.taxId,
          stateCode: cert.stateCode,
          expirationDate: cert.expirationDate || null,
          validationScore: cert.validationScore,
          reviewStatus: cert.reviewStatus,
        }
      : null,
    ruleset: {
      version: TAX_RULESET_VERSION,
      effectiveDate: TAX_RULESET_EFFECTIVE_DATE,
      statute: getStateTaxCitation(state, customer.exemptionType).statute,
      agency: citation.agency,
    },
  });
}
