import crypto from "crypto";
import { NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import {
  applyClearSessionCookies,
  applySessionCookies,
  checkRateLimitDistributed,
  escapeLikePattern,
  getClientIp,
  getSessionFromRequest,
  hashPassword,
  hashResetCode,
  verifyPassword,
  verifyResetCode,
} from "@/lib/ecm/ecmServerAuth";
import {
  fetchOrgTeamMembers,
  getOrgOwnerEmail,
  hashInviteToken,
  invalidateOrgContextByOrgId,
  invalidateOrgContextCache,
  normalizeRole,
  requireUnlockedOrg,
  resolveMemberOrgContext,
  resolveRequestedOrgContext,
  ServerOrgRow,
  verifyInviteToken,
} from "@/lib/ecm/ecmServerOrg";
import { atomicPatchOrgBranding, cloneBrandingMap } from "@/lib/ecm/ecmBrandingPatch";
import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import { describeNewPasswordProblem } from "@/lib/ecm/ecmPasswordPolicy";
import {
  ECM_ROLE_META,
  getEffectivePlanLimits,
  readCustomLimitsFromBranding,
} from "@/lib/ecm/ecmTypes";
import { getDefaultTrialEndIso } from "@/lib/ecm/ecmTrial";
import { buildTeamInviteUrl } from "@/lib/ecm/ecmInviteLink";
import { readOrgBillingState, stripTypedBillingColumns } from "@/lib/ecm/ecmBillingState";
import { getSupportDeskSettings } from "@/lib/ecm/ecmSupportSettings";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" };

interface AuthRequestBody {
  action:
    | "register"
    | "login"
    | "request_reset"
    | "confirm_reset"
    | "team_invite"
    | "team_resend"
    | "team_update_role"
    | "team_remove"
    | "accept_invite";
  email?: string;
  password?: string;
  new_password?: string;
  code?: string;
  full_name?: string;
  company_name?: string;
  plan_tier?: "starter" | "growth" | "firm";
  billing_interval?: "monthly" | "annual";
  remember_me?: boolean;
  name?: string;
  role?: string;
  org_id?: string;
  invite_token?: string;
}

interface OrgDbRow {
  id: string;
  owner_user_id?: string | null;
  company_name?: string;
  reply_to_email?: string;
  plan_tier?: string;
  subscription_status?: string;
  billing_interval?: string;
  current_period_end?: string | null;
  created_at?: string;
  branding?: Record<string, unknown> | null;
}

function getSupabaseConfig() {
  const cleanEnv = (v: string | undefined) =>
    (v || "").trim().replace(/^["']|["']$/g, "").trim();
  const supabaseUrl = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL).replace(/\/$/, "");
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const anonKey = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!supabaseUrl || !serviceKey) return null;
  return {
    supabaseUrl,
    serviceKey,
    anonKey: anonKey || serviceKey,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function findOrgByEmail(
  supabaseUrl: string,
  headers: Record<string, string>,
  cleanEmail: string
): Promise<OrgDbRow | null> {
  const escaped = encodeURIComponent(escapeLikePattern(cleanEmail));
  const [res, stampedRes] = await Promise.all([
    fetch(
      `${supabaseUrl}/rest/v1/ecm_organizations?reply_to_email=ilike.${escaped}&select=*&order=created_at.asc&limit=5`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(6000) }
    ).catch(() => null),
    fetch(
      `${supabaseUrl}/rest/v1/ecm_organizations?branding->>_ownerEmail=ilike.${escaped}&select=*&order=created_at.asc&limit=5`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(6000) }
    ).catch(() => null),
  ]);
  let rows: OrgDbRow[] = res?.ok ? (((await res.json().catch(() => [])) as OrgDbRow[]) || []) : [];
  if ((!Array.isArray(rows) || rows.length === 0) && stampedRes?.ok) {
    rows = ((await stampedRes.json().catch(() => [])) as OrgDbRow[]) || [];
  }
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return (
    rows.find((r) => {
      const b = r.branding && typeof r.branding === "object" ? r.branding : {};
      return b._isChildEntity !== true;
    }) || rows[0]
  );
}

async function createSupabaseAuthUser(params: {
  supabaseUrl: string;
  headers: Record<string, string>;
  email: string;
  password: string;
  fullName: string;
  companyName: string;
  planTier: string;
}): Promise<{ ok: boolean; userId?: string; alreadyExists?: boolean; weakPassword?: boolean; error?: string }> {
  const res = await fetch(`${params.supabaseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: params.headers,
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      email: params.email,
      password: params.password,
      email_confirm: true,
      user_metadata: {
        full_name: params.fullName,
        company_name: params.companyName,
        plan_tier: params.planTier,
      },
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    id?: string;
    msg?: string;
    message?: string;
    error_description?: string;
    error_code?: string;
  };
  if (res.ok && data?.id) {
    return { ok: true, userId: String(data.id) };
  }
  const msg = String(data?.msg || data?.message || data?.error_description || "");
  const errorCode = String(data?.error_code || "");
  const saysAlreadyExists =
    errorCode === "email_exists" ||
    errorCode === "user_already_exists" ||
    /already.*registered|already.*exists/i.test(msg);
  // The same status (422) is also used when the authentication service rejects the password
  // itself. That must never be reported as "this account already exists".
  if (!saysAlreadyExists && (errorCode === "weak_password" || /weak|pwned|leaked|password (should|must|cannot)/i.test(msg))) {
    return {
      ok: false,
      weakPassword: true,
      error: "That password is too weak or has appeared in a known data breach. Please choose a different one.",
    };
  }
  if (saysAlreadyExists || res.status === 422) {
    return { ok: false, alreadyExists: true, error: "An account with this email already exists. Please sign in instead." };
  }
  return { ok: false, error: msg || `Could not create user account (${res.status}).` };
}

async function verifySupabaseAuthPassword(params: {
  supabaseUrl: string;
  anonKey: string;
  email: string;
  password: string;
}): Promise<{ ok: boolean; userId?: string }> {
  const res = await fetch(`${params.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: params.anonKey,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      email: params.email,
      password: params.password,
    }),
  });
  if (!res.ok) return { ok: false };
  const data = (await res.json().catch(() => ({}))) as { user?: { id?: string } };
  return { ok: Boolean(data?.user?.id), userId: data?.user?.id };
}

async function checkSupabaseAuthUserExists(
  supabaseUrl: string,
  headers: Record<string, string>,
  userId: string
): Promise<boolean> {
  const res = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  return res.ok;
}

