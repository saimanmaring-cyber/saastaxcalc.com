import {
  EcmAuditEvent,
  EcmBrandingSettings,
  EcmCertificate,
  EcmCustomer,
  EcmEmailLog,
  EcmEmailType,
  EcmExemptionType,
  EcmRolePermissions,
  EcmTeamMember,
  EcmTeamRole,
  EcmUserAccount,
  EcmWorkspaceState,
  ECM_ROLE_META,
  EXEMPTION_TYPE_LABELS,
  MAX_ASSOCIATED_USERS_PER_CUSTOMER,
  deriveReminderCcEmails,
  getCustomerCertificates,
  resolveCustomerReminderRecipients,
} from "@/lib/ecm/ecmTypes";
import { getDefaultTrialEndIso } from "@/lib/ecm/ecmTrial";
import { isFileUrlUsable, signedUrlCacheExpiryMs, usableFileUrl } from "@/lib/ecm/ecmSignedUrl";
import { sniffUploadMime } from "@/lib/ecm/ecmUploadLimits";
import {
  computeLiveCustomerStatus,
  daysUntilDate,
  getMostUrgentActiveCertificate,
  validateCertificateSubmission,
} from "@/lib/ecm/ecmValidator";
import {
  detectCertificateFormFamily,
  evaluateMultiStateFormAcceptance,
  getStateComplianceRule,
} from "@/lib/ecm/ecmStateRules";
import {
  deleteOrgProfile,
  getActiveOrg,
  listEntitiesForUser,
  listStoredOrgs,
  randomId,
  readOrgWorkspace,
  saveOrgProfile,
  setActiveOrg,
  writeOrgWorkspace,
} from "@/lib/ecm/ecmSession";

function dataUrlToBlob(dataUrl: string, fallbackMime = "application/octet-stream"): Blob {
  const parts = dataUrl.split(",");
  const meta = parts[0] || "";
  const b64 = parts[1] || "";
  const mimeMatch = /data:([^;]+);/.exec(meta);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function uploadBlobToSignedStorageUrl(uploadUrl: string, blob: Blob): Promise<boolean> {
  try {
    const res = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": blob.type || "application/octet-stream" },
      body: blob,
    });
    return res.ok;
  } catch {
    return false;
  }
}

function ensureTeamInitialized(ws: EcmWorkspaceState): EcmWorkspaceState {
  const ownerName = ws.org.fullName?.trim() || ws.org.companyName || "Owner";
  if (!ws.teamMembers || ws.teamMembers.length === 0) {
    const ownerSeat: EcmTeamMember = {
      id: `mem_owner_${ws.org.id}`,
      name: ownerName,
      email: ws.org.email,
      role: "owner",
      status: "active",
      addedAt: ws.org.createdAt || new Date().toISOString(),
    };
    return {
      ...ws,
      teamMembers: [ownerSeat],
      activeMemberId: ownerSeat.id,
    };
  }
  const hasActive = ws.teamMembers.some((m) => m.id === ws.activeMemberId);
  return {
    ...ws,
    activeMemberId: hasActive ? ws.activeMemberId : ws.teamMembers[0].id,
  };
}

export function isRealWorkspaceOwner(ws: EcmWorkspaceState): boolean {
  const r = ws.org?.memberRole;
  return !r || r === "owner";
}

export function getActiveTeamMember(ws: EcmWorkspaceState): {
  member: EcmTeamMember;
  perms: EcmRolePermissions;
  actorLabel: string;
  isPreviewingRole: boolean;
} {
  const normalized = ensureTeamInitialized(ws);
  const list = normalized.teamMembers || [];
  const realOwner = isRealWorkspaceOwner(normalized);

  // If signed-in user is an invited staff member (non-owner), strictly lock to their server-assigned role
  if (!realOwner && normalized.org.memberRole) {
    const signedEmail = (normalized.org.memberEmail || normalized.org.email || "").trim().toLowerCase();
    const matched =
      list.find((m) => m.email.toLowerCase() === signedEmail) || {
        id: `mem_${signedEmail}`,
        name: normalized.org.memberName || signedEmail.split("@")[0],
        email: signedEmail,
        role: normalized.org.memberRole,
        status: "active" as const,
        addedAt: normalized.org.createdAt,
      };
    const effectiveRole: EcmTeamRole = normalized.org.memberRole;
    const member: EcmTeamMember = { ...matched, role: effectiveRole };
    const perms = ECM_ROLE_META[effectiveRole] || ECM_ROLE_META.viewer;
    return { member, perms, actorLabel: `${member.email} (${perms.shortLabel})`, isPreviewingRole: false };
  }

  // Owner role-preview mode (e.g. activeMemberId === "preview_role:operator")
  if (realOwner && typeof normalized.activeMemberId === "string" && normalized.activeMemberId.startsWith("preview_role:")) {
    const rawPreview = normalized.activeMemberId.slice("preview_role:".length) as EcmTeamRole;
    if (rawPreview === "reviewer" || rawPreview === "operator" || rawPreview === "viewer") {
      const perms = ECM_ROLE_META[rawPreview];
      const member: EcmTeamMember = {
        id: normalized.activeMemberId,
        name: `${normalized.org.fullName || "Owner"} (Preview: ${perms.shortLabel})`,
        email: normalized.org.memberEmail || normalized.org.email,
        role: rawPreview,
        status: "active",
        addedAt: normalized.org.createdAt,
      };
      return { member, perms, actorLabel: `${member.email} (${perms.shortLabel})`, isPreviewingRole: true };
    }
  }

  const ownerEmail = (normalized.org.memberEmail || normalized.org.parentEmail || normalized.org.email || "").toLowerCase();
  const member =
    list.find((m) => m.email.toLowerCase() === ownerEmail) ||
    list.find((m) => m.role === "owner") ||
    list[0] || {
      id: `mem_owner_${ws.org.id}`,
      name: ws.org.fullName || ws.org.companyName,
      email: ws.org.email,
      role: "owner" as EcmTeamRole,
      status: "active" as const,
      addedAt: ws.org.createdAt,
    };
  const perms = ECM_ROLE_META[member.role] || ECM_ROLE_META.owner;
  const actorLabel = `${member.email} (${perms.shortLabel})`;
  return { member, perms, actorLabel, isPreviewingRole: false };
}

export function loadOrInitWorkspace(org: EcmUserAccount): EcmWorkspaceState {
  const existing = readOrgWorkspace(org.id);
  if (existing) {
    existing.customers = existing.customers.map((c) => ({
      ...c,
      status: computeLiveCustomerStatus(c),
    }));
    const hydrated = ensureTeamInitialized(existing);
    if (!existing.teamMembers || existing.teamMembers.length === 0 || !existing.activeMemberId) {
      writeOrgWorkspace(hydrated);
    }
    return hydrated;
  }
  const ownerSeat: EcmTeamMember = {
    id: `mem_owner_${org.id}`,
    name: org.fullName?.trim() || org.companyName,
    email: org.email,
    role: "owner",
    status: "active",
    addedAt: org.createdAt || new Date().toISOString(),
  };
  const fresh: EcmWorkspaceState = {
    org,
    customers: [],
    emailLogs: [],
    auditEvents: [
      {
        id: randomId("aud"),
        actor: `${org.email} (Owner)`,
        action: "WORKSPACE_CREATED",
        details: `Created Exemption Certificate Manager workspace for ${org.companyName} (${org.planTier} plan).`,
        createdAt: new Date().toISOString(),
      },
    ],
    reminderDays: [60, 30, 7],
    teamMembers: [ownerSeat],
    activeMemberId: ownerSeat.id,
  };
  writeOrgWorkspace(fresh);
  return fresh;
}

export function createNewWorkspace(params: {
  email: string;
  fullName: string;
  companyName: string;
  planTier?: "starter" | "growth" | "firm";
  billingInterval?: "monthly" | "annual";
  subscriptionStatus?: EcmUserAccount["subscriptionStatus"];
  serverOrgId?: string;
  trialEndsAt?: string;
  createdAt?: string;
  skipCloudSync?: boolean;
}): { ok: boolean; error?: string; account?: EcmUserAccount } {
  const email = params.email.trim().toLowerCase();
  if (!email || !email.includes("@")) return { ok: false, error: "Enter a valid work email address." };
  if (!params.companyName.trim()) return { ok: false, error: "Enter your company or firm name." };

  const all = listStoredOrgs();
  if (!params.serverOrgId && all.some((a) => a.email === email)) {
    return { ok: false, error: "An account with this email already exists. Please log in instead." };
  }

  const createdAt = params.createdAt || new Date().toISOString();
  const trialEndsAt = params.trialEndsAt || getDefaultTrialEndIso(createdAt);

  const account: EcmUserAccount = {
    id: params.serverOrgId || randomId("org"),
    email,
    parentEmail: email,
    isPrimaryEntity: true,
    fullName: params.fullName.trim() || email.split("@")[0],
    companyName: params.companyName.trim(),
    replyToEmail: email,
    planTier: params.planTier || "starter",
    subscriptionStatus: params.subscriptionStatus || "trialing",
    billingInterval: params.billingInterval || "monthly",
    trialEndsAt,
    currentPeriodEnd: trialEndsAt,
    createdAt,
    authMode: params.serverOrgId ? "supabase" : "local",
  };
  saveOrgProfile(account);
  setActiveOrg(account);
  const initialWs = loadOrInitWorkspace(account);
  if (!params.skipCloudSync) {
    void syncWorkspaceToCloud(initialWs);
  }
  return { ok: true, account };
}

export async function registerWorkspaceWithCloud(params: {
  email: string;
  password: string;
  fullName: string;
  companyName: string;
  planTier?: "starter" | "growth" | "firm";
  billingInterval?: "monthly" | "annual";
  otpCode?: string;
}): Promise<{ ok: boolean; error?: string; account?: EcmUserAccount }> {
  const email = params.email.trim().toLowerCase();
  const billingInterval = params.billingInterval === "annual" ? "annual" : "monthly";
  try {
    const res = await fetch("/api/ecm/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        action: "register",
        email,
        password: params.password,
        full_name: params.fullName.trim(),
        company_name: params.companyName.trim(),
        plan_tier: params.planTier || "starter",
        billing_interval: billingInterval,
        otp_code: params.otpCode,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not create workspace." };
    }
    return createNewWorkspace({
      email,
      fullName: params.fullName,
      companyName: params.companyName,
      planTier: params.planTier || "starter",
      billingInterval,
      subscriptionStatus: data?.org?.subscriptionStatus || "trialing",
      serverOrgId: data?.org?.id,
      trialEndsAt: data?.org?.trialEndsAt,
      createdAt: data?.org?.createdAt,
      skipCloudSync: false,
    });
  } catch {
    return {
      ok: false,
      error: "Could not reach the authentication server. Please check your connection and try again.",
    };
  }
}

export async function requestPasswordResetCode(emailInput: string): Promise<{
  ok: boolean;
  status?: "sent" | "simulated";
  devCode?: string;
  error?: string;
}> {
  const email = emailInput.trim().toLowerCase();
  try {
    const res = await fetch("/api/ecm/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ action: "request_reset", email }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not send reset code." };
    }
    return { ok: true, status: data.status, devCode: data.dev_code };
  } catch {
    return { ok: false, error: "Network error while requesting reset code. Please try again." };
  }
}

export async function confirmPasswordReset(params: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch("/api/ecm/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "confirm_reset",
        email: params.email.trim().toLowerCase(),
        code: params.code.trim(),
        new_password: params.newPassword,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not reset password." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error while updating password. Please try again." };
  }
}

export async function createClientEntity(
  currentOrg: EcmUserAccount,
  input: {
    companyName: string;
    entityCode?: string;
    replyToEmail?: string;
  }
): Promise<{ ok: boolean; error?: string; entity?: EcmUserAccount; ws?: EcmWorkspaceState }> {
  const cleanName = input.companyName.trim();
  if (!cleanName) return { ok: false, error: "Enter a client or subsidiary entity name." };
  const ownerEmail = (currentOrg.parentEmail || currentOrg.email).trim().toLowerCase();
  const existing = listEntitiesForUser(ownerEmail);
  if (existing.some((e) => e.companyName.trim().toLowerCase() === cleanName.toLowerCase())) {
    return { ok: false, error: `An entity named "${cleanName}" already exists.` };
  }

  const endpoint = getValidateEndpoint();
  if (!endpoint) {
    return { ok: false, error: "Cloud endpoint unavailable." };
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "create_child_entity",
        org_id: currentOrg.id,
        company_name: cleanName,
        entity_code: input.entityCode?.trim().toUpperCase() || undefined,
        reply_to_email: input.replyToEmail?.trim().toLowerCase() || currentOrg.replyToEmail || ownerEmail,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      entity?: EcmUserAccount;
    };
    if (!res.ok || !data?.ok || !data.entity?.id) {
      return { ok: false, error: data?.error || "Could not create client entity in cloud." };
    }
    const entity: EcmUserAccount = data.entity;
    saveOrgProfile(entity);
    const ws = loadOrInitWorkspace(entity);
    return { ok: true, entity, ws };
  } catch {
    return { ok: false, error: "Network error while creating client entity." };
  }
}

