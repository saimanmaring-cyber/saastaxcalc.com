import { getSupabaseServiceConfig } from "@/lib/ecm/ecmServerOrg";
import {
  AdminSupportThreadItem,
  normalizeSupportKind,
  normalizeSupportPriority,
  normalizeSupportStatus,
  readSupportThreadsFromBranding,
  SupportAttachment,
  SupportChatMessage,
  SupportThreadState,
} from "@/lib/ecm/ecmSupportTypes";

export const PUBLIC_CONTACT_ORG_ID = "__public__";

interface DbThreadRow {
  id: string;
  org_id: string | null;
  ticket_id: string;
  source: string;
  kind: string;
  topic: string;
  subject: string;
  priority: string;
  status: string;
  company_name: string;
  user_email: string;
  user_name: string;
  support_agent_name: string;
  unread_by_user: number;
  unread_by_admin: number;
  rating: number | null;
  review_comment: string | null;
  reviewed_at: string | null;
  first_response_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface DbMessageRow {
  id: string;
  thread_id: string;
  sender: string;
  sender_name: string;
  body: string;
  attachments: unknown;
  email_message_id: string | null;
  created_at: string;
}

function isTableMissingResponse(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  return (
    bodyText.includes("42P01") ||
    bodyText.includes("PGRST205") ||
    bodyText.includes("ecm_support_threads") && bodyText.includes("does not exist")
  );
}

function mapDbMessage(row: DbMessageRow): SupportChatMessage {
  const rawAtts = Array.isArray(row.attachments) ? (row.attachments as SupportAttachment[]) : [];
  return {
    id: row.id,
    sender: row.sender === "support" || row.sender === "system" ? row.sender : "user",
    senderName: row.sender_name || "Customer",
    text: row.body || "",
    ...(rawAtts.length > 0 ? { attachments: rawAtts } : {}),
    createdAt: row.created_at,
  };
}

function mapDbThread(row: DbThreadRow, messages: SupportChatMessage[]): SupportThreadState {
  return {
    ticketId: row.ticket_id,
    kind: normalizeSupportKind(row.kind),
    topic: row.topic || "General Question",
    subject: row.subject || row.topic || "General Question",
    priority: normalizeSupportPriority(row.priority),
    orgId: row.org_id || PUBLIC_CONTACT_ORG_ID,
    companyName: row.company_name || (row.org_id ? "Workspace" : "Public Contact"),
    userEmail: row.user_email || "",
    userName: row.user_name || "Customer",
    mode: "built_in",
    status: normalizeSupportStatus(row.status),
    supportAgentName: row.support_agent_name || "SaaSTaxCalc Support",
    unreadByUser: Number.isFinite(row.unread_by_user) ? row.unread_by_user : 0,
    unreadByAdmin: Number.isFinite(row.unread_by_admin) ? row.unread_by_admin : 0,
    ...(typeof row.rating === "number" ? { rating: row.rating } : {}),
    ...(row.review_comment ? { reviewComment: row.review_comment } : {}),
    ...(row.reviewed_at ? { reviewedAt: row.reviewed_at } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.closed_at ? { closedAt: row.closed_at } : {}),
    messages,
  };
}

async function fetchMessagesForThreadIds(
  supabaseUrl: string,
  headers: Record<string, string>,
  threadIds: string[]
): Promise<Map<string, SupportChatMessage[]>> {
  const map = new Map<string, SupportChatMessage[]>();
  if (threadIds.length === 0) return map;

  const inFilter = threadIds.map((id) => encodeURIComponent(id)).join(",");
  const res = await fetch(
    `${supabaseUrl}/rest/v1/ecm_support_messages?thread_id=in.(${inFilter})&order=created_at.asc&limit=5000`,
    { headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) return map;
  const rows = (await res.json().catch(() => [])) as DbMessageRow[];
  for (const r of Array.isArray(rows) ? rows : []) {
    const arr = map.get(r.thread_id) || [];
    arr.push(mapDbMessage(r));
    map.set(r.thread_id, arr);
  }
  return map;
}

/**
 * Lists all support threads for a single workspace org from `ecm_support_threads`.
 * Returns `tableMissing: true` if the SQL migration hasn't been applied yet so callers
 * can transparently fall back to `branding._supportTickets`.
 */
export async function listOrgSupportThreadsFromTable(
  orgId: string
): Promise<{ ok: boolean; tableMissing?: boolean; threads: SupportThreadState[]; rowIdByTicketId: Map<string, string> }> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg || !orgId) return { ok: false, threads: [], rowIdByTicketId: new Map() };

