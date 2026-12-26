import crypto from "crypto";

export interface SupportChatMessage {
  id: string;
  sender: "user" | "human" | "system";
  senderName?: string;
  text: string;
  imageUrl?: string;
  createdAt: string;
  telegramMessageId?: number;
}

export interface SupportThreadState {
  ticketId: string;
  status: "ai" | "human" | "resolved";
  topic?: string;
  subject?: string;
  priority?: "normal" | "urgent";
  createdAt?: string;
  resolvedAt?: string;
  humanConnected?: boolean;
  supportAgentName?: string;
  telegramTopicId?: number;
  pinnedMessageId?: number;
  userEmail: string;
  userName: string;
  companyName: string;
  planTier: string;
  subscriptionStatus: string;
  activeView?: string;
  unreadFromHuman: number;
  updatedAt: string;
  messages: SupportChatMessage[];
}

export function getTelegramSupportConfig(): {
  botToken: string;
  chatId: string;
  webhookSecret: string;
} | null {
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = (process.env.TELEGRAM_SUPPORT_CHAT_ID || "").trim();
  const webhookSecret = (process.env.TELEGRAM_WEBHOOK_SECRET || process.env.CRON_SECRET || "").trim();
  if (!botToken || !chatId) return null;
  return { botToken, chatId, webhookSecret };
}

