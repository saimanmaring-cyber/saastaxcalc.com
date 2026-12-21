import { describeAuditorPasscodeProblem } from "@/lib/ecm/ecmPasswordPolicy";
import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  checkRateLimitDistributed,
  getSessionFromRequest,
  hashPassword,
} from "@/lib/ecm/ecmServerAuth";
import {
  getSupabaseServiceConfig,
  invalidateOrgContextByOrgId,
  requireUnlockedOrg,
  resolveRequestedOrgContext,
} from "@/lib/ecm/ecmServerOrg";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";

export interface StoredAuditorShareLink {
  id: string;
  token: string;
  label: string;
  states: string[]; // empty = all states
  expiresAt: string;
  createdAt: string;
  createdBy: string;
  passcodeHash?: string;
  revoked: boolean;
  revokedAt?: string;
  revokedBy?: string;
  accessCount: number;
  lastAccessedAt?: string;
}

function isLinkActive(link: StoredAuditorShareLink, nowMs: number): boolean {
  return !link.revoked && Date.parse(link.expiresAt) > nowMs;
}

const STATE_CODE_RE = /^[A-Z]{2}$/;

function sanitizeLinkForClient(link: StoredAuditorShareLink, origin: string) {
  return {
    id: link.id,
    label: link.label,
    states: link.states,
    expiresAt: link.expiresAt,
    createdAt: link.createdAt,
    createdBy: link.createdBy,
    hasPasscode: Boolean(link.passcodeHash),
    revoked: Boolean(link.revoked),
    revokedAt: link.revokedAt || null,
    accessCount: typeof link.accessCount === "number" ? link.accessCount : 0,
    lastAccessedAt: link.lastAccessedAt || null,
    shareUrl: origin.includes("://app.")
      ? `${origin}/audit/${link.token}/`
      : `${origin}/exemptions/audit/${link.token}/`,
  };
}

function getBaseOrigin(req: Request): string {
  if (process.env.NODE_ENV !== "development") {
    return "https://app.saastaxcalc.com";
  }
  const host = req.headers.get("host") || "localhost:3000";
  return `http://${host}`;
}