async function findSupabaseAuthUserByEmail(
  supabaseUrl: string,
  headers: Record<string, string>,
  cleanEmail: string
): Promise<string | null> {
  try {
    const res = await fetch(
      `${supabaseUrl}/auth/v1/admin/users?email=${encodeURIComponent(cleanEmail)}&per_page=10`,
      { headers, cache: "no-store", signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as {
      users?: Array<{ id?: string; email?: string }>;
    };
    const users = Array.isArray(data?.users) ? data.users : [];
    const exact = users.find(
      (u) => typeof u?.email === "string" && u.email.trim().toLowerCase() === cleanEmail && u.id
    );
    return exact?.id ? String(exact.id) : null;
  } catch {
    return null;
  }
}

async function sendPasswordResetEmail(params: {
  email: string;
  userName?: string;
  companyName?: string;
  code: string;
}): Promise<{ status: "sent" | "simulated" | "failed"; error?: string }> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) return { status: "simulated" };

  const fromHeader =
    process.env.RESEND_AUTH_FROM_EMAIL ||
    "SaaSTaxCalc Account Security <auth@saastaxcalc.com>";
  const greeting = params.userName?.trim() || "there";
  const orgLabel = params.companyName?.trim() ? ` for ${params.companyName.trim()}` : "";
  const formattedCode = params.code.replace(/^(\d{3})(\d{3})$/, "$1 $2");
  const subject = `${params.code} is your SaaSTaxCalc password reset code`;

  const text = [
    `Hi ${greeting},`,
    ``,
    `Enter this 6-digit code to choose a new password for your SaaSTaxCalc workspace${orgLabel}:`,
    ``,
    `${formattedCode}`,
    ``,
    `This code expires in 15 minutes. If you didn't ask for a password reset, you can safely ignore this email.`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background:#f3f5ec;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#17231d;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #dfe6dc;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#17231d;padding:16px 22px;color:#ffffff;">
        <span style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">SaaSTaxCalc.com</span>
        <span style="color:#a7c4b3;font-size:12px;margin-left:10px;font-weight:500;">Password Reset</span>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 22px;font-size:14.5px;line-height:1.55;color:#17231d;">
        <p style="margin:0 0 12px;">Hi ${escapeHtml(greeting)},</p>
        <p style="margin:0 0 16px;">Enter this 6-digit code to choose a new password${escapeHtml(orgLabel)}:</p>
        <div style="margin:0 0 16px;padding:14px 18px;background:#f3f5ec;border:1px solid #c9d5c4;border-radius:8px;text-align:center;">
          <span style="font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;font-size:28px;font-weight:700;letter-spacing:6px;color:#17231d;">${escapeHtml(formattedCode)}</span>
        </div>
        <p style="margin:0;font-size:12.5px;color:#516058;">This code expires in <strong>15 minutes</strong>. If you didn't ask for a password reset, you can safely ignore this email.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromHeader,
        to: [params.email],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return { status: "failed", error: errData?.message || `Email error (${res.status})` };
    }
    return { status: "sent" };
  } catch (err) {
    return { status: "failed", error: (err as Error).message };
  }
}