  try {
    const res = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_support_threads?org_id=eq.${encodeURIComponent(orgId)}&order=updated_at.desc&limit=100`,
      { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(7000) }
    );
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      if (isTableMissingResponse(res.status, txt)) {
        return { ok: false, tableMissing: true, threads: [], rowIdByTicketId: new Map() };
      }
      return { ok: false, threads: [], rowIdByTicketId: new Map() };
    }
    const rows = (await res.json().catch(() => [])) as DbThreadRow[];
    const rowIdByTicketId = new Map<string, string>();
    for (const r of rows) rowIdByTicketId.set(r.ticket_id, r.id);

    const msgMap = await fetchMessagesForThreadIds(
      cfg.supabaseUrl,
      cfg.headers,
      rows.map((r) => r.id)
    );
    const threads = rows.map((r) => mapDbThread(r, msgMap.get(r.id) || []));
    return { ok: true, threads, rowIdByTicketId };
  } catch {
    return { ok: false, threads: [], rowIdByTicketId: new Map() };
  }
}

/**
 * Lists all support threads (workspace + public /contact) for the Admin Support Desk.
 */
export async function listAllAdminSupportThreadsFromTable(): Promise<{
  ok: boolean;
  tableMissing?: boolean;
  threads: AdminSupportThreadItem[];
}> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return { ok: false, threads: [] };

  try {
    const [threadsRes, orgsRes] = await Promise.all([
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_support_threads?order=updated_at.desc&limit=500`,
        { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
      ),
      fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_organizations?select=id,company_name,plan_tier,subscription_status,branding&limit=500`,
        { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
      ),
    ]);

    if (!threadsRes.ok) {
      const txt = await threadsRes.text().catch(() => "");
      if (isTableMissingResponse(threadsRes.status, txt)) {
        return { ok: false, tableMissing: true, threads: [] };
      }
      return { ok: false, threads: [] };
    }

    const dbThreads = (await threadsRes.json().catch(() => [])) as DbThreadRow[];
    const orgRows = orgsRes.ok
      ? ((await orgsRes.json().catch(() => [])) as Array<Record<string, unknown>>)
      : [];

    const orgMeta = new Map<
      string,
      { companyName: string; planTier: string; subscriptionStatus: string }
    >();
    for (const o of orgRows) {
      orgMeta.set(String(o.id || ""), {
        companyName: String(o.company_name || "Workspace"),
        planTier: String(o.plan_tier || "starter"),
        subscriptionStatus: String(o.subscription_status || "trialing"),
      });
    }

    const msgMap = await fetchMessagesForThreadIds(
      cfg.supabaseUrl,
      cfg.headers,
      dbThreads.map((r) => r.id)
    );

    const seenKeys = new Set<string>();
    const items: AdminSupportThreadItem[] = dbThreads.map((r) => {
      const mapped = mapDbThread(r, msgMap.get(r.id) || []);
      seenKeys.add(`${mapped.orgId}:${mapped.ticketId}`);
      const meta = r.org_id ? orgMeta.get(r.org_id) : undefined;
      return {
        ...mapped,
        companyName: meta?.companyName || mapped.companyName,
        planTier: meta?.planTier || (r.org_id ? "starter" : "public"),
        subscriptionStatus: meta?.subscriptionStatus || (r.org_id ? "trialing" : "visitor"),
      };
    });

    // Also include any legacy threads still sitting only in branding._supportTickets
    for (const o of orgRows) {
      const orgId = String(o.id || "");
      const branding =
        o.branding && typeof o.branding === "object"
          ? (o.branding as Record<string, unknown>)
          : {};
      const legacy = readSupportThreadsFromBranding(branding);
      for (const item of legacy) {
        if (seenKeys.has(`${orgId}:${item.ticketId}`)) continue;
        items.push({
          ...item,
          orgId,
          companyName: String(o.company_name || item.companyName || "Workspace"),
          planTier: String(o.plan_tier || "starter"),
          subscriptionStatus: String(o.subscription_status || "trialing"),
        });
      }
    }

    items.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    return { ok: true, threads: items };
  } catch {
    return { ok: false, threads: [] };
  }
}

/**
 * Inserts or updates a support thread row and appends new messages idempotently.
 */
export async function upsertSupportThreadToTable(params: {
  thread: SupportThreadState;
  source?: "workspace" | "public_contact";
  newMessages?: SupportChatMessage[];
  firstResponseAt?: string;
}): Promise<{ ok: boolean; tableMissing?: boolean; threadUuid?: string }> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg) return { ok: false };

  const { thread, source = "workspace", newMessages, firstResponseAt } = params;
  const isPublic = !thread.orgId || thread.orgId === PUBLIC_CONTACT_ORG_ID;
  const orgIdValue = isPublic ? null : thread.orgId;

  try {
    // 1. Check if thread already exists
    const orgFilter = isPublic
      ? "org_id=is.null"
      : `org_id=eq.${encodeURIComponent(thread.orgId)}`;
    const findRes = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_support_threads?${orgFilter}&ticket_id=eq.${encodeURIComponent(thread.ticketId)}&select=id,first_response_at&limit=1`,
      { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(6000) }
    );
    if (!findRes.ok) {
      const txt = await findRes.text().catch(() => "");
      if (isTableMissingResponse(findRes.status, txt)) {
        return { ok: false, tableMissing: true };
      }
      return { ok: false };
    }
    const existing = (await findRes.json().catch(() => [])) as Array<{
      id: string;
      first_response_at?: string | null;
    }>;

