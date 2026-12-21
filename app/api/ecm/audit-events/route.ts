import { NextResponse } from "next/server";
import { redisGetJson, scheduleRedisSetJson } from "@/lib/ecm/ecmRedisCache";
import { checkRateLimitDistributed, getClientIp, getSessionFromRequest } from "@/lib/ecm/ecmServerAuth";
import { resolveRequestedOrgContext } from "@/lib/ecm/ecmServerOrg";

export const dynamic = "force-dynamic";

/**
 * Authenticated, role-gated, paginated Audit Trail archive endpoint.
 * Enables loading and exporting complete org audit history beyond the initial 250-event dashboard window.
 */
export async function GET(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimitDistributed(`ecm_audit_events:${ip}`, 60, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many requests. Please wait a moment and try again." },
        { status: 429 }
      );
    }

    const session = await getSessionFromRequest(req);
    if (!session) {
      return NextResponse.json(
        { ok: false, error: "Authentication required." },
        { status: 401 }
      );
    }

    const requestedOrgId = new URL(req.url).searchParams.get("org_id");
    const memberCtx = await resolveRequestedOrgContext(session.email, requestedOrgId, { sessionIat: session.iat });
    if (!memberCtx) {
      return NextResponse.json(
        { ok: false, error: "Workspace session not found." },
        { status: 401 }
      );
    }

    const url = new URL(req.url);
    if (!memberCtx.perms.canExportAudit) {
      return NextResponse.json(
        { ok: false, error: "Your role does not have permission to view or export the Audit Trail." },
        { status: 403 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return NextResponse.json(
        { ok: false, error: "Cloud audit archive is not configured." },
        { status: 503 }
      );
    }

    const rawOffset = Number(url.searchParams.get("offset") || "0");
    const rawLimit = Number(url.searchParams.get("limit") || "250");
    const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;
    const limit = Number.isFinite(rawLimit)
      ? Math.min(1000, Math.max(1, Math.floor(rawLimit)))
      : 250;

    // Keyset cursor mode: `before` (ISO timestamp) + optional `before_id` (UUID) —
    // returns events strictly older than (created_at, id) in (created_at DESC, id DESC) order
    // so batch-inserted events sharing the same timestamp are never skipped or duplicated.
    const beforeRaw = (url.searchParams.get("before") || "").trim();
    const beforeMs = Date.parse(beforeRaw);
    const useBefore = beforeRaw.length > 0 && Number.isFinite(beforeMs);
    const beforeIdRaw = (url.searchParams.get("before_id") || "").trim();
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const useBeforeId = useBefore && UUID_RE.test(beforeIdRaw);

    const orgId = memberCtx.org.id;
    const isFirstDefaultPage = offset === 0 && !useBefore && limit === 250;
    const archiveCacheKey = `ecm:auditarchive:v1:${orgId}`;
    if (isFirstDefaultPage) {
      const cachedArchive = await redisGetJson<Record<string, unknown>>(archiveCacheKey);
      if (cachedArchive && cachedArchive.ok === true) {
        return NextResponse.json(cachedArchive);
      }
    }

    const headers: Record<string, string> = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      ...(useBefore ? {} : { Prefer: "count=exact" }),
    };

    const query = new URLSearchParams({
      org_id: `eq.${orgId}`,
      select: "id,customer_id,actor,action,details,outcome,metadata,ip_address,user_agent,event_hash,created_at",
      order: "created_at.desc,id.desc",
      limit: String(useBefore ? limit + 1 : limit),
    });
    if (useBefore) {
      const iso = new Date(beforeMs).toISOString();
      if (useBeforeId) {
        query.set("or", `(created_at.lt.${iso},and(created_at.eq.${iso},id.lt.${beforeIdRaw}))`);
      } else {
        query.set("created_at", `lt.${iso}`);
      }
    } else {
      query.set("offset", String(offset));
    }

    const res = await fetch(
      `${supabaseUrl}/rest/v1/ecm_audit_events?${query.toString()}`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(6000) }
    );

    if (!res.ok) {
      return NextResponse.json(
        { ok: false, error: "Could not load audit trail archive." },
        { status: 502 }
      );
    }

    const rawRows = (await res.json().catch(() => [])) as Array<Record<string, unknown>>;
    const safeRows = Array.isArray(rawRows) ? rawRows : [];
    const hasMoreCursor = useBefore ? safeRows.length > limit : false;
    const slicedRows = useBefore ? safeRows.slice(0, limit) : safeRows;

    const contentRange = res.headers.get("content-range") || "";
    const totalMatch = contentRange.match(/\/(\d+)$/);
    const totalCount = totalMatch ? Number(totalMatch[1]) : offset + slicedRows.length;

    const events = slicedRows.map((a) => ({
      id: String(a.id),
      customerId: a.customer_id ? String(a.customer_id) : undefined,
      actor: String(a.actor || memberCtx.org.reply_to_email || ""),
      action: String(a.action || "ACTIVITY_LOGGED"),
      details: String(a.details || ""),
      outcome:
        a.outcome === "success" || a.outcome === "warning" || a.outcome === "failed"
          ? a.outcome
          : undefined,
      metadata:
        a.metadata && typeof a.metadata === "object" && !Array.isArray(a.metadata)
          ? (a.metadata as Record<string, unknown>)
          : undefined,
      ipAddress: a.ip_address ? String(a.ip_address) : undefined,
      userAgent: a.user_agent ? String(a.user_agent) : undefined,
      eventHash: a.event_hash ? String(a.event_hash) : undefined,
      source: "server" as const,
      createdAt: String(a.created_at || new Date().toISOString()),
    }));

    const lastEvent = events.length > 0 ? events[events.length - 1] : null;
    const hasMore = useBefore ? hasMoreCursor : offset + events.length < totalCount;

    const payload = {
      ok: true,
      events,
      offset,
      limit,
      totalCount: useBefore ? undefined : totalCount,
      hasMore,
      ...(hasMore && lastEvent
        ? { nextCursor: { before: lastEvent.createdAt, beforeId: lastEvent.id } }
        : {}),
    };
    if (isFirstDefaultPage) {
      scheduleRedisSetJson(archiveCacheKey, payload, 180);
    }
    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(
      { ok: false, error: "Unexpected error loading audit archive." },
      { status: 500 }
    );
  }
}
