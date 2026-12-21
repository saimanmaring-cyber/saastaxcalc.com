import { NextResponse } from "next/server";
import { azureChatReply, type AzureChatTurn } from "@/lib/ecm/ecmAzureChat";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import {
  checkRateLimitDistributed,
  getClientIp,
  getSessionFromRequest,
} from "@/lib/ecm/ecmServerAuth";
import { requireUnlockedOrg, resolveMemberOrgContext } from "@/lib/ecm/ecmServerOrg";
import { ECM_ROLE_META, type EcmRolePermissions, type EcmTeamRole } from "@/lib/ecm/ecmTypes";
import type {
  MascotAgentAction,
  MascotChatActionChip,
  MascotWorkspaceSummary,
} from "@/lib/ecm/ecmMascotTypes";

const MAX_MESSAGE_LEN = 2000;
const MAX_HISTORY_TURNS = 8;
const MAX_HISTORY_ITEM_LEN = 1000;

const ALLOWED_VIEWS = new Set([
  "dashboard",
  "customers",
  "certificates",
  "forms",
  "compliance",
  "reports",
  "alerts",
  "audit",
  "settings",
]);

const ALLOWED_SETTINGS_TABS = new Set([
  "overview",
  "general",
  "branding",
  "billing",
  "team",
  "contact",
]);

const ALLOWED_MODALS = new Set([
  "add_customer",
  "csv_import",
  "remind_campaign",
  "auto_reminders",
  "nexus_states",
]);

const ALLOWED_FORMS_MODES = new Set(["ALL", "NEXUS", "UPLOAD_ONLY", "SST", "NO_TAX"]);
const ALLOWED_STATUS_FILTERS = new Set([
  "ALL",
  "valid",
  "missing",
  "pending_review",
  "expiring_soon",
  "expired",
  "needs_fix",
]);

function cleanShortText(val: unknown, maxLen = 80): string {
  if (typeof val !== "string") return "";
  return val.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen);
}

function sanitizeWorkspaceSummary(raw: unknown): MascotWorkspaceSummary | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const num = (k: string) =>
    typeof r[k] === "number" && Number.isFinite(r[k]) ? Math.max(0, Math.min(100000, Math.floor(r[k] as number))) : 0;

  const nexusStates = Array.isArray(r.nexusStates)
    ? r.nexusStates
        .filter((s): s is string => typeof s === "string" && /^[A-Za-z]{2}$/.test(s.trim()))
        .map((s) => s.trim().toUpperCase())
        .slice(0, 52)
    : [];

  const pendingReviewCustomers = Array.isArray(r.pendingReviewCustomers)
    ? r.pendingReviewCustomers
        .slice(0, 5)
        .map((c) => {
          const obj = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
          return {
            companyName: cleanShortText(obj.companyName, 60),
            stateCode: cleanShortText(obj.stateCode, 4).toUpperCase(),
          };
        })
        .filter((c) => c.companyName)
    : [];

  const attentionCustomers = Array.isArray(r.attentionCustomers)
    ? r.attentionCustomers
        .slice(0, 5)
        .map((c) => {
          const obj = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
          return {
            companyName: cleanShortText(obj.companyName, 60),
            stateCode: cleanShortText(obj.stateCode, 4).toUpperCase(),
            status: cleanShortText(obj.status, 24),
          };
        })
        .filter((c) => c.companyName)
    : [];

  return {
    companyName: cleanShortText(r.companyName, 80),
    planTier: cleanShortText(r.planTier, 24),
    totalCustomers: num("totalCustomers"),
    validCount: num("validCount"),
    pendingReviewCount: num("pendingReviewCount"),
    expiringSoonCount: num("expiringSoonCount"),
    expiredCount: num("expiredCount"),
    missingCount: num("missingCount"),
    needsFixCount: num("needsFixCount"),
    nexusStates,
    pendingReviewCustomers,
    attentionCustomers,
  };
}

