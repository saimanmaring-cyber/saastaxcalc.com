import crypto from "crypto";
import DodoPayments from "dodopayments";
import { resolveFrom } from "@/lib/shared/resendFrom";
import { NextResponse } from "next/server";
import { logBillingSafe } from "@/lib/shared/safeLog";
import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import {
  getManagedServiceMeta,
  resolveManagedServiceFromDodoProductId,
  resolvePlanFromDodoProductId,
  type ManagedServiceKey,
} from "@/lib/ecm/ecmDodoPlans";
import { getDodoWebhookKey } from "@/lib/billing/dodoClient";
import { readOrgBillingState, stripTypedBillingColumns } from "@/lib/ecm/ecmBillingState";
import {
  findSupportThreadByTicketId,
  PUBLIC_CONTACT_ORG_ID,
  upsertSupportThreadToTable,
} from "@/lib/ecm/ecmSupportStore";
import {
  notifyManagedPaymentFounderEmail,
  sendManagedPaymentConfirmedCustomerEmail,
} from "@/lib/ecm/ecmSupportEmail";

export const runtime = "nodejs";

const MAX_WEBHOOK_BODY_BYTES = 1_048_576; // 1 MiB
const PROCESSING_LOCK_STALE_MS = 120_000; // 2 minutes

type DbConfig = NonNullable<ReturnType<typeof getSupabaseServiceConfig>>;

type ClaimResult =
  | { outcome: "claimed"; mode: "extended" | "legacy" }
  | { outcome: "duplicate" }
  | { outcome: "in_flight" }
  | { outcome: "error" };

function parseEventTimestampIso(
  unwrapped: Record<string, unknown>,
  data: Record<string, unknown>,
  headerTimestamp: string
): string {
  const candidates = [
    unwrapped.timestamp,
    data.updated_at,
    data.created_at,
    data.paid_at,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) {
      const ms = Date.parse(c.trim());
      if (Number.isFinite(ms)) return new Date(ms).toISOString();
    }
  }
  const sec = Number(headerTimestamp);
  if (Number.isFinite(sec) && sec > 0) {
    return new Date(sec * 1000).toISOString();
  }
  return new Date().toISOString();
}

function extractPaymentMethodSummary(
  data: Record<string, unknown>
): Record<string, unknown> | null {
  const brand =
    typeof data.card_network === "string" && data.card_network.trim()
      ? data.card_network.trim()
      : undefined;
  const last4 =
    typeof data.card_last_four === "string" && data.card_last_four.trim()
      ? data.card_last_four.trim()
      : undefined;
  const type =
    typeof data.payment_method === "string" && data.payment_method.trim()
      ? data.payment_method.trim()
      : undefined;
  if (!brand && !last4 && !type) return null;
  return {
    ...(brand ? { brand } : {}),
    ...(last4 ? { last4 } : {}),
    ...(type ? { type } : {}),
  };
}

async function claimWebhookEvent(
  db: DbConfig,
  webhookId: string,
  eventType: string,
  eventCreatedAtIso: string
): Promise<ClaimResult> {
  const nowIso = new Date().toISOString();
  const insertRes = await fetch(`${db.supabaseUrl}/rest/v1/ecm_webhook_events`, {
    method: "POST",
    headers: {
      ...db.headers,
      Prefer: "return=minimal",
    },
    body: JSON.stringify({
      webhook_id: webhookId,
      event_type: eventType,
      status: "processing",
      event_created_at: eventCreatedAtIso,
      processed_at: nowIso,
    }),
  });

  if (insertRes.ok) {
    return { outcome: "claimed", mode: "extended" };
  }

  if (insertRes.status === 409) {
    const existingRes = await fetch(
      `${db.supabaseUrl}/rest/v1/ecm_webhook_events?webhook_id=eq.${encodeURIComponent(webhookId)}&select=webhook_id,status,processed_at&limit=1`,
      { headers: db.headers, cache: "no-store" }
    );
    if (!existingRes.ok) return { outcome: "error" };
    const rows = (await existingRes.json().catch(() => [])) as Array<{
      webhook_id?: string;
      status?: string | null;
      processed_at?: string | null;
    }>;
    const row = rows[0];
    if (!row) return { outcome: "in_flight" };
    const status = typeof row.status === "string" ? row.status.toLowerCase() : "processed";
    if (status === "processed") {
      return { outcome: "duplicate" };
    }
    if (status === "processing") {
      const lockedMs = row.processed_at ? Date.parse(row.processed_at) : NaN;
      if (Number.isFinite(lockedMs) && Date.now() - lockedMs < PROCESSING_LOCK_STALE_MS) {
        return { outcome: "in_flight" };
      }
    }
    // Reclaim failed or stale-processing row atomically
    const reclaimRes = await fetch(
      `${db.supabaseUrl}/rest/v1/ecm_webhook_events?webhook_id=eq.${encodeURIComponent(webhookId)}&status=in.(failed,processing)`,
      {
        method: "PATCH",
        headers: {
          ...db.headers,
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          status: "processing",
          processed_at: nowIso,
          error_message: null,
        }),
      }
    );
    if (!reclaimRes.ok) return { outcome: "error" };
    const reclaimed = (await reclaimRes.json().catch(() => [])) as Array<unknown>;
    return Array.isArray(reclaimed) && reclaimed.length > 0
      ? { outcome: "claimed", mode: "extended" }
      : { outcome: "in_flight" };
  }

  // Graceful fallback if Task 2 migration columns (status, event_created_at) are not yet applied
  if (insertRes.status === 400) {
    const existingEvRes = await fetch(
      `${db.supabaseUrl}/rest/v1/ecm_webhook_events?webhook_id=eq.${encodeURIComponent(webhookId)}&select=webhook_id&limit=1`,
      { headers: db.headers, cache: "no-store" }
    );
    if (!existingEvRes.ok) return { outcome: "error" };
    const existingEvRows = (await existingEvRes.json().catch(() => [])) as Array<{ webhook_id?: string }>;
    if (Array.isArray(existingEvRows) && existingEvRows.length > 0) {
      return { outcome: "duplicate" };
    }
    return { outcome: "claimed", mode: "legacy" };
  }

  console.error("Failed to claim webhook idempotency key:", insertRes.status);
  return { outcome: "error" };
}