export function switchActiveEntity(targetOrg: EcmUserAccount): EcmWorkspaceState {
  setActiveOrg(targetOrg);
  return loadOrInitWorkspace(targetOrg);
}

export async function removeClientEntity(
  currentOrg: EcmUserAccount,
  targetOrgId: string
): Promise<{ ok: boolean; error?: string; nextOrg?: EcmUserAccount; nextWs?: EcmWorkspaceState }> {
  const ownerEmail = (currentOrg.parentEmail || currentOrg.email).trim().toLowerCase();
  const entities = listEntitiesForUser(ownerEmail);
  if (entities.length <= 1) {
    return { ok: false, error: "You must keep at least one active workspace entity." };
  }
  const target = entities.find((e) => e.id === targetOrgId);
  if (!target) return { ok: false, error: "Entity not found." };
  if (target.isPrimaryEntity) {
    return { ok: false, error: "Primary root workspace cannot be deleted." };
  }

  const endpoint = getValidateEndpoint();
  if (!endpoint) {
    return { ok: false, error: "Cloud endpoint unavailable." };
  }

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "delete_child_entity",
        org_id: currentOrg.id,
        target_org_id: targetOrgId,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not remove client entity from cloud." };
    }
  } catch {
    return { ok: false, error: "Network error while removing client entity." };
  }

  deleteOrgProfile(targetOrgId);
  const remaining = listEntitiesForUser(ownerEmail);
  const nextOrg = currentOrg.id === targetOrgId ? remaining[0] : currentOrg;
  setActiveOrg(nextOrg);
  const nextWs = loadOrInitWorkspace(nextOrg);
  return { ok: true, nextOrg, nextWs };
}

export function signInExistingWorkspace(emailInput: string): {
  ok: boolean;
  error?: string;
  account?: EcmUserAccount;
} {
  const email = emailInput.trim().toLowerCase();
  if (!email || !email.includes("@")) return { ok: false, error: "Enter a valid work email address." };
  const entities = listEntitiesForUser(email);
  const match = entities[0] || listStoredOrgs().find((a) => a.email === email);
  if (!match) {
    return { ok: false, error: "No workspace found for that email. Sign up first to create one." };
  }
  setActiveOrg(match);
  return { ok: true, account: match };
}

export async function ensureServerSession(emailInput: string): Promise<boolean> {
  const email = (emailInput || "").trim().toLowerCase();
  if (!email || !email.includes("@")) return false;
  try {
    const res = await fetch("/api/ecm/session/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ email }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function acceptTeamInviteWithCloud(
  emailInput: string,
  inviteToken: string,
  passwordInput: string,
  rememberMe = true
): Promise<{ ok: boolean; code?: string; error?: string; account?: EcmUserAccount }> {
  const email = emailInput.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { ok: false, error: "Enter a valid work email address." };
  }
  try {
    const res = await fetch("/api/ecm/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "accept_invite",
        email,
        invite_token: inviteToken.trim(),
        password: passwordInput,
        remember_me: rememberMe,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        code: typeof data?.code === "string" ? data.code : undefined,
        error: data?.error || "Could not accept invitation.",
      };
    }
    // Hydrate the shared parent workspace immediately
    const hydrated = await signInWorkspaceWithCloud(email, undefined, rememberMe);
    if (hydrated.ok && hydrated.account) {
      return { ok: true, account: hydrated.account };
    }
    return { ok: false, error: hydrated.error || "Account activated, please sign in." };
  } catch {
    return { ok: false, error: "Could not reach the authentication service." };
  }
}

export async function signInWorkspaceWithCloud(
  emailInput: string,
  passwordInput?: string,
  rememberMe = true
): Promise<{
  ok: boolean;
  error?: string;
  account?: EcmUserAccount;
  restoredFromCloud?: boolean;
}> {
  const email = emailInput.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { ok: false, error: "Enter a valid work email address." };
  }

  try {
    if (typeof passwordInput === "string") {
      const authRes = await fetch("/api/ecm/auth/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        signal: AbortSignal.timeout(12000),
        body: JSON.stringify({
          action: "login",
          email,
          password: passwordInput,
          remember_me: rememberMe,
        }),
      });
      const authData = await authRes.json().catch(() => ({}));
      if (!authRes.ok || !authData?.ok) {
        if (authRes.status === 401 || authData?.code === "invalid_password") {
          return {
            ok: false,
            error:
              authData?.error ||
              "Incorrect password. Double-check your password or click \"Forgot password?\".",
          };
        }
        if (authRes.status === 429) {
          return {
            ok: false,
            error: authData?.error || "Too many sign-in attempts. Please wait a few minutes.",
          };
        }
        if (authRes.status === 400) {
          return {
            ok: false,
            error: authData?.error || "Enter your password (at least 6 characters).",
          };
        }
        if (authRes.status === 404 || authData?.code === "not_found" || authData?.code === "account_deleted") {
          for (const stale of listStoredOrgs()) {
            if (stale.email.toLowerCase() === email) {
              deleteOrgProfile(stale.id);
            }
          }
          return {
            ok: false,
            error: authData?.error || "No account found for this email address.",
          };
        }
        return {
          ok: false,
          error: authData?.error || "Sign-in failed. Please check your credentials.",
        };
      }
      if (authData?.org?.id) {
        const hydratedOrg: EcmUserAccount = {
          ...authData.org,
          email: authData.org.email || email,
          parentEmail: authData.org.parentEmail || email,
          authMode: "supabase",
        };
        saveOrgProfile(hydratedOrg);
        loadOrInitWorkspace(hydratedOrg);
        setActiveOrg(hydratedOrg);
        return { ok: true, account: hydratedOrg, restoredFromCloud: true };
      }
    } else {
      await ensureServerSession(email);
    }
    const endpoint = getValidateEndpoint();
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        action: "list_user_workspaces",
        org_email: email,
      }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      const workspaces = (data?.workspaces || []) as EcmWorkspaceState[];
      if (workspaces.length > 0) {
        let primaryOrg: EcmUserAccount | null = null;
        for (const snap of workspaces) {
          if (!snap?.org?.id) continue;
          const hydratedOrg: EcmUserAccount = {
            ...snap.org,
            email: snap.org.email || email,
            parentEmail: snap.org.parentEmail || email,
            authMode: "supabase",
          };
          const hydratedWs = ensureTeamInitialized({
            ...snap,
            org: hydratedOrg,
          });
          saveOrgProfile(hydratedOrg);
          writeOrgWorkspace(hydratedWs);
          if (hydratedOrg.isPrimaryEntity !== false && !primaryOrg) {
            primaryOrg = hydratedOrg;
          }
        }
        const chosen = primaryOrg || workspaces[0].org;
        if (chosen) {
          setActiveOrg({ ...chosen, authMode: "supabase" });
          return { ok: true, account: chosen, restoredFromCloud: true };
        }
      }
    }
  } catch {
    // Fall back to local browser storage if offline
  }

  // Never allow localStorage-only sign-in when server verification fails

  return {
    ok: false,
    error: "No account found for that email address. Please sign up first to create your workspace.",
  };
}

