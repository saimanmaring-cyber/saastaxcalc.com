import crypto from "crypto";
import { after, NextResponse } from "next/server";
import {
  SUPPORT_ATTACHMENT_MAX_BYTES,
  SUPPORT_ATTACHMENTS_MAX_COUNT,
  SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES,
  sniffUploadMime,
} from "@/lib/ecm/ecmUploadLimits";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { getSupabaseServiceConfig, invalidateOrgContextByOrgId } from "@/lib/ecm/ecmServerOrg";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import {
  AdminSupportThreadItem,
  normalizeSupportPriority,
  normalizeSupportStatus,
  readSupportThreadsFromBranding,
  SupportAttachment,
  SupportChatMessage,
  SupportThreadState,
  upsertSupportThread,
} from "@/lib/ecm/ecmSupportTypes";
import {
  hydrateSupportThreadsAttachments,
  uploadSupportAttachmentToStorage,
} from "@/lib/ecm/ecmSupportStorage";
import { sendSupportCustomerReplyEmail } from "@/lib/ecm/ecmSupportEmail";
import {
  findSupportThreadByTicketId,
  listAllAdminSupportThreadsFromTable,
  PUBLIC_CONTACT_ORG_ID,
  upsertSupportThreadToTable,
} from "@/lib/ecm/ecmSupportStore";
import {
  getSupportDeskSettings,
  saveSupportDeskAvailability,
  saveSupportQuickReplies,
  type SupportQuickReply,
} from "@/lib/ecm/ecmSupportSettings";
import { requireSupportDeskFounder } from "@/lib/admin/supportDeskAuth";
import { buildBulkPartialWarning, runInControlledBatches } from "@/lib/admin/founderBatch";
import { enforceFounderWriteRateLimit } from "@/lib/admin/founderRateLimit";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function fetchJson<T>(url: string, headers: Record<string, string>): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const auth = await requireSupportDeskFounder(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json(
      { ok: false, error: "Support database credentials are missing." },
      { status: 500 }
    );
  }

  const [tableRes, deskSettings] = await Promise.all([
    listAllAdminSupportThreadsFromTable(),
    getSupportDeskSettings(),
  ]);

  let allThreads: AdminSupportThreadItem[] = [];
  if (tableRes.ok) {
    allThreads = tableRes.threads;
  } else {
    const orgRows = await fetchJson<Array<Record<string, unknown>>>(
      `${cfg.supabaseUrl}/rest/v1/ecm_organizations?select=id,company_name,reply_to_email,plan_tier,subscription_status,branding&order=created_at.desc&limit=500`,
      cfg.headers
    );
    for (const org of Array.isArray(orgRows) ? orgRows : []) {
      const branding =
        org.branding && typeof org.branding === "object"
          ? (org.branding as Record<string, unknown>)
          : {};
      const list = readSupportThreadsFromBranding(branding);
      for (const item of list) {
        allThreads.push({
          ...item,
          orgId: String(org.id || item.orgId || ""),
          companyName: String(org.company_name || item.companyName || "Workspace"),
          planTier: String(org.plan_tier || "starter"),
          subscriptionStatus: String(org.subscription_status || "trialing"),
        });
      }
    }
  }

  const hydratedThreads = await hydrateSupportThreadsAttachments(allThreads);
  hydratedThreads.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const unreadCount = hydratedThreads.reduce((sum, t) => sum + (t.unreadByAdmin || 0), 0);
  const ratedThreads = hydratedThreads.filter(
    (t) => typeof t.rating === "number" && t.rating >= 1
  );
  const avgRating =
    ratedThreads.length > 0
      ? Math.round(
          (ratedThreads.reduce((sum, t) => sum + (t.rating || 0), 0) / ratedThreads.length) * 10
        ) / 10
      : null;

  const inboundEmailConfigured = Boolean(
    (process.env.SUPPORT_INBOUND_WEBHOOK_SECRET || process.env.CRON_SECRET || "").trim()
  );

  return NextResponse.json(
    {
      ok: true,
      founderEmail: auth.email,
      threads: hydratedThreads,
      unreadCount,
      reviewCount: ratedThreads.length,
      avgRating,
      availability: deskSettings.availability,
      quickReplies: deskSettings.quickReplies,
      inboundEmailConfigured,
      serverTime: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }

  const auth = await requireSupportDeskFounder(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request body." }, { status: 400 });
  }

  const action = String(body.action || "");
  const rateLimit = await enforceFounderWriteRateLimit(req, action);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: `Too many support desk actions in a short time. Please wait ${rateLimit.retryAfterSec} seconds and try again.`,
      },
      { status: 429, headers: { "Retry-After": String(rateLimit.retryAfterSec) } }
    );
  }

  // 1. Update Online / Away status
  if (action === "set_availability") {
    const isOnline = Boolean(body.isOnline);
    const statusNote = typeof body.statusNote === "string" ? body.statusNote : undefined;
    const saved = await saveSupportDeskAvailability({ isOnline, statusNote });
    return NextResponse.json({
      ok: true,
      availability: saved.availability,
    });
  }

  // 2. Save custom quick-reply templates
  if (action === "save_quick_replies") {
    const incoming = Array.isArray(body.quickReplies)
      ? (body.quickReplies as SupportQuickReply[])
      : [];
    const saved = await saveSupportQuickReplies(incoming);
    return NextResponse.json({
      ok: true,
      quickReplies: saved.quickReplies,
    });
  }

  // 2b. Bulk support actions (mark resolved or mark read across multiple conversations)
  if (action === "bulk_support_action") {
    const cfg = getSupabaseServiceConfig();
    if (!cfg) {
      return NextResponse.json(
        { ok: false, error: "Support database credentials are missing." },
        { status: 500 }
      );
    }
    const rawItems = Array.isArray(body.items) ? (body.items as Array<Record<string, unknown>>) : [];
    const bulkOp = String(body.bulkOp || "").trim();
    const seenKeys = new Set<string>();
    const items: Array<{ orgId: string; ticketId: string }> = [];
    for (const i of rawItems) {
      const orgId = String(i.orgId || "").trim();
      const ticketId = String(i.ticketId || "").trim();
      const key = `${orgId}:${ticketId}`;
      if (!orgId || !ticketId || seenKeys.has(key)) continue;
      seenKeys.add(key);
      items.push({ orgId, ticketId });
      if (items.length >= 50) break;
    }

    if (items.length === 0 || (bulkOp !== "mark_resolved" && bulkOp !== "mark_read")) {
      return NextResponse.json({ ok: false, error: "Select at least one conversation." }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const touchedOrgs = new Set<string>();

    const batch = await runInControlledBatches(
      items,
      async (item) => {
        const isPublic = item.orgId === PUBLIC_CONTACT_ORG_ID;
        const found = await findSupportThreadByTicketId(item.ticketId);
        const baseThread = found.ok ? found.thread : null;
        if (!baseThread) {
          return { ok: false, error: `Conversation ${item.ticketId} not found.` };
        }

        const updated: SupportThreadState =
          bulkOp === "mark_read"
            ? { ...baseThread, unreadByAdmin: 0 }
            : {
                ...baseThread,
                status: "resolved",
                unreadByAdmin: 0,
                closedAt: nowIso,
                updatedAt: nowIso,
              };

        if (isPublic) {
          const saved = await upsertSupportThreadToTable({
            thread: updated,
            source: "public_contact",
            newMessages: updated.messages,
          });
          return saved.ok
            ? { ok: true, value: item.ticketId }
            : { ok: false, error: `Could not update ${item.ticketId}` };
        }

        await atomicPatchOrgBranding({
          supabaseUrl: cfg.supabaseUrl,
          serviceKey: cfg.serviceKey,
          orgId: item.orgId,
          mutate: (cur) => {
            const freshList = readSupportThreadsFromBranding(cur);
            const curTarget = freshList.find((t) => t.ticketId === item.ticketId);
            if (!curTarget) return cur;
            const nextT =
              bulkOp === "mark_read"
                ? { ...curTarget, unreadByAdmin: 0 }
                : { ...curTarget, status: "resolved" as const, unreadByAdmin: 0, closedAt: nowIso, updatedAt: nowIso };
            cur._supportThread = nextT;
            cur._supportTickets = upsertSupportThread(freshList, nextT);
            return cur;
          },
        }).catch(() => {});
        const saved = await upsertSupportThreadToTable({
          thread: updated,
          source: "workspace",
          newMessages: updated.messages,
        });
        if (!saved.ok) {
          return { ok: false, error: `Could not update ${item.ticketId}` };
        }
        touchedOrgs.add(item.orgId);
        return { ok: true, value: item.ticketId };
      },
      { concurrency: 6 }
    );

    await runInControlledBatches(
      Array.from(touchedOrgs),
      async (oid) => {
        await Promise.all([
          invalidateOrgContextByOrgId(oid),
          invalidateWorkspaceLoadCacheNow(oid),
        ]);
        return { ok: true, value: oid };
      },
      { concurrency: 6 }
    );

    const updatedCount = batch.succeededCount;
    const failedCount = batch.failedCount;
    if (updatedCount === 0 && failedCount > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not update any of the selected conversations.",
          updatedCount: 0,
          failedCount,
          totalCount: batch.totalCount,
        },
        { status: 500 }
      );
    }

    const warning = buildBulkPartialWarning({
      succeededCount: updatedCount,
      failedCount,
      totalCount: batch.totalCount,
      verb: bulkOp === "mark_resolved" ? "Resolved" : "Marked read",
      itemPlural: "conversations",
    });

    return NextResponse.json({
      ok: true,
      updatedCount,
      failedCount,
      totalCount: batch.totalCount,
      ...(warning ? { warning } : {}),
    });
  }

  // 3. Thread actions: reply, status/priority update, mark read
  if (
    action === "reply_support" ||
    action === "update_support_status" ||
    action === "mark_support_read"
  ) {
    const cfg = getSupabaseServiceConfig();
    if (!cfg) {
      return NextResponse.json(
        { ok: false, error: "Support database credentials are missing." },
        { status: 500 }
      );
    }

    const orgId = String(body.orgId || "").trim();
    const ticketId = String(body.ticketId || "").trim();
    if (!orgId || !ticketId) {
      return NextResponse.json(
        { ok: false, error: "Conversation identifier is missing." },
        { status: 400 }
      );
    }

    const isPublicContact = orgId === PUBLIC_CONTACT_ORG_ID;
    let initialTarget: SupportThreadState | undefined;

    if (isPublicContact) {
      const found = await findSupportThreadByTicketId(ticketId);
      if (!found.ok || !found.thread) {
        return NextResponse.json(
          { ok: false, error: "Support conversation not found." },
          { status: 404 }
        );
      }
      initialTarget = found.thread;
    } else {
      const orgRows = await fetchJson<Array<Record<string, unknown>>>(
        `${cfg.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgId)}&select=id,company_name,reply_to_email,plan_tier,subscription_status,branding&limit=1`,
        cfg.headers
      );
      const org = orgRows?.[0];
      if (!org) {
        return NextResponse.json({ ok: false, error: "Workspace not found." }, { status: 404 });
      }
      const branding =
        org.branding && typeof org.branding === "object"
          ? { ...(org.branding as Record<string, unknown>) }
          : {};
      const list = readSupportThreadsFromBranding(branding);
      initialTarget = list.find((t) => t.ticketId === ticketId);
      if (!initialTarget) {
        const fromTable = await findSupportThreadByTicketId(ticketId);
        if (fromTable.ok && fromTable.thread && fromTable.thread.orgId === orgId) {
          initialTarget = fromTable.thread;
        }
      }
      if (!initialTarget) {
        return NextResponse.json(
          { ok: false, error: "Support conversation not found." },
          { status: 404 }
        );
      }
    }

    const nowIso = new Date().toISOString();
    let replyMsg: SupportChatMessage | null = null;
    const statusSysMsgId = `sys_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;

    if (action === "reply_support") {
      const cleanText = String(body.message || "").trim().slice(0, 4000);
      const rawAtts = Array.isArray(body.attachments)
        ? (body.attachments as Array<Record<string, unknown>>)
        : [];
      const attachments: SupportAttachment[] = [];
      const checkedAttachments: Array<{ fileName: string; mimeType: string; buf: Buffer }> = [];
      let attachmentBytesTotal = 0;

      if (rawAtts.length > SUPPORT_ATTACHMENTS_MAX_COUNT) {
        return NextResponse.json(
          { ok: false, error: `You can attach up to ${SUPPORT_ATTACHMENTS_MAX_COUNT} files per reply.` },
          { status: 400 }
        );
      }

      for (const a of rawAtts) {
        const rawDataUrl = typeof a?.dataUrl === "string" ? a.dataUrl.trim() : "";
        if (!rawDataUrl) continue;
        const m = /^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(rawDataUrl);
        if (!m) {
          return NextResponse.json(
            { ok: false, error: "Only PDF, PNG, JPEG, or WebP files can be attached." },
            { status: 400 }
          );
        }
        const buf = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
        if (buf.length === 0 || buf.length > SUPPORT_ATTACHMENT_MAX_BYTES) {
          return NextResponse.json(
            { ok: false, error: "Each file must be 3 MB or smaller." },
            { status: 413 }
          );
        }
        attachmentBytesTotal += buf.length;
        if (attachmentBytesTotal > SUPPORT_ATTACHMENTS_TOTAL_MAX_BYTES) {
          return NextResponse.json(
            { ok: false, error: "Total attachments on one reply must be 3 MB or smaller." },
            { status: 413 }
          );
        }
        const detectedMime = sniffUploadMime(buf);
        if (!detectedMime) {
          return NextResponse.json(
            { ok: false, error: "Only PDF, PNG, JPEG, or WebP files can be attached." },
            { status: 415 }
          );
        }
        const cleanAttName = String(a.fileName || "attachment")
          .replace(/[^\w.\- ()]/g, "_")
          .slice(0, 120);
        checkedAttachments.push({ fileName: cleanAttName, mimeType: detectedMime, buf });
      }

      for (const checked of checkedAttachments) {
        const storagePath = await uploadSupportAttachmentToStorage(
          orgId,
          checked.fileName,
          checked.mimeType,
          checked.buf
        );
        attachments.push({
          id: `att_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
          fileName: checked.fileName,
          mimeType: checked.mimeType,
          sizeBytes: checked.buf.length,
          dataUrl: storagePath ? "" : `data:${checked.mimeType};base64,${checked.buf.toString("base64")}`,
          ...(storagePath ? { storagePath } : {}),
        });
      }

      if (!cleanText && attachments.length === 0) {
        return NextResponse.json(
          { ok: false, error: "Enter a reply or attach a file." },
          { status: 400 }
        );
      }

      replyMsg = {
        id: `msg_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        sender: "support",
        senderName:
          String(body.agentName || process.env.SUPPORT_AGENT_NAME || "SaaSTaxCalc Support").trim() ||
          "SaaSTaxCalc Support",
        text: cleanText || `Attached ${attachments.map((a) => a.fileName).join(", ")}`,
        ...(attachments.length > 0 ? { attachments } : {}),
        createdAt: nowIso,
      };
    }

    let finalUpdated: SupportThreadState = initialTarget;
    let notFound = false;

    const applyThreadAction = (curTarget: SupportThreadState): SupportThreadState => {
      if (action === "mark_support_read") {
        return { ...curTarget, unreadByAdmin: 0 };
      }
      if (action === "update_support_status") {
        const nextStatus = body.status ? normalizeSupportStatus(body.status) : curTarget.status;
        const nextPriority = body.priority
          ? normalizeSupportPriority(body.priority)
          : curTarget.priority;
        const statusChanged = nextStatus !== curTarget.status;
        const statusMsg: SupportChatMessage = {
          id: statusSysMsgId,
          sender: "system",
          senderName: "System",
          text: `Status updated to ${nextStatus.charAt(0).toUpperCase() + nextStatus.slice(1)}.`,
          createdAt: nowIso,
        };
        const nextMsgs =
          statusChanged && !curTarget.messages.some((m) => m.id === statusSysMsgId)
            ? [...curTarget.messages, statusMsg].slice(-100)
            : curTarget.messages;
        return {
          ...curTarget,
          status: nextStatus,
          priority: nextPriority,
          unreadByAdmin: 0,
          closedAt: nextStatus === "resolved" ? nowIso : undefined,
          updatedAt: nowIso,
          messages: nextMsgs,
        };
      }
      if (action === "reply_support" && replyMsg) {
        const nextStatus = body.status
          ? normalizeSupportStatus(body.status)
          : curTarget.status === "resolved"
          ? "open"
          : curTarget.status;
        const nextMsgs = curTarget.messages.some((m) => m.id === replyMsg!.id)
          ? curTarget.messages
          : [...curTarget.messages, replyMsg].slice(-100);
        return {
          ...curTarget,
          status: nextStatus,
          closedAt: nextStatus === "resolved" ? nowIso : undefined,
          unreadByAdmin: 0,
          unreadByUser: (curTarget.unreadByUser || 0) + 1,
          updatedAt: nowIso,
          messages: nextMsgs,
        };
      }
      return curTarget;
    };

    if (isPublicContact) {
      finalUpdated = applyThreadAction(initialTarget);
      const saved = await upsertSupportThreadToTable({
        thread: finalUpdated,
        source: "public_contact",
        newMessages: finalUpdated.messages,
        ...(action === "reply_support" ? { firstResponseAt: nowIso } : {}),
      });
      if (!saved.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not save support update." },
          { status: 500 }
        );
      }
    } else {
      const patchRes = await atomicPatchOrgBranding({
        supabaseUrl: cfg.supabaseUrl,
        serviceKey: cfg.serviceKey,
        orgId,
        mutate: (cur) => {
          notFound = false;
          const freshList = readSupportThreadsFromBranding(cur);
          const curTarget = freshList.find((t) => t.ticketId === ticketId);
          if (!curTarget) {
            notFound = true;
            return null;
          }
          const nextThread = applyThreadAction(curTarget);
          finalUpdated = nextThread;
          cur._supportThread = nextThread;
          cur._supportTickets = upsertSupportThread(freshList, nextThread);
          return cur;
        },
      });
      if (notFound) {
        finalUpdated = applyThreadAction(initialTarget);
        const saved = await upsertSupportThreadToTable({
          thread: finalUpdated,
          source: "workspace",
          newMessages: finalUpdated.messages,
          ...(action === "reply_support" ? { firstResponseAt: nowIso } : {}),
        });
        if (!saved.ok) {
          return NextResponse.json(
            { ok: false, error: "Support conversation not found." },
            { status: 404 }
          );
        }
      } else if (!patchRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not save support update." },
          { status: 500 }
        );
      } else {
        await upsertSupportThreadToTable({
          thread: finalUpdated,
          source: "workspace",
          newMessages: finalUpdated.messages,
          ...(action === "reply_support" ? { firstResponseAt: nowIso } : {}),
        });
      }
      void invalidateOrgContextByOrgId(orgId);
      void invalidateWorkspaceLoadCacheNow(orgId);
    }

    const customerEmailed = Boolean(
      action === "reply_support" &&
        replyMsg &&
        finalUpdated.userEmail &&
        finalUpdated.kind !== "live_chat"
    );
    if (customerEmailed && replyMsg) {
      after(async () => {
        await sendSupportCustomerReplyEmail({
          ticketId: finalUpdated.ticketId,
          toEmail: finalUpdated.userEmail,
          toName: finalUpdated.userName,
          subject: finalUpdated.subject,
          agentName: replyMsg.senderName,
          replyText: replyMsg.text,
          isPublicContact,
        });
      });
    }

    const [hydratedUpdated] = await hydrateSupportThreadsAttachments([finalUpdated]);
    return NextResponse.json({
      ok: true,
      customerEmailed,
      thread: hydratedUpdated || finalUpdated,
    });
  }

  return NextResponse.json({ ok: false, error: "Unknown support desk action." }, { status: 400 });
}