async function finalizeWebhookEvent(
  db: DbConfig,
  mode: "extended" | "legacy",
  params: {
    webhookId: string;
    eventType: string;
    status: "processed" | "failed";
    orgId?: string | null;
    errorMessage?: string | null;
  }
): Promise<void> {
  if (mode === "legacy") {
    if (params.status !== "processed") return;
    const res = await fetch(`${db.supabaseUrl}/rest/v1/ecm_webhook_events`, {
      method: "POST",
      headers: {
        ...db.headers,
        Prefer: "return=minimal,resolution=ignore-duplicates",
      },
      body: JSON.stringify({
        webhook_id: params.webhookId,
        event_type: params.eventType,
      }),
    }).catch((err) => {
      logBillingSafe("error", "dodo-webhook", "Failed to record webhook idempotency key", { webhookId: params.webhookId, error: err });
      return null;
    });
    if (res && !res.ok && res.status !== 409) {
      console.error("Failed to persist webhook idempotency key:", params.webhookId, res.status);
    }
    return;
  }

  const patchRes = await fetch(
    `${db.supabaseUrl}/rest/v1/ecm_webhook_events?webhook_id=eq.${encodeURIComponent(params.webhookId)}`,
    {
      method: "PATCH",
      headers: {
        ...db.headers,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        status: params.status,
        org_id: params.orgId || null,
        error_message: params.errorMessage ? params.errorMessage.slice(0, 500) : null,
        processed_at: new Date().toISOString(),
      }),
    }
  ).catch((err) => {
    logBillingSafe("error", "dodo-webhook", "Failed to finalize webhook event row", { webhookId: params.webhookId, error: err });
    return null;
  });
  if (patchRes && !patchRes.ok) {
    console.error("Failed to update webhook event status:", params.webhookId, patchRes.status);
  }
}

async function patchOrgWithTypedBillingFallback(params: {
  db: DbConfig;
  orgId: string;
  mutate: (cur: Record<string, unknown>) => Record<string, unknown>;
  extraColumns: Record<string, unknown>;
}) {
  let res = await atomicPatchOrgBranding({
    supabaseUrl: params.db.supabaseUrl,
    serviceKey: params.db.serviceKey,
    orgId: params.orgId,
    mutate: params.mutate,
    extraColumns: params.extraColumns,
  });
  if (!res.ok && res.status === 400) {
    res = await atomicPatchOrgBranding({
      supabaseUrl: params.db.supabaseUrl,
      serviceKey: params.db.serviceKey,
      orgId: params.orgId,
      mutate: params.mutate,
      extraColumns: stripTypedBillingColumns(params.extraColumns),
    });
  }
  return res;
}