function validateAndFilterChip(
  raw: unknown,
  perms: EcmRolePermissions
): MascotChatActionChip | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const label = cleanShortText(obj.label, 48);
  const rawAction = obj.action;
  if (!label || !rawAction || typeof rawAction !== "object" || Array.isArray(rawAction)) {
    return null;
  }
  const act = rawAction as Record<string, unknown>;
  const type = typeof act.type === "string" ? act.type : "";

  let safeAction: MascotAgentAction | null = null;
  let requiresConfirmation = false;
  let confirmMessage: string | undefined;
  let variant: "primary" | "secondary" | "danger" = "secondary";

  switch (type) {
    case "navigate_view": {
      const view = typeof act.view === "string" ? act.view : "";
      if (!ALLOWED_VIEWS.has(view)) return null;
      if (view === "settings" && !perms.canManageTeam) return null;
      const settingsTab =
        typeof act.settingsTab === "string" && ALLOWED_SETTINGS_TABS.has(act.settingsTab)
          ? (act.settingsTab as "overview" | "general" | "branding" | "billing" | "team" | "contact")
          : undefined;
      safeAction = {
        type: "navigate_view",
        view: view as MascotAgentAction & { type: "navigate_view" } extends { view: infer V } ? V : never,
        ...(settingsTab ? { settingsTab } : {}),
        label,
      };
      break;
    }
    case "open_modal": {
      const modal = typeof act.modal === "string" ? act.modal : "";
      if (!ALLOWED_MODALS.has(modal)) return null;
      if ((modal === "add_customer" || modal === "csv_import") && !perms.canManageCustomers) return null;
      if (modal === "remind_campaign" && !perms.canSendEmails) return null;
      if ((modal === "auto_reminders" || modal === "nexus_states") && !perms.canManageTeam) return null;
      safeAction = {
        type: "open_modal",
        modal: modal as "add_customer" | "csv_import" | "remind_campaign" | "auto_reminders" | "nexus_states",
      };
      variant = "primary";
      break;
    }
    case "filter_customers": {
      const status = typeof act.status === "string" && ALLOWED_STATUS_FILTERS.has(act.status)
        ? (act.status as "ALL" | "valid" | "missing" | "pending_review" | "expiring_soon" | "expired" | "needs_fix")
        : "ALL";
      const stateCode = cleanShortText(act.stateCode, 2).toUpperCase();
      const search = cleanShortText(act.search, 60);
      safeAction = {
        type: "filter_customers",
        status,
        ...(stateCode && /^[A-Z]{2}$/.test(stateCode) ? { stateCode } : {}),
        ...(search ? { search } : {}),
      };
      break;
    }
    case "open_forms_filter": {
      const mode = typeof act.mode === "string" && ALLOWED_FORMS_MODES.has(act.mode)
        ? (act.mode as "ALL" | "NEXUS" | "UPLOAD_ONLY" | "SST" | "NO_TAX")
        : "ALL";
      const search = cleanShortText(act.search, 60);
      safeAction = {
        type: "open_forms_filter",
        mode,
        ...(search ? { search } : {}),
      };
      break;
    }
    case "open_review": {
      const customerName = cleanShortText(act.customerName, 80);
      safeAction = {
        type: "open_review",
        ...(customerName ? { customerName } : {}),
      };
      variant = "primary";
      break;
    }
    case "export_audit_zip": {
      if (!perms.canExportAudit) return null;
      const stateCode = cleanShortText(act.stateCode, 10).toUpperCase();
      safeAction = {
        type: "export_audit_zip",
        ...(stateCode ? { stateCode } : {}),
      };
      variant = "primary";
      break;
    }
    case "export_customers_csv": {
      safeAction = { type: "export_customers_csv" };
      break;
    }
    case "export_audit_csv": {
      if (!perms.canExportAudit) return null;
      safeAction = { type: "export_audit_csv" };
      break;
    }
    case "send_reminders": {
      if (!perms.canSendEmails) return null;
      const customerName = cleanShortText(act.customerName, 80);
      const stateCode = cleanShortText(act.stateCode, 2).toUpperCase();
      safeAction = {
        type: "send_reminders",
        ...(customerName ? { customerName } : {}),
        ...(stateCode && /^[A-Z]{2}$/.test(stateCode) ? { stateCode } : {}),
      };
      requiresConfirmation = true;
      confirmMessage = customerName
        ? `Send a reminder email to ${customerName} right now?`
        : stateCode
          ? `Send reminder emails to all ${stateCode} accounts that need a certificate?`
          : "Send reminder emails to all in-nexus accounts that need a certificate?";
      variant = "primary";
      break;
    }
    case "approve_certificate": {
      if (!perms.canReviewCerts) return null;
      const customerName = cleanShortText(act.customerName, 80);
      if (!customerName) return null;
      safeAction = { type: "approve_certificate", customerName };
      requiresConfirmation = true;
      confirmMessage = `Approve ${customerName}'s uploaded certificate and send confirmation?`;
      variant = "primary";
      break;
    }
    case "delete_customer": {
      if (!perms.canDeleteCustomers) return null;
      const customerName = cleanShortText(act.customerName, 80);
      if (!customerName) return null;
      safeAction = { type: "delete_customer", customerName };
      requiresConfirmation = true;
      confirmMessage = `Permanently delete ${customerName}? This cannot be undone.`;
      variant = "danger";
      break;
    }
    default:
      return null;
  }

  if (!safeAction) return null;
  return {
    label,
    action: safeAction,
    ...(requiresConfirmation ? { requiresConfirmation, confirmMessage } : {}),
    variant,
  };
}

