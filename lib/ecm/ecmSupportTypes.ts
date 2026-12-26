function secureShortId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `${prefix}_${Date.now()}_${globalThis.crypto.randomUUID().slice(0, 8)}`;
  }
  const bytes = new Uint8Array(4);
  globalThis.crypto.getRandomValues(bytes);
  return `${prefix}_${Date.now()}_${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export type SupportPriority = "normal" | "medium" | "high" | "urgent";
export type SupportStatus = "open" | "pending" | "resolved";
export type SupportKind = "live_chat" | "ticket";

export interface SupportAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  storagePath?: string;
}

export interface SupportChatMessage {
  id: string;
  sender: "user" | "support" | "system";
  senderName: string;
  text: string;
  imageDataUrl?: string;
  fileName?: string;
  attachments?: SupportAttachment[];
  createdAt: string;
}

export interface SupportThreadState {
  ticketId: string;
  kind: SupportKind;
  topic: string;
  subject: string;
  priority: SupportPriority;
  orgId: string;
  companyName: string;
  userEmail: string;
  userName: string;
  mode: "built_in";
  status: SupportStatus;
  supportAgentName: string;
  unreadByUser: number;
  unreadByAdmin: number;
  rating?: number;
  reviewComment?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
  closedAt?: string;
  messages: SupportChatMessage[];
}

export interface AdminSupportThreadItem extends SupportThreadState {
  planTier?: string;
  subscriptionStatus?: string;
}

export interface UsSupportHoursInfo {
  isOnline: boolean;
  currentUsTimeLabel: string;
  hoursLabel: string;
  statusHeadline: string;
  statusSubtext: string;
}

/**
 * Returns global support availability status for the built-in Support Inbox.
 */
export function getUsSupportHoursStatus(_nowDate = new Date()): UsSupportHoursInfo {
  return {
    isOnline: true,
    currentUsTimeLabel: "Support Inbox Open",
    hoursLabel: "Global support · Replies daily",
    statusHeadline: "Support Team Available",
    statusSubtext: "Send a message anytime — we typically reply within a few hours",
  };
}

export function normalizeSupportPriority(raw: unknown): SupportPriority {
  const v = String(raw || "normal").trim().toLowerCase();
  if (v === "medium" || v === "high" || v === "urgent") return v;
  return "normal";
}

export function normalizeSupportStatus(raw: unknown): SupportStatus {
  const v = String(raw || "open").trim().toLowerCase();
  if (v === "pending" || v === "resolved") return v;
  return "open";
}

export function normalizeSupportKind(raw: unknown): SupportKind {
  return String(raw || "").trim().toLowerCase() === "live_chat" ? "live_chat" : "ticket";
}

function normalizeAttachments(raw: unknown): SupportAttachment[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const list: SupportAttachment[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const dataUrl = typeof a.dataUrl === "string" ? a.dataUrl : "";
    const storagePath = typeof a.storagePath === "string" ? a.storagePath.trim() : "";
    if (!dataUrl.startsWith("data:") && !dataUrl.startsWith("http") && !storagePath.startsWith("storage:")) continue;
    list.push({
      id: typeof a.id === "string" ? a.id : secureShortId("att"),
      fileName: typeof a.fileName === "string" ? a.fileName.slice(0, 140) : "attachment",
      mimeType: typeof a.mimeType === "string" ? a.mimeType : "application/octet-stream",
      sizeBytes: typeof a.sizeBytes === "number" && Number.isFinite(a.sizeBytes) ? a.sizeBytes : 0,
      dataUrl,
      ...(storagePath ? { storagePath } : {}),
    });
  }
  return list.length > 0 ? list : undefined;
}

export function normalizeSupportThread(
  raw: unknown,
  defaultAgentName = "SaaSTaxCalc Support"
): SupportThreadState | null {
  if (!raw || typeof raw !== "object") return null;
  const t = raw as Record<string, unknown>;
  const ticketId = typeof t.ticketId === "string" && t.ticketId.trim() ? t.ticketId.trim() : "";
  if (!ticketId) return null;

  const rawMsgs = Array.isArray(t.messages) ? t.messages : [];
  const messages: SupportChatMessage[] = rawMsgs
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === "object"))
    .map((m) => {
      const attachments = normalizeAttachments(m.attachments);
      return {
        id:
          typeof m.id === "string"
            ? m.id
            : secureShortId("msg"),
        sender: m.sender === "support" || m.sender === "system" ? m.sender : "user",
        senderName: typeof m.senderName === "string" ? m.senderName : "Customer",
        text: typeof m.text === "string" ? m.text : "",
        imageDataUrl: typeof m.imageDataUrl === "string" ? m.imageDataUrl : undefined,
        fileName: typeof m.fileName === "string" ? m.fileName : undefined,
        ...(attachments ? { attachments } : {}),
        createdAt: typeof m.createdAt === "string" ? m.createdAt : new Date().toISOString(),
      };
    });

  const topic = typeof t.topic === "string" && t.topic.trim() ? t.topic.trim() : "General Question";
  const subject =
    typeof t.subject === "string" && t.subject.trim() ? t.subject.trim() : topic;

  const ratingNum =
    typeof t.rating === "number" && t.rating >= 1 && t.rating <= 5
      ? Math.round(t.rating)
      : undefined;

  return {
    ticketId,
    kind: normalizeSupportKind(t.kind),
    topic,
    subject,
    priority: normalizeSupportPriority(t.priority),
    orgId: typeof t.orgId === "string" ? t.orgId : "",
    companyName: typeof t.companyName === "string" ? t.companyName : "Workspace",
    userEmail: typeof t.userEmail === "string" ? t.userEmail : "",
    userName: typeof t.userName === "string" ? t.userName : "Customer",
    mode: "built_in",
    status: normalizeSupportStatus(t.status),
    supportAgentName:
      typeof t.supportAgentName === "string" && t.supportAgentName.trim()
        ? t.supportAgentName.trim()
        : defaultAgentName,
    unreadByUser: typeof t.unreadByUser === "number" ? t.unreadByUser : 0,
    unreadByAdmin: typeof t.unreadByAdmin === "number" ? t.unreadByAdmin : 0,
    ...(ratingNum ? { rating: ratingNum } : {}),
    ...(typeof t.reviewComment === "string" && t.reviewComment.trim()
      ? { reviewComment: t.reviewComment.trim().slice(0, 1000) }
      : {}),
    ...(typeof t.reviewedAt === "string" ? { reviewedAt: t.reviewedAt } : {}),
    createdAt: typeof t.createdAt === "string" ? t.createdAt : new Date().toISOString(),
    updatedAt: typeof t.updatedAt === "string" ? t.updatedAt : new Date().toISOString(),
    closedAt: typeof t.closedAt === "string" ? t.closedAt : undefined,
    messages,
  };
}

export function readSupportThreadsFromBranding(
  branding: Record<string, unknown>,
  defaultAgentName = "SaaSTaxCalc Support"
): SupportThreadState[] {
  const list = Array.isArray(branding._supportTickets)
    ? branding._supportTickets
        .map((item) => normalizeSupportThread(item, defaultAgentName))
        .filter((t): t is SupportThreadState => Boolean(t))
    : [];
  const active = normalizeSupportThread(branding._supportThread, defaultAgentName);
  if (active && !list.some((t) => t.ticketId === active.ticketId)) {
    list.unshift(active);
  }
  return list.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function upsertSupportThread(
  list: SupportThreadState[],
  next: SupportThreadState
): SupportThreadState[] {
  const filtered = list.filter((t) => t.ticketId !== next.ticketId);
  return [next, ...filtered].slice(0, 60);
}

export function formatSupportRelativeTime(iso?: string): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatSupportClockTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function formatSupportFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface SupportQuickReply {
  id: string;
  title: string;
  body: string;
}

export interface SupportAvailabilityState {
  isOnline: boolean;
  statusNote: string;
  updatedAt: string;
}

export type SiteAnnouncementTone = "info" | "warning" | "success";

export interface SiteAnnouncement {
  id: string;
  enabled: boolean;
  title: string;
  message: string;
  tone: SiteAnnouncementTone;
  ctaLabel?: string;
  ctaUrl?: string;
  updatedAt: string;
}

export interface SiteControls {
  signupsOpen: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedAt: string;
}

export interface SupportDeskSettings {
  availability: SupportAvailabilityState;
  quickReplies: SupportQuickReply[];
  announcement?: SiteAnnouncement;
  siteControls?: SiteControls;
}

export const DEFAULT_QUICK_REPLIES: SupportQuickReply[] = [
  {
    id: "qr_cert_approved",
    title: "Certificate Approved",
    body: "We reviewed the exemption certificate and everything looks complete. Your customer's status is now marked valid and ready for audits.",
  },
  {
    id: "qr_need_reupload",
    title: "Request Updated Form",
    body: "Thanks for sending this over. To keep your audit file compliant, could your buyer re-upload a signed copy with their state tax ID and issue date filled in? You can send them a fresh upload link right from their customer row.",
  },
  {
    id: "qr_buyer_portal",
    title: "Buyer Portal Link",
    body: "You can collect a certificate without back-and-forth emails by opening the customer's row and clicking Portal to copy their upload link, or clicking Email to send the request automatically.",
  },
  {
    id: "qr_audit_export",
    title: "Audit ZIP Export",
    body: "To download everything for an auditor, click Export on your dashboard and choose Audit ZIP. It bundles all valid certificates by state along with your summary ledger.",
  },
  {
    id: "qr_trial_billing",
    title: "Billing & 14-Day Trial",
    body: "Every plan starts with a 14-day free trial ($0 due today, cancel anytime). You can view invoices, switch plans, or manage your subscription anytime under Settings → Billing.",
  },
  {
    id: "qr_follow_up",
    title: "Checking In",
    body: "Just checking in to make sure everything is working smoothly on your side. Reply here anytime if you need anything else — otherwise I'll mark this resolved.",
  },
];