async function upsertBillingPaymentLedger(
  db: DbConfig,
  orgId: string,
  eventType: string,
  data: Record<string, unknown>
): Promise<void> {
  const paymentId =
    (typeof data.payment_id === "string" && data.payment_id.trim()) ||
    (typeof data.id === "string" && eventType.startsWith("payment.") ? data.id.trim() : "");
  if (!paymentId) return;

  let ledgerStatus: string | null = null;
  let disputeStatus: string | null = null;
  if (eventType === "payment.succeeded") ledgerStatus = "succeeded";
  else if (eventType === "payment.failed") ledgerStatus = "failed";
  else if (eventType === "payment.processing") ledgerStatus = "processing";
  else if (eventType === "payment.cancelled" || eventType === "payment.canceled") ledgerStatus = "cancelled";
  else if (eventType === "refund.succeeded") ledgerStatus = "refunded";
  else if (eventType.startsWith("dispute.")) {
    ledgerStatus = "disputed";
    disputeStatus = eventType.replace(/^dispute\./, "");
  }
  if (!ledgerStatus) return;

  const totalRaw = Number(data.total_amount ?? data.amount ?? 0);
  const taxRaw = Number(data.tax ?? NaN);
  const refundedRaw = eventType === "refund.succeeded" ? Number(data.amount ?? data.total_amount ?? 0) : 0;
  const totalCents = Number.isFinite(totalRaw) ? Math.round(totalRaw) : 0;
  const taxCents = Number.isFinite(taxRaw) ? Math.round(taxRaw) : null;
  const subtotalCents = taxCents !== null ? Math.max(0, totalCents - taxCents) : null;
  const currency =
    typeof data.currency === "string" && data.currency.trim()
      ? data.currency.trim().toUpperCase()
      : "USD";
  const subscriptionId =
    typeof data.subscription_id === "string" && data.subscription_id.trim()
      ? data.subscription_id.trim()
      : null;

  const row: Record<string, unknown> = {
    org_id: orgId,
    dodo_payment_id: paymentId,
    dodo_subscription_id: subscriptionId,
    status: ledgerStatus,
    total_cents: totalCents,
    currency,
    raw_event_type: eventType,
    updated_at: new Date().toISOString(),
  };
  if (subtotalCents !== null) row.subtotal_cents = subtotalCents;
  if (taxCents !== null) row.tax_cents = taxCents;
  if (disputeStatus) row.dispute_status = disputeStatus;
  if (eventType === "refund.succeeded" && Number.isFinite(refundedRaw) && refundedRaw > 0) {
    row.refunded_cents = Math.round(refundedRaw);
  }
  if (eventType === "payment.succeeded") {
    row.paid_at =
      typeof data.created_at === "string" && Number.isFinite(Date.parse(data.created_at))
        ? data.created_at
        : new Date().toISOString();
  }
  if (typeof data.payment_link === "string" && data.payment_link.trim()) {
    row.hosted_invoice_url = data.payment_link.trim();
  }

  // Best-effort ledger write: ignore 404/400 if ecm_billing_payments table has not been migrated yet
  await fetch(`${db.supabaseUrl}/rest/v1/ecm_billing_payments?on_conflict=dodo_payment_id`, {
    method: "POST",
    headers: {
      ...db.headers,
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(row),
  }).catch(() => {});
}

export async function POST(req: Request) {
  const db = getSupabaseServiceConfig();
  if (!db) {
    return NextResponse.json({ error: "Database configuration missing." }, { status: 500 });
  }

  const webhookSecret = getDodoWebhookKey();

  // Fail-closed: never accept unverified webhooks in live production
  if (!webhookSecret) {
    console.error("Dodo webhook rejected: DODO_PAYMENTS_WEBHOOK_KEY is not configured.");
    return NextResponse.json(
      { error: "Webhook signing secret is not configured." },
      { status: 500 }
    );
  }

  let claimedMode: "extended" | "legacy" | null = null;
  let claimedWebhookId = "";
  let claimedEventType = "";
  let claimedOrgId: string | null = null;

  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BODY_BYTES) {
      return NextResponse.json({ error: "Webhook payload too large." }, { status: 413 });
    }

    const webhookId = (req.headers.get("webhook-id") || "").trim();
    const webhookSignature = (req.headers.get("webhook-signature") || "").trim();
    const webhookTimestamp = (req.headers.get("webhook-timestamp") || "").trim();

    if (!webhookId || !webhookSignature || !webhookTimestamp) {
      return NextResponse.json(
        { error: "Missing required Standard Webhooks headers." },
        { status: 401 }
      );
    }

    if (!/^\d{9,13}$/.test(webhookTimestamp)) {
      return NextResponse.json({ error: "Invalid webhook timestamp." }, { status: 401 });
    }

    const dodoClient = new DodoPayments({
      bearerToken: (process.env.DODO_PAYMENTS_API_KEY || process.env.DODO_API_KEY || "webhook_verifier").trim(),
      webhookKey: webhookSecret,
    });

    let unwrapped: ReturnType<DodoPayments["webhooks"]["unwrap"]>;
    try {
      unwrapped = dodoClient.webhooks.unwrap(rawBody, {
        headers: {
          "webhook-id": webhookId,
          "webhook-signature": webhookSignature,
          "webhook-timestamp": webhookTimestamp,
        },
        key: webhookSecret,
      });
    } catch {
      return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
    }

    const payload = unwrapped as unknown as Record<string, unknown>;
    const rawEventType = String(unwrapped.type || payload.event_type || "").trim();
    const eventType = rawEventType.toLowerCase();
    const data =
      unwrapped.data && typeof unwrapped.data === "object"
        ? (unwrapped.data as unknown as Record<string, unknown>)
        : {};

    if (!eventType) {
      return NextResponse.json({ error: "Missing event type." }, { status: 400 });
    }

    const eventCreatedAtIso = parseEventTimestampIso(payload, data, webhookTimestamp);
    const eventCreatedAtMs = Date.parse(eventCreatedAtIso);

    // 1. Atomic Idempotency Claim (eliminates concurrent duplicate-delivery races while allowing failed deliveries to retry)
    const claim = await claimWebhookEvent(db, webhookId, eventType, eventCreatedAtIso);
    if (claim.outcome === "duplicate") {
      return NextResponse.json({ received: true, deduplicated: true });
    }
    if (claim.outcome === "in_flight") {
      return NextResponse.json(
        { error: "Webhook event is currently being processed; retry shortly." },
        { status: 503 }
      );
    }
    if (claim.outcome === "error") {
      return NextResponse.json({ error: "Temporary storage error." }, { status: 500 });
    }
    claimedMode = claim.mode;
    claimedWebhookId = webhookId;
    claimedEventType = eventType;

    // 2. Multi-level Organization Lookup (metadata.org_id -> subscription_id -> customer_id -> email)
    const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const metadata =
      data.metadata && typeof data.metadata === "object"
        ? (data.metadata as Record<string, unknown>)
        : {};
    const customerObj =
      data.customer && typeof data.customer === "object"
        ? (data.customer as Record<string, unknown>)
        : {};

    const rawOrgId = typeof metadata.org_id === "string" ? metadata.org_id.trim() : "";
    const subscriptionId =
      typeof data.subscription_id === "string" ? data.subscription_id.trim() : "";
    const customerId =
      (typeof customerObj.customer_id === "string" && customerObj.customer_id.trim()) ||
      (typeof data.customer_id === "string" && data.customer_id.trim()) ||
      "";
    const customerEmail =
      typeof customerObj.email === "string" ? customerObj.email.trim().toLowerCase() : "";
    const customerName =
      (typeof customerObj.name === "string" && customerObj.name.trim()) ||
      (typeof metadata.customer_name === "string" && metadata.customer_name.trim()) ||
      "Client";

    // 2a. Managed Services (Done-for-You) Branch — never fails with "Organization not found"
    const cartFirstProductId =
      Array.isArray(data.product_cart) &&
      data.product_cart[0] &&
      typeof data.product_cart[0] === "object"
        ? (data.product_cart[0] as Record<string, unknown>).product_id
        : undefined;
    const rawManagedKey =
      typeof metadata.managed_service === "string"
        ? metadata.managed_service.trim().toLowerCase()
        : "";
    const managedFromProduct =
      resolveManagedServiceFromDodoProductId(data.product_id) ||
      resolveManagedServiceFromDodoProductId(cartFirstProductId);
    const managedFromMeta =
      rawManagedKey === "scan" || rawManagedKey === "managed"
        ? getManagedServiceMeta(rawManagedKey as ManagedServiceKey)
        : null;
    const saasPlanFromProduct =
      resolvePlanFromDodoProductId(data.product_id) ||
      resolvePlanFromDodoProductId(cartFirstProductId);
    const hasProductId =
      (typeof data.product_id === "string" && data.product_id.trim().length > 0) ||
      (typeof cartFirstProductId === "string" && cartFirstProductId.trim().length > 0);
    if (managedFromProduct && managedFromMeta && managedFromProduct.key !== managedFromMeta.key) {
      logBillingSafe("warn", "dodo-webhook", "Managed service metadata disagreed with billed product ID", {
        eventType,
        webhookId,
      });
    }
    // Match billed product ID first; only use metadata when no product ID is present and it is not a SaaS plan.
    const managedMeta = managedFromProduct
      ? managedFromProduct
      : !hasProductId && !saasPlanFromProduct
        ? managedFromMeta
        : null;

    if (managedMeta) {
      const paymentId =
        (typeof data.payment_id === "string" && data.payment_id.trim()) ||
        (typeof data.id === "string" && eventType.startsWith("payment.") ? data.id.trim() : "");
      const rawAmt = Number(data.total_amount ?? data.amount ?? managedMeta.amountCents);
      const amountLabel =
        Number.isFinite(rawAmt) && rawAmt > 0
          ? `$${(rawAmt / 100).toFixed(rawAmt % 100 === 0 ? 0 : 2)}`
          : `${managedMeta.priceDisplay} ${managedMeta.cadence}`;
      const metaTicketId =
        typeof metadata.ticket_id === "string" ? metadata.ticket_id.trim().toUpperCase() : "";
      const metaCompany =
        typeof metadata.company_name === "string" ? metadata.company_name.trim() : "";

      const isPaidEvent =
        eventType === "payment.succeeded" ||
        eventType === "subscription.active" ||
        eventType === "subscription.renewed";
      const isFailureOrDispute =
        eventType === "payment.failed" ||
        eventType === "subscription.on_hold" ||
        eventType === "subscription.past_due" ||
        eventType === "subscription.cancelled" ||
        eventType === "subscription.canceled" ||
        eventType === "refund.succeeded" ||
        eventType.startsWith("dispute.");

      const existingLookup = metaTicketId
        ? await findSupportThreadByTicketId(metaTicketId).catch(() => ({ ok: false as const }))
        : { ok: false as const };
      const candidateThread =
        existingLookup.ok && "thread" in existingLookup ? existingLookup.thread : undefined;
      const verifiedExistingThread =
        candidateThread &&
        customerEmail &&
        candidateThread.userEmail &&
        candidateThread.userEmail.trim().toLowerCase() === customerEmail
          ? candidateThread
          : undefined;
      if (candidateThread && !verifiedExistingThread) {
        logBillingSafe("warn", "dodo-webhook", "Ignoring mismatched ticket_id on managed service webhook", {
          eventType,
          webhookId,
        });
      }
      const resolvedTicketId =
        verifiedExistingThread?.ticketId ||
        `MGD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
      const resolvedCompany = verifiedExistingThread?.companyName || metaCompany || "Managed Client";
      const resolvedName = verifiedExistingThread?.userName || customerName;
      const resolvedEmail = verifiedExistingThread?.userEmail || customerEmail;

      // Deduplicate per unique webhook/payment ID; only collapse subscription.active with payment.succeeded
      // for the same managed service + subscription so upgrades ($299 -> $399/mo) and renewals still alert.
      const alreadyMarkedPaid = Boolean(
        verifiedExistingThread?.messages.some((m) => {
          if (m.sender !== "system" || !m.text.includes("Payment confirmed")) return false;
          if (m.text.includes(`Webhook ID: ${webhookId}.`)) return true;
          if (paymentId && m.text.includes(`Payment ID: ${paymentId}.`)) return true;
          if (
            eventType === "subscription.active" &&
            subscriptionId &&
            m.text.includes(managedMeta.name) &&
            m.text.includes(`Subscription ID: ${subscriptionId}.`)
          ) {
            return true;
          }
          return false;
        })
      );

      const summaryLine = isPaidEvent
        ? `Payment confirmed (${amountLabel}) for ${managedMeta.name} (${eventType}).${paymentId ? ` Payment ID: ${paymentId}.` : ""}${subscriptionId ? ` Subscription ID: ${subscriptionId}.` : ""} Webhook ID: ${webhookId}.`
        : `Managed service billing update (${eventType}) for ${managedMeta.name} (${amountLabel}).${paymentId ? ` Payment ID: ${paymentId}.` : ""}${subscriptionId ? ` Subscription ID: ${subscriptionId}.` : ""} Webhook ID: ${webhookId}.`;

      const nowIso = new Date().toISOString();
      const logMsg = {
        id: `msg_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        sender: "system" as const,
        senderName: "Billing System",
        text: summaryLine,
        createdAt: nowIso,
      };

      const baseSubject = verifiedExistingThread?.subject || `Managed Service: ${managedMeta.name}`;
      const nextSubject =
        isPaidEvent && !baseSubject.startsWith("[PAID]")
          ? `[PAID] ${baseSubject}`
          : baseSubject;

      let threadSaveResult: { ok: boolean; tableMissing?: boolean; threadUuid?: string } = { ok: false };
      try {
        threadSaveResult = await upsertSupportThreadToTable({
          thread: verifiedExistingThread
            ? {
                ...verifiedExistingThread,
                subject: nextSubject,
                priority: "high",
                unreadByAdmin: (verifiedExistingThread.unreadByAdmin || 0) + 1,
                updatedAt: nowIso,
                messages: [...verifiedExistingThread.messages, logMsg],
              }
            : {
                ticketId: resolvedTicketId,
                kind: "ticket",
                topic: `Managed Service: ${managedMeta.name}`,
                subject: nextSubject,
                priority: "high",
                orgId: PUBLIC_CONTACT_ORG_ID,
                companyName: resolvedCompany,
                userEmail: resolvedEmail,
                userName: resolvedName,
                mode: "built_in",
                status: "open",
                supportAgentName: "SaaSTaxCalc Support",
                unreadByUser: 0,
                unreadByAdmin: 1,
                createdAt: nowIso,
                updatedAt: nowIso,
                messages: [logMsg],
              },
          source: "public_contact",
          newMessages: [logMsg],
        });
      } catch (err) {
        logBillingSafe("error", "dodo-webhook", "Failed logging managed payment to support table", {
          ticketId: resolvedTicketId,
          error: err,
        });
      }

      if (!threadSaveResult.ok) {
        const errMsg = threadSaveResult.tableMissing
          ? "Support threads table is missing; managed payment not persisted."
          : "Failed persisting managed payment to support thread.";
        logBillingSafe("error", "dodo-webhook", errMsg, {
          ticketId: resolvedTicketId,
          eventType,
          webhookId,
        });
        await finalizeWebhookEvent(db, claimedMode, {
          webhookId,
          eventType,
          status: "failed",
          orgId: null,
          errorMessage: errMsg,
        });
        return NextResponse.json(
          { error: "Temporary storage error recording managed service payment." },
          { status: 500 }
        );
      }

      if (isPaidEvent && !alreadyMarkedPaid) {
        await Promise.all([
          notifyManagedPaymentFounderEmail({
            ticketId: resolvedTicketId,
            companyName: resolvedCompany,
            userName: resolvedName,
            userEmail: resolvedEmail,
            serviceName: managedMeta.name,
            amountLabel,
            eventType,
            paymentId: paymentId || undefined,
            subscriptionId: subscriptionId || undefined,
            summary: summaryLine,
          }),
          resolvedEmail
            ? sendManagedPaymentConfirmedCustomerEmail({
                ticketId: resolvedTicketId,
                toEmail: resolvedEmail,
                toName: resolvedName,
                companyName: resolvedCompany,
                serviceName: managedMeta.name,
                amountLabel,
                isRecurring: managedMeta.isRecurring,
              })
            : Promise.resolve(false),
        ]);
      } else if (isFailureOrDispute) {
        await notifyManagedPaymentFounderEmail({
          ticketId: resolvedTicketId,
          companyName: resolvedCompany,
          userName: resolvedName,
          userEmail: resolvedEmail,
          serviceName: managedMeta.name,
          amountLabel,
          eventType,
          paymentId: paymentId || undefined,
          subscriptionId: subscriptionId || undefined,
          summary: summaryLine,
        });
      }

      await finalizeWebhookEvent(db, claimedMode, {
        webhookId,
        eventType,
        status: "processed",
        orgId: null,
        errorMessage: null,
      });

      return NextResponse.json({
        received: true,
        event: eventType,
        managed_service: managedMeta.key,
        ticket_id: resolvedTicketId,
      });
    }

    let targetOrgId = uuidRe.test(rawOrgId) ? rawOrgId : "";

    const lookupOrgBy = async (filterQuery: string): Promise<string> => {
      const res = await fetch(
        `${db.supabaseUrl}/rest/v1/ecm_organizations?${filterQuery}&select=id&limit=2`,
        { headers: db.headers, cache: "no-store" }
      );
      if (!res.ok) throw new Error("Dodo webhook organization lookup failed");
      const rows = (await res.json()) as Array<{ id?: string }>;
      if (!Array.isArray(rows) || rows.length > 1) {
        throw new Error("Dodo webhook organization lookup was ambiguous");
      }
      return rows[0]?.id ? String(rows[0].id) : "";
    };

    if (!targetOrgId && subscriptionId) {
      targetOrgId = await lookupOrgBy(`dodo_subscription_id=eq.${encodeURIComponent(subscriptionId)}`);
    }
    if (!targetOrgId && customerId) {
      targetOrgId = await lookupOrgBy(`dodo_customer_id=eq.${encodeURIComponent(customerId)}`);
    }
    if (!targetOrgId && customerEmail) {
      // Match root Firm org (oldest non-child row) so webhooks never land on a secondary CPA client entity
      const emailRes = await fetch(
        `${db.supabaseUrl}/rest/v1/ecm_organizations?reply_to_email=eq.${encodeURIComponent(customerEmail)}&select=id,branding&order=created_at.asc&limit=10`,
        { headers: db.headers, cache: "no-store" }
      );
      if (!emailRes.ok) throw new Error("Dodo webhook email lookup failed");
      const emailRows = (await emailRes.json().catch(() => [])) as Array<{
        id?: string;
        branding?: Record<string, unknown> | null;
      }>;
      const rootMatch =
        emailRows.find((r) => {
          const b = r.branding && typeof r.branding === "object" ? r.branding : {};
          return b._isChildEntity !== true;
        }) || emailRows[0];
      if (rootMatch?.id) targetOrgId = String(rootMatch.id);
    }

    if (!targetOrgId) {
      console.warn("Dodo webhook received without matching organization:", eventType, webhookId);
      await finalizeWebhookEvent(db, claimedMode, {
        webhookId,
        eventType,
        status: "failed",
        errorMessage: "Organization not found",
      });
      return NextResponse.json({ error: "Organization not found; delivery should be retried." }, { status: 503 });
    }
    claimedOrgId = targetOrgId;

    // Read full current org row so we preserve all workspace settings and check ordering — abort with 500 on failure
    const curOrgRes = await fetch(
      `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(targetOrgId)}&select=*&limit=1`,
      { headers: db.headers, cache: "no-store" }
    );
    if (!curOrgRes.ok) {
      console.error("Failed to load current organization before applying Dodo webhook:", curOrgRes.status);
      await finalizeWebhookEvent(db, claimedMode, {
        webhookId,
        eventType,
        status: "failed",
        orgId: targetOrgId,
        errorMessage: `Org read failed (${curOrgRes.status})`,
      });
      return NextResponse.json(
        { error: "Temporary database error loading organization." },
        { status: 500 }
      );
    }
    const curOrgRows = (await curOrgRes.json().catch(() => [])) as Array<Record<string, unknown>>;
    if (!Array.isArray(curOrgRows) || curOrgRows.length === 0) {
      await finalizeWebhookEvent(db, claimedMode, {
        webhookId,
        eventType,
        status: "failed",
        orgId: targetOrgId,
        errorMessage: "Organization row missing",
      });
      return NextResponse.json({ error: "Organization not found; delivery should be retried." }, { status: 503 });
    }

    const curOrg = curOrgRows[0];
    const curBilling = readOrgBillingState(curOrg);
    const curStatus = curBilling.subscriptionStatus;
    const curSubId = curBilling.dodoSubscriptionId || "";

    // Always persist payment / refund / dispute records to normalized ledger regardless of state ordering
    await upsertBillingPaymentLedger(db, targetOrgId, eventType, data);

    // 3. Out-of-order event guard: never let an older event overwrite a newer billing state on the same subscription
    const lastBillingEventMs = curBilling.lastBillingEventAt
      ? Date.parse(curBilling.lastBillingEventAt)
      : NaN;
    const isSameOrUnspecifiedSub = !curSubId || !subscriptionId || curSubId === subscriptionId;
    const isOutOfOrderStateEvent =
      isSameOrUnspecifiedSub &&
      Number.isFinite(eventCreatedAtMs) &&
      Number.isFinite(lastBillingEventMs) &&
      eventCreatedAtMs < lastBillingEventMs;

    const isStaleSubEvent = Boolean(curSubId && subscriptionId && curSubId !== subscriptionId);
    const isResubscriptionAllowed =
      curStatus === "cancelled" ||
      curStatus === "expired" ||
      curStatus === "pending_payment" ||
      curStatus === "on_hold" ||
      (curStatus === "trialing" && eventType === "subscription.active");
    const canApplyActivation = !isStaleSubEvent || !curSubId || isResubscriptionAllowed;
    const trialDaysFromPayload = Number(data.trial_period_days || metadata.trial_period_days || 0);
    const payloadSubStatus = String(data.status || "").toLowerCase();
    const isTrialSubscription =
      eventType === "subscription.trialing" ||
      payloadSubStatus === "trialing" ||
      (eventType !== "subscription.active" &&
        eventType !== "payment.succeeded" &&
        payloadSubStatus !== "active" &&
        (trialDaysFromPayload > 0 || String(metadata.is_trial || "").toLowerCase() === "true"));

    // 4. Process Subscription & Lifecycle Events
    const updates: Record<string, unknown> = {};
    const billedPlan = resolvePlanFromDodoProductId(data.product_id);
    const validPlanTier: string =
      billedPlan?.planTier ||
      (typeof metadata.plan_tier === "string" &&
      ["starter", "growth", "firm"].includes(metadata.plan_tier.toLowerCase())
        ? metadata.plan_tier.toLowerCase()
        : "");
    const validInterval: string =
      billedPlan?.billingInterval ||
      (typeof metadata.billing_interval === "string" &&
      ["monthly", "annual"].includes(metadata.billing_interval.toLowerCase())
        ? metadata.billing_interval.toLowerCase()
        : "");
    const isDeclinedPlanChangePayment =
      eventType === "payment.failed" && String(metadata.plan_change || "").toLowerCase() === "true";
    const nextPeriodEnd =
      (typeof data.next_billing_date === "string" && data.next_billing_date) ||
      (typeof data.current_period_end === "string" && data.current_period_end) ||
      "";
    const paymentMethodSummary = extractPaymentMethodSummary(data);
    const cancelAtNextBillingDate =
      typeof data.cancel_at_next_billing_date === "boolean"
        ? data.cancel_at_next_billing_date
        : undefined;

    if (!isOutOfOrderStateEvent) {
      if (eventType === "subscription.active" || eventType === "subscription.trialing") {
        if (canApplyActivation) {
          updates.subscription_status =
            eventType === "subscription.active" && payloadSubStatus !== "trialing"
              ? "active"
              : isTrialSubscription
                ? "trialing"
                : "active";
          if (validPlanTier) updates.plan_tier = validPlanTier;
          if (validInterval) updates.billing_interval = validInterval;
          if (customerId) updates.dodo_customer_id = customerId;
          if (subscriptionId) updates.dodo_subscription_id = subscriptionId;
          if (nextPeriodEnd) {
            updates.current_period_end = nextPeriodEnd;
          } else if (isTrialSubscription && trialDaysFromPayload > 0) {
            updates.current_period_end = new Date(
              Date.now() + trialDaysFromPayload * 24 * 60 * 60 * 1000
            ).toISOString();
          }
        }
      } else if (eventType === "subscription.renewed" || eventType === "payment.succeeded") {
        const amountPaid = Number(data.total_amount ?? data.amount ?? 1);
        if (canApplyActivation) {
          if (eventType === "subscription.renewed" || (amountPaid > 0 && payloadSubStatus !== "trialing")) {
            updates.subscription_status = "active";
          }
          if (validPlanTier) updates.plan_tier = validPlanTier;
          if (validInterval) updates.billing_interval = validInterval;
          if (customerId) updates.dodo_customer_id = customerId;
          if (subscriptionId) updates.dodo_subscription_id = subscriptionId;
          if (nextPeriodEnd) updates.current_period_end = nextPeriodEnd;
        }
      } else if (eventType === "subscription.plan_changed" || eventType === "subscription.updated") {
        if (canApplyActivation) {
          if (curStatus !== "trialing" || !isTrialSubscription) {
            updates.subscription_status = "active";
          }
          if (validPlanTier) updates.plan_tier = validPlanTier;
          if (validInterval) updates.billing_interval = validInterval;
          if (customerId) updates.dodo_customer_id = customerId;
          if (subscriptionId) updates.dodo_subscription_id = subscriptionId;
          if (nextPeriodEnd) updates.current_period_end = nextPeriodEnd;
          if (cancelAtNextBillingDate !== undefined) {
            updates.cancel_at_period_end = cancelAtNextBillingDate;
            if (!cancelAtNextBillingDate) {
              updates.cancelled_at = null;
              updates.cancel_reason = null;
            }
          }
        }
      } else if (
        eventType === "subscription.on_hold" ||
        eventType === "subscription.past_due" ||
        eventType === "payment.failed"
      ) {
        const isCardlessTrial = curStatus === "trialing" && !curSubId;
        if (!isStaleSubEvent && !isCardlessTrial && !isDeclinedPlanChangePayment) {
          updates.subscription_status = "on_hold";
          if (customerId) updates.dodo_customer_id = customerId;
          if (subscriptionId) updates.dodo_subscription_id = subscriptionId;
        }
      } else if (eventType === "subscription.cancelled" || eventType === "subscription.canceled") {
        if (!isStaleSubEvent) {
          updates.subscription_status = "cancelled";
          updates.cancel_at_period_end = false;
          updates.cancelled_at = curBilling.cancelledAt || eventCreatedAtIso;
          if (nextPeriodEnd) updates.current_period_end = nextPeriodEnd;
        }
      } else if (eventType === "subscription.expired") {
        if (!isStaleSubEvent) {
          updates.subscription_status = "expired";
          updates.cancel_at_period_end = false;
        }
      }
    } else {
      console.warn(
        "Ignoring out-of-order Dodo webhook state mutation:",
        eventType,
        webhookId,
        { eventCreatedAtIso, lastBillingEventAt: curBilling.lastBillingEventAt }
      );
    }

    if (Object.keys(updates).length > 0) {
      const nextSubStatus = updates.subscription_status;
      const isNowPaidUp = nextSubStatus === "active" || nextSubStatus === "trialing";
      const onHoldSinceIso = curBilling.onHoldSince || eventCreatedAtIso;
      const shouldClearCancelFlags =
        isNowPaidUp && cancelAtNextBillingDate !== true;

      if (nextSubStatus === "on_hold") {
        updates.on_hold_since = onHoldSinceIso;
      } else if (isNowPaidUp) {
        updates.on_hold_since = null;
        updates.requires_card_setup = false;
        if (shouldClearCancelFlags) {
          updates.cancel_at_period_end = false;
          updates.cancelled_at = null;
          updates.cancel_reason = null;
        }
        if (nextSubStatus === "trialing" && typeof updates.current_period_end === "string") {
          updates.trial_ends_at = updates.current_period_end;
        }
      }
      if (paymentMethodSummary) {
        updates.payment_method_summary = paymentMethodSummary;
      }
      updates.last_billing_event_at = eventCreatedAtIso;

      const updateRes = await patchOrgWithTypedBillingFallback({
        db,
        orgId: targetOrgId,
        mutate: (cur) => {
          if (nextSubStatus === "on_hold" && !cur._onHoldSince) {
            cur._onHoldSince = onHoldSinceIso;
          } else if (isNowPaidUp) {
            delete cur._onHoldSince;
            delete cur._requiresCardSetup;
            if (nextSubStatus === "active") {
              delete cur._billingRemindersSent;
            }
            if (shouldClearCancelFlags) {
              delete cur._cancelAtPeriodEnd;
              delete cur._cancelledAt;
              delete cur._cancelReason;
            }
          }
          if (cancelAtNextBillingDate === true) {
            cur._cancelAtPeriodEnd = true;
          } else if (eventType === "subscription.cancelled" || eventType === "subscription.canceled") {
            delete cur._cancelAtPeriodEnd;
            if (!cur._cancelledAt) cur._cancelledAt = eventCreatedAtIso;
          }
          return cur;
        },
        extraColumns: updates,
      });

      if (!updateRes.ok) {
        console.error("Failed to update organization from Dodo webhook:", updateRes.status ?? "write conflict");
        await finalizeWebhookEvent(db, claimedMode, {
          webhookId,
          eventType,
          status: "failed",
          orgId: targetOrgId,
          errorMessage: `Org patch failed (${updateRes.status ?? "conflict"})`,
        });
        return NextResponse.json({ error: "Failed to persist subscription update." }, { status: 500 });
      }

      const planNames: Record<string, string> = {
        starter: "Starter",
        growth: "Growth",
        firm: "CPA / Firm",
      };
      const planLabel = validPlanTier ? planNames[validPlanTier] || validPlanTier : "current";
      const intervalSuffix = validInterval ? ` (${validInterval})` : "";
      let summary = `Billing status updated (${eventType}).`;
      if (eventType === "subscription.active" || eventType === "payment.succeeded") {
        summary = `${planLabel}${intervalSuffix} subscription activated.`;
      } else if (eventType === "subscription.renewed") {
        summary = `${planLabel}${intervalSuffix} subscription renewed.`;
      } else if (eventType === "subscription.plan_changed" || eventType === "subscription.updated") {
        summary = cancelAtNextBillingDate
          ? "Subscription scheduled to cancel at end of billing period."
          : `Subscription updated to ${planLabel}${intervalSuffix}.`;
      } else if (
        eventType === "subscription.on_hold" ||
        eventType === "subscription.past_due" ||
        eventType === "payment.failed"
      ) {
        summary = "Renewal payment failed — 5-day grace period started.";
      } else if (eventType === "subscription.cancelled" || eventType === "subscription.canceled") {
        summary = "Subscription cancelled.";
      } else if (eventType === "subscription.expired") {
        summary = "Subscription expired.";
      }

      await writeAuditEvent(db, {
        orgId: targetOrgId,
        actor: "Billing System",
        action: `BILLING_${eventType.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
        details: summary,
      });

      // Send a calm renewal payment recovery email via Resend when a paid renewal fails
      if (updates.subscription_status === "on_hold" && curStatus !== "on_hold") {
        const resendKey = (process.env.RESEND_API_KEY || "").trim();
        const ownerEmail = String(curOrg.reply_to_email || customerEmail || "").trim();
        const companyLabel = String(curOrg.company_name || "your workspace").trim().replace(/[<>]/g, "");
        const rawAppUrl = (process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/$/, "");
        const billingHref = rawAppUrl
          ? rawAppUrl.includes("://app.")
            ? `${rawAppUrl}/settings/billing/`
            : `${rawAppUrl}/exemptions/dashboard/?view=settings&tab=billing`
          : "https://app.saastaxcalc.com/settings/billing/";
        if (resendKey && ownerEmail) {
          const fromEmail = resolveFrom(
            process.env.ECM_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || "",
            "SaaSTaxCalc Billing <certs@saastaxcalc.com>"
          );
          await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: fromEmail,
              to: [ownerEmail],
              subject: "Action needed: Your SaaSTaxCalc renewal payment didn't go through",
              html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#0b1f44;line-height:1.6;"><h2 style="margin:0 0 8px;color:#0b1f44;">Your latest renewal payment didn't go through</h2><p style="margin:0 0 12px;color:#3d5170;">Hi there, we couldn't process the renewal charge for <strong>${companyLabel}</strong>. Your workspace stays active during your <strong>5-day grace period</strong> so nothing is interrupted.</p><p style="margin:0 0 18px;color:#3d5170;">Please open <strong>Settings &rarr; Plan &amp; Billing</strong> to update your payment method.</p><p style="margin:0 0 20px;"><a href="${billingHref}" style="display:inline-block;background:#0f2b63;color:#ffffff;text-decoration:none;font-weight:700;padding:10px 18px;border-radius:8px;">Update Payment Method</a></p><p style="margin:0;font-size:12px;color:#64748b;">If you've already updated your card, you can safely ignore this message.</p></div>`,
            }),
            signal: AbortSignal.timeout(8000),
          }).catch(() => {});
        }
      }

      const { invalidateOrgContextByOrgId } = await import("@/lib/ecm/ecmServerOrg");
      await Promise.all([
        invalidateOrgContextByOrgId(targetOrgId),
        invalidateWorkspaceLoadCacheNow(targetOrgId),
      ]);

      // Notify founder via Resend (reads recipient strictly from env vars — no hardcoded personal email)
      const founderAlertTo = (
        process.env.FOUNDER_ALERT_EMAIL ||
        process.env.BLOG_NOTIFY_EMAIL ||
        process.env.SUPPORT_INBOX_EMAIL ||
        ""
      ).trim();
      const founderResendKey = (process.env.RESEND_API_KEY || "").trim();
      if (founderResendKey && founderAlertTo) {
        const fromEmail = resolveFrom(
          process.env.ECM_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || "",
          "SaaSTaxCalc Billing <certs@saastaxcalc.com>"
        );
        const orgNameSafe = String(curOrg.company_name || "Customer Workspace").trim().replace(/[<>]/g, "");
        const orgEmailSafe = String(curOrg.reply_to_email || customerEmail || "unknown").trim().replace(/[<>]/g, "");
        const resolvedPlan = validPlanTier || curBilling.planTier;
        const planTitle = planNames[resolvedPlan] || resolvedPlan;
        const rawAmt = Number(data.total_amount ?? data.amount ?? 0);
        const amtText = Number.isFinite(rawAmt) && rawAmt > 0 ? `$${(rawAmt / 100).toFixed(2)}` : "See Dodo Dashboard";
        const subjectMap: Record<string, string> = {
          "subscription.active": `New Paid Subscription: ${orgNameSafe} (${planTitle}${intervalSuffix})`,
          "payment.succeeded": `Payment Received (${amtText}): ${orgNameSafe} (${planTitle})`,
          "subscription.renewed": `Subscription Renewed: ${orgNameSafe} (${planTitle}${intervalSuffix})`,
          "subscription.plan_changed": `Plan Changed: ${orgNameSafe} -> ${planTitle}${intervalSuffix}`,
          "subscription.updated": `Subscription Updated: ${orgNameSafe} (${planTitle})`,
          "subscription.past_due": `Renewal Past Due: ${orgNameSafe}`,
          "subscription.on_hold": `Renewal Payment Failed: ${orgNameSafe}`,
          "payment.failed": `Payment Failed: ${orgNameSafe}`,
          "subscription.cancelled": `Subscription Cancelled: ${orgNameSafe}`,
          "subscription.canceled": `Subscription Cancelled: ${orgNameSafe}`,
          "subscription.expired": `Subscription Expired: ${orgNameSafe}`,
        };
        const alertSubject = subjectMap[eventType] || `Billing Event (${eventType}): ${orgNameSafe}`;
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${founderResendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [founderAlertTo],
            subject: `[SaaSTaxCalc] ${alertSubject}`,
            html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#0b1f44;line-height:1.6;"><h2 style="margin:0 0 10px;color:#0b1f44;">${alertSubject}</h2><table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:14px;"><tr><td style="padding:6px 0;color:#516480;width:140px;"><strong>Company</strong></td><td style="padding:6px 0;">${orgNameSafe}</td></tr><tr><td style="padding:6px 0;color:#516480;"><strong>Customer Email</strong></td><td style="padding:6px 0;">${orgEmailSafe}</td></tr><tr><td style="padding:6px 0;color:#516480;"><strong>Plan</strong></td><td style="padding:6px 0;">${planTitle}${intervalSuffix}</td></tr><tr><td style="padding:6px 0;color:#516480;"><strong>Amount</strong></td><td style="padding:6px 0;">${amtText}</td></tr><tr><td style="padding:6px 0;color:#516480;"><strong>Event</strong></td><td style="padding:6px 0;">${eventType}</td></tr><tr><td style="padding:6px 0;color:#516480;"><strong>Summary</strong></td><td style="padding:6px 0;">${summary}</td></tr></table></div>`,
          }),
          signal: AbortSignal.timeout(8000),
        }).catch(() => {});
      }
    } else if (eventType === "refund.succeeded") {
      const rawAmt = Number(data.amount ?? data.total_amount ?? 0);
      const amtLabel = Number.isFinite(rawAmt) && rawAmt > 0 ? ` ($${(rawAmt / 100).toFixed(2)})` : "";
      await writeAuditEvent(db, {
        orgId: targetOrgId,
        actor: "Billing System",
        action: "BILLING_REFUND_SUCCEEDED",
        details: `Payment refund processed${amtLabel}.`,
      });
      await invalidateWorkspaceLoadCacheNow(targetOrgId);

      const founderAlertTo = (
        process.env.FOUNDER_ALERT_EMAIL ||
        process.env.BLOG_NOTIFY_EMAIL ||
        process.env.SUPPORT_INBOX_EMAIL ||
        ""
      ).trim();
      const founderResendKey = (process.env.RESEND_API_KEY || "").trim();
      if (founderResendKey && founderAlertTo) {
        const fromEmail = resolveFrom(
          process.env.ECM_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || "",
          "SaaSTaxCalc Billing <certs@saastaxcalc.com>"
        );
        const orgNameSafe = String(curOrg.company_name || "Customer Workspace").trim().replace(/[<>]/g, "");
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${founderResendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [founderAlertTo],
            subject: `[SaaSTaxCalc] Refund Processed${amtLabel}: ${orgNameSafe}`,
            html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#0b1f44;line-height:1.6;"><h2 style="margin:0 0 8px;">Refund Processed${amtLabel}</h2><p style="margin:0;color:#3d5170;">A refund${amtLabel} was processed for <strong>${orgNameSafe}</strong>.</p></div>`,
          }),
          signal: AbortSignal.timeout(8000),
        }).catch(() => {});
      }
    } else if (eventType.startsWith("dispute.")) {
      const disputeState = eventType.replace(/^dispute\./, "");
      await writeAuditEvent(db, {
        orgId: targetOrgId,
        actor: "Billing System",
        action: `BILLING_DISPUTE_${disputeState.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
        details: `Payment dispute event recorded (${eventType}).`,
      });
      await invalidateWorkspaceLoadCacheNow(targetOrgId);

      const founderAlertTo = (
        process.env.FOUNDER_ALERT_EMAIL ||
        process.env.BLOG_NOTIFY_EMAIL ||
        process.env.SUPPORT_INBOX_EMAIL ||
        ""
      ).trim();
      const founderResendKey = (process.env.RESEND_API_KEY || "").trim();
      if (founderResendKey && founderAlertTo) {
        const fromEmail = resolveFrom(
          process.env.ECM_FROM_EMAIL || process.env.RESEND_FROM_EMAIL || "",
          "SaaSTaxCalc Billing <certs@saastaxcalc.com>"
        );
        const orgNameSafe = String(curOrg.company_name || "Customer Workspace").trim().replace(/[<>]/g, "");
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${founderResendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [founderAlertTo],
            subject: `[SaaSTaxCalc] Dispute Alert (${disputeState}): ${orgNameSafe}`,
            html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;margin:0 auto;color:#0b1f44;line-height:1.6;"><h2 style="margin:0 0 8px;">Payment Dispute (${disputeState})</h2><p style="margin:0;color:#3d5170;">A payment dispute update (<strong>${eventType}</strong>) was received for <strong>${orgNameSafe}</strong>. Review details in Dodo Payments.</p></div>`,
          }),
          signal: AbortSignal.timeout(8000),
        }).catch(() => {});
      }
    } else if (eventType === "payment.processing") {
      await invalidateWorkspaceLoadCacheNow(targetOrgId);
    }

    await finalizeWebhookEvent(db, claimedMode, {
      webhookId,
      eventType,
      status: "processed",
      orgId: targetOrgId,
      errorMessage: null,
    });

    return NextResponse.json({
      received: true,
      event: eventType,
      org_id: targetOrgId,
      ...(isOutOfOrderStateEvent ? { ignored_stale_order: true } : {}),
    });
  } catch (err) {
    logBillingSafe("error", "dodo-webhook", "Unhandled webhook error", { error: err });
    if (claimedMode && claimedWebhookId) {
      await finalizeWebhookEvent(db, claimedMode, {
        webhookId: claimedWebhookId,
        eventType: claimedEventType || "unknown",
        status: "failed",
        orgId: claimedOrgId,
        errorMessage: "Unhandled webhook processing error",
      });
    }
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