export function parseCcEmails(input?: string | string[], primaryEmail?: string): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input)
    ? input
    : input.split(/[,;\n]+/);
  const primary = (primaryEmail || "").trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const clean = item.trim().toLowerCase();
    if (!clean || !clean.includes("@") || clean === primary || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function parseAdditionalStates(input?: string | string[], primaryState?: string): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : input.split(/[,;\s\n]+/);
  const primary = (primaryState || "").trim().toUpperCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const clean = item.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 2);
    if (clean.length !== 2 || clean === primary || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function parseCustomerLabels(input?: string | string[]): string[] {
  if (!input) return [];
  const rawList = Array.isArray(input) ? input : input.split(/[,;\n]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of rawList) {
    const clean = item.trim().replace(/\s+/g, " ").toUpperCase().slice(0, 28);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export interface EcmPortalLinkPayload {
  v: string; // vendor company
  ve: string; // vendor reply-to email
  c: string; // customer company
  ce: string; // invited primary email
  cc?: string[]; // invited CC emails
  s: string; // primary state
  as?: string[]; // additional states
  f: string; // expected form
  t: EcmExemptionType;
  exp: number; // expiry epoch ms (14 days)
  bh?: string; // branding headline
  bn?: string; // branding note
  bc?: string; // branding accent color
  rv?: 1; // revision / correction mode
  fr?: string; // reviewer correction reason
}

function toBase64Url(str: string): string {
  try {
    const bytes = new TextEncoder().encode(str);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  } catch {
    return "";
  }
}

function fromBase64Url(b64: string): string | null {
  try {
    const padded = b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64.length % 4)) % 4);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

export function decodePortalPayload(encoded: string | null): EcmPortalLinkPayload | null {
  if (!encoded) return null;
  const json = fromBase64Url(encoded);
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as EcmPortalLinkPayload;
    if (!parsed?.v || !parsed?.c || !parsed?.ce) return null;
    return parsed;
  } catch {
    return null;
  }
}

const USED_TOKENS_KEY = "st_ecm_used_tokens_v1";

export function markPortalTokenUsed(token: string) {
  if (typeof window === "undefined" || !token) return;
  try {
    const raw = window.localStorage.getItem(USED_TOKENS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    map[token] = new Date().toISOString();
    window.localStorage.setItem(USED_TOKENS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getPortalTokenUsedAt(token: string): string | null {
  if (typeof window === "undefined" || !token) return null;
  try {
    const raw = window.localStorage.getItem(USED_TOKENS_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    return map[token] || null;
  } catch {
    return null;
  }
}

export function buildBuyerUploadLink(
  token: string,
  customer?: Partial<EcmCustomer>,
  org?: Partial<EcmUserAccount>,
  branding?: Partial<EcmBrandingSettings>,
  revisionReason?: string
): string {
  const envAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : envAppUrl || "https://app.saastaxcalc.com";
  const isLocal = /localhost|127\.0\.0\.1/i.test(origin);
  const base = isLocal ? origin : envAppUrl || "https://app.saastaxcalc.com";
  const isRevision = Boolean(revisionReason) || customer?.status === "needs_fix";
  let url = `${base}/upload/?token=${encodeURIComponent(token)}${isRevision ? "&mode=revise" : ""}`;
  if (customer && org && customer.companyName && customer.contactEmail) {
    try {
      const resolvedReason = revisionReason || customer.certificate?.reviewerNotes || undefined;
      const payload: EcmPortalLinkPayload = {
        v: org.companyName || "Vendor",
        ve: org.replyToEmail || org.email || "",
        c: customer.companyName,
        ce: customer.contactEmail,
        cc: customer.ccEmails,
        s: customer.stateCode || "CA",
        as: customer.additionalStates,
        f: customer.expectedForm || "State Exemption Certificate",
        t: customer.exemptionType || "resale",
        exp: Date.now() + 180 * 24 * 3600 * 1000,
        bh: branding?.portalHeadline,
        bn: branding?.portalNote,
        bc: branding?.accentColor,
        ...(isRevision ? { rv: 1 as const, fr: resolvedReason } : {}),
      };
      const b64 = toBase64Url(JSON.stringify(payload));
      if (b64) {
        url += `&p=${b64}`;
      }
    } catch {
      // ignore
    }
  }
  return url;
}

export function renderEmailTemplate(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => vars[key] ?? "");
}

export function composeAutomatedEmail(params: {
  org: EcmUserAccount;
  customer: EcmCustomer;
  emailType: EcmEmailType;
  fixReason?: string;
  branding?: EcmBrandingSettings;
  customNote?: string;
}): { subject: string; bodyText: string } {
  const uploadUrl = buildBuyerUploadLink(
    params.customer.uploadToken,
    params.customer,
    params.org,
    params.branding,
    params.emailType === "fix_requested"
      ? params.fixReason || params.customer.certificate?.reviewerNotes || "Please submit a corrected exemption certificate."
      : undefined
  );
  const greeting = params.customer.contactName
    ? `Hi ${params.customer.contactName},`
    : `Hello ${params.customer.companyName} Accounts Payable Team,`;
  const extraStates = parseAdditionalStates(params.customer.additionalStates, params.customer.stateCode);
  const stateLabel = extraStates.length > 0
    ? `${params.customer.stateCode} (+ ${extraStates.join(", ")})`
    : params.customer.stateCode;
  const signature =
    params.branding?.emailFooterSignature?.trim() || `${params.org.companyName} Compliance Team`;
  const templateVars: Record<string, string> = {
    company: params.org.companyName,
    customer: params.customer.companyName,
    contact: params.customer.contactName || "Accounts Payable Team",
    state: stateLabel,
    form: params.customer.certificate?.formNumber || params.customer.expectedForm,
    expiry: params.customer.certificate?.expirationDate || "upcoming",
  };

  if (params.emailType === "initial_request") {
    const customSubject = params.branding?.emailSubjectTemplate?.trim();
    const customIntro = params.branding?.emailIntroTemplate?.trim();
    const stateRule = getStateComplianceRule(params.customer.stateCode, params.customer.exemptionType);
    const subject = customSubject
      ? renderEmailTemplate(customSubject, templateVars)
      : `Action Required: ${stateLabel} Exemption Certificate — ${params.org.companyName}`;
    const defaultIntro =
      params.customer.exemptionType === "buyer_select"
        ? `To keep ${params.customer.companyName} tax-exempt for ${stateLabel}, confirm your exemption reason and submit your certificate using the secure link below (no login required):`
        : stateRule.submissionMode === "upload_only"
        ? `To keep ${params.customer.companyName} tax-exempt for ${stateLabel}, please upload a copy of your official state-issued ${stateRule.officialFormName} using the secure link below (no login required):`
        : `To keep ${params.customer.companyName} tax-exempt for ${stateLabel} (${stateRule.officialFormName}), upload your existing PDF or complete and e-sign your certificate below (no login required):`;
    const intro = customIntro ? renderEmailTemplate(customIntro, templateVars) : defaultIntro;
    const extraNote = params.customNote?.trim() ? `\n\nNote from ${params.org.companyName}: ${params.customNote.trim()}` : "";
    return {
      subject,
      bodyText: `${greeting}\n\n${intro}${extraNote}\n\n${uploadUrl}\n\nBest regards,\n${signature}`,
    };
  }
  if (params.emailType === "fix_requested") {
    const extraNote = params.customNote?.trim() ? `\n\nAdditional note: ${params.customNote.trim()}` : "";
    return {
      subject: `Revision Requested: ${stateLabel} Exemption Certificate — ${params.org.companyName}`,
      bodyText: `${greeting}\n\nWe reviewed your ${stateLabel} exemption certificate and need a revised copy to keep your account tax-exempt:\n\nRequired correction: ${params.fixReason || "Missing signature, Tax ID, or valid expiration date."}${extraNote}\n\nUse this dedicated revision link to upload or e-sign your updated certificate:\n\n${uploadUrl}\n\nThank you,\n${signature}`,
    };
  }
  if (params.emailType === "approved_confirmation") {
    return {
      subject: `Approved: ${stateLabel} Exemption Certificate — ${params.org.companyName}`,
      bodyText: `${greeting}\n\nYour ${stateLabel} exemption certificate (${params.customer.certificate?.formNumber || params.customer.expectedForm}) is approved and stored for audit compliance. We will automatically notify you 60 days before renewal.\n\nBest regards,\n${signature}`,
    };
  }
  const windowLabel =
    params.emailType === "reminder_60d"
      ? "in 60 days"
      : params.emailType === "reminder_30d"
      ? "in 30 days"
      : "within 7 days";
  const extraNote = params.customNote?.trim() ? `\n\nNote from ${params.org.companyName}: ${params.customNote.trim()}` : "";
  return {
    subject: `Renewal Reminder (${windowLabel}): ${stateLabel} Exemption Certificate — ${params.org.companyName}`,
    bodyText: `${greeting}\n\nYour ${stateLabel} exemption certificate expires ${windowLabel} (${params.customer.certificate?.expirationDate || "upcoming"}). Upload your renewed copy here so sales tax is not applied to future invoices:${extraNote}\n\n${uploadUrl}\n\nThank you,\n${signature}`,
  };
}

export function saveWorkspaceBranding(
  ws: EcmWorkspaceState,
  branding: EcmBrandingSettings,
  options?: { deferCloudSave?: boolean }
): EcmWorkspaceState {
  const nowIso = new Date().toISOString();
  const nextBranding: EcmBrandingSettings = {
    ...(ws.branding || {}),
  };
  const setOrDelete = (key: keyof EcmBrandingSettings, val?: string) => {
    const trimmed = val?.trim();
    if (trimmed) {
      (nextBranding as Record<string, unknown>)[key] = trimmed;
    } else {
      delete (nextBranding as Record<string, unknown>)[key];
    }
  };
  setOrDelete("logoUrl", branding.logoUrl);
  if (branding.logoStoragePath !== undefined) {
    setOrDelete("logoStoragePath", branding.logoStoragePath);
  }
  setOrDelete("accentColor", branding.accentColor);
  setOrDelete("portalHeadline", branding.portalHeadline);
  setOrDelete("portalNote", branding.portalNote);
  setOrDelete("emailSubjectTemplate", branding.emailSubjectTemplate);
  setOrDelete("emailIntroTemplate", branding.emailIntroTemplate);
  setOrDelete("emailFooterSignature", branding.emailFooterSignature);
  nextBranding.senderDisplayFormat = branding.senderDisplayFormat || "via_platform";
  if (typeof branding.portalEnabled === "boolean") {
    nextBranding.portalEnabled = branding.portalEnabled;
  }

  const updatedWs: EcmWorkspaceState = {
    ...ws,
    branding: nextBranding,
    auditEvents: [
      {
        id: randomId("aud"),
        actor: getActiveTeamMember(ws).actorLabel,
        action: "BRANDING_UPDATED",
        details: `Updated portal branding & email templates for ${ws.org.companyName}.`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  writeOrgWorkspace(updatedWs);
  if (!options?.deferCloudSave) void syncWorkspaceToCloud(updatedWs);
  return updatedWs;
}

export function sendAutomatedEmail(
  ws: EcmWorkspaceState,
  customer: EcmCustomer,
  emailType: EcmEmailType,
  fixReason?: string,
  recipientsOverride?: { to: string; cc?: string[]; customNote?: string }
): { updatedWs: EcmWorkspaceState; log: EcmEmailLog } {
  const { subject, bodyText } = composeAutomatedEmail({
    org: ws.org,
    customer,
    emailType,
    fixReason,
    branding: ws.branding,
    customNote: recipientsOverride?.customNote,
  });
  const nowIso = new Date().toISOString();
  const urgentState = getMostUrgentActiveCertificate(customer)?.cert?.stateCode || customer.stateCode;
  const resolvedDefault = resolveCustomerReminderRecipients(customer, urgentState);
  const primaryTo = (recipientsOverride?.to || resolvedDefault.to || customer.contactEmail).trim().toLowerCase();
  const ccList = recipientsOverride
    ? parseCcEmails(recipientsOverride.cc || [], primaryTo)
    : resolvedDefault.cc;
  const log: EcmEmailLog = {
    id: randomId("eml"),
    customerId: customer.id,
    recipientEmail: primaryTo,
    ccEmails: ccList.length > 0 ? ccList : undefined,
    recipientCompany: customer.companyName,
    emailType,
    subject,
    bodyText,
    deliveryStatus: "queued",
    sentAt: nowIso,
  };
  const ccAuditSuffix = ccList.length > 0 ? ` (CC: ${ccList.join(", ")})` : "";
  const { actorLabel } = getActiveTeamMember(ws);
  const audit: EcmAuditEvent = {
    id: randomId("aud"),
    customerId: customer.id,
    actor: actorLabel,
    action: `EMAIL_${emailType.toUpperCase()}`,
    details: `Automated email logged for ${primaryTo}${ccAuditSuffix}: "${subject}"`,
    createdAt: nowIso,
  };
  const updatedWs: EcmWorkspaceState = {
    ...ws,
    customers: ws.customers.map((c) =>
      c.id === customer.id ? { ...c, lastRemindedAt: nowIso, updatedAt: nowIso } : c
    ),
    emailLogs: [log, ...ws.emailLogs],
    auditEvents: [audit, ...ws.auditEvents],
  };
  writeOrgWorkspace(updatedWs);
  return { updatedWs, log };
}

export function runExpiryReminderSweep(ws: EcmWorkspaceState): { updatedWs: EcmWorkspaceState; sentCount: number } {
  let current = ws;
  let sentCount = 0;
  for (const c of ws.customers) {
    const liveStatus = computeLiveCustomerStatus(c);
    if (liveStatus === "missing") {
      current = sendAutomatedEmail(current, c, "initial_request").updatedWs;
      sentCount++;
    } else if (liveStatus === "expiring_soon" || liveStatus === "expired") {
      const days = daysUntilDate(getMostUrgentActiveCertificate(c)?.cert?.expirationDate || c.certificate?.expirationDate || "");
      const t: EcmEmailType =
        days !== null && days <= 7 ? "reminder_7d" : days !== null && days <= 30 ? "reminder_30d" : "reminder_60d";
      current = sendAutomatedEmail(current, c, t).updatedWs;
      sentCount++;
    }
  }
  return { updatedWs: current, sentCount };
}

export function addExemptCustomer(
  ws: EcmWorkspaceState,
  input: {
    customerCode?: string;
    companyName: string;
    contactName: string;
    contactEmail: string;
    ccEmails?: string | string[];
    stateCode: string;
    additionalStates?: string | string[];
    exemptionType: EcmExemptionType;
    expectedForm?: string;
    labels?: string | string[];
    internalNotes?: string;
    existingExpiryDate?: string;
    existingTaxId?: string;
    skipCloudSync?: boolean;
  }
): { updatedWs: EcmWorkspaceState; customer: EcmCustomer } {
  const nowIso = new Date().toISOString();
  const custId = randomId("cust");
  const primaryState = input.stateCode.toUpperCase();
  const expectedForm =
    input.expectedForm?.trim() ||
    getStateComplianceRule(primaryState, input.exemptionType).officialFormName ||
    EXEMPTION_TYPE_LABELS[input.exemptionType].defaultForm;

  const hasLegacyMetadata = Boolean(input.existingExpiryDate?.trim() || input.existingTaxId?.trim());
  const extraStates = parseAdditionalStates(input.additionalStates, primaryState);
  const migratedCert: EcmCertificate | undefined = hasLegacyMetadata
    ? {
        id: randomId("cert"),
        customerId: custId,
        fileName: "Migrated_From_CSV_No_PDF_Yet.txt",
        mimeType: "text/plain",
        fileSizeBytes: 0,
        formNumber: expectedForm,
        buyerLegalName: input.companyName.trim(),
        stateCode: primaryState,
        taxId: input.existingTaxId?.trim() || "",
        hasSignature: true,
        signedDate: "",
        expirationDate: input.existingExpiryDate?.trim() || "",
        validationScore: input.existingTaxId?.trim() ? 80 : 60,
        validationIssues: [
          {
            severity: "warning",
            code: "CSV_MIGRATED_NO_PDF",
            message: "Metadata imported from CSV — request a signed PDF copy via Portal for full audit defense.",
          },
        ],
        reviewStatus: "approved",
        uploadedAt: nowIso,
      }
    : undefined;

  const primaryEmail = input.contactEmail.trim().toLowerCase();
  const ccList = parseCcEmails(input.ccEmails, primaryEmail);
  const labelList = parseCustomerLabels(input.labels);
  const cleanCode = input.customerCode?.trim().toUpperCase() || undefined;
  const cleanNotes = input.internalNotes?.trim() || undefined;
  const customer: EcmCustomer = {
    id: custId,
    customerCode: cleanCode,
    companyName: input.companyName.trim(),
    contactName: input.contactName.trim(),
    contactEmail: primaryEmail,
    ccEmails: ccList.length > 0 ? ccList : undefined,
    stateCode: primaryState,
    additionalStates: extraStates.length > 0 ? extraStates : undefined,
    exemptionType: input.exemptionType,
    expectedForm,
    labels: labelList.length > 0 ? labelList : undefined,
    internalNotes: cleanNotes,
    uploadToken: randomId("req"),
    status: "missing",
    createdAt: nowIso,
    updatedAt: nowIso,
    certificate: migratedCert,
  };
  customer.status = computeLiveCustomerStatus(customer);

  const updatedWs: EcmWorkspaceState = {
    ...ws,
    customers: [customer, ...ws.customers],
    auditEvents: [
      {
        id: randomId("aud"),
        customerId: customer.id,
        actor: getActiveTeamMember(ws).actorLabel,
        action: "CUSTOMER_ADDED",
        details: `Added exempt customer ${customer.companyName} (${customer.stateCode} — ${customer.expectedForm})${hasLegacyMetadata ? " with migrated CSV expiry/Tax ID" : ""}.`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  writeOrgWorkspace(updatedWs);
  if (!input.skipCloudSync) {
    void syncWorkspaceToCloud(updatedWs);
  }
  return { updatedWs, customer };
}

export function findCustomerByToken(token: string): { ws: EcmWorkspaceState; customer: EcmCustomer } | null {
  if (typeof window === "undefined" || !token) return null;
  for (const org of listStoredOrgs()) {
    const ws = loadOrInitWorkspace(org);
    const match = ws.customers.find((c) => c.uploadToken === token);
    if (match) return { ws, customer: match };
  }
  return null;
}

export function submitBuyerUpload(params: {
  token: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileDataUrl?: string;
  buyerLegalName: string;
  stateCode: string;
  formNumber: string;
  taxId: string;
  hasSignature: boolean;
  signedDate: string;
  expirationDate: string;
  confirmedExemptionType?: EcmExemptionType;
  submittedByName?: string;
  submittedByEmail?: string;
}): { ok: boolean; error?: string; cert?: EcmCertificate; customer?: EcmCustomer } {
  const found = findCustomerByToken(params.token);
  if (!found) return { ok: false, error: "Upload link not found. Ask your vendor for a fresh request link." };

  const { ws, customer } = found;
  const effectiveType =
    params.confirmedExemptionType && params.confirmedExemptionType !== "buyer_select"
      ? params.confirmedExemptionType
      : customer.exemptionType;
  const validation = validateCertificateSubmission({
    buyerLegalName: params.buyerLegalName,
    stateCode: params.stateCode,
    expectedStateCode: customer.stateCode,
    formNumber: params.formNumber,
    taxId: params.taxId,
    hasSignature: params.hasSignature,
    signedDate: params.signedDate,
    expirationDate: params.expirationDate,
    exemptionType: effectiveType,
  });

  const nowIso = new Date().toISOString();
  const formFamily = detectCertificateFormFamily(params.formNumber);
  const primarySt = params.stateCode.toUpperCase();
  const claimedStates =
    formFamily === "state_specific"
      ? [primarySt]
      : Array.from(new Set([primarySt, ...(customer.additionalStates || []).map((s) => s.toUpperCase())]));
  const stateEvaluations = evaluateMultiStateFormAcceptance({
    formNumber: params.formNumber.trim(),
    exemptionType: effectiveType,
    claimedStates,
    primaryStateCode: primarySt,
  });

  const cert: EcmCertificate = {
    id: randomId("cert"),
    customerId: customer.id,
    fileName: params.fileName,
    mimeType: params.mimeType,
    fileSizeBytes: params.fileSizeBytes,
    fileDataUrl: params.fileDataUrl,
    formNumber: params.formNumber.trim(),
    formFamily,
    exemptionType: effectiveType,
    buyerLegalName: params.buyerLegalName.trim(),
    stateCode: primarySt,
    coveredStates: claimedStates,
    stateEvaluations,
    taxId: params.taxId.trim(),
    hasSignature: params.hasSignature,
    signedDate: params.signedDate,
    expirationDate: params.expirationDate,
    validationScore: validation.score,
    validationIssues: validation.issues,
    reviewStatus: "pending_review",
    uploadedAt: nowIso,
    confirmedExemptionType: effectiveType !== "buyer_select" ? effectiveType : undefined,
    ...(params.submittedByName?.trim() ? { submittedByName: params.submittedByName.trim() } : {}),
    ...(params.submittedByEmail?.trim() ? { submittedByEmail: params.submittedByEmail.trim().toLowerCase() } : {}),
  };

  const priorCerts = getCustomerCertificates(customer);
  // Replace an existing pending/rejected cert for the same state+form, or append as a new state certificate
  const nextCerts = [
    cert,
    ...priorCerts.filter(
      (existing) =>
        !(existing.stateCode === cert.stateCode && existing.formNumber === cert.formNumber)
    ),
  ];

  // Auto-link portal submitter to associatedUsers if they aren't already listed
  let nextAssociatedUsers = customer.associatedUsers ? [...customer.associatedUsers] : [];
  let nextCcEmails = customer.ccEmails;
  const cleanSubEmail = (params.submittedByEmail || "").trim().toLowerCase();
  const cleanSubName = (params.submittedByName || "").trim();
  const primaryLower = (customer.contactEmail || "").trim().toLowerCase();
  if (
    cleanSubEmail &&
    cleanSubEmail.includes("@") &&
    cleanSubEmail !== primaryLower &&
    !nextAssociatedUsers.some((u) => (u.email || "").trim().toLowerCase() === cleanSubEmail) &&
    nextAssociatedUsers.length < MAX_ASSOCIATED_USERS_PER_CUSTOMER
  ) {
    const activeReminderCount = nextAssociatedUsers.filter((u) => u.receivesReminders !== false).length;
    nextAssociatedUsers = [
      ...nextAssociatedUsers,
      {
        id: randomId("usr"),
        name: cleanSubName || cleanSubEmail.split("@")[0],
        email: cleanSubEmail,
        role: "Portal Submitter",
        receivesReminders: activeReminderCount < 3,
        assignedStates: [primarySt],
        source: "portal_upload",
        addedAt: nowIso,
      },
    ];
    nextCcEmails = deriveReminderCcEmails(nextAssociatedUsers, customer.contactEmail);
  }

  const updatedCustomer: EcmCustomer = {
    ...customer,
    exemptionType: effectiveType,
    expectedForm: cert.formNumber || customer.expectedForm,
    status: validation.recommendedStatus,
    updatedAt: nowIso,
    certificate: cert,
    certificates: nextCerts,
    ...(nextAssociatedUsers.length > 0 ? { associatedUsers: nextAssociatedUsers } : {}),
    ...(nextCcEmails ? { ccEmails: nextCcEmails } : {}),
  };
  const firstIdx = ws.emailLogs.findIndex((x) => x.customerId === customer.id);
  const updatedLogs = ws.emailLogs.map((l, idx) => (idx === firstIdx ? { ...l, deliveryStatus: "uploaded" as const } : l));

  const nextWs: EcmWorkspaceState = {
    ...ws,
    customers: ws.customers.map((c) => (c.id === customer.id ? updatedCustomer : c)),
    emailLogs: updatedLogs,
    auditEvents: [
      {
        id: randomId("aud"),
        customerId: customer.id,
        actor: customer.contactEmail,
        action: "CERTIFICATE_UPLOADED",
        details: `Buyer uploaded ${cert.fileName} (${cert.formNumber}, score ${cert.validationScore}/100).`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  writeOrgWorkspace(nextWs);
  void syncWorkspaceToCloud(nextWs);

  return { ok: true, cert, customer: updatedCustomer };
}

export function addCertificateToCustomer(
  ws: EcmWorkspaceState,
  customerId: string,
  params: {
    stateCode: string;
    coveredStates?: string[];
    exemptionType: EcmExemptionType;
    formNumber: string;
    taxId: string;
    signedDate: string;
    expirationDate: string;
    fileName?: string;
    fileDataUrl?: string;
    autoApprove?: boolean;
  }
): EcmWorkspaceState {
  const nowIso = new Date().toISOString();
  const target = ws.customers.find((c) => c.id === customerId);
  if (!target) return ws;

  const primarySt = params.stateCode.trim().toUpperCase();
  const formFamily = detectCertificateFormFamily(params.formNumber);
  const claimed = Array.from(
    new Set(
      (params.coveredStates && params.coveredStates.length > 0 ? params.coveredStates : [primarySt])
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    )
  );
  const stateEvaluations = evaluateMultiStateFormAcceptance({
    formNumber: params.formNumber.trim(),
    exemptionType: params.exemptionType,
    claimedStates: claimed,
    primaryStateCode: primarySt,
  });

  const newCert: EcmCertificate = {
    id: randomId("cert"),
    customerId: target.id,
    fileName: params.fileName || `${target.companyName.replace(/[^a-zA-Z0-9]+/g, "_")}_${primarySt}_${params.formNumber.replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`,
    mimeType: "application/pdf",
    fileSizeBytes: 0,
    fileDataUrl: params.fileDataUrl,
    formNumber: params.formNumber.trim(),
    formFamily,
    exemptionType: params.exemptionType,
    buyerLegalName: target.companyName,
    stateCode: primarySt,
    coveredStates: claimed,
    stateEvaluations,
    taxId: params.taxId.trim(),
    hasSignature: true,
    signedDate: params.signedDate || nowIso.slice(0, 10),
    expirationDate: params.expirationDate || "",
    validationScore: stateEvaluations.some((e) => e.status === "not_accepted") ? 72 : 96,
    validationIssues: stateEvaluations
      .filter((e) => e.status === "not_accepted" || e.status === "conditional")
      .map((e) => ({
        severity: e.status === "not_accepted" ? ("error" as const) : ("warning" as const),
        code: e.status === "not_accepted" ? "STATE_FORM_NOT_ACCEPTED" : "STATE_FORM_CONDITIONAL",
        message: `${e.stateCode}: ${e.reason}`,
      })),
    reviewStatus: params.autoApprove ? "approved" : "pending_review",
    reviewedAt: params.autoApprove ? nowIso : undefined,
    uploadedAt: nowIso,
  };

  const priorCerts = getCustomerCertificates(target);
  const nextCerts = [newCert, ...priorCerts];
  const mergedAdditional = Array.from(
    new Set([...(target.additionalStates || []), ...claimed.filter((s) => s !== target.stateCode)])
  );
  const updatedCustomer: EcmCustomer = {
    ...target,
    additionalStates: mergedAdditional.length > 0 ? mergedAdditional : target.additionalStates,
    certificate: newCert,
    certificates: nextCerts,
    updatedAt: nowIso,
  };
  updatedCustomer.status = computeLiveCustomerStatus(updatedCustomer);

  const nextWs: EcmWorkspaceState = {
    ...ws,
    customers: ws.customers.map((c) => (c.id === customerId ? updatedCustomer : c)),
    auditEvents: [
      {
        id: randomId("aud"),
        customerId,
        actor: getActiveTeamMember(ws).actorLabel,
        action: "CERTIFICATE_ADDED",
        details: `Added ${newCert.formNumber} covering ${claimed.join(", ")} for ${target.companyName}.`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  writeOrgWorkspace(nextWs);
  void syncWorkspaceToCloud(nextWs);
  return nextWs;
}

export function approveCertificate(
  ws: EcmWorkspaceState,
  customerId: string,
  notes?: string,
  certificateId?: string
): EcmWorkspaceState {
  const nowIso = new Date().toISOString();
  const target = ws.customers.find((c) => c.id === customerId);
  const allCerts = target ? getCustomerCertificates(target) : [];
  const chosen = certificateId
    ? allCerts.find((cert) => cert.id === certificateId)
    : target?.certificate || allCerts[0];
  if (!target || !chosen) return ws;
  const updatedCert: EcmCertificate = {
    ...chosen,
    reviewStatus: "approved",
    reviewerNotes: notes || "Approved after completeness verification.",
    reviewedAt: nowIso,
  };
  const nextCerts = allCerts.map((cert) => (cert.id === updatedCert.id ? updatedCert : cert));
  const updatedCustomer: EcmCustomer = {
    ...target,
    certificate: target.certificate?.id === updatedCert.id || !target.certificate ? updatedCert : target.certificate,
    certificates: nextCerts,
    updatedAt: nowIso,
  };
  updatedCustomer.status = computeLiveCustomerStatus(updatedCustomer);
  const nextWs: EcmWorkspaceState = {
    ...ws,
    customers: ws.customers.map((c) => (c.id === customerId ? updatedCustomer : c)),
    auditEvents: [
      {
        id: randomId("aud"),
        customerId,
        actor: getActiveTeamMember(ws).actorLabel,
        action: "CERTIFICATE_APPROVED",
        details: `Approved ${updatedCert.formNumber} for ${target.companyName} (${target.stateCode}).`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  const finalWs = sendAutomatedEmail(nextWs, updatedCustomer, "approved_confirmation").updatedWs;
  void syncWorkspaceToCloud(finalWs);
  return finalWs;
}

export function requestCertificateFix(
  ws: EcmWorkspaceState,
  customerId: string,
  fixReason: string,
  certificateId?: string
): EcmWorkspaceState {
  const nowIso = new Date().toISOString();
  const target = ws.customers.find((c) => c.id === customerId);
  const allCerts = target ? getCustomerCertificates(target) : [];
  const chosen = certificateId
    ? allCerts.find((cert) => cert.id === certificateId)
    : target?.certificate || allCerts[0];
  if (!target || !chosen) return ws;
  const updatedCert: EcmCertificate = {
    ...chosen,
    reviewStatus: "rejected",
    reviewerNotes: fixReason,
    reviewedAt: nowIso,
  };
  const nextCerts = allCerts.map((cert) => (cert.id === updatedCert.id ? updatedCert : cert));
  // Rotate uploadToken so the prior submitted link stays closed while the new revision link opens cleanly
  const updatedCustomer: EcmCustomer = {
    ...target,
    status: "needs_fix",
    uploadToken: randomId("req"),
    certificate: target.certificate?.id === updatedCert.id || !target.certificate ? updatedCert : target.certificate,
    certificates: nextCerts,
    updatedAt: nowIso,
  };
  const nextWs: EcmWorkspaceState = {
    ...ws,
    customers: ws.customers.map((c) => (c.id === customerId ? updatedCustomer : c)),
    auditEvents: [
      {
        id: randomId("aud"),
        customerId,
        actor: getActiveTeamMember(ws).actorLabel,
        action: "FIX_REQUESTED",
        details: `Requested fix from ${target.companyName}: ${fixReason}`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  const finalWs = sendAutomatedEmail(nextWs, updatedCustomer, "fix_requested", fixReason).updatedWs;
  void syncWorkspaceToCloud(finalWs);
  return finalWs;
}

export function updateExemptCustomer(
  ws: EcmWorkspaceState,
  customerId: string,
  updates: {
    customerCode?: string;
    companyName: string;
    contactName: string;
    contactEmail: string;
    ccEmails?: string | string[];
    stateCode: string;
    additionalStates?: string | string[];
    exemptionType: EcmExemptionType;
    expectedForm?: string;
    labels?: string | string[];
    internalNotes?: string;
  }
): EcmWorkspaceState {
  const nowIso = new Date().toISOString();
  const target = ws.customers.find((c) => c.id === customerId);
  if (!target) return ws;

  const primaryEmail = updates.contactEmail.trim().toLowerCase();
  const ccList = parseCcEmails(updates.ccEmails, primaryEmail);
  const primaryState = updates.stateCode.toUpperCase();
  const extraStates = parseAdditionalStates(updates.additionalStates, primaryState);
  const labelList = parseCustomerLabels(updates.labels);
  const cleanCode = updates.customerCode?.trim().toUpperCase() || undefined;
  const cleanNotes = updates.internalNotes?.trim() || undefined;
  const updatedCustomer: EcmCustomer = {
    ...target,
    customerCode: cleanCode,
    companyName: updates.companyName.trim(),
    contactName: updates.contactName.trim(),
    contactEmail: primaryEmail,
    ccEmails: ccList.length > 0 ? ccList : undefined,
    stateCode: primaryState,
    additionalStates: extraStates.length > 0 ? extraStates : undefined,
    exemptionType: updates.exemptionType,
    expectedForm:
      updates.expectedForm?.trim() || EXEMPTION_TYPE_LABELS[updates.exemptionType].defaultForm,
    labels: labelList.length > 0 ? labelList : undefined,
    internalNotes: cleanNotes,
    updatedAt: nowIso,
  };
  updatedCustomer.status = computeLiveCustomerStatus(updatedCustomer);

  const updatedWs: EcmWorkspaceState = {
    ...ws,
    customers: ws.customers.map((c) => (c.id === customerId ? updatedCustomer : c)),
    auditEvents: [
      {
        id: randomId("aud"),
        customerId,
        actor: getActiveTeamMember(ws).actorLabel,
        action: "CUSTOMER_UPDATED",
        details: `Updated ${updatedCustomer.companyName} (${updatedCustomer.stateCode} — ${updatedCustomer.expectedForm}).`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  writeOrgWorkspace(updatedWs);
  void syncWorkspaceToCloud(updatedWs);
  return updatedWs;
}

/**
 * Removes customers from the workspace on this device and records the audit entry.
 *
 * This does NOT delete anything in the cloud: call `fastDeleteCustomersInCloud` for that. Pass
 * `deferCloudSave` when the caller saves the result itself once the server has confirmed the
 * deletion, so the audit trail never records a deletion that did not happen.
 */
export function deleteExemptCustomers(
  ws: EcmWorkspaceState,
  customerIds: string[],
  options?: { deferCloudSave?: boolean }
): EcmWorkspaceState {
  const idSet = new Set(customerIds);
  const removed = ws.customers.filter((c) => idSet.has(c.id));
  if (removed.length === 0) return ws;

  const nowIso = new Date().toISOString();
  const names = removed.map((r) => r.companyName).slice(0, 4).join(", ");
  const extra = removed.length > 4 ? ` + ${removed.length - 4} more` : "";

  const updatedWs: EcmWorkspaceState = {
    ...ws,
    customers: ws.customers.filter((c) => !idSet.has(c.id)),
    auditEvents: [
      {
        id: randomId("aud"),
        actor: getActiveTeamMember(ws).actorLabel,
        action: "CUSTOMERS_DELETED",
        details: `Deleted ${removed.length} customer record(s): ${names}${extra}.`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };
  writeOrgWorkspace(updatedWs);
  if (!options?.deferCloudSave) {
    void syncWorkspaceToCloud(updatedWs, {
      deletedCustomerIds: removed.map((r) => r.id),
      deletedUploadTokens: removed.map((r) => r.uploadToken).filter(Boolean),
    });
  }
  return updatedWs;
}

export function bulkUpdateExemptCustomers(
  ws: EcmWorkspaceState,
  customerIds: string[],
  updates: {
    stateCode?: string;
    appendAdditionalStates?: string;
    exemptionType?: EcmExemptionType;
    expectedForm?: string;
    appendCcEmails?: string;
    appendLabels?: string;
    sendUpdatedEmail?: boolean;
  }
): EcmWorkspaceState {
  const idSet = new Set(customerIds);
  if (idSet.size === 0) return ws;

  const nowIso = new Date().toISOString();
  const appendedCc = parseCcEmails(updates.appendCcEmails);
  const appendedStates = parseAdditionalStates(updates.appendAdditionalStates);
  const appendedLabels = parseCustomerLabels(updates.appendLabels);
  const changedFields: string[] = [];
  if (updates.stateCode) changedFields.push(`state=${updates.stateCode.toUpperCase()}`);
  if (appendedStates.length > 0) changedFields.push(`+states=${appendedStates.join(",")}`);
  if (updates.exemptionType) changedFields.push(`type=${updates.exemptionType}`);
  if (updates.expectedForm?.trim()) changedFields.push(`form="${updates.expectedForm.trim()}"`);
  if (appendedCc.length > 0) changedFields.push(`+cc=${appendedCc.join(",")}`);
  if (appendedLabels.length > 0) changedFields.push(`+labels=${appendedLabels.join(",")}`);

  const updatedCustomers = ws.customers.map((c) => {
    if (!idSet.has(c.id)) return c;
    const nextPrimaryState = updates.stateCode ? updates.stateCode.toUpperCase() : c.stateCode;
    const nextType = updates.exemptionType || c.exemptionType;
    const nextForm = updates.expectedForm?.trim()
      ? updates.expectedForm.trim()
      : updates.exemptionType
      ? EXEMPTION_TYPE_LABELS[updates.exemptionType].defaultForm
      : c.expectedForm;
    const mergedCc = appendedCc.length > 0
      ? parseCcEmails([...(c.ccEmails || []), ...appendedCc], c.contactEmail)
      : c.ccEmails;
    const mergedStates = appendedStates.length > 0
      ? parseAdditionalStates([...(c.additionalStates || []), ...appendedStates], nextPrimaryState)
      : parseAdditionalStates(c.additionalStates, nextPrimaryState);
    const mergedLabels = appendedLabels.length > 0
      ? parseCustomerLabels([...(c.labels || []), ...appendedLabels])
      : c.labels;

    const updated: EcmCustomer = {
      ...c,
      ccEmails: mergedCc && mergedCc.length > 0 ? mergedCc : undefined,
      stateCode: nextPrimaryState,
      additionalStates: mergedStates.length > 0 ? mergedStates : undefined,
      exemptionType: nextType,
      expectedForm: nextForm,
      labels: mergedLabels && mergedLabels.length > 0 ? mergedLabels : undefined,
      updatedAt: nowIso,
    };
    updated.status = computeLiveCustomerStatus(updated);
    return updated;
  });

  let nextWs: EcmWorkspaceState = {
    ...ws,
    customers: updatedCustomers,
    auditEvents: [
      {
        id: randomId("aud"),
        actor: getActiveTeamMember(ws).actorLabel,
        action: "CUSTOMERS_BULK_UPDATED",
        details: `Bulk updated ${idSet.size} customer(s)${changedFields.length ? ` (${changedFields.join(", ")})` : ""}.`,
        createdAt: nowIso,
      },
      ...ws.auditEvents,
    ],
  };

  if (updates.sendUpdatedEmail) {
    for (const c of nextWs.customers) {
      if (idSet.has(c.id)) {
        nextWs = sendAutomatedEmail(nextWs, c, "initial_request").updatedWs;
      }
    }
  } else {
    writeOrgWorkspace(nextWs);
  }

  return nextWs;
}

export function inviteTeamMember(
  ws: EcmWorkspaceState,
  input: { name: string; email: string; role: EcmTeamRole }
): { ok: boolean; error?: string; updatedWs?: EcmWorkspaceState } {
  const normalized = ensureTeamInitialized(ws);
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim();
  if (!cleanName) return { ok: false, error: "Enter the staff member's full name." };
  if (!cleanEmail || !cleanEmail.includes("@")) return { ok: false, error: "Enter a valid work email address." };

  const members = normalized.teamMembers || [];
  if (members.some((m) => m.email === cleanEmail)) {
    return { ok: false, error: "A team member with this email already exists in the workspace." };
  }

  const nowIso = new Date().toISOString();
  const newMember: EcmTeamMember = {
    id: randomId("mem"),
    name: cleanName,
    email: cleanEmail,
    role: input.role,
    status: "active",
    addedAt: nowIso,
  };
  const { actorLabel } = getActiveTeamMember(normalized);
  const updatedWs: EcmWorkspaceState = {
    ...normalized,
    teamMembers: [...members, newMember],
    auditEvents: [
      {
        id: randomId("aud"),
        actor: actorLabel,
        action: "TEAM_MEMBER_ADDED",
        details: `Added ${newMember.name} (${newMember.email}) as ${ECM_ROLE_META[newMember.role].label}.`,
        createdAt: nowIso,
      },
      ...normalized.auditEvents,
    ],
  };
  writeOrgWorkspace(updatedWs);
  return { ok: true, updatedWs };
}

export function updateTeamMemberRole(
  ws: EcmWorkspaceState,
  memberId: string,
  role: EcmTeamRole
): { ok: boolean; error?: string; updatedWs?: EcmWorkspaceState } {
  const normalized = ensureTeamInitialized(ws);
  const members = normalized.teamMembers || [];
  const target = members.find((m) => m.id === memberId);
  if (!target) return { ok: false, error: "Team member not found." };
  if (target.role === "owner" && role !== "owner") {
    const ownerCount = members.filter((m) => m.role === "owner").length;
    if (ownerCount <= 1) {
      return { ok: false, error: "Workspace must keep at least one Owner / Admin." };
    }
  }

  const nowIso = new Date().toISOString();
  const { actorLabel } = getActiveTeamMember(normalized);
  const updatedWs: EcmWorkspaceState = {
    ...normalized,
    teamMembers: members.map((m) => (m.id === memberId ? { ...m, role } : m)),
    auditEvents: [
      {
        id: randomId("aud"),
        actor: actorLabel,
        action: "TEAM_ROLE_UPDATED",
        details: `Changed ${target.name} (${target.email}) role from ${ECM_ROLE_META[target.role].shortLabel} to ${ECM_ROLE_META[role].shortLabel}.`,
        createdAt: nowIso,
      },
      ...normalized.auditEvents,
    ],
  };
  writeOrgWorkspace(updatedWs);
  return { ok: true, updatedWs };
}

export function removeTeamMember(
  ws: EcmWorkspaceState,
  memberId: string
): { ok: boolean; error?: string; updatedWs?: EcmWorkspaceState } {
  const normalized = ensureTeamInitialized(ws);
  const members = normalized.teamMembers || [];
  const target = members.find((m) => m.id === memberId);
  if (!target) return { ok: false, error: "Team member not found." };
  if (target.role === "owner") {
    const ownerCount = members.filter((m) => m.role === "owner").length;
    if (ownerCount <= 1) {
      return { ok: false, error: "Cannot remove the last Owner / Admin from the workspace." };
    }
  }

  const remaining = members.filter((m) => m.id !== memberId);
  const nextActiveId =
    normalized.activeMemberId === memberId ? remaining[0]?.id : normalized.activeMemberId;
  const nowIso = new Date().toISOString();
  const { actorLabel } = getActiveTeamMember(normalized);
  const updatedWs: EcmWorkspaceState = {
    ...normalized,
    teamMembers: remaining,
    activeMemberId: nextActiveId,
    auditEvents: [
      {
        id: randomId("aud"),
        actor: actorLabel,
        action: "TEAM_MEMBER_REMOVED",
        details: `Removed ${target.name} (${target.email}) from workspace team.`,
        createdAt: nowIso,
      },
      ...normalized.auditEvents,
    ],
  };
  writeOrgWorkspace(updatedWs);
  return { ok: true, updatedWs };
}

export function switchActiveTeamMember(
  ws: EcmWorkspaceState,
  memberId: string
): EcmWorkspaceState {
  const normalized = ensureTeamInitialized(ws);
  const target = (normalized.teamMembers || []).find((m) => m.id === memberId);
  if (!target) return normalized;
  const updatedWs: EcmWorkspaceState = {
    ...normalized,
    activeMemberId: target.id,
  };
  writeOrgWorkspace(updatedWs);
  void syncWorkspaceToCloud(updatedWs);
  return updatedWs;
}

export function isDummyDemoEmail(email: string): boolean {
  const lower = email.trim().toLowerCase();
  return lower.endsWith(".example.com") || lower.endsWith(".example.org") || lower.endsWith("@example.com");
}

export async function dispatchLiveResendEmail(
  org: EcmUserAccount,
  log: EcmEmailLog,
  senderDisplayFormat: "via_platform" | "direct" = "via_platform",
  scheduledAtIso?: string
): Promise<{ status: "sent" | "scheduled" | "simulated" | "failed"; messageId?: string; logId?: string; error?: string }> {
  if (isDummyDemoEmail(log.recipientEmail)) {
    return { status: "simulated" };
  }
  if (org.id === "demo_try_org" || org.authMode === "local") {
    try {
      const demoRes = await fetch("/api/ecm/try-demo-email/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recipient_email: log.recipientEmail }),
      });
      const demoData = await demoRes.json().catch(() => ({}));
      if (demoRes.ok && demoData?.delivered) {
        return {
          status: scheduledAtIso ? "scheduled" : "sent",
          messageId: demoData.messageId || undefined,
        };
      }
    } catch {
      // Fall back to clean local preview in sandbox
    }
    return { status: scheduledAtIso ? "scheduled" : "simulated" };
  }
  const realCc = (log.ccEmails || []).filter((e) => !isDummyDemoEmail(e));
  const wsCached = readOrgWorkspace(org.id);
  const matchedCustomer = wsCached?.customers.find((c) => c.id === log.customerId);

  const payload = {
    org_id: org.id,
    sender_company: org.companyName,
    sender_display_format: senderDisplayFormat,
    customer_id: log.customerId,
    token: matchedCustomer?.uploadToken,
    state_code: matchedCustomer?.stateCode,
    expected_form: matchedCustomer?.expectedForm,
    exemption_type: matchedCustomer?.exemptionType,
    recipient_email: log.recipientEmail,
    cc_emails: realCc.length > 0 ? realCc : undefined,
    recipient_company: log.recipientCompany,
    email_type: log.emailType,
    subject: log.subject,
    body_text: log.bodyText,
    reply_to: org.replyToEmail?.trim() || org.email?.trim() || undefined,
    ...(scheduledAtIso ? { scheduled_at: scheduledAtIso } : {}),
  };

  if (scheduledAtIso) {
    const parsedMs = Date.parse(scheduledAtIso);
    if (!Number.isFinite(parsedMs) || parsedMs <= Date.now() + 30 * 1000) {
      return {
        status: "failed",
        error: "Scheduled time must be at least 1 minute in the future.",
      };
    }
    if (parsedMs > Date.now() + 30 * 24 * 60 * 60 * 1000) {
      return {
        status: "failed",
        error: "Scheduled time cannot be more than 30 days in the future.",
      };
    }
  }

  // 1. Try Next.js internal /api/ecm/send-email/ route first (runs on Vercel directly)
  try {
    let localRes = await fetch("/api/ecm/send-email/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload),
    });
    if (localRes.status === 401) {
      await ensureServerSession(org.parentEmail || org.email);
      localRes = await fetch("/api/ecm/send-email/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });
    }
    const data = await localRes.json().catch(() => ({}));
    if (localRes.ok) {
      if (data?.delivery_status === "sent" || data?.delivery_status === "scheduled") {
        return {
          status: scheduledAtIso ? "scheduled" : "sent",
          messageId: data.provider_message_id || undefined,
          logId: typeof data?.log_id === "string" ? data.log_id : undefined,
        };
      }
    }
    // IMPORTANT: Never fall back to an immediate-send edge function when /api/ecm/send-email/
    // returned an explicit error (e.g. 400/422 invalid scheduled_at or Resend rejection).
    return {
      status: "failed",
      error: data?.error || `Email dispatch failed (HTTP ${localRes.status})`,
    };
  } catch {
    // Only fall back on genuine network outage — and never send a scheduled email immediately
    if (scheduledAtIso) {
      return {
        status: "failed",
        error: "Could not reach the email scheduler. Email was not sent.",
      };
    }
  }

  // 2. Fall back to Supabase edge function (immediate sends only)
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
  if (!baseUrl) {
    return { status: "simulated" };
  }
  const endpoint = `${baseUrl}/functions/v1/send-ecm-email`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && (data?.delivery_status === "sent" || data?.delivery_status === "scheduled")) {
      return {
        status: data.delivery_status,
        messageId: data.provider_message_id || undefined,
      };
    }
    return {
      status: "failed",
      error: data?.error || `HTTP ${res.status}`,
    };
  } catch (err) {
    return { status: "failed", error: (err as Error).message };
  }
}

export function applyEmailDeliveryResult(
  ws: EcmWorkspaceState,
  logId: string,
  result: { status: "sent" | "scheduled" | "simulated" | "failed"; messageId?: string; logId?: string; error?: string }
): EcmWorkspaceState {
  const updatedWs: EcmWorkspaceState = {
    ...ws,
    emailLogs: ws.emailLogs.map((l) =>
      l.id === logId
        ? {
            ...l,
            id: result.logId || l.id,
            deliveryStatus: result.status,
            providerMessageId: result.messageId || l.providerMessageId,
            deliveryError: result.error,
          }
        : l
    ),
  };
  writeOrgWorkspace(updatedWs);
  void syncWorkspaceToCloud(updatedWs);
  return updatedWs;
}

export function generateOtpCode(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  }
  throw new Error("Secure random number generator is unavailable for OTP generation.");
}

export async function sendSignupVerificationOtp(params: {
  email: string;
  fullName: string;
  companyName: string;
  code?: string;
}): Promise<{ status: "sent" | "simulated" | "failed"; error?: string; otpToken?: string }> {
  const payload = {
    email_type: "signup_verification",
    recipient_email: params.email.trim().toLowerCase(),
    recipient_company: params.companyName.trim(),
    user_name: params.fullName.trim(),
    ...(params.code ? { verification_code: params.code } : {}),
  };

  // 1. Try Next.js internal /api/ecm/send-email/ route first
  try {
    const localRes = await fetch("/api/ecm/send-email/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(payload),
    });
    if (localRes.ok) {
      const data = await localRes.json().catch(() => ({}));
      if (data?.delivery_status === "sent") {
        return { status: "sent", otpToken: typeof data?.otp_token === "string" ? data.otp_token : undefined };
      }
    }
    if (localRes.status >= 400 && localRes.status < 500) {
      const errData = await localRes.json().catch(() => ({}));
      return { status: "failed", error: errData?.error || `HTTP ${localRes.status}` };
    }
  } catch {
    // Fall back to Supabase edge function
  }

  // 2. Fall back to Supabase edge function
  const baseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
  if (!baseUrl) {
    return { status: "simulated" };
  }
  try {
    const res = await fetch(`${baseUrl}/functions/v1/send-ecm-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.delivery_status === "sent") {
      return { status: "sent" };
    }
    if (res.ok && data?.delivery_status === "simulated") {
      return { status: "simulated" };
    }
    return { status: "failed", error: data?.error || `HTTP ${res.status}` };
  } catch (err) {
    return { status: "failed", error: (err as Error).message };
  }
}

function getValidateEndpoint(): string {
  if (typeof window !== "undefined") {
    return "/api/ecm/validate-certificate/";
  }
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    "https://saastaxcalc.com"
  ).trim().replace(/\/$/, "");
  return `${appUrl}/api/ecm/validate-certificate/`;
}

function getCloudSnapshotKey(org: EcmUserAccount): string {
  const baseEmail = (org.parentEmail || org.email || "").trim().toLowerCase();
  if (org.isPrimaryEntity === false && org.id) {
    return `${baseEmail}::${org.id}`;
  }
  return baseEmail;
}

export async function syncWorkspaceToCloud(
  ws: EcmWorkspaceState,
  options?: { deletedCustomerIds?: string[]; deletedUploadTokens?: string[]; settingsSection?: "profile" | "branding" }
): Promise<boolean> {
  const endpoint = getValidateEndpoint();
  if (!endpoint || !ws.org?.email) return false;
  try {
    const payloadStr = JSON.stringify({
      action: options?.settingsSection ? "save_settings" : "sync_workspace_save",
      ...(options?.settingsSection ? { settings_section: options.settingsSection } : {}),
      org_email: getCloudSnapshotKey(ws.org),
      org_id: ws.org.id,
      workspace_json: options?.settingsSection ? { org: ws.org, branding: ws.branding } : ws,
      ...(options?.deletedCustomerIds?.length ? { deleted_customer_ids: options.deletedCustomerIds } : {}),
      ...(options?.deletedUploadTokens?.length ? { deleted_upload_tokens: options.deletedUploadTokens } : {}),
    });
    let res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: payloadStr,
    });
    if (res.status === 401) {
      await ensureServerSession(ws.org.parentEmail || ws.org.email);
      res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: payloadStr,
      });
    }
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchWorkspaceEmailLogs(
  org: EcmUserAccount
): Promise<EcmEmailLog[] | null> {
  const endpoint = getValidateEndpoint();
  if (!endpoint || !org?.email) return null;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "load_email_logs",
        org_email: getCloudSnapshotKey(org),
        org_id: org.id,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    if (!data?.ok || !Array.isArray(data.emailLogs)) return null;
    return data.emailLogs as EcmEmailLog[];
  } catch {
    return null;
  }
}

function normalizeAuditActionForDedupe(raw: string): string {
  const upper = String(raw || "").trim().toUpperCase();
  if (upper === "UPDATED NEXUS FOOTPRINT" || upper === "NEXUS_STATES_UPDATED") {
    return "NEXUS_STATES_UPDATED";
  }
  if (upper === "CUSTOMER_DELETED" || upper === "CUSTOMERS_DELETED") {
    return "CUSTOMER_DELETED";
  }
  if (upper === "CUSTOMER_UPDATED" || upper === "CUSTOMERS_BULK_UPDATED") {
    return "CUSTOMER_UPDATED";
  }
  return upper;
}

export function mergeAuditEvents(
  serverEvents: EcmAuditEvent[],
  localEvents: EcmAuditEvent[]
): EcmAuditEvent[] {
  const byId = new Map<string, EcmAuditEvent>();
  const authoritativeServer: EcmAuditEvent[] = [];

  for (const ev of serverEvents || []) {
    if (!ev || !ev.id) continue;
    if (!byId.has(ev.id)) {
      byId.set(ev.id, ev);
      authoritativeServer.push(ev);
    }
  }

  const out: EcmAuditEvent[] = [...authoritativeServer];

  for (const localEv of localEvents || []) {
    if (!localEv || !localEv.id) continue;
    if (byId.has(localEv.id)) continue;

    const isOptimisticLocal = localEv.id.startsWith("aud_");
    if (isOptimisticLocal) {
      const localAction = normalizeAuditActionForDedupe(localEv.action);
      const localTs = Date.parse(localEv.createdAt || "");
      const matchedServer = authoritativeServer.some((srvEv) => {
        if (normalizeAuditActionForDedupe(srvEv.action) !== localAction) return false;
        if (localEv.customerId && srvEv.customerId && localEv.customerId !== srvEv.customerId) {
          return false;
        }
        const srvTs = Date.parse(srvEv.createdAt || "");
        if (!Number.isFinite(localTs) || !Number.isFinite(srvTs)) return false;
        return Math.abs(srvTs - localTs) <= 120_000;
      });
      if (matchedServer) continue;
    }

    byId.set(localEv.id, localEv);
    out.push(localEv);
  }

  return out.sort((a, b) => Date.parse(b.createdAt || "0") - Date.parse(a.createdAt || "0"));
}

export async function fetchWorkspaceAuditEvents(
  org: EcmUserAccount
): Promise<EcmAuditEvent[] | null> {
  const endpoint = getValidateEndpoint();
  if (!endpoint || !org?.email) return null;
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "load_audit_events",
        org_email: getCloudSnapshotKey(org),
        org_id: org.id,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    if (!data?.ok || !Array.isArray(data.auditEvents)) return null;
    return data.auditEvents as EcmAuditEvent[];
  } catch {
    return null;
  }
}

/**
 * Pages through the COMPLETE server-side audit archive (`/api/ecm/audit-events`), so audit
 * exports are never silently truncated to the initial 300-event dashboard window. Requires
 * the caller's role to have `canExportAudit` (the endpoint enforces it server-side).
 * Returns null when the archive cannot be reached at all (caller falls back to the
 * dashboard window).
 */
export async function fetchAllWorkspaceAuditEvents(
  org: EcmUserAccount,
  maxEvents = 10000
): Promise<{ events: EcmAuditEvent[]; truncated: boolean } | null> {
  if (!org?.id) return null;
  const all: EcmAuditEvent[] = [];
  const seen = new Set<string>();
  const pageSize = 250;
  let cursor: { before: string; beforeId?: string } | null = null;
  let hitCap = false;
  try {
    while (all.length < maxEvents) {
      const params = new URLSearchParams({
        org_id: org.id,
        limit: String(pageSize),
        export: "1",
      });
      if (cursor) {
        params.set("before", cursor.before);
        if (cursor.beforeId) params.set("before_id", cursor.beforeId);
      } else {
        params.set("offset", "0");
      }
      const res = await fetch(`/api/ecm/audit-events/?${params.toString()}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) return all.length > 0 ? { events: all, truncated: true } : null;
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        events?: EcmAuditEvent[];
        hasMore?: boolean;
        nextCursor?: { before?: string; beforeId?: string };
      };
      if (!data?.ok || !Array.isArray(data.events)) {
        return all.length > 0 ? { events: all, truncated: true } : null;
      }
      let added = 0;
      for (const ev of data.events) {
        if (ev?.id && !seen.has(ev.id)) {
          seen.add(ev.id);
          all.push(ev);
          added++;
        }
      }
      if (data.hasMore === false || data.events.length === 0 || added === 0) break;
      if (all.length >= maxEvents) {
        hitCap = true;
        break;
      }
      const last = data.events[data.events.length - 1];
      const nextBefore = data.nextCursor?.before || last?.createdAt;
      const nextBeforeId = data.nextCursor?.beforeId || last?.id;
      if (!nextBefore) break;
      cursor = { before: nextBefore, beforeId: nextBeforeId };
    }
    return { events: all, truncated: hitCap };
  } catch {
    return all.length > 0 ? { events: all, truncated: true } : null;
  }
}

export async function pullWorkspaceFromCloud(
  org: EcmUserAccount,
  localWs: EcmWorkspaceState,
  options?: { includeLogs?: boolean }
): Promise<{ ws: EcmWorkspaceState; newPortalCount: number; synced: boolean; accountDeleted?: boolean }> {
  const endpoint = getValidateEndpoint();
  if (!endpoint || !org?.email) {
    return { ws: localWs, newPortalCount: 0, synced: false };
  }
  try {
    const tokens = localWs.customers.map((c) => c.uploadToken).filter(Boolean);
    const reqBody = JSON.stringify({
      action: "sync_workspace_load",
      org_email: getCloudSnapshotKey(org),
      org_id: org.id,
      upload_tokens: tokens,
      include_logs: options?.includeLogs ?? false,
    });
    let res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: reqBody,
      signal: AbortSignal.timeout(12000),
    });
    if (res.status === 401) {
      return { ws: localWs, newPortalCount: 0, synced: false, accountDeleted: true };
    }
    if (!res.ok) return { ws: localWs, newPortalCount: 0, synced: false };
    const data = await res.json().catch(() => ({}));
    if (!data?.ok) return { ws: localWs, newPortalCount: 0, synced: false };

    const mergeCloudOrg = (
      cloudOrg: EcmUserAccount | undefined,
      fallbackOrg: EcmUserAccount
    ): EcmUserAccount => {
      if (!cloudOrg) return { ...fallbackOrg, authMode: "supabase" };
      return {
        ...fallbackOrg,
        ...cloudOrg,
        planTier: cloudOrg.planTier || fallbackOrg.planTier,
        subscriptionStatus: cloudOrg.subscriptionStatus || fallbackOrg.subscriptionStatus,
        billingInterval: cloudOrg.billingInterval || fallbackOrg.billingInterval,
        // Billing IDs are strictly server-authoritative; never resurrect cleared/stale localStorage IDs.
        dodoCustomerId: cloudOrg.dodoCustomerId,
        dodoSubscriptionId: cloudOrg.dodoSubscriptionId,
        onHoldSince: cloudOrg.onHoldSince,
        trialEndsAt: cloudOrg.trialEndsAt ?? fallbackOrg.trialEndsAt,
        currentPeriodEnd: cloudOrg.currentPeriodEnd,
        memberRole: cloudOrg.memberRole || fallbackOrg.memberRole,
        memberEmail: cloudOrg.memberEmail || fallbackOrg.memberEmail,
        memberName: cloudOrg.memberName || fallbackOrg.memberName,
        authMode: "supabase",
      };
    };

    let merged: EcmWorkspaceState = localWs;
    let cloudNewUploads = 0;
    const cloudSnap = data.workspace_json as EcmWorkspaceState | null;
    if (cloudSnap && Array.isArray(cloudSnap.customers)) {
      if (localWs.customers.length === 0 && cloudSnap.customers.length > 0) {
        merged = ensureTeamInitialized({
          ...cloudSnap,
          emailLogs:
            cloudSnap.emailLogs && cloudSnap.emailLogs.length > 0
              ? cloudSnap.emailLogs
              : localWs.emailLogs || [],
          auditEvents:
            cloudSnap.auditEvents && cloudSnap.auditEvents.length > 0
              ? cloudSnap.auditEvents
              : localWs.auditEvents || [],
          org: mergeCloudOrg(cloudSnap.org, org),
        });
      } else if (cloudSnap.customers.length > 0) {
        const cloudById = new Map<string, EcmCustomer>();
        const cloudByToken = new Map<string, EcmCustomer>();
        for (const cc of cloudSnap.customers) {
          if (cc.id) cloudById.set(cc.id, cc);
          if (cc.uploadToken) cloudByToken.set(cc.uploadToken, cc);
        }

        const usedCloudIds = new Set<string>();
        const detectedUploadEvents: EcmAuditEvent[] = [];
        const mergeCertificateLists = (
          localList: EcmCertificate[],
          cloudList: EcmCertificate[]
        ): EcmCertificate[] => {
          const byKey = new Map<string, EcmCertificate>();
          const keyOf = (cert: EcmCertificate) =>
            cert.id || `${(cert.stateCode || "").toUpperCase()}::${cert.fileName || ""}`;
          for (const lc of localList) {
            byKey.set(keyOf(lc), lc);
          }
          for (const cc of cloudList) {
            const k = keyOf(cc);
            const existing = byKey.get(k);
            if (!existing) {
              byKey.set(k, cc);
            } else {
              const exTs = existing.uploadedAt ? Date.parse(existing.uploadedAt) : 0;
              const ccTs = cc.uploadedAt ? Date.parse(cc.uploadedAt) : 0;
              const preferCloud = ccTs > exTs;
              byKey.set(k, {
                ...(preferCloud ? existing : cc),
                ...(preferCloud ? cc : existing),
                fileDataUrl: cc.fileDataUrl || existing.fileDataUrl,
                storagePath: cc.storagePath || existing.storagePath,
              });
            }
          }
          return Array.from(byKey.values()).sort(
            (a, b) => Date.parse(b.uploadedAt || "0") - Date.parse(a.uploadedAt || "0")
          );
        };

        const mergedCustomers: EcmCustomer[] = localWs.customers.map((c) => {
          const cloudCust = cloudById.get(c.id) || cloudByToken.get(c.uploadToken);
          if (!cloudCust) return c;
          usedCloudIds.add(cloudCust.id);

          const localCerts = getCustomerCertificates(c);
          const cloudCerts = getCustomerCertificates(cloudCust);
          const mergedCerts = mergeCertificateLists(localCerts, cloudCerts);
          const localTs = c.certificate?.uploadedAt ? new Date(c.certificate.uploadedAt).getTime() : 0;
          const cloudTs = cloudCust.certificate?.uploadedAt ? new Date(cloudCust.certificate.uploadedAt).getTime() : 0;
          const cloudHasNewerCert = Boolean(cloudCust.certificate && (!c.certificate || cloudTs > localTs));
          const cloudHasMoreCerts = mergedCerts.length > localCerts.length;
          const cloudHasPreview = Boolean(cloudCust.certificate?.fileDataUrl && !c.certificate?.fileDataUrl);
          const cloudResolvedFix = c.status === "needs_fix" && cloudCust.status === "pending_review" && Boolean(cloudCust.certificate);

          if (cloudHasNewerCert || cloudResolvedFix) {
            cloudNewUploads++;
            if (cloudCust.certificate) {
              detectedUploadEvents.push({
                id: randomId("aud"),
                customerId: c.id,
                actor: cloudCust.contactEmail || "Customer Portal",
                action: "CERTIFICATE_UPLOADED",
                details: `Received ${cloudCust.certificate.fileName} from ${cloudCust.companyName} (${cloudCust.stateCode}) via buyer portal.`,
                createdAt: cloudCust.certificate.uploadedAt || new Date().toISOString(),
              });
            }
            return {
              ...c,
              status: cloudCust.status,
              uploadToken: cloudCust.uploadToken || c.uploadToken,
              certificate: mergedCerts[0] || cloudCust.certificate,
              certificates: mergedCerts.length > 0 ? mergedCerts : undefined,
              updatedAt: cloudCust.updatedAt || new Date().toISOString(),
            };
          }
          if (cloudHasMoreCerts || cloudHasPreview) {
            return {
              ...c,
              certificate: mergedCerts[0] || c.certificate,
              certificates: mergedCerts.length > 0 ? mergedCerts : c.certificates,
            };
          }
          return c;
        });

        for (const cc of cloudSnap.customers) {
          if (!usedCloudIds.has(cc.id)) mergedCustomers.push(cc);
        }

        // Merge cloud audit events & email logs so clearing browser cache never loses history
        const mergeEmails = () => {
          const seen = new Set<string>();
          const combined = [...(cloudSnap.emailLogs || []), ...(localWs.emailLogs || [])];
          const out: EcmEmailLog[] = [];
          for (const l of combined) {
            const k = `${(l.recipientEmail || "").toLowerCase()}|${l.subject}|${String(l.sentAt || "").slice(0, 19)}`;
            if (seen.has(k)) continue;
            seen.add(k);
            out.push(l);
          }
          return out.sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime());
        };

        merged = {
          ...localWs,
          org: mergeCloudOrg(cloudSnap.org, localWs.org),
          customers: mergedCustomers,
          auditEvents: mergeAuditEvents(cloudSnap.auditEvents || [], [
            ...detectedUploadEvents,
            ...(localWs.auditEvents || []),
          ]),
          emailLogs: mergeEmails(),
          nexusStates:
            localWs.nexusStates && localWs.nexusStates.length > 0
              ? localWs.nexusStates
              : cloudSnap.nexusStates,
          branding:
            localWs.branding && Object.keys(localWs.branding).length > 0
              ? { ...(cloudSnap.branding || {}), ...localWs.branding }
              : cloudSnap.branding,
          teamMembers:
            cloudSnap.teamMembers && cloudSnap.teamMembers.length > 0
              ? cloudSnap.teamMembers
              : localWs.teamMembers,
          campaigns:
            cloudSnap.campaigns && cloudSnap.campaigns.length > 0
              ? cloudSnap.campaigns
              : localWs.campaigns,
        };
      } else {
        merged = {
          ...localWs,
          org: mergeCloudOrg(cloudSnap.org, localWs.org),
          auditEvents: localWs.auditEvents.length > 0 ? localWs.auditEvents : cloudSnap.auditEvents || [],
          emailLogs: localWs.emailLogs.length > 0 ? localWs.emailLogs : cloudSnap.emailLogs || [],
          nexusStates: localWs.nexusStates ?? cloudSnap.nexusStates,
          branding: localWs.branding ?? cloudSnap.branding,
          teamMembers:
            cloudSnap.teamMembers && cloudSnap.teamMembers.length > 0
              ? cloudSnap.teamMembers
              : localWs.teamMembers,
          campaigns:
            cloudSnap.campaigns && cloudSnap.campaigns.length > 0
              ? cloudSnap.campaigns
              : localWs.campaigns,
        };
      }
    }

    const portalSubs = (data.portal_submissions || []) as {
      upload_token: string;
      buyer_email: string;
      submitted_at: string;
      certificate: EcmCertificate;
    }[];

    let newPortalCount = 0;
    const newAuditEvents: EcmAuditEvent[] = [];

    if (portalSubs.length > 0) {
      const subByToken = new Map(portalSubs.map((s) => [s.upload_token, s]));
      merged = {
        ...merged,
        customers: merged.customers.map((c) => {
          const sub = subByToken.get(c.uploadToken);
          if (!sub || !sub.certificate) return c;
          const alreadySame =
            c.certificate &&
            c.certificate.uploadedAt === sub.certificate.uploadedAt &&
            c.certificate.fileName === sub.certificate.fileName;
          if (alreadySame) return c;
          newPortalCount++;
          const cert: EcmCertificate = {
            ...sub.certificate,
            customerId: c.id,
          };
          newAuditEvents.push({
            id: randomId("aud"),
            customerId: c.id,
            actor: sub.buyer_email || c.contactEmail,
            action: "CERTIFICATE_UPLOADED",
            details: `Synced cross-device buyer certificate ${cert.fileName} (${cert.formNumber}, score ${cert.validationScore}/100).`,
            createdAt: sub.submitted_at || new Date().toISOString(),
          });
          const resolvedType =
            cert.confirmedExemptionType && cert.confirmedExemptionType !== "buyer_select"
              ? cert.confirmedExemptionType
              : c.exemptionType;
          const priorCerts = getCustomerCertificates(c);
          const nextCerts = [
            cert,
            ...priorCerts.filter(
              (existing) =>
                !(existing.id === cert.id || (existing.stateCode === cert.stateCode && existing.fileName === cert.fileName))
            ),
          ];
          const updated: EcmCustomer = {
            ...c,
            exemptionType: resolvedType,
            expectedForm: cert.formNumber || c.expectedForm,
            certificate: cert,
            certificates: nextCerts,
            status: "pending_review",
            updatedAt: sub.submitted_at || new Date().toISOString(),
          };
          updated.status = computeLiveCustomerStatus(updated);
          return updated;
        }),
      };

      if (newPortalCount > 0) {
        const uploadedTokens = new Set(portalSubs.map((s) => s.upload_token));
        const uploadedCustIds = new Set(
          merged.customers.filter((c) => uploadedTokens.has(c.uploadToken)).map((c) => c.id)
        );
        merged = {
          ...merged,
          emailLogs: merged.emailLogs.map((l) =>
            l.customerId && uploadedCustIds.has(l.customerId) && l.deliveryStatus !== "uploaded"
              ? { ...l, deliveryStatus: "uploaded" as const }
              : l
          ),
          auditEvents: [...newAuditEvents, ...merged.auditEvents],
        };
      }
    }

    writeOrgWorkspace(merged);
    if (newPortalCount > 0 || !cloudSnap) {
      void syncWorkspaceToCloud(merged);
    }
    return { ws: merged, newPortalCount: newPortalCount + cloudNewUploads, synced: true };
  } catch {
    return { ws: localWs, newPortalCount: 0, synced: false };
  }
}

export async function checkPortalTokenInCloud(
  token: string
): Promise<{ used: boolean; submittedAt?: string }> {
  const endpoint = getValidateEndpoint();
  if (!endpoint || !token) return { used: false };
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "check_portal_token",
        upload_token: token,
      }),
    });
    const data = await res.json().catch(() => ({}));
    return { used: Boolean(data?.used), submittedAt: data?.submitted_at || undefined };
  } catch {
    return { used: false };
  }
}

export async function extractPdfCustomersInCloud(
  file: File
): Promise<{ ok: boolean; csvText?: string; error?: string }> {
  const endpoint = getValidateEndpoint();
  if (!endpoint) return { ok: false, error: "Server endpoint unavailable." };
  try {
    const activeOrgId = getActiveOrg()?.id;
    let directStoragePath: string | undefined;
    const signRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "create_storage_upload_url",
        org_id: activeOrgId,
        upload_purpose: "pdf_import",
        file_name: file.name,
        mime_type: file.type || "application/pdf",
        file_size_bytes: file.size,
      }),
    });
    const signData = (await signRes.json().catch(() => null)) as {
      ok?: boolean;
      upload_url?: string;
      storage_path?: string;
      error?: string;
    } | null;
    if (signRes.ok && signData?.ok && signData.upload_url && signData.storage_path) {
      const uploaded = await uploadBlobToSignedStorageUrl(signData.upload_url, file);
      if (uploaded) {
        directStoragePath = signData.storage_path;
      }
    }
    if (!directStoragePath) {
      if (file.size > 3 * 1024 * 1024) {
        return {
          ok: false,
          error: signData?.error || "Could not upload large PDF directly to storage. Please try again.",
        };
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(typeof r.result === "string" ? r.result : "");
        r.onerror = () => reject(new Error("Read failed"));
        r.readAsDataURL(file);
      });
      const fallbackRes = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          action: "extract_pdf_customers",
          org_id: activeOrgId,
          file_name: file.name,
          file_base64: dataUrl,
        }),
      });
      const fallbackData = await fallbackRes.json().catch(() => ({}));
      if (!fallbackRes.ok || !fallbackData?.ok || !fallbackData?.csvText) {
        return { ok: false, error: fallbackData?.error || "Could not extract customer rows from that PDF." };
      }
      return { ok: true, csvText: String(fallbackData.csvText) };
    }
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "extract_pdf_customers",
        org_id: activeOrgId,
        file_name: file.name,
        storage_path: directStoragePath,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok || !data?.csvText) {
      return { ok: false, error: data?.error || "Could not extract customer rows from that PDF." };
    }
    return { ok: true, csvText: String(data.csvText) };
  } catch {
    return { ok: false, error: "Could not reach the server to read that PDF." };
  }
}

export async function submitPortalCertificateToCloud(params: {
  token: string;
  buyerEmail: string;
  buyerName?: string;
  certificate: EcmCertificate;
}): Promise<{ ok: boolean; alreadyUsed?: boolean; error?: string }> {
  const endpoint = getValidateEndpoint();
  if (!endpoint || !params.token) return { ok: true };
  try {
    let directStoragePath: string | undefined;
    if (params.certificate.fileDataUrl) {
      const certBlob = dataUrlToBlob(params.certificate.fileDataUrl, params.certificate.mimeType);
      if (certBlob) {
        const signRes = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "create_portal_upload_url",
            upload_token: params.token,
            file_name: params.certificate.fileName,
            mime_type: params.certificate.mimeType,
            file_size_bytes: certBlob.size,
          }),
        });
        const signData = (await signRes.json().catch(() => null)) as {
          ok?: boolean;
          already_used?: boolean;
          upload_url?: string;
          storage_path?: string;
          error?: string;
        } | null;
        if (signRes.status === 409 || signData?.already_used) {
          return { ok: false, alreadyUsed: true, error: signData?.error || "Upload link already used." };
        }
        if (signRes.ok && signData?.ok && signData.upload_url && signData.storage_path) {
          const uploaded = await uploadBlobToSignedStorageUrl(signData.upload_url, certBlob);
          if (uploaded) {
            directStoragePath = signData.storage_path;
          }
        }
      }
      if (!directStoragePath && params.certificate.fileDataUrl.length > 3_800_000) {
        return {
          ok: false,
          error: "Could not upload large certificate directly to storage. Please try again.",
        };
      }
    }
    const leanCertJson: Record<string, unknown> = { ...params.certificate, fileDataUrl: undefined };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_portal_certificate",
        upload_token: params.token,
        buyer_email: params.buyerEmail,
        ...(params.buyerName ? { buyer_name: params.buyerName } : {}),
        file_name: params.certificate.fileName,
        mime_type: params.certificate.mimeType,
        file_size_bytes: params.certificate.fileSizeBytes,
        ...(directStoragePath
          ? { storage_path: directStoragePath }
          : { file_data_url: params.certificate.fileDataUrl }),
        certificate_json: leanCertJson,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 409 || data?.already_used) {
      return { ok: false, alreadyUsed: true, error: data?.error || "Upload link already used." };
    }
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export function updateNexusStates(
  ws: EcmWorkspaceState,
  nexusStates: string[],
  nexusDetails?: Record<string, import("@/lib/ecm/ecmTypes").EcmNexusStateDetail>,
  options?: { skipCloudSync?: boolean }
): EcmWorkspaceState {
  const cleaned = Array.from(
    new Set(
      nexusStates
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-Z]{2}$/.test(s))
    )
  ).sort();

  const actor = getActiveTeamMember(ws).actorLabel || ws.org.fullName || "Admin";
  const audit: EcmAuditEvent = {
    id: randomId("aud"),
    actor,
    action: "Updated Nexus Footprint",
    details:
      cleaned.length === 0
        ? "Cleared custom Nexus States (tracking all 45 sales-tax states + AK/DC)."
        : `Set ${cleaned.length} active Nexus Exposure Zone${cleaned.length === 1 ? "" : "s"}: ${cleaned.join(", ")}.`,
    createdAt: new Date().toISOString(),
  };

  const updatedWs: EcmWorkspaceState = {
    ...ws,
    nexusStates: cleaned,
    ...(nexusDetails
      ? {
          branding: {
            ...(ws.branding || {}),
            nexusDetails,
          },
        }
      : {}),
    auditEvents: [audit, ...ws.auditEvents],
  };
  writeOrgWorkspace(updatedWs);
  if (!options?.skipCloudSync) {
    void syncWorkspaceToCloud(updatedWs);
  }
  return updatedWs;
}