function parseAiStructuredResponse(
  rawReply: string,
  perms: EcmRolePermissions
): { reply: string; actions: MascotChatActionChip[] } {
  const trimmed = rawReply.trim();
  const fencedMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  if (candidate.startsWith("{") && candidate.endsWith("}")) {
    try {
      const parsed = JSON.parse(candidate) as { reply?: unknown; actions?: unknown };
      if (typeof parsed.reply === "string" && parsed.reply.trim()) {
        const actions: MascotChatActionChip[] = [];
        if (Array.isArray(parsed.actions)) {
          for (const item of parsed.actions) {
            if (actions.length >= 3) break;
            const chip = validateAndFilterChip(item, perms);
            if (chip) actions.push(chip);
          }
        }
        return { reply: parsed.reply.trim(), actions };
      }
    } catch {
      // Fall back to plain text below
    }
  }

  return { reply: trimmed, actions: [] };
}

function buildDemoFallbackReply(message: string): {
  reply: string;
  actions: MascotChatActionChip[];
} {
  const q = message.toLowerCase();
  if (q.includes("california") || q.includes("ca") || q.includes("cdtfa")) {
    return {
      reply:
        "In California, SaaS buyers claiming a resale exemption typically use CDTFA-230, while enterprise buyers with $5M+ in taxable purchases can use CDTFA-400-DP (Direct-Pay Permit) or CDTFA-230-M for R&D partial exemptions. You can browse all California templates in the Forms Library.",
      actions: [
        {
          label: "Open California Forms",
          action: { type: "open_forms_filter", mode: "ALL", search: "CA" },
          variant: "primary",
        },
      ],
    };
  }
  if (q.includes("remind") || q.includes("auto") || q.includes("alert")) {
    return {
      reply:
        "Automatic reminders check your in-nexus customers daily and email buyers 60, 30, and 7 days before their certificate expires (with a 7-day cooldown so nobody gets spammed). You can adjust the schedule in Alerts & Reminders.",
      actions: [
        {
          label: "Open Alerts & Reminders",
          action: { type: "navigate_view", view: "alerts" },
          variant: "primary",
        },
      ],
    };
  }
  if (q.includes("zip") || q.includes("export") || q.includes("audit")) {
    return {
      reply:
        "You can download an Audit-Ready ZIP packet sorted by state—including every PDF certificate, a master Excel workbook, and clean CSV indexes—directly from Reports & Analytics or Quick Actions.",
      actions: [
        {
          label: "Open Reports & Exports",
          action: { type: "navigate_view", view: "reports" },
          variant: "primary",
        },
      ],
    };
  }
  return {
    reply:
      "I can help you check missing or expiring certificates, find the right state resale form (like CA CDTFA-230, TX 01-339, or NY ST-120), set up renewal reminders, or export an audit ZIP. What would you like to check?",
    actions: [
      {
        label: "View Customers",
        action: { type: "navigate_view", view: "customers" },
      },
      {
        label: "Open Forms Library",
        action: { type: "navigate_view", view: "forms" },
      },
    ],
  };
}

