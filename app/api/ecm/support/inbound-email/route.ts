import crypto from "crypto";
import { NextResponse } from "next/server";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { getSupabaseServiceConfig, invalidateOrgContextByOrgId } from "@/lib/ecm/ecmServerOrg";
import {
  findSupportThreadByTicketId,
  PUBLIC_CONTACT_ORG_ID,
  upsertSupportThreadToTable,
} from "@/lib/ecm/ecmSupportStore";
import {
  readSupportThreadsFromBranding,
  SupportChatMessage,
  SupportThreadState,
  upsertSupportThread,
} from "@/lib/ecm/ecmSupportTypes";
import { sendSupportCustomerReplyEmail } from "@/lib/ecm/ecmSupportEmail";
import { FOUNDER_ADMIN_EMAIL } from "@/lib/admin/founderLocalGuard";

function cleanEnv(val?: string | null): string {
  return (val || "").replace(/^["']|["']$/g, "").trim();
}

function verifyInboundSecret(req: Request): boolean {
  const configured =
    cleanEnv(process.env.SUPPORT_INBOUND_WEBHOOK_SECRET) || cleanEnv(process.env.CRON_SECRET);
  if (!configured) return false;

  const headerSecret = (req.headers.get("x-support-inbound-secret") || "").trim();
  const authHeader = (req.headers.get("authorization") || "").trim();
  const bearer = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const provided = headerSecret || bearer;
  if (!provided) return false;

  const a = Buffer.from(provided);
  const b = Buffer.from(configured);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function extractEmailAddress(raw: unknown): string {
  const str = String(raw || "").trim();
  const angleMatch = /<([^>]+)>/.exec(str);
  const candidate = (angleMatch ? angleMatch[1] : str).trim().toLowerCase();
  return candidate.includes("@") ? candidate : "";
}

function extractTicketIdFromSubject(subject: string): string | null {
  // Matches [#1045], [CHAT-AB12], [SUP-1234], [PUB-1234]
  const bracketMatch = /\[(#[0-9]{2,8}|(?:CHAT|SUP|PUB)-[A-Z0-9]{2,12})\]/i.exec(subject);
  if (bracketMatch) return bracketMatch[1].toUpperCase();
  const looseMatch = /(#[0-9]{3,8}|(?:CHAT|SUP|PUB)-[A-Z0-9]{3,12})/i.exec(subject);
  return looseMatch ? looseMatch[1].toUpperCase() : null;
}

function stripQuotedEmailText(rawText: string): string {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return "";

  const lines = normalized.split("\n");
  const kept: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    // Stop at standard email reply dividers
    if (
      /^On .+ wrote:$/i.test(trimmed) ||
      /^-{2,}\s*Original Message\s*-{2,}$/i.test(trimmed) ||
      /^-{2,}\s*Forwarded message\s*-{2,}$/i.test(trimmed) ||
      /^From:\s.+@.+$/i.test(trimmed) ||
      trimmed === "--" ||
      trimmed === "-- "
    ) {
      break;
    }
    if (trimmed.startsWith(">")) continue;
    kept.push(line);
  }

  return kept.join("\n").trim().slice(0, 4000);
}

function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

function isSupportTeamEmail(email: string): boolean {
  if (!email) return false;
  const clean = email.toLowerCase();
  const allowed = new Set<string>(
    [
      FOUNDER_ADMIN_EMAIL,
      cleanEnv(process.env.SUPPORT_INBOX_EMAIL).toLowerCase(),
      cleanEnv(process.env.FOUNDER_ALERT_EMAIL).toLowerCase(),
      "support@saastaxcalc.com",
    ].filter(Boolean)
  );
  return allowed.has(clean);
}

/**
 * Inbound email webhook for two-way Zoho Mail / Resend email reply sync.
 * When a support agent (or a customer) replies to a ticket email containing `[#1045]` or `[CHAT-XXXX]`
 * in the subject, this endpoint strips quoted history and posts the reply into the live ticket.
 */
export async function POST(req: Request) {
  if (!verifyInboundSecret(req)) {
    return NextResponse.json({ ok: false, error: "Unauthorized webhook request." }, { status: 401 });
  }

  let rawBody: Record<string, unknown> = {};
  try {
    rawBody = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON payload." }, { status: 400 });
  }

  // Support both flat payloads (Zoho Flow / Zapier / Make) and nested `data` payloads (Resend Inbound)
  const payload =
    rawBody.data && typeof rawBody.data === "object"
      ? (rawBody.data as Record<string, unknown>)
      : rawBody;

  const fromEmail = extractEmailAddress(
    payload.from || payload.sender || payload.fromEmail || payload.from_email
  );
  const subject = String(payload.subject || "").trim();
  const rawText =
    typeof payload.text === "string" && payload.text.trim()
      ? payload.text
      : typeof payload.plain_text === "string" && payload.plain_text.trim()
      ? payload.plain_text
      : typeof payload.body === "string" && payload.body.trim()
      ? payload.body
      : typeof payload.html === "string"
      ? htmlToPlainText(payload.html)
      : "";

  const cleanReply = stripQuotedEmailText(rawText);
  const ticketId = extractTicketIdFromSubject(subject);

  if (!ticketId) {
    return NextResponse.json(
      { ok: false, ignored: true, reason: "No ticket ID found in subject line." },
      { status: 200 }
    );
  }
  if (!cleanReply) {
    return NextResponse.json(
      { ok: false, ignored: true, reason: "Empty email reply body." },
      { status: 200 }
    );
  }

  const found = await findSupportThreadByTicketId(ticketId);
  if (!found.ok || !found.thread) {
    return NextResponse.json(
      { ok: false, error: `Ticket ${ticketId} not found.` },
      { status: 404 }
    );
  }

  const thread = found.thread;
  const senderIsSupport = isSupportTeamEmail(fromEmail);
  const senderMatchesCustomer =
    Boolean(fromEmail) && fromEmail === (thread.userEmail || "").trim().toLowerCase();

  if (!senderIsSupport && !senderMatchesCustomer) {
    return NextResponse.json(
      { ok: false, error: "Sender email does not match support team or ticket owner." },
      { status: 403 }
    );
  }

  const nowIso = new Date().toISOString();
  const rawMsgId = String(payload.messageId || payload.message_id || "").trim();
  const stableId = rawMsgId
    ? `eml_${crypto.createHash("sha256").update(rawMsgId).digest("hex").slice(0, 16)}`
    : `eml_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  if (thread.messages.some((m) => m.id === stableId)) {
    return NextResponse.json({ ok: true, duplicate: true, ticketId });
  }

  const agentName = cleanEnv(process.env.SUPPORT_AGENT_NAME) || "SaaSTaxCalc Support";
  const incomingMsg: SupportChatMessage = {
    id: stableId,
    sender: senderIsSupport ? "support" : "user",
    senderName: senderIsSupport ? agentName : thread.userName || fromEmail,
    text: cleanReply,
    createdAt: nowIso,
  };

  const applyUpdate = (curTarget: SupportThreadState): SupportThreadState => {
    const nextMsgs = curTarget.messages.some((m) => m.id === stableId)
      ? curTarget.messages
      : [...curTarget.messages, incomingMsg].slice(-100);
    return {
      ...curTarget,
      status: curTarget.status === "resolved" ? "open" : curTarget.status,
      closedAt: undefined,
      unreadByAdmin: senderIsSupport ? 0 : (curTarget.unreadByAdmin || 0) + 1,
      unreadByUser: senderIsSupport ? (curTarget.unreadByUser || 0) + 1 : curTarget.unreadByUser,
      updatedAt: nowIso,
      messages: nextMsgs,
    };
  };

  const isPublicContact = !thread.orgId || thread.orgId === PUBLIC_CONTACT_ORG_ID;
  let finalUpdated = applyUpdate(thread);

  if (isPublicContact) {
    const saved = await upsertSupportThreadToTable({
      thread: finalUpdated,
      source: "public_contact",
      newMessages: [incomingMsg],
      ...(senderIsSupport ? { firstResponseAt: nowIso } : {}),
    });
    if (!saved.ok) {
      return NextResponse.json({ ok: false, error: "Could not save email reply." }, { status: 500 });
    }
  } else {
    const cfg = getSupabaseServiceConfig();
    if (!cfg) {
      return NextResponse.json({ ok: false, error: "Database configuration missing." }, { status: 500 });
    }
    const patchRes = await atomicPatchOrgBranding({
      supabaseUrl: cfg.supabaseUrl,
      serviceKey: cfg.serviceKey,
      orgId: thread.orgId,
      mutate: (cur) => {
        const freshList = readSupportThreadsFromBranding(cur, agentName);
        const curTarget = freshList.find((t) => t.ticketId === ticketId);
        if (!curTarget) return null;
        finalUpdated = applyUpdate(curTarget);
        cur._supportThread = finalUpdated;
        cur._supportTickets = upsertSupportThread(freshList, finalUpdated);
        return cur;
      },
    });
    if (!patchRes.ok) {
      finalUpdated = applyUpdate(thread);
    }
    await upsertSupportThreadToTable({
      thread: finalUpdated,
      source: "workspace",
      newMessages: [incomingMsg],
      ...(senderIsSupport ? { firstResponseAt: nowIso } : {}),
    });
    void invalidateOrgContextByOrgId(thread.orgId);
    void invalidateWorkspaceLoadCacheNow(thread.orgId);
  }

  // If the founder sent an inbound sync reply and requested forwarding to customer, notify customer if needed
  const shouldEmailCustomer = Boolean(payload.notifyCustomer) && senderIsSupport && finalUpdated.userEmail;
  if (shouldEmailCustomer) {
    await sendSupportCustomerReplyEmail({
      ticketId: finalUpdated.ticketId,
      toEmail: finalUpdated.userEmail,
      toName: finalUpdated.userName,
      subject: finalUpdated.subject,
      agentName,
      replyText: cleanReply,
      isPublicContact,
    });
  }

  return NextResponse.json({
    ok: true,
    ticketId: finalUpdated.ticketId,
    direction: senderIsSupport ? "support_reply" : "customer_reply",
  });
}