export async function inviteTeamMemberWithCloud(
  ws: EcmWorkspaceState,
  input: { name: string; email: string; role: EcmTeamRole }
): Promise<{
  ok: boolean;
  updatedWs?: EcmWorkspaceState;
  emailSent?: boolean;
  emailError?: string;
  inviteUrl?: string;
  error?: string;
}> {
  const cleanName = input.name.trim();
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanName || !cleanEmail || !cleanEmail.includes("@")) {
    return { ok: false, error: "Enter a valid full name and work email address." };
  }

  try {
    const res = await fetch("/api/ecm/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "team_invite",
        name: cleanName,
        email: cleanEmail,
        role: input.role,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not invite team member." };
    }

    const updatedMembers: EcmTeamMember[] = Array.isArray(data.teamMembers)
      ? data.teamMembers
      : ws.teamMembers || [];
    const { actorLabel } = getActiveTeamMember(ws);
    const updatedWs: EcmWorkspaceState = {
      ...ws,
      teamMembers: updatedMembers,
      auditEvents: [
        {
          id: randomId("aud"),
          actor: actorLabel,
          action: "TEAM_MEMBER_ADDED",
          details: `Invited ${cleanName} (${cleanEmail}) as ${ECM_ROLE_META[input.role].label}.`,
          createdAt: new Date().toISOString(),
        },
        ...ws.auditEvents,
      ],
    };
    writeOrgWorkspace(updatedWs);
    return {
      ok: true,
      updatedWs,
      emailSent: Boolean(data.emailSent),
      emailError: typeof data.emailError === "string" ? data.emailError : undefined,
      inviteUrl: typeof data.inviteUrl === "string" ? data.inviteUrl : undefined,
    };
  } catch {
    return { ok: false, error: "Could not reach the server to send invitation." };
  }
}