async function sendTeamInviteEmail(params: {
  email: string;
  inviteeName: string;
  companyName: string;
  roleLabel: string;
  inviteUrl: string;
}): Promise<{ status: "sent" | "simulated" | "failed"; error?: string }> {
  const resendKey = process.env.RESEND_API_KEY;
  if (!resendKey) return { status: "simulated" };

  const fromHeader =
    process.env.RESEND_AUTH_FROM_EMAIL ||
    "SaaSTaxCalc Team Access <auth@saastaxcalc.com>";
  const subject = `You're invited to ${params.companyName} on SaaSTaxCalc`;
  const text = [
    `Hi ${params.inviteeName},`,
    ``,
    `${params.companyName} invited you to join their SaaSTaxCalc workspace as ${params.roleLabel}.`,
    ``,
    `Open this link to set your password and activate your seat:`,
    params.inviteUrl,
    ``,
    `This invitation link expires in 7 days. If you didn't expect this email, you can ignore it.`,
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px 12px;background:#f3f5ec;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#17231d;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #dfe6dc;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#17231d;padding:16px 22px;color:#ffffff;">
        <span style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">SaaSTaxCalc.com</span>
        <span style="color:#a7c4b3;font-size:12px;margin-left:10px;font-weight:500;">Team Invitation</span>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 22px;font-size:14.5px;line-height:1.55;color:#17231d;">
        <p style="margin:0 0 12px;">Hi ${escapeHtml(params.inviteeName)},</p>
        <p style="margin:0 0 18px;"><strong>${escapeHtml(params.companyName)}</strong> invited you to join their workspace as <strong>${escapeHtml(params.roleLabel)}</strong>.</p>
        <p style="margin:0 0 20px;">
          <a href="${escapeHtml(params.inviteUrl)}" style="display:inline-block;padding:11px 20px;background:#17231d;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Accept Invitation &amp; Set Password</a>
        </p>
        <p style="margin:0 0 12px;font-size:12.5px;color:#516058;">This link expires in <strong>7 days</strong>. If the button doesn't open, paste this link into your browser:</p>
        <p style="margin:0;font-size:12px;color:#2d6a4f;word-break:break-all;">${escapeHtml(params.inviteUrl)}</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromHeader,
        to: [params.email],
        subject,
        text,
        html,
      }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      return { status: "failed", error: errData?.message || `Email error (${res.status})` };
    }
    return { status: "sent" };
  } catch (err) {
    return { status: "failed", error: (err as Error).message };
  }
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    // Another site must not be able to sign a visitor in or out, or start account actions for them
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }
  try {
    const body = (await req.json().catch(() => ({}))) as AuthRequestBody;
    const action = body.action;
    const email = (body.email || "").trim().toLowerCase();
    const ip = getClientIp(req);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Enter a valid work email address." },
        { status: 400 }
      );
    }

    const db = getSupabaseConfig();
    if (!db) {
      return NextResponse.json(
        { ok: false, error: "Authentication service is not configured on the server." },
        { status: 503 }
      );
    }

    // 1. REGISTER NEW USER IN SUPABASE AUTH (auth.users) + WORKSPACE
    if (action === "register") {
      const siteSettings = await getSupportDeskSettings();
      if (siteSettings.siteControls?.signupsOpen === false) {
        return NextResponse.json(
          {
            ok: false,
            error: "New account signups are temporarily paused for maintenance. Please try again shortly.",
          },
          { status: 503, headers: NO_STORE_HEADERS }
        );
      }
      const password = body.password || "";
      const companyName = (body.company_name || "").trim();
      const fullName = (body.full_name || "").trim() || email.split("@")[0];
      const planTier =
        body.plan_tier && ["starter", "growth", "firm"].includes(body.plan_tier)
          ? body.plan_tier
          : "starter";
      const billingInterval = body.billing_interval === "annual" ? "annual" : "monthly";

      if (!companyName) {
        return NextResponse.json({ ok: false, error: "Enter your company or firm name." }, { status: 400, headers: NO_STORE_HEADERS });
      }
      const registerPwProblem = describeNewPasswordProblem(password, email);
      if (registerPwProblem) {
        return NextResponse.json({ ok: false, error: registerPwProblem }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const [limit, existingOrg] = await Promise.all([
        checkRateLimitDistributed(`auth_register:${ip}`, 10, 10 * 60 * 1000),
        findOrgByEmail(db.supabaseUrl, db.headers, email),
      ]);
      if (!limit.allowed) {
        return NextResponse.json(
          { ok: false, error: "Too many registration attempts. Please wait a few minutes." },
          { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
        );
      }
      if (existingOrg) {
        return NextResponse.json(
          { ok: false, error: "An account with this email already exists. Please sign in instead." },
          { status: 409 }
        );
      }

      const authCreate = await createSupabaseAuthUser({
        supabaseUrl: db.supabaseUrl,
        headers: db.headers,
        email,
        password,
        fullName,
        companyName,
        planTier,
      });

      if (!authCreate.ok || !authCreate.userId) {
        return NextResponse.json(
          { ok: false, error: authCreate.alreadyExists ? authCreate.error : `${authCreate.error || "Could not create user account."} Please request a new verification code before trying again.` },
          { status: authCreate.alreadyExists ? 409 : authCreate.weakPassword ? 400 : 500 }
        );
      }

      const nowIso = new Date().toISOString();
      const trialEndsAt = getDefaultTrialEndIso(nowIso);
      const authHash = hashPassword(password);

      const fullOrgPayload: Record<string, unknown> = {
        owner_user_id: authCreate.userId,
        company_name: companyName,
        reply_to_email: email,
        plan_tier: planTier,
        subscription_status: "trialing",
        billing_interval: billingInterval,
        current_period_end: trialEndsAt,
        trial_started_at: nowIso,
        trial_ends_at: trialEndsAt,
        trial_used: true,
        cancel_at_period_end: false,
        requires_card_setup: false,
        reminder_days: [60, 30, 7],
        branding: {
          _ownerEmail: email,
          _ownerFullName: fullName,
          _authHash: authHash,
          _trialStartedAt: nowIso,
          _trialEndsAt: trialEndsAt,
        },
      };

      const insertOrg = (payload: Record<string, unknown>) =>
        fetch(`${db.supabaseUrl}/rest/v1/ecm_organizations`, {
          method: "POST",
          headers: { ...db.headers, Prefer: "return=representation" },
          body: JSON.stringify(payload),
        });

      let createRes = await insertOrg(fullOrgPayload);
      let createErrText = !createRes.ok ? await createRes.text().catch(() => "") : "";

      // Retry without newly added typed billing columns first if migration has not run yet
      if (!createRes.ok && /PGRST204|42703|column/i.test(createErrText)) {
        const preMigrationPayload = stripTypedBillingColumns(fullOrgPayload);
        createRes = await insertOrg(preMigrationPayload);
        createErrText = !createRes.ok ? await createRes.text().catch(() => "") : "";
      }

      // Retry without optional billing/schema columns if the database table lags further behind
      if (!createRes.ok && /PGRST204|42703|column/i.test(createErrText)) {
        const coreOrgPayload: Record<string, unknown> = {
          owner_user_id: authCreate.userId,
          company_name: companyName,
          reply_to_email: email,
          plan_tier: planTier,
          branding: fullOrgPayload.branding,
        };
        createRes = await insertOrg(coreOrgPayload);
        createErrText = !createRes.ok ? await createRes.text().catch(() => "") : "";

        if (!createRes.ok && /PGRST204|42703|branding/i.test(createErrText)) {
          delete coreOrgPayload.branding;
          createRes = await insertOrg(coreOrgPayload);
          createErrText = !createRes.ok ? await createRes.text().catch(() => "") : "";
        }
      }

      if (!createRes.ok) {
        await fetch(
          `${db.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(authCreate.userId)}`,
          { method: "DELETE", headers: db.headers }
        ).catch(() => {});
        console.error("[auth/register] Workspace creation failed", createRes.status, createErrText);
        let parsedErr: { code?: string; message?: string } = {};
        try {
          parsedErr = JSON.parse(createErrText) as { code?: string; message?: string };
        } catch {}
        if (parsedErr.code === "23505" || /duplicate key/i.test(createErrText)) {
          return NextResponse.json(
            { ok: false, error: "An account with this email already exists. Please sign in instead." },
            { status: 409 }
          );
        }
        const detail = parsedErr.message || (createErrText ? createErrText.slice(0, 140) : `HTTP ${createRes.status}`);
        return NextResponse.json(
          { ok: false, error: `Could not create workspace right now (${detail}). Please request a new verification code and try again.` },
          { status: 500 }
        );
      }

      const createdRows = (await createRes.json().catch(() => [])) as OrgDbRow[];
      const created = createdRows[0];

      if (created?.id) {
        void writeAuditEvent(db, {
          orgId: created.id,
          actor: fullName,
          action: "WORKSPACE_REGISTERED_TRIAL_STARTED",
          details: `Registered ${companyName} (${planTier}, ${billingInterval}) and started 14-day free trial.`,
        }).catch(() => {});
      }

      const res = NextResponse.json({
        ok: true,
        mode: "cloud",
        org: {
          id: created?.id,
          email,
          fullName,
          companyName,
          planTier,
          subscriptionStatus: created?.subscription_status || "trialing",
          billingInterval,
          trialStartedAt: nowIso,
          trialEndsAt,
          trialUsed: true,
          cancelAtPeriodEnd: false,
          requiresCardSetup: false,
          currentPeriodEnd: trialEndsAt,
          createdAt: created?.created_at || nowIso,
        },
      });
      applySessionCookies(res.headers, email, true);
      return res;
    }

    // 2. LOGIN — VERIFY AGAINST SUPABASE AUTH (auth.users) FOR OWNERS & ACTIVE TEAM MEMBERS
    if (action === "login") {
      const password = body.password || "";
      const rememberMe = body.remember_me !== false;
      if (password.length < 6) {
        return NextResponse.json(
          { ok: false, error: "Enter your password (at least 6 characters)." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const [ipLimit, emailLimit, memberCtx, supaAuth] = await Promise.all([
        checkRateLimitDistributed(`auth_login_ip:${ip}`, 25, 10 * 60 * 1000),
        checkRateLimitDistributed(`auth_login_email:${email}`, 12, 10 * 60 * 1000),
        resolveMemberOrgContext(email),
        verifySupabaseAuthPassword({
          supabaseUrl: db.supabaseUrl,
          anonKey: db.anonKey,
          email,
          password,
        }),
      ]);
      if (!ipLimit.allowed || !emailLimit.allowed) {
        const retry = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
        return NextResponse.json(
          { ok: false, error: "Too many sign-in attempts. Please wait a few minutes." },
          { status: 429, headers: { "Retry-After": String(retry), ...NO_STORE_HEADERS } }
        );
      }

      if (!memberCtx?.org?.id) {
        const res = NextResponse.json(
          {
            ok: false,
            code: "not_found",
            error: "No account found for that email address. Start a 14-day free trial to create one.",
          },
          { status: 404, headers: NO_STORE_HEADERS }
        );
        applyClearSessionCookies(res.headers);
        return res;
      }

      const orgRow = memberCtx.org;
      const teamMember = memberCtx.member;

      if (teamMember) {
        if (!supaAuth.ok) {
          if (teamMember.user_id) {
            const authUserExists = await checkSupabaseAuthUserExists(
              db.supabaseUrl,
              db.headers,
              teamMember.user_id
            );
            if (!authUserExists) {
              const res = NextResponse.json(
                { ok: false, code: "account_deleted", error: "This account has been removed." },
                { status: 401, headers: NO_STORE_HEADERS }
              );
              applyClearSessionCookies(res.headers);
              return res;
            }
          }
          return NextResponse.json(
            {
              ok: false,
              code: "invalid_password",
              error: "Incorrect email or password. Double-check your password or use Forgot password.",
            },
            { status: 401, headers: NO_STORE_HEADERS }
          );
        }

        if (!teamMember.user_id && supaAuth.userId) {
          void fetch(
            `${db.supabaseUrl}/rest/v1/ecm_team_members?id=eq.${encodeURIComponent(teamMember.id)}`,
            {
              method: "PATCH",
              headers: db.headers,
              body: JSON.stringify({ user_id: supaAuth.userId }),
            }
          ).catch(() => {});
        }
      } else if (orgRow.owner_user_id) {
        if (!supaAuth.ok) {
          const authUserExists = await checkSupabaseAuthUserExists(
            db.supabaseUrl,
            db.headers,
            orgRow.owner_user_id
          );
          if (!authUserExists) {
            const res = NextResponse.json(
              { ok: false, code: "account_deleted", error: "This account has been removed." },
              { status: 401, headers: NO_STORE_HEADERS }
            );
            applyClearSessionCookies(res.headers);
            return res;
          }
          return NextResponse.json(
            {
              ok: false,
              code: "invalid_password",
              error: "Incorrect email or password. Double-check your password or use Forgot password.",
            },
            { status: 401, headers: NO_STORE_HEADERS }
          );
        }
      } else if (!supaAuth.ok) {
        const branding =
          orgRow.branding && typeof orgRow.branding === "object"
            ? { ...orgRow.branding }
            : {};
        const storedHash = typeof branding._authHash === "string" ? branding._authHash : "";
        if (!storedHash || !verifyPassword(password, storedHash)) {
          return NextResponse.json(
            {
              ok: false,
              code: "invalid_password",
              error: "Incorrect email or password. Double-check your password or use Forgot password.",
            },
            { status: 401, headers: NO_STORE_HEADERS }
          );
        }

        void createSupabaseAuthUser({
          supabaseUrl: db.supabaseUrl,
          headers: db.headers,
          email,
          password,
          fullName:
            typeof branding._ownerFullName === "string"
              ? branding._ownerFullName
              : orgRow.company_name || email.split("@")[0],
          companyName: orgRow.company_name || "Workspace",
          planTier: orgRow.plan_tier || "starter",
        }).then((migrated) => {
          if (migrated.ok && migrated.userId) {
            return fetch(
              `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgRow.id)}`,
              {
                method: "PATCH",
                headers: db.headers,
                body: JSON.stringify({ owner_user_id: migrated.userId }),
              }
            ).catch(() => {});
          }
        }).catch(() => {});
      }

      const branding =
        orgRow.branding && typeof orgRow.branding === "object"
          ? { ...orgRow.branding }
          : {};
      const billing = readOrgBillingState(orgRow);
      const trialEndsAt = billing.trialEndsAt || getDefaultTrialEndIso(orgRow.created_at);
      const ownerEmail = getOrgOwnerEmail(orgRow) || email;

      const res = NextResponse.json(
        {
          ok: true,
          mode: "cloud",
          email,
          orgId: orgRow.id,
          subscriptionStatus: billing.subscriptionStatus,
          trialEndsAt,
          org: {
            id: orgRow.id,
            email,
            parentEmail: ownerEmail,
            isPrimaryEntity: branding._isChildEntity !== true,
            fullName:
              typeof branding._ownerFullName === "string"
                ? branding._ownerFullName
                : orgRow.company_name || email.split("@")[0],
            companyName: orgRow.company_name || "Workspace",
            replyToEmail: orgRow.reply_to_email || ownerEmail,
            planTier: billing.planTier,
            ...readCustomLimitsFromBranding(branding),
            subscriptionStatus: billing.subscriptionStatus,
            billingInterval: billing.billingInterval,
            trialStartedAt: billing.trialStartedAt,
            trialEndsAt,
            trialUsed: billing.trialUsed,
            currentPeriodEnd: billing.currentPeriodEnd || trialEndsAt,
            onHoldSince: billing.onHoldSince,
            cancelAtPeriodEnd: billing.cancelAtPeriodEnd,
            cancelledAt: billing.cancelledAt,
            cancelReason: billing.cancelReason,
            requiresCardSetup: billing.requiresCardSetup,
            paymentMethodSummary: billing.paymentMethodSummary,
            createdAt: orgRow.created_at || new Date().toISOString(),
            memberRole: memberCtx.role,
            memberEmail: memberCtx.memberEmail,
            memberName: memberCtx.memberName,
            authMode: "supabase",
          },
        },
        { headers: NO_STORE_HEADERS }
      );
      applySessionCookies(res.headers, email, rememberMe);
      return res;
    }

    // 3. REQUEST PASSWORD RESET CODE (6-DIGIT EMAIL CODE — OWNERS & ACTIVE TEAM MEMBERS)
    if (action === "request_reset") {
      const [ipLimit, emailLimit] = await Promise.all([
        checkRateLimitDistributed(`auth_reset_ip:${ip}`, 8, 10 * 60 * 1000),
        checkRateLimitDistributed(`auth_reset_email:${email}`, 5, 10 * 60 * 1000),
      ]);
      if (!ipLimit.allowed || !emailLimit.allowed) {
        const retry = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
        return NextResponse.json(
          { ok: false, error: "Too many reset requests. Please wait a few minutes." },
          { status: 429, headers: { "Retry-After": String(retry), ...NO_STORE_HEADERS } }
        );
      }

      const memberCtx = await resolveMemberOrgContext(email, { skipCache: true });
      if (!memberCtx?.org?.id) {
        return NextResponse.json(
          { ok: false, error: "We couldn't find an account registered with that email address." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const orgRow = memberCtx.org;
      const isTeamMember = memberCtx.member !== null;
      const code = String(crypto.randomInt(100000, 1000000));
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      const resetCodeHash = hashResetCode(email, code);
      const patchRes = await atomicPatchOrgBranding({
        supabaseUrl: db.supabaseUrl,
        serviceKey: db.serviceKey,
        orgId: orgRow.id,
        mutate: (cur) => {
          const resets = cloneBrandingMap<Record<string, unknown>>(cur, "_passwordResets");
          resets[email] = {
            hash: resetCodeHash,
            expiresAt,
            attempts: 0,
          };
          cur._passwordResets = resets;
          if (!isTeamMember) {
            delete cur._resetCodeHash;
            delete cur._resetExpiresAt;
            delete cur._resetAttempts;
          }
          return cur;
        },
      });
      if (!patchRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not start password reset." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      const mailRes = await sendPasswordResetEmail({
        email,
        userName: memberCtx.memberName,
        companyName: orgRow.company_name,
        code,
      });
      if (mailRes.status === "failed") {
        return NextResponse.json(
          { ok: false, error: `Could not send reset email (${mailRes.error || "delivery error"}).` },
          { status: 502, headers: NO_STORE_HEADERS }
        );
      }

      return NextResponse.json(
        {
          ok: true,
          status: mailRes.status,
          ...(mailRes.status === "simulated" ? { dev_code: code } : {}),
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // 4. CONFIRM PASSWORD RESET CODE & UPDATE SUPABASE AUTH PASSWORD (OWNERS & ACTIVE TEAM MEMBERS)
    if (action === "confirm_reset") {
      const [ipLimit, emailLimit] = await Promise.all([
        checkRateLimitDistributed(`auth_confirm_ip:${ip}`, 15, 10 * 60 * 1000),
        checkRateLimitDistributed(`auth_confirm_email:${email}`, 10, 10 * 60 * 1000),
      ]);
      if (!ipLimit.allowed || !emailLimit.allowed) {
        const retry = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
        return NextResponse.json(
          { ok: false, error: "Too many verification attempts. Please wait a few minutes." },
          { status: 429, headers: { "Retry-After": String(retry), ...NO_STORE_HEADERS } }
        );
      }

      const code = (body.code || "").replace(/\s+/g, "").trim();
      const newPassword = body.new_password || "";
      const rememberMe = body.remember_me !== false;

      if (code.length !== 6 || !/^\d{6}$/.test(code)) {
        return NextResponse.json(
          { ok: false, error: "Enter the 6-digit reset code from your email." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const pwProblem = describeNewPasswordProblem(newPassword, email);
      if (pwProblem) {
        return NextResponse.json({ ok: false, error: pwProblem }, { status: 400, headers: NO_STORE_HEADERS });
      }

      const memberCtx = await resolveMemberOrgContext(email, { skipCache: true });
      if (!memberCtx?.org?.id) {
        return NextResponse.json(
          { ok: false, error: "No account found for that email address." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const orgRow = memberCtx.org;
      const teamMember = memberCtx.member;
      const isTeamMember = teamMember !== null;
      const branding =
        orgRow.branding && typeof orgRow.branding === "object"
          ? { ...orgRow.branding }
          : {};
      const resetsMap =
        branding._passwordResets && typeof branding._passwordResets === "object"
          ? (branding._passwordResets as Record<string, { hash?: string; expiresAt?: string; attempts?: number }>)
          : {};
      const perEmailReset = resetsMap[email];
      const usingLegacyOwnerSlot = !isTeamMember && !perEmailReset;

      const storedCodeHash = usingLegacyOwnerSlot
        ? (typeof branding._resetCodeHash === "string" ? branding._resetCodeHash : "")
        : (typeof perEmailReset?.hash === "string" ? perEmailReset.hash : "");
      const expiresAtStr = usingLegacyOwnerSlot
        ? (typeof branding._resetExpiresAt === "string" ? branding._resetExpiresAt : "")
        : (typeof perEmailReset?.expiresAt === "string" ? perEmailReset.expiresAt : "");
      const attempts = usingLegacyOwnerSlot
        ? (typeof branding._resetAttempts === "number" ? branding._resetAttempts : 0)
        : (typeof perEmailReset?.attempts === "number" ? perEmailReset.attempts : 0);

      if (!storedCodeHash || !expiresAtStr) {
        return NextResponse.json(
          { ok: false, error: "No active reset code found." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (attempts >= 5) {
        return NextResponse.json(
          { ok: false, error: "Too many incorrect codes. Request a fresh code." },
          { status: 429, headers: NO_STORE_HEADERS }
        );
      }
      if (Date.now() > Date.parse(expiresAtStr)) {
        return NextResponse.json(
          { ok: false, error: "Reset code expired. Request a new code." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      if (!verifyResetCode(email, code, storedCodeHash)) {
        await atomicPatchOrgBranding({
          supabaseUrl: db.supabaseUrl,
          serviceKey: db.serviceKey,
          orgId: orgRow.id,
          mutate: (cur) => {
            if (usingLegacyOwnerSlot) {
              const curAttempts = typeof cur._resetAttempts === "number" ? cur._resetAttempts : 0;
              cur._resetAttempts = curAttempts + 1;
              return cur;
            }
            const curResets = cloneBrandingMap<Record<string, unknown>>(cur, "_passwordResets");
            const entry = curResets[email];
            if (!entry || typeof entry !== "object") return null;
            const prevAttempts = typeof entry.attempts === "number" ? entry.attempts : 0;
            curResets[email] = { ...entry, attempts: prevAttempts + 1 };
            cur._passwordResets = curResets;
            return cur;
          },
        }).catch(() => {});
        return NextResponse.json(
          { ok: false, error: "Incorrect reset code." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      // Update the exact Supabase Auth user (never touch the owner's auth record for a team member)
      let targetUserId = isTeamMember
        ? (teamMember.user_id || null)
        : (orgRow.owner_user_id || null);
      if (!targetUserId) {
        targetUserId = await findSupabaseAuthUserByEmail(db.supabaseUrl, db.headers, email);
      }

      if (targetUserId) {
        const authUpd = await fetch(
          `${db.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(targetUserId)}`,
          {
            method: "PUT",
            headers: db.headers,
            signal: AbortSignal.timeout(8000),
            body: JSON.stringify({ password: newPassword, email_confirm: true }),
          }
        );
        if (!authUpd.ok) {
          const errData = (await authUpd.json().catch(() => ({}))) as {
            msg?: string;
            message?: string;
            error_code?: string;
          };
          const msg = String(errData?.msg || errData?.message || "");
          const errorCode = String(errData?.error_code || "");
          if (errorCode === "weak_password" || /weak|pwned|leaked/i.test(msg)) {
            return NextResponse.json(
              {
                ok: false,
                error: "That password is too weak or has appeared in a known data breach. Please choose a different one.",
              },
              { status: 400, headers: NO_STORE_HEADERS }
            );
          }
          return NextResponse.json(
            { ok: false, error: "Could not update password in authentication service." },
            { status: 500, headers: NO_STORE_HEADERS }
          );
        }
        if (isTeamMember && !teamMember.user_id) {
          await fetch(
            `${db.supabaseUrl}/rest/v1/ecm_team_members?id=eq.${encodeURIComponent(teamMember.id)}`,
            {
              method: "PATCH",
              headers: db.headers,
              body: JSON.stringify({ user_id: targetUserId }),
            }
          ).catch(() => {});
        } else if (!isTeamMember && !orgRow.owner_user_id) {
          await fetch(
            `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgRow.id)}`,
            {
              method: "PATCH",
              headers: db.headers,
              body: JSON.stringify({ owner_user_id: targetUserId }),
            }
          ).catch(() => {});
        }
      } else {
        const authCreate = await createSupabaseAuthUser({
          supabaseUrl: db.supabaseUrl,
          headers: db.headers,
          email,
          password: newPassword,
          fullName: memberCtx.memberName,
          companyName: orgRow.company_name || "Workspace",
          planTier: orgRow.plan_tier || "starter",
        });
        if (!authCreate.ok || !authCreate.userId) {
          return NextResponse.json(
            { ok: false, error: authCreate.error || "Could not update password in authentication service." },
            { status: authCreate.weakPassword ? 400 : 500, headers: NO_STORE_HEADERS }
          );
        }
        if (isTeamMember) {
          await fetch(
            `${db.supabaseUrl}/rest/v1/ecm_team_members?id=eq.${encodeURIComponent(teamMember.id)}`,
            {
              method: "PATCH",
              headers: db.headers,
              body: JSON.stringify({ user_id: authCreate.userId }),
            }
          ).catch(() => {});
        } else {
          await fetch(
            `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(orgRow.id)}`,
            {
              method: "PATCH",
              headers: db.headers,
              body: JSON.stringify({ owner_user_id: authCreate.userId }),
            }
          ).catch(() => {});
        }
      }

      const changedAtSec = Math.floor(Date.now() / 1000);
      const nextOwnerAuthHash = isTeamMember ? null : hashPassword(newPassword);
      await atomicPatchOrgBranding({
        supabaseUrl: db.supabaseUrl,
        serviceKey: db.serviceKey,
        orgId: orgRow.id,
        mutate: (cur) => {
          const curResets = cloneBrandingMap(cur, "_passwordResets");
          if (email in curResets) {
            delete curResets[email];
            cur._passwordResets = curResets;
          }
          if (isTeamMember) {
            // Never overwrite the workspace owner's _authHash or _passwordChangedAt
            const memberChanged = cloneBrandingMap<number>(cur, "_memberPasswordChangedAt");
            memberChanged[email] = changedAtSec;
            cur._memberPasswordChangedAt = memberChanged;
          } else {
            if (nextOwnerAuthHash) cur._authHash = nextOwnerAuthHash;
            cur._passwordChangedAt = changedAtSec;
            delete cur._resetCodeHash;
            delete cur._resetExpiresAt;
            delete cur._resetAttempts;
          }
          return cur;
        },
      });

      await invalidateOrgContextCache(email);

      await writeAuditEvent(db, {
        orgId: orgRow.id,
        actor: email,
        action: "PASSWORD_RESET",
        details: isTeamMember
            ? `Team member (${memberCtx.role}) password was reset via verified email code.`
            : "Account password was reset via verified email code.",
});

      const res = NextResponse.json({ ok: true, email }, { headers: NO_STORE_HEADERS });
      applySessionCookies(res.headers, email, rememberMe);
      return res;
    }

    // 5. TEAM INVITE
    if (action === "team_invite") {
      const session = getSessionFromRequest(req);
      if (!session?.email) {
        return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401, headers: NO_STORE_HEADERS });
      }
      const ctx = await resolveRequestedOrgContext(session.email, body.org_id, {
        sessionIat: session.iat,
      });
      if (!ctx) {
        return NextResponse.json({ ok: false, error: "Session expired or workspace not found." }, { status: 401, headers: NO_STORE_HEADERS });
      }
      if (!ctx.perms.canManageTeam) {
        return NextResponse.json({ ok: false, error: "Only workspace owners can invite team members." }, { status: 403, headers: NO_STORE_HEADERS });
      }
      const lockRes = requireUnlockedOrg(ctx.org);
      if (lockRes) return lockRes;
      const inviteLimit = await checkRateLimitDistributed(`team_invite_org:${ctx.org.id}`, 20, 60 * 60 * 1000);
      if (!inviteLimit.allowed) {
        return NextResponse.json(
          { ok: false, error: "Too many team invitations sent. Please wait before sending more." },
          { status: 429, headers: { "Retry-After": String(inviteLimit.retryAfterSec), ...NO_STORE_HEADERS } }
        );
      }

      const primaryOwnerEmail = getOrgOwnerEmail(ctx.org);
      if (email === primaryOwnerEmail) {
        return NextResponse.json(
          { ok: false, error: "That email is already the primary owner of this workspace." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const ownedOtherOrg = await findOrgByEmail(db.supabaseUrl, db.headers, email);
      if (ownedOtherOrg && ownedOtherOrg.id !== ctx.org.id) {
        return NextResponse.json(
          {
            ok: false,
            error: "That email already owns another SaaSTaxCalc workspace. Ask them to use a separate email address for this team seat.",
          },
          { status: 409, headers: NO_STORE_HEADERS }
        );
      }

      const inviteeName = (body.name || "").trim() || email.split("@")[0];
      const role = normalizeRole(body.role);
      if (role === "owner" && !ctx.isOrgOwner) {
        return NextResponse.json(
          { ok: false, error: "Only the primary workspace owner can invite another Owner / Admin." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      const existingMembers = await fetchOrgTeamMembers(ctx.org);
      const effectiveLimits = getEffectivePlanLimits(ctx.org.plan_tier, {
        branding: ctx.org.branding,
      });
      const maxSeats = effectiveLimits.maxSeats;
      const isUnlimitedSeats = !effectiveLimits.customMaxSeats && maxSeats >= 999;
      const alreadyMember = existingMembers.some((m) => m.email.toLowerCase() === email);
      if (!isUnlimitedSeats && !alreadyMember && existingMembers.length >= maxSeats) {
        return NextResponse.json(
          {
            ok: false,
            error: `Your plan includes up to ${maxSeats} team seats. Upgrade in Plan & Billing to invite more members.`,
          },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }

      const inviteToken = crypto.randomBytes(24).toString("base64url");
      const inviteHash = hashInviteToken(email, inviteToken);
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const patchOrgRes = await atomicPatchOrgBranding({
        supabaseUrl: db.supabaseUrl,
        serviceKey: db.serviceKey,
        orgId: ctx.org.id,
        mutate: (cur) => {
          const teamInvites = cloneBrandingMap(cur, "_teamInvites");
          teamInvites[email] = {
            hash: inviteHash,
            name: inviteeName,
            role,
            invitedAt: nowIso,
            expiresAt,
          };
          cur._teamInvites = teamInvites;
          return cur;
        },
      });
      if (!patchOrgRes.ok) {
        return NextResponse.json({ ok: false, error: "Could not save team invitation." }, { status: 500, headers: NO_STORE_HEADERS });
      }

      const existingRowRes = await fetch(
        `${db.supabaseUrl}/rest/v1/ecm_team_members?org_id=eq.${encodeURIComponent(ctx.org.id)}&email=ilike.${encodeURIComponent(escapeLikePattern(email))}&select=id&limit=1`,
        { headers: db.headers, cache: "no-store" }
      );
      const existingRows = existingRowRes.ok
        ? ((await existingRowRes.json().catch(() => [])) as Array<{ id: string }>)
        : [];
      const memberWriteRes =
        Array.isArray(existingRows) && existingRows.length > 0
          ? await fetch(
              `${db.supabaseUrl}/rest/v1/ecm_team_members?id=eq.${encodeURIComponent(existingRows[0].id)}`,
              {
                method: "PATCH",
                headers: db.headers,
                body: JSON.stringify({ name: inviteeName, role, status: "invited" }),
              }
            )
          : await fetch(`${db.supabaseUrl}/rest/v1/ecm_team_members`, {
              method: "POST",
              headers: db.headers,
              body: JSON.stringify({
                org_id: ctx.org.id,
                email,
                name: inviteeName,
                role,
                status: "invited",
              }),
            });
      if (!memberWriteRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not save team member invitation record." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      await Promise.all([
        invalidateOrgContextByOrgId(ctx.org.id),
        invalidateOrgContextCache(email),
        invalidateWorkspaceLoadCacheNow(ctx.org.id),
      ]);

      const inviteUrl = buildTeamInviteUrl({
        email,
        token: inviteToken,
        envAppUrl: process.env.NEXT_PUBLIC_APP_URL,
        requestUrl: req.url,
      });

      const mailRes = await sendTeamInviteEmail({
        email,
        inviteeName,
        companyName: ctx.org.company_name || "Workspace",
        roleLabel: ECM_ROLE_META[role]?.label || role,
        inviteUrl,
      });

      await writeAuditEvent(db, {
        orgId: ctx.org.id,
        actor: ctx.memberEmail,
        action: "TEAM_MEMBER_ADDED",
        details: `Invited ${inviteeName} (${email}) as ${role}.`,
});

      const teamMembers = await fetchOrgTeamMembers(ctx.org);
      // Never expose the secret invite link in API responses when real email delivery is active.
      // Only include inviteUrl in local dev mode (simulated delivery when RESEND_API_KEY is unset).
      return NextResponse.json(
        {
          ok: true,
          teamMembers,
          emailSent: mailRes.status === "sent",
          emailError: mailRes.status === "failed" ? mailRes.error : undefined,
          ...(mailRes.status === "simulated" ? { inviteUrl } : {}),
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // 6. TEAM RESEND INVITE
    if (action === "team_resend") {
      const session = getSessionFromRequest(req);
      if (!session?.email) {
        return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401, headers: NO_STORE_HEADERS });
      }
      const ctx = await resolveRequestedOrgContext(session.email, body.org_id, {
        sessionIat: session.iat,
      });
      if (!ctx) {
        return NextResponse.json({ ok: false, error: "Session expired or workspace not found." }, { status: 401, headers: NO_STORE_HEADERS });
      }
      if (!ctx.perms.canManageTeam) {
        return NextResponse.json({ ok: false, error: "Only workspace owners can resend invitations." }, { status: 403, headers: NO_STORE_HEADERS });
      }
      const lockRes = requireUnlockedOrg(ctx.org);
      if (lockRes) return lockRes;
      const resendLimit = await checkRateLimitDistributed(`team_invite_org:${ctx.org.id}`, 20, 60 * 60 * 1000);
      if (!resendLimit.allowed) {
        return NextResponse.json(
          { ok: false, error: "Too many team invitations sent. Please wait before sending more." },
          { status: 429, headers: { "Retry-After": String(resendLimit.retryAfterSec), ...NO_STORE_HEADERS } }
        );
      }

      const existingMembers = await fetchOrgTeamMembers(ctx.org);
      const target = existingMembers.find((m) => m.email.toLowerCase() === email);
      if (!target) {
        return NextResponse.json({ ok: false, error: "Team member not found." }, { status: 404, headers: NO_STORE_HEADERS });
      }
      if (target.status === "active") {
        return NextResponse.json(
          { ok: false, error: "This team member has already activated their account." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const inviteToken = crypto.randomBytes(24).toString("base64url");
      const inviteHash = hashInviteToken(email, inviteToken);
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

      const patchRes = await atomicPatchOrgBranding({
        supabaseUrl: db.supabaseUrl,
        serviceKey: db.serviceKey,
        orgId: ctx.org.id,
        mutate: (cur) => {
          const teamInvites = cloneBrandingMap(cur, "_teamInvites");
          teamInvites[email] = {
            hash: inviteHash,
            name: target.name,
            role: target.role,
            invitedAt: nowIso,
            expiresAt,
          };
          cur._teamInvites = teamInvites;
          return cur;
        },
      });
      if (!patchRes.ok) {
        return NextResponse.json({ ok: false, error: "Could not refresh team invitation." }, { status: 500, headers: NO_STORE_HEADERS });
      }

      const inviteUrl = buildTeamInviteUrl({
        email,
        token: inviteToken,
        envAppUrl: process.env.NEXT_PUBLIC_APP_URL,
        requestUrl: req.url,
      });

      const mailRes = await sendTeamInviteEmail({
        email,
        inviteeName: target.name,
        companyName: ctx.org.company_name || "Workspace",
        roleLabel: ECM_ROLE_META[target.role]?.label || target.role,
        inviteUrl,
      });

      return NextResponse.json(
        {
          ok: true,
          emailSent: mailRes.status === "sent",
          emailError: mailRes.status === "failed" ? mailRes.error : undefined,
          ...(mailRes.status === "simulated" ? { inviteUrl } : {}),
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    // 7. TEAM UPDATE ROLE
    if (action === "team_update_role") {
      const session = getSessionFromRequest(req);
      if (!session?.email) {
        return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401, headers: NO_STORE_HEADERS });
      }
      const ctx = await resolveRequestedOrgContext(session.email, body.org_id, {
        sessionIat: session.iat,
      });
      if (!ctx) {
        return NextResponse.json({ ok: false, error: "Session expired or workspace not found." }, { status: 401, headers: NO_STORE_HEADERS });
      }
      if (!ctx.perms.canManageTeam) {
        return NextResponse.json({ ok: false, error: "Only workspace owners can update team roles." }, { status: 403, headers: NO_STORE_HEADERS });
      }
      const lockRes = requireUnlockedOrg(ctx.org);
      if (lockRes) return lockRes;

      const newRole = normalizeRole(body.role);
      const primaryOwnerEmail = getOrgOwnerEmail(ctx.org);
      const existingMembers = await fetchOrgTeamMembers(ctx.org);
      const target = existingMembers.find((m) => m.email.toLowerCase() === email);
      const targetIsPrimaryOwner =
        email === primaryOwnerEmail ||
        Boolean(target?.userId && ctx.org.owner_user_id && target.userId === ctx.org.owner_user_id);
      if (targetIsPrimaryOwner && newRole !== "owner") {
        return NextResponse.json(
          { ok: false, error: "Cannot change the primary workspace owner's role." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (!target) {
        return NextResponse.json({ ok: false, error: "Team member not found." }, { status: 404, headers: NO_STORE_HEADERS });
      }
      if (!ctx.isOrgOwner && (newRole === "owner" || target.role === "owner")) {
        return NextResponse.json(
          { ok: false, error: "Only the primary workspace owner can assign or change Owner / Admin roles." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      const ownerCount = existingMembers.filter((m) => m.role === "owner").length;
      if (target.role === "owner" && newRole !== "owner" && ownerCount <= 1) {
        return NextResponse.json(
          { ok: false, error: "Workspace must keep at least one Owner / Admin." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const patchMemRes = await fetch(
        `${db.supabaseUrl}/rest/v1/ecm_team_members?org_id=eq.${encodeURIComponent(ctx.org.id)}&email=ilike.${encodeURIComponent(escapeLikePattern(email))}`,
        {
          method: "PATCH",
          headers: db.headers,
          body: JSON.stringify({ role: newRole }),
        }
      );
      if (!patchMemRes.ok) {
        return NextResponse.json({ ok: false, error: "Could not update team member role." }, { status: 500 });
      }

      await atomicPatchOrgBranding({
        supabaseUrl: db.supabaseUrl,
        serviceKey: db.serviceKey,
        orgId: ctx.org.id,
        mutate: (cur) => {
          const invites = cloneBrandingMap<Record<string, unknown>>(cur, "_teamInvites");
          if (!invites[email]) return null;
          invites[email] = { ...invites[email], role: newRole };
          cur._teamInvites = invites;
          return cur;
        },
      }).catch(() => {});

      await Promise.all([
        invalidateOrgContextByOrgId(ctx.org.id),
        invalidateOrgContextCache(email),
        invalidateWorkspaceLoadCacheNow(ctx.org.id),
      ]);

      await writeAuditEvent(db, {
        orgId: ctx.org.id,
        actor: ctx.memberEmail,
        action: "TEAM_ROLE_UPDATED",
        details: `Updated ${email} role to ${newRole}.`,
});

      const teamMembers = await fetchOrgTeamMembers(ctx.org);
      return NextResponse.json({ ok: true, teamMembers });
    }

    // 8. TEAM REMOVE MEMBER
    if (action === "team_remove") {
      const session = getSessionFromRequest(req);
      if (!session?.email) {
        return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401, headers: NO_STORE_HEADERS });
      }
      const ctx = await resolveRequestedOrgContext(session.email, body.org_id, {
        sessionIat: session.iat,
      });
      if (!ctx) {
        return NextResponse.json({ ok: false, error: "Session expired or workspace not found." }, { status: 401, headers: NO_STORE_HEADERS });
      }
      if (!ctx.perms.canManageTeam) {
        return NextResponse.json({ ok: false, error: "Only workspace owners can remove team members." }, { status: 403, headers: NO_STORE_HEADERS });
      }
      const lockRes = requireUnlockedOrg(ctx.org);
      if (lockRes) return lockRes;

      const primaryOwnerEmail = getOrgOwnerEmail(ctx.org);
      const existingMembers = await fetchOrgTeamMembers(ctx.org);
      const target = existingMembers.find((m) => m.email.toLowerCase() === email);
      const targetIsPrimaryOwner =
        email === primaryOwnerEmail ||
        Boolean(target?.userId && ctx.org.owner_user_id && target.userId === ctx.org.owner_user_id);
      if (targetIsPrimaryOwner) {
        return NextResponse.json(
          { ok: false, error: "Cannot remove the primary workspace owner." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (!target) {
        return NextResponse.json({ ok: false, error: "Team member not found." }, { status: 404, headers: NO_STORE_HEADERS });
      }
      if (!ctx.isOrgOwner && target.role === "owner") {
        return NextResponse.json(
          { ok: false, error: "Only the primary workspace owner can remove another Owner / Admin." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      const ownerCount = existingMembers.filter((m) => m.role === "owner").length;
      if (target.role === "owner" && ownerCount <= 1) {
        return NextResponse.json(
          { ok: false, error: "Cannot remove the last Owner / Admin from the workspace." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const delRes = await fetch(
        `${db.supabaseUrl}/rest/v1/ecm_team_members?org_id=eq.${encodeURIComponent(ctx.org.id)}&email=ilike.${encodeURIComponent(escapeLikePattern(email))}`,
        {
          method: "DELETE",
          headers: db.headers,
        }
      );
      if (!delRes.ok) {
        return NextResponse.json({ ok: false, error: "Could not remove team member." }, { status: 500 });
      }

      await atomicPatchOrgBranding({
        supabaseUrl: db.supabaseUrl,
        serviceKey: db.serviceKey,
        orgId: ctx.org.id,
        mutate: (cur) => {
          const invites = cloneBrandingMap(cur, "_teamInvites");
          if (!(email in invites)) return null;
          delete invites[email];
          cur._teamInvites = invites;
          return cur;
        },
      }).catch(() => {});

      await Promise.all([
        invalidateOrgContextByOrgId(ctx.org.id),
        invalidateOrgContextCache(email),
        invalidateWorkspaceLoadCacheNow(ctx.org.id),
      ]);

      await writeAuditEvent(db, {
        orgId: ctx.org.id,
        actor: ctx.memberEmail,
        action: "TEAM_MEMBER_REMOVED",
        details: `Removed ${email} from workspace team.`,
});

      const teamMembers = await fetchOrgTeamMembers(ctx.org);
      return NextResponse.json({ ok: true, teamMembers });
    }

    // 9. ACCEPT TEAM INVITATION
    if (action === "accept_invite") {
      const [ipLimit, emailLimit] = await Promise.all([
        checkRateLimitDistributed(`auth_accept_invite:${ip}`, 15, 10 * 60 * 1000),
        checkRateLimitDistributed(`auth_accept_invite_email:${email}`, 10, 10 * 60 * 1000),
      ]);
      if (!ipLimit.allowed || !emailLimit.allowed) {
        const retry = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
        return NextResponse.json(
          { ok: false, error: "Too many attempts. Please wait a few minutes." },
          { status: 429, headers: { "Retry-After": String(retry), ...NO_STORE_HEADERS } }
        );
      }

      const inviteToken = (body.invite_token || "").trim();
      const password = body.password || "";
      const rememberMe = body.remember_me !== false;
      if (!inviteToken) {
        return NextResponse.json({ ok: false, error: "Missing invitation token." }, { status: 400, headers: NO_STORE_HEADERS });
      }
      if (password.length < 6) {
        return NextResponse.json({ ok: false, error: "Enter your password (at least 6 characters)." }, { status: 400, headers: NO_STORE_HEADERS });
      }

      // Fetch up to 10 pending invitations so multi-org invitees match the exact org token
      const memRes = await fetch(
        `${db.supabaseUrl}/rest/v1/ecm_team_members?email=ilike.${encodeURIComponent(escapeLikePattern(email))}&status=eq.invited&select=id,org_id,name,email,role,status&order=added_at.desc&limit=10`,
        { headers: db.headers, cache: "no-store" }
      );
      const memRows = memRes.ok
        ? ((await memRes.json().catch(() => [])) as Array<{
            id: string;
            org_id: string;
            name: string;
            email: string;
            role: string;
            status: string;
          }>)
        : [];
      // Defense in depth: the ILIKE above is wildcard-escaped, but never let a row whose
      // stored email differs from the accepting email take part in seat activation.
      const exactMemRows = memRows.filter(
        (r) => (r.email || "").trim().toLowerCase() === email
      );
      if (!Array.isArray(exactMemRows) || exactMemRows.length === 0) {
        return NextResponse.json(
          { ok: false, error: "No pending team invitation found for this email address." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }

      const requestedOrgId = (body.org_id || "").trim();
      const orderedMemRows = requestedOrgId
        ? [...exactMemRows.filter((r) => r.org_id === requestedOrgId), ...exactMemRows.filter((r) => r.org_id !== requestedOrgId)]
        : exactMemRows;

      let matchedMem: (typeof memRows)[number] | null = null;
      let matchedOrg: OrgDbRow | null = null;
      let matchedInviteMeta: { hash?: string; expiresAt?: string } | null = null;

      for (const candidate of orderedMemRows) {
        if (!candidate?.org_id) continue;
        const orgRes = await fetch(
          `${db.supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(candidate.org_id)}&select=*&limit=1`,
          { headers: db.headers, cache: "no-store" }
        );
        const orgRows = orgRes.ok ? ((await orgRes.json().catch(() => [])) as OrgDbRow[]) : [];
        const candidateOrg = Array.isArray(orgRows) ? orgRows[0] : null;
        if (!candidateOrg?.id) continue;

        const candidateBranding =
          candidateOrg.branding && typeof candidateOrg.branding === "object"
            ? { ...candidateOrg.branding }
            : {};
        const teamInvites =
          candidateBranding._teamInvites && typeof candidateBranding._teamInvites === "object"
            ? { ...(candidateBranding._teamInvites as Record<string, { hash?: string; expiresAt?: string }>) }
            : {};
        const inviteMeta = teamInvites[email];
        if (inviteMeta?.hash && verifyInviteToken(email, inviteToken, inviteMeta.hash)) {
          matchedMem = candidate;
          matchedOrg = candidateOrg;
          matchedInviteMeta = inviteMeta;
          break;
        }
      }

      if (!matchedMem || !matchedOrg || !matchedInviteMeta) {
        return NextResponse.json(
          { ok: false, error: "Invalid or expired invitation link." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      if (matchedInviteMeta.expiresAt && Date.now() > Date.parse(matchedInviteMeta.expiresAt)) {
        return NextResponse.json(
          { ok: false, error: "This invitation has expired. Ask your workspace owner to resend it." },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const mem = matchedMem;
      const orgRow = matchedOrg;

      const orgLockRes = requireUnlockedOrg(orgRow as ServerOrgRow);
      if (orgLockRes) return orgLockRes;

      const effectiveLimits = getEffectivePlanLimits(orgRow.plan_tier, {
        branding: orgRow.branding,
      });
      const maxSeats = effectiveLimits.maxSeats;
      const isUnlimitedSeats = !effectiveLimits.customMaxSeats && maxSeats >= 999;
      if (!isUnlimitedSeats) {
        const orgMembers = await fetchOrgTeamMembers(orgRow as ServerOrgRow);
        const activeSeats = orgMembers.filter(
          (m) => m.status === "active" && m.email.toLowerCase() !== email
        ).length;
        if (activeSeats >= maxSeats) {
          return NextResponse.json(
            {
              ok: false,
              code: "seat_limit_reached",
              error: `This workspace has reached its ${maxSeats}-seat plan limit. Ask your workspace owner to upgrade or free a seat before accepting.`,
            },
            { status: 403, headers: NO_STORE_HEADERS }
          );
        }
      }

      // SECURITY: Never overwrite an existing account's password during invite acceptance.
      // 1) If the user already has an account, verify their current password first.
      let userId: string | undefined;
      const existingAuth = await verifySupabaseAuthPassword({
        supabaseUrl: db.supabaseUrl,
        anonKey: db.anonKey,
        email,
        password,
      });
      if (existingAuth.ok && existingAuth.userId) {
        userId = existingAuth.userId;
      } else {
        // 2) Otherwise enforce new-password policy and attempt to create a new account.
        const pwProblem = describeNewPasswordProblem(password, email);
        if (pwProblem) {
          return NextResponse.json({ ok: false, error: pwProblem }, { status: 400, headers: NO_STORE_HEADERS });
        }
        const authCreate = await createSupabaseAuthUser({
          supabaseUrl: db.supabaseUrl,
          headers: db.headers,
          email,
          password,
          fullName: mem.name || email.split("@")[0],
          companyName: orgRow.company_name || "Workspace",
          planTier: orgRow.plan_tier || "starter",
        });
        if (authCreate.ok && authCreate.userId) {
          userId = authCreate.userId;
        } else if (authCreate.weakPassword) {
          return NextResponse.json({ ok: false, error: authCreate.error }, { status: 400, headers: NO_STORE_HEADERS });
        } else if (authCreate.alreadyExists) {
          return NextResponse.json(
            {
              ok: false,
              code: "existing_account_password_required",
              error:
                "An account with this email already exists. Enter your existing SaaSTaxCalc password to accept this invitation, or use Forgot password first.",
            },
            { status: 401, headers: NO_STORE_HEADERS }
          );
        } else {
          return NextResponse.json(
            { ok: false, error: authCreate.error || "Could not activate user account." },
            { status: 500, headers: NO_STORE_HEADERS }
          );
        }
      }

      const activateRes = await fetch(
        `${db.supabaseUrl}/rest/v1/ecm_team_members?id=eq.${encodeURIComponent(mem.id)}`,
        {
          method: "PATCH",
          headers: db.headers,
          body: JSON.stringify({
            status: "active",
            ...(userId ? { user_id: userId } : {}),
          }),
        }
      );
      if (!activateRes.ok) {
        return NextResponse.json(
          { ok: false, error: "Could not activate your team seat. Please try again." },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }

      await atomicPatchOrgBranding({
        supabaseUrl: db.supabaseUrl,
        serviceKey: db.serviceKey,
        orgId: orgRow.id,
        mutate: (cur) => {
          const curInvites = cloneBrandingMap(cur, "_teamInvites");
          if (!(email in curInvites)) return null;
          delete curInvites[email];
          cur._teamInvites = curInvites;
          return cur;
        },
      }).catch(() => {});

      await Promise.all([
        invalidateOrgContextByOrgId(orgRow.id),
        invalidateOrgContextCache(email),
        invalidateWorkspaceLoadCacheNow(orgRow.id),
      ]);

      await writeAuditEvent(db, {
        orgId: orgRow.id,
        actor: email,
        action: "TEAM_INVITE_ACCEPTED",
        details: `${mem.name || email} accepted team invitation and joined as ${mem.role}.`,
});

      const res = NextResponse.json({ ok: true, email, orgId: orgRow.id }, { headers: NO_STORE_HEADERS });
      applySessionCookies(res.headers, email, rememberMe);
      return res;
    }

    return NextResponse.json({ ok: false, error: "Unknown auth action." }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message || "Authentication error." },
      { status: 500 }
    );
  }
}