export function escapeTelegramHtml(raw: string): string {
  return String(raw || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function generateSupportTicketId(): string {
  const num = crypto.randomInt(1000, 10000);
  return `SUP-${num}`;
}

export function isMatchingSupportChatId(incomingChatId: string, configuredChatId: string): boolean {
  const a = incomingChatId.trim();
  const b = configuredChatId.trim();
  if (!a || !b) return false;
  if (a === b) return true;
  // Normalize Telegram Web K supergroup IDs (e.g. -5682407248 vs -1005682407248)
  const strip = (s: string) => s.replace(/^-100/, "-");
  return strip(a) === strip(b);
}

export async function telegramApiCall<T = Record<string, unknown>>(
  botToken: string,
  method: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; result?: T; description?: string }> {
  const invoke = async (body: Record<string, unknown>) => {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: T;
      description?: string;
      parameters?: { migrate_to_chat_id?: number };
    };
    return {
      ok: Boolean(res.ok && data.ok),
      result: data.result,
      description: data.description,
      parameters: data.parameters,
    };
  };

  try {
    const first = await invoke(payload);
    if (first.ok) return { ok: true, result: first.result, description: first.description };

    // Auto-handle Telegram supergroup migration or missing -100 prefix from Web K URLs
    const rawChat =
      typeof payload.chat_id === "string" || typeof payload.chat_id === "number"
        ? String(payload.chat_id)
        : "";
    const migratedId = first.parameters?.migrate_to_chat_id;
    if (migratedId) {
      const retry = await invoke({ ...payload, chat_id: String(migratedId) });
      return { ok: retry.ok, result: retry.result, description: retry.description };
    }
    if (rawChat && /^-\d{7,11}$/.test(rawChat) && !rawChat.startsWith("-100")) {
      const supergroupId = `-100${rawChat.slice(1)}`;
      const retry = await invoke({ ...payload, chat_id: supergroupId });
      if (retry.ok) return { ok: true, result: retry.result, description: retry.description };
    }

    return { ok: false, result: first.result, description: first.description };
  } catch {
    return { ok: false, description: "Network error reaching Telegram API" };
  }
}

export function buildTopicTitle(companyName: string, userEmail: string, planTier: string): string {
  const tierTag =
    planTier === "firm" ? "CPA/Firm" : planTier === "growth" ? "Growth" : "Starter";
  const cleanCompany = (companyName || "Workspace").trim().slice(0, 48);
  const cleanEmail = (userEmail || "").trim().slice(0, 44);
  return `${cleanCompany} · ${cleanEmail} [${tierTag}]`.slice(0, 126);
}

export function buildPinnedCustomerCardHtml(params: {
  ticketId: string;
  companyName: string;
  userName: string;
  userEmail: string;
  planTier: string;
  subscriptionStatus: string;
  activeView?: string;
}): string {
  const tierLabel =
    params.planTier === "firm"
      ? "CPA / Firm ($149/mo)"
      : params.planTier === "growth"
        ? "Growth ($79/mo)"
        : "Starter ($29/mo)";
  return [
    `<b>📌 Customer Support Profile · [${escapeTelegramHtml(params.ticketId)}]</b>`,
    ``,
    `<b>Company:</b> ${escapeTelegramHtml(params.companyName || "Workspace")}`,
    `<b>Contact:</b> ${escapeTelegramHtml(params.userName || params.userEmail)} (${escapeTelegramHtml(params.userEmail)})`,
    `<b>Plan:</b> ${escapeTelegramHtml(tierLabel)}`,
    `<b>Status:</b> ${escapeTelegramHtml(params.subscriptionStatus || "trialing")}`,
    params.activeView ? `<b>Current Page:</b> ${escapeTelegramHtml(params.activeView)}` : "",
    ``,
    `<i>Reply directly in this thread to chat live with the customer inside their AI Mascot window.</i>`,
    `<i>Commands: /info · /resolve · /ai · /open</i>`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildPinnedCardReplyMarkup(orgId: string) {
  return {
    inline_keyboard: [
      [
        { text: "✅ Resolve Ticket", callback_data: `resolve:${orgId}` },
        { text: "🤖 Hand Back to AI", callback_data: `to_ai:${orgId}` },
      ],
    ],
  };
}

export async function ensureCustomerTelegramTopic(params: {
  botToken: string;
  chatId: string;
  orgId: string;
  thread: SupportThreadState;
}): Promise<{ topicId?: number; pinnedMessageId?: number }> {
  const { botToken, chatId, orgId, thread } = params;

  if (thread.telegramTopicId) {
    // Re-open topic quietly in case it was closed after a prior resolution
    await telegramApiCall(botToken, "reopenForumTopic", {
      chat_id: chatId,
      message_thread_id: thread.telegramTopicId,
    });
    return {
      topicId: thread.telegramTopicId,
      pinnedMessageId: thread.pinnedMessageId,
    };
  }

  // Attempt to create a dedicated Forum Topic (works in Telegram Supergroups with Topics enabled)
  const topicRes = await telegramApiCall<{ message_thread_id?: number }>(
    botToken,
    "createForumTopic",
    {
      chat_id: chatId,
      name: buildTopicTitle(thread.companyName, thread.userEmail, thread.planTier),
    }
  );

  const topicId = topicRes.ok ? topicRes.result?.message_thread_id : undefined;

  // Post and pin the customer context card at the top of the topic (or chat)
  const cardRes = await telegramApiCall<{ message_id?: number }>(botToken, "sendMessage", {
    chat_id: chatId,
    ...(topicId ? { message_thread_id: topicId } : {}),
    text: buildPinnedCustomerCardHtml({
      ticketId: thread.ticketId,
      companyName: thread.companyName,
      userName: thread.userName,
      userEmail: thread.userEmail,
      planTier: thread.planTier,
      subscriptionStatus: thread.subscriptionStatus,
      activeView: thread.activeView,
    }),
    parse_mode: "HTML",
    reply_markup: buildPinnedCardReplyMarkup(orgId),
  });

  const pinnedMessageId = cardRes.ok ? cardRes.result?.message_id : undefined;
  if (pinnedMessageId) {
    await telegramApiCall(botToken, "pinChatMessage", {
      chat_id: chatId,
      message_id: pinnedMessageId,
      disable_notification: true,
    });
  }

  return { topicId, pinnedMessageId };
}

export async function sendPhotoToTelegram(params: {
  botToken: string;
  chatId: string;
  topicId?: number;
  photoBuffer: Buffer;
  fileName?: string;
  caption?: string;
}): Promise<{ ok: boolean; messageId?: number; description?: string }> {
  const { botToken, chatId, topicId, photoBuffer, fileName, caption } = params;

  const invoke = async (targetChat: string) => {
    const fd = new FormData();
    fd.append("chat_id", targetChat);
    if (topicId) fd.append("message_thread_id", String(topicId));
    if (caption) {
      fd.append("caption", caption);
      fd.append("parse_mode", "HTML");
    }
    const blob = new Blob([new Uint8Array(photoBuffer)], { type: "image/png" });
    fd.append("photo", blob, fileName || "screenshot.png");

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
      method: "POST",
      body: fd,
      cache: "no-store",
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      result?: { message_id?: number };
      description?: string;
      parameters?: { migrate_to_chat_id?: number };
    };
    return {
      ok: Boolean(res.ok && data.ok),
      messageId: data.result?.message_id,
      description: data.description,
      parameters: data.parameters,
    };
  };

  try {
    const first = await invoke(chatId);
    if (first.ok) return { ok: true, messageId: first.messageId };
    if (first.parameters?.migrate_to_chat_id) {
      const retry = await invoke(String(first.parameters.migrate_to_chat_id));
      return { ok: retry.ok, messageId: retry.messageId, description: retry.description };
    }
    if (chatId && /^-\d{7,11}$/.test(chatId) && !chatId.startsWith("-100")) {
      const retry = await invoke(`-100${chatId.slice(1)}`);
      return { ok: retry.ok, messageId: retry.messageId, description: retry.description };
    }
    return { ok: false, description: first.description };
  } catch {
    return { ok: false, description: "Network error sending photo to Telegram" };
  }
}

export async function uploadSupportScreenshot(params: {
  supabaseUrl: string;
  serviceKey: string;
  ticketId: string;
  buffer: Buffer;
  mimeType: string;
  filenamePrefix: string;
}): Promise<string | null> {
  const { supabaseUrl, serviceKey, ticketId, buffer, mimeType, filenamePrefix } = params;
  const ext = mimeType.includes("jpeg") || mimeType.includes("jpg") ? "jpg" : "png";
  const path = `support_screenshots/${ticketId}/${filenamePrefix}_${Date.now()}.${ext}`;

  try {
    const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/ecm-certificates/${path}`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": mimeType,
        "x-upsert": "true",
      },
      body: new Uint8Array(buffer),
    });
    if (!uploadRes.ok) return null;

    const signRes = await fetch(`${supabaseUrl}/storage/v1/object/sign/ecm-certificates/${path}`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      // Short-lived link (same lifetime as other support attachments). A stored link must never
      // be a long-lived bearer credential for a private file; re-sign the path when it is needed.
      body: JSON.stringify({ expiresIn: 60 * 60 }),
    });
    if (!signRes.ok) return null;

    const signData = (await signRes.json().catch(() => null)) as { signedURL?: string } | null;
    if (!signData?.signedURL) return null;
    return `${supabaseUrl}/storage/v1${signData.signedURL}`;
  } catch {
    return null;
  }
}

export async function downloadTelegramPhotoAndStore(params: {
  botToken: string;
  fileId: string;
  supabaseUrl: string;
  serviceKey: string;
  ticketId: string;
}): Promise<string | null> {
  const { botToken, fileId, supabaseUrl, serviceKey, ticketId } = params;
  try {
    const fileInfoRes = await fetch(`https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`, {
      cache: "no-store",
    });
    const fileInfo = (await fileInfoRes.json().catch(() => null)) as {
      ok?: boolean;
      result?: { file_path?: string };
    } | null;
    if (!fileInfo?.ok || !fileInfo.result?.file_path) return null;

    const dlRes = await fetch(`https://api.telegram.org/file/bot${botToken}/${fileInfo.result.file_path}`, {
      cache: "no-store",
    });
    if (!dlRes.ok) return null;

    const arrayBuf = await dlRes.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    return await uploadSupportScreenshot({
      supabaseUrl,
      serviceKey,
      ticketId,
      buffer,
      mimeType: "image/jpeg",
      filenamePrefix: "founder",
    });
  } catch {
    return null;
  }
}