export async function GET(req: Request) {
  const session = getSessionFromRequest(req);
  if (!session?.email) {
    return NextResponse.json({ ok: false, error: "Unauthorized — please sign in." }, { status: 401 });
  }
  const requestedOrgId = new URL(req.url).searchParams.get("org_id");
  const memberCtx = await resolveRequestedOrgContext(session.email, requestedOrgId, { sessionIat: session.iat });
  if (!memberCtx) {
    return NextResponse.json({ ok: false, error: "Session expired — please sign in again." }, { status: 401 });
  }
  if (!memberCtx.perms.canExportAudit) {
    return NextResponse.json(
      { ok: false, error: `Your role (${memberCtx.perms.label}) cannot manage auditor share links.` },
      { status: 403 }
    );
  }

  const branding =
    memberCtx.org.branding && typeof memberCtx.org.branding === "object"
      ? (memberCtx.org.branding as Record<string, unknown>)
      : {};
  const rawLinks = Array.isArray(branding._auditorShareLinks)
    ? (branding._auditorShareLinks as StoredAuditorShareLink[])
    : [];
  const origin = getBaseOrigin(req);

  return NextResponse.json(
    {
      ok: true,
      links: rawLinks
        .slice()
        .sort((a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""))
        .map((l) => sanitizeLinkForClient(l, origin)),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(req: Request) {
  const session = getSessionFromRequest(req);
  if (!session?.email) {
    return NextResponse.json({ ok: false, error: "Unauthorized — please sign in." }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    org_id?: string;
    label?: string;
    states?: string[];
    expiresInDays?: number;
    passcode?: string;
  };

  const memberCtx = await resolveRequestedOrgContext(session.email, body.org_id, { sessionIat: session.iat, skipCache: true });
  if (!memberCtx) {
    return NextResponse.json({ ok: false, error: "Session expired — please sign in again." }, { status: 401 });
  }
  if (!memberCtx.perms.canExportAudit) {
    return NextResponse.json(
      { ok: false, error: `Your role (${memberCtx.perms.label}) cannot create auditor share links.` },
      { status: 403 }
    );
  }

  const limit = await checkRateLimitDistributed(`auditor_link_create:${memberCtx.org.id}`, 15, 60 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many share links created recently. Please wait a bit." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const postLockedRes = requireUnlockedOrg(memberCtx.org);
  if (postLockedRes) return postLockedRes;

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json({ ok: false, error: "Server storage configuration is missing." }, { status: 500 });
  }

  const label = String(body.label || "State Sales Tax Audit Room").trim().slice(0, 100) || "State Sales Tax Audit Room";
  const states = Array.isArray(body.states)
    ? Array.from(
        new Set(
          body.states
            .map((s) => String(s || "").trim().toUpperCase())
            .filter((s) => STATE_CODE_RE.test(s))
        )
      )
    : [];
  const rawDays = Number(body.expiresInDays || 14);
  const expiresInDays = Number.isFinite(rawDays) ? Math.min(90, Math.max(1, Math.round(rawDays))) : 14;
  const rawPasscode = typeof body.passcode === "string" ? body.passcode.trim() : "";

  // The passcode is optional, but when one is set it has to be long enough to resist guessing.
  const passcodeProblem = rawPasscode ? describeAuditorPasscodeProblem(rawPasscode) : null;
  if (passcodeProblem) {
    return NextResponse.json({ ok: false, error: passcodeProblem }, { status: 400 });
  }

  const branding =
    memberCtx.org.branding && typeof memberCtx.org.branding === "object"
      ? { ...(memberCtx.org.branding as Record<string, unknown>) }
      : {};
  const existingLinks = Array.isArray(branding._auditorShareLinks)
    ? (branding._auditorShareLinks as StoredAuditorShareLink[])
    : [];

  const nowMs = Date.now();
  const activeCount = existingLinks.filter((l) => isLinkActive(l, nowMs)).length;
  if (activeCount >= 25) {
    return NextResponse.json(
      { ok: false, error: "Maximum of 25 active auditor share links reached. Revoke an unused link first." },
      { status: 400 }
    );
  }

  const newLink: StoredAuditorShareLink = {
    id: crypto.randomUUID(),
    token: crypto.randomBytes(32).toString("hex"),
    label,
    states,
    expiresAt: new Date(nowMs + expiresInDays * 86400 * 1000).toISOString(),
    createdAt: new Date(nowMs).toISOString(),
    createdBy: memberCtx.memberEmail,
    ...(rawPasscode ? { passcodeHash: hashPassword(rawPasscode) } : {}),
    revoked: false,
    accessCount: 0,
  };

  // Add the link to the latest stored list (not the copy read at the start of this request),
  // so a link created or revoked by a teammate at the same moment is never lost.
  let limitReached = false;
  const createRes = await atomicPatchOrgBranding({
    supabaseUrl: cfg.supabaseUrl,
    serviceKey: cfg.serviceKey,
    orgId: memberCtx.org.id,
    mutate: (cur) => {
      const links = Array.isArray(cur._auditorShareLinks) ? (cur._auditorShareLinks as StoredAuditorShareLink[]) : [];
      limitReached = links.filter((l) => isLinkActive(l, nowMs)).length >= 25;
      if (limitReached) return null;
      const combined = [newLink, ...links];
      // Storage cap of 60: prune the OLDEST expired/revoked links first and never drop an
      // active link, so a long-lived 90-day link cannot be silently killed by the cap.
      const keep: StoredAuditorShareLink[] = [];
      const inactive: StoredAuditorShareLink[] = [];
      for (const l of combined) {
        if (isLinkActive(l, nowMs)) keep.push(l);
        else inactive.push(l);
      }
      inactive.sort((a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""));
      keep.push(...inactive.slice(0, Math.max(0, 60 - keep.length)));
      cur._auditorShareLinks = keep;
      return cur;
    },
  });
  if (limitReached) {
    return NextResponse.json(
      { ok: false, error: "Maximum of 25 active auditor share links reached. Revoke an unused link first." },
      { status: 400 }
    );
  }
  if (!createRes.ok) {
    return NextResponse.json({ ok: false, error: "Could not save auditor share link." }, { status: 500 });
  }

  const scopeLabel = states.length > 0 ? states.join(", ") : "All States";
  await writeAuditEvent(cfg, {
    orgId: memberCtx.org.id,
    actor: memberCtx.memberEmail,
    action: "AUDITOR_LINK_CREATED",
    details: `Created read-only auditor link "${label}" (${scopeLabel}, expires in ${expiresInDays}d${rawPasscode ? ", passcode-protected" : ""}).`,
  });

  await Promise.all([
    invalidateOrgContextByOrgId(memberCtx.org.id),
    invalidateWorkspaceLoadCacheNow(memberCtx.org.id),
  ]);

  const origin = getBaseOrigin(req);
  return NextResponse.json({
    ok: true,
    link: sanitizeLinkForClient(newLink, origin),
  });
}

export async function DELETE(req: Request) {
  const session = getSessionFromRequest(req);
  if (!session?.email) {
    return NextResponse.json({ ok: false, error: "Unauthorized — please sign in." }, { status: 401 });
  }
  const body = (await req.json().catch(() => ({}))) as { id?: string; org_id?: string };
  const memberCtx = await resolveRequestedOrgContext(session.email, body.org_id, { sessionIat: session.iat, skipCache: true });
  if (!memberCtx) {
    return NextResponse.json({ ok: false, error: "Session expired — please sign in again." }, { status: 401 });
  }
  if (!memberCtx.perms.canExportAudit) {
    return NextResponse.json(
      { ok: false, error: `Your role (${memberCtx.perms.label}) cannot revoke auditor share links.` },
      { status: 403 }
    );
  }
  // Deliberately NOT gated on requireUnlockedOrg: revoking a share link is a security
  // control and must stay available even when the workspace is trial-expired or locked.

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json({ ok: false, error: "Server storage configuration is missing." }, { status: 500 });
  }
  const targetId = String(body.id || "").trim();
  if (!targetId) {
    return NextResponse.json({ ok: false, error: "Missing link ID." }, { status: 400 });
  }

  // Revoke on the latest stored list so the revocation cannot be undone by a concurrent write
  let revokedLabel = "";
  const revokedAtIso = new Date().toISOString();
  const revokeRes = await atomicPatchOrgBranding({
    supabaseUrl: cfg.supabaseUrl,
    serviceKey: cfg.serviceKey,
    orgId: memberCtx.org.id,
    mutate: (cur) => {
      const links = Array.isArray(cur._auditorShareLinks) ? (cur._auditorShareLinks as StoredAuditorShareLink[]) : [];
      revokedLabel = "";
      const next = links.map((l) => {
        if (l.id === targetId && !l.revoked) {
          revokedLabel = l.label || "Auditor link";
          return { ...l, revoked: true, revokedAt: revokedAtIso, revokedBy: memberCtx.memberEmail };
        }
        return l;
      });
      if (!revokedLabel) return null;
      cur._auditorShareLinks = next;
      return cur;
    },
  });
  if (!revokeRes.ok) {
    return NextResponse.json({ ok: false, error: "Could not revoke auditor link." }, { status: 500 });
  }
  if (!revokedLabel) {
    return NextResponse.json({ ok: false, error: "Active auditor link not found." }, { status: 404 });
  }

  await writeAuditEvent(cfg, {
    orgId: memberCtx.org.id,
    actor: memberCtx.memberEmail,
    action: "AUDITOR_LINK_REVOKED",
    details: `Revoked read-only auditor link "${revokedLabel}".`,
  });

  await Promise.all([
    invalidateOrgContextByOrgId(memberCtx.org.id),
    invalidateWorkspaceLoadCacheNow(memberCtx.org.id),
  ]);

  return NextResponse.json({ ok: true, id: targetId });
}
