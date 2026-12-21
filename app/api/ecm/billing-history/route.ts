import { NextResponse } from "next/server";
import { logBillingSafe } from "@/lib/shared/safeLog";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { getOrgOwnerEmail, getSupabaseServiceConfig, resolveMemberOrgContext, ServerOrgRow } from "@/lib/ecm/ecmServerOrg";
import { extractDodoError, getDodoClient } from "@/lib/billing/dodoClient";
import { redisGetJson, scheduleRedisSetJson } from "@/lib/ecm/ecmRedisCache";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" } as const;

type BillingTxStatus =
  | "succeeded"
  | "processing"
  | "failed"
  | "refunded"
  | "partially_refunded"
  | "disputed"
  | "requires_action"
  | "cancelled";

interface LocalBillingPaymentRow {
  dodo_payment_id: string;
  dodo_subscription_id: string | null;
  status: string;
  subtotal_cents: number | null;
  tax_cents: number | null;
  total_cents: number | null;
  currency: string | null;
  period_start: string | null;
  period_end: string | null;
  hosted_invoice_url: string | null;
  invoice_pdf_url: string | null;
  dispute_status: string | null;
  refunded_cents: number | null;
  raw_event_type: string | null;
  paid_at: string | null;
  created_at: string | null;
}

function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

async function fetchOrgBillingRecord(orgId: string): Promise<{
  dodoCustomerId: string | null;
  dodoSubscriptionId: string | null;
  subscriptionStatus: string;
  planTier: string;
  billingInterval: string;
  currentPeriodEnd: string | null;
} | null> {
  const db = getSupabaseServiceConfig();
  if (!db) return null;
  const res = await fetch(
    `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(
      orgId
    )}&select=dodo_customer_id,dodo_subscription_id,subscription_status,plan_tier,billing_interval,current_period_end&limit=1`,
    { headers: db.headers, cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => [])) as Array<Record<string, unknown>>;
  const row = rows[0];
  if (!row) return null;
  return {
    dodoCustomerId: row.dodo_customer_id ? String(row.dodo_customer_id) : null,
    dodoSubscriptionId: row.dodo_subscription_id ? String(row.dodo_subscription_id) : null,
    subscriptionStatus: String(row.subscription_status || "trialing"),
    planTier: String(row.plan_tier || "starter"),
    billingInterval: String(row.billing_interval || "monthly"),
    currentPeriodEnd: row.current_period_end ? String(row.current_period_end) : null,
  };
}

