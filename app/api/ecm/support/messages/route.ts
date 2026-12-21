import {
  SUPPORT_ATTACHMENT_MAX_BYTES,
  SUPPORT_ATTACHMENTS_MAX_COUNT,
  SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES,
} from "@/lib/ecm/ecmUploadLimits";
import crypto from "crypto";
import { after, NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { checkRateLimitDistributed, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import {
  getSupabaseServiceConfig,
  invalidateOrgContextByOrgId,
  resolveMemberOrgContext,
} from "@/lib/ecm/ecmServerOrg";
import {
  normalizeSupportKind,
  normalizeSupportPriority,
  readSupportThreadsFromBranding,
  SupportAttachment,
  SupportChatMessage,
  SupportKind,
  SupportPriority,
  SupportThreadState,
  upsertSupportThread,
} from "@/lib/ecm/ecmSupportTypes";
import {
  hydrateSupportThreadsAttachments,
  uploadSupportAttachmentToStorage,
} from "@/lib/ecm/ecmSupportStorage";
import { notifySupportInboxByEmail } from "@/lib/ecm/ecmSupportEmail";
import {
  listOrgSupportThreadsFromTable,
  upsertSupportThreadToTable,
} from "@/lib/ecm/ecmSupportStore";
import {
  buildCustomerSupportStatus,
  getSupportDeskSettings,
} from "@/lib/ecm/ecmSupportSettings";
import { azureChatReply } from "@/lib/ecm/ecmAzureChat";

function cleanEnv(val?: string | null): string {
  return (val || "").replace(/^["']|["']$/g, "").trim();
}

function detectAllowedAttachmentMime(bytes: Buffer): string | null {
  if (bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
    return "application/pdf";
  }
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "image/png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

async function sanitizeIncomingAttachments(raw: unknown, orgId: string): Promise<SupportAttachment[]> {
  if (!Array.isArray(raw)) return [];
  const out: SupportAttachment[] = [];
  let totalBytes = 0;
  for (const item of raw.slice(0, SUPPORT_ATTACHMENTS_MAX_COUNT)) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const dataUrl = typeof obj.dataUrl === "string" ? obj.dataUrl.trim() : "";
    const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) continue;
    const buf = Buffer.from(match[2], "base64");
    if (buf.length === 0 || buf.length > SUPPORT_ATTACHMENT_MAX_BYTES) continue;
    const detected = detectAllowedAttachmentMime(buf);
    if (!detected) continue;
    if (totalBytes + buf.length > SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES) break;
    totalBytes += buf.length;
    const fileName =
      typeof obj.fileName === "string" && obj.fileName.trim()
        ? obj.fileName.trim().slice(0, 120)
        : detected === "application/pdf"
        ? "document.pdf"
        : "attachment.png";
    const storagePath = await uploadSupportAttachmentToStorage(orgId, fileName, detected, buf);
    out.push({
      id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fileName,
      mimeType: detected,
      sizeBytes: buf.length,
      dataUrl: storagePath ? "" : `data:${detected};base64,${match[2]}`,
      ...(storagePath ? { storagePath } : {}),
    });
  }
  return out;
}

async function fetchFreshOrgBranding(orgId: string): Promise<Record<string, unknown> | null> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return null;
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=branding&limit=1`,
    { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(6000) }
  );
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => [])) as Array<{ branding?: Record<string, unknown> | null }>;
  const b = rows[0]?.branding;
  return b && typeof b === "object" ? { ...b } : {};
}

async function mutateSupportBranding(params: {
  orgId: string;
  agentName: string;
  mutateThreads: (
    threads: SupportThreadState[]
  ) => { nextThreads: SupportThreadState[]; selected: SupportThreadState | null } | null;
}): Promise<{ ok: boolean; threads: SupportThreadState[]; selected: SupportThreadState | null; notFound?: boolean }> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return { ok: false, threads: [], selected: null };
  let selectedResult: SupportThreadState | null = null;
  let threadsResult: SupportThreadState[] = [];
  let notFound = false;

  // Re-read and merge on every CAS attempt so concurrent user/admin messages never overwrite each other
  const res = await atomicPatchOrgBranding({
    supabaseUrl: cfg.supabaseUrl,
    serviceKey: cfg.serviceKey,
    orgId: params.orgId,
    mutate: (cur) => {
      notFound = false;
      const freshThreads = readSupportThreadsFromBranding(cur, params.agentName);
      const outcome = params.mutateThreads(freshThreads);
      if (!outcome) {
        notFound = true;
        threadsResult = freshThreads;
        selectedResult = null;
        return null;
      }
      threadsResult = outcome.nextThreads;
      selectedResult = outcome.selected;
      cur._supportTickets = outcome.nextThreads;
      if (outcome.selected) {
        cur._supportThread = outcome.selected;
      }
      return cur;
    },
  });

  const threadToSync = selectedResult as SupportThreadState | null;
  if (res.ok && !notFound) {
    if (threadToSync) {
      await upsertSupportThreadToTable({
        thread: threadToSync,
        source: "workspace",
        newMessages: threadToSync.messages,
      });
    }
    void invalidateOrgContextByOrgId(params.orgId);
    void invalidateWorkspaceLoadCacheNow(params.orgId);
  }
  return {
    ok: res.ok && !notFound,
    threads: threadsResult,
    selected: selectedResult,
    notFound,
  };
}

async function buildHydratedPostResponse(
  threads: SupportThreadState[],
  selectedTicketId?: string,
  extra: Record<string, unknown> = {},
  fallbackLiveChatToSelected = false
) {
  const hydratedAll = await hydrateSupportThreadsAttachments(threads);
  const hydratedSelected = selectedTicketId
    ? hydratedAll.find((t) => t.ticketId === selectedTicketId) || null
    : null;
  const liveChat =
    hydratedAll.find((t) => t.kind === "live_chat" && t.status !== "resolved") ||
    (fallbackLiveChatToSelected
      ? hydratedSelected
      : hydratedAll.find((t) => t.kind === "live_chat")) ||
    null;
  return NextResponse.json({
    ok: true,
    supportMode: "built_in",
    ...extra,
    thread: hydratedSelected,
    liveChat,
    tickets: hydratedAll.filter((t) => t.kind === "ticket"),
    allThreads: hydratedAll,
  });
}

function generateTicketNumber(existing: SupportThreadState[], kind: SupportKind): string {
  if (kind === "live_chat") {
    return `CHAT-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
  }
  const existingNums = existing
    .map((t) => {
      const m = /^#(\d+)$/.exec(t.ticketId);
      return m ? Number(m[1]) : 0;
    })
    .filter((n) => n > 0);
  const nextNum = existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1045 + Math.floor(Math.random() * 40);
  return `#${nextNum}`;
}

// ---- Azure OpenAI first responder for the live chat ----
const SUPPORT_AI_NAME = "SaaSTaxCalc AI";

function buildSupportAiPrompt(companyName: string): string {
  return [
    "You are the SaaSTaxCalc support assistant, answering customers in the in-app live chat.",
    "SaaSTaxCalc helps businesses collect sales-tax exemption certificates: buyers upload certificates, the workspace reviews and approves them, sends renewal reminders, and exports audit ZIPs.",
    `The customer's workspace name is ${companyName}.`,
    "Answer in plain, friendly English in one to three sentences unless the question needs more.",
    "Do not invent workspace data, prices, or legal tax advice. If you are unsure, say a human teammate will follow up.",
  ].join(" ");
}

function isAiSupportMsg(m: SupportChatMessage): boolean {
  return m.sender === "support" && m.senderName === SUPPORT_AI_NAME;
}

// The assistant answers only while no human teammate has replied in this thread.
function humanTookOver(messages: SupportChatMessage[]): boolean {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.sender !== "support" || m.id.startsWith("sys_welcome_")) continue;
    return !isAiSupportMsg(m);
  }
  return false;
}