export async function resendTeamInviteWithCloud(emailInput: string): Promise<{
  ok: boolean;
  emailSent?: boolean;
  emailError?: string;
  inviteUrl?: string;
  error?: string;
}> {
  const cleanEmail = emailInput.trim().toLowerCase();
  if (!cleanEmail) return { ok: false, error: "Missing email address." };
  try {
    const res = await fetch("/api/ecm/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "team_resend",
        email: cleanEmail,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not resend invitation." };
    }
    return {
      ok: true,
      emailSent: Boolean(data.emailSent),
      emailError: typeof data.emailError === "string" ? data.emailError : undefined,
      inviteUrl: typeof data.inviteUrl === "string" ? data.inviteUrl : undefined,
    };
  } catch {
    return { ok: false, error: "Could not reach the server to resend invitation." };
  }
}

export async function updateTeamRoleWithCloud(
  ws: EcmWorkspaceState,
  memberEmail: string,
  role: EcmTeamRole
): Promise<{ ok: boolean; updatedWs?: EcmWorkspaceState; error?: string }> {
  const cleanEmail = memberEmail.trim().toLowerCase();
  try {
    const res = await fetch("/api/ecm/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "team_update_role",
        email: cleanEmail,
        role,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not update team member role." };
    }
    const updatedMembers: EcmTeamMember[] = Array.isArray(data.teamMembers)
      ? data.teamMembers
      : ws.teamMembers || [];
    const { actorLabel } = getActiveTeamMember(ws);
    const updatedWs: EcmWorkspaceState = {
      ...ws,
      teamMembers: updatedMembers,
      auditEvents: [
        {
          id: randomId("aud"),
          actor: actorLabel,
          action: "TEAM_ROLE_UPDATED",
          details: `Updated ${cleanEmail} role to ${ECM_ROLE_META[role].label}.`,
          createdAt: new Date().toISOString(),
        },
        ...ws.auditEvents,
      ],
    };
    writeOrgWorkspace(updatedWs);
    return { ok: true, updatedWs };
  } catch {
    return { ok: false, error: "Could not reach the server to update team role." };
  }
}