const BASE_SYSTEM_PROMPT = [
  "You are the SaaSTaxCalc Exemption Certificate Manager (ECM) AI assistant.",
  "Help SaaS founders, finance teams, and accountants with sales tax exemption certificates, resale forms (e.g. CDTFA-230, TX 01-339, NY ST-120, DR 5002, SST F0003, MTC Uniform), nexus thresholds, renewal reminders, upload links, and audit-ready ZIP exports.",
  "Keep replies concise, clear, accurate, and actionable (2–4 short sentences or brief bullet points) in plain everyday English.",
  "Never invent tax rates or statutory citations; if unsure, advise confirming with the state revenue authority.",
  "Respect the user's workspace role and permissions: never suggest actions they are not permitted to perform.",
  "Respond with valid JSON ONLY in this exact shape: {\"reply\": \"...\", \"actions\": [...]}.",
  "The \"actions\" array is optional (0 to 2 helpful buttons max). Only use these action types:",
  "- {\"label\": \"...\", \"action\": {\"type\": \"navigate_view\", \"view\": \"dashboard|customers|certificates|forms|compliance|reports|alerts|audit|settings\"}}",
  "- {\"label\": \"...\", \"action\": {\"type\": \"filter_customers\", \"status\": \"ALL|valid|missing|pending_review|expiring_soon|expired|needs_fix\", \"stateCode\": \"CA\"}}",
  "- {\"label\": \"...\", \"action\": {\"type\": \"open_forms_filter\", \"mode\": \"ALL|NEXUS|UPLOAD_ONLY|SST|NO_TAX\", \"search\": \"CA\"}}",
  "- {\"label\": \"...\", \"action\": {\"type\": \"open_review\", \"customerName\": \"...\"}}",
  "- {\"label\": \"...\", \"action\": {\"type\": \"open_modal\", \"modal\": \"add_customer|csv_import|remind_campaign|auto_reminders|nexus_states\"}}",
  "- {\"label\": \"...\", \"action\": {\"type\": \"export_audit_zip\"}}",
  "- {\"label\": \"...\", \"action\": {\"type\": \"send_reminders\", \"stateCode\": \"CA\"}}",
].join(" ");

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 });
  }

  const body = (await req.json().catch(() => null)) as {
    message?: unknown;
    history?: unknown;
    activeView?: unknown;
    isDemo?: unknown;
    workspaceSummary?: unknown;
  } | null;

  const session = getSessionFromRequest(req);
  let effectiveRole: EcmTeamRole = "owner";
  let effectivePerms: EcmRolePermissions = ECM_ROLE_META.owner;
  let isDemoMode = false;

  if (session) {
    const ctx = await resolveMemberOrgContext(session.email, { sessionIat: session.iat });
    if (!ctx) {
      return NextResponse.json({ error: "Workspace membership required." }, { status: 401 });
    }
    const lockErr = requireUnlockedOrg(ctx.org);
    if (lockErr) {
      return NextResponse.json(
        {
          error:
            "Your 14-day free trial has ended or your subscription is on hold. Upgrade in Settings → Plan & Billing to continue using the AI assistant.",
        },
        { status: 402 }
      );
    }

    const rl = await checkRateLimitDistributed(
      `mascot-chat:${session.email.toLowerCase()}`,
      30,
      10 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many messages. Please wait ${rl.retryAfterSec} seconds and try again.` },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    effectiveRole = ctx.role;
    effectivePerms = ctx.perms;
  } else if (body?.isDemo === true) {
    isDemoMode = true;
    const rl = await checkRateLimitDistributed(
      `mascot-chat:demo:${getClientIp(req)}`,
      12,
      10 * 60 * 1000
    );
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Demo chat limit reached. Start a free 14-day trial to continue." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }
  } else {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message || message.length > MAX_MESSAGE_LEN) {
    return NextResponse.json(
      { error: "Message must be between 1 and 2,000 characters." },
      { status: 400 }
    );
  }

  // Strictly sanitize client-supplied history (no system role, bounded length, strip JSON/prompt injection markers)
  const history: AzureChatTurn[] = [];
  if (Array.isArray(body?.history)) {
    for (const item of body.history.slice(-MAX_HISTORY_TURNS)) {
      if (!item || typeof item !== "object") continue;
      const role = (item as { role?: unknown }).role;
      const content = (item as { content?: unknown }).content;
      if ((role === "user" || role === "assistant") && typeof content === "string" && content.trim()) {
        const cleanContent = content.trim().slice(0, MAX_HISTORY_ITEM_LEN);
        history.push({ role, content: cleanContent });
      }
    }
  }

  const activeView =
    typeof body?.activeView === "string" && ALLOWED_VIEWS.has(body.activeView.trim())
      ? body.activeView.trim()
      : "dashboard";

  const summary = sanitizeWorkspaceSummary(body?.workspaceSummary);
  const permSummary = [
    effectivePerms.canManageCustomers ? "can add/edit customers" : "cannot add/edit customers",
    effectivePerms.canDeleteCustomers ? "can delete customers" : "cannot delete customers",
    effectivePerms.canReviewCerts ? "can approve/reject certificates" : "cannot approve/reject certificates",
    effectivePerms.canSendEmails ? "can send reminder emails" : "cannot send reminder emails",
    effectivePerms.canExportAudit ? "can export audit ZIPs" : "cannot export audit ZIPs",
    effectivePerms.canManageTeam ? "can edit settings/team/nexus" : "cannot edit settings/team/nexus",
  ].join(", ");

  const summaryLines: string[] = [
    `Current dashboard tab: "${activeView}".`,
    `User role: "${effectivePerms.label}" (${effectiveRole}) — permissions: ${permSummary}.`,
  ];
  if (isDemoMode) {
    summaryLines.push("Mode: Interactive public demo workspace.");
  }
  if (summary) {
    summaryLines.push(
      `Workspace "${summary.companyName || "Organization"}" (${summary.planTier || "starter"} plan): ${summary.totalCustomers} customers (${summary.validCount} valid, ${summary.pendingReviewCount} pending review, ${summary.expiringSoonCount} expiring soon, ${summary.expiredCount} expired, ${summary.missingCount} missing, ${summary.needsFixCount} needs fix).`
    );
    if (summary.nexusStates.length > 0) {
      summaryLines.push(`Active Nexus states: ${summary.nexusStates.join(", ")}.`);
    }
    if (summary.pendingReviewCustomers && summary.pendingReviewCustomers.length > 0) {
      summaryLines.push(
        `Waiting for review: ${summary.pendingReviewCustomers.map((c) => `${c.companyName} (${c.stateCode})`).join(", ")}.`
      );
    }
    if (summary.attentionCustomers && summary.attentionCustomers.length > 0) {
      summaryLines.push(
        `Needs attention: ${summary.attentionCustomers.map((c) => `${c.companyName} (${c.stateCode}: ${c.status})`).join(", ")}.`
      );
    }
  }

  const rawAiReply = await azureChatReply({
    systemPrompt: `${BASE_SYSTEM_PROMPT}\n\nWorkspace Context:\n${summaryLines.join("\n")}`,
    messages: [...history, { role: "user", content: message }],
    maxTokens: 650,
  });

  if (!rawAiReply) {
    if (isDemoMode) {
      const demoFallback = buildDemoFallbackReply(message);
      return NextResponse.json({
        reply: demoFallback.reply,
        actions: demoFallback.actions,
        fallback: true,
      });
    }
    return NextResponse.json({
      reply:
        "I couldn't reach the AI service just now. You can use the quick links below or try again in a moment.",
      actions: [
        {
          label: "Open Forms Library",
          action: { type: "navigate_view", view: "forms" },
        },
        ...(effectivePerms.canManageTeam
          ? [
              {
                label: "Contact Support",
                action: { type: "navigate_view" as const, view: "settings" as const, settingsTab: "contact" as const },
              },
            ]
          : []),
      ],
      fallback: true,
    });
  }

  const parsed = parseAiStructuredResponse(rawAiReply, effectivePerms);
  return NextResponse.json({
    reply: parsed.reply,
    actions: parsed.actions,
  });
}
