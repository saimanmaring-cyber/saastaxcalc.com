import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { NextResponse } from "next/server";
import {
  applyClearSessionCookies,
  buildAuthFlagCookieHeader,
  getSessionFromRequest,
} from "@/lib/ecm/ecmServerAuth";
import {
  getOrgOwnerEmail,
  getSupabaseServiceConfig,
  resolveMemberOrgContext,
} from "@/lib/ecm/ecmServerOrg";
import { redisGetJson, scheduleRedisSetJson } from "@/lib/ecm/ecmRedisCache";

export async function GET(req: Request) {
  const session = getSessionFromRequest(req);
  if (!session?.email) {
    const res = NextResponse.json({
      ok: true,
      authenticated: false,
      email: null,
    });
    applyClearSessionCookies(res.headers);
    return res;
  }

  const cfg = getSupabaseServiceConfig();
  if (!cfg) {
    return NextResponse.json(
      {
        ok: false,
        authenticated: false,
        email: null,
        error: "Authentication service temporarily unavailable.",
      },
      { status: 503 }
    );
  }

  const ctx = await resolveMemberOrgContext(session.email, { sessionIat: session.iat });
  if (!ctx) {
    const res = NextResponse.json({
      ok: true,
      authenticated: false,
      deleted: true,
      email: null,
    });
    applyClearSessionCookies(res.headers);
    return res;
  }

  // Verify the linked Supabase Auth user was not deleted (cached briefly in Redis + bounded timeout so session checks stay fast)
  const authUserId = ctx.member ? ctx.member.user_id : ctx.org.owner_user_id;
  if (authUserId) {
    const authCacheKey = `ecm:authuser:v1:${authUserId}`;
    const cachedAuth = await redisGetJson<{ exists: boolean }>(authCacheKey);
    if (!cachedAuth?.exists) {
      try {
        const authRes = await fetch(
          `${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(authUserId)}`,
          { headers: cfg.headers, cache: "no-store", signal: AbortSignal.timeout(2500) }
        );
        if (authRes.status === 404) {
          const res = NextResponse.json({
            ok: true,
            authenticated: false,
            deleted: true,
            email: null,
          });
          applyClearSessionCookies(res.headers);
          return res;
        }
        if (authRes.ok) {
          scheduleRedisSetJson(authCacheKey, { exists: true }, 120);
        }
      } catch {
        // Ignore transient network/timeout errors
      }
    }
  }

  const res = NextResponse.json(
    {
      ok: true,
      authenticated: true,
      email: session.email,
      orgId: ctx.org.id,
      orgEmail: getOrgOwnerEmail(ctx.org),
      companyName: ctx.org.company_name || "",
      role: ctx.role,
      isOrgOwner: ctx.isOrgOwner,
      memberId: ctx.member?.id || `mem_owner_${ctx.org.id}`,
      memberName: ctx.memberName,
      perms: ctx.perms,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
  res.headers.append("Set-Cookie", buildAuthFlagCookieHeader(session.rememberMe));
  return res;
}

export async function POST() {
  // Passwordless session minting is disabled. Users must authenticate via /api/ecm/auth/.
  return NextResponse.json(
    { ok: false, error: "Direct session creation is disabled. Please sign in with your email and password." },
    { status: 403 }
  );
}

export async function DELETE(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    // Another site must not be able to sign the visitor out
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true });
  applyClearSessionCookies(res.headers);
  return res;
}
