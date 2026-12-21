import crypto from "crypto";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { NextResponse } from "next/server";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import {
  findSupportThreadByTicketId,
  PUBLIC_CONTACT_ORG_ID,
  upsertSupportThreadToTable,
} from "@/lib/ecm/ecmSupportStore";

export const dynamic = "force-dynamic";

interface ResendWebhookEvent {
  type?: string;
  created_at?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[];
    subject?: string;
    text?: string;
    html?: string;
    bounce?: {
      message?: string;
      type?: string;
    };
  };
}

function verifySvixSignature(
  rawBody: string,
  headers: Headers,
  secret: string
): boolean {
  try {
    const svixId = headers.get("svix-id") || "";
    const svixTimestamp = headers.get("svix-timestamp") || "";
    const svixSignature = headers.get("svix-signature") || "";
    if (!svixId || !svixTimestamp || !svixSignature) return false;
    const tsSec = Number(svixTimestamp);
    if (!Number.isFinite(tsSec) || Math.abs(Math.floor(Date.now() / 1000) - tsSec) > 300) {
      return false;
    }

    const cleanSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
    const keyBytes = Buffer.from(cleanSecret, "base64");
    const signedContent = `${svixId}.${svixTimestamp}.${rawBody}`;
    const expected = crypto
      .createHmac("sha256", keyBytes)
      .update(signedContent)
      .digest("base64");

    const signatures = svixSignature
      .split(" ")
      .map((s) => {
        if (!s.includes(",")) return "";
        const [ver, sig] = s.split(",", 2);
        return ver === "v1" ? sig : "";
      })
      .filter(Boolean);

    return signatures.some((sig) => {
      try {
        return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const webhookSecret = (process.env.RESEND_WEBHOOK_SECRET || "").trim();
    if (!webhookSecret) {
      return NextResponse.json({ ok: false, error: "Webhook signing secret is not configured." }, { status: 500 });
    }
    if (!verifySvixSignature(rawBody, request.headers, webhookSecret)) {
      return NextResponse.json({ ok: false, error: "Invalid webhook signature" }, { status: 401 });
    }

    let event: ResendWebhookEvent;
    try {
      event = JSON.parse(rawBody) as ResendWebhookEvent;
    } catch {
      return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
    }
    const eventType = String(event?.type || "");
    const emailId = String(event?.data?.email_id || "").trim();

    if (eventType === "email.received") {
      const subject = String(event?.data?.subject || "");
      const match = /\[(PUB-[A-Z0-9]+|CHAT-[A-Z0-9]+|#\d+)\]/i.exec(subject);
      if (!match) {
        return NextResponse.json({ ok: true, ignored: true, reason: "No ticket ID in subject" });
      }
      const ticketId = match[1].toUpperCase();
      const found = await findSupportThreadByTicketId(ticketId);
      if (!found.ok || !found.thread) {
        return NextResponse.json({ ok: true, ignored: true, reason: "Ticket not found" });
      }
      const rawText = String(event?.data?.text || "").trim();
      const replyBody = rawText
        ? rawText.split(/\r?\nOn .+ wrote:\s*$/m)[0].trim().slice(0, 4000)
        : "(Email reply received with no plain-text body)";
      const msgId = emailId ? `email_${emailId}` : `email_${Date.now()}`;
      if (found.thread.messages.some((m) => m.id === msgId)) {
        return NextResponse.json({ ok: true, duplicate: true, ticketId });
      }
      const nowIso = new Date().toISOString();
      const fromRaw = String(event?.data?.from || found.thread.userEmail || "Customer");
      const nextThread = {
        ...found.thread,
        status: "open" as const,
        closedAt: undefined,
        unreadByAdmin: (found.thread.unreadByAdmin || 0) + 1,
        updatedAt: nowIso,
        messages: [
          ...found.thread.messages,
          {
            id: msgId,
            sender: "user" as const,
            senderName: found.thread.userName || fromRaw,
            text: replyBody,
            createdAt: nowIso,
          },
        ].slice(-100),
      };
      await upsertSupportThreadToTable({
        thread: nextThread,
        source: nextThread.orgId === PUBLIC_CONTACT_ORG_ID ? "public_contact" : "workspace",
        newMessages: nextThread.messages.slice(-1),
      });
      return NextResponse.json({ ok: true, inboundReplySaved: true, ticketId });
    }

    if (!emailId) {
      return NextResponse.json({ ok: true, ignored: true, reason: "Missing email_id" });
    }

    let nextStatus: "delivered" | "opened" | "failed" | "sent" | null = null;
    if (eventType === "email.delivered") nextStatus = "delivered";
    else if (eventType === "email.opened") nextStatus = "opened";
    else if (eventType === "email.bounced" || eventType === "email.complained") nextStatus = "failed";
    else if (eventType === "email.sent") nextStatus = "sent";

    if (!nextStatus) {
      return NextResponse.json({ ok: true, ignored: true, eventType });
    }

    const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json({ ok: true, skipped: "Supabase not configured" });
    }

    const sbHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    };

    // Find matching email log row by provider_message_id
    const lookupRes = await fetch(
      `${supabaseUrl}/rest/v1/ecm_email_logs?provider_message_id=eq.${encodeURIComponent(emailId)}&select=id,org_id,customer_id,recipient_company,recipient_email,delivery_status&limit=1`,
      { headers: sbHeaders, cache: "no-store" }
    );
    if (!lookupRes.ok) {
      return NextResponse.json({ ok: false, error: "Database lookup failed." }, { status: 502 });
    }
    const rows = (await lookupRes.json().catch(() => [])) as Array<{
      id: string;
      org_id: string;
      customer_id?: string | null;
      recipient_company?: string;
      recipient_email?: string;
      delivery_status?: string;
    }>;

    if (rows.length === 0) {
      return NextResponse.json({ ok: true, matched: false, emailId });
    }

    const row = rows[0];
    const currentStatus = String(row.delivery_status || "");
    // Prevent out-of-order sent/delivered webhooks from downgrading canceled, opened, or failed status
    if (
      currentStatus === "canceled" ||
      (currentStatus === "failed" && nextStatus !== "failed") ||
      (currentStatus === "opened" && (nextStatus === "delivered" || nextStatus === "sent")) ||
      (currentStatus === "delivered" && nextStatus === "sent")
    ) {
      return NextResponse.json({
        ok: true,
        matched: true,
        emailId,
        delivery_status: currentStatus,
        ignoredOutOfOrder: true,
      });
    }

    // Update delivery status on ecm_email_logs
    const patchRes = await fetch(
      `${supabaseUrl}/rest/v1/ecm_email_logs?id=eq.${encodeURIComponent(row.id)}&delivery_status=eq.${encodeURIComponent(currentStatus)}`,
      {
        method: "PATCH",
        headers: { ...sbHeaders, Prefer: "return=representation" },
        body: JSON.stringify({ delivery_status: nextStatus }),
      }
    );
    if (!patchRes.ok) {
      return NextResponse.json({ ok: false, error: "Failed to update email delivery status." }, { status: 502 });
    }
    const updatedRows = await patchRes.json().catch(() => []);
    if (!Array.isArray(updatedRows) || updatedRows.length === 0) {
      // A concurrent event changed the status. Ask the provider to retry against the new value.
      return NextResponse.json({ ok: false, error: "Delivery status changed concurrently. Retry." }, { status: 503 });
    }

    // If bounced or complained, record a clear warning in the Audit Trail so the user sees it immediately
    if (nextStatus === "failed") {
      const bounceReason =
        event?.data?.bounce?.message ||
        (eventType === "email.complained" ? "Recipient marked email as spam" : "Email bounced — verify recipient address");
      const auditOk = await writeAuditEvent(
        { supabaseUrl, headers: sbHeaders },
        {
          orgId: row.org_id,
          customerId: row.customer_id || null,
          actor: "Email Delivery Monitor",
          action: "EMAIL_BOUNCED",
          details: `Email to ${row.recipient_company || "customer"} (${row.recipient_email || "unknown"}) failed: ${bounceReason}`,
        }
      );
      if (!auditOk) {
        return NextResponse.json({ ok: false, error: "Failed to record bounce audit event." }, { status: 502 });
      }
    }

    await invalidateWorkspaceLoadCacheNow(row.org_id);

    return NextResponse.json({
      ok: true,
      matched: true,
      emailId,
      delivery_status: nextStatus,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message },
      { status: 500 }
    );
  }
}