    let threadUuid = existing[0]?.id;

    const threadPayload: Record<string, unknown> = {
      org_id: orgIdValue,
      ticket_id: thread.ticketId,
      source,
      kind: thread.kind,
      topic: thread.topic,
      subject: thread.subject,
      priority: thread.priority,
      status: thread.status,
      company_name: thread.companyName,
      user_email: thread.userEmail,
      user_name: thread.userName,
      support_agent_name: thread.supportAgentName,
      unread_by_user: thread.unreadByUser,
      unread_by_admin: thread.unreadByAdmin,
      rating: thread.rating ?? null,
      review_comment: thread.reviewComment ?? null,
      reviewed_at: thread.reviewedAt ?? null,
      closed_at: thread.closedAt ?? null,
      updated_at: thread.updatedAt,
    };

    if (firstResponseAt && !existing[0]?.first_response_at) {
      threadPayload.first_response_at = firstResponseAt;
    }

    if (threadUuid) {
      const patchRes = await fetch(
        `${cfg.supabaseUrl}/rest/v1/ecm_support_threads?id=eq.${encodeURIComponent(threadUuid)}`,
        {
          method: "PATCH",
          headers: cfg.headers,
          body: JSON.stringify(threadPayload),
          signal: AbortSignal.timeout(6000),
        }
      );
      if (!patchRes.ok) return { ok: false };
    } else {
      const insertRes = await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_support_threads?select=id`, {
        method: "POST",
        headers: { ...cfg.headers, Prefer: "return=representation" },
        body: JSON.stringify({
          ...threadPayload,
          created_at: thread.createdAt,
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (!insertRes.ok) return { ok: false };
      const inserted = (await insertRes.json().catch(() => [])) as Array<{ id: string }>;
      threadUuid = inserted[0]?.id;
    }

    if (!threadUuid) return { ok: false };

    const msgsToWrite = newMessages && newMessages.length > 0 ? newMessages : thread.messages;
    if (msgsToWrite.length > 0) {
      const rows = msgsToWrite.map((m) => ({
        id: m.id,
        thread_id: threadUuid,
        sender: m.sender,
        sender_name: m.senderName,
        body: m.text || "",
        attachments: m.attachments || [],
        created_at: m.createdAt,
      }));
      await fetch(`${cfg.supabaseUrl}/rest/v1/ecm_support_messages`, {
        method: "POST",
        headers: {
          ...cfg.headers,
          Prefer: "resolution=ignore-duplicates,return=minimal",
        },
        body: JSON.stringify(rows),
        signal: AbortSignal.timeout(6000),
      });
    }

    return { ok: true, threadUuid };
  } catch {
    return { ok: false };
  }
}

/**
 * Finds a thread by ticketId (across workspace & public_contact) for inbound email replies.
 */
export async function findSupportThreadByTicketId(ticketId: string): Promise<{
  ok: boolean;
  thread?: SupportThreadState;
  threadUuid?: string;
}> {
  const cfg = getSupabaseServiceConfig();
  if (!cfg || !ticketId) return { ok: false };
  try {
    const res = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_support_threads?ticket_id=eq.${encodeURIComponent(ticketId)}&limit=1`,
      { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(6000) }
    );
    if (!res.ok) return { ok: false };
    const rows = (await res.json().catch(() => [])) as DbThreadRow[];
    if (!rows[0]) return { ok: false };
    const msgMap = await fetchMessagesForThreadIds(cfg.supabaseUrl, cfg.headers, [rows[0].id]);
    return {
      ok: true,
      threadUuid: rows[0].id,
      thread: mapDbThread(rows[0], msgMap.get(rows[0].id) || []),
    };
  } catch {
    return { ok: false };
  }
}