async function fetchLocalBillingPayments(orgId: string): Promise<LocalBillingPaymentRow[]> {
  const db = getSupabaseServiceConfig();
  if (!db) return [];
  try {
    const res = await fetch(
      `${db.supabaseUrl}/rest/v1/ecm_billing_payments?org_id=eq.${encodeURIComponent(
        orgId
      )}&select=dodo_payment_id,dodo_subscription_id,status,subtotal_cents,tax_cents,total_cents,currency,period_start,period_end,hosted_invoice_url,invoice_pdf_url,dispute_status,refunded_cents,raw_event_type,paid_at,created_at&order=created_at.desc&limit=200`,
      { headers: db.headers, cache: "no-store" }
    );
    if (!res.ok) return [];
    const rows = (await res.json().catch(() => [])) as LocalBillingPaymentRow[];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function hasLocalBillingPayment(orgId: string, paymentId: string): Promise<boolean> {
  const db = getSupabaseServiceConfig();
  if (!db) return false;
  try {
    const res = await fetch(
      `${db.supabaseUrl}/rest/v1/ecm_billing_payments?org_id=eq.${encodeURIComponent(
        orgId
      )}&dodo_payment_id=eq.${encodeURIComponent(paymentId)}&select=dodo_payment_id&limit=1`,
      { headers: db.headers, cache: "no-store" }
    );
    if (!res.ok) return false;
    const rows = (await res.json().catch(() => [])) as Array<{ dodo_payment_id?: string }>;
    return Boolean(rows[0]?.dodo_payment_id);
  } catch {
    return false;
  }
}

function formatPlanLabel(tier: string): string {
  const t = tier.toLowerCase();
  if (t === "firm") return "CPA / Firm Plan";
  if (t === "growth") return "Growth Plan";
  return "Starter Plan";
}

function normalizeStatus(raw: unknown): BillingTxStatus {
  const s = String(raw || "").trim().toLowerCase();
  if (s === "succeeded" || s === "paid" || s === "completed") return "succeeded";
  if (s === "partially_refunded" || s === "partial_refund") return "partially_refunded";
  if (s === "disputed" || s === "chargeback" || s.startsWith("dispute")) return "disputed";
  if (s === "requires_action" || s === "requires_confirmation" || s === "action_required") {
    return "requires_action";
  }
  if (s.includes("refund")) return "refunded";
  if (s === "failed" || s === "requires_payment_method" || s === "declined" || s === "uncollectible") {
    return "failed";
  }
  if (s === "cancelled" || s === "canceled" || s === "void") return "cancelled";
  return "processing";
}

function mergeTransactionStatus(dodoStatus: BillingTxStatus, localStatus: BillingTxStatus | null): BillingTxStatus {
  if (!localStatus) return dodoStatus;
  if (localStatus === "disputed") return "disputed";
  if (localStatus === "partially_refunded" && (dodoStatus === "succeeded" || dodoStatus === "processing")) {
    return "partially_refunded";
  }
  if (localStatus === "refunded" && (dodoStatus === "succeeded" || dodoStatus === "processing")) {
    return "refunded";
  }
  if (localStatus === "requires_action" && dodoStatus === "processing") {
    return "requires_action";
  }
  return dodoStatus;
}

function formatMethodLabel(p: Record<string, unknown>): string {
  const cardNetwork = typeof p.card_network === "string" ? p.card_network.trim() : "";
  const last4 = typeof p.card_last_four === "string" ? p.card_last_four.trim() : "";
  const method = typeof p.payment_method === "string" ? p.payment_method.trim() : "";
  const prettyNet = cardNetwork
    ? cardNetwork.charAt(0).toUpperCase() + cardNetwork.slice(1).toLowerCase()
    : "";
  if (prettyNet && last4) return `${prettyNet} •••• ${last4}`;
  if (last4) return `Card •••• ${last4}`;
  if (method) {
    return method
      .replace(/_/g, " ")
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return "Card";
}

function safeNonNegativeInt(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function buildTransactionsAndSummary(
  rawItems: Array<Record<string, unknown>>,
  localRows: LocalBillingPaymentRow[],
  planName: string,
  intervalLabel: string
) {
  const localById = new Map<string, LocalBillingPaymentRow>();
  for (const row of localRows) {
    if (row.dodo_payment_id) {
      localById.set(row.dodo_payment_id, row);
    }
  }

  let totalPaidCents = 0;
  let succeededCount = 0;
  let failedCount = 0;
  let refundedCount = 0;
  let partiallyRefundedCount = 0;
  let disputedCount = 0;
  let primaryCurrency = "";

  const seenIds = new Set<string>();

  const mappedLive = rawItems.map((p) => {
    const paymentId = String(p.payment_id || p.id || "");
    if (paymentId) seenIds.add(paymentId);
    const local = paymentId ? localById.get(paymentId) : undefined;
    const invoiceId = p.invoice_id ? String(p.invoice_id) : "";
    const dodoStatus = normalizeStatus(p.status);
    const localStatus = local ? normalizeStatus(local.status) : null;
    const status = mergeTransactionStatus(dodoStatus, localStatus);

    const totalAmountCents = safeNonNegativeInt(p.total_amount ?? local?.total_cents ?? 0);
    const taxCents = safeNonNegativeInt(p.tax ?? local?.tax_cents ?? 0);
    const subtotalCents =
      typeof local?.subtotal_cents === "number" && Number.isFinite(local.subtotal_cents) && local.subtotal_cents >= 0
        ? Math.round(local.subtotal_cents)
        : Math.max(0, totalAmountCents - taxCents);
    const refundedCents = safeNonNegativeInt(local?.refunded_cents ?? 0);
    const disputeStatus = local?.dispute_status ? String(local.dispute_status) : null;
    const hostedInvoiceUrl = local?.hosted_invoice_url ? String(local.hosted_invoice_url) : null;
    const currency = String(p.currency || local?.currency || "USD").toUpperCase();
    const createdAt = String(p.created_at || local?.paid_at || local?.created_at || "");
    const subscriptionId = p.subscription_id
      ? String(p.subscription_id)
      : local?.dodo_subscription_id || null;

    const meta =
      p.metadata && typeof p.metadata === "object"
        ? (p.metadata as Record<string, unknown>)
        : null;
    const metaPlan = meta?.plan_tier ? formatPlanLabel(String(meta.plan_tier)) : planName;
    const metaInterval =
      typeof meta?.billing_interval === "string" &&
      (meta.billing_interval.toLowerCase() === "annual" || meta.billing_interval.toLowerCase() === "monthly")
        ? meta.billing_interval.toLowerCase() === "annual"
          ? "Annual"
          : "Monthly"
        : intervalLabel;
    const description = subscriptionId
      ? `${metaPlan} (${metaInterval} Subscription)`
      : `${metaPlan} Payment`;

    return {
      paymentId,
      invoiceId: invoiceId || paymentId,
      createdAt,
      subtotalCents,
      totalAmountCents,
      taxCents,
      refundedCents,
      disputeStatus,
      hostedInvoiceUrl,
      currency,
      status,
      paymentMethod: formatMethodLabel(p),
      subscriptionId,
      description,
      canDownloadInvoice:
        Boolean(paymentId) &&
        (status === "succeeded" ||
          status === "refunded" ||
          status === "partially_refunded" ||
          status === "disputed"),
    };
  });

  // Include ledger-only rows not returned by the provider list (e.g. degraded mode or historical customer ID)
  const mappedLocalOnly = localRows
    .filter((row) => row.dodo_payment_id && !seenIds.has(row.dodo_payment_id))
    .map((row) => {
      const paymentId = row.dodo_payment_id;
      const status = normalizeStatus(row.status);
      const totalAmountCents = safeNonNegativeInt(row.total_cents ?? 0);
      const taxCents = safeNonNegativeInt(row.tax_cents ?? 0);
      const subtotalCents =
        typeof row.subtotal_cents === "number" && Number.isFinite(row.subtotal_cents) && row.subtotal_cents >= 0
          ? Math.round(row.subtotal_cents)
          : Math.max(0, totalAmountCents - taxCents);
      const refundedCents = safeNonNegativeInt(row.refunded_cents ?? 0);
      const currency = String(row.currency || "USD").toUpperCase();
      const createdAt = String(row.paid_at || row.created_at || "");
      const subscriptionId = row.dodo_subscription_id || null;
      const description = subscriptionId
        ? `${planName} (${intervalLabel} Subscription)`
        : `${planName} Payment`;

      return {
        paymentId,
        invoiceId: paymentId,
        createdAt,
        subtotalCents,
        totalAmountCents,
        taxCents,
        refundedCents,
        disputeStatus: row.dispute_status || null,
        hostedInvoiceUrl: row.hosted_invoice_url || null,
        currency,
        status,
        paymentMethod: "Card",
        subscriptionId,
        description,
        canDownloadInvoice:
          Boolean(paymentId) &&
          (status === "succeeded" ||
            status === "refunded" ||
            status === "partially_refunded" ||
            status === "disputed"),
      };
    });

  const transactions = [...mappedLive, ...mappedLocalOnly].sort(
    (a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || "")
  );

  for (const tx of transactions) {
    if (!primaryCurrency && tx.currency) {
      primaryCurrency = tx.currency;
    }
    if (tx.status === "succeeded") {
      if (succeededCount === 0 && partiallyRefundedCount === 0) {
        primaryCurrency = tx.currency;
      }
      if (tx.currency === primaryCurrency) {
        totalPaidCents += tx.totalAmountCents;
      }
      succeededCount++;
    } else if (tx.status === "partially_refunded") {
      if (succeededCount === 0 && partiallyRefundedCount === 0) {
        primaryCurrency = tx.currency;
      }
      if (tx.currency === primaryCurrency) {
        totalPaidCents += Math.max(0, tx.totalAmountCents - tx.refundedCents);
      }
      partiallyRefundedCount++;
      refundedCount++;
    } else if (tx.status === "failed") {
      failedCount++;
    } else if (tx.status === "refunded") {
      refundedCount++;
    } else if (tx.status === "disputed") {
      disputedCount++;
    }
  }

  return {
    transactions,
    primaryCurrency: primaryCurrency || "USD",
    summary: {
      totalPaidCents,
      currency: primaryCurrency || "USD",
      succeededCount,
      failedCount,
      refundedCount,
      partiallyRefundedCount,
      disputedCount,
    },
  };
}

export async function GET(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimitDistributed(`billing-history:${ip}`, 40, 60_000);
    if (!rate.allowed) {
      return jsonNoStore(
        { ok: false, error: `Too many requests. Please wait ${rate.retryAfterSec}s.` },
        429
      );
    }

    const session = getSessionFromRequest(req);
    if (!session?.email) {
      return jsonNoStore(
        { ok: false, error: "Please sign in to view billing history." },
        401
      );
    }

    const url = new URL(req.url);
    const downloadInvoiceId = (url.searchParams.get("download_invoice") || "").trim();
    const requestedOrgId = (url.searchParams.get("org_id") || "").trim();
    const bypassCache =
      url.searchParams.get("refresh") === "1" || url.searchParams.get("refresh") === "true";

    const memberCtx = await resolveMemberOrgContext(session.email, { sessionIat: session.iat });
    if (!memberCtx?.org?.id) {
      return jsonNoStore(
        { ok: false, error: "Workspace account not found. Please sign in again." },
        404
      );
    }

    if (!memberCtx.isOrgOwner) {
      return jsonNoStore(
        { ok: false, error: "Only the primary workspace owner can access billing history and invoices." },
        403
      );
    }

    // Support multi-entity ?org_id= lookup strictly verified against the signed-in owner's email
    let targetOrgId = memberCtx.org.id;
    if (requestedOrgId && requestedOrgId !== memberCtx.org.id) {
      if (!/^[0-9a-f-]{36}$/i.test(requestedOrgId)) {
        return jsonNoStore({ ok: false, error: "Invalid organization ID." }, 400);
      }
      const db = getSupabaseServiceConfig();
      if (!db) {
        return jsonNoStore({ ok: false, error: "Database unavailable." }, 500);
      }
      const verifyOrgRes = await fetch(
        `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(requestedOrgId)}&select=id,reply_to_email,branding&limit=1`,
        { headers: db.headers, cache: "no-store" }
      ).catch(() => null);
      const rows = verifyOrgRes?.ok
        ? ((await verifyOrgRes.json().catch(() => [])) as Array<{
            id?: string;
            reply_to_email?: string;
            branding?: Record<string, unknown> | null;
          }>)
        : [];
      const ownerEmailLower = session.email.trim().toLowerCase();
      if (!rows[0]?.id || getOrgOwnerEmail(rows[0] as Pick<ServerOrgRow, "reply_to_email" | "branding">) !== ownerEmailLower) {
        return jsonNoStore(
          { ok: false, error: "You do not have permission to view billing history for this organization." },
          403
        );
      }
      const childBranding =
        rows[0].branding && typeof rows[0].branding === "object"
          ? (rows[0].branding as Record<string, unknown>)
          : {};
      const parentFirmId =
        childBranding._isChildEntity === true && typeof childBranding._parentOrgId === "string"
          ? childBranding._parentOrgId.trim()
          : "";
      // CPA / Firm child client workspaces inherit billing history from their parent Firm org
      targetOrgId = parentFirmId || (childBranding._isChildEntity === true ? memberCtx.org.id : rows[0].id);
    }

    let orgBilling = await fetchOrgBillingRecord(targetOrgId);
    if (orgBilling && !orgBilling.dodoCustomerId && targetOrgId !== memberCtx.org.id) {
      const rootBilling = await fetchOrgBillingRecord(memberCtx.org.id);
      if (rootBilling?.dodoCustomerId) {
        orgBilling = rootBilling;
        targetOrgId = memberCtx.org.id;
      }
    }
    if (!orgBilling) {
      return jsonNoStore(
        { ok: false, error: "Workspace billing record not found." },
        404
      );
    }

    const planName = formatPlanLabel(orgBilling.planTier);
    const intervalLabel = orgBilling.billingInterval === "annual" ? "Annual" : "Monthly";

    const dodo = getDodoClient({ unconfiguredError: "Billing provider is not configured on the server." });
    if (!dodo.ok) {
      if (!downloadInvoiceId) {
        const localRows = await fetchLocalBillingPayments(targetOrgId);
        if (localRows.length > 0) {
          const built = buildTransactionsAndSummary([], localRows, planName, intervalLabel);
          return jsonNoStore({
            ok: true,
            degraded: true,
            hasBillingProfile: Boolean(orgBilling.dodoCustomerId || orgBilling.dodoSubscriptionId || localRows.length > 0),
            transactions: built.transactions,
            summary: built.summary,
            nextBilling: null,
          });
        }
      }
      return jsonNoStore({ ok: false, error: dodo.error }, 503);
    }

    // 1. Authenticated, IDOR-protected Invoice PDF Download
    if (downloadInvoiceId) {
      if (!/^[a-zA-Z0-9_-]{6,120}$/.test(downloadInvoiceId)) {
        return jsonNoStore({ ok: false, error: "Invalid payment ID." }, 400);
      }

      const ownsInLocalLedger = await hasLocalBillingPayment(targetOrgId, downloadInvoiceId);
      if (!orgBilling.dodoCustomerId && !orgBilling.dodoSubscriptionId && !ownsInLocalLedger) {
        return jsonNoStore({ ok: false, error: "No billing account linked." }, 403);
      }

      // Verify ownership via Dodo Get Payment Detail before serving the invoice PDF
      let payObj: Record<string, unknown>;
      try {
        payObj = (await dodo.client.payments.retrieve(downloadInvoiceId)) as unknown as Record<string, unknown>;
      } catch (err) {
        const dodoErr = extractDodoError(err, "Unable to verify payment record.");
        return jsonNoStore(
          { ok: false, error: "Unable to verify payment record." },
          dodoErr.status === 404 ? 404 : 400
        );
      }

      const payCustomer =
        payObj.customer && typeof payObj.customer === "object"
          ? (payObj.customer as Record<string, unknown>)
          : null;
      const payCustomerId = payCustomer?.customer_id ? String(payCustomer.customer_id) : "";
      const paySubId = payObj.subscription_id ? String(payObj.subscription_id) : "";

      const ownsByCustomer =
        Boolean(orgBilling.dodoCustomerId) && payCustomerId === orgBilling.dodoCustomerId;
      const ownsBySub =
        Boolean(orgBilling.dodoSubscriptionId) && paySubId === orgBilling.dodoSubscriptionId;

      if (!ownsByCustomer && !ownsBySub && !ownsInLocalLedger) {
        return jsonNoStore(
          { ok: false, error: "You do not have permission to download this invoice." },
          403
        );
      }

      // Fetch official invoice PDF via Dodo SDK
      let pdfRes: Response;
      try {
        pdfRes = await dodo.client.invoices.payments.retrieve(downloadInvoiceId);
      } catch {
        return jsonNoStore(
          { ok: false, error: "Invoice PDF is not available for this transaction yet." },
          404
        );
      }

      if (!pdfRes.ok) {
        return jsonNoStore(
          { ok: false, error: "Invoice PDF is not available for this transaction yet." },
          404
        );
      }

      const pdfBytes = await pdfRes.arrayBuffer();
      const safeName = `SaaSTaxCalc-Invoice-${downloadInvoiceId.replace(/[^a-zA-Z0-9_-]/g, "")}.pdf`;
      return new NextResponse(pdfBytes, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    // 2. Live Billing & Transaction History List (short-TTL Upstash cache; invalidated on Dodo webhooks/checkout or ?refresh=1)
    const billingCacheKey = `ecm:billinghistory:v1:${targetOrgId}`;
    if (!bypassCache) {
      const cachedBilling = await redisGetJson<Record<string, unknown>>(billingCacheKey);
      if (cachedBilling && cachedBilling.ok === true) {
        return jsonNoStore(cachedBilling);
      }
    }

    const localRowsPromise = fetchLocalBillingPayments(targetOrgId);

    if (!orgBilling.dodoCustomerId && !orgBilling.dodoSubscriptionId) {
      const localRows = await localRowsPromise;
      const built = buildTransactionsAndSummary([], localRows, planName, intervalLabel);
      return jsonNoStore({
        ok: true,
        hasBillingProfile: localRows.length > 0,
        environment: dodo.environment,
        transactions: built.transactions,
        summary: built.summary,
        nextBilling: null,
      });
    }

    const listParams = orgBilling.dodoCustomerId
      ? { customer_id: orgBilling.dodoCustomerId, page_size: 100 }
      : { subscription_id: orgBilling.dodoSubscriptionId!, page_size: 100 };

    const rawItems: Array<Record<string, unknown>> = [];
    const seenPaymentIds = new Set<string>();
    const appendUnique = (items: Array<Record<string, unknown>>) => {
      for (const item of items) {
        const pid = String(item.payment_id || item.id || "");
        if (pid && seenPaymentIds.has(pid)) continue;
        if (pid) seenPaymentIds.add(pid);
        rawItems.push(item);
      }
    };

    const subPromise = orgBilling.dodoSubscriptionId
      ? dodo.client.subscriptions.retrieve(orgBilling.dodoSubscriptionId).catch(() => null)
      : Promise.resolve(null);

    try {
      const firstPage = await dodo.client.payments.list({ ...listParams, page_number: 0 });
      appendUnique((firstPage.items || []) as unknown as Array<Record<string, unknown>>);

      if ((firstPage.items || []).length >= 100) {
        let pageCount = 1;
        for await (const page of firstPage.iterPages()) {
          if (pageCount === 1) {
            pageCount++;
            continue;
          }
          appendUnique((page.items || []) as unknown as Array<Record<string, unknown>>);
          if (++pageCount > 10) break;
        }
      }
    } catch (err) {
      const dodoErr = extractDodoError(err, "Could not retrieve billing history.");
      const localRows = await localRowsPromise;
      if (dodoErr.status === 404) {
        const built = buildTransactionsAndSummary([], localRows, planName, intervalLabel);
        return jsonNoStore({
          ok: true,
          hasBillingProfile: localRows.length > 0,
          environment: dodo.environment,
          transactions: built.transactions,
          summary: built.summary,
          nextBilling: null,
        });
      }
      if (localRows.length > 0) {
        const built = buildTransactionsAndSummary([], localRows, planName, intervalLabel);
        return jsonNoStore({
          ok: true,
          degraded: true,
          hasBillingProfile: true,
          environment: dodo.environment,
          transactions: built.transactions,
          summary: built.summary,
          nextBilling: null,
        });
      }
      return jsonNoStore(
        { ok: false, error: dodoErr.message },
        502
      );
    }

    const [subObjRaw, localRows] = await Promise.all([subPromise, localRowsPromise]);
    const subObj = subObjRaw as unknown as Record<string, unknown> | null;
    const built = buildTransactionsAndSummary(rawItems, localRows, planName, intervalLabel);

    let nextBilling: {
      date: string;
      amountCents: number | null;
      currency: string;
      status: string;
    } | null = null;

    if (subObj) {
      const subStatus = String(subObj.status || orgBilling.subscriptionStatus || "").toLowerCase();
      const nextDate =
        (typeof subObj.next_billing_date === "string" && subObj.next_billing_date) ||
        orgBilling.currentPeriodEnd ||
        "";
      const recurringAmt = Number(subObj.recurring_pre_tax_amount ?? NaN);
      const subCurrency = String(subObj.currency || built.primaryCurrency || "USD").toUpperCase();
      if (nextDate && subStatus !== "cancelled" && subStatus !== "expired") {
        nextBilling = {
          date: nextDate,
          amountCents: Number.isFinite(recurringAmt) ? recurringAmt : null,
          currency: subCurrency,
          status: subStatus,
        };
      }
    }

    const responsePayload = {
      ok: true,
      hasBillingProfile: true,
      environment: dodo.environment,
      transactions: built.transactions,
      summary: built.summary,
      nextBilling,
    };
    scheduleRedisSetJson(billingCacheKey, responsePayload, 120);
    return jsonNoStore(responsePayload);
  } catch (err) {
    logBillingSafe("error", "billing-history", "Unexpected error loading billing history", { error: err });
    return jsonNoStore(
      { ok: false, error: "Unexpected error while loading billing history." },
      500
    );
  }
}
