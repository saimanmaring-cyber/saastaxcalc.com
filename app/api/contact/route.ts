import crypto from "crypto";
import { NextResponse } from "next/server";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import {
  notifySupportInboxByEmail,
  sendPublicContactConfirmationEmail,
} from "@/lib/ecm/ecmSupportEmail";
import {
  PUBLIC_CONTACT_ORG_ID,
  upsertSupportThreadToTable,
} from "@/lib/ecm/ecmSupportStore";
import type { SupportThreadState } from "@/lib/ecm/ecmSupportTypes";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimitDistributed(`public_contact:${ip}`, 6, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Too many messages sent from your connection. Please wait ${rate.retryAfterSec}s and try again.`,
        },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      name?: string;
      email?: string;
      company?: string;
      topic?: string;
      message?: string;
      website?: string; // Honeypot field
    };

    // Silently accept bot submissions that fill the hidden honeypot field
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json({ ok: true, delivered: true });
    }

    const name = String(body.name || "").trim().slice(0, 120);
    const email = String(body.email || "").trim().toLowerCase().slice(0, 160);
    const company = String(body.company || "").trim().slice(0, 140);
    const topic = String(body.topic || "General Question").trim().slice(0, 100);
    const message = String(body.message || "").trim().slice(0, 4000);

    if (!name || !email || message.length < 10) {
      return NextResponse.json(
        { ok: false, error: "Please enter your name, email address, and a message of at least 10 characters." },
        { status: 400 }
      );
    }
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid work email address." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const ticketId = `PUB-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const msgId = `msg_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    const companyLabel = company || "Public Contact";

    const thread: SupportThreadState = {
      ticketId,
      kind: "ticket",
      topic,
      subject: topic,
      priority: "normal",
      orgId: PUBLIC_CONTACT_ORG_ID,
      companyName: companyLabel,
      userEmail: email,
      userName: name,
      mode: "built_in",
      status: "open",
      supportAgentName: "SaaSTaxCalc Support",
      unreadByUser: 0,
      unreadByAdmin: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      messages: [
        {
          id: msgId,
          sender: "user",
          senderName: name,
          text: message,
          createdAt: nowIso,
        },
      ],
    };

    // 1. Persist to dedicated Supabase support tables first so zero messages are lost
    const saved = await upsertSupportThreadToTable({
      thread,
      source: "public_contact",
      newMessages: thread.messages,
    });

    // 2. Send inbox alert + visitor confirmation email in parallel (non-blocking if saved)
    const [inboxSent] = await Promise.all([
      notifySupportInboxByEmail({
        ticketId,
        companyName: companyLabel,
        userName: name,
        userEmail: email,
        topic,
        subject: topic,
        priority: "normal",
        kind: "ticket",
        message,
      }),
      sendPublicContactConfirmationEmail({
        ticketId,
        toEmail: email,
        toName: name,
        topic,
      }),
    ]);

    if (!saved.ok && !inboxSent) {
      return NextResponse.json(
        { ok: false, error: "Could not deliver your message right now. Please try again or email support@saastaxcalc.com." },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      delivered: true,
      savedToInbox: saved.ok,
      ticketId,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unexpected error while sending your message. Please try again." },
      { status: 500 }
    );
  }
}