export async function removeTeamMemberWithCloud(
  ws: EcmWorkspaceState,
  memberEmail: string
): Promise<{ ok: boolean; updatedWs?: EcmWorkspaceState; error?: string }> {
  const cleanEmail = memberEmail.trim().toLowerCase();
  try {
    const res = await fetch("/api/ecm/auth/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        action: "team_remove",
        email: cleanEmail,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Could not remove team member." };
    }
    const updatedMembers: EcmTeamMember[] = Array.isArray(data.teamMembers)
      ? data.teamMembers
      : (ws.teamMembers || []).filter((m) => m.email.toLowerCase() !== cleanEmail);
    const { actorLabel } = getActiveTeamMember(ws);
    const updatedWs: EcmWorkspaceState = {
      ...ws,
      teamMembers: updatedMembers,
      auditEvents: [
        {
          id: randomId("aud"),
          actor: actorLabel,
          action: "TEAM_MEMBER_REMOVED",
          details: `Removed ${cleanEmail} from workspace team.`,
          createdAt: new Date().toISOString(),
        },
        ...ws.auditEvents,
      ],
    };
    writeOrgWorkspace(updatedWs);
    return { ok: true, updatedWs };
  } catch {
    return { ok: false, error: "Could not reach the server to remove team member." };
  }
}

export function setOwnerPreviewRole(
  ws: EcmWorkspaceState,
  role: EcmTeamRole | null
): EcmWorkspaceState {
  if (!isRealWorkspaceOwner(ws)) return ws;
  const nextActiveId =
    role && role !== "owner"
      ? `preview_role:${role}`
      : (ws.teamMembers || []).find((m) => m.role === "owner")?.id || `mem_owner_${ws.org.id}`;
  const updatedWs: EcmWorkspaceState = {
    ...ws,
    activeMemberId: nextActiveId,
  };
  writeOrgWorkspace(updatedWs);
  return updatedWs;
}