function toAiChatTurns(messages: SupportChatMessage[]): Array<{ role: "user" | "assistant"; content: string }> {
  const turns: Array<{ role: "user" | "assistant"; content: string }> = [];
  for (const m of messages.slice(-12)) {
    if (m.sender === "user") turns.push({ role: "user", content: m.text });
    else if (isAiSupportMsg(m)) turns.push({ role: "assistant", content: m.text });
  }
  return turns;
}

async function appendAiChatReply(params: {
  orgId: string;
  agentName: string;
  thread: SupportThreadState;
}): Promise<{ threads: SupportThreadState[]; replied: boolean }> {
  const { orgId, agentName, thread } = params;
  if (humanTookOver(thread.messages)) return { threads: [], replied: false };
  const turns = toAiChatTurns(thread.messages);
  if (!turns.some((t) => t.role === "user")) return { threads: [], replied: false };
  const replyText = await azureChatReply({
    systemPrompt: buildSupportAiPrompt(thread.companyName || "Workspace"),
    messages: turns,
  });
  if (!replyText) return { threads: [], replied: false };
  const aiMsg: SupportChatMessage = {
    id: `ai_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    sender: "support",
    senderName: SUPPORT_AI_NAME,
    text: replyText,
    createdAt: new Date().toISOString(),
  };
  const saveRes = await mutateSupportBranding({
    orgId,
    agentName,
    mutateThreads: (freshThreads) => {
      const target = freshThreads.find((t) => t.ticketId === thread.ticketId);
      if (!target) return null;
      const messages = target.messages.some((m) => m.id === aiMsg.id)
        ? target.messages
        : [...target.messages, aiMsg].slice(-100);
      const updated: SupportThreadState = { ...target, updatedAt: aiMsg.createdAt, messages };
      return { nextThreads: upsertSupportThread(freshThreads, updated), selected: updated };
    },
  });
  if (!saveRes.ok || !saveRes.selected) return { threads: [], replied: false };
  return { threads: saveRes.threads, replied: true };
}

export async function GET(req: Request) {
  const session = getSessionFromRequest(req);
  if (!session?.email) {
    return NextResponse.json({ ok: false, error: "Unauthorized — please sign in." }, { status: 401 });
  }
  const ctx = await resolveMemberOrgContext(session.email, { sessionIat: session.iat });
  if (!ctx?.org?.id) {
    return NextResponse.json({ ok: false, error: "Workspace not found." }, { status: 404 });
  }

  const agentName = cleanEnv(process.env.SUPPORT_AGENT_NAME) || "SaaSTaxCalc Support";
  const tableRes = await listOrgSupportThreadsFromTable(ctx.org.id);
  let allThreads: SupportThreadState[] = [];
  if (tableRes.ok && tableRes.threads.length > 0) {
    allThreads = tableRes.threads;
  } else {
    const branding = (await fetchFreshOrgBranding(ctx.org.id)) || {};
    allThreads = readSupportThreadsFromBranding(branding, agentName);
    if (tableRes.ok && allThreads.length > 0) {
      // Lazy backfill existing legacy threads into normalized support tables
      await Promise.all(
        allThreads.map((t) =>
          upsertSupportThreadToTable({ thread: t, source: "workspace", newMessages: t.messages })
        )
      );
    }
  }

  const url = new URL(req.url);
  const requestedTicketId = (url.searchParams.get("ticket_id") || "").trim();
  const markRead = url.searchParams.get("mark_read") === "1";

  const liveChat =
    allThreads.find((t) => t.kind === "live_chat" && t.status !== "resolved") ||
    allThreads.find((t) => t.kind === "live_chat") ||
    null;

  const tickets = allThreads.filter((t) => t.kind === "ticket");

  let selected: SupportThreadState | null = requestedTicketId
    ? allThreads.find((t) => t.ticketId === requestedTicketId) || null
    : tickets.find((t) => t.status !== "resolved") || tickets[0] || liveChat || null;

  if (markRead && ctx.role !== "viewer" && selected && selected.unreadByUser > 0) {
    const targetTicketId = selected.ticketId;
    const markRes = await mutateSupportBranding({
      orgId: ctx.org.id,
      agentName,
      mutateThreads: (freshThreads) => {
        const curTarget = freshThreads.find((t) => t.ticketId === targetTicketId);
        if (!curTarget || curTarget.unreadByUser <= 0) return null;
        const updated: SupportThreadState = { ...curTarget, unreadByUser: 0 };
        return {
          nextThreads: upsertSupportThread(freshThreads, updated),
          selected: updated,
        };
      },
    });
    if (markRes.ok && markRes.selected) {
      allThreads = markRes.threads;
      selected = markRes.selected;
    }
  }

  const [hydratedAll, deskSettings] = await Promise.all([
    hydrateSupportThreadsAttachments(allThreads),
    getSupportDeskSettings(),
  ]);
  const hydratedSelected = selected
    ? hydratedAll.find((t) => t.ticketId === selected.ticketId) || selected
    : null;

  return NextResponse.json(
    {
      ok: true,
      supportMode: "built_in",
      supportStatus: buildCustomerSupportStatus(deskSettings.availability),
      thread: hydratedSelected,
      liveChat:
        hydratedAll.find((t) => t.kind === "live_chat" && t.status !== "resolved") ||
        hydratedAll.find((t) => t.kind === "live_chat") ||
        null,
      tickets: hydratedAll.filter((t) => t.kind === "ticket"),
      allThreads: hydratedAll,
      serverTime: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }
  const session = getSessionFromRequest(req);
  if (!session?.email) {
    return NextResponse.json({ ok: false, error: "Unauthorized — please sign in." }, { status: 401 });
  }
  const ctx = await resolveMemberOrgContext(session.email, { sessionIat: session.iat });
  if (!ctx?.org?.id) {
    return NextResponse.json({ ok: false, error: "Workspace not found." }, { status: 404 });
  }
  if (ctx.role === "viewer") {
    return NextResponse.json(
      { ok: false, error: "Read-only auditors can view workspace support tickets, but cannot create, reply to, or close them." },
      { status: 403 }
    );
  }

  const limit = await checkRateLimitDistributed(`support_msg:${session.email}`, 45, 10 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many support requests right now. Please wait a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const body = (await req.json().catch(() => ({}))) as {
    action?:
      | "start_ticket"
      | "start_live_chat"
      | "send_live_chat"
      | "send"
      | "end_chat"
      | "close_ticket"
      | "reopen_ticket"
      | "submit_review";
    ticket_id?: string;
    kind?: SupportKind;
    topic?: string;
    subject?: string;
    priority?: SupportPriority;
    message?: string;
    rating?: number;
    review_comment?: string;
    image_data_url?: string;
    file_name?: string;
    attachments?: Array<{ fileName?: string; mimeType?: string; sizeBytes?: number; dataUrl?: string }>;
  };

  const agentName =
    cleanEnv(process.env.SUPPORT_AGENT_NAME) || "SaaSTaxCalc Support";
  const nowIso = new Date().toISOString();
  const action = body.action || "send";

  if (action === "end_chat" || action === "close_ticket") {
    const requestedId = (body.ticket_id || "").trim();
    const sysMsgId = `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const saveRes = await mutateSupportBranding({
      orgId: ctx.org.id,
      agentName,
      mutateThreads: (freshThreads) => {
        const target =
          (requestedId ? freshThreads.find((t) => t.ticketId === requestedId) : null) ||
          (action === "end_chat"
            ? freshThreads.find((t) => t.kind === "live_chat" && t.status !== "resolved")
            : freshThreads[0]);
        if (!target) return null;
        const closedMessage: SupportChatMessage = {
          id: sysMsgId,
          sender: "system",
          senderName: "System",
          text:
            target.kind === "live_chat"
              ? "Live chat ended. You can start a new message anytime."
              : `Ticket ${target.ticketId} marked as resolved.`,
          createdAt: nowIso,
        };
        const messages = target.messages.some((m) => m.id === sysMsgId)
          ? target.messages
          : [...target.messages, closedMessage].slice(-100);
        const closed: SupportThreadState = {
          ...target,
          status: "resolved",
          closedAt: nowIso,
          updatedAt: nowIso,
          messages,
        };
        return {
          nextThreads: upsertSupportThread(freshThreads, closed),
          selected: closed,
        };
      },
    });
    if (saveRes.notFound) {
      return NextResponse.json({ ok: false, error: "Support conversation not found." }, { status: 404 });
    }
    if (!saveRes.ok || !saveRes.selected) {
      return NextResponse.json({ ok: false, error: "Could not save conversation update. Please try again." }, { status: 500 });
    }
    return buildHydratedPostResponse(saveRes.threads, saveRes.selected.ticketId);
  }

  if (action === "reopen_ticket") {
    const requestedId = (body.ticket_id || "").trim();
    const sysMsgId = `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const saveRes = await mutateSupportBranding({
      orgId: ctx.org.id,
      agentName,
      mutateThreads: (freshThreads) => {
        const target = freshThreads.find((t) => t.ticketId === requestedId);
        if (!target) return null;
        const reopenMessage: SupportChatMessage = {
          id: sysMsgId,
          sender: "system",
          senderName: "System",
          text: `Ticket ${target.ticketId} reopened.`,
          createdAt: nowIso,
        };
        const messages = target.messages.some((m) => m.id === sysMsgId)
          ? target.messages
          : [...target.messages, reopenMessage].slice(-100);
        const reopened: SupportThreadState = {
          ...target,
          status: "open",
          closedAt: undefined,
          updatedAt: nowIso,
          messages,
        };
        return {
          nextThreads: upsertSupportThread(freshThreads, reopened),
          selected: reopened,
        };
      },
    });
    if (saveRes.notFound) {
      return NextResponse.json({ ok: false, error: "Support ticket not found." }, { status: 404 });
    }
    if (!saveRes.ok || !saveRes.selected) {
      return NextResponse.json({ ok: false, error: "Could not reopen conversation right now. Please try again." }, { status: 500 });
    }
    return buildHydratedPostResponse(saveRes.threads, saveRes.selected.ticketId);
  }

  // SUBMIT POST-CHAT / POST-TICKET STAR RATING & REVIEW
  if (action === "submit_review") {
    const requestedId = (body.ticket_id || "").trim();
    const rating = Math.round(Number(body.rating || 0));
    if (!requestedId || rating < 1 || rating > 5) {
      return NextResponse.json({ ok: false, error: "Please select a star rating from 1 to 5." }, { status: 400 });
    }
    const reviewComment = String(body.review_comment || "").trim().slice(0, 1000);
    const starsText = "★".repeat(rating) + "☆".repeat(5 - rating);
    const sysMsgId = `sys_rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const saveRes = await mutateSupportBranding({
      orgId: ctx.org.id,
      agentName,
      mutateThreads: (freshThreads) => {
        const target = freshThreads.find((t) => t.ticketId === requestedId);
        if (!target) return null;
        const reviewMsg: SupportChatMessage = {
          id: sysMsgId,
          sender: "system",
          senderName: "System",
          text: reviewComment
            ? `Customer rated this support session ${starsText} (${rating}/5): "${reviewComment}"`
            : `Customer rated this support session ${starsText} (${rating}/5).`,
          createdAt: nowIso,
        };
        const messages = target.messages.some((m) => m.id === sysMsgId)
          ? target.messages
          : [...target.messages, reviewMsg].slice(-100);
        const reviewed: SupportThreadState = {
          ...target,
          rating,
          ...(reviewComment ? { reviewComment } : {}),
          reviewedAt: nowIso,
          updatedAt: nowIso,
          messages,
        };
        return {
          nextThreads: upsertSupportThread(freshThreads, reviewed),
          selected: reviewed,
        };
      },
    });
    if (saveRes.notFound) {
      return NextResponse.json({ ok: false, error: "Conversation not found." }, { status: 404 });
    }
    if (!saveRes.ok || !saveRes.selected) {
      return NextResponse.json({ ok: false, error: "Could not save your rating right now. Please try again." }, { status: 500 });
    }
    return buildHydratedPostResponse(saveRes.threads, saveRes.selected.ticketId, {}, true);
  }

  // START A BRAND-NEW LIVE CHAT SESSION (with pre-selected issue topic + optional opening message)
  if (action === "start_live_chat") {
    const topic = String(body.topic || "General Question").trim().slice(0, 80);
    const openingText = String(body.message || "").trim().slice(0, 4000);
    const welcomeMsg: SupportChatMessage = {
      id: `sys_welcome_${Date.now() - 1}`,
      sender: "support",
      senderName: agentName,
      text: `Hi! 👋 Welcome to SaaSTaxCalc Support. You selected "${topic}" — how can we help you today?`,
      createdAt: new Date(Date.now() - 500).toISOString(),
    };
    const initialMsgs: SupportChatMessage[] = [welcomeMsg];
    if (openingText) {
      initialMsgs.push({
        id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sender: "user",
        senderName: ctx.memberName || ctx.memberEmail,
        text: openingText,
        createdAt: nowIso,
      });
    }
    const fixedChatId = `CHAT-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const newChat: SupportThreadState = {
      ticketId: fixedChatId,
      kind: "live_chat",
      topic,
      subject: `Live Chat — ${topic}`,
      priority: "normal",
      orgId: ctx.org.id,
      companyName: ctx.org.company_name || "Workspace",
      userEmail: ctx.memberEmail,
      userName: ctx.memberName || ctx.memberEmail,
      mode: "built_in",
      status: "open",
      supportAgentName: agentName,
      unreadByUser: 0,
      unreadByAdmin: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
      messages: initialMsgs,
    };
    const saveRes = await mutateSupportBranding({
      orgId: ctx.org.id,
      agentName,
      mutateThreads: (freshThreads) => ({
        nextThreads: upsertSupportThread(freshThreads, newChat),
        selected: newChat,
      }),
    });
    if (!saveRes.ok || !saveRes.selected) {
      return NextResponse.json({ ok: false, error: "Could not start live chat right now." }, { status: 500 });
    }
    const selectedChat = saveRes.selected;
    after(async () => {
      await Promise.allSettled([
        notifySupportInboxByEmail({
          ticketId: selectedChat.ticketId,
          companyName: selectedChat.companyName,
          userName: selectedChat.userName,
          userEmail: selectedChat.userEmail,
          topic,
          subject: selectedChat.subject,
          priority: "normal",
          kind: "live_chat",
          message: openingText || `Customer started a live chat about: ${topic}`,
          isReply: false,
        }),
        openingText
          ? appendAiChatReply({ orgId: ctx.org.id, agentName, thread: selectedChat })
          : Promise.resolve(),
      ]);
    });
    return buildHydratedPostResponse(saveRes.threads, selectedChat.ticketId, {
      emailedSupport: true,
    });
  }

  const cleanText = String(body.message || "").trim().slice(0, 4000);
  const legacyFileName =
    typeof body.file_name === "string" ? body.file_name.trim().slice(0, 120) : undefined;
  const legacyAsAttachment =
    typeof body.image_data_url === "string" && body.image_data_url.startsWith("data:image/")
      ? [{ fileName: legacyFileName || "attachment.png", dataUrl: body.image_data_url }]
      : [];
  const rawIncoming = [
    ...(Array.isArray(body.attachments) ? body.attachments : []),
    ...legacyAsAttachment,
  ];
  const safeAttachments = await sanitizeIncomingAttachments(rawIncoming, ctx.org.id);

  if (!cleanText && safeAttachments.length === 0) {
    return NextResponse.json(
      { ok: false, error: "Please enter a message or attach a file." },
      { status: 400 }
    );
  }

  const userMsg: SupportChatMessage = {
    id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    sender: "user",
    senderName: ctx.memberName || ctx.memberEmail,
    text:
      cleanText ||
      (safeAttachments.length > 0
        ? `Attached ${safeAttachments.map((a) => a.fileName).join(", ")}`
        : legacyFileName
        ? `Attached file: ${legacyFileName}`
        : "Attached file"),
    ...(legacyFileName ? { fileName: legacyFileName } : {}),
    ...(safeAttachments.length > 0 ? { attachments: safeAttachments } : {}),
    createdAt: nowIso,
  };

  // LIVE CHAT SEND (auto-creates or appends to the workspace's live chat thread)
  if (action === "send_live_chat") {
    let wasExistingChat = false;
    const fallbackChatId = `CHAT-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const welcomeMsg: SupportChatMessage = {
      id: `sys_welcome_${Date.now() - 1}`,
      sender: "support",
      senderName: agentName,
      text: "Hi! 👋\nWelcome to SaaSTaxCalc Support.\nHow can we help you today?",
      createdAt: new Date(Date.now() - 1000).toISOString(),
    };

    const saveRes = await mutateSupportBranding({
      orgId: ctx.org.id,
      agentName,
      mutateThreads: (freshThreads) => {
        const existingChat = freshThreads.find(
          (t) => t.kind === "live_chat" && t.status !== "resolved"
        );
        wasExistingChat = Boolean(existingChat);
        let nextChat: SupportThreadState;
        if (existingChat) {
          const messages = existingChat.messages.some((m) => m.id === userMsg.id)
            ? existingChat.messages
            : [...existingChat.messages, userMsg].slice(-100);
          nextChat = {
            ...existingChat,
            status: "open",
            closedAt: undefined,
            unreadByAdmin: (existingChat.unreadByAdmin || 0) + 1,
            updatedAt: nowIso,
            messages,
          };
        } else {
          nextChat = {
            ticketId: fallbackChatId,
            kind: "live_chat",
            topic: "Live Chat",
            subject: "Live Support Chat",
            priority: "normal",
            orgId: ctx.org.id,
            companyName: ctx.org.company_name || "Workspace",
            userEmail: ctx.memberEmail,
            userName: ctx.memberName || ctx.memberEmail,
            mode: "built_in",
            status: "open",
            supportAgentName: agentName,
            unreadByUser: 0,
            unreadByAdmin: 1,
            createdAt: nowIso,
            updatedAt: nowIso,
            messages: [welcomeMsg, userMsg],
          };
        }
        return {
          nextThreads: upsertSupportThread(freshThreads, nextChat),
          selected: nextChat,
        };
      },
    });
    if (!saveRes.ok || !saveRes.selected) {
      return NextResponse.json({ ok: false, error: "Could not send live chat message." }, { status: 500 });
    }

    const selectedChat = saveRes.selected;
    after(async () => {
      await Promise.allSettled([
        !wasExistingChat
          ? notifySupportInboxByEmail({
              ticketId: selectedChat.ticketId,
              companyName: selectedChat.companyName,
              userName: selectedChat.userName,
              userEmail: selectedChat.userEmail,
              topic: "Live Chat",
              subject: "Live Support Chat",
              priority: "normal",
              kind: "live_chat",
              message: userMsg.text,
              isReply: false,
            })
          : Promise.resolve(true),
        cleanText
          ? appendAiChatReply({ orgId: ctx.org.id, agentName, thread: selectedChat })
          : Promise.resolve(),
      ]);
    });

    return buildHydratedPostResponse(saveRes.threads, selectedChat.ticketId, {
      emailedSupport: true,
    });
  }

  // START NEW TICKET (Submit a Request)
  if (action === "start_ticket") {
    const topic = String(body.topic || "General Question").trim().slice(0, 80);
    const subject = String(body.subject || topic).trim().slice(0, 140);
    const priority = normalizeSupportPriority(body.priority);
    const kind = normalizeSupportKind(body.kind || "ticket");

    const saveRes = await mutateSupportBranding({
      orgId: ctx.org.id,
      agentName,
      mutateThreads: (freshThreads) => {
        const ticketId = generateTicketNumber(freshThreads, kind);
        const newThread: SupportThreadState = {
          ticketId,
          kind,
          topic,
          subject,
          priority,
          orgId: ctx.org.id,
          companyName: ctx.org.company_name || "Workspace",
          userEmail: ctx.memberEmail,
          userName: ctx.memberName || ctx.memberEmail,
          mode: "built_in",
          status: "open",
          supportAgentName: agentName,
          unreadByUser: 0,
          unreadByAdmin: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
          messages: [userMsg],
        };
        return {
          nextThreads: upsertSupportThread(freshThreads, newThread),
          selected: newThread,
        };
      },
    });
    if (!saveRes.ok || !saveRes.selected) {
      return NextResponse.json({ ok: false, error: "Could not save support request right now." }, { status: 500 });
    }

    const createdTicket = saveRes.selected;
    after(async () => {
      await notifySupportInboxByEmail({
        ticketId: createdTicket.ticketId,
        companyName: createdTicket.companyName,
        userName: createdTicket.userName,
        userEmail: createdTicket.userEmail,
        topic,
        subject,
        priority,
        kind,
        message: userMsg.text,
        isReply: false,
      });
    });

    return buildHydratedPostResponse(saveRes.threads, createdTicket.ticketId, {
      emailedSupport: true,
    });
  }

  // REPLY TO EXISTING TICKET OR THREAD (action === "send")
  const requestedId = (body.ticket_id || "").trim();
  const saveRes = await mutateSupportBranding({
    orgId: ctx.org.id,
    agentName,
    mutateThreads: (freshThreads) => {
      const target =
        (requestedId ? freshThreads.find((t) => t.ticketId === requestedId) : null) ||
        freshThreads.find((t) => t.status !== "resolved") ||
        freshThreads[0];
      if (!target) return null;
      const messages = target.messages.some((m) => m.id === userMsg.id)
        ? target.messages
        : [...target.messages, userMsg].slice(-100);
      const updatedThread: SupportThreadState = {
        ...target,
        status: "open",
        closedAt: undefined,
        unreadByAdmin: (target.unreadByAdmin || 0) + 1,
        updatedAt: nowIso,
        messages,
      };
      return {
        nextThreads: upsertSupportThread(freshThreads, updatedThread),
        selected: updatedThread,
      };
    },
  });
  if (saveRes.notFound) {
    return NextResponse.json(
      { ok: false, error: "No active ticket found. Please submit a new request." },
      { status: 404 }
    );
  }
  if (!saveRes.ok || !saveRes.selected) {
    return NextResponse.json({ ok: false, error: "Could not save your reply right now." }, { status: 500 });
  }

  const repliedThread = saveRes.selected;
  after(async () => {
    await notifySupportInboxByEmail({
      ticketId: repliedThread.ticketId,
      companyName: repliedThread.companyName,
      userName: repliedThread.userName,
      userEmail: repliedThread.userEmail,
      topic: repliedThread.topic || "General Question",
      subject: repliedThread.subject || repliedThread.topic || "Support Request",
      priority: repliedThread.priority,
      kind: repliedThread.kind,
      message: userMsg.text,
      isReply: true,
    });
  });

  return buildHydratedPostResponse(saveRes.threads, repliedThread.ticketId, {
    emailedSupport: true,
  });
}
